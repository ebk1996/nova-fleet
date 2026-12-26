#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const root = new URL("../", import.meta.url);
const worker = await readFile(new URL("services/nova-command/worker.py", root), "utf8");
const migration = await readFile(new URL("services/nova-command/migrations/0007_app_records.sql", root), "utf8");
const packageJson = JSON.parse(await readFile(new URL("package.json", root), "utf8"));

const expected = [
  "nova-one", "nova-cloud", "nova-flow", "nova-vault", "nova-identity",
  "nova-book", "nova-test", "nova-forge", "nova-fleet", "nova-code",
  "nova-sweep", "nova-iq", "nova-graph", "nova-hub", "bidworld-nexus", "nova-events"
];
const mapBlock = worker.match(/APP_RECORD_TYPES = \{([\s\S]*?)\n\}/);
assert.ok(mapBlock, "Worker must define an app-specific record type registry.");
const configured = [...mapBlock[1].matchAll(/^\s*"(.*?)":\s*\{/gm)].map((m) => m[1]).sort();
assert.deepEqual(configured, [...expected].sort(), "All 16 apps must have explicit record types.");
for (const token of [
  "async def list_app_records(", "async def create_app_record(",
  "async def update_app_record(", "async def delete_app_record(",
  "record_version_conflict", "trusted_origin_required", "record_data_too_large",
  "WHERE record_id=? AND user_id=? AND app_id=?"
]) assert.ok(worker.includes(token), `Missing API safety or behavior marker: ${token}`);

const readBodyStart = worker.indexOf("    async def read_body(self, request):");
const readBodyEnd = worker.indexOf("\n    def origin_allowed", readBodyStart);
assert.ok(readBodyStart >= 0 && readBodyEnd > readBodyStart, "Worker must define a bounded request body parser.");
const readBodySource = worker.slice(readBodyStart, readBodyEnd);
assert.ok(readBodySource.includes("await request.text()"), "Request parsing must inspect the actual body, not only Content-Length.");
assert.ok(readBodySource.includes("len(raw_body.encode(\"utf-8\")) > 65536"), "Request parsing must enforce the byte limit for chunked or undeclared-length bodies.");
assert.ok(readBodySource.includes("json.loads(raw_body)"), "Request parsing must parse only after checking the raw body size.");
assert.ok(!readBodySource.includes("await request.json()"), "Unbounded JSON parsing must not happen before the body-size check.");

assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS app_records"));
assert.ok(migration.includes("REFERENCES users(user_id) ON DELETE CASCADE"));
assert.ok(migration.includes("app_records_owner_app_type_updated"));


const dashboard = await readFile(new URL("packages/nova-dashboard/dashboard.js", root), "utf8");
const studios = await readFile(new URL("packages/nova-dashboard/app-studios.js", root), "utf8");
for (const callback of ["onListRecords", "onCreateRecord", "onUpdateRecord", "onDeleteRecord"]) {
  assert.ok(dashboard.includes(callback), `Dashboard must expose ${callback} to app studios.`);
}
const syntaxStudio = studios.match(/"nova-code": \{([\s\S]*?)\n  \}\n\};/);
assert.ok(syntaxStudio, "Syntax must have a dedicated engineering delivery workspace.");
for (const capability of ["work_items", "pull_requests", "decisions", "onCreateRecord", "onUpdateRecord", "repository", "acceptance", "rationale"]) {
  assert.ok(syntaxStudio[1].includes(capability), `Syntax studio must support ${capability}.`);
}
assert.ok(syntaxStudio[1].includes("Build and source-control status are not live integrations"), "Syntax must distinguish manual records from live repository status.");
assert.ok(worker.includes('"nova-code": {"work_items", "pull_requests", "decisions"}'), "Syntax record types must remain registered.");

const foundryStudio = studios.match(/"nova-forge": \{([\s\S]*?)\n  \},\n  "nova-graph"/);
assert.ok(foundryStudio, "Foundry must have a dedicated release governance workspace.");
for (const capability of ["releases", "artifacts", "approvals", "onCreateRecord", "onUpdateRecord", "release_id", "digest", "approver"]) {
  assert.ok(foundryStudio[1].includes(capability), `Foundry studio must support ${capability}.`);
}
assert.ok(foundryStudio[1].includes("no build, signature, scan, or deployment was verified"), "Foundry must distinguish release evidence from verified build/deployment actions.");
assert.ok(worker.includes('"nova-forge": {"releases", "artifacts", "approvals"}'), "Foundry record types must remain registered.");

const proofStudio = studios.match(/"nova-test": \{([\s\S]*?)\n  \},\n  "nova-events"/);
assert.ok(proofStudio, "Proof must have a dedicated release-readiness studio.");
for (const capability of ["test_plans", "test_runs", "defects", "onCreateRecord", "onUpdateRecord"]) {
  assert.ok(proofStudio[1].includes(capability), `Proof studio must support ${capability}.`);
}
assert.ok(proofStudio[1].includes("No tests were run"), "Proof must not represent a draft as an executed test.");


const relayStudio = studios.match(/"nova-flow": \{([\s\S]*?)\n  \},\n  "nova-sweep"/);
assert.ok(relayStudio, "Relay must have a dedicated workflow control room.");
for (const capability of ["workflows", "executions", "exceptions", "onCreateRecord", "onUpdateRecord", "destination_contacted: false", "dispatched: false", "https:"]) {
  assert.ok(relayStudio[1].includes(capability), `Relay studio must support ${capability}.`);
}
assert.ok(relayStudio[1].includes("No webhook was activated or sent"), "Relay must not claim workflow drafts execute.");
assert.ok(relayStudio[1].includes("destination was not contacted"), "Relay payload validation must not imply dispatch.");


const sentinelStudio = studios.match(/"nova-sweep": \{([\s\S]*?)\n  \},\n  "nova-book"/);
assert.ok(sentinelStudio, "Sentinel must have a dedicated remediation workspace.");
for (const capability of ["findings", "remediations", "exceptions", "onCreateRecord", "onUpdateRecord", "verification_status: \"not_verified\"", "source: \"operator_entered\""]) {
  assert.ok(sentinelStudio[1].includes(capability), `Sentinel studio must support ${capability}.`);
}
assert.ok(sentinelStudio[1].includes("independently verify remediation"), "Sentinel must not claim automatic remediation verification.");
assert.ok(sentinelStudio[1].includes("No fix was verified"), "Sentinel must distinguish status changes from verified fixes.");


const gatherStudio = studios.match(/"nova-events": \{([\s\S]*?)\n  \},\n  "nova-flow"/);
assert.ok(gatherStudio, "Gather must have a dedicated event operations workspace.");
for (const capability of ["events", "run_of_show", "vendors", "changes", "onCreateRecord", "onUpdateRecord", "event_id", "checkpoints"]) {
  assert.ok(gatherStudio[1].includes(capability), `Gather studio must support ${capability}.`);
}
assert.ok(gatherStudio[1].includes("Completion reflects manual operator updates"), "Gather must not imply automatic event verification.");


const bidworldStudio = studios.match(/"bidworld-nexus": \{([\s\S]*?)\n  \},\n  "nova-iq"/);
assert.ok(bidworldStudio, "BidWorld must have a dedicated opportunity pipeline.");
for (const capability of ["opportunities", "bid_reviews", "outcomes", "onCreateRecord", "onUpdateRecord", "estimated_value", "decision", "actual_value"]) {
  assert.ok(bidworldStudio[1].includes(capability), `BidWorld must support ${capability}.`);
}
assert.ok(bidworldStudio[1].includes("does not transmit a bid"), "BidWorld must not imply portal submission.");
assert.ok(bidworldStudio[1].includes("not procurement portal confirmations"), "BidWorld must distinguish recorded stages from external confirmation.");


const prismStudio = studios.match(/"nova-iq": \{([\s\S]*?)\n  \},\n  "nova-vault"/);
assert.ok(prismStudio, "Prism must have a dedicated evidence and decision workspace.");
for (const capability of ["sources", "syntheses", "decisions", "scenarios", "onCreateRecord", "source_id", "confidence"]) {
  assert.ok(prismStudio[1].includes(capability), `Prism must support ${capability}.`);
}
assert.ok(prismStudio[1].includes("does not independently verify source accuracy"), "Prism must distinguish entered evidence from verified research.");


const ledgerStudio = studios.match(/"nova-book": \{([\s\S]*?)\n  \},\n  "nova-hub"/);
assert.ok(ledgerStudio, "Ledger must have a dedicated finance operations workspace.");
for (const capability of ["invoices", "expenses", "reconciliations", "onCreateRecord", "onUpdateRecord", "payment_verified: false", "externally_verified: false"]) {
  assert.ok(ledgerStudio[1].includes(capability), `Ledger studio must support ${capability}.`);
}
assert.ok(ledgerStudio[1].includes("no payments or bank matching were performed"), "Ledger must not imply bank or payment integration.");


const launchpadStudio = studios.match(/"nova-fleet": \{([\s\S]*?)\n  \},\n  "nova-test"/);
assert.ok(launchpadStudio, "Launchpad must have a dedicated fleet operations command center.");
for (const capability of ["services", "incidents", "changes", "onCreateRecord", "onUpdateRecord", "criticality", "severity", "rollback", "scheduled_for"]) {
  assert.ok(launchpadStudio[1].includes(capability), `Launchpad studio must support ${capability}.`);
}
assert.ok(launchpadStudio[1].includes("no live provider telemetry or deployment action was performed"), "Launchpad must distinguish manual operations records from live telemetry or deployments.");
assert.ok(worker.includes('"nova-fleet": {"services", "incidents", "changes"}'), "Launchpad record types must remain registered.");

const commonStudio = studios.match(/"nova-hub": \{([\s\S]*?)\n  \},\n  "nova-cloud"/);
assert.ok(commonStudio, "Common must have a dedicated team service and communications workspace.");
for (const capability of ["requests", "announcements", "content", "onCreateRecord", "onUpdateRecord", "priority", "audience", "reviewer", "ready_for_publication"]) {
  assert.ok(commonStudio[1].includes(capability), `Common studio must support ${capability}.`);
}
assert.ok(commonStudio[1].includes("no external message or content was published"), "Common must distinguish approval records from external publication.");
assert.ok(worker.includes('"nova-hub": {"requests", "announcements", "content"}'), "Common record types must remain registered.");

const atlasStudio = studios.match(/"nova-graph": \{([\s\S]*?)\n  \},\n  "nova-identity"/);
assert.ok(atlasStudio, "Atlas must have a dedicated data catalog and lineage workspace.");
for (const capability of ["entities", "relationships", "lineage", "onCreateRecord", "onUpdateRecord", "from_id", "destination_id", "transformation"]) {
  assert.ok(atlasStudio[1].includes(capability), `Atlas studio must support ${capability}.`);
}
assert.ok(atlasStudio[1].includes("not automatically discovered or independently validated"), "Atlas must distinguish curated graph records from discovered topology.");
assert.ok(worker.includes('"nova-graph": {"entities", "relationships", "lineage"}'), "Atlas graph record types must remain registered.");

const personaStudio = studios.match(/"nova-identity": \{([\s\S]*?)\n  \},\n  "bidworld-nexus"/);
assert.ok(personaStudio, "Persona must have a dedicated identity governance workspace.");
for (const capability of ["access_requests", "access_reviews", "exceptions", "onCreateRecord", "onUpdateRecord", "requested_role", "reviewer", "controls", "expires_on"]) {
  assert.ok(personaStudio[1].includes(capability), `Persona studio must support ${capability}.`);
}
assert.ok(personaStudio[1].includes("no accounts or permissions were provisioned or changed"), "Persona must distinguish attestations from live identity-provider actions.");
assert.ok(personaStudio[1].includes("never passwords"), "Persona must warn against storing credentials.");
assert.ok(worker.includes('"nova-identity": {"access_reviews", "access_requests", "exceptions"}'), "Persona identity record types must remain registered.");

const orbitStudio = studios.match(/"nova-one": \{([\s\S]*?)\n  \},\n  "nova-code"/);
assert.ok(orbitStudio, "Orbit must have a dedicated portfolio coordination workspace.");
for (const capability of ["outcomes", "milestones", "blockers", "onCreateRecord", "onUpdateRecord", "outcome_id", "target_date", "metric", "Open blockers"]) {
  assert.ok(orbitStudio[1].includes(capability), `Orbit studio must support ${capability}.`);
}
assert.ok(orbitStudio[1].includes("no cross-app actions were triggered"), "Orbit must distinguish portfolio records from live cross-app execution.");
assert.ok(worker.includes('"nova-one": {"outcomes", "milestones", "blockers"}'), "Orbit portfolio record types must remain registered.");

const cloudhavenStudio = studios.match(/"nova-cloud": \{([\s\S]*?)\n  \},\n  "nova-forge"/);
assert.ok(cloudhavenStudio, "Cloudhaven must have a dedicated cloud operations workspace.");
for (const capability of ["assets", "maintenance", "renewals", "incidents", "onCreateRecord", "onUpdateRecord", "monthly_cost", "dependencies", "scheduled_for", "expires_on", "severity"]) {
  assert.ok(cloudhavenStudio[1].includes(capability), `Cloudhaven studio must support ${capability}.`);
}
assert.ok(cloudhavenStudio[1].includes("no provider APIs or infrastructure actions were used"), "Cloudhaven must distinguish manual records from live provider operations.");
assert.ok(worker.includes('"nova-cloud": {"assets", "renewals", "maintenance", "incidents"}'), "Cloudhaven incident records must be registered.");

const obsidianStudio = studios.match(/"nova-vault": \{([\s\S]*?)\n  \},\n  "nova-one"/);
assert.ok(obsidianStudio, "Obsidian must have a dedicated asset governance workspace.");
for (const capability of ["assets", "custody_reviews", "disposals", "onCreateRecord", "onUpdateRecord", "operator_attestation", "execution_status: \"not_executed\""]) {
  assert.ok(obsidianStudio[1].includes(capability), `Obsidian must support ${capability}.`);
}
assert.ok(obsidianStudio[1].includes("Never enter passwords"), "Obsidian must warn against storing credentials.");
assert.ok(obsidianStudio[1].includes("no device, account, or storage actions were executed"), "Obsidian must not imply device-management or deletion actions.");

const sqlCheck = spawnSync("python3", ["-c", "import sqlite3,sys; db=sqlite3.connect(':memory:'); db.execute('CREATE TABLE users(user_id TEXT PRIMARY KEY)'); db.executescript(sys.stdin.read()); print('sqlite migration ok')"], { input: migration, encoding: "utf8" });
assert.equal(sqlCheck.status, 0, sqlCheck.stderr || "Migration must execute in SQLite.");
assert.match(packageJson.scripts.test, /test-app-records\.mjs/);

// Production route security and subscription regression checks.
const authGate = worker.indexOf("user, denied = await self.require_user(request)");
const recordRouter = worker.indexOf("app_record_parts = path.strip");
assert.ok(authGate >= 0 && recordRouter > authGate,
  "App-record routes must execute after authenticated-user enforcement.");

const paidGate = worker.indexOf("if self.paid_dashboard_required() and");
assert.ok(paidGate >= 0, "Configurable paid-dashboard gate must exist.");
const paidGateBlock = worker.slice(paidGate, worker.indexOf("\n        if path.startswith(\"/api/v1/backups\")", paidGate));
assert.ok(paidGateBlock.includes('path.startswith("/api/v1/apps/")') &&
          paidGateBlock.includes('"/records" in path'),
  "App-record routes must be included in the configurable Basic-plan gate.");
assert.ok(paidGateBlock.includes('await self.require_plan(uid, "basic")'),
  "Paid dashboard enforcement must require Basic for app records.");

assert.ok(worker.includes('await self.require_plan(uid, "pro")'),
  "Existing Pro-only feature restrictions must remain intact.");

assert.ok(worker.includes(
  '"FROM app_records WHERE record_id=? AND user_id=? AND app_id=?",'
), "Record re-fetches must be scoped to the owning user and app.");
assert.ok(worker.includes(
  '"WHERE record_id=? AND user_id=? AND app_id=? AND version=?",'
), "Updates and deletes must enforce record, owner, app, and version.");
assert.ok(worker.includes(
  '"SELECT version FROM app_records WHERE record_id=? AND user_id=? AND app_id=?"'
), "Conflict lookups must remain scoped to the owning app.");

assert.ok(worker.includes(
  'if len(app_record_parts) in {5, 6} and app_record_parts[:3] == ["api", "v1", "apps"]'
), "App-record route must validate the API path structure.");
assert.ok(worker.includes('if app_id not in APP_RECORD_TYPES:'),
  "Unknown app IDs must be rejected.");

console.log("PASS: app record API covers all 16 apps; migration executes; ownership and version guards are present.");
