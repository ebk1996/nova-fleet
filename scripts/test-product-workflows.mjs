#!/usr/bin/env node
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workflowsPath = path.join(root, "packages", "nova-dashboard", "product-workflows.json");
const workflows = JSON.parse(await readFile(workflowsPath, "utf8"));
const expectedSlugs = [
  "bidworld-nexus", "nova-book", "nova-cloud", "nova-code",
  "nova-events", "nova-fleet", "nova-flow", "nova-forge",
  "nova-graph", "nova-hub", "nova-identity", "nova-iq",
  "nova-one", "nova-sweep", "nova-test", "nova-vault"
].sort();

assert.deepEqual(Object.keys(workflows).sort(), expectedSlugs,
  "Product workflows must cover exactly the 16 supported NOVA apps.");

const headlines = [];
for (const [slug, steps] of Object.entries(workflows)) {
  assert.ok(Array.isArray(steps), `${slug}: workflow must be an array.`);
  assert.equal(steps.length, 4, `${slug}: workflow must contain one job and three steps.`);
  for (const [index, step] of steps.entries()) {
    assert.equal(typeof step, "string", `${slug}: step ${index + 1} must be text.`);
    assert.ok(step.trim().length >= 12, `${slug}: step ${index + 1} is too vague or empty.`);
    assert.ok(step.length <= 180, `${slug}: step ${index + 1} is too long for product UI.`);
  }
  assert.equal(new Set(steps.map((step) => step.trim().toLowerCase())).size, 4,
    `${slug}: workflow steps must not repeat.`);
  headlines.push(steps[0].trim().toLowerCase());
}
assert.equal(new Set(headlines).size, expectedSlugs.length,
  "Every app must have a distinct primary job statement.");

const appsDir = path.join(root, "apps");
const configuredSlugs = [];
for (const item of await readdir(appsDir, { withFileTypes: true })) {
  if (!item.isDirectory()) continue;
  const configPath = path.join(appsDir, item.name, "public", "assets", "nova-ui-config.js");
  let source;
  try { source = await readFile(configPath, "utf8"); } catch { continue; }
  const prefix = "window.NOVA_APP=";
  assert.ok(source.startsWith(prefix), `${item.name}: NOVA app config has an unexpected format.`);
  const config = JSON.parse(source.slice(prefix.length).trim().replace(/;$/, ""));
  configuredSlugs.push(config.slug);
  assert.ok(workflows[config.slug], `${item.name}: no product workflow for ${config.slug}.`);
}
assert.deepEqual(configuredSlugs.sort(), expectedSlugs,
  "The app configuration inventory and workflow inventory must match exactly.");

console.log(`PASS: ${expectedSlugs.length} NOVA apps have distinct, complete product workflows.`);
