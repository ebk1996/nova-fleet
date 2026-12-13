import { test } from "node:test";
import assert from "node:assert/strict";

test("Worker runtime is available", () => {
  assert.equal(typeof Response.json, "function");
});
