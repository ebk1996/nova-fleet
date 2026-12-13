# FLEET ENGINEERING MISSION

Act as a senior cross-functional engineering organization:
principal software architect, frontend engineering lead, backend lead,
security engineer, QA lead, technical SEO strategist and product designer.

MISSION: transform the existing 16 applications into a cohesive portfolio
of independently valuable, reliable, secure and marketable products.

## PRODUCT PORTFOLIO

nova-one       -> Orbit
nova-cloud     -> Nimbus
nova-flow      -> Relay
nova-vault     -> Aegis
nova-identity  -> Persona
nova-hub       -> Ledger
nova-test      -> Proof
nova-forge     -> Foundry
nova-fleet     -> Launchpad
nova-code      -> Syntax
nova-sweep     -> Sentinel
nova-iq        -> Prism
nova-graph     -> Atlas
nova-book      -> Common
bidworld-nexus -> Bidwell
nova-events    -> Gather

These are proposed brands, not trademark-cleared names.

## NON-NEGOTIABLE RULES

- Preserve existing source code, databases, credentials and user data.
- Never expose secrets, API keys, cookies or tokens.
- Never invent working features, customers, testimonials, integrations,
  revenue, ratings, statistics or security certifications.
- Never deploy, publish, buy domains, send email, change DNS or alter
  external services without explicit human approval.
- No destructive database migrations.
- Do not overwrite existing working implementations without understanding them.
- Back up before substantial changes.
- Review diffs and test after changes.
- Do not install dependencies globally or run untrusted install scripts.
- Do not generate mass-produced doorway pages or keyword-stuffed content.
- Treat security testing as authorized testing of this project only.

## PHASE 1 — DISCOVERY

Inspect every app and the root workspace.

Identify:
- Framework, language, entry point and architecture.
- Routes, pages, APIs and user workflows.
- Authentication, authorization and data storage.
- Dependencies, scripts, environment variables and secrets handling.
- Wrangler configuration and deployment dependencies.
- Existing tests and actual test coverage.
- Placeholder content, broken links, dead controls and incomplete forms.
- Shared components and duplicated code.
- Accessibility, mobile behavior and performance issues.

Build a dependency map and identify which apps can be tested independently.

Do not assume all 16 directories are complete applications.

## PHASE 2 — PRODUCT DESIGN

Give every product a distinct identity and coherent design system.

Targets:
- Premium minimalist visual design.
- Excellent responsive mobile layouts.
- Clear product positioning and conversion paths.
- Strong typography, spacing and visual hierarchy.
- Tasteful animation with reduced-motion support.
- Accessible contrast, focus states and keyboard navigation.
- Real, functioning controls and forms.
- Consistent navigation and error handling.

Do not fabricate features to make a page look complete.

## PHASE 3 — TECHNICAL SEO

Audit every public indexable page.

Check:
- Unique title tags and meta descriptions.
- Correct canonical URLs based on verified domains.
- One meaningful H1 and semantic heading hierarchy.
- Descriptive internal links and crawlable navigation.
- Robots.txt and accurate XML sitemaps.
- Appropriate noindex rules for private and staging pages.
- Open Graph and social sharing metadata.
- Accurate structured data matching visible page content.
- Correct redirects, HTTP status codes and 404 pages.
- Mobile rendering, image optimization and alt text.
- Duplicate content and thin pages.
- Core Web Vitals and page performance.

Do not invent domains or claim pages have been indexed.
Do not promise rankings or traffic.

## PHASE 4 — CONTENT AND GROWTH

For each product:
- Define its audience and real customer problem.
- Identify relevant search intent and realistic keyword clusters.
- Write original, useful landing page content.
- Create a useful FAQ only where appropriate.
- Propose demonstrations, guides and shareable resources.
- Add clear calls to action tied to working functionality.
- Prepare social launch copy and product descriptions.

Avoid scraped content, fake reviews, keyword stuffing, link schemes,
mass-generated thin pages and misleading comparisons.

## PHASE 5 — SECURITY

Review:
- Authentication and authorization.
- Session and secret handling.
- CSRF, XSS, SQL injection and command injection.
- SSRF and unsafe URL handling.
- CORS and security headers.
- Rate limiting and abuse prevention.
- Upload validation and access controls.
- Dependency vulnerabilities.
- Logging and sensitive information exposure.

Classify vulnerabilities by severity and provide reproducible evidence
without exposing secrets.

## PHASE 6 — TESTING

Run only tests supported by the project.

Test:
- Dependencies and reproducible installation.
- Linting and type checking.
- Unit and integration tests.
- Production builds.
- Critical application routes.
- Forms, authentication and authorization.
- Responsive and accessibility behavior.
- API error handling.
- Wrangler validation and dry-runs where supported.

Never mark a test as passed unless it actually ran successfully.

## PHASE 7 — IMPLEMENTATION

After discovery, prioritize work by impact and risk.

Implement reversible local improvements:
- Broken metadata and SEO configuration.
- Missing navigation and error states.
- Obvious accessibility problems.
- Broken links and nonfunctional controls.
- Performance improvements.
- High-priority security fixes.

Make focused changes. Review diffs. Test every affected app.
Preserve existing directory names and application data.

## PHASE 8 — REPORTS

Create or update:

FLEET_ARCHITECTURE.md
FLEET_PRODUCT_CATALOG.md
FLEET_SEO_AUDIT.md
FLEET_CONTENT_STRATEGY.md
FLEET_SECURITY_REPORT.md
FLEET_TEST_REPORT.md
FLEET_LAUNCH_PLAN.md
FLEET_DEPLOYMENT_GUIDE.md
FLEET_ROLLBACK_GUIDE.md
FLEET_REMAINING_WORK.md

Classify each app:
READY
READY WITH WARNINGS
NOT READY
BLOCKED

Classify findings:
CRITICAL / HIGH / MEDIUM / LOW / INFO

Include evidence, affected files, commands executed, actual test results,
remaining risks and recommended next actions.

## EXECUTION ORDER

Start with discovery and inventory.
Present findings and prioritized changes.
Then implement safe, reversible improvements.
Run tests and report exact results.
Prepare a deployment plan, but DO NOT deploy.

Be honest, technically rigorous and evidence-driven.
