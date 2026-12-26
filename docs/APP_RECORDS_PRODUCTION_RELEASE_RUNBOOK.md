# NOVA Command app-records production release runbook

This runbook applies the app-records migration and releases the NOVA Command Worker. It is intentionally operator-confirmed: do not apply a production migration or deploy without reviewing the exact pending migration list and the current production backup.

## Target resources

- Worker: `nova-command`
- Production D1 database: `nova-platform-data`
- D1 binding: `DB`
- Migration: `migrations/0007_app_records.sql`
- Worker route: `api.novacode.win`

Run the commands from `services/nova-command` in the NOVA Fleet checkout. Wrangler reads the `wrangler.toml` in that directory.

## 1. Preflight and backup

Confirm the authenticated Cloudflare account is the one that owns the production Worker and D1 database. Never paste API tokens or session cookies into a ticket, commit, or chat.

```bash
cd ~/Downloads/nova-fleet/services/nova-command
npx wrangler whoami
npx wrangler d1 info nova-platform-data
npx wrangler d1 migrations list nova-platform-data --remote
```

Review the migration list. Stop if migrations other than the expected app-records migration are pending or if the database identity is not the intended production database.

Create a private local backup before changing production:

```bash
umask 077
mkdir -p ./backups
backup="./backups/nova-platform-data-before-app-records-$(date -u +%Y%m%dT%H%M%SZ).sql"
npx wrangler d1 export nova-platform-data --remote --output "$backup"
test -s "$backup" && echo "Backup file created: $backup"
```

Keep the backup outside Git and store it in an access-controlled location. The D1 migration apply command also captures a platform backup, but do not use that as a substitute for the separately retained export.

## 2. Apply the migration

Only proceed after confirming that `0007_app_records.sql` is the intended pending migration and the backup file is non-empty.

```bash
npx wrangler d1 migrations apply nova-platform-data --remote
npx wrangler d1 migrations list nova-platform-data --remote
```

Wrangler applies all pending migrations in the configured migrations directory, not just a filename passed on the command line. If additional migrations are pending, stop and review them before confirming.

## 3. Deploy NOVA Command

After the migration is confirmed applied:

```bash
npx wrangler deploy --config wrangler.toml
```

Do not deploy before the database schema is ready. Do not claim the app-records API is live until the deployed Worker version and the smoke tests below are verified.

## 4. Production smoke tests

Use a dedicated test account and a second account. Do not use a real customer's records for initial validation.

1. Sign in to the NOVA dashboard and open each of the 16 app workspaces.
2. Create, list, update, and delete a disposable record in each app using its registered record type.
3. Confirm records created by account A are not visible or mutable by account B.
4. Confirm a stale version update returns HTTP 409 and the client reloads the current record before retrying.
5. Confirm mutations from an untrusted Origin are rejected.
6. Confirm invalid record types, malformed JSON, and oversized bodies are rejected without creating records.
7. Confirm the Worker health endpoint and dashboard authentication still work.
8. Remove test records using the normal version-guarded delete path.

Record the deployed Worker version, migration list, test account IDs in a secure internal release log (never in this public repository), and pass/fail result for each test.

## 5. Release boundaries

The app-records API currently scopes data to individual user accounts. It does not provide organization membership, team sharing, delegated admin roles, or cross-account collaboration. Those require a separate tenancy design and migration.

The app workspaces store operator-entered records. A status such as approved, completed, resolved, or released is not proof that an external payment, identity-provider action, deployment, security scan, or third-party workflow occurred unless a real integration confirms it.

## References

- [Cloudflare Wrangler D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
- [Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [Cloudflare D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/)
