from __future__ import annotations
from dataclasses import dataclass

@dataclass(frozen=True)
class Agent:
    name: str
    domain: str
    capabilities: tuple[str, ...]
    def run(self, payload: dict) -> dict:
        # Agents create bounded plans; they do not publish, email, deploy, spend or attack.
        topic = str(payload.get("topic") or payload.get("goal") or "NOVA product quality")[:240]
        app = str(payload.get("app") or "fleet")[:80]
        plans = {
            "seo": ["Inspect indexable routes and canonical URLs", "Measure crawlability, metadata and page performance", "Draft a human-reviewed content brief"],
            "content": ["Identify a specific audience problem", "Draft original, evidence-backed content", "Require factual and editorial review before publication"],
            "social": ["Prepare platform-specific post concepts", "Check claims and link destinations", "Queue drafts for human approval"],
            "communities": ["Identify relevant communities and their rules", "Prepare a useful non-promotional contribution", "Require a human to post and disclose affiliation"],
            "conversion": ["Map the visitor journey", "Find friction in the signup path", "Propose one measurable A/B test"],
            "email": ["Segment only opted-in subscribers", "Draft a relevant message", "Require consent and human approval before sending"],
            "security": ["Correlate defensive telemetry", "Prioritize verified findings", "Keep testing within explicitly authorized scope"],
            "bounty": ["Review the supplied public program policy", "Map only the explicitly listed in-scope assets", "Organize user-provided evidence and draft triage", "Require review before any external check or submission"],
            "engineering": ["Create a change proposal", "Run isolated tests and static checks", "Require review before merge or deployment"],
            "intelligence": ["Summarize trusted evidence", "Separate facts from hypotheses", "Record confidence and source provenance"],
            "product": ["Map user problem to current product capability", "Identify usability and reliability gaps", "Propose a testable product improvement"],
            "fleet": ["Check app health and configuration drift", "Rank failures by customer impact", "Prepare reversible remediation steps"],
        }
        return {"type":"agent_plan","agent":self.name,"domain":self.domain,"topic":topic,"app":app,"steps":plans[self.name],"side_effects":False,"requires_approval":True}

AGENTS = {name:Agent(name,domain,tuple()) for name,domain in {
    "seo":"organic-discovery","content":"editorial","social":"social-drafts","communities":"community-research",
    "conversion":"funnel-optimization","email":"consented-email","security":"defensive-security",
    "engineering":"software-quality","intelligence":"research","product":"product-quality","fleet":"fleet-operations",
    "bounty":"authorized-bounty-triage"}.items()}

def run_agent(name: str, payload: dict) -> dict:
    if name not in AGENTS: raise ValueError("unknown agent")
    return AGENTS[name].run(payload)
