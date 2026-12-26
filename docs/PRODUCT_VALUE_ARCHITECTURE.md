# NOVA Fleet — Product Value Architecture

Status: proposed product direction; not a claim that the capabilities below are already implemented.

## Commercial objective

Build a coherent portfolio of 16 independently useful business products that can also work together as a suite. The commercial goal is paid adoption by teams with recurring operational pain, not maximizing the number of dashboards or feature labels.

No product can guarantee customers or willingness to pay. Validate each product with design partners, observed usage, and paid pilots before investing in broad feature expansion.

## Current-state observations

The current shared dashboard framework provides useful foundations: account authentication, workspaces, generic records, app-specific studio extensions, import/export, plan entitlements, and Stripe checkout/portal integration. The app studio registry already differentiates some workflows.

Important limitations to resolve before positioning the portfolio as high-value business software:

- The shared workspace record model and 64 KB workspace ceiling are not an enterprise operational data platform.
- Several app studios are lightweight summaries, local-only helpers, or prototype-style tools rather than complete production workflows.
- Browser-only checks and local-storage demos must never be presented as authoritative monitoring, automation, security, identity, or deployment controls.
- The current generated product pages and shared descriptions can make distinct products appear interchangeable.
- A low-priced shared subscription is not a substitute for app-specific ROI, integrations, reliability, security, and support.
- Do not claim SSO, SCIM, audit-grade logging, SLA, integrations, encryption guarantees, or production automation until each is implemented and tested.

## Portfolio boundaries: one primary job per app

Each app owns a clear business outcome. Shared identity, billing, notifications, navigation, and integration infrastructure should be reused; the customer-facing workflow and data model should remain app-specific.

| App | Unique job / buyer | Differentiating product capability to build | Proof of value |
|---|---|---|---|
| Launchpad (NOVA Fleet) | COO, IT director, product operations: portfolio command | Cross-app service catalog, ownership map, deployment/change calendar, dependency health, operational scorecards, incident roll-up | Fewer status meetings; faster detection of cross-product risks |
| Ledger (NOVA Book) | Operations, compliance, customer success: controlled knowledge | Versioned SOPs, approval and review cycles, expiry/re-attestation, source provenance, acknowledgements, full-text search | Faster onboarding and fewer stale procedures |
| Cloudhaven (NOVA Cloud) | Platform / cloud operations: cloud asset visibility | Multi-account inventory, environment ownership, certificate/domain lifecycle, cost anomaly intake, drift evidence, maintenance calendar | Reduced missed renewals and faster asset discovery |
| Syntax (NOVA Code) | Engineering managers: engineering work orchestration | Repository-linked work, PR/release traceability, engineering decision records, delivery metrics, ownership and dependency queues | Shorter cycle time and fewer lost handoffs |
| Gather (NOVA Events) | Event agencies and corporate event teams: event delivery | Run-of-show versioning, vendor/crew assignments, venue/room schedules, change approvals, budgets, critical-path alerts, post-event closeout | Fewer show-day misses and less coordination overhead |
| Launchpad (NOVA Fleet) | Portfolio operations; do not confuse with Syntax | Fleet-wide operational command and governance, not another generic project board | One reliable view of the full NOVA portfolio |
| Relay (NOVA Flow) | Operations leaders: process automation | Visual trigger/action workflows, approvals, retries, dead-letter queue, execution history, secrets-safe connector management | Measurable manual hours removed and fewer missed tasks |
| Foundry (NOVA Forge) | Release/platform engineering: build and release governance | Build provenance, artifact registry metadata, environment promotion approvals, release manifests, rollback evidence | Lower release risk and faster audits |
| Atlas (NOVA Graph) | Data/architecture teams: dependency intelligence | Typed entity graph, lineage, impact analysis, ownership traversal, change blast-radius reports | Faster impact analysis across systems |
| Common (NOVA Hub) | Customer/community operations: shared external portal | Branded customer/member spaces, announcements, case/request intake, knowledge sharing, controlled integrations | Higher self-service and lower support load |
| Persona (NOVA Identity) | IT/security administrators: identity governance | Joiner/mover/leaver workflows, access certification, role mapping, exception queue, immutable access-change evidence | Fewer orphaned accounts and faster access reviews |
| Prism (NOVA IQ) | Analysts and executives: decision intelligence | Source-linked research briefs, assumption tracking, scenario comparison, decision log, freshness alerts | Faster decisions with traceable evidence |
| Orbit (NOVA One) | Department leaders: work portfolio cockpit | Cross-app priorities, workload and milestone roll-up, executive weekly review, decision/action ownership | Less fragmented management reporting |
| Sentinel (NOVA Sweep) | Security teams and MSPs: authorized security posture | Asset inventory, authorized scan orchestration, finding deduplication, evidence, remediation SLAs, exception approvals, retest history | Reduced time-to-remediate and clearer audit evidence |
| Proof (NOVA Test) | QA/release teams: test evidence and release readiness | Test plans, manual/API test execution, defect linkage, evidence attachments, regression history, release gates | Fewer escaped defects and auditable release confidence |
| Obsidian (NOVA Vault) | IT asset/license managers: non-secret asset governance | Asset lifecycle, software/license inventory, ownership, renewal alerts, disposal and warranty records, evidence attachments | Reduced unused licenses and missed renewals |
| BidWorld (BidWorld Nexus) | Revenue operations, contractors, agencies: bid qualification | Opportunity intake, qualification scoring, compliance checklist, bid/no-bid approval, proposal calendar, win/loss analytics | More selective bids and improved proposal throughput |

Note: The portfolio contains 16 products; Launchpad appears once in the table. The unique app slugs are nova-fleet, nova-book, nova-cloud, nova-code, nova-events, nova-flow, nova-forge, nova-graph, nova-hub, nova-identity, nova-iq, nova-one, nova-sweep, nova-test, nova-vault, and bidworld-nexus.

## Shared platform capabilities required for serious business buyers

Build these once in the platform layer, then expose them consistently in all apps:

1. Tenant and workspace boundaries with automated isolation tests.
2. Role-based permissions at organization, workspace, and record level; least-privilege defaults.
3. Durable relational app-specific data models, migrations, pagination, search, and backups; do not treat one small JSON blob as the system of record.
4. Audit events for authentication, permission changes, exports, workflow runs, approvals, and destructive actions.
5. Reliable background jobs, idempotency keys, retry policy, dead-letter handling, and visible execution history.
6. Webhooks and connector framework with scoped credentials, encrypted secret storage, rotation, and per-tenant connection health.
7. Import/export with schema versions, validation, size limits, and recoverable restore.
8. Billing entitlements enforced server-side per organization and product; usage metering and invoices that map to clear value.
9. Observability: structured logs, traces, metrics, uptime checks, alerting, incident records, and status communication.
10. Security baseline: secure session lifecycle, CSRF/origin protections, rate limits, dependency scanning, secret scanning, threat modeling, and tested tenant isolation.
11. Admin controls: member lifecycle, invitations, access reviews, data retention, export, deletion, and support diagnostics.
12. Accessibility, responsive behavior, clear empty/error/loading states, and documented keyboard navigation.

## Commercial packaging hypothesis

Do not simply raise prices on the existing generic workspace. Price around a buyer's measurable outcome and the maturity of the delivered product.

- Free evaluation: one constrained workspace, sample data, no sensitive production integrations.
- Team tier: app-specific workflows, collaboration, history, and a practical team limit.
- Business tier: advanced roles, approvals, audit history, integrations, exports, and higher usage.
- Enterprise: negotiated only after SSO/SCIM, contractual security documentation, support commitments, retention controls, and reliability targets actually exist.

Potential pricing tests (not launch prices): individual team apps around $19–$49 per seat/month or $79–$249 per workspace/month depending on buyer and usage; a cross-app suite could be tested around $99–$299 per organization/month. Interview buyers and run paid pilots before publishing these prices. Avoid charging per-seat for products whose value is primarily per-workspace unless customer research supports it.

## Customer validation and product gates

For each app:

- Interview 8–12 target buyers about the last time the problem occurred, current workaround, frequency, cost, approval process, and budget owner.
- Secure at least 3 design partners willing to share real workflows and test with non-sensitive data.
- Obtain at least 2 paid pilots before treating the proposed positioning or pricing as validated.
- Define one activation event, one recurring-value metric, one measurable customer outcome, and one retention signal.
- Do not build broad feature sets without evidence of repeated demand.
- Publish honest feature and integration matrices. Clearly label planned, beta, and generally available functionality.

## Delivery sequence

### Phase 0 — truth and safety
Inventory every app's actual backend routes, database tables, auth/authorization checks, integrations, tests, runtime dependencies, and production status. Remove or relabel simulated/demo data and client-only operations that look like production controls. Create an evidence-backed capability matrix.

### Phase 1 — shared platform
Tenant isolation, RBAC, durable data model, audit trail, background jobs, connector framework, server-side entitlements, observability, and operational recovery.

### Phase 2 — highest-value vertical workflows
Prioritize based on verified demand, not assumptions. Initial candidates for customer discovery:
- Proof: QA agencies and software teams with repeatable release gates.
- Relay: service businesses with measurable manual workflow volume.
- Gather: event production teams with complex run-of-show and crew coordination.
- Sentinel: MSP/security teams needing evidence-based remediation tracking.
- BidWorld: contractors and agencies with costly bid qualification and compliance processes.

### Phase 3 — portfolio integration
Cross-app identity, event and audit contracts, deep links, shared search, shared notifications, and cross-app reporting. Keep each app's data ownership explicit.

### Phase 4 — commercial readiness
Paid pilots, onboarding, migration assistance, support runbooks, security documentation, service status, customer success metrics, and transparent pricing.

## Definition of done for any feature

A feature is not commercially ready merely because a dashboard card renders. It must have:

- A real persisted data model and server-side authorization.
- Input validation, safe error handling, and auditability where appropriate.
- Loading, empty, success, failure, and retry states.
- Unit/integration tests and tenant-isolation tests where data is involved.
- Keyboard/accessibility and mobile behavior.
- Documentation and a clear distinction between live, simulated, and planned behavior.
- A measurable customer outcome and an owner for ongoing support.

## Immediate engineering priorities

1. Build a complete 16-app capability inventory from the deployed code, routes, migrations, and tests.
2. Fix the product taxonomy and copy so each app has one distinct buyer, problem, workflow, and outcome.
3. Replace prototype-only app studio widgets with app-specific server-backed workflows, beginning with the best-validated paid-pilot candidates.
4. Establish shared organization/tenant, permissions, audit, and integration primitives before multiplying app-specific features.
5. Add app-level telemetry for activation and recurring use, with privacy-conscious event definitions.
6. Add a customer feedback and support intake path tied to organization and product.
7. Validate each proposed feature and price with actual buyer interviews and paid pilots.

## Non-goals and guardrails

- No guarantee of high-value customers, revenue, conversion, or ranking.
- No invented customer logos, testimonials, usage, certifications, or integrations.
- No storing passwords, API keys, private keys, or raw secrets in ordinary workspace notes.
- No active security scanning or production changes without explicit authorization and defined scope.
- No destructive migrations or broad pricing changes without a rollback plan and validation.
