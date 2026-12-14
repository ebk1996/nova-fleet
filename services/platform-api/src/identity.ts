import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import express, { type Request, type Response, type NextFunction } from "express";
import mongoose, { Schema } from "mongoose";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

const router = express.Router();
const scrypt = promisify(scryptCallback);

declare global {
  namespace Express {
    interface Request {
      novaUserId?: string;
      novaUserRole?: "member" | "admin";
    }
  }
}

const UserSchema = new Schema({
  userId: { type: String, required: true, unique: true, immutable: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, required: true, maxlength: 80 },
  role: { type: String, enum: ["member", "admin"], required: true, default: "member" },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
  updatedAt: { type: Date, required: true, default: Date.now },
  disabledAt: { type: Date, default: null }
}, { versionKey: false });

const SessionSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true, immutable: true },
  userId: { type: String, required: true, index: true, immutable: true },
  expiresAt: { type: Date, required: true, index: true },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true }
}, { versionKey: false });

SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const WorkspaceSchema = new Schema({
  workspaceId: { type: String, required: true },
  userId: { type: String, required: true },
  appId: { type: String, required: true },
  name: { type: String, required: true, maxlength: 120 },
  data: { type: Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
  updatedAt: { type: Date, required: true, default: Date.now }
}, { versionKey: false });

WorkspaceSchema.index(
  { userId: 1, appId: 1, workspaceId: 1 },
  { unique: true }
);

const User = mongoose.models.NovaUser || mongoose.model("NovaUser", UserSchema);
const Session = mongoose.models.NovaSession || mongoose.model("NovaSession", SessionSchema);
const Workspace = mongoose.models.NovaWorkspace || mongoose.model("NovaWorkspace", WorkspaceSchema);

const AdminBootstrapSchema = new Schema({
  key: { type: String, required: true, unique: true, immutable: true },
  adminUserId: { type: String, required: true, immutable: true },
  createdAt: { type: Date, required: true, default: Date.now, immutable: true },
}, { versionKey: false });
const AdminBootstrap = mongoose.models.NovaAdminBootstrap || mongoose.model("NovaAdminBootstrap", AdminBootstrapSchema);

export async function getIdentityAdminOverview() {
  const [users, workspaces] = await Promise.all([User.countDocuments(), Workspace.countDocuments()]);
  return { users, workspaces };
}

const COOKIE_NAME = "nova_session";
const SESSION_DAYS = Math.min(
  30,
  Math.max(1, Number(process.env.NOVA_SESSION_TTL_DAYS || 30))
);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [saltHex, keyHex] = stored.split(":");
    if (!saltHex || !keyHex) return false;
    const expected = Buffer.from(keyHex, "hex");
    const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length) as Buffer;
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function cookieOptions(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const domain = process.env.NOVA_COOKIE_DOMAIN
    ? `; Domain=${process.env.NOVA_COOKIE_DOMAIN}`
    : "";
  return `Path=/; HttpOnly; SameSite=Lax${secure}${domain}`;
}

function readCookie(req: Request): string | null {
  const header = req.header("cookie") || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === COOKIE_NAME) {
      return part.slice(index + 1).trim() || null;
    }
  }
  return null;
}

function issueCookie(res: Response, token: string, expires: Date) {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; ${cookieOptions()}; Expires=${expires.toUTCString()}`
  );
}

function clearCookie(res: Response) {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; ${cookieOptions()}; Max-Age=0`
  );
}

function originAllowed(origin: string): boolean {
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

export function requireTrustedOrigin(req: Request, res: Response, next: NextFunction) {
  const origin = req.header("origin");
  if (!origin || !originAllowed(origin)) {
    return res.status(403).json({ error: "origin_not_allowed" });
  }
  next();
}

async function createSession(userId: string, res: Response) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);

  await Session.create({
    tokenHash: hashToken(token),
    userId,
    expiresAt: expires
  });

  issueCookie(res, token, expires);
}

export async function requireNovaSession(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const token = readCookie(req);
    if (!token || token.length > 200) {
      return res.status(401).json({ error: "authentication_required" });
    }

    const session = await Session.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() }
    }).lean() as { userId?: string } | null;

    if (!session?.userId) {
      clearCookie(res);
      return res.status(401).json({ error: "session_invalid_or_expired" });
    }

    const user = await User.findOne({
      userId: session.userId,
      disabledAt: null
    }).select({ userId: 1, role: 1 }).lean() as { userId?: string; role?: "member" | "admin" } | null;

    if (!user) {
      await Session.deleteOne({ tokenHash: hashToken(token) });
      clearCookie(res);
      return res.status(401).json({ error: "account_unavailable" });
    }

    req.novaUserId = session.userId;
    req.novaUserRole = user.role === "admin" ? "admin" : "member";
    next();
  } catch (error) {
    next(error);
  }
}

export function requireNovaAdmin(req: Request, res: Response, next: NextFunction) {
  return requireNovaSession(req, res, () => {
    if (req.novaUserRole !== "admin") return res.status(403).json({ error: "admin_role_required" });
    next();
  });
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

const registerInput = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  display_name: z.string().trim().min(1).max(80)
}).strict();

const loginInput = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
}).strict();

const bootstrapAdminInput = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(16).max(128),
  display_name: z.string().trim().min(1).max(80),
  bootstrap_token: z.string().min(32).max(512),
}).strict();

router.post(
  "/auth/register",
  authLimiter,
  requireTrustedOrigin,
  async (req, res, next) => {
    try {
      const parsed = registerInput.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "invalid_registration" });
      }

      const email = parsed.data.email.toLowerCase();
      const userId = randomBytes(24).toString("hex");
      const passwordHash = await hashPassword(parsed.data.password);

      try {
        await User.create({
          userId,
          email,
          passwordHash,
          displayName: parsed.data.display_name
        });
      } catch (error) {
        if ((error as { code?: number }).code === 11000) {
          return res.status(409).json({ error: "account_already_exists" });
        }
        throw error;
      }

      await createSession(userId, res);
      return res.status(201).json({
        authenticated: true,
        user: { user_id: userId, email, display_name: parsed.data.display_name, role: "member" }
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/auth/login",
  authLimiter,
  requireTrustedOrigin,
  async (req, res, next) => {
    try {
      const parsed = loginInput.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "invalid_login" });
      }

      const user = await User.findOne({
        email: parsed.data.email.toLowerCase(),
        disabledAt: null
      }).select("+passwordHash").lean() as {
        userId: string;
        email: string;
        displayName: string;
        role?: "member" | "admin";
        passwordHash: string;
      } | null;

      if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
        return res.status(401).json({ error: "invalid_email_or_password" });
      }

      await createSession(user.userId, res);

      return res.json({
        authenticated: true,
        user: {
          user_id: user.userId,
          email: user.email,
          display_name: user.displayName,
          role: user.role || "member"
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post("/auth/bootstrap-admin", authLimiter, requireTrustedOrigin, async (req, res, next) => {
  try {
    const parsed = bootstrapAdminInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_admin_bootstrap" });
    const expectedToken = process.env.NOVA_ADMIN_BOOTSTRAP_TOKEN || "";
    const supplied = Buffer.from(parsed.data.bootstrap_token);
    const expected = Buffer.from(expectedToken);
    if (expected.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return res.status(403).json({ error: "admin_bootstrap_token_invalid" });
    }
    if (await User.exists({ role: "admin" }) || await AdminBootstrap.exists({ key: "platform-admin" })) {
      return res.status(409).json({ error: "admin_bootstrap_already_used" });
    }
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ error: "account_already_exists" });

    const userId = randomBytes(24).toString("hex");
    try {
      await AdminBootstrap.create({ key: "platform-admin", adminUserId: userId });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return res.status(409).json({ error: "admin_bootstrap_already_used" });
      throw error;
    }
    try {
      await User.create({
        userId, email, passwordHash: await hashPassword(parsed.data.password),
        displayName: parsed.data.display_name, role: "admin",
      });
    } catch (error) {
      await AdminBootstrap.deleteOne({ key: "platform-admin", adminUserId: userId }).catch(() => undefined);
      if ((error as { code?: number }).code === 11000) return res.status(409).json({ error: "account_already_exists" });
      throw error;
    }
    await createSession(userId, res);
    return res.status(201).json({ authenticated: true, user: { user_id: userId, email, display_name: parsed.data.display_name, role: "admin" } });
  } catch (error) { next(error); }
});

router.post(
  "/auth/logout",
  requireTrustedOrigin,
  async (req, res, next) => {
    try {
      const token = readCookie(req);
      if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
      clearCookie(res);
      return res.json({ authenticated: false });
    } catch (error) {
      next(error);
    }
  }
);

router.get("/auth/me", requireNovaSession, async (req, res, next) => {
  try {
    const user = await User.findOne({ userId: req.novaUserId })
      .select({ _id: 0, userId: 1, email: 1, displayName: 1, role: 1, createdAt: 1 })
      .lean() as {
        userId: string;
        email: string;
        displayName: string;
        role: "member" | "admin";
        createdAt: Date;
      } | null;

    if (!user) return res.status(404).json({ error: "account_not_found" });

    return res.json({
      authenticated: true,
      user: {
        user_id: user.userId,
        email: user.email,
        display_name: user.displayName,
        role: user.role || "member",
        created_at: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

const workspaceCreate = z.object({
  app_id: z.string().regex(/^[a-z0-9-]{2,80}$/),
  name: z.string().trim().min(1).max(120),
  data: z.record(z.string(), z.unknown()).optional()
}).strict();

const workspaceUpdate = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  data: z.record(z.string(), z.unknown()).optional()
}).strict().refine(
  value => value.name !== undefined || value.data !== undefined
);

router.get("/workspaces", requireNovaSession, async (req, res, next) => {
  try {
    const appId = req.query.app_id
      ? z.string().regex(/^[a-z0-9-]{2,80}$/).safeParse(req.query.app_id)
      : null;

    if (appId && !appId.success) {
      return res.status(400).json({ error: "invalid_app_id" });
    }

    const filter: Record<string, unknown> = { userId: req.novaUserId };
    if (appId?.success) filter.appId = appId.data;

    const rows = await Workspace.find(filter)
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    return res.json({ workspaces: rows });
  } catch (error) {
    next(error);
  }
});

router.post("/workspaces", requireNovaSession, requireTrustedOrigin, async (req, res, next) => {
  try {
    const parsed = workspaceCreate.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_workspace" });

    const workspace = await Workspace.create({
      workspaceId: randomBytes(16).toString("hex"),
      userId: req.novaUserId,
      appId: parsed.data.app_id,
      name: parsed.data.name,
      data: parsed.data.data || {}
    });

    return res.status(201).json({ workspace });
  } catch (error) {
    next(error);
  }
});

router.patch(
  "/workspaces/:workspaceId",
  requireNovaSession,
  requireTrustedOrigin,
  async (req, res, next) => {
    try {
      const parsed = workspaceUpdate.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "invalid_workspace_update" });

      const update: Record<string, unknown> = { updatedAt: new Date() };
      if (parsed.data.name !== undefined) update.name = parsed.data.name;
      if (parsed.data.data !== undefined) update.data = parsed.data.data;

      const workspace = await Workspace.findOneAndUpdate(
        {
          workspaceId: req.params.workspaceId,
          userId: req.novaUserId
        },
        { $set: update },
        { new: true, runValidators: true }
      ).lean();

      if (!workspace) return res.status(404).json({ error: "workspace_not_found" });
      return res.json({ workspace });
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/workspaces/:workspaceId",
  requireNovaSession,
  requireTrustedOrigin,
  async (req, res, next) => {
    try {
      const result = await Workspace.deleteOne({
        workspaceId: req.params.workspaceId,
        userId: req.novaUserId
      });

      if (!result.deletedCount) {
        return res.status(404).json({ error: "workspace_not_found" });
      }

      return res.json({ deleted: true });
    } catch (error) {
      next(error);
    }
  }
);

export { router as identityRouter };
