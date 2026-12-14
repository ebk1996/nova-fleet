import hashlib
import hmac
import unittest

from nova_command.billing import verify_stripe_signature


class StripeSignatureTests(unittest.TestCase):
    def test_accepts_valid_signature(self):
        payload = '{"type":"invoice.paid"}'
        secret = "whsec_test_secret"
        timestamp = 2_000_000_000
        digest = hmac.new(secret.encode(), f"{timestamp}.{payload}".encode(), hashlib.sha256).hexdigest()
        self.assertTrue(verify_stripe_signature(payload, f"t={timestamp},v1={digest}", secret, now=timestamp))

    def test_rejects_modified_payload(self):
        payload = '{"type":"invoice.paid"}'
        secret = "whsec_test_secret"
        timestamp = 2_000_000_000
        digest = hmac.new(secret.encode(), f"{timestamp}.{payload}".encode(), hashlib.sha256).hexdigest()
        self.assertFalse(verify_stripe_signature(payload + " ", f"t={timestamp},v1={digest}", secret, now=timestamp))

    def test_rejects_stale_signature(self):
        payload = "{}"
        secret = "whsec_test_secret"
        timestamp = 1_000_000
        digest = hmac.new(secret.encode(), f"{timestamp}.{payload}".encode(), hashlib.sha256).hexdigest()
        self.assertFalse(verify_stripe_signature(payload, f"t={timestamp},v1={digest}", secret, now=timestamp + 301))


if __name__ == "__main__":
    unittest.main()
