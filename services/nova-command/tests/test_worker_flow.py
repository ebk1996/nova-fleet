import asyncio
import json
import unittest

from tests.fakes import Request, build, signed_event

BASE = "https://api.novacode.win/api/v1"
ORIGIN = "https://vault.novacode.win"


class PaymentFlow(unittest.TestCase):
    def setUp(self):
        self.api, self.stripe = build()
        self.cookie = ""
        status, _, headers = self.call("POST", "/auth/register", {"email": "a@example.com", "password": "correct horse battery"})
        self.assertEqual(status, 201)
        self.cookie = headers["Set-Cookie"].split(";")[0]

    def call(self, method, path, body=None, headers=None):
        request = Request(method, BASE + path, {"Origin": ORIGIN, "Cookie": self.cookie, **(headers or {})},
                          body if isinstance(body, str) else json.dumps(body or {}))
        response = asyncio.run(self.api.fetch(request))
        return response.status, json.loads(response.body), response.headers

    def webhook(self, event_type, obj, **kwargs):
        body, signature = signed_event(event_type, obj, **kwargs)
        return self.call("POST", "/billing/webhook", body, {"stripe-signature": signature})[0]

    def test_checkout_returns_to_the_app_that_started_it(self):
        status, payload, _ = self.call("POST", "/billing/checkout", {"plan": "basic"})
        self.assertEqual(status, 201, payload)
        self.assertTrue(payload["checkout_url"].startswith("https://checkout.stripe.com/"))
        self.assertTrue(self.stripe.sessions[0]["success_url"].startswith(ORIGIN + "/dashboard/?billing=success"))

    def test_second_click_is_not_rejected(self):
        for _ in range(2):
            self.assertEqual(self.call("POST", "/billing/checkout", {"plan": "basic"})[0], 201)

    def test_payment_unlocks_and_blocks_double_billing(self):
        self.assertEqual(self.call("GET", "/backups/versions")[0], 403)
        self.call("POST", "/billing/checkout", {"plan": "basic"})
        subscription = self.stripe.pay()
        self.assertEqual(self.webhook("customer.subscription.created", subscription), 200)
        _, entitlements, _ = self.call("GET", "/entitlements/me")
        self.assertEqual(entitlements["plan"], "basic")
        self.assertIsNotNone(entitlements["subscription"]["current_period_end"])
        self.assertEqual(self.call("GET", "/backups/versions")[0], 200)
        self.assertEqual(self.call("POST", "/billing/checkout", {"plan": "pro"})[0], 409)

    def test_later_event_in_the_same_second_wins(self):
        self.call("POST", "/billing/checkout", {"plan": "pro"})
        subscription = self.stripe.pay()
        subscription["status"] = "incomplete"
        self.webhook("customer.subscription.created", subscription, event_id="evt_a", created=1_800_000_000)
        subscription["status"] = "active"
        self.webhook("customer.subscription.updated", subscription, event_id="evt_b", created=1_800_000_000)
        self.assertEqual(self.call("GET", "/entitlements/me")[1]["plan"], "pro")

    def test_bad_signature_grants_nothing(self):
        self.call("POST", "/billing/checkout", {"plan": "pro"})
        self.assertEqual(self.webhook("customer.subscription.created", self.stripe.pay(), secret="whsec_wrong"), 400)
        self.assertEqual(self.call("GET", "/entitlements/me")[1]["plan"], "free")

    def test_paid_dashboard_switch(self):
        self.api.env.NOVA_REQUIRE_PAID_DASHBOARD = "true"
        self.assertEqual(self.call("GET", "/workspaces")[0], 403)
        self.call("POST", "/billing/checkout", {"plan": "basic"})
        self.webhook("customer.subscription.created", self.stripe.pay())
        self.assertEqual(self.call("GET", "/workspaces")[0], 200)

    def test_program_without_policy_snapshot_saves(self):
        self.call("POST", "/billing/checkout", {"plan": "pro"})
        self.webhook("customer.subscription.created", self.stripe.pay())
        status, payload, _ = self.call("POST", "/bounty/programs", {"name": "P", "program_url": "https://example.com",
            "scope_version": "1", "expires_at": "2099-01-01T00:00:00Z", "assets": ["app.example.com"],
            "authorization_confirmed": True})
        self.assertEqual(status, 201, payload)


if __name__ == "__main__":
    unittest.main()
