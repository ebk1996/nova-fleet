from __future__ import annotations

import hashlib
import hmac
import html
import json
import re
import secrets
import time
import uuid
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urlencode, urlparse, urlunparse

from workers import Response, WorkerEntrypoint
from nova_command.agents import AGENTS, run_agent
from nova_command.billing import verify_stripe_signature
from nova_command.learning import evaluate_observations
from nova_command.policy import evaluate

APP_CATALOG = [
    {"id":"nova-one","name":"Orbit","url":"https://orbit.novacode.win","category":"Unified workspace"},
    {"id":"nova-cloud","name":"Cloudhaven","url":"https://cloud.novacode.win","category":"Cloud infrastructure"},
    {"id":"nova-flow","name":"Relay","url":"https://relay.novacode.win","category":"Workflow automation"},
    {"id":"nova-vault","name":"Obsidian","url":"https://vault.novacode.win","category":"Digital asset vault"},
    {"id":"nova-identity","name":"Persona","url":"https://identity.novacode.win","category":"Identity and access"},
    {"id":"nova-book","name":"Ledger","url":"https://ledger.novacode.win","category":"Knowledge and organization"},
    {"id":"nova-test","name":"Proof","url":"https://proof.novacode.win","category":"Testing and verification"},
    {"id":"nova-forge","name":"Foundry","url":"https://forge.novacode.win","category":"Developer tools"},
    {"id":"nova-fleet","name":"Launchpad","url":"https://fleet.novacode.win","category":"Fleet operations"},
    {"id":"nova-code","name":"Syntax","url":"https://code.novacode.win","category":"Development environment"},
    {"id":"nova-sweep","name":"Sentinel","url":"https://sweep.novacode.win","category":"Security operations"},
    {"id":"nova-iq","name":"Prism","url":"https://iq.novacode.win","category":"AI intelligence"},
    {"id":"nova-graph","name":"Atlas","url":"https://graph.novacode.win","category":"Connected data"},
    {"id":"nova-hub","name":"Common","url":"https://hub.novacode.win","category":"Community and integrations"},
    {"id":"bidworld-nexus","name":"BidWorld","url":"https://bidworld.novacode.win","category":"Business marketplace"},
    {"id":"nova-events","name":"Gather","url":"https://events.novacode.win","category":"Events and experiences"},
]
APP_IDS = {item["id"] for item in APP_CATALOG}
APP_RECORD_TYPES = {
    "nova-one": {"outcomes", "milestones", "blockers"},
    "nova-cloud": {"assets", "renewals", "maintenance", "incidents"},
    "nova-flow": {"workflows", "executions", "exceptions"},
    "nova-vault": {"assets", "licenses", "renewals", "custody_reviews", "disposals"},
    "nova-identity": {"access_reviews", "access_requests", "exceptions"},
    "nova-book": {"invoices", "expenses", "reconciliations"},
    "nova-test": {"test_plans", "test_runs", "defects"},
    "nova-forge": {"releases", "artifacts", "approvals"},
    "nova-fleet": {"services", "incidents", "changes"},
    "nova-code": {"work_items", "pull_requests", "decisions"},
    "nova-sweep": {"findings", "remediations", "exceptions"},
    "nova-iq": {"sources", "syntheses", "decisions", "scenarios"},
    "nova-graph": {"entities", "relationships", "lineage"},
    "nova-hub": {"requests", "announcements", "content"},
    "bidworld-nexus": {"opportunities", "bid_reviews", "outcomes"},
    "nova-events": {"events", "run_of_show", "vendors", "changes"},
}
VERSION_SLOTS = [{"version": n, "label": f"NOVA {n}"} for n in range(1, 11)]
SESSION_SECONDS = 60 * 60 * 24 * 30
PASSWORD_ROUNDS = 10_000
AUTH_WINDOW = 900
AUTH_LIMIT = 10
BOUNTY_HOSTS = {"hackerone.com", "bugcrowd.com", "intigriti.com", "yeswehack.com", "immunefi.com", "hackenproof.com"}
SEVERITIES = {"critical", "high", "medium", "low", "informational"}


def now_text():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def json_response(data, status=200, headers=None):
    final_headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    if headers:
        final_headers.update(headers)
    return Response.json(data, status=status, headers=final_headers)


def js_options(options):
    """Turn a Python dict into a plain JS object. Without dict_converter it can
    arrive as a JS Map, and fetch() silently ignores method, headers and body."""
    from js import Object
    from pyodide.ffi import to_js
    return to_js(options, dict_converter=Object.fromEntries)


def period_end_of(subscription):
    """Newer Stripe API versions report the period end on each item, not the subscription."""
    ends = [item.get("current_period_end") for item in ((subscription.get("items") or {}).get("data") or [])]
    ends = [end for end in ends if end] or [subscription.get("current_period_end")]
    return int(ends[0] or 0)


def row_to_dict(row):
    if row is None:
        return None
    if hasattr(row, "to_py"):
        return row.to_py()
    if isinstance(row, dict):
        return row
    try:
        return dict(row)
    except Exception:
        keys = ("user_id", "email", "display_name", "role", "session_hash", "expires_at",
                "workspace_id", "app_id", "name", "data_json", "created_at", "updated_at",
                "backup_id", "version_no", "label", "program_id", "program_url", "policy_url",
                "scope_version", "assets_json", "excluded_assets_json", "scope_review_status",
                "expires_at", "finding_id", "asset", "title", "severity", "summary", "status",
                "source_type", "snapshot_id", "source_url", "candidate_assets_json", "review_status",
                "task_id", "kind", "payload_json", "result_json", "entry_hash", "count", "device_id", "token_hash", "name", "platform", "background_enabled", "last_seen", "pairing_hash", "alert_id", "scan_id", "engine", "result_json", "acknowledged_at", "created_at")
        return {key: row[key] for key in keys if _has_key(row, key)}


def _has_key(row, key):
    try:
        return row[key] is not None
    except Exception:
        try:
            return getattr(row, key) is not None
        except Exception:
            return False


def json_value(value, fallback):
    try:
        return json.loads(value or "")
    except Exception:
        return fallback


def safe_user(row):
    if not row:
        return None
    return {"user_id": row["user_id"], "email": row["email"],
            "display_name": row["display_name"], "role": row["role"]}


class PolicyText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag.lower() in {"script", "style", "noscript", "svg"}:
            self.skip += 1

    def handle_endtag(self, tag):
        if tag.lower() in {"script", "style", "noscript", "svg"} and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.parts.append(data.strip())


class Default(WorkerEntrypoint):
    async def db_first(self, sql, *params):
        statement = self.env.DB.prepare(sql)
        if params:
            statement = statement.bind(*params)
        row = await statement.first()
        return row_to_dict(row)

    async def db_all(self, sql, *params):
        statement = self.env.DB.prepare(sql)
        if params:
            statement = statement.bind(*params)
        result = await statement.all()
        rows = result.results
        if hasattr(rows, "to_py"):
            rows = rows.to_py()
        return [row_to_dict(row) for row in rows]

    async def db_run(self, sql, *params):
        statement = self.env.DB.prepare(sql)
        if params:
            statement = statement.bind(*params)
        return await statement.run()

    async def audit(self, user_id, action, target, details):
        previous_row = await self.db_first("SELECT entry_hash FROM audit_log ORDER BY audit_id DESC LIMIT 1")
        previous = previous_row["entry_hash"] if previous_row else "GENESIS"
        at = now_text()
        body = json.dumps([user_id or "", at, action, target, details], sort_keys=True, separators=(",", ":"))
        digest = hashlib.sha256((previous + body).encode()).hexdigest()
        await self.db_run(
            "INSERT INTO audit_log(user_id,at,action,target,details_json,previous_hash,entry_hash) VALUES(?,?,?,?,?,?,?)",
            user_id or "", at, action, target, json.dumps(details, separators=(",", ":")), previous, digest,
        )

    async def read_body(self, request):
        try:
            declared_length = int(request.headers.get("content-length") or "0")
        except (TypeError, ValueError):
            declared_length = 0
        if declared_length > 65536:
            raise ValueError("request body too large")
        raw_body = await request.text()
        if len(raw_body.encode("utf-8")) > 65536:
            raise ValueError("request body too large")
        try:
            data = json.loads(raw_body)
        except (TypeError, ValueError) as exc:
            raise ValueError("invalid JSON request body") from exc
        if not isinstance(data, dict):
            raise ValueError("request body must be an object")
        return data

    def origin_allowed(self, request):
        origin = (request.headers.get("origin") or "").strip()
        if not origin:
            return False
        parsed = urlparse(origin)
        host = (parsed.hostname or "").lower()
        if parsed.scheme == "https" and (host == "novacode.win" or host.endswith(".novacode.win")):
            return True
        extra = str(getattr(self.env, "ALLOWED_ORIGINS", "") or "")
        for item in extra.split(","):
            item = item.strip()
            if not item:
                continue
            if item == origin:
                return True
            ep = urlparse(item if "://" in item else "https://" + item)
            if ep.hostname and ep.hostname.lower() == host and (not ep.scheme or ep.scheme == parsed.scheme):
                return True
        return False
    def session_token(self, request):
        for item in (request.headers.get("cookie") or "").split(";"):
            key, sep, value = item.strip().partition("=")
            if sep and key == "nova_session":
                return value
        return ""

    async def current_user(self, request):
        token = self.session_token(request)
        if not token:
            return None
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        row = await self.db_first(
            "SELECT u.user_id,u.email,u.display_name,u.role FROM sessions s JOIN users u ON u.user_id=s.user_id WHERE s.session_hash=? AND s.expires_at>?",
            token_hash, int(time.time()),
        )
        return row

    async def require_user(self, request):
        user = await self.current_user(request)
        if not user:
            return None, json_response({"error": "authentication_required"}, 401)
        return user, None

    def cookie(self, token, request=None, max_age=SESSION_SECONDS):
        domain = str(getattr(self.env, "COOKIE_DOMAIN", ".novacode.win") or ".novacode.win").strip()
        if not re.fullmatch(r"\.?[a-zA-Z0-9.-]+", domain):
            domain = ".novacode.win"
        origin = (request.headers.get("origin") or "") if request is not None else ""
        host = (urlparse(origin).hostname or "").lower() if origin else ""
        is_local = host in {"localhost", "127.0.0.1"} or origin.startswith("http://localhost") or origin.startswith("http://127.0.0.1")
        if is_local:
            return f"nova_session={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={max_age}"
        return f"nova_session={token}; Path=/; Domain={domain}; HttpOnly; Secure; SameSite=Lax; Max-Age={max_age}"
    async def rate_limit(self, key, limit=AUTH_LIMIT):
        now = int(time.time())
        hashed = hashlib.sha256(key.encode()).hexdigest()
        row = await self.db_first("SELECT attempts,window_started FROM auth_attempts WHERE attempt_key=?", hashed)
        if not row or now - int(row["window_started"]) >= AUTH_WINDOW:
            await self.db_run(
                "INSERT INTO auth_attempts(attempt_key,attempts,window_started) VALUES(?,?,?) ON CONFLICT(attempt_key) DO UPDATE SET attempts=excluded.attempts,window_started=excluded.window_started",
                hashed, 1, now,
            )
            return True
        if int(row["attempts"]) >= limit:
            return False
        await self.db_run("UPDATE auth_attempts SET attempts=attempts+1 WHERE attempt_key=?", hashed)
        return True

    def hash_password(self, password, salt):
        pwd = password.encode("utf-8") if isinstance(password, str) else bytes(password)
        slt = salt.encode("utf-8") if isinstance(salt, str) else bytes(salt)
        rounds = max(1, int(PASSWORD_ROUNDS))
        block_size = 32
        blocks = (block_size + 31) // 32
        out = bytearray()
        for block_idx in range(1, blocks + 1):
            u = hmac.new(pwd, slt + block_idx.to_bytes(4, "big"), hashlib.sha256).digest()
            acc = bytearray(u)
            for _ in range(1, rounds):
                u = hmac.new(pwd, u, hashlib.sha256).digest()
                for i in range(block_size):
                    acc[i] ^= u[i]
            out.extend(acc)
        return bytes(out[:block_size]).hex()
    async def new_session(self, user_id):
        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        await self.db_run("INSERT INTO sessions(session_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)",
                          token_hash, user_id, int(time.time()) + SESSION_SECONDS, now_text())
        return token

    def billing_settings(self):
        mode = str(getattr(self.env, "NOVA_BILLING_MODE", "test") or "test").strip().lower()
        secret = str(getattr(self.env, "STRIPE_SECRET_KEY", "") or "").strip()
        basic = str(getattr(self.env, "STRIPE_NOVA_BASIC_PRICE_ID", "") or "").strip()
        pro = str(getattr(self.env, "STRIPE_NOVA_PRO_PRICE_ID", "") or "").strip()
        secret_ok = secret.startswith("rk_test_") or secret.startswith("sk_test_") if mode == "test" else secret.startswith("rk_live_") or secret.startswith("sk_live_")
        enabled = str(getattr(self.env, "NOVA_BILLING_ENABLED", "false")).lower() == "true"
        webhook_ok = str(getattr(self.env, "STRIPE_WEBHOOK_SECRET", "") or "").startswith("whsec_")
        ready = enabled and mode in {"test", "live"} and secret_ok and webhook_ok and basic.startswith("price_") and pro.startswith("price_")
        return {"enabled": ready, "mode": mode, "secret": secret,
                "webhook_secret": str(getattr(self.env, "STRIPE_WEBHOOK_SECRET", "") or ""),
                "basic_price": basic, "pro_price": pro}

    async def stripe_request(self, method, path, params=None, idempotency_key=None):
        settings = self.billing_settings()
        if not settings["enabled"]:
            raise RuntimeError("billing_not_configured")
        from js import fetch
        headers = {"Authorization": "Bearer " + settings["secret"], "Accept": "application/json"}
        options = {"method": method, "headers": headers}
        if params:
            headers["Content-Type"] = "application/x-www-form-urlencoded"
            options["body"] = urlencode(params)
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        url = "https://api.stripe.com/v1" + path
        response = await fetch(url, js_options(options))
        payload = await response.json()
        if hasattr(payload, "to_py"):
            payload = payload.to_py()
        if int(response.status) < 200 or int(response.status) >= 300:
            error = payload.get("error", {}) if isinstance(payload, dict) else {}
            raise RuntimeError("stripe_request_failed:" + str(error.get("type", "api_error"))[:40] + ":" + str(error.get("code", ""))[:30] + ":" + str(error.get("message", ""))[:110])
        return payload

    async def billing_plans(self):
        settings = self.billing_settings()
        return json_response({"currency": "USD", "interval": "month", "billingEnabled": settings["enabled"],
            "billingMode": settings["mode"], "plans": [
                {"id": "default", "name": "Free", "monthlyPrice": 0, "available": True},
                {"id": "basic", "name": "Basic", "monthlyPrice": int(getattr(self.env,"NOVA_BASIC_MONTHLY_PRICE_USD",3)), "available": settings["enabled"]},
                {"id": "pro", "name": "Pro", "monthlyPrice": int(getattr(self.env,"NOVA_PRO_MONTHLY_PRICE_USD",6)), "available": settings["enabled"]},
            ]})

    async def ensure_stripe_customer(self, user):
        row = await self.db_first("SELECT stripe_customer_id FROM billing_customers WHERE user_id=?", user["user_id"])
        if row:
            return row["stripe_customer_id"]
        result = await self.stripe_request("POST", "/customers", {
            "email": user["email"], "name": user.get("display_name", ""),
            "metadata[nova_user_id]": user["user_id"],
        }, "nova-customer-" + user["user_id"])
        customer_id = result.get("id", "")
        if not customer_id.startswith("cus_"):
            raise RuntimeError("stripe_customer_response_invalid")
        await self.db_run("INSERT OR IGNORE INTO billing_customers(user_id,stripe_customer_id,created_at) VALUES(?,?,?)",
                          user["user_id"], customer_id, now_text())
        winner = await self.db_first("SELECT stripe_customer_id FROM billing_customers WHERE user_id=?", user["user_id"])
        return winner["stripe_customer_id"]

    async def create_checkout(self, request, user):
        if not self.origin_allowed(request):
            return json_response({"error": "trusted_origin_required"}, 403)
        settings = self.billing_settings()
        if not settings["enabled"]:
            return json_response({"error": "billing_not_configured"}, 503)
        data = await self.read_body(request)
        plan = str(data.get("plan", ""))
        if plan not in {"basic", "pro"}:
            return json_response({"error": "billing_plan_invalid"}, 400)
        existing = await self.db_first("SELECT plan,status FROM billing_subscriptions WHERE user_id=? AND product_id='nova-suite' AND status IN ('active','trialing','past_due','unpaid') AND (status IN ('past_due','unpaid') OR current_period_end IS NULL OR current_period_end>?) LIMIT 1", user["user_id"], int(time.time()))
        if existing:
            return json_response({"error": "already_subscribed", "plan": existing["plan"], "status": existing["status"]}, 409)
        try:
            customer_id = await self.ensure_stripe_customer(user)
            origin = request.headers.get("origin")
            parsed = urlparse(origin)
            success = urlunparse((parsed.scheme, parsed.netloc, "/dashboard/", "", "billing=success&session_id={CHECKOUT_SESSION_ID}", ""))
            cancel = urlunparse((parsed.scheme, parsed.netloc, "/dashboard/", "", "billing=cancel", ""))
            price = settings["basic_price"] if plan == "basic" else settings["pro_price"]
            result = await self.stripe_request("POST", "/checkout/sessions", {
                "mode": "subscription", "payment_method_types[0]": "card", "customer": customer_id, "client_reference_id": user["user_id"],
                "line_items[0][price]": price, "line_items[0][quantity]": "1",
                "success_url": success, "cancel_url": cancel,
                "metadata[nova_user_id]": user["user_id"], "metadata[nova_product_id]": "nova-suite", "metadata[nova_plan]": plan,
                "subscription_data[metadata][nova_user_id]": user["user_id"],
                "subscription_data[metadata][nova_product_id]": "nova-suite", "subscription_data[metadata][nova_plan]": plan,
            }, "nova-checkout-" + user["user_id"] + "-" + plan + "-" + urlparse(origin).netloc + "-" + str(int(time.time() // 60)))
            if not str(result.get("url", "")).startswith("https://checkout.stripe.com/"):
                raise RuntimeError("stripe_checkout_response_invalid")
            await self.audit(user["user_id"], "billing.checkout.created", result.get("id", ""), {"plan": plan, "mode": settings["mode"]})
            return json_response({"checkout_url": result["url"], "session_id": result.get("id"), "plan": plan}, 201)
        except Exception as exc:
            detail = f"{type(exc).__name__}: {str(exc)[:180]}"
            print(json.dumps({"event": "billing_checkout_failed", "error": detail}))
            return json_response({"error": "checkout_unavailable"}, 503)

    async def create_billing_portal(self, request, user):
        if not self.origin_allowed(request):
            return json_response({"error": "trusted_origin_required"}, 403)
        settings = self.billing_settings()
        if not settings["enabled"]:
            return json_response({"error": "billing_not_configured"}, 503)
        customer = await self.db_first("SELECT stripe_customer_id FROM billing_customers WHERE user_id=?", user["user_id"])
        if not customer:
            return json_response({"error": "billing_customer_not_found"}, 404)
        origin = urlparse(request.headers.get("origin"))
        return_url = urlunparse((origin.scheme, origin.netloc, "/dashboard/", "", "billing=portal", ""))
        try:
            result = await self.stripe_request("POST", "/billing_portal/sessions", {
                "customer": customer["stripe_customer_id"], "return_url": return_url,
            })
            return json_response({"portal_url": result.get("url", "")})
        except Exception as exc:
            print(json.dumps({"event": "billing_portal_failed", "error": type(exc).__name__}))
            return json_response({"error": "billing_portal_unavailable"}, 503)

    async def entitlements(self, user):
        row = await self.active_subscription(user["user_id"])
        plan = row["plan"] if row else "free"
        overdue = await self.db_first("SELECT status FROM billing_subscriptions WHERE user_id=? AND product_id='nova-suite' AND status IN ('past_due','unpaid') LIMIT 1", user["user_id"])
        return json_response({"user_id": user["user_id"], "plan": plan,
            "payment_overdue": bool(overdue), "paid_required": self.paid_dashboard_required(),
            "subscribed": bool(row), "app_ids": sorted(APP_IDS),
            "features": ["all_apps", "workspace_export", "workspace_import", "backups"] + (["bounty_workspace", "nova_command"] if plan == "pro" else []),
            "subscription": ({"status": row["status"], "current_period_end": row["current_period_end"],
                "cancel_at_period_end": bool(row["cancel_at_period_end"]), "risk_review_required": bool(row["risk_review_required"])} if row else None)})

    async def active_subscription(self, user_id):
        return await self.db_first("SELECT stripe_subscription_id,plan,status,current_period_end,cancel_at_period_end,risk_review_required FROM billing_subscriptions WHERE user_id=? AND product_id='nova-suite' AND status IN ('active','trialing') AND (current_period_end IS NULL OR current_period_end>?) ORDER BY CASE plan WHEN 'pro' THEN 0 ELSE 1 END LIMIT 1", user_id, int(time.time()))

    def paid_dashboard_required(self):
        return str(getattr(self.env, "NOVA_REQUIRE_PAID_DASHBOARD", "false")).lower() == "true"

    async def require_plan(self, user_id, minimum):
        row = await self.active_subscription(user_id)
        rank = {"free": 0, "basic": 1, "pro": 2}
        current = row["plan"] if row else "free"
        if rank.get(current, 0) >= rank[minimum]:
            return None
        return json_response({"error":"subscription_required","minimum_plan":minimum,"current_plan":current},403)

    async def stripe_webhook(self, request):
        settings = self.billing_settings()
        if not settings["enabled"]:
            return json_response({"error": "billing_webhook_not_configured"}, 503)
        signature = request.headers.get("stripe-signature") or ""
        raw = await request.text()
        if len(raw.encode("utf-8")) > 1_000_000 or not verify_stripe_signature(raw, signature, settings["webhook_secret"]):
            return json_response({"error": "invalid_webhook_signature"}, 400)
        try:
            event = json.loads(raw)
            event_id = str(event.get("id", ""))
            event_type = str(event.get("type", ""))
            created = int(event.get("created", 0))
            if not event_id.startswith("evt_") or not event_type or created <= 0:
                return json_response({"error": "invalid_webhook_event"}, 400)

            claim_at = datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")
            stale_before = datetime.fromtimestamp(time.time() - 300, timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")
            claim = await self.db_first(
                "INSERT INTO billing_webhook_events(event_id,event_type,event_created,status,received_at,updated_at) "
                "VALUES(?,?,?,'processing',?,?) "
                "ON CONFLICT(event_id) DO UPDATE SET status='processing',updated_at=excluded.updated_at "
                "WHERE billing_webhook_events.status='failed' "
                "OR (billing_webhook_events.status='processing' AND billing_webhook_events.updated_at < ?) "
                "RETURNING event_id",
                event_id, event_type, created, claim_at, claim_at, stale_before,
            )
            if not claim:
                return json_response({"received": True, "duplicate": True})

            now = now_text()
            obj = (event.get("data") or {}).get("object") or {}
            sub_id = ""
            if event_type.startswith("customer.subscription."):
                sub_id = str(obj.get("id", ""))
            elif event_type in {"checkout.session.completed", "checkout.session.async_payment_succeeded"}:
                if obj.get("payment_status") == "paid" or obj.get("status") == "complete":
                    sub_id = str(obj.get("subscription", ""))
            elif event_type in {"invoice.paid", "invoice.payment_failed"}:
                parent = (obj.get("parent") or {}).get("subscription_details") or {}
                sub_id = str(parent.get("subscription") or obj.get("subscription") or "")

            if sub_id.startswith("sub_"):
                subscription = await self.stripe_request("GET", "/subscriptions/" + sub_id)
                customer_id = subscription.get("customer", "")
                if isinstance(customer_id, dict):
                    customer_id = customer_id.get("id", "")
                customer = await self.db_first(
                    "SELECT user_id FROM billing_customers WHERE stripe_customer_id=?", customer_id
                )
                items = ((subscription.get("items") or {}).get("data") or [])
                price = ((items[0].get("price") or {}).get("id", "") if items else "")
                plan = "basic" if price == settings["basic_price"] else "pro" if price == settings["pro_price"] else ""
                if customer and plan:
                    period_end = period_end_of(subscription)
                    await self.db_run(
                        "INSERT INTO billing_subscriptions(stripe_subscription_id,user_id,stripe_customer_id,product_id,plan,status,current_period_end,cancel_at_period_end,last_event_created,updated_at) "
                        "VALUES(?,?,?,'nova-suite',?,?,NULLIF(?,0),?,?,?) "
                        "ON CONFLICT(stripe_subscription_id) DO UPDATE SET "
                        "user_id=excluded.user_id,stripe_customer_id=excluded.stripe_customer_id,product_id=excluded.product_id,"
                        "plan=excluded.plan,status=excluded.status,current_period_end=excluded.current_period_end,"
                        "cancel_at_period_end=excluded.cancel_at_period_end,last_event_created=excluded.last_event_created,"
                        "updated_at=excluded.updated_at WHERE excluded.last_event_created>=billing_subscriptions.last_event_created",
                        sub_id, customer["user_id"], customer_id, plan,
                        subscription.get("status", "incomplete"), period_end,
                        int(bool(subscription.get("cancel_at_period_end"))), created, now,
                    )
            elif event_type in {"charge.dispute.created", "charge.refunded", "radar.early_fraud_warning.created"}:
                customer_id = obj.get("customer", "")
                if isinstance(customer_id, dict):
                    customer_id = customer_id.get("id", "")
                if customer_id:
                    await self.db_run(
                        "UPDATE billing_subscriptions SET risk_review_required=1,updated_at=? WHERE stripe_customer_id=?",
                        now, customer_id,
                    )

            await self.db_run(
                "UPDATE billing_webhook_events SET status='processed',updated_at=? "
                "WHERE event_id=? AND status='processing' AND updated_at=?",
                now, event_id, claim_at,
            )
            return json_response({"received": True, "duplicate": False})
        except Exception as exc:
            if "event_id" in locals() and "claim_at" in locals():
                await self.db_run(
                    "UPDATE billing_webhook_events SET status='failed',updated_at=? "
                    "WHERE event_id=? AND status='processing' AND updated_at=?",
                    now_text(), event_id, claim_at,
                )
            print(json.dumps({"event": "billing_webhook_failed", "error": type(exc).__name__}))
            return json_response({"error": "webhook_processing_failed"}, 500)

    async def auth_register(self, request):
        if not self.origin_allowed(request):
            return json_response({"error": "trusted_origin_required"}, 403)
        data = await self.read_body(request)
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        display_name = str(data.get("display_name", "")).strip() or email.split("@", 1)[0]
        if not await self.rate_limit("register:" + (request.headers.get("cf-connecting-ip") or "unknown"), 5):
            return json_response({"error": "registration_rate_limited"}, 429)
        if len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            return json_response({"error": "invalid_email"}, 400)
        if len(password) < 12 or len(password) > 128:
            return json_response({"error": "password_must_be_12_to_128_characters"}, 400)
        if len(display_name) > 80:
            return json_response({"error": "display_name_too_long"}, 400)
        existing = await self.db_first("SELECT user_id FROM users WHERE email=?", email)
        if existing:
            return json_response({"error": "account_exists"}, 409)
        salt = secrets.token_bytes(16)
        password_hash = self.hash_password(password, salt)
        user_id = str(uuid.uuid4())
        # Registration does not prove mailbox ownership. Never grant admin from
        # a caller-supplied email; promote administrators through a verified
        # out-of-band identity process.
        role = "user"
        created = now_text()
        await self.db_run(
            "INSERT INTO users(user_id,email,display_name,password_hash,password_salt,role,created_at) VALUES(?,?,?,?,?,?,?)",
            user_id, email, display_name, password_hash, salt.hex(), role, created,
        )
        token = await self.new_session(user_id)
        await self.audit(user_id, "auth.register", user_id, {"role": role})
        return json_response({"ok": True, "user": {"user_id": user_id, "email": email, "display_name": display_name, "role": role}}, 201,
                             {"Set-Cookie": self.cookie(token, request, SESSION_SECONDS)})

    async def auth_login(self, request):
        if not self.origin_allowed(request):
            return json_response({"error": "trusted_origin_required"}, 403)
        data = await self.read_body(request)
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        ip = request.headers.get("cf-connecting-ip") or "unknown"
        if not await self.rate_limit("login:" + ip + ":" + email):
            return json_response({"error": "too_many_attempts"}, 429)
        row = await self.db_first("SELECT user_id,email,display_name,password_hash,password_salt,role FROM users WHERE email=?", email)
        supplied = self.hash_password(password[:128], bytes.fromhex(row["password_salt"])) if row else self.hash_password(password[:128], b"nova-fixed-dummy-salt")
        if not row or not secrets.compare_digest(supplied, row["password_hash"]):
            return json_response({"error": "invalid_credentials"}, 401)
        token = await self.new_session(row["user_id"])
        await self.db_run("DELETE FROM auth_attempts WHERE attempt_key=?", hashlib.sha256(("login:" + ip + ":" + email).encode()).hexdigest())
        await self.audit(row["user_id"], "auth.login", row["user_id"], {})
        return json_response({"ok": True, "user": safe_user(row)}, 200, {"Set-Cookie": self.cookie(token, request, SESSION_SECONDS)})

    async def auth_logout(self, request):
        if not self.origin_allowed(request):
            return json_response({"error": "trusted_origin_required"}, 403)
        token = self.session_token(request)
        user = await self.current_user(request)
        if token:
            await self.db_run("DELETE FROM sessions WHERE session_hash=?", hashlib.sha256(token.encode()).hexdigest())
        if user:
            await self.audit(user["user_id"], "auth.logout", user["user_id"], {})
        return json_response({"ok": True}, headers={"Set-Cookie": self.cookie("", request, 0)})

    async def fetch(self, request):
        try:
            return await self.route(request)
        except ValueError as exc:
            return json_response({"error": str(exc)[:240]}, 400)
        except Exception as exc:
            detail = f"{type(exc).__name__}: {str(exc)[:180]}"
            print(json.dumps({"event":"request_error","path":urlparse(request.url).path,"error":detail}))
            return json_response({"error": "internal_error", "detail": detail}, 500)

    async def route(self, request):
        parsed = urlparse(request.url)
        path = parsed.path.rstrip("/") or "/"
        method = request.method.upper()
        if path == "/health":
            return json_response({"ok": True, "service": "nova-command", "mode": "bounded-python-d1", "version": "1.0.0"})
        if path == "/api/v1/intelligence/pair" and method == "POST":
            return await self.intelligence_pair(request)
        if path == "/api/v1/intelligence/agent/heartbeat" and method == "POST":
            return await self.intelligence_heartbeat(request)
        if path == "/api/v1/intelligence/agent/commands" and method == "GET":
            return await self.intelligence_commands(request)
        if path == "/api/v1/intelligence/agent/scan-results" and method == "POST":
            return await self.intelligence_scan_results(request)
        if path == "/api/v1/engineering/agent/tasks" and method == "GET":
            return await self.engineering_agent_claim(request)
        if path == "/api/v1/engineering/agent/tasks/result" and method == "POST":
            return await self.engineering_agent_result(request)
        if path == "/api/v1/auth/register" and method == "POST":
            return await self.auth_register(request)
        if path == "/api/v1/auth/login" and method == "POST":
            return await self.auth_login(request)
        if path == "/api/v1/auth/logout" and method == "POST":
            return await self.auth_logout(request)
        if path == "/api/v1/auth/me" and method == "GET":
            user = await self.current_user(request)
            return json_response({"user": safe_user(user)}) if user else json_response({"error":"authentication_required"},401)
        if path == "/api/v1/billing/plans" and method == "GET":
            return await self.billing_plans()
        if path == "/api/v1/billing/webhook" and method == "POST":
            return await self.stripe_webhook(request)
        user, denied = await self.require_user(request)
        if denied:
            return denied
        uid = user["user_id"]
        if self.paid_dashboard_required() and (path.startswith("/api/v1/workspaces") or path == "/api/v1/apps" or (path.startswith("/api/v1/apps/") and "/records" in path)):
            denied = await self.require_plan(uid, "basic")
            if denied: return denied
        if path.startswith("/api/v1/backups"):
            denied = await self.require_plan(uid, "basic")
            if denied: return denied
        if path.startswith("/api/v1/bounty/") or path in {"/api/v1/command/tasks", "/api/v1/command/overview", "/api/v1/command/policy/check", "/api/v1/command/learning/run"}:
            denied = await self.require_plan(uid, "pro")
            if denied: return denied
        # System Intelligence dashboard routes (authenticated user session).
        if path == "/api/v1/engineering/tasks" and method == "GET":
            return await self.engineering_task_list(uid)
        if path == "/api/v1/engineering/tasks" and method == "POST":
            return await self.engineering_task_create(request, user)
        if path.startswith("/api/v1/engineering/tasks/") and method == "DELETE":
            return await self.engineering_task_cancel(request, user, path.rsplit("/",1)[-1])
        if path == "/api/v1/intelligence/pairings" and method == "POST":
            return await self.intelligence_pairing(request, user)
        if path == "/api/v1/intelligence/devices" and method == "GET":
            return await self.intelligence_devices(uid)
        if path == "/api/v1/intelligence/telemetry" and method == "GET":
            return await self.intelligence_telemetry(uid)
        if path.startswith("/api/v1/intelligence/devices/") and path.endswith("/background") and method == "POST":
            device_id = path[len("/api/v1/intelligence/devices/"):-len("/background")].strip("/")
            if device_id and "/" not in device_id:
                return await self.intelligence_background(request, user, device_id)
            return json_response({"error":"invalid_device_id"},400)
        if path == "/api/v1/intelligence/scans" and method == "GET":
            return await self.intelligence_scans(uid)
        if path == "/api/v1/intelligence/scans" and method == "POST":
            return await self.intelligence_queue_scan(request, user)
        if path == "/api/v1/intelligence/alerts" and method == "GET":
            return await self.intelligence_alerts(uid)
        if path == "/api/v1/billing/checkout" and method == "POST":
            return await self.create_checkout(request, user)
        if path == "/api/v1/billing/portal" and method == "POST":
            return await self.create_billing_portal(request, user)
        app_record_parts = path.strip("/").split("/")
        if len(app_record_parts) in {5, 6} and app_record_parts[:3] == ["api", "v1", "apps"] and app_record_parts[4] == "records":
            app_id = app_record_parts[3]
            if app_id not in APP_RECORD_TYPES:
                return json_response({"error":"unknown_app"},400)
            if len(app_record_parts) == 5 and method == "GET":
                return await self.list_app_records(uid, app_id, parsed.query)
            if len(app_record_parts) == 5 and method == "POST":
                return await self.create_app_record(request, user, app_id)
            if len(app_record_parts) == 6 and method == "PATCH":
                return await self.update_app_record(request, user, app_id, app_record_parts[5])
            if len(app_record_parts) == 6 and method == "DELETE":
                return await self.delete_app_record(request, user, app_id, app_record_parts[5])
        if path == "/api/v1/workspaces" and method == "GET":
            return await self.list_workspaces(uid, parsed.query)
        if path == "/api/v1/workspaces" and method == "POST":
            return await self.create_workspace(request, user)
        if path.startswith("/api/v1/workspaces/") and method == "PATCH":
            return await self.update_workspace(request, user, path.rsplit("/",1)[-1])
        if path == "/api/v1/apps" and method == "GET":
            return await self.portfolio(uid)
        if path == "/api/v1/backups/versions" and method == "GET":
            return await self.backup_versions(uid, parsed.query)
        if path == "/api/v1/backups" and method == "GET":
            return await self.list_backups(uid, parsed.query)
        if path == "/api/v1/backups" and method == "POST":
            return await self.create_backup(request, user)
        if path.startswith("/api/v1/backups/") and path.endswith("/restore") and method == "POST":
            return await self.restore_backup(request, user, path.split("/")[-2])
        if path == "/api/v1/bounty/policy/import" and method == "POST":
            return await self.import_policy(request, user)
        if path == "/api/v1/bounty/programs" and method == "GET":
            return await self.list_programs(uid)
        if path == "/api/v1/bounty/programs" and method == "POST":
            return await self.create_program(request, user)
        if path.startswith("/api/v1/bounty/programs/") and path.endswith("/review") and method == "POST":
            return await self.review_program(request, user, path.split("/")[-2])
        if path == "/api/v1/bounty/findings" and method == "GET":
            return await self.list_findings(uid)
        if path == "/api/v1/bounty/findings" and method == "POST":
            return await self.create_finding(request, user)
        if path == "/api/v1/bounty/stats" and method == "GET":
            return await self.bounty_stats(uid)
        if path == "/api/v1/bounty/targets" and method == "GET":
            return await self.bounty_targets(uid)
        if path == "/api/v1/entitlements/me" and method == "GET":
            return await self.entitlements(user)
        if path == "/api/v1/command/agents" and method == "GET":
            return json_response({"agents":[{"name":a,"domain":v.domain} for a,v in AGENTS.items()]})
        if path == "/api/v1/command/tasks" and method == "GET":
            rows = await self.db_all("SELECT task_id,kind,payload_json,status,result_json,created_at,updated_at FROM agent_tasks WHERE user_id=? ORDER BY created_at DESC LIMIT 100", uid)
            return json_response({"tasks":[self.task_view(row) for row in rows]})
        if path == "/api/v1/command/tasks" and method == "POST":
            return await self.create_task(request,user)
        if path == "/api/v1/command/overview" and method == "GET":
            return await self.command_overview(uid)
        if path == "/api/v1/command/policy/check" and method == "POST":
            return await self.policy_check(request,user)
        if path == "/api/v1/command/learning/run" and method == "POST":
            return await self.learning_run(request,user)
        if path == "/api/v1/fleet/policies" and method == "GET":
            return await self.fleet_policies(uid)
        if path == "/api/v1/fleet/retention" and method == "GET":
            return await self.fleet_retention(uid)
        if path == "/api/v1/command/health" and method == "GET":
            return json_response({
                "ok": True,
                "service": "nova-command",
                "sentinelMode": "authorized_scope_and_review_gated_autofix",
                "referencePlanes": ["github", "google-cloud", "aws", "cloudflare"],
            })
        if path == "/api/v1/admin/overview" and method == "GET":
            return await self.admin_overview(user)
        return json_response({"error":"not_found"},404)

    async def intelligence_device(self, request):
        header = str(request.headers.get("authorization") or "")
        token = header[7:].strip() if header.lower().startswith("bearer ") else ""
        if len(token) < 32: return None
        digest = hashlib.sha256(token.encode()).hexdigest()
        row = await self.db_first("SELECT device_id,user_id,name,platform,background_enabled FROM intelligence_devices WHERE token_hash=? AND revoked_at IS NULL", digest)
        return row

    async def intelligence_pairing(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        code = secrets.token_urlsafe(9)
        digest = hashlib.sha256(code.encode()).hexdigest()
        now = int(time.time())
        await self.db_run("INSERT INTO intelligence_pairings(pairing_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)",digest,user["user_id"],now+600,now_text())
        return json_response({"code":code,"expires_in":600})

    async def intelligence_pair(self, request):
        data=await self.read_body(request); code=str(data.get("code","")).strip()
        if not code or len(code)>80: return json_response({"error":"invalid_pairing_code"},400)
        digest=hashlib.sha256(code.encode()).hexdigest(); now=int(time.time())
        pairing=await self.db_first("DELETE FROM intelligence_pairings WHERE pairing_hash=? AND expires_at>? RETURNING user_id",digest,now)
        if not pairing: return json_response({"error":"pairing_code_invalid_or_expired"},400)
        device_id=str(uuid.uuid4()); token=secrets.token_urlsafe(40)
        name=str(data.get("name","NOVA endpoint")).strip()[:120] or "NOVA endpoint"
        platform_name=str(data.get("platform","unknown")).strip()[:160] or "unknown"
        await self.db_run("INSERT INTO intelligence_devices(device_id,user_id,name,platform,token_hash,background_enabled,last_seen,created_at) VALUES(?,?,?,?,?,0,?,?)",
                          device_id,pairing["user_id"],name,platform_name,hashlib.sha256(token.encode()).hexdigest(),now,now_text())
        await self.audit(pairing["user_id"],"intelligence.device.paired",device_id,{"platform":platform_name})
        return json_response({"device_id":device_id,"token":token},201)

    async def intelligence_devices(self, uid):
        rows=await self.db_all("SELECT device_id,name,platform,background_enabled,last_seen,created_at FROM intelligence_devices WHERE user_id=? AND revoked_at IS NULL ORDER BY last_seen DESC",uid)
        return json_response({"devices":[{"deviceId":r["device_id"],"name":r["name"],"platform":r["platform"],"backgroundEnabled":bool(r["background_enabled"]),"lastSeen":int(r["last_seen"]),"createdAt":r["created_at"]} for r in rows]})

    async def intelligence_telemetry(self, uid):
        rows=await self.db_all("SELECT h.device_id,d.name,h.sampled_at,h.cpu_percent,h.memory_percent,h.disk_percent,h.network_upload_bps,h.network_download_bps,h.process_count,h.interfaces_json FROM intelligence_telemetry_history h JOIN intelligence_devices d ON d.device_id=h.device_id WHERE d.user_id=? AND d.revoked_at IS NULL ORDER BY h.sampled_at DESC LIMIT 240",uid)
        rows.reverse()
        return json_response({"samples":[{"deviceId":r["device_id"],"name":r["name"],"sampledAt":int(r["sampled_at"]),"cpuPercent":float(r["cpu_percent"]),"memoryPercent":float(r["memory_percent"]),"diskPercent":float(r["disk_percent"]),"networkUploadBps":float(r["network_upload_bps"]),"networkDownloadBps":float(r["network_download_bps"]),"processCount":int(r["process_count"]),"interfaces":json_value(r.get("interfaces_json"),[])} for r in rows]})

    async def intelligence_background(self, request, user, device_id):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request)
        if not isinstance(data.get("enabled"),bool): return json_response({"error":"enabled_boolean_required"},400)
        device=await self.db_first("SELECT device_id FROM intelligence_devices WHERE device_id=? AND user_id=? AND revoked_at IS NULL",device_id,user["user_id"])
        if not device: return json_response({"error":"device_not_found"},404)
        await self.db_run("UPDATE intelligence_devices SET background_enabled=? WHERE device_id=? AND user_id=? AND revoked_at IS NULL",int(data["enabled"]),device_id,user["user_id"])
        return json_response({"ok":True,"enabled":data["enabled"]})

    async def intelligence_heartbeat(self, request):
        device=await self.intelligence_device(request)
        if not device: return json_response({"error":"device_authentication_required"},401)
        data=await self.read_body(request); telemetry=data.get("telemetry")
        if not isinstance(telemetry,dict) or len(json.dumps(telemetry).encode())>20000: return json_response({"error":"invalid_telemetry"},400)
        safe={k:telemetry.get(k) for k in ("platform","hostname","cpu_percent","memory_percent","disk_percent","network_upload_bps","network_download_bps","interfaces","process_count","sampled_at")}
        for key in ("cpu_percent","memory_percent","disk_percent"):
            try: safe[key]=max(0,min(100,float(safe.get(key,0))))
            except Exception: safe[key]=0
        for key in ("network_upload_bps","network_download_bps"):
            try: safe[key]=max(0,min(1e12,float(safe.get(key,0))))
            except Exception: safe[key]=0
        try: safe["process_count"]=max(0,min(100000,int(safe.get("process_count",0))))
        except Exception: safe["process_count"]=0
        raw_interfaces=safe.get("interfaces") if isinstance(safe.get("interfaces"),list) else []
        safe["interfaces"]=[{"name":str(x.get("name",""))[:80],"is_up":bool(x.get("is_up")),"speed_mbps":max(0,min(100000,int(x.get("speed_mbps",0) or 0)))} for x in raw_interfaces[:32] if isinstance(x,dict)]
        now=int(time.time())
        if device["background_enabled"] and "cpu_percent" in telemetry and "memory_percent" in telemetry:
            await self.db_run("INSERT INTO intelligence_telemetry_history(sample_id,device_id,sampled_at,cpu_percent,memory_percent,disk_percent,network_upload_bps,network_download_bps,process_count,interfaces_json) VALUES(?,?,?,?,?,?,?,?,?,?)",str(uuid.uuid4()),device["device_id"],now,safe["cpu_percent"],safe["memory_percent"],safe["disk_percent"],safe["network_upload_bps"],safe["network_download_bps"],safe["process_count"],json.dumps(safe["interfaces"]))
        previous=await self.db_first("SELECT payload_json FROM intelligence_telemetry WHERE device_id=?",device["device_id"])
        await self.db_run("INSERT INTO intelligence_telemetry(device_id,payload_json,updated_at) VALUES(?,?,?) ON CONFLICT(device_id) DO UPDATE SET payload_json=excluded.payload_json,updated_at=excluded.updated_at",device["device_id"],json.dumps(safe),now)
        await self.db_run("UPDATE intelligence_devices SET last_seen=? WHERE device_id=?",now,device["device_id"])
        if previous:
            old=json_value(previous["payload_json"],{})
            if float(safe["cpu_percent"])>95 and float(old.get("cpu_percent",0))<80:
                aid=str(uuid.uuid4())
                await self.db_run("INSERT INTO intelligence_alerts(alert_id,user_id,device_id,kind,severity,title,detail,confirmed,created_at) VALUES(?,?,?,?,?,?,?,?,?)",aid,device["user_id"],device["device_id"],"behavioral_anomaly","medium","Unusually high CPU activity","CPU utilization rose above 95%. Review running applications; this is not a malware detection.",0,now_text())
            old_count=int(old.get("process_count",0) or 0); new_count=int(safe.get("process_count",0) or 0)
            if old_count>=20 and new_count-old_count>=max(15,int(old_count*0.5)):
                aid=str(uuid.uuid4())
                await self.db_run("INSERT INTO intelligence_alerts(alert_id,user_id,device_id,kind,severity,title,detail,confirmed,created_at) VALUES(?,?,?,?,?,?,?,?,?)",aid,device["user_id"],device["device_id"],"process_graph_anomaly","medium","Unusual process-count increase",f"Observed process count rose from {old_count} to {new_count}. This is a behavioral indicator only, not a malware detection.",0,now_text())
        return json_response({"ok":True,"backgroundEnabled":bool(device["background_enabled"])})

    async def engineering_agent_claim(self, request):
        device = await self.intelligence_device(request)
        if not device:
            return json_response({"error":"device_authentication_required"},401)
        now = int(time.time())
        await self.db_run("UPDATE intelligence_devices SET last_seen=? WHERE device_id=?",now,device["device_id"])
        await self.db_run("UPDATE engineering_tasks SET status='queued',device_id=NULL,lease_expires_at=NULL,updated_at=? WHERE device_id=? AND status='leased' AND lease_expires_at<?",now_text(),device["device_id"],now)
        row = await self.db_first("SELECT task_id,model,prompt FROM engineering_tasks WHERE user_id=? AND target_device_id=? AND status='queued' ORDER BY created_at LIMIT 1",device["user_id"],device["device_id"])
        if not row:
            return json_response({"tasks":[]})
        leased = await self.db_first("UPDATE engineering_tasks SET status='leased',device_id=?,lease_expires_at=?,attempts=attempts+1,updated_at=? WHERE task_id=? AND status='queued' RETURNING task_id,model,prompt,attempts",device["device_id"],now+1800,now_text(),row["task_id"])
        if not leased:
            return json_response({"tasks":[]})
        await self.db_run("INSERT INTO engineering_task_events(event_id,task_id,user_id,event_type,detail,created_at) VALUES(?,?,?,?,?,?)",str(uuid.uuid4()),leased["task_id"],device["user_id"],"leased",device["device_id"],now_text())
        return json_response({"tasks":[{"task_id":leased["task_id"],"model":leased["model"],"prompt":leased["prompt"],"attempt":int(leased["attempts"])}]})

    async def engineering_agent_result(self, request):
        device = await self.intelligence_device(request)
        if not device:
            return json_response({"error":"device_authentication_required"},401)
        data = await self.read_body(request)
        task_id = str(data.get("task_id",""))[:80]
        status = str(data.get("status",""))
        result = str(data.get("result",""))
        error = str(data.get("error",""))
        if not task_id or status not in {"completed","failed"} or len(result.encode())>200000 or len(error)>2000:
            return json_response({"error":"invalid_task_result"},400)
        task = await self.db_first("SELECT task_id FROM engineering_tasks WHERE task_id=? AND user_id=? AND device_id=? AND status='leased'",task_id,device["user_id"],device["device_id"])
        if not task:
            return json_response({"error":"task_not_found_or_lease_expired"},404)
        now = now_text()
        await self.db_run("UPDATE engineering_tasks SET status=?,result=?,error=?,lease_expires_at=NULL,updated_at=? WHERE task_id=? AND device_id=?",status,result,error,now,task_id,device["device_id"])
        await self.db_run("INSERT INTO engineering_task_events(event_id,task_id,user_id,event_type,detail,created_at) VALUES(?,?,?,?,?,?)",str(uuid.uuid4()),task_id,device["user_id"],status,error[:500],now)
        await self.audit(device["user_id"],"engineering.task."+status,task_id,{"device_id":device["device_id"]})
        return json_response({"ok":True})

    async def engineering_task_create(self, request, user):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        device_id = str(data.get("device_id",""))[:80]
        model = str(data.get("model","")).strip()[:120]
        prompt = str(data.get("prompt","")).strip()
        if not device_id or not model or not prompt or len(prompt.encode())>24000:
            return json_response({"error":"device_model_and_prompt_required"},400)
        device = await self.db_first("SELECT device_id FROM intelligence_devices WHERE device_id=? AND user_id=? AND revoked_at IS NULL",device_id,user["user_id"])
        if not device:
            return json_response({"error":"device_not_found"},404)
        count = await self.db_first("SELECT COUNT(*) AS count FROM engineering_tasks WHERE user_id=? AND status IN ('queued','leased')",user["user_id"])
        if int(count["count"])>=20:
            return json_response({"error":"active_task_limit_reached"},429)
        task_id = str(uuid.uuid4()); now = now_text()
        await self.db_run("INSERT INTO engineering_tasks(task_id,user_id,target_device_id,model,prompt,status,created_at,updated_at) VALUES(?,?,?,?,?,'queued',?,?)",task_id,user["user_id"],device_id,model,prompt,now,now)
        await self.db_run("INSERT INTO engineering_task_events(event_id,task_id,user_id,event_type,detail,created_at) VALUES(?,?,?,?,?,?)",str(uuid.uuid4()),task_id,user["user_id"],"queued",device_id,now)
        await self.audit(user["user_id"],"engineering.task.queued",task_id,{"device_id":device_id,"model":model})
        return json_response({"task":{"taskId":task_id,"status":"queued","model":model,"createdAt":now}},202)

    async def engineering_task_list(self, uid):
        rows = await self.db_all("SELECT task_id,model,prompt,status,result,error,attempts,created_at,updated_at FROM engineering_tasks WHERE user_id=? ORDER BY created_at DESC LIMIT 100",uid)
        return json_response({"tasks":[{"taskId":r["task_id"],"model":r["model"],"prompt":r["prompt"],"status":r["status"],"result":r["result"],"error":r["error"],"attempts":int(r["attempts"]),"createdAt":r["created_at"],"updatedAt":r["updated_at"]} for r in rows]})

    async def engineering_task_cancel(self, request, user, task_id):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        row = await self.db_first("SELECT task_id,status FROM engineering_tasks WHERE task_id=? AND user_id=?",task_id,user["user_id"])
        if not row:
            return json_response({"error":"task_not_found"},404)
        if row["status"] not in {"queued","leased"}:
            return json_response({"error":"task_not_cancellable"},409)
        await self.db_run("UPDATE engineering_tasks SET status='cancelled',lease_expires_at=NULL,updated_at=? WHERE task_id=? AND user_id=?",now_text(),task_id,user["user_id"])
        await self.db_run("INSERT INTO engineering_task_events(event_id,task_id,user_id,event_type,detail,created_at) VALUES(?,?,?,?,?,?)",str(uuid.uuid4()),task_id,user["user_id"],"cancelled","Cancelled by user",now_text())
        await self.audit(user["user_id"],"engineering.task.cancelled",task_id,{})
        return json_response({"ok":True,"status":"cancelled"})

    async def intelligence_commands(self, request):
        device=await self.intelligence_device(request)
        if not device: return json_response({"error":"device_authentication_required"},401)
        await self.db_run("UPDATE intelligence_devices SET last_seen=? WHERE device_id=?",int(time.time()),device["device_id"])
        rows=await self.db_all("SELECT scan_id FROM intelligence_scans WHERE device_id=? AND status='queued' ORDER BY created_at LIMIT 3",device["device_id"])
        commands=[]
        for row in rows:
            await self.db_run("UPDATE intelligence_scans SET status='running',updated_at=? WHERE scan_id=? AND status='queued'",now_text(),row["scan_id"])
            commands.append({"kind":"scan","scan_id":row["scan_id"]})
        return json_response({"commands":commands})

    async def intelligence_scan_results(self, request):
        device=await self.intelligence_device(request)
        if not device: return json_response({"error":"device_authentication_required"},401)
        data=await self.read_body(request); scan_id=str(data.get("scan_id","")); result=data.get("result")
        if not isinstance(result,dict) or len(json.dumps(result).encode())>20000: return json_response({"error":"invalid_scan_result"},400)
        scan=await self.db_first("SELECT scan_id FROM intelligence_scans WHERE scan_id=? AND device_id=? AND user_id=?",scan_id,device["device_id"],device["user_id"])
        if not scan: return json_response({"error":"scan_not_found"},404)
        status=str(result.get("status","error"))
        if status not in {"completed","unavailable","error"}: status="error"
        engine=str(result.get("engine",""))[:80]
        serialized=json.dumps(result)
        await self.db_run("UPDATE intelligence_scans SET status=?,engine=?,result_json=?,updated_at=? WHERE scan_id=?",status,engine,serialized,now_text(),scan_id)
        detections=result.get("detections",[])
        if isinstance(detections,list):
            for item in detections[:100]:
                title=str(item if isinstance(item,str) else item.get("ThreatName","Threat reported by antivirus"))[:180]
                aid=str(uuid.uuid4())
                await self.db_run("INSERT INTO intelligence_alerts(alert_id,user_id,device_id,kind,severity,title,detail,confirmed,created_at) VALUES(?,?,?,?,?,?,?,?,?)",aid,device["user_id"],device["device_id"],"antivirus_detection","high",title,"Reported by "+engine+" local scanner. Review the antivirus quarantine and event details.",1,now_text())
        await self.audit(device["user_id"],"intelligence.scan.completed",scan_id,{"engine":engine,"status":status,"detection_count":len(detections) if isinstance(detections,list) else 0})
        return json_response({"ok":True})

    async def intelligence_scans(self, uid):
        rows=await self.db_all("SELECT scan_id,device_id,status,engine,result_json,created_at,updated_at FROM intelligence_scans WHERE user_id=? ORDER BY created_at DESC LIMIT 50",uid)
        return json_response({"scans":[{"scanId":r["scan_id"],"deviceId":r["device_id"],"status":r["status"],"engine":r["engine"],"result":json_value(r["result_json"],{}),"createdAt":r["created_at"],"updatedAt":r["updated_at"]} for r in rows]})

    async def intelligence_queue_scan(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request); device_id=str(data.get("device_id",""))
        device=await self.db_first("SELECT device_id FROM intelligence_devices WHERE device_id=? AND user_id=? AND revoked_at IS NULL",device_id,user["user_id"])
        if not device: return json_response({"error":"device_not_found"},404)
        scan_id=str(uuid.uuid4()); now=now_text()
        await self.db_run("INSERT INTO intelligence_scans(scan_id,user_id,device_id,status,created_at,updated_at) VALUES(?,?,?,'queued',?,?)",scan_id,user["user_id"],device_id,now,now)
        await self.audit(user["user_id"],"intelligence.scan.queued",scan_id,{"device_id":device_id})
        return json_response({"scanId":scan_id,"status":"queued"},202)

    async def intelligence_alerts(self, uid):
        rows=await self.db_all("SELECT alert_id,device_id,kind,severity,title,detail,confirmed,created_at,acknowledged_at FROM intelligence_alerts WHERE user_id=? ORDER BY created_at DESC LIMIT 100",uid)
        return json_response({"alerts":[{"alertId":r["alert_id"],"deviceId":r["device_id"],"kind":r["kind"],"severity":r["severity"],"title":r["title"],"detail":r["detail"],"confirmed":bool(r["confirmed"]),"createdAt":r["created_at"],"acknowledgedAt":r["acknowledged_at"]} for r in rows]})

    def workspace_view(self, row):
        return {"workspaceId":row["workspace_id"],"appId":row["app_id"],"name":row["name"],
                "data":json_value(row["data_json"],{}),"createdAt":row["created_at"],"updatedAt":row["updated_at"]}

    def backup_view(self, row):
        return {"backupId":row["backup_id"],"workspaceId":row["workspace_id"],"appId":row["app_id"],
                "version":int(row["version_no"]),"label":row["label"],"createdAt":row["created_at"],
                "dataBytes":len(row["data_json"].encode())}

    async def list_workspaces(self, uid, query):
        from urllib.parse import parse_qs
        app_id = parse_qs(query).get("app_id",[""])[0]
        if app_id and app_id not in APP_IDS:
            return json_response({"error":"unknown_app"},400)
        rows = await self.db_all(
            "SELECT workspace_id,app_id,name,data_json,created_at,updated_at FROM workspaces WHERE user_id=? AND (?='' OR app_id=?) ORDER BY updated_at DESC",
            uid, app_id, app_id,
        )
        return json_response({"workspaces":[self.workspace_view(row) for row in rows]})

    async def create_workspace(self, request, user):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        app_id = str(data.get("app_id", ""))
        name = str(data.get("name", "")).strip()
        content = data.get("data", {"entries":[]})
        if app_id not in APP_IDS or not name or len(name)>120 or not isinstance(content,dict):
            return json_response({"error":"invalid_workspace"},400)
        serialized = json.dumps(content,separators=(",",":"))
        if len(serialized.encode()) > 65536:
            return json_response({"error":"workspace_data_too_large"},413)
        workspace_id = str(uuid.uuid4()); now = now_text()
        await self.db_run("INSERT INTO workspaces(workspace_id,user_id,app_id,name,data_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
                          workspace_id,user["user_id"],app_id,name,serialized,now,now)
        await self.audit(user["user_id"],"workspace.created",workspace_id,{"app_id":app_id})
        row = await self.db_first("SELECT workspace_id,app_id,name,data_json,created_at,updated_at FROM workspaces WHERE workspace_id=? AND user_id=?",workspace_id,user["user_id"])
        return json_response({"workspace":self.workspace_view(row)},201)

    async def update_workspace(self, request, user, workspace_id):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        content = data.get("data")
        if not isinstance(content,dict):
            return json_response({"error":"workspace_data_must_be_an_object"},400)
        serialized = json.dumps(content,separators=(",",":"))
        if len(serialized.encode()) > 65536:
            return json_response({"error":"workspace_data_too_large"},413)
        now = now_text()
        await self.db_run("UPDATE workspaces SET data_json=?,updated_at=? WHERE workspace_id=? AND user_id=?",
                          serialized,now,workspace_id,user["user_id"])
        row = await self.db_first("SELECT workspace_id,app_id,name,data_json,created_at,updated_at FROM workspaces WHERE workspace_id=? AND user_id=?",
                                  workspace_id,user["user_id"])
        if not row:
            return json_response({"error":"workspace_not_found"},404)
        await self.audit(user["user_id"],"workspace.updated",workspace_id,{"app_id":row["app_id"]})
        return json_response({"workspace":self.workspace_view(row)})

    def app_record_view(self, row):
        return {
            "id": row["record_id"], "appId": row["app_id"], "type": row["record_type"],
            "title": row["title"], "data": json_value(row["data_json"], {}),
            "version": int(row["version"]), "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    def valid_app_record(self, app_id, record_type, title, content):
        return (
            app_id in APP_RECORD_TYPES
            and record_type in APP_RECORD_TYPES.get(app_id, set())
            and isinstance(title, str) and 1 <= len(title.strip()) <= 160
            and isinstance(content, dict)
        )

    async def list_app_records(self, uid, app_id, query):
        from urllib.parse import parse_qs
        params = parse_qs(query)
        record_type = params.get("type", [""])[0]
        if record_type and record_type not in APP_RECORD_TYPES[app_id]:
            return json_response({"error":"invalid_record_type"},400)
        try:
            limit = min(100, max(1, int(params.get("limit", ["50"])[0])))
        except (TypeError, ValueError):
            return json_response({"error":"invalid_limit"},400)
        rows = await self.db_all(
            "SELECT record_id,app_id,record_type,title,data_json,version,created_at,updated_at "
            "FROM app_records WHERE user_id=? AND app_id=? AND (?='' OR record_type=?) "
            "ORDER BY updated_at DESC LIMIT ?",
            uid, app_id, record_type, record_type, limit,
        )
        return json_response({"records":[self.app_record_view(row) for row in rows], "limit":limit})

    async def create_app_record(self, request, user, app_id):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        record_type = str(data.get("type", ""))
        title = str(data.get("title", "")).strip()
        content = data.get("data", {})
        if not self.valid_app_record(app_id, record_type, title, content):
            return json_response({"error":"invalid_app_record"},400)
        serialized = json.dumps(content, separators=(",",":"), ensure_ascii=False)
        if len(serialized.encode("utf-8")) > 32768:
            return json_response({"error":"record_data_too_large"},413)
        record_id = str(uuid.uuid4())
        now = now_text()
        await self.db_run(
            "INSERT INTO app_records(record_id,user_id,app_id,record_type,title,data_json,version,created_at,updated_at) "
            "VALUES(?,?,?,?,?,?,1,?,?)",
            record_id, user["user_id"], app_id, record_type, title, serialized, now, now,
        )
        await self.audit(user["user_id"], "app_record.created", record_id, {"app_id":app_id,"type":record_type})
        row = await self.db_first(
            "SELECT record_id,app_id,record_type,title,data_json,version,created_at,updated_at "
            "FROM app_records WHERE record_id=? AND user_id=? AND app_id=?",
            record_id, user["user_id"], app_id,
        )
        return json_response({"record":self.app_record_view(row)},201)

    async def update_app_record(self, request, user, app_id, record_id):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        try:
            expected_version = int(data.get("version", 0))
        except (TypeError, ValueError):
            expected_version = 0
        if expected_version < 1:
            return json_response({"error":"record_version_required"},400)
        current = await self.db_first(
            "SELECT record_id,record_type,title,data_json,version FROM app_records "
            "WHERE record_id=? AND user_id=? AND app_id=?",
            record_id, user["user_id"], app_id,
        )
        if not current:
            return json_response({"error":"record_not_found"},404)
        if int(current["version"]) != expected_version:
            return json_response({"error":"record_version_conflict","current_version":int(current["version"])},409)
        title = str(data.get("title", current["title"])).strip()
        content = data.get("data", json_value(current["data_json"], {}))
        if not self.valid_app_record(app_id, current["record_type"], title, content):
            return json_response({"error":"invalid_app_record"},400)
        serialized = json.dumps(content, separators=(",",":"), ensure_ascii=False)
        if len(serialized.encode("utf-8")) > 32768:
            return json_response({"error":"record_data_too_large"},413)
        now = now_text()
        result = await self.db_run(
            "UPDATE app_records SET title=?,data_json=?,version=version+1,updated_at=? "
            "WHERE record_id=? AND user_id=? AND app_id=? AND version=?",
            title, serialized, now, record_id, user["user_id"], app_id, expected_version,
        )
        changes = int(getattr(getattr(result, "meta", None), "changes", 0) or 0)
        if changes != 1:
            latest = await self.db_first("SELECT version FROM app_records WHERE record_id=? AND user_id=? AND app_id=?", record_id, user["user_id"], app_id)
            return json_response({"error":"record_version_conflict","current_version":int(latest["version"]) if latest else None},409)
        await self.audit(user["user_id"], "app_record.updated", record_id, {"app_id":app_id,"version":expected_version+1})
        row = await self.db_first(
            "SELECT record_id,app_id,record_type,title,data_json,version,created_at,updated_at "
            "FROM app_records WHERE record_id=? AND user_id=? AND app_id=?",
            record_id, user["user_id"], app_id,
        )
        return json_response({"record":self.app_record_view(row)})

    async def delete_app_record(self, request, user, app_id, record_id):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        try:
            expected_version = int(data.get("version", 0))
        except (TypeError, ValueError):
            expected_version = 0
        if expected_version < 1:
            return json_response({"error":"record_version_required"},400)
        result = await self.db_run(
            "DELETE FROM app_records WHERE record_id=? AND user_id=? AND app_id=? AND version=?",
            record_id, user["user_id"], app_id, expected_version,
        )
        changes = int(getattr(getattr(result, "meta", None), "changes", 0) or 0)
        if changes != 1:
            return json_response({"error":"record_not_found_or_version_conflict"},409)
        await self.audit(user["user_id"], "app_record.deleted", record_id, {"app_id":app_id,"version":expected_version})
        return json_response({"ok":True,"deleted_id":record_id})

    async def portfolio(self, uid):
        workspaces = await self.db_all("SELECT app_id,COUNT(*) AS count FROM workspaces WHERE user_id=? GROUP BY app_id",uid)
        backup_rows = await self.db_all("SELECT app_id,COUNT(*) AS count,MAX(created_at) AS latest FROM workspace_backups WHERE user_id=? GROUP BY app_id",uid)
        workspace_counts = {row["app_id"]:int(row["count"]) for row in workspaces}
        backup_counts = {row["app_id"]:row for row in backup_rows}
        apps = []
        for app in APP_CATALOG:
            backup = backup_counts.get(app["id"],{})
            apps.append({**app,"workspaceCount":workspace_counts.get(app["id"],0),
                         "backupCount":int(backup.get("count",0)),"latestBackup":backup.get("latest")})
        versions = await self.backup_versions_data(uid, "")
        bounty = await self.bounty_stats_data(uid)
        return json_response({"apps":apps,"versions":versions,"bounty":bounty})

    async def backup_versions_data(self, uid, app_id):
        rows = await self.db_all(
            "SELECT version_no,COUNT(*) AS count,MAX(created_at) AS latest FROM workspace_backups WHERE user_id=? AND (?='' OR app_id=?) GROUP BY version_no",
            uid,app_id,app_id,
        )
        found = {int(row["version_no"]):row for row in rows}
        result = []
        for slot in VERSION_SLOTS:
            row = found.get(slot["version"],{})
            result.append({**slot,"backupCount":int(row.get("count",0)),"latestBackup":row.get("latest")})
        return result

    async def backup_versions(self, uid, query):
        from urllib.parse import parse_qs
        app_id = parse_qs(query).get("app_id",[""])[0]
        if app_id and app_id not in APP_IDS:
            return json_response({"error":"unknown_app"},400)
        return json_response({"versions":await self.backup_versions_data(uid,app_id)})

    async def list_backups(self, uid, query):
        from urllib.parse import parse_qs
        args = parse_qs(query); app_id = args.get("app_id",[""])[0]
        workspace_id = args.get("workspace_id",[""])[0]
        if app_id and app_id not in APP_IDS:
            return json_response({"error":"unknown_app"},400)
        rows = await self.db_all(
            "SELECT backup_id,workspace_id,app_id,version_no,label,data_json,created_at FROM workspace_backups WHERE user_id=? AND (?='' OR app_id=?) AND (?='' OR workspace_id=?) ORDER BY created_at DESC LIMIT 200",
            uid,app_id,app_id,workspace_id,workspace_id,
        )
        return json_response({"backups":[self.backup_view(row) for row in rows]})

    async def create_backup(self, request, user, label_override=None):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        workspace_id = str(data.get("workspace_id", ""))
        try:
            version = int(data.get("version_no", 1))
        except Exception:
            version = 0
        if version < 1 or version > 10:
            return json_response({"error":"version_must_be_1_to_10"},400)
        workspace = await self.db_first("SELECT workspace_id,app_id,data_json FROM workspaces WHERE workspace_id=? AND user_id=?",
                                        workspace_id,user["user_id"])
        if not workspace:
            return json_response({"error":"workspace_not_found"},404)
        backup_id = str(uuid.uuid4()); now = now_text()
        label = label_override or str(data.get("label", "")).strip() or f"NOVA {version} snapshot"
        await self.db_run("INSERT INTO workspace_backups(backup_id,user_id,workspace_id,app_id,version_no,label,data_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
                          backup_id,user["user_id"],workspace_id,workspace["app_id"],version,label[:120],workspace["data_json"],now)
        await self.audit(user["user_id"],"backup.created",backup_id,{"app_id":workspace["app_id"],"version":version})
        row = await self.db_first("SELECT backup_id,workspace_id,app_id,version_no,label,data_json,created_at FROM workspace_backups WHERE backup_id=? AND user_id=?",backup_id,user["user_id"])
        return json_response({"backup":self.backup_view(row)},201)

    async def restore_backup(self, request, user, backup_id):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        if data.get("confirm") is not True:
            return json_response({"error":"restore_confirmation_required"},400)
        backup = await self.db_first("SELECT backup_id,workspace_id,app_id,version_no,data_json FROM workspace_backups WHERE backup_id=? AND user_id=?",backup_id,user["user_id"])
        if not backup:
            return json_response({"error":"backup_not_found"},404)
        current = await self.db_first("SELECT data_json FROM workspaces WHERE workspace_id=? AND user_id=?",backup["workspace_id"],user["user_id"])
        if not current:
            return json_response({"error":"workspace_not_found"},404)
        now = now_text(); safety_id = str(uuid.uuid4())
        await self.db_run("INSERT INTO workspace_backups(backup_id,user_id,workspace_id,app_id,version_no,label,data_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
                          safety_id,user["user_id"],backup["workspace_id"],backup["app_id"],int(backup["version_no"]),"Before restore",current["data_json"],now)
        await self.db_run("UPDATE workspaces SET data_json=?,updated_at=? WHERE workspace_id=? AND user_id=?",
                          backup["data_json"],now,backup["workspace_id"],user["user_id"])
        await self.audit(user["user_id"],"backup.restored",backup_id,{"workspace_id":backup["workspace_id"],"safety_backup_id":safety_id})
        return json_response({"ok":True,"workspace_id":backup["workspace_id"],"safety_backup_id":safety_id})

    def canonical_host(self, value):
        raw = str(value or "").strip().lower()
        if not raw or len(raw)>300:
            return ""
        parsed = urlparse(raw if "://" in raw else "//"+raw)
        host = (parsed.hostname or "").rstrip(".").lower()
        if not host or ".." in host or re.fullmatch(r"[0-9.]+",host):
            return ""
        return host

    def target_matches(self, target, rule):
        wanted = self.canonical_host(rule.lstrip("*."))
        candidate = self.canonical_host(target)
        if not wanted or not candidate:
            return False
        if str(rule).strip().startswith("*."):
            return candidate != wanted and candidate.endswith("."+wanted)
        return candidate == wanted

    def in_scope(self, asset, includes, excludes):
        if any(self.target_matches(asset, rule) for rule in excludes):
            return False
        return any(self.target_matches(asset, rule) for rule in includes)

    def program_view(self, row):
        return {"programId":row["program_id"],"name":row["name"],"programUrl":row["program_url"],
                "policyUrl":row["policy_url"],"policySnapshotId":row.get("policy_snapshot_id"),
                "scopeVersion":row["scope_version"],"assets":json_value(row["assets_json"],[]),
                "excludedAssets":json_value(row["excluded_assets_json"],[]),"expiresAt":row["expires_at"],
                "scopeReviewStatus":row["scope_review_status"],"createdAt":row["created_at"]}

    async def list_programs(self, uid):
        rows = await self.db_all("SELECT * FROM bounty_programs WHERE user_id=? ORDER BY created_at DESC LIMIT 200",uid)
        return json_response({"programs":[self.program_view(row) for row in rows]})

    async def create_program(self, request, user):
        if not self.origin_allowed(request):
            return json_response({"error":"trusted_origin_required"},403)
        data = await self.read_body(request)
        name = str(data.get("name", "")).strip()
        program_url = str(data.get("program_url", "")).strip()
        policy_url = str(data.get("policy_url", "")).strip()
        scope_version = str(data.get("scope_version", "")).strip()
        expires_at = str(data.get("expires_at", "")).strip()
        assets = data.get("assets",[])
        excluded = data.get("excluded_assets",[])
        if isinstance(assets,str): assets = [line.strip() for line in assets.splitlines() if line.strip()]
        if isinstance(excluded,str): excluded = [line.strip() for line in excluded.splitlines() if line.strip()]
        if (not name or len(name)>120 or not scope_version or len(scope_version)>120 or
            not program_url.startswith("https://") or len(program_url)>1000 or
            not isinstance(assets,list) or not 1<=len(assets)<=500 or
            not isinstance(excluded,list) or len(excluded)>500 or data.get("authorization_confirmed") is not True):
            return json_response({"error":"invalid_program_or_authorization_required"},400)
        if policy_url and not policy_url.startswith("https://"):
            return json_response({"error":"policy_url_must_use_https"},400)
        if not expires_at:
            return json_response({"error":"scope_expiry_required"},400)
        try:
            expires_epoch = int(datetime.fromisoformat(expires_at.replace("Z","+00:00")).timestamp())
        except Exception:
            return json_response({"error":"invalid_expiry"},400)
        if expires_epoch <= int(time.time()):
            return json_response({"error":"scope_expired"},400)
        clean_assets = []
        for item in assets:
            value = str(item).strip().lower()
            if value.startswith("http://") or self.canonical_host(value).startswith(".") or not self.canonical_host(value):
                return json_response({"error":"invalid_scope_asset"},400)
            if value not in clean_assets: clean_assets.append(value)
        clean_excluded = []
        for item in excluded:
            value = str(item).strip().lower()
            if not self.canonical_host(value.lstrip("*.")):
                return json_response({"error":"invalid_excluded_asset"},400)
            if value not in clean_excluded: clean_excluded.append(value)
        snapshot_id = str(data.get("policy_snapshot_id", "")).strip()
        if snapshot_id:
            snapshot = await self.db_first("SELECT snapshot_id FROM policy_snapshots WHERE snapshot_id=? AND user_id=?",snapshot_id,user["user_id"])
            if not snapshot: return json_response({"error":"policy_snapshot_not_found"},404)
        program_id = str(uuid.uuid4()); now=now_text()
        await self.db_run("INSERT INTO bounty_programs(program_id,user_id,name,program_url,policy_url,policy_snapshot_id,scope_version,assets_json,excluded_assets_json,expires_at,authorization_confirmed_at,scope_review_status,created_at,updated_at) VALUES(?,?,?,?,?,NULLIF(?,''),?,?,?,?,?,?,?,?)",
                          program_id,user["user_id"],name,program_url,policy_url,snapshot_id,scope_version,
                          json.dumps(clean_assets,separators=(",",":")),json.dumps(clean_excluded,separators=(",",":")),expires_at,now,"needs_review",now,now)
        await self.audit(user["user_id"],"bounty.program.created",program_id,{"assets":len(clean_assets),"scope_version":scope_version,"review_status":"needs_review"})
        row=await self.db_first("SELECT * FROM bounty_programs WHERE program_id=? AND user_id=?",program_id,user["user_id"])
        return json_response({"program":self.program_view(row)},201)

    async def review_program(self, request, user, program_id):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request)
        status=str(data.get("scope_review_status", ""))
        if status not in {"verified","revoked"} or data.get("review_confirmed") is not True:
            return json_response({"error":"explicit_scope_review_required"},400)
        row=await self.db_first("SELECT program_id FROM bounty_programs WHERE program_id=? AND user_id=?",program_id,user["user_id"])
        if not row: return json_response({"error":"program_not_found"},404)
        await self.db_run("UPDATE bounty_programs SET scope_review_status=?,updated_at=? WHERE program_id=? AND user_id=?",status,now_text(),program_id,user["user_id"])
        await self.audit(user["user_id"],"bounty.program.scope_reviewed",program_id,{"status":status})
        return json_response({"ok":True,"scope_review_status":status})

    async def list_findings(self, uid):
        rows=await self.db_all("SELECT finding_id,program_id,asset,title,severity,summary,status,source_type,created_at,updated_at FROM bounty_findings WHERE user_id=? ORDER BY created_at DESC LIMIT 500",uid)
        findings=[{"findingId":r["finding_id"],"programId":r["program_id"],"asset":r["asset"],"title":r["title"],
                   "severity":r["severity"],"summary":r["summary"],"status":r["status"],"sourceType":r["source_type"],
                   "createdAt":r["created_at"],"updatedAt":r["updated_at"]} for r in rows]
        return json_response({"findings":findings})

    async def create_finding(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request)
        program_id=str(data.get("program_id", "")); asset=str(data.get("asset", "")).strip()
        title=str(data.get("title", "")).strip(); severity=str(data.get("severity", "informational")).lower()
        summary=str(data.get("summary", "")).strip()
        if not asset or len(asset)>500 or not title or len(title)>180 or severity not in SEVERITIES or not summary or len(summary)>8000:
            return json_response({"error":"invalid_finding"},400)
        program=await self.db_first("SELECT program_id,assets_json,excluded_assets_json,expires_at,scope_review_status FROM bounty_programs WHERE program_id=? AND user_id=?",program_id,user["user_id"])
        if not program: return json_response({"error":"program_not_found"},404)
        if int(datetime.fromisoformat(program["expires_at"].replace("Z","+00:00")).timestamp()) <= int(time.time()):
            return json_response({"error":"scope_expired"},403)
        includes=json_value(program["assets_json"],[]); excludes=json_value(program["excluded_assets_json"],[])
        if not self.in_scope(asset,includes,excludes):
            return json_response({"error":"asset_outside_declared_scope"},403)
        finding_id=str(uuid.uuid4()); now=now_text()
        source_type="agent_suggested" if data.get("source_type")=="agent_suggested" else "user_reported"
        await self.db_run("INSERT INTO bounty_findings(finding_id,user_id,program_id,asset,title,severity,summary,status,source_type,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                          finding_id,user["user_id"],program_id,asset,title,severity,summary,"draft",source_type,now,now)
        await self.audit(user["user_id"],"bounty.finding.recorded",finding_id,{"program_id":program_id,"severity":severity,"source_type":source_type})
        return json_response({"finding":{"findingId":finding_id,"programId":program_id,"asset":asset,"title":title,
                                          "severity":severity,"summary":summary,"status":"draft","sourceType":source_type,"createdAt":now}},201)

    async def bounty_stats_data(self, uid):
        now=now_text()
        programs=await self.db_all("SELECT program_id,assets_json,expires_at,scope_review_status FROM bounty_programs WHERE user_id=?",uid)
        active=[p for p in programs if p["expires_at"]>now and p["scope_review_status"]!="revoked"]
        pending=sum(1 for p in programs if p["scope_review_status"]=="needs_review")
        verified=sum(1 for p in programs if p["scope_review_status"]=="verified" and p["expires_at"]>now)
        targets=sum(len(json_value(p["assets_json"],[])) for p in programs)
        grouped=await self.db_all("SELECT severity,status,COUNT(*) AS count FROM bounty_findings WHERE user_id=? GROUP BY severity,status",uid)
        by_severity={severity:0 for severity in SEVERITIES}; by_status={}
        total=0
        for row in grouped:
            count=int(row["count"]); total+=count; by_severity[row["severity"]]=by_severity.get(row["severity"],0)+count
            by_status[row["status"]]=by_status.get(row["status"],0)+count
        return {"programsTotal":len(programs),"activePrograms":len(active),"scopeReviewRequired":pending,
                "verifiedScopes":verified,"declaredTargets":targets,"findingsRecorded":total,
                "findingsBySeverity":by_severity,"findingsByStatus":by_status,
                "confirmedFindings":by_status.get("confirmed",0),"dataSource":"user-reported, authorized program records"}

    async def bounty_stats(self, uid):
        return json_response(await self.bounty_stats_data(uid))

    async def bounty_targets(self, uid):
        programs=await self.db_all("SELECT program_id,name,scope_version,assets_json,excluded_assets_json,expires_at,scope_review_status FROM bounty_programs WHERE user_id=? ORDER BY created_at DESC",uid)
        targets=[]
        for program in programs:
            for asset in json_value(program["assets_json"],[]):
                targets.append({"programId":program["program_id"],"program":program["name"],"scopeVersion":program["scope_version"],
                                "asset":asset,"scope":"included","expiresAt":program["expires_at"],"reviewStatus":program["scope_review_status"]})
            for asset in json_value(program["excluded_assets_json"],[]):
                targets.append({"programId":program["program_id"],"program":program["name"],"scopeVersion":program["scope_version"],
                                "asset":asset,"scope":"excluded","expiresAt":program["expires_at"],"reviewStatus":program["scope_review_status"]})
        return json_response({"targets":targets})

    async def import_policy(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request); source_url=str(data.get("policy_url","")).strip()
        parsed=urlparse(source_url); host=(parsed.hostname or "").lower()
        allowed=any(host==domain or host.endswith("."+domain) for domain in BOUNTY_HOSTS)
        if parsed.scheme!="https" or not allowed or parsed.username or parsed.password:
            return json_response({"error":"policy_source_must_be_a_supported_bounty_platform_url"},400)
        try:
            from js import fetch
            response=await fetch(source_url,js_options({"redirect":"manual","headers":{"Accept":"text/html,text/plain"}}))
            if int(response.status)!=200:
                return json_response({"error":"policy_source_not_public_or_redirected","status":int(response.status)},422)
            length=response.headers.get("content-length") or "0"
            if length.isdigit() and int(length)>1_000_000:
                return json_response({"error":"policy_source_too_large"},413)
            source=await response.text()
        except Exception:
            return json_response({"error":"policy_source_unavailable"},422)
        if len(source)>1_000_000: source=source[:1_000_000]
        parser=PolicyText()
        try: parser.feed(source)
        except Exception: pass
        plain=" ".join(parser.parts)
        if not plain: plain=re.sub(r"<[^>]+>"," ",source)
        plain=html.unescape(re.sub(r"\s+"," ",plain)).strip()
        candidates=set()
        for match in re.findall(r"(?:https?://)?(?:\*\.)?([a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,})",source):
            candidate=match.lower().rstrip(".")
            if candidate not in BOUNTY_HOSTS and not any(candidate.endswith("."+site) for site in BOUNTY_HOSTS): candidates.add(candidate)
        candidate_list=sorted(candidates)[:200]
        snapshot_id=str(uuid.uuid4()); now=now_text(); digest=hashlib.sha256(source.encode()).hexdigest()
        excerpt=plain[:40000]
        await self.db_run("INSERT INTO policy_snapshots(snapshot_id,user_id,source_url,source_host,content_hash,excerpt,candidate_assets_json,review_status,fetched_at) VALUES(?,?,?,?,?,?,?,?,?)",
                          snapshot_id,user["user_id"],source_url,host,digest,excerpt,json.dumps(candidate_list),"needs_review",now)
        await self.audit(user["user_id"],"bounty.policy.imported",snapshot_id,{"host":host,"candidate_count":len(candidate_list),"review_required":True})
        return json_response({"policySnapshotId":snapshot_id,"sourceUrl":source_url,"sourceHost":host,"fetchedAt":now,
                              "contentHash":digest,"candidateAssets":candidate_list,"reviewRequired":True,
                              "excerpt":excerpt[:12000]},201)

    def task_view(self, row):
        return {"id":row["task_id"],"kind":row["kind"],"payload":json_value(row["payload_json"],{}),
                "status":row["status"],"result":json_value(row["result_json"],{}),
                "created":row["created_at"],"updated":row["updated_at"]}

    async def create_task(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request); kind=str(data.get("kind", "")); payload=data.get("payload",{})
        allowed={"agent_plan","growth_plan","security_review","bounty_plan","swarm_review"}
        if kind not in allowed or not isinstance(payload,dict) or len(json.dumps(payload).encode())>16000:
            return json_response({"error":"unsupported_task_or_payload"},400)
        default_agent="seo" if kind=="growth_plan" else "security" if kind in {"security_review","bounty_plan"} else "product"
        agent=str(payload.get("agent",default_agent))
        if kind!="swarm_review" and agent not in AGENTS:
            return json_response({"error":"unknown_agent"},400)
        program_id=str(payload.get("program_id", ""))
        program=None
        if program_id:
            program=await self.db_first("SELECT program_id,name,scope_version,assets_json,expires_at,scope_review_status FROM bounty_programs WHERE program_id=? AND user_id=?",program_id,user["user_id"])
            if not program: return json_response({"error":"program_not_found"},404)
            payload={**payload,"program":{"id":program["program_id"],"name":program["name"],"scope_version":program["scope_version"],
                                            "assets":json_value(program["assets_json"],[]),"review_status":program["scope_review_status"],"expires_at":program["expires_at"]}}
        if kind in {"security_review","bounty_plan"} and not program_id:
            return json_response({"error":"program_scope_required"},400)
        task_id=str(uuid.uuid4()); now=now_text()
        if kind=="swarm_review":
            agents=["security","intelligence","engineering","fleet"]
            result={"type":"bounded_swarm_plan","agents":[run_agent(name,payload) for name in agents],"external_actions":False,
                    "note":"This run plans from supplied evidence; it does not probe or change external systems."}
        else:
            result=run_agent(agent,payload)
        status="approval_required" if kind in {"security_review","bounty_plan"} else "completed"
        if status=="approval_required":
            result={**result,"status":"approval_required","scope_review_status":program["scope_review_status"],
                    "external_scan_started":False,"required_action":"A human must review the stored program scope and approve a specific low-impact check."}
        await self.db_run("INSERT INTO agent_tasks(task_id,user_id,kind,payload_json,status,result_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                          task_id,user["user_id"],kind,json.dumps(payload,separators=(",",":")),status,json.dumps(result,separators=(",",":")),now,now)
        await self.audit(user["user_id"],"agent.task.created",task_id,{"kind":kind,"agent":agent,"external_actions":False})
        return json_response({"id":task_id,"kind":kind,"status":status,"result":result},202)

    async def command_overview(self, uid):
        tasks=await self.db_all("SELECT status,COUNT(*) AS count FROM agent_tasks WHERE user_id=? GROUP BY status",uid)
        experiments=await self.db_first("SELECT COUNT(*) AS count FROM experiments WHERE user_id=?",uid)
        audits=await self.db_first("SELECT COUNT(*) AS count FROM audit_log WHERE user_id=?",uid)
        return json_response({"tasks":{row["status"]:int(row["count"]) for row in tasks},
                              "experiments":int(experiments["count"] if experiments else 0),
                              "audit_entries":int(audits["count"] if audits else 0)})

    async def policy_check(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request); action=str(data.get("action", "")); result=evaluate(action,data.get("approval"))
        await self.audit(user["user_id"],"policy.check",action,result)
        return json_response(result)

    async def learning_run(self, request, user):
        if not self.origin_allowed(request): return json_response({"error":"trusted_origin_required"},403)
        data=await self.read_body(request)
        try:
            evaluation=evaluate_observations(str(data["agent"]),float(data["baseline"]),data["observations"],str(data.get("note","")),max_rounds=3)
        except Exception as exc:
            return json_response({"error":str(exc)[:240]},400)
        now=now_text(); results=[]
        for item in evaluation["results"]:
            experiment_id=str(uuid.uuid4())
            notes=f"{str(data.get('note',''))[:300]} | evidence=caller-measured | round={item['round']}"
            await self.db_run("INSERT INTO experiments(experiment_id,user_id,agent,baseline,candidate,outcome,notes,created_at) VALUES(?,?,?,?,?,?,?,?)",
                              experiment_id,user["user_id"],evaluation["agent"],item["baseline"],item["candidate"],item["outcome"],notes,now)
            results.append({"id":experiment_id,**item})
        await self.audit(user["user_id"],"learning.run",evaluation["agent"],{"rounds":len(results),"code_modified":False})
        return json_response({"agent":evaluation["agent"],"rounds":len(results),"final_score":evaluation["final_score"],
                              "results":results,"code_modified":False,"source":"caller-measured observations"})

    def fleet_retention_payload(self, uid):
        return {
            "userId": uid,
            "referencePlanes": ["github", "google-cloud", "aws", "cloudflare"],
            "acquisitionLevers": ["instant_workspace", "starter_templates", "cross_app_handoff"],
            "retentionLoops": ["day1_activation_check", "error_resolution_alert", "milestone_backup_snapshot"],
            "sentinelGuardrail": "Authorized targets only; patches require automated tests and human review.",
        }

    async def fleet_policies(self, uid):
        return json_response({
            "userId": uid,
            "repository": "https://github.com/ebk1996/nova-fleet",
            "policyGuardrail": "Authorized targets/repos only; patch proposals require test & human review.",
            "stages": ["ingest_policy", "detect_error", "reproduce_and_patch", "run_tests", "human_approve"],
        })

    async def fleet_retention(self, uid):
        return json_response(self.fleet_retention_payload(uid))

    async def admin_overview(self, user):
        if user["role"]!="admin": return json_response({"error":"admin_required"},403)
        users=await self.db_first("SELECT COUNT(*) AS count FROM users")
        workspaces=await self.db_first("SELECT COUNT(*) AS count FROM workspaces")
        programs=await self.db_first("SELECT COUNT(*) AS count FROM bounty_programs")
        findings=await self.db_first("SELECT COUNT(*) AS count FROM bounty_findings WHERE status='draft'")
        subscriptions=await self.db_first("SELECT COUNT(*) AS count FROM billing_subscriptions WHERE status IN ('active','trialing') AND (current_period_end IS NULL OR current_period_end>?)",int(time.time()))
        billing=self.billing_settings()
        return json_response({"identity":{"users":int(users["count"]),"workspaces":int(workspaces["count"])},
                              "billing":{"activeSubscriptions":int(subscriptions["count"] if subscriptions else 0),"billingEnabled":billing["enabled"],"billingMode":billing["mode"]},
                              "bounty":{"programs":int(programs["count"]),"draftFindings":int(findings["count"])},
                              "apps":APP_CATALOG})
