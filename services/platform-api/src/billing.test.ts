import test from "node:test";
import assert from "node:assert/strict";
import { shouldApplyStripeEvent } from "./billing.js";
import { billingPlanForPrice } from "./billing.js";

test("subscription state accepts its first Stripe event", () => {
  assert.equal(shouldApplyStripeEvent(null, 1_700_000_000), true);
  assert.equal(shouldApplyStripeEvent(undefined, 1_700_000_000), true);
});

test("subscription state ignores an older or replayed event timestamp", () => {
  assert.equal(shouldApplyStripeEvent(1_700_000_001, 1_700_000_000), false);
  assert.equal(shouldApplyStripeEvent(1_700_000_000, 1_700_000_000), false);
});

test("subscription state accepts a newer Stripe event", () => {
  assert.equal(shouldApplyStripeEvent(1_700_000_000, 1_700_000_001), true);
});

test("Stripe prices map only to the matching paid NOVA plan", () => {
  const previousBasic = process.env.STRIPE_NOVA_BASIC_PRICE_ID;
  const previousPro = process.env.STRIPE_NOVA_PRO_PRICE_ID;
  process.env.STRIPE_NOVA_BASIC_PRICE_ID = "price_basic_test";
  process.env.STRIPE_NOVA_PRO_PRICE_ID = "price_pro_test";
  try {
    assert.equal(billingPlanForPrice("price_basic_test"), "basic");
    assert.equal(billingPlanForPrice("price_pro_test"), "pro");
    assert.equal(billingPlanForPrice("price_unknown"), null);
  } finally {
    if (previousBasic === undefined) delete process.env.STRIPE_NOVA_BASIC_PRICE_ID;
    else process.env.STRIPE_NOVA_BASIC_PRICE_ID = previousBasic;
    if (previousPro === undefined) delete process.env.STRIPE_NOVA_PRO_PRICE_ID;
    else process.env.STRIPE_NOVA_PRO_PRICE_ID = previousPro;
  }
});
