"""Stand-ins for the Cloudflare runtime so worker.py can run under CPython.

D1 is backed by SQLite with the real migrations. Stripe is faked. Two runtime
behaviours are reproduced on purpose: a None bind value is rejected (it reaches
D1 as undefined), and to_js() without dict_converter yields a Map that fetch()
ignores.
"""
import asyncio
import hashlib
import hmac
import json
import sqlite3
import sys
import time
import types
from pathlib import Path
from urllib.parse import parse_qsl

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


class Response:
    def __init__(self, body="", status=200, headers=None):
        self.body, self.status, self.headers = body, status, headers or {}

    @classmethod
    def json(cls, data, status=200, headers=None):
        return cls(json.dumps(data), status, {"Content-Type": "application/json", **(headers or {})})


class Request:
    def __init__(self, method, url, headers=None, body=""):
        self.method, self.url, self.body = method, url, body
        self.headers = {key.lower(): value for key, value in (headers or {}).items()}

    async def json(self):
        return json.loads(self.body or "{}")

    async def text(self):
        return self.body


class Statement:
    def __init__(self, db, sql, params=()):
        self.db, self.sql, self.params = db, sql, params

    def bind(self, *params):
        if any(value is None for value in params):
            raise TypeError("D1_TYPE_ERROR: Type 'undefined' not supported")
        return Statement(self.db, self.sql, params)

    async def first(self):
        row = self.db.execute(self.sql, self.params).fetchone()
        return dict(row) if row else None

    async def all(self):
        rows = [dict(row) for row in self.db.execute(self.sql, self.params).fetchall()]
        return types.SimpleNamespace(results=rows)

    async def run(self):
        self.db.execute(self.sql, self.params)
        self.db.commit()


class D1:
    def __init__(self):
        self.db = sqlite3.connect(":memory:", check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        for migration in sorted((ROOT / "migrations").glob("*.sql")):
            self.db.executescript(migration.read_text())

    def prepare(self, sql):
        return Statement(self.db, sql)


class FakeStripe:
    def __init__(self):
        self.calls, self.subscriptions, self.sessions, self.idempotency = [], {}, [], {}

    async def fetch(self, url, options=None):
        options = options if isinstance(options, dict) else {}  # a Map is ignored by fetch()
        method, headers = options.get("method", "GET"), options.get("headers") or {}
        path = url.split("/v1", 1)[1]
        if not headers.get("Authorization", "").startswith("Bearer sk_test_"):
            return self.reply({"error": {"type": "invalid_request_error"}}, 401)
        params = dict(parse_qsl(options.get("body", "")))
        self.calls.append((method, path, params))
        key = headers.get("Idempotency-Key")
        if key and key in self.idempotency and self.idempotency[key][0] != params:
            return self.reply({"error": {"type": "idempotency_error"}}, 400)
        if path == "/customers":
            payload = {"id": f"cus_{len(self.calls)}"}
        elif path == "/checkout/sessions":
            self.sessions.append(params)
            number = len(self.sessions)
            payload = {"id": f"cs_test_{number}", "url": f"https://checkout.stripe.com/c/pay/cs_test_{number}"}
        elif path == "/billing_portal/sessions":
            payload = {"url": "https://billing.stripe.com/p/session/test"}
        else:
            payload = self.subscriptions[path.rsplit("/", 1)[1]]
        if key:
            self.idempotency[key] = (params, payload)
        return self.reply(payload)

    def reply(self, payload, status=200):
        async def body():
            return payload
        return types.SimpleNamespace(status=status, json=body)

    def pay(self, session_number=-1, period_end=None):
        """Complete a checkout session, using the current Stripe API's object shape."""
        params = self.sessions[session_number]
        subscription = {"id": f"sub_{len(self.subscriptions) + 1}", "customer": params["customer"], "status": "active",
                        "cancel_at_period_end": False, "items": {"data": [{
                            "price": {"id": params["line_items[0][price]"]},
                            "current_period_end": period_end or int(time.time()) + 30 * 86400}]}}
        self.subscriptions[subscription["id"]] = subscription
        return subscription


def signed_event(event_type, obj, event_id="evt_1", created=None, secret="whsec_test"):
    created = created or int(time.time())
    body = json.dumps({"id": event_id, "type": event_type, "created": created, "data": {"object": obj}})
    stamp = int(time.time())
    signature = hmac.new(secret.encode(), f"{stamp}.{body}".encode(), hashlib.sha256).hexdigest()
    return body, f"t={stamp},v1={signature}"


def build(**overrides):
    stripe = FakeStripe()
    workers = types.ModuleType("workers")
    workers.Response = Response
    workers.WorkerEntrypoint = type("WorkerEntrypoint", (), {})
    js = types.ModuleType("js")
    js.fetch = stripe.fetch
    js.Object = types.SimpleNamespace(fromEntries=dict)
    ffi = types.ModuleType("pyodide.ffi")
    ffi.to_js = lambda value, dict_converter=None: value if dict_converter else {"__map__": value}.keys()
    sys.modules.update({"workers": workers, "js": js, "pyodide": types.ModuleType("pyodide"), "pyodide.ffi": ffi})
    import worker
    api = worker.Default()
    env = {"DB": D1(), "COOKIE_DOMAIN": ".novacode.win", "NOVA_BILLING_ENABLED": "true", "NOVA_BILLING_MODE": "test",
           "STRIPE_SECRET_KEY": "sk_test_fake", "STRIPE_WEBHOOK_SECRET": "whsec_test",
           "STRIPE_NOVA_BASIC_PRICE_ID": "price_basic", "STRIPE_NOVA_PRO_PRICE_ID": "price_pro",
           "NOVA_BASIC_MONTHLY_PRICE_USD": "10", "NOVA_PRO_MONTHLY_PRICE_USD": "30", **overrides}
    api.env = types.SimpleNamespace(**env)
    return api, stripe
