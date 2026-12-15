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


  const FOUNDRY_STORAGE_KEY = "nova_foundry_state_v1";
  const FOUNDRY_BACKUP_KEY = "nova_foundry_app_backups_v1";

  function loadFoundryState() {
    try {
      return JSON.parse(localStorage.getItem(FOUNDRY_STORAGE_KEY) || "null") || {
        pipelines: [
          { id: "pipe-build", name: "Fleet Dashboard Build", target: "nova-forge", stage: "Ready", env: "production", updatedAt: new Date().toISOString() },
          { id: "pipe-worker", name: "Command Worker Sync", target: "nova-command", stage: "Staged", env: "staging", updatedAt: new Date().toISOString() }
        ],
        artifacts: [
          { id: "art-1", name: "nova-dashboard-bundle", version: "v1.4.0", checksum: "sha256:9e483dc", status: "Verified" }
        ],
        activeTab: "pipelines"
      };
    } catch {
      return { pipelines: [], artifacts: [], activeTab: "pipelines" };
    }
  }

  function saveFoundryState(st) {
    localStorage.setItem(FOUNDRY_STORAGE_KEY, JSON.stringify(st));
  }

  function loadAppBackups() {
    try {
      return JSON.parse(localStorage.getItem(FOUNDRY_BACKUP_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveAppBackups(list) {
    localStorage.setItem(FOUNDRY_BACKUP_KEY, JSON.stringify(list.slice(0, 25)));
  }

  function snapshotAppState(appSlug, label = "") {
    const keys = [];
    const payload = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.includes(appSlug) || k.startsWith("nova_") || k === FOUNDRY_STORAGE_KEY) {
        keys.push(k);
        payload[k] = localStorage.getItem(k);
      }
    }
    const snap = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      app: appSlug,
      label: label.trim() || `${appSlug} snapshot`,
      createdAt: new Date().toISOString(),
      keyCount: keys.length,
      data: payload
    };
    const existing = loadAppBackups();
    existing.unshift(snap);
    saveAppBackups(existing);
    return snap;
  }

  function restoreAppSnapshot(snapId) {
    const list = loadAppBackups();
    const snap = list.find((s) => s.id === snapId);
    if (!snap || !snap.data) return false;
    Object.entries(snap.data).forEach(([k, v]) => {
      if (typeof v === "string") localStorage.setItem(k, v);
    });
    return true;
  }

  function downloadSnapshotJson(snap) {
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${snap.app}-${snap.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function mountFoundryAdvancedStudio(root) {
    if (!root || root.dataset.foundryEnhanced === "1") return;
    root.dataset.foundryEnhanced = "1";

    let state = loadFoundryState();
    const appsList = [
      "nova-forge", "nova-sweep", "nova-book", "nova-vault", "nova-cloud",
      "nova-code", "nova-events", "nova-fleet", "nova-flow", "nova-graph",
      "nova-hub", "nova-identity", "nova-iq", "nova-one", "nova-test", "bidworld-nexus"
    ];

    const mount = document.createElement("section");
    mount.id = "foundry-advanced-studio";
    mount.className = "panel foundry-studio";

    function render() {
      const backups = loadAppBackups();
      mount.innerHTML = `
        <div class="foundry-head">
          <div>
            <p class="eyebrow">NOVA FOUNDRY · BUILD &amp; SNAPSHOT ENGINE</p>
            <h2>Foundry Release &amp; App Backup Console</h2>
            <p class="fine">Manage build pipelines, release artifacts, and in-app state backups/restores for NOVA apps.</p>
          </div>
          <div class="foundry-actions">
            <button type="button" class="primary" id="foundry-quick-backup">Snapshot Current App</button>
            <button type="button" class="quiet" id="foundry-export-all">Export All Backups</button>
          </div>
        </div>

        <div class="foundry-tabs" role="tablist">
          <button type="button" class="foundry-tab ${state.activeTab === "pipelines" ? "is-active" : ""}" data-ftab="pipelines">Build Pipelines (${state.pipelines.length})</button>
          <button type="button" class="foundry-tab ${state.activeTab === "artifacts" ? "is-active" : ""}" data-ftab="artifacts">Artifacts (${state.artifacts.length})</button>
          <button type="button" class="foundry-tab ${state.activeTab === "backups" ? "is-active" : ""}" data-ftab="backups">App Backups (${backups.length})</button>
        </div>

        <div id="foundry-tab-body" class="foundry-body"></div>
      `;

      const body = mount.querySelector("#foundry-tab-body");

      if (state.activeTab === "pipelines") {
        body.innerHTML = `
          <form id="foundry-pipe-form" class="foundry-grid-form">
            <input name="name" placeholder="Pipeline name (e.g. Edge Bundle Build)" required>
            <select name="target">${appsList.map((a) => `<option value="${a}">${a}</option>`).join("")}</select>
            <select name="env">
              <option value="staging">staging</option>
              <option value="production">production</option>
            </select>
            <button type="submit" class="primary">Add Pipeline</button>
          </form>
          <div class="foundry-list">
            ${state.pipelines.map((p) => `
              <article class="foundry-card" data-pid="${p.id}">
                <div>
                  <strong>${p.name}</strong>
                  <p class="fine">Target: <code>${p.target}</code> · Env: <code>${p.env}</code></p>
                </div>
                <div class="foundry-card-meta">
                  <span class="badge">${p.stage}</span>
                  <button type="button" class="quiet" data-cycle-stage="${p.id}">Advance Stage</button>
                  <button type="button" class="quiet" data-del-pipe="${p.id}">Remove</button>
                </div>
              </article>
            `).join("")}
          </div>
        `;

        body.querySelector("#foundry-pipe-form")?.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const name = String(fd.get("name") || "").trim();
          if (!name) return;
          state.pipelines.unshift({
            id: `pipe-${Date.now()}`,
            name,
            target: String(fd.get("target") || "nova-forge"),
            env: String(fd.get("env") || "staging"),
            stage: "Queued",
            updatedAt: new Date().toISOString()
          });
          saveFoundryState(state);
          render();
        });

        body.querySelectorAll("[data-cycle-stage]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const stages = ["Queued", "Building", "Verified", "Deployed"];
            const item = state.pipelines.find((x) => x.id === btn.dataset.cycleStage);
            if (!item) return;
            const idx = stages.indexOf(item.stage);
            item.stage = stages[(idx + 1) % stages.length];
            item.updatedAt = new Date().toISOString();
            saveFoundryState(state);
            render();
          });
        });

        body.querySelectorAll("[data-del-pipe]").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.pipelines = state.pipelines.filter((x) => x.id !== btn.dataset.delPipe);
            saveFoundryState(state);
            render();
          });
        });
      } else if (state.activeTab === "artifacts") {
        body.innerHTML = `
          <form id="foundry-art-form" class="foundry-grid-form">
            <input name="name" placeholder="Artifact name (e.g. nova-sweep-ui)" required>
            <input name="version" placeholder="Version (e.g. v1.5.0)" required>
            <input name="checksum" placeholder="Tag / digest (optional)">
            <button type="submit" class="primary">Register Artifact</button>
          </form>
          <div class="foundry-list">
            ${state.artifacts.map((a) => `
              <article class="foundry-card">
                <div>
                  <strong>${a.name}</strong>
                  <p class="fine">Version: <code>${a.version}</code> · Ref: <code>${a.checksum || "local"}</code></p>
                </div>
                <span class="badge">${a.status}</span>
              </article>
            `).join("")}
          </div>
        `;
        body.querySelector("#foundry-art-form")?.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const name = String(fd.get("name") || "").trim();
          const version = String(fd.get("version") || "").trim();
          if (!name || !version) return;
          state.artifacts.unshift({
            id: `art-${Date.now()}`,
            name,
            version,
            checksum: String(fd.get("checksum") || "local-build").trim(),
            status: "Ready"
          });
          saveFoundryState(state);
          render();
        });
      } else {
        body.innerHTML = `
          <form id="foundry-backup-form" class="foundry-grid-form">
            <select name="app">${appsList.map((a) => `<option value="${a}">${a}</option>`).join("")}</select>
            <input name="label" placeholder="Snapshot note (e.g. pre-upgrade checkpoint)">
            <button type="submit" class="primary">Create App Backup</button>
          </form>
          <div class="foundry-list">
            ${backups.length ? backups.map((b) => `
              <article class="foundry-card">
                <div>
                  <strong>${b.app}</strong> — <span>${b.label}</span>
                  <p class="fine">${new Date(b.createdAt).toLocaleString()} · ${b.keyCount} storage keys</p>
                </div>
                <div class="foundry-card-meta">
                  <button type="button" class="quiet" data-restore-snap="${b.id}">Restore</button>
                  <button type="button" class="quiet" data-dl-snap="${b.id}">Download JSON</button>
                </div>
              </article>
            `).join("") : `<p class="fine">No in-app snapshots saved yet. Create one above to back up app state.</p>`}
          </div>
        `;

        body.querySelector("#foundry-backup-form")?.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          snapshotAppState(String(fd.get("app") || "nova-forge"), String(fd.get("label") || ""));
          render();
        });

        body.querySelectorAll("[data-restore-snap]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (restoreAppSnapshot(btn.dataset.restoreSnap)) {
              state = loadFoundryState();
              state.activeTab = "backups";
              render();
            }
          });
        });

        body.querySelectorAll("[data-dl-snap]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const snap = loadAppBackups().find((x) => x.id === btn.dataset.dlSnap);
            if (snap) downloadSnapshotJson(snap);
          });
        });
      }

      mount.querySelectorAll("[data-ftab]").forEach((tabBtn) => {
        tabBtn.addEventListener("click", () => {
          state.activeTab = tabBtn.dataset.ftab;
          saveFoundryState(state);
          render();
        });
      });

      mount.querySelector("#foundry-quick-backup")?.addEventListener("click", () => {
        snapshotAppState("nova-forge", "Quick checkpoint");
        state.activeTab = "backups";
        saveFoundryState(state);
        render();
      });

      mount.querySelector("#foundry-export-all")?.addEventListener("click", () => {
        downloadSnapshotJson({
          exportedAt: new Date().toISOString(),
          backups: loadAppBackups()
        });
      });
    }

    render();
    root.prepend(mount);
  }

  if (document.body?.dataset?.appSlug === "nova-forge" || window.NOVA_APP?.slug === "nova-forge" || window.location.pathname.includes("nova-forge")) {
    const targetRoot = document.querySelector("#app") || document.querySelector("main") || document.body;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => mountFoundryAdvancedStudio(targetRoot));
    } else {
      mountFoundryAdvancedStudio(targetRoot);
    }
  }
