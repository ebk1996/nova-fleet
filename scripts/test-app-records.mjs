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

assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS app_records"));
assert.ok(migration.includes("REFERENCES users(user_id) ON DELETE CASCADE"));
assert.ok(migration.includes("app_records_owner_app_type_updated"));

const sqlCheck = spawnSync("python3", ["-c", "import sqlite3,sys; db=sqlite3.connect(':memory:'); db.execute('CREATE TABLE users(user_id TEXT PRIMARY KEY)'); db.executescript(sys.stdin.read()); print('sqlite migration ok')"], { input: migration, encoding: "utf8" });
assert.equal(sqlCheck.status, 0, sqlCheck.stderr || "Migration must execute in SQLite.");
assert.match(packageJson.scripts.test, /test-app-records\.mjs/);
console.log("PASS: app record API covers all 16 apps; migration executes; ownership and version guards are present.");
