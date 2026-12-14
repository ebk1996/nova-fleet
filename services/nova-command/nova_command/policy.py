APPROVAL_REQUIRED = {
    "publish",
    "send_email",
    "deploy",
    "spend",
    "external_scan",
    "bounty_submit",
    "production_write",
    "dns_change",
}

BLOCKED = {
    "credential_harvest",
    "retaliation",
    "spam",
    "fake_traffic",
    "fake_engagement",
    "unauthorized_exploit",
}


def evaluate(action: str, approval: dict | None = None) -> dict:
    action = (action or "").strip().lower()

    if not action:
        return {"allowed": False, "reason": "action_required"}

    if action in BLOCKED:
        return {"allowed": False, "reason": "prohibited_action"}

    if action in APPROVAL_REQUIRED:
        return {
            "allowed": False,
            "reason": "trusted_approval_verifier_not_configured",
        }

    return {
        "allowed": True,
        "reason": "bounded_internal_action",
    }
