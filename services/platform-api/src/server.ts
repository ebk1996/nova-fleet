import "dotenv/config";
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import mongoose, { Schema } from "mongoose";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { cacheStatus } from "./cache.js";
import { billingRouter, billingWebhookHandler } from "./billing.js";
import { identityRouter } from "./identity.js";
import { bountyRouter } from "./bounty.js";
import { adminRouter } from "./admin.js";

const app = express();
app.disable("x-powered-by");
app.use(helmet());
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3000")
  .split(",").map((v) => v.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("origin_not_allowed"));
  },
  credentials: true,
}));
app.post("/api/v1/billing/webhook", rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: "draft-8", legacyHeaders: false }), express.raw({ type: "application/json", limit: "1mb" }), billingWebhookHandler);
app.use(express.json({ limit: "256kb", strict: true }));
app.use(rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: "draft-8", legacyHeaders: false }));

const ApprovalSchema = new Schema({
  approvalId: { type: String, required: true, unique: true, immutable: true },
  action: { type: String, required: true, immutable: true },
  programId: { type: String, required: true, immutable: true },
  asset: { type: String, required: true, immutable: true },
  scopeVersion: { type: String, required: true, immutable: true },
  status: { type: String, enum: ["approved", "revoked"], required: true, default: "approved" },
  expiresAt: { type: Date, required: true, immutable: true },
  createdBy: { type: String, required: true, immutable: true },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
  revokedAt: { type: Date, default: null },
  revokedBy: { type: String, default: null },
}, { versionKey: false });
ApprovalSchema.index({ approvalId: 1 }, { unique: true });
const Approval = mongoose.models.Approval || mongoose.model("Approval", ApprovalSchema);

const EventSchema = new Schema({
  eventId: { type: String, required: true, unique: true, immutable: true },
  eventType: { type: String, required: true, immutable: true },
  schemaVersion: { type: String, required: true, immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
  source: { type: String, required: true, immutable: true },
  finding: { type: Schema.Types.Mixed, required: true, immutable: true },
  artifacts: { type: Schema.Types.Mixed, default: {}, immutable: true },
  routing: { type: Schema.Types.Mixed, default: {}, immutable: true },
  provenance: { type: Schema.Types.Mixed, default: {}, immutable: true },
  ingestedAt: { type: Date, required: true, default: Date.now, immutable: true },
}, { versionKey: false });
EventSchema.index({ eventId: 1 }, { unique: true });
const FindingEvent = mongoose.models.FindingEvent || mongoose.model("FindingEvent", EventSchema);

const AuditSchema = new Schema({
  at: { type: Date, required: true, default: Date.now, immutable: true },
  actor: { type: String, required: true, immutable: true },
  action: { type: String, required: true, immutable: true },
  target: { type: String, required: true, immutable: true },
  details: { type: Schema.Types.Mixed, required: true, immutable: true },
}, { versionKey: false });
const Audit = mongoose.models.PlatformAudit || mongoose.model("PlatformAudit", AuditSchema);

function bearerMatches(req: Request, expected: string | undefined): boolean {
  if (!expected) return false;
  const supplied = req.header("authorization") || "";
  const candidate = supplied.startsWith("Bearer ") ? supplied.slice(7) : "";
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function requireService(req: Request, res: Response, next: NextFunction) {
  if (!bearerMatches(req, process.env.NOVA_SERVICE_TOKEN)) return res.status(401).json({ error: "unauthorized" });
  next();
}
function requireApprovalAdmin(req: Request, res: Response, next: NextFunction) {
  if (!bearerMatches(req, process.env.NOVA_APPROVAL_ADMIN_TOKEN)) return res.status(401).json({ error: "unauthorized" });
  next();
}

const approvalInput = z.object({
  action: z.literal("bounty_submit"),
  program_id: z.string().trim().min(1).max(160),
  asset: z.string().trim().min(1).max(500),
  scope_version: z.string().trim().min(1).max(120),
  expires_at: z.iso.datetime({ offset: true }),
  created_by: z.string().trim().min(1).max(120),
}).strict();
const findingInput = z.object({
  event_id: z.string().trim().min(1).max(160),
  event_type: z.literal("bounty.finding.verified"),
  schema_version: z.string().trim().min(1).max(40),
  created_at: z.iso.datetime({ offset: true }),
  source: z.string().trim().min(1).max(120),
  finding: z.object({
    finding_id: z.string().trim().min(1).max(160),
    program_id: z.string().trim().min(1).max(160),
    asset: z.string().trim().min(1).max(500),
    severity: z.enum(["critical", "high", "medium", "low", "informational"]),
    classification: z.string().nullable().optional(),
    verification: z.literal("human_verified"),
    authorization: z.object({
      status: z.literal("approved"),
      scope_version: z.string().trim().min(1).max(120),
      approval_id: z.string().uuid(),
      valid_until: z.string().datetime({ offset: true }).nullable().optional(),
    }).strict(),
  }).strict(),
  artifacts: z.record(z.string(), z.unknown()).optional(),
  routing: z.record(z.string(), z.unknown()).optional(),
  provenance: z.record(z.string(), z.unknown()).optional(),
}).strict();

app.use("/api/v1", identityRouter);
app.use("/api/v1", billingRouter);
app.use("/api/v1", bountyRouter);
app.use("/api/v1", adminRouter);

app.get("/health", async (_req, res) => {
  const cache = await cacheStatus();
  const database = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  res.status(database === "connected" ? 200 : 503).json({ service: "nova-platform-api", status: database === "connected" ? "ok" : "degraded", database, cache });
});
app.get("/live", (_req, res) => res.status(200).json({ status: "ok" }));
app.get("/api/v1", (_req, res) => res.json({ name: "NOVA Platform API", version: "1.1.0" }));

app.post("/api/v1/approvals", requireApprovalAdmin, async (req, res) => {
  const parsed = approvalInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_approval", issues: parsed.error.issues });
  const input = parsed.data;
  const expiresAt = new Date(input.expires_at);
  const now = Date.now();
  if (expiresAt.getTime() <= now || expiresAt.getTime() > now + 30 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ error: "approval_expiry_must_be_within_30_days" });
  }
  const approvalId = randomUUID();
  await Approval.create({ approvalId, action: input.action, programId: input.program_id, asset: input.asset, scopeVersion: input.scope_version, expiresAt, createdBy: input.created_by });
  await Audit.create({ actor: input.created_by, action: "approval.created", target: approvalId, details: { action: input.action, program_id: input.program_id, asset: input.asset, scope_version: input.scope_version, expires_at: expiresAt.toISOString() } });
  return res.status(201).json({ approval_id: approvalId, status: "approved", expires_at: expiresAt.toISOString() });
});

app.post("/api/v1/approvals/:id/revoke", requireApprovalAdmin, async (req, res) => {
  const actor = z.string().trim().min(1).max(120).safeParse(req.body?.revoked_by);
  if (!actor.success) return res.status(400).json({ error: "revoked_by_required" });
  const approval = await Approval.findOneAndUpdate(
    { approvalId: req.params.id, status: "approved" },
    { $set: { status: "revoked", revokedAt: new Date(), revokedBy: actor.data } },
    { new: true },
  );
  if (!approval) return res.status(404).json({ error: "active_approval_not_found" });
  await Audit.create({ actor: actor.data, action: "approval.revoked", target: approval.approvalId, details: { program_id: approval.programId, asset: approval.asset } });
  return res.json({ approval_id: approval.approvalId, status: approval.status, revoked_at: approval.revokedAt?.toISOString() });
});

app.post("/api/v1/events/findings", requireService, async (req, res) => {
  const parsed = findingInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_finding_event", issues: parsed.error.issues });
  const event = parsed.data;
  const auth = event.finding.authorization;
  const approval = await Approval.findOne({
    approvalId: auth.approval_id,
    action: "bounty_submit",
    programId: event.finding.program_id,
    asset: event.finding.asset,
    scopeVersion: auth.scope_version,
    status: "approved",
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!approval) return res.status(403).json({ error: "authorization_not_valid_for_finding_scope" });
  const approvalExpiryMs = new Date(
    String((approval as unknown as { expiresAt: Date }).expiresAt)
  ).getTime();

  if (auth.valid_until) {
    const requestedValidityMs = Date.parse(auth.valid_until);
    if (
      !Number.isFinite(requestedValidityMs) ||
      requestedValidityMs <= Date.now() ||
      requestedValidityMs > approvalExpiryMs
    ) {
      return res.status(403).json({ error: "event_validity_exceeds_approval" });
    }
  }
  try {
    await FindingEvent.create({
      eventId: event.event_id, eventType: event.event_type, schemaVersion: event.schema_version,
      createdAt: new Date(event.created_at), source: event.source, finding: event.finding,
      artifacts: event.artifacts || {}, routing: event.routing || {}, provenance: event.provenance || {},
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return res.status(200).json({ accepted: true, duplicate: true, event_id: event.event_id });
    throw error;
  }
  const digest = createHash("sha256").update(JSON.stringify(event)).digest("hex");
  await Audit.create({ actor: event.source, action: "finding.event.ingested", target: event.event_id, details: { approval_id: auth.approval_id, digest, finding_id: event.finding.finding_id } });
  return res.status(201).json({ accepted: true, duplicate: false, event_id: event.event_id, digest });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : "internal_error";
  if (message === "origin_not_allowed") return res.status(403).json({ error: "origin_not_allowed" });
  console.error("NOVA Platform API error:", message);
  return res.status(500).json({ error: "internal_error" });
});

async function start() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required");
  if (!process.env.NOVA_SERVICE_TOKEN || process.env.NOVA_SERVICE_TOKEN.length < 32) throw new Error("NOVA_SERVICE_TOKEN must be at least 32 characters");
  if (!process.env.NOVA_APPROVAL_ADMIN_TOKEN || process.env.NOVA_APPROVAL_ADMIN_TOKEN.length < 32) throw new Error("NOVA_APPROVAL_ADMIN_TOKEN must be at least 32 characters");
  await mongoose.connect(uri);
  const port = Number(process.env.PORT || 4000);
  app.listen(port, "0.0.0.0", () => console.log(`NOVA Platform API listening on ${port}`));
}
if (process.env.NODE_ENV !== "test") {
  start().catch((err) => { console.error("NOVA API startup failed:", err); process.exit(1); });
}
export { app };
