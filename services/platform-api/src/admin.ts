import express from "express";
import { requireNovaAdmin, getIdentityAdminOverview } from "./identity.js";
import { getBillingAdminOverview } from "./billing.js";
import { getBountyAdminOverview } from "./bounty.js";

const router = express.Router();

router.get("/admin/overview", requireNovaAdmin, async (_req, res, next) => {
  try {
    const [identity, billing, bounty] = await Promise.all([
      getIdentityAdminOverview(),
      getBillingAdminOverview(),
      getBountyAdminOverview(),
    ]);
    return res.json({
      service: "nova-platform-api",
      generated_at: new Date().toISOString(),
      identity,
      billing,
      bounty,
      apps: [
        ["nova-one", "https://orbit.novacode.win"], ["nova-cloud", "https://cloud.novacode.win"],
        ["nova-flow", "https://relay.novacode.win"], ["nova-vault", "https://vault.novacode.win"],
        ["nova-identity", "https://identity.novacode.win"], ["nova-hub", "https://hub.novacode.win"],
        ["nova-test", "https://proof.novacode.win"], ["nova-forge", "https://forge.novacode.win"],
        ["nova-fleet", "https://fleet.novacode.win"], ["nova-code", "https://code.novacode.win"],
        ["nova-sweep", "https://sweep.novacode.win"], ["nova-iq", "https://iq.novacode.win"],
        ["nova-graph", "https://graph.novacode.win"], ["nova-book", "https://ledger.novacode.win"],
        ["bidworld-nexus", "https://bidworld.novacode.win"], ["nova-events", "https://events.novacode.win"],
      ].map(([id, url]) => ({ id, url })),
    });
  } catch (error) { next(error); }
});

export { router as adminRouter };
