import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import mongoose, { Schema } from "mongoose";
import Stripe from "stripe";
import { requireNovaSession } from "./identity.js";

const router = express.Router();
declare global { namespace Express { interface Request { novaBillingUserId?: string } } }

const CustomerSchema = new Schema({
  userId: { type: String, required: true, unique: true, immutable: true },
  stripeCustomerId: { type: String, required: true, unique: true, immutable: true },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
}, { versionKey: false });
const BillingCustomer = mongoose.models.BillingCustomer || mongoose.model("BillingCustomer", CustomerSchema);

const SubscriptionSchema = new Schema({
  stripeSubscriptionId: { type: String, required: true, unique: true, immutable: true },
  stripeCustomerId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  productId: { type: String, required: true, default: "novasweep" },
  plan: { type: String, enum: ["basic", "pro"], required: true, default: "pro" },
  status: { type: String, required: true },
  currentPeriodEnd: { type: Date, default: null },
  cancelAtPeriodEnd: { type: Boolean, default: false },
  lastStripeEventCreated: { type: Number, default: null },
  riskReviewRequired: { type: Boolean, default: false },
  riskEventIds: { type: [String], default: [] },
  riskReasons: { type: [String], default: [] },
  updatedAt: { type: Date, required: true, default: Date.now },
}, { versionKey: false });
SubscriptionSchema.index({ userId: 1, productId: 1, status: 1 });
const BillingSubscription = mongoose.models.BillingSubscription || mongoose.model("BillingSubscription", SubscriptionSchema);

const WebhookSchema = new Schema({
  eventId: { type: String, required: true, unique: true, immutable: true },
  eventType: { type: String, required: true, immutable: true },
  status: { type: String, enum: ["processing", "processed"], required: true },
  receivedAt: { type: Date, required: true, default: Date.now },
}, { versionKey: false });
const BillingWebhookEvent = mongoose.models.BillingWebhookEvent || mongoose.model("BillingWebhookEvent", WebhookSchema);

export async function hasPaidNovaSweepSubscription(userId: string): Promise<boolean> {
  const productId = billingProductId();
  const subscription = await BillingSubscription.findOne({
    userId,
    productId,
    status: "active",
    $and: [
      { $or: [{ plan: "pro" }, { plan: { $exists: false } }] },
      { $or: [{ currentPeriodEnd: null }, { currentPeriodEnd: { $gt: new Date() } }] },
    ],
  }).select({ _id: 1 }).lean();
  return Boolean(subscription);
}

export async function getBillingAdminOverview() {
  const [subscriptions, activeSubscriptions, riskReviewRequired] = await Promise.all([
    BillingSubscription.countDocuments(),
    BillingSubscription.countDocuments({ status: "active", $or: [{ currentPeriodEnd: null }, { currentPeriodEnd: { $gt: new Date() } }] }),
    BillingSubscription.countDocuments({ riskReviewRequired: true }),
  ]);
  return { subscriptions, activeSubscriptions, riskReviewRequired, billingEnabled: env("NOVA_BILLING_ENABLED") === "true", billingMode: env("NOVA_BILLING_MODE") || "test" };
}

function env(name: string): string { return (process.env[name] || "").trim(); }
function billingProductId(): string { return env("NOVA_SWEEP_BILLING_PRODUCT_ID") || "novasweep"; }
function checkoutIntegrationIdentifier(): string {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  return `nova-sweep-${Array.from(randomBytes(8), (byte) => letters[byte % letters.length]).join("")}`;
}
export function shouldApplyStripeEvent(storedCreated: number | null | undefined, incomingCreated: number): boolean {
  return storedCreated == null || incomingCreated > storedCreated;
}
function stripeClient(): Stripe {
  if (env("NOVA_BILLING_ENABLED") !== "true") throw new Error("billing_disabled");
  const mode = env("NOVA_BILLING_MODE") || "test";
  if (mode !== "test" && mode !== "live") throw new Error("billing_mode_invalid");
  if (mode === "live" && process.env.NODE_ENV !== "production") throw new Error("billing_live_requires_production");
  const key = env("STRIPE_SECRET_KEY");
  const validKey = mode === "test"
    ? key.startsWith("rk_test_") || key.startsWith("sk_test_")
    : key.startsWith("rk_live_") || key.startsWith("sk_live_");
  if (!validKey) throw new Error(`stripe_${mode}_key_required`);
  return new Stripe(key);
}
export function billingPlanForPrice(priceId: string): "basic" | "pro" | null {
  if (priceId && priceId === env("STRIPE_NOVA_BASIC_PRICE_ID")) return "basic";
  if (priceId && priceId === env("STRIPE_NOVA_PRO_PRICE_ID")) return "pro";
  // Keep existing Pro subscriptions working during the price-ID migration.
  if (priceId && priceId === env("STRIPE_NOVASWEEP_PRICE_ID")) return "pro";
  return null;
}
function subscriptionPlan(value: unknown): "basic" | "pro" | null {
  const sub = value as { items?: { data?: Array<{ price?: string | { id?: string } }> } };
  for (const item of sub.items?.data || []) {
    const priceId = typeof item.price === "string" ? item.price : item.price?.id;
    if (priceId) {
      const plan = billingPlanForPrice(priceId);
      if (plan) return plan;
    }
  }
  return null;
}
async function syncSubscription(sub: Stripe.Subscription, eventCreated: number) {
  const plan = subscriptionPlan(sub);
  if (!plan) return false;
  const raw = sub as unknown as { id: string; customer: string | { id: string }; status: string; current_period_end?: number; cancel_at_period_end?: boolean };
  const customerId = typeof raw.customer === "string" ? raw.customer : raw.customer.id;
  const customer = await BillingCustomer.findOne({ stripeCustomerId: customerId }).lean() as { userId?: string } | null;
  if (!customer?.userId) throw new Error("billing_customer_mapping_missing");
  const fields = {
    stripeSubscriptionId: raw.id, stripeCustomerId: customerId, userId: customer.userId, productId: billingProductId(), plan,
    status: raw.status, currentPeriodEnd: raw.current_period_end ? new Date(raw.current_period_end * 1000) : null,
    cancelAtPeriodEnd: Boolean(raw.cancel_at_period_end), lastStripeEventCreated: eventCreated, updatedAt: new Date(),
  };
  const latest = await BillingSubscription.findOne({ stripeSubscriptionId: raw.id })
    .select({ lastStripeEventCreated: 1 }).lean() as { lastStripeEventCreated?: number | null } | null;
  if (latest && !shouldApplyStripeEvent(latest.lastStripeEventCreated, eventCreated)) return true;
  const result = await BillingSubscription.updateOne(
    { stripeSubscriptionId: raw.id, $or: [{ lastStripeEventCreated: null }, { lastStripeEventCreated: { $lt: eventCreated } }] },
    { $set: fields },
  );
  if (result.matchedCount) return true;
  if (await BillingSubscription.exists({ stripeSubscriptionId: raw.id })) return true;
  try {
    await BillingSubscription.create(fields);
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    // Concurrent first events race on the unique subscription ID; keep the first row.
  }
  return true;
}
async function markSubscriptionForRiskReview(stripe: Stripe, event: Stripe.Event) {
  let chargeId: string | undefined;
  let paymentIntentId: string | undefined;
  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    chargeId = charge.id;
  } else if (event.type === "radar.early_fraud_warning.created") {
    const warning = event.data.object as { payment_intent?: string | { id: string } };
    paymentIntentId = typeof warning.payment_intent === "string" ? warning.payment_intent : warning.payment_intent?.id;
  } else {
    const object = event.data.object as { charge?: string | { id: string } };
    chargeId = typeof object.charge === "string" ? object.charge : object.charge?.id;
  }
  let invoiceId: string | undefined;
  if (chargeId) {
    const charge = await stripe.charges.retrieve(chargeId) as unknown as {
      invoice?: string | { id?: string } | null;
      payment_intent?: string | { id?: string } | null;
    };
    invoiceId = typeof charge.invoice === "string" ? charge.invoice : charge.invoice?.id;
    paymentIntentId ||= typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  }
  if (!invoiceId && paymentIntentId) {
    const payments = await stripe.invoicePayments.list({
      payment: { type: "payment_intent", payment_intent: paymentIntentId }, limit: 100,
    });
    const payment = payments.data.find((row) => row.payment.payment_intent &&
      (typeof row.payment.payment_intent === "string" ? row.payment.payment_intent : row.payment.payment_intent.id) === paymentIntentId);
    const invoice = payment?.invoice;
    invoiceId = typeof invoice === "string" ? invoice : invoice && "id" in invoice ? invoice.id : undefined;
  }
  if (!invoiceId) return;
  const invoice = await stripe.invoices.retrieve(invoiceId) as unknown as {
    parent?: { subscription_details?: { subscription?: string | { id?: string } } | null } | null;
    subscription?: string | { id?: string } | null;
  };
  const subscription = invoice.parent?.subscription_details?.subscription || invoice.subscription;
  const subscriptionId = typeof subscription === "string" ? subscription : subscription?.id;
  if (!subscriptionId) return;
  await BillingSubscription.updateOne({ stripeSubscriptionId: subscriptionId }, {
    $set: { riskReviewRequired: true, updatedAt: new Date() },
    $addToSet: { riskEventIds: event.id, riskReasons: event.type },
  });
}
function verifyIdentityToken(token: string): string | null {
  const secret = env("NOVA_BILLING_IDENTITY_JWT_SECRET");
  if (secret.length < 32) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, signaturePart] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerPart, "base64url").toString("utf8")) as { alg?: string; typ?: string };
    if (header.alg !== "HS256" || (header.typ && header.typ !== "JWT")) return null;
    const expected = createHmac("sha256", secret).update(`${headerPart}.${payloadPart}`).digest();
    const supplied = Buffer.from(signaturePart, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const claims = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as {
      sub?: string; iss?: string; aud?: string | string[]; exp?: number; nbf?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const issuer = env("NOVA_BILLING_IDENTITY_ISSUER");
    const audience = env("NOVA_BILLING_IDENTITY_AUDIENCE");
    if (!issuer || !audience || !claims.sub || claims.sub.length > 200 || claims.iss !== issuer ||
        !aud.includes(audience) || !Number.isFinite(claims.exp) ||
        (claims.exp as number) <= now || (claims.nbf !== undefined && claims.nbf > now)) return null;
    return claims.sub;
  } catch { return null; }
}
function trustedBillingOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    const configured = (process.env.CORS_ORIGINS || "http://localhost:3000")
      .split(",").map((value) => value.trim()).filter(Boolean);
    const local = (host === "localhost" || host === "127.0.0.1") && url.protocol === "http:";
    return configured.includes(origin) && (local || url.protocol === "https:");
  } catch {
    return false;
  }
}

function requireBillingIdentity(req: Request, res: Response, next: NextFunction) {
  const value = req.header("authorization") || "";

  // Preserve signed JWT authentication for existing service integrations.
  if (value.startsWith("Bearer ")) {
    const userId = verifyIdentityToken(value.slice(7));
    if (!userId) return res.status(401).json({ error: "valid_identity_token_required" });
    req.novaBillingUserId = userId;
    return next();
  }

  // Browser requests use the shared NOVA Identity session cookie.
  const origin = req.header("origin");
  if (!origin || !trustedBillingOrigin(origin)) {
    return res.status(403).json({ error: "origin_not_allowed" });
  }

  return requireNovaSession(req, res, () => {
    if (!req.novaUserId) {
      return res.status(401).json({ error: "authentication_required" });
    }
    req.novaBillingUserId = req.novaUserId;
    return next();
  });
}

function publicBaseUrl(name: string): string {
  const value = env(name);
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error(`${name}_must_be_an_absolute_url`); }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") throw new Error(`${name}_must_use_https`);
  return value;
}
async function getOrCreateCustomer(userId: string, stripe: Stripe): Promise<string> {
  const existing = await BillingCustomer.findOne({ userId }).lean() as { stripeCustomerId?: string } | null;
  if (existing?.stripeCustomerId) return existing.stripeCustomerId;
  const customer = await stripe.customers.create({ metadata: { nova_user_id: userId } }, { idempotencyKey: `nova-customer-${userId}` });
  try {
    await BillingCustomer.create({ userId, stripeCustomerId: customer.id });
    return customer.id;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const winner = await BillingCustomer.findOne({ userId }).lean() as { stripeCustomerId?: string } | null;
    if (winner?.stripeCustomerId) {
      if (winner.stripeCustomerId !== customer.id) await stripe.customers.del(customer.id).catch(() => undefined);
      return winner.stripeCustomerId;
    }
    throw error;
  }
}

router.post("/billing/checkout", requireBillingIdentity, async (req, res) => {
  try {
    const plan = req.body?.plan === "basic" ? "basic" : req.body?.plan === "pro" ? "pro" : null;
    if (!plan) return res.status(400).json({ error: "billing_plan_invalid" });
    const price = env(plan === "basic" ? "STRIPE_NOVA_BASIC_PRICE_ID" : "STRIPE_NOVA_PRO_PRICE_ID") ||
      (plan === "pro" ? env("STRIPE_NOVASWEEP_PRICE_ID") : "");
    if (!price.startsWith("price_")) return res.status(503).json({ error: `nova_${plan}_price_not_configured` });
    const stripe = stripeClient();
    const userId = req.novaBillingUserId!;
    const customer = await getOrCreateCustomer(userId, stripe);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription", customer, client_reference_id: userId,
      integration_identifier: checkoutIntegrationIdentifier(),
      line_items: [{ price, quantity: 1 }],
      success_url: publicBaseUrl("NOVA_BILLING_SUCCESS_URL"),
      cancel_url: publicBaseUrl("NOVA_BILLING_CANCEL_URL"),
      metadata: { nova_user_id: userId, nova_product_id: "novasweep", nova_plan: plan },
      subscription_data: { metadata: { nova_user_id: userId, nova_product_id: "novasweep", nova_plan: plan } },
    }, { idempotencyKey: `nova-checkout-${userId}-${Date.now()}` });
    return res.status(201).json({ checkout_url: session.url, session_id: session.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "billing_error";
    if (message === "billing_disabled") return res.status(503).json({ error: "billing_disabled" });
    if (message === "stripe_test_key_required" || message === "stripe_live_key_required" || message === "billing_live_requires_production") return res.status(503).json({ error: message });
    console.error("NOVA billing checkout error:", message);
    return res.status(503).json({ error: "checkout_unavailable" });
  }
});

router.get("/billing/plans", (_req, res) => {
  const configured = (name: string) => env(name).startsWith("price_");
  const billingEnabled = env("NOVA_BILLING_ENABLED") === "true";
  return res.json({ currency: "USD", interval: "month", plans: [
    { id: "default", name: "Default", monthlyPrice: Number(env("NOVA_DEFAULT_MONTHLY_PRICE_USD") || 0), available: true },
    { id: "basic", name: "Basic", monthlyPrice: Number(env("NOVA_BASIC_MONTHLY_PRICE_USD") || 10), available: billingEnabled && configured("STRIPE_NOVA_BASIC_PRICE_ID") },
    { id: "pro", name: "Pro", monthlyPrice: Number(env("NOVA_PRO_MONTHLY_PRICE_USD") || 30), available: billingEnabled && (configured("STRIPE_NOVA_PRO_PRICE_ID") || configured("STRIPE_NOVASWEEP_PRICE_ID")) },
  ] });
});

router.post("/billing/portal", requireBillingIdentity, async (req, res) => {
  try {
    const stripe = stripeClient();
    const customer = await BillingCustomer.findOne({ userId: req.novaBillingUserId }).lean() as { stripeCustomerId?: string } | null;
    if (!customer?.stripeCustomerId) return res.status(404).json({ error: "billing_customer_not_found" });
    const portal = await stripe.billingPortal.sessions.create({ customer: customer.stripeCustomerId, return_url: publicBaseUrl("NOVA_BILLING_PORTAL_RETURN_URL") });
    return res.json({ portal_url: portal.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "billing_error";
    if (message === "billing_disabled") return res.status(503).json({ error: "billing_disabled" });
    if (message === "stripe_test_key_required" || message === "stripe_live_key_required" || message === "billing_live_requires_production") return res.status(503).json({ error: message });
    console.error("NOVA billing portal error:", message);
    return res.status(503).json({ error: "billing_portal_unavailable" });
  }
});

router.get("/entitlements/me", requireBillingIdentity, async (req, res) => {
  const rows = await BillingSubscription.find({ userId: req.novaBillingUserId, status: { $in: ["active", "trialing"] }, $or: [{ currentPeriodEnd: null }, { currentPeriodEnd: { $gt: new Date() } }] })
    .select({ _id: 0, productId: 1, status: 1, currentPeriodEnd: 1 }).lean();
  return res.json({ user_id: req.novaBillingUserId, entitlements: rows.map((row) => ({ product_id: row.productId, plan: row.plan, active: true, status: row.status, current_period_end: row.currentPeriodEnd ? new Date(row.currentPeriodEnd).toISOString() : null })) });
});

export async function billingWebhookHandler(req: Request, res: Response) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (env("NOVA_BILLING_ENABLED") !== "true" || !secret.startsWith("whsec_")) return res.status(503).json({ error: "billing_webhook_not_configured" });
  const signature = req.header("stripe-signature");
  if (!signature || !Buffer.isBuffer(req.body)) return res.status(400).json({ error: "invalid_webhook_request" });
  let event: Stripe.Event;
  try { event = stripeClient().webhooks.constructEvent(req.body, signature, secret); }
  catch { return res.status(400).json({ error: "invalid_webhook_signature" }); }
  try {
    await BillingWebhookEvent.create({ eventId: event.id, eventType: event.type, status: "processing" });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const previous = await BillingWebhookEvent.findOne({ eventId: event.id }).lean() as { status?: string; receivedAt?: Date } | null;
    if (previous?.status === "processed") return res.json({ received: true, duplicate: true });
    const staleBefore = new Date(Date.now() - 5 * 60_000);
    const claimed = await BillingWebhookEvent.findOneAndUpdate({ eventId: event.id, status: "processing", receivedAt: { $lt: staleBefore } }, { $set: { receivedAt: new Date() } }, { new: true }).lean();
    if (!claimed) return res.status(503).json({ error: "webhook_event_processing" });
  }
  try {
    if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
      const incoming = event.data.object as Stripe.Subscription;
      const sub = await stripeClient().subscriptions.retrieve(incoming.id);
      if (!subscriptionPlan(sub)) {
        await BillingWebhookEvent.updateOne({ eventId: event.id }, { $set: { status: "processed" } });
        return res.json({ received: true, duplicate: false, ignored: "unmapped_product" });
      }
      await syncSubscription(sub, event.created);
    }
    if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object as unknown as { subscription?: string | { id?: string } };
      const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id;
      if (subscriptionId) {
        const current = await stripeClient().subscriptions.retrieve(subscriptionId);
        await syncSubscription(current, event.created);
      }
    }
    if (event.type === "invoice.paid") {
      const invoice = event.data.object as unknown as { subscription?: string | { id?: string } };
      const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id;
      if (subscriptionId) {
        const current = await stripeClient().subscriptions.retrieve(subscriptionId);
        if (!subscriptionPlan(current)) {
          await BillingWebhookEvent.updateOne({ eventId: event.id }, { $set: { status: "processed" } });
          return res.json({ received: true, duplicate: false, ignored: "unmapped_product" });
        }
        await syncSubscription(current, event.created);
      }
    }
    if (["charge.dispute.created", "charge.refunded", "radar.early_fraud_warning.created"].includes(event.type)) {
      await markSubscriptionForRiskReview(stripeClient(), event);
    }
    await BillingWebhookEvent.updateOne({ eventId: event.id }, { $set: { status: "processed" } });
    return res.json({ received: true, duplicate: false });
  } catch (error) {
    await BillingWebhookEvent.deleteOne({ eventId: event.id }).catch(() => undefined);
    console.error("NOVA billing webhook processing failed");
    return res.status(500).json({ error: "webhook_processing_failed" });
  }
}
export { router as billingRouter };
