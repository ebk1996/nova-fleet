# NOVA app records API

The app records API provides durable, authenticated operational records for all 16 NOVA products. Each product has a dedicated dashboard workflow backed by the shared records API.

## Ownership and limits

- Every read, update, and delete is scoped to the authenticated user and app ID.
- The app ID and record type must match the server-side registry.
- Record titles are limited to 160 characters; JSON data is limited to 32 KiB.
- Raw request bodies are limited to 64 KiB before JSON parsing.
- List responses are limited to 100 records.
- Updates and deletes require the current record version. Stale writes return HTTP 409.
- Mutations require a trusted NOVA origin and are added to the existing audit log.
- Data remains user-owned for now. Organization/team sharing, delegated roles, and shared tenant workspaces are not implemented by this API.

## Supported record types

| Product | Record types |
|---|---|
| Orbit | outcomes, milestones, blockers |
| Cloudhaven | assets, renewals, maintenance, incidents |
| Relay | workflows, executions, exceptions |
| Obsidian | assets, licenses, renewals, custody_reviews, disposals |
| Persona | access_reviews, access_requests, exceptions |
| Ledger | invoices, expenses, reconciliations |
| Proof | test_plans, test_runs, defects |
| Foundry | releases, artifacts, approvals |
| Launchpad | services, incidents, changes |
| Syntax | work_items, pull_requests, decisions |
| Sentinel | findings, remediations, exceptions |
| Prism | sources, syntheses, decisions, scenarios |
| Atlas | entities, relationships, lineage |
| Common | requests, announcements, content |
| BidWorld | opportunities, bid_reviews, outcomes |
| Gather | events, run_of_show, vendors, changes |

## Endpoints

All endpoints require a valid NOVA session cookie.

- `GET /api/v1/apps/{app_id}/records?type={record_type}&limit=50`
- `POST /api/v1/apps/{app_id}/records`
- `PATCH /api/v1/apps/{app_id}/records/{record_id}`
- `DELETE /api/v1/apps/{app_id}/records/{record_id}`

Create body:

```json
{
  "type": "milestones",
  "title": "Q1 customer onboarding",
  "data": { "owner": "operations", "due_date": "2027-01-31", "status": "planned" }
}
```

Update body (the version must match the latest record):

```json
{
  "version": 1,
  "title": "Q1 customer onboarding",
  "data": { "owner": "operations", "due_date": "2027-02-07", "status": "in_progress" }
}
```

Delete body:

```json
{ "version": 2 }
```

Responses include the record version and timestamps. A 409 response means the client must reload the current record before retrying.
