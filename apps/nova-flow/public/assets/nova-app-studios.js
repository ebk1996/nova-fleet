// packages/nova-dashboard/app-studios.js
export const APP_STUDIOS = {
  "nova-fleet": {
    kicker: "WEBSITE CHECKS & PRE-LAUNCH VERIFICATION",
    ctaLabel: "Run Website Check",
    fields: [
      { name: "target_url", label: "Target URL", type: "url", placeholder: "https://example.com", required: true },
      { name: "check_type", label: "Check Focus", type: "select", options: ["Uptime & Latency", "Security Headers", "SEO & Meta", "TLS & Redirects"] }
    ],
    renderExtra(container, { entries, onAddEntry, onNotify }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">PROOF DIAGNOSTIC RUNNER</p><h3>Instant Header & Reachability Check</h3></div>
            <span class="badge">Client-side + Workspace Log</span>
          </div>
          <form id="proof-probe-form" class="studio-inline-form">
            <input id="proof-url-input" type="url" required placeholder="https://client-site.com" aria-label="Website URL to check">
            <button class="primary" type="submit">Check Site Now</button>
          </form>
          <div id="proof-probe-result" class="studio-output" aria-live="polite">Enter a URL to inspect reachability, response time, and log a finding to your workspace.</div>
        </div>`;
      container.querySelector("#proof-probe-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawUrl = container.querySelector("#proof-url-input").value.trim();
        const out = container.querySelector("#proof-probe-result");
        const started = performance.now();
        out.textContent = `Checking ${rawUrl}…`;
        let statusText = "Reachable (opaque/CORS mode)";
        try {
          await fetch(rawUrl, { mode: "no-cors", cache: "no-store" });
        } catch {
          statusText = "Unreachable or blocked by network/TLS";
        }
        const ms = Math.round(performance.now() - started);
        const summary = `${statusText} in ${ms}ms · Checked ${new Date().toLocaleTimeString()}`;
        out.innerHTML = `<strong>${rawUrl}</strong> — ${summary} <button type="button" class="quiet studio-mini-btn" id="proof-save-finding">Save to Checks</button>`;
        container.querySelector("#proof-save-finding")?.addEventListener("click", async () => {
          await onAddEntry({
            area: entries[0]?.area || "Checks",
            title: `Site check: ${rawUrl} (${ms}ms)`,
            details: `${summary}\nNext step: Verify HSTS, CSP, X-Content-Type-Options, canonical URL, and response budget.`,
            status: "open",
            meta: { url: rawUrl, latency_ms: ms, checked_at: new Date().toISOString() }
          });
          onNotify?.("Saved site check result to your workspace.", "success");
        });
      });
    }
  },
  "nova-events": {
    kicker: "EVENT PAGE, RSVPS & GUEST LIST",
    fields: [
      { name: "rsvp_status", label: "RSVP Status", type: "select", options: ["Going", "Maybe", "Waitlist", "Declined"] },
      { name: "party_size", label: "Guest Count", type: "number", placeholder: "1" }
    ],
    renderExtra(container, { entries, onNotify }) {
      const counts = { Going: 0, Maybe: 0, Waitlist: 0, Declined: 0 };
      let totalGuests = 0;
      for (const item of entries) {
        const st = item.meta?.rsvp_status;
        if (st && counts[st] !== undefined) counts[st] += 1;
        if (st === "Going") totalGuests += Math.max(1, Number(item.meta?.party_size || 1));
      }
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">GATHER RSVP & GUEST LIST</p><h3>Live Headcount & Export</h3></div>
            <button type="button" class="quiet" id="gather-copy-csv">Copy Guest CSV</button>
          </div>
          <div class="studio-pills">
            <span class="badge">Confirmed Guests: ${totalGuests}</span>
            <span class="badge">Going: ${counts.Going}</span>
            <span class="badge">Maybe: ${counts.Maybe}</span>
            <span class="badge">Waitlist: ${counts.Waitlist}</span>
          </div>
        </div>`;
      container.querySelector("#gather-copy-csv")?.addEventListener("click", async () => {
        const rows = ["Title,Area,Status,RSVP,Guests,Notes", ...entries.map((x) =>
          [x.title, x.area, x.status, x.meta?.rsvp_status || "", x.meta?.party_size || "", (x.details || "").replace(/\n/g, " ")]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))];
        await navigator.clipboard?.writeText(rows.join("\n"));
        onNotify?.("Guest list copied as CSV to clipboard.", "success");
      });
    }
  },
  "nova-flow": {
    kicker: "INBOUND TRIGGER → EMAIL OR OUTBOUND WEBHOOK",
    fields: [
      { name: "trigger_event", label: "Inbound Event", type: "text", placeholder: "POST /hooks/order.paid" },
      { name: "action_target", label: "Action (Email / Webhook)", type: "text", placeholder: "https://hooks.example.com/notify or ops@team.io" }
    ],
    renderExtra(container, { entries, onNotify }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">RELAY ROUTE INSPECTOR</p><h3>Payload Dry-Run Simulator</h3></div>
          </div>
          <form id="relay-sim-form" class="studio-inline-form">
            <input id="relay-event-input" required placeholder='{"event":"lead.created","email":"alex@acme.io"}' aria-label="Sample JSON payload">
            <button class="quiet" type="submit">Validate Payload</button>
          </form>
          <div id="relay-sim-out" class="studio-output">${entries.length} configured workflow rules in workspace.</div>
        </div>`;
      container.querySelector("#relay-sim-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const raw = container.querySelector("#relay-event-input").value;
        const out = container.querySelector("#relay-sim-out");
        try {
          const parsed = JSON.parse(raw);
          out.className = "studio-output ok";
          out.textContent = `Valid JSON payload (${Object.keys(parsed).length} top-level keys). Ready to map to outbound webhook or email action.`;
          onNotify?.("Webhook payload JSON is valid.", "success");
        } catch (err) {
          out.className = "studio-output err";
          out.textContent = `Invalid JSON: ${err.message}`;
        }
      });
    }
  },
  "nova-sweep": {
    kicker: "AUTHORIZED SCOPE, FINDINGS & REPORT EXPORT",
    fields: [
      { name: "asset_scope", label: "Target Asset", type: "text", placeholder: "api.target.com" },
      { name: "severity", label: "Severity", type: "select", options: ["Critical", "High", "Medium", "Low", "Informational"] }
    ],
    renderExtra(container, { entries, onNotify }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">SENTINEL TRIAGE & EXPORT</p><h3>Findings Markdown Brief</h3></div>
            <button type="button" class="quiet" id="sentinel-export-md">Copy Markdown Report</button>
          </div>
          <p class="fine">Track only explicitly authorized targets and program rules. Export clean findings notes for triage.</p>
        </div>`;
      container.querySelector("#sentinel-export-md")?.addEventListener("click", async () => {
        const md = ["# Security Triage Notes", "", ...entries.map((item) =>
          `## [${item.meta?.severity || "Note"}] ${item.title}\n- **Asset:** ${item.meta?.asset_scope || "Unspecified"}\n- **Status:** ${item.status}\n\n${item.details || "_No additional notes._"}\n`)].join("\n");
        await navigator.clipboard?.writeText(md);
        onNotify?.("Copied findings report as Markdown.", "success");
      });
    }
  },
  "nova-book": {
    kicker: "SEARCHABLE NOTES, TAGS & SHAREABLE SNAPSHOTS",
    fields: [
      { name: "tags", label: "Tags (comma-separated)", type: "text", placeholder: "runbook, onboarding, q4" }
    ],
    renderExtra(container, { entries, onFilterChange }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">LEDGER SEARCH & TAG FILTER</p><h3>Find Notes Fast</h3></div>
            <span class="badge">${entries.length} total notes</span>
          </div>
          <div class="studio-inline-form">
            <input id="ledger-search-input" type="search" placeholder="Search title, tags, or note content…" aria-label="Search notes">
          </div>
        </div>`;
      container.querySelector("#ledger-search-input")?.addEventListener("input", (e) => {
        onFilterChange?.(e.target.value.trim().toLowerCase());
      });
    }
  },
  "nova-hub": {
    kicker: "ANNOUNCEMENTS, STATUS UPDATES & SUBSCRIBER NOTES",
    fields: [
      { name: "update_type", label: "Update Category", type: "select", options: ["Announcement", "Release", "Incident", "Community"] },
      { name: "audience", label: "Audience", type: "text", placeholder: "Members / Subscribers" }
    ],
    renderExtra(container, { entries }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">COMMON UPDATE STREAM</p><h3>Community & Project Broadcasts</h3></div>
            <span class="badge">${entries.length} updates</span>
          </div>
        </div>`;
    }
  },
  "nova-cloud": {
    kicker: "DOMAIN & CERTIFICATE EXPIRY TRACKER",
    fields: [
      { name: "domain", label: "Domain / Host", type: "text", placeholder: "app.example.com" },
      { name: "expires_on", label: "Expiry Date", type: "date" }
    ],
    renderExtra(container, { entries }) {
      const now = Date.now();
      const soon = entries.filter((x) => {
        if (!x.meta?.expires_on) return false;
        const days = (new Date(x.meta.expires_on).getTime() - now) / 86400000;
        return days <= 30;
      });
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">CLOUDHAVEN RENEWAL RADAR</p><h3>Domains & Certs Within 30 Days</h3></div>
            <span class="badge">${soon.length} expiring ≤30d</span>
          </div>
          <p class="fine">Add an Expiry Date on items to automatically flag renewals due within 30 days.</p>
        </div>`;
    }
  },
  "nova-forge": {
    kicker: "VERSIONED CHANGELOGS & RELEASE NOTES",
    fields: [
      { name: "version", label: "Version / Tag", type: "text", placeholder: "v1.4.0" },
      { name: "change_type", label: "Change Kind", type: "select", options: ["Added", "Changed", "Fixed", "Breaking"] }
    ],
    renderExtra(container, { entries, onNotify }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">FOUNDRY CHANGELOG GENERATOR</p><h3>Copy Release Notes</h3></div>
            <button type="button" class="quiet" id="forge-copy-notes">Copy Changelog Markdown</button>
          </div>
          <p class="fine">${entries.length} logged release entries ready for export.</p>
        </div>`;
      container.querySelector("#forge-copy-notes")?.addEventListener("click", async () => {
        const text = ["# Release Notes", "", ...entries.map((x) =>
          `- **${x.meta?.version || "Unreleased"}** [${x.meta?.change_type || "Update"}] ${x.title}${x.details ? ` — ${x.details}` : ""}`)].join("\n");
        await navigator.clipboard?.writeText(text);
        onNotify?.("Release notes copied to clipboard.", "success");
      });
    }
  },
  "nova-graph": {
    kicker: "LINKED RECORDS & RELATIONSHIP CONNECTIONS",
    fields: [
      { name: "linked_to", label: "Connected Record / Node", type: "text", placeholder: "Source A ↔ Node B" },
      { name: "relation", label: "Relationship", type: "select", options: ["References", "Supports", "Blocks", "Depends On"] }
    ],
    renderExtra(container, { entries }) {
      const linkedCount = entries.filter((x) => x.meta?.linked_to).length;
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">ATLAS CONNECTION MAP</p><h3>Linked Nodes Summary</h3></div>
            <span class="badge">${linkedCount} / ${entries.length} linked</span>
          </div>
        </div>`;
    }
  },
  "nova-identity": {
    kicker: "ROLE ACCESS REVIEWS & PERMISSION AUDITS",
    fields: [
      { name: "principal_role", label: "User / Role", type: "text", placeholder: "ops-contractor" },
      { name: "access_level", label: "Access Scope", type: "select", options: ["Read-Only", "Editor", "Admin", "Needs Review"] }
    ],
    renderExtra(container, { entries }) {
      const reviewNeeded = entries.filter((x) => x.meta?.access_level === "Needs Review" || x.status === "open").length;
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">PERSONA ACCESS AUDIT</p><h3>Access Review Queue</h3></div>
            <span class="badge">${reviewNeeded} pending review</span>
          </div>
        </div>`;
    }
  },
  "bidworld-nexus": {
    kicker: "BID PIPELINE, DEADLINES & SCOPE TRACKING",
    fields: [
      { name: "bid_stage", label: "Bid Stage", type: "select", options: ["Discovered", "Scoped", "Submitted", "Won", "Lost"] },
      { name: "bid_value", label: "Estimated Value ($)", type: "text", placeholder: "25000" }
    ],
    renderExtra(container, { entries }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">BIDWORLD PIPELINE</p><h3>Active Opportunities</h3></div>
            <span class="badge">${entries.length} tracked bids</span>
          </div>
        </div>`;
    }
  },
  "nova-iq": {
    kicker: "RESEARCH BRIEFS & SYNTHESIS NOTES",
    fields: [
      { name: "source_ref", label: "Source / Citation", type: "text", placeholder: "https://example.com/report" },
      { name: "brief_status", label: "Synthesis State", type: "select", options: ["Draft Brief", "Verified", "Archived"] }
    ],
    renderExtra(container, { entries }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">PRISM RESEARCH BRIEFS</p><h3>Structured Notes & Citations</h3></div>
            <span class="badge">${entries.length} briefs</span>
          </div>
        </div>`;
    }
  },
  "nova-vault": {
    kicker: "ASSET & RENEWAL INVENTORY (NO SECRETS/PASSWORDS)",
    fields: [
      { name: "asset_tag", label: "Asset / License ID", type: "text", placeholder: "LAP-042 or FIGMA-SEAT" },
      { name: "renewal_date", label: "Renewal / Warranty Date", type: "date" }
    ],
    renderExtra(container) {
      container.innerHTML = `
        <div class="studio-card warn-card">
          <div class="studio-head">
            <div><p class="eyebrow">OBSIDIAN INVENTORY GUARDRAIL</p><h3>Do Not Store Passwords, API Keys, or Private Keys</h3></div>
            <span class="badge">Inventory Only</span>
          </div>
          <p class="fine">Use Obsidian for hardware/software asset tracking and renewal dates—never paste credentials, tokens, or secrets into workspace fields.</p>
        </div>`;
    }
  },
  "nova-one": {
    kicker: "CROSS-APP OVERVIEW & QUICK NAVIGATION",
    fields: [
      { name: "source_app", label: "Related App", type: "text", placeholder: "nova-fleet / nova-sweep / nova-book" }
    ],
    renderExtra(container) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">ORBIT FLEET HUB</p><h3>Jump Across NOVA Workspaces</h3></div>
            <a class="button quiet" href="/apps">Browse All 16 Apps</a>
          </div>
        </div>`;
    }
  },
  "nova-code": {
    kicker: "ENGINEERING TASKS, REPO CONTEXT & VALIDATION",
    fields: [
      { name: "repo_ref", label: "Repo / Branch / PR", type: "text", placeholder: "ebk1996/nova-fleet#12" },
      { name: "phase", label: "Workflow Phase", type: "select", options: ["Navigate", "Orchestrate", "Validate", "Advance"] }
    ],
    renderExtra(container, { entries }) {
      container.innerHTML = `
        <div class="studio-card">
          <div class="studio-head">
            <div><p class="eyebrow">SYNTAX ENGINEERING BOARD</p><h3>Tracked Build & Verification Tasks</h3></div>
            <span class="badge">${entries.length} tasks</span>
          </div>
        </div>`;
    }
  }
};

export function getAppStudioConfig(slug) {
  return APP_STUDIOS[slug] || {
    kicker: "LAUNCHPAD FLEET & WORKSPACE CONTROLS",
    fields: [],
    renderExtra() {}
  };
}
