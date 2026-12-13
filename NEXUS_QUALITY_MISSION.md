# 16-Product Fleet: Engineering, SEO and Launch Mission

You are the senior engineering, product design, security, QA and technical SEO team.

## Objective
Audit and improve the existing 16-product workspace. Build a genuinely useful,
high-quality product portfolio with distinct brands, excellent UX, accessible
interfaces, reliable functionality and search-engine-friendly architecture.

## Existing product mapping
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

Treat these as proposed product names. Do not claim trademark or domain clearance.

## Phase 1: Inventory and baseline
- Inspect all 16 apps, root package, build graph, registries and Wrangler configs.
- Identify frameworks, entry points, routes, APIs, storage, auth, environment
  variables, tests, existing metadata and deployment configuration.
- Detect placeholders, broken links, dead buttons, mock data, unfinished forms,
  duplicate content, missing pages and inconsistent branding.
- Record the actual state before changing anything.

## Phase 2: Technical SEO
For each public, genuinely useful page:
- Unique, descriptive title and meta description.
- Correct canonical URL strategy; never invent a production domain.
- Semantic HTML, one clear H1, logical headings, descriptive internal links.
- Crawlable navigation and meaningful page content.
- Appropriate robots.txt and XML sitemap; exclude private, authenticated,
  staging, duplicate and non-indexable pages.
- Open Graph and social sharing metadata.
- Structured data only when it accurately represents visible page content.
- Correct status codes, redirects, 404s and canonical consistency.
- Mobile-first rendering, image dimensions, alt text and performance.
- Assess Core Web Vitals and accessibility.
- Do not promise indexing or rankings.

## Phase 3: Content strategy
- Define each product's audience, problem, value proposition and search intent.
- Create genuinely differentiated landing-page copy based on real functionality.
- Identify realistic keyword themes and intent; do not keyword-stuff.
- Build useful FAQs only where they answer real customer questions.
- Propose original guides, demos and comparisons that add genuine value.
- No scraped content, spun pages, doorway pages, fake reviews, fake claims,
  fake statistics, paid-link schemes or mass-generated thin content.

## Phase 4: Product and design quality
- Premium, minimal, distinctive visual identity for each product.
- Responsive mobile-first layouts, excellent typography and spacing.
- Refined motion with reduced-motion support.
- Accessible contrast, keyboard navigation, focus states and labels.
- Every visible action must work or be clearly marked as unavailable.
- No fabricated testimonials, customer counts, revenue, ratings or integrations.

## Phase 5: Security and reliability
- Check authentication, authorization, CSRF, XSS, injection, SSRF, CORS,
  rate limits, upload validation, secret exposure and dependency risks.
- Never print secrets or tokens.
- Never weaken security to make a test pass.
- Preserve databases, user data, credentials and existing configuration.
- Flag any issue requiring human or provider-side action.

## Phase 6: Testing
- Run available lint, type checks, unit tests, integration tests and builds.
- Validate routes, forms, API errors, accessibility and responsive behavior.
- Run Wrangler validation/dry-runs where safe.
- Record exact commands, results, failures and limitations.
- Do not report unrun tests as passing.

## Phase 7: Safe implementation
- First produce the inventory, prioritized findings and proposed file changes.
- Then implement low-risk, reversible local improvements.
- Make a backup before significant edits.
- Preserve current product directories and dependencies.
- Do not rename directories or change production domains in this pass.
- Do not deploy, publish, purchase, email, alter DNS, or modify live services.
- Do not run destructive migrations or delete files.
- Review diffs and run relevant tests after every meaningful change.

## Phase 8: Deliverables
Create:
NEXUS_ARCHITECTURE.md
NEXUS_PRODUCT_CATALOG.md
NEXUS_SEO_AUDIT.md
NEXUS_CONTENT_STRATEGY.md
NEXUS_SECURITY_REPORT.md
NEXUS_TEST_REPORT.md
NEXUS_DEPLOYMENT_GUIDE.md
NEXUS_ROLLBACK_GUIDE.md
NEXUS_REMAINING_WORK.md

Classify findings as CRITICAL, HIGH, MEDIUM, LOW or INFO.
Classify each app as READY, READY WITH WARNINGS, NOT READY or BLOCKED.
Separate verified facts from assumptions and recommendations.

Start with a complete inventory and baseline. Do not deploy.
