from __future__ import annotations

import hashlib
import hmac
import time


def verify_stripe_signature(payload: str, signature_header: str, secret: str, now: int | None = None) -> bool:
    """Verify a Stripe webhook signature with a five-minute replay window."""
    timestamp = None
    signatures = []
    for part in (signature_header or "").split(","):
        key, sep, value = part.strip().partition("=")
        if not sep:
            continue
        if key == "t" and timestamp is None:
            try:
                timestamp = int(value)
            except ValueError:
                return False
        elif key == "v1":
            signatures.append(value)
    if not timestamp or not secret or not signatures:
        return False
    current = int(time.time()) if now is None else int(now)
    if abs(current - timestamp) > 300:
        return False
    signed = f"{timestamp}.{payload}".encode()
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, candidate) for candidate in signatures)
