import express, { type Request, type Response, type NextFunction } from "express";
import mongoose, { Schema } from "mongoose";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireNovaSession, requireTrustedOrigin } from "./identity.js";
import { hasPaidNovaSweepSubscription } from "./billing.js";

const router = express.Router();

const ProgramSchema = new Schema({
  programId: { type: String, required: true, unique: true, immutable: true },
  userId: { type: String, required: true, index: true, immutable: true },
  name: { type: String, required: true, maxlength: 120 },
  programUrl: { type: String, required: true, maxlength: 1000 },
  scopeVersion: { type: String, required: true, maxlength: 120 },
  assets: { type: [String], required: true },
  expiresAt: { type: Date, required: true },
  authorizationConfirmedAt: { type: Date, required: true, immutable: true },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
  updatedAt: { type: Date, required: true, default: Date.now },
}, { versionKey: false });
ProgramSchema.index({ userId: 1, expiresAt: 1 });

const FindingSchema = new Schema({
  findingId: { type: String, required: true, unique: true, immutable: true },
  userId: { type: String, required: true, index: true, immutable: true },
  programId: { type: String, required: true, index: true, immutable: true },
  asset: { type: String, required: true, maxlength: 500, immutable: true },
  title: { type: String, required: true, maxlength: 180 },
  severity: { type: String, enum: ["critical", "high", "medium", "low", "informational"], required: true },
  summary: { type: String, required: true, maxlength: 8000 },
  status: { type: String, enum: ["draft"], required: true, default: "draft", immutable: true },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
}, { versionKey: false });
FindingSchema.index({ userId: 1, createdAt: -1 });

const Program = mongoose.models.NovaBountyProgram || mongoose.model("NovaBountyProgram", ProgramSchema);
const Finding = mongoose.models.NovaBountyFinding || mongoose.model("NovaBountyFinding", FindingSchema);

export async function getBountyAdminOverview() {
  const [programs, draftFindings] = await Promise.all([
    Program.countDocuments(),
    Finding.countDocuments({ status: "draft" }),
  ]);
  return { programs, draftFindings };
}

const programInput = z.object({
  name: z.string().trim().min(1).max(120),
  program_url: z.string().url().max(1000),
  scope_version: z.string().trim().min(1).max(120),
  expires_at: z.iso.datetime({ offset: true }),
  assets: z.array(z.string().trim().min(1).max(500)).min(1).max(100),
  authorization_confirmed: z.literal(true),
}).strict();

const findingInput = z.object({
  program_id: z.string().trim().min(1).max(80),
  asset: z.string().trim().min(1).max(500),
  title: z.string().trim().min(1).max(180),
  severity: z.enum(["critical", "high", "medium", "low", "informational"]),
  summary: z.string().trim().min(1).max(8000),
}).strict();

async function requirePaidBountyMember(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.novaUserId || !(await hasPaidNovaSweepSubscription(req.novaUserId))) {
      return res.status(403).json({ error: "pro_membership_required" });
    }
    next();
  } catch (error) { next(error); }
}

router.use(requireNovaSession, requirePaidBountyMember);

router.get("/bounty/programs", async (req, res, next) => {
  try {
    const programs = await Program.find({ userId: req.novaUserId }).sort({ updatedAt: -1 }).limit(100)
      .select({ _id: 0, programId: 1, name: 1, programUrl: 1, scopeVersion: 1, assets: 1, expiresAt: 1, createdAt: 1 }).lean();
    return res.json({ programs });
  } catch (error) { next(error); }
});

router.post("/bounty/programs", requireTrustedOrigin, async (req, res, next) => {
  try {
    const parsed = programInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_authorized_program" });
    const programUrl = new URL(parsed.data.program_url);
    if (programUrl.protocol !== "https:") return res.status(400).json({ error: "program_url_must_use_https" });
    const assets = [...new Set(parsed.data.assets)];
    if (assets.length !== parsed.data.assets.length) return res.status(400).json({ error: "assets_must_be_unique" });
    const expiresAt = new Date(parsed.data.expires_at);
    if (expiresAt <= new Date() || expiresAt.getTime() > Date.now() + 365 * 86400000) {
      return res.status(400).json({ error: "scope_expiry_must_be_within_365_days" });
    }
    const program = await Program.create({
      programId: randomUUID(), userId: req.novaUserId, name: parsed.data.name,
      programUrl: programUrl.toString(), scopeVersion: parsed.data.scope_version, assets,
      expiresAt, authorizationConfirmedAt: new Date(),
    });
    return res.status(201).json({ program });
  } catch (error) { next(error); }
});

router.get("/bounty/findings", async (req, res, next) => {
  try {
    const findings = await Finding.find({ userId: req.novaUserId }).sort({ createdAt: -1 }).limit(200)
      .select({ _id: 0, findingId: 1, programId: 1, asset: 1, title: 1, severity: 1, summary: 1, status: 1, createdAt: 1 }).lean();
    return res.json({ findings });
  } catch (error) { next(error); }
});

router.post("/bounty/findings", requireTrustedOrigin, async (req, res, next) => {
  try {
    const parsed = findingInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_draft_finding" });
    const program = await Program.findOne({
      programId: parsed.data.program_id,
      userId: req.novaUserId,
      expiresAt: { $gt: new Date() },
      assets: parsed.data.asset,
    }).select({ programId: 1 }).lean();
    if (!program) return res.status(403).json({ error: "finding_asset_not_in_active_authorized_scope" });
    const finding = await Finding.create({
      findingId: randomUUID(), userId: req.novaUserId, programId: parsed.data.program_id,
      asset: parsed.data.asset, title: parsed.data.title, severity: parsed.data.severity,
      summary: parsed.data.summary, status: "draft",
    });
    return res.status(201).json({ finding });
  } catch (error) { next(error); }
});

export { router as bountyRouter };
