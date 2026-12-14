# NOVA Command + Bounded Swarm Engine

A small, auditable control plane for the 16-product NOVA fleet. Python standard library only; Python 3.11+ recommended.

## What is implemented

- Authenticated JSON API with `/health`, `/v1/overview`, `/v1/agents`, `/v1/tasks`, `/v1/policy/check`, and `/v1/learning/run`.
- SQLite WAL persistence for task state, strategy versions, experiments, approvals, and a SHA-256 chained audit log.
- Eleven bounded agents: SEO, content, social drafts, communities, conversion, opted-in email planning, defensive security, engineering, intelligence, product, and fleet operations.
- Background task worker and finite learning loops (default 3, hard-capped at 5).
- Policy checks that deny spam, fake traffic/engagement, credential harvesting, retaliation, and unauthorized exploitation; publication, email, deployment, spend, external scanning, bounty submission, production writes, and DNS changes require explicit approval.
- Isolated metadata-only HTTP honeypot, separately launched and bound to localhost by default.

## Important boundaries

This is a working orchestration foundation, not a magic autonomous developer. Agents currently produce plans and internal experiment records; they do not have an LLM provider configured, execute generated code, crawl external targets, publish content, send email, spend money, alter DNS, submit bounty reports, or deploy. The learning engine records measured score improvements; it never rewrites its own source. The approval table is not yet a signed identity/authorization system and must not be treated as proof of authorization for security testing or production changes.

## Run locally

```bash
cd services/nova-command
python3 -m unittest discover -s tests -v
export NOVA_API_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
export NOVA_DB_PATH="../../data/nova-command.sqlite3"
python3 -m nova_command.server
```

The API binds to `127.0.0.1:8787` by default. Keep it private. Set `NOVA_BIND_HOST=0.0.0.0` only behind an authenticated private network/reverse proxy.

Example:

```bash
curl -s http://127.0.0.1:8787/health
curl -s -H "Authorization: Bearer $NOVA_API_TOKEN" http://127.0.0.1:8787/v1/agents
curl -s -X POST http://127.0.0.1:8787/v1/tasks \
  -H "Authorization: Bearer $NOVA_API_TOKEN" -H 'Content-Type: application/json' \
  -d '{"kind":"growth_plan","payload":{"agent":"seo","app":"nova-book","topic":"bookkeeping for freelancers"}}'
```

Start the honeypot separately, in an isolated test environment only:

```bash
cd services/nova-command
NOVA_HONEYPOT_BIND=127.0.0.1 NOVA_HONEYPOT_PORT=8788 python3 honeypot/server.py
```

It records source IP, timestamp, method, path, user-agent and a coarse event class. It deliberately does not read or store request bodies, cookies, authorization headers, passwords, or API keys. Do not expose it publicly without a separate isolation and retention review.

## Docker

Build with `docker build -t nova-command services/nova-command`. Supply `NOVA_API_TOKEN` at runtime and mount a persistent volume at `/data`. Do not publish port 8787 publicly. The included Dockerfile runs as a non-root user.

## Cloudflare Python Worker

The production API runs as a Python Worker at `api.novacode.win` with the `nova-platform-data` D1 database. Deploy it from this directory with `uv run --group dev pywrangler deploy`; `workers-py` bundles the runtime SDK from `pyproject.toml`. Apply schema changes with `wrangler d1 migrations apply nova-platform-data --remote`. Do not point the app Workers at a different D1 database: they proxy to this API so all products share the same identity and account data.

Stripe subscriptions use hosted Checkout and the Customer Portal. Test mode is the default and billing stays disabled until the Worker has `NOVA_BILLING_ENABLED=true`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`. Store both keys as Worker secrets; never put them in source or committed vars. The active test prices are configured as `STRIPE_NOVA_BASIC_PRICE_ID` and `STRIPE_NOVA_PRO_PRICE_ID`. Configure the Stripe webhook for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.dispute.created`, `charge.refunded`, and `radar.early_fraud_warning.created` at `/api/v1/billing/webhook`. Set billing enabled only after the webhook endpoint and its signing secret are installed.

Basic unlocks NOVA 1–10 workspace backups; Pro unlocks NOVA Command planning and Sentinel's private bounty workspace. All users can download or import their workspace JSON. A paid plan entitlement is shared by the 16 product dashboards and is provisioned only from a valid signed Stripe subscription event.

## Turn payments on (test mode first)

1. In the Stripe dashboard (test mode), confirm both price IDs in `wrangler.toml` exist and are monthly recurring prices.
2. Add a webhook endpoint `https://api.novacode.win/api/v1/billing/webhook` with the events listed above.
3. From `services/nova-command`: `wrangler secret put STRIPE_SECRET_KEY` and `wrangler secret put STRIPE_WEBHOOK_SECRET`.
4. Set `NOVA_BILLING_ENABLED = "true"` in `wrangler.toml`, then deploy the API and every app in `apps/`.
5. In Stripe's Customer Portal settings, allow customers to switch between the Basic and Pro prices, update cards and cancel.
6. Buy a plan with card `4242 4242 4242 4242`. Also try `4000 0000 0000 0002` (declined) and `4000 0025 0000 3155` (3-D Secure).

`NOVA_REQUIRE_PAID_DASHBOARD = "true"` locks all dashboards behind a paid plan. The plan cards, marketing pages and API docs describe a free tier, so update that copy if you turn it on.

Run the payment tests with `python3 -m pytest` from this directory.
