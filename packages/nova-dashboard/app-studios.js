// packages/nova-dashboard/app-studios.js
export const APP_STUDIOS = {
  "nova-fleet": {
    kicker: "FLEET INVENTORY · INCIDENT COMMAND · CHANGE CONTROL",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="launchpad-ops-title">
          <div class="studio-head">
            <div><p class="eyebrow">LAUNCHPAD · FLEET OPERATIONS</p><h3 id="launchpad-ops-title">Operations command center</h3></div>
            <span class="badge">Persistent operations records</span>
          </div>
          <p class="fine">Maintain a service inventory, coordinate operational incidents, and govern planned changes across the NOVA Fleet. This workspace does not automatically inspect deployments or collect live telemetry.</p>
          <div class="studio-head"><h4>Service inventory</h4><span class="badge" id="launchpad-service-count">0 services</span></div>
          <form id="launchpad-service-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Service / application name" aria-label="Service name">
            <input name="owner" maxlength="120" placeholder="Service owner" aria-label="Service owner">
            <select name="criticality" aria-label="Criticality"><option>Standard</option><option>High</option><option>Critical</option></select>
            <select name="environment" aria-label="Environment"><option>Production</option><option>Staging</option><option>Development</option><option>Other</option></select>
            <input name="endpoint" maxlength="240" placeholder="Dashboard / service URL" aria-label="Service URL">
            <button class="primary" type="submit">Register service</button>
          </form>
          <div id="launchpad-service-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Incident command</h4><span class="badge" id="launchpad-incident-count">0 active</span></div>
          <form id="launchpad-incident-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Incident summary" aria-label="Incident summary">
            <input name="service" maxlength="160" required placeholder="Affected service" aria-label="Affected service">
            <select name="severity" aria-label="Severity"><option>SEV-3</option><option>SEV-2</option><option>SEV-1</option><option>SEV-4</option></select>
            <input name="owner" maxlength="120" placeholder="Incident lead" aria-label="Incident lead">
            <textarea name="impact" maxlength="1200" rows="2" placeholder="Customer / operational impact" aria-label="Impact"></textarea>
            <button class="quiet" type="submit">Open incident record</button>
          </form>
          <div id="launchpad-incident-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Change calendar</h4></div>
          <form id="launchpad-change-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Change / release summary" aria-label="Change summary">
            <input name="service" maxlength="160" required placeholder="Affected service" aria-label="Change service">
            <input name="owner" maxlength="120" placeholder="Change owner" aria-label="Change owner">
            <input name="scheduled_for" type="datetime-local" aria-label="Scheduled date and time">
            <textarea name="risk" maxlength="1000" rows="2" placeholder="Risk / expected impact" aria-label="Change risk"></textarea>
            <textarea name="rollback" maxlength="1000" rows="2" placeholder="Rollback plan" aria-label="Rollback plan"></textarea>
            <button class="quiet" type="submit">Schedule change record</button>
          </form>
          <div id="launchpad-change-list" class="studio-pills"></div>
          <div id="launchpad-record-status" class="studio-output" aria-live="polite">Loading fleet operations…</div>
          <p class="fine">Service health, incident severity, and change execution are operator-entered. Registering a change does not deploy code; closing an incident does not independently verify recovery.</p>
        </section>`;
      const status = container.querySelector("#launchpad-record-status");
      const serviceHost = container.querySelector("#launchpad-service-list");
      const incidentHost = container.querySelector("#launchpad-incident-list");
      const changeHost = container.querySelector("#launchpad-change-list");
      const serviceCount = container.querySelector("#launchpad-service-count");
      const incidentCount = container.querySelector("#launchpad-incident-count");
      let services = [], incidents = [], changes = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const refresh = async () => {
        status.textContent = "Loading service inventory, incidents, and changes…";
        try {
          [services, incidents, changes] = await Promise.all([
            onListRecords("services"), onListRecords("incidents"), onListRecords("changes")
          ]);
          serviceCount.textContent = `${services.length} services`;
          incidentCount.textContent = `${incidents.filter((item) => item.data?.status !== "resolved" && item.data?.status !== "closed").length} active`;
          serviceHost.replaceChildren(); incidentHost.replaceChildren(); changeHost.replaceChildren();
          for (const item of services) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.criticality || "Standard"} · ${item.data?.environment || "Environment not set"} · Owner: ${item.data?.owner || "Unassigned"} · Endpoint: ${item.data?.endpoint || "Not linked"}`, "fine"));
            serviceHost.append(card);
          }
          if (!services.length) serviceHost.append(node("p", "No services registered.", "fine"));
          for (const item of incidents) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.severity || "Unrated"} · Service: ${item.data?.service || "Unspecified"} · Lead: ${item.data?.owner || "Unassigned"} · Status: ${item.data?.status || "open"}`, "fine"));
            if (item.data?.impact) card.append(node("p", item.data.impact, "fine"));
            if (item.data?.status !== "resolved" && item.data?.status !== "closed") {
              const resolve = node("button", "Mark resolved (manual)", "quiet studio-mini-btn"); resolve.type = "button";
              resolve.addEventListener("click", async () => { resolve.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "resolved", resolved_at: new Date().toISOString() } }); await refresh(); onNotify?.("Incident marked resolved in Launchpad; recovery was not independently verified.", "success"); } catch (error) { onNotify?.(`Could not update incident: ${error.message}`, "error"); resolve.disabled = false; } });
              card.append(resolve);
            }
            incidentHost.append(card);
          }
          if (!incidents.length) incidentHost.append(node("p", "No incident records.", "fine"));
          for (const item of changes) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `Service: ${item.data?.service || "Unspecified"} · Owner: ${item.data?.owner || "Unassigned"} · Scheduled: ${item.data?.scheduled_for || "Not set"} · Status: ${item.data?.status || "planned"}`, "fine"));
            if (item.data?.risk) card.append(node("p", `Risk: ${item.data.risk}`, "fine"));
            if (item.data?.rollback) card.append(node("p", `Rollback: ${item.data.rollback}`, "fine"));
            if (item.data?.status !== "completed" && item.data?.status !== "cancelled") {
              for (const [label, next] of [["Mark completed", "completed"], ["Cancel", "cancelled"]]) {
                const action = node("button", label, "quiet studio-mini-btn"); action.type = "button";
                action.addEventListener("click", async () => { action.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: next, updated_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update change: ${error.message}`, "error"); action.disabled = false; } });
                card.append(action);
              }
            }
            changeHost.append(card);
          }
          if (!changes.length) changeHost.append(node("p", "No planned changes.", "fine"));
          status.textContent = "Fleet records loaded. Status is manually maintained; no live provider telemetry or deployment action was performed.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Launchpad records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Launchpad operations record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#launchpad-service-form", "services", (v) => ({ title: String(v.get("title") || "").trim(), data: { owner: String(v.get("owner") || "").trim(), criticality: String(v.get("criticality") || "Standard"), environment: String(v.get("environment") || "Production"), endpoint: String(v.get("endpoint") || "").trim() } }));
      bindCreate("#launchpad-incident-form", "incidents", (v) => ({ title: String(v.get("title") || "").trim(), data: { service: String(v.get("service") || "").trim(), severity: String(v.get("severity") || "SEV-3"), owner: String(v.get("owner") || "").trim(), impact: String(v.get("impact") || "").trim(), status: "open" } }));
      bindCreate("#launchpad-change-form", "changes", (v) => ({ title: String(v.get("title") || "").trim(), data: { service: String(v.get("service") || "").trim(), owner: String(v.get("owner") || "").trim(), scheduled_for: String(v.get("scheduled_for") || ""), risk: String(v.get("risk") || "").trim(), rollback: String(v.get("rollback") || "").trim(), status: "planned" } }));
      refresh();
    }
  },
  "nova-test": {
    kicker: "TEST PLANS · EXECUTION EVIDENCE · RELEASE READINESS",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onDeleteRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="proof-release-title">
          <div class="studio-head">
            <div><p class="eyebrow">PROOF · RELEASE ASSURANCE</p><h3 id="proof-release-title">Release readiness workspace</h3></div>
            <span class="badge">Server-backed records</span>
          </div>
          <p class="fine">Create test plans, record execution runs, and track defects. Records are private to the signed-in account.</p>
          <form id="proof-plan-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Test plan title" aria-label="Test plan title">
            <input name="release" maxlength="100" placeholder="Release / version" aria-label="Release version">
            <input name="owner" maxlength="100" placeholder="Owner" aria-label="Owner">
            <button class="primary" type="submit">Create test plan</button>
          </form>
          <div id="proof-record-status" class="studio-output" aria-live="polite">Loading saved test plans…</div>
          <div class="studio-head"><h4>Test plans</h4><span class="badge" id="proof-plan-count">0</span></div>
          <div id="proof-plan-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Recent executions</h4></div>
          <div id="proof-run-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Open defects</h4></div>
          <div id="proof-defect-list" class="studio-pills"></div>
        </section>`;
      const status = container.querySelector("#proof-record-status");
      const plansHost = container.querySelector("#proof-plan-list");
      const runsHost = container.querySelector("#proof-run-list");
      const defectsHost = container.querySelector("#proof-defect-list");
      const count = container.querySelector("#proof-plan-count");
      let plans = [], runs = [], defects = [];
      const node = (tag, text, className) => {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        if (className) el.className = className;
        return el;
      };
      const refresh = async () => {
        status.textContent = "Loading saved test plans, executions, and defects…";
        try {
          [plans, runs, defects] = await Promise.all([
            onListRecords("test_plans"), onListRecords("test_runs"), onListRecords("defects")
          ]);
          count.textContent = String(plans.length);
          plansHost.replaceChildren();
          runsHost.replaceChildren();
          defectsHost.replaceChildren();
          if (!plans.length) plansHost.append(node("p", "No test plans yet. Create the first release test plan above.", "fine"));
          for (const plan of plans) {
            const card = node("article", undefined, "studio-card");
            const title = node("strong", plan.title);
            const detail = node("p", `Release: ${plan.data?.release || "Unassigned"} · Owner: ${plan.data?.owner || "Unassigned"} · Status: ${plan.data?.status || "planned"}`, "fine");
            const actions = node("div", undefined, "studio-inline-form");
            const run = node("button", "Record test run", "quiet studio-mini-btn");
            run.type = "button";
            run.addEventListener("click", async () => {
              run.disabled = true;
              try {
                await onCreateRecord("test_runs", `Execution: ${plan.title}`, {
                  plan_id: plan.id, release: plan.data?.release || "", result: "not_run",
                  status: "draft", executed_at: null
                });
                onNotify?.("Execution draft saved. No tests were run by this action.", "success");
                await refresh();
              } catch (error) { onNotify?.(`Could not save execution: ${error.message}`, "error"); run.disabled = false; }
            });
            const start = node("button", "Mark in progress", "quiet studio-mini-btn");
            start.type = "button";
            start.addEventListener("click", async () => {
              start.disabled = true;
              try {
                await onUpdateRecord(plan.id, plan.version, { data: { ...plan.data, status: "in_progress" } });
                await refresh();
                onNotify?.("Test plan updated.", "success");
              } catch (error) { onNotify?.(`Could not update plan: ${error.message}`, "error"); start.disabled = false; }
            });
            actions.append(run, start);
            card.append(title, detail, actions);
            plansHost.append(card);
          }
          if (!runs.length) runsHost.append(node("p", "No execution records yet.", "fine"));
          for (const item of runs.slice(0, 10)) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `Status: ${item.data?.status || "draft"} · Result: ${item.data?.result || "not run"}`, "fine"));
            runsHost.append(card);
          }
          if (!defects.length) defectsHost.append(node("p", "No defects recorded.", "fine"));
          for (const item of defects.slice(0, 10)) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `Severity: ${item.data?.severity || "unrated"} · Status: ${item.data?.status || "open"}`, "fine"));
            defectsHost.append(card);
          }
          status.textContent = "Saved records loaded. Execution drafts do not run tests; connect a test runner to capture verified results.";
        } catch (error) {
          status.textContent = `Could not load records: ${error.message}. Check your connection and retry.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn");
          retry.type = "button";
          retry.addEventListener("click", refresh);
          status.append(" ", retry);
        }
      };
      container.querySelector("#proof-plan-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        const title = String(values.get("title") || "").trim();
        if (!title) return;
        const submit = form.querySelector("button[type=submit]");
        submit.disabled = true;
        try {
          await onCreateRecord("test_plans", title, {
            release: String(values.get("release") || "").trim(),
            owner: String(values.get("owner") || "").trim(),
            status: "planned", scope: "", created_from: "proof_workspace"
          });
          form.reset();
          await refresh();
          onNotify?.("Test plan saved to your NOVA account.", "success");
        } catch (error) { onNotify?.(`Could not save test plan: ${error.message}`, "error"); }
        finally { submit.disabled = false; }
      });
      refresh();
    }
  },
  "nova-events": {
    kicker: "EVENT PORTFOLIO · RUN OF SHOW · VENDOR & CHANGE CONTROL",
    fields: [
      { name: "rsvp_status", label: "RSVP Status", type: "select", options: ["Going", "Maybe", "Waitlist", "Declined"] },
      { name: "party_size", label: "Guest Count", type: "number", placeholder: "1" }
    ],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="gather-ops-title">
          <div class="studio-head">
            <div><p class="eyebrow">GATHER · EVENT OPERATIONS</p><h3 id="gather-ops-title">Event operations desk</h3></div>
            <span class="badge">Persistent records</span>
          </div>
          <p class="fine">Manage event briefs, run-of-show checkpoints, vendors, and change decisions in one private workspace.</p>
          <form id="gather-event-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Event name" aria-label="Event name">
            <input name="date" type="date" required aria-label="Event date">
            <input name="venue" maxlength="200" placeholder="Venue / location" aria-label="Venue">
            <input name="attendance" type="number" min="0" max="1000000" placeholder="Expected attendance" aria-label="Expected attendance">
            <button class="primary" type="submit">Create event brief</button>
          </form>
          <div id="gather-record-status" class="studio-output" aria-live="polite">Loading event records…</div>
          <div class="studio-head"><h4>Event portfolio</h4><span class="badge" id="gather-event-count">0</span></div>
          <div id="gather-event-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Run of show</h4></div>
          <form id="gather-run-form" class="studio-inline-form">
            <select name="event_id" id="gather-event-select" required aria-label="Event"><option value="">Select event</option></select>
            <input name="time" type="time" required aria-label="Start time">
            <input name="title" maxlength="160" required placeholder="Agenda checkpoint" aria-label="Agenda checkpoint">
            <input name="owner" maxlength="100" placeholder="Responsible owner" aria-label="Owner">
            <button class="quiet" type="submit">Add checkpoint</button>
          </form>
          <div id="gather-run-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Vendor register</h4></div>
          <form id="gather-vendor-form" class="studio-inline-form">
            <input name="name" maxlength="160" required placeholder="Vendor / supplier" aria-label="Vendor">
            <input name="service" maxlength="120" placeholder="Service provided" aria-label="Service">
            <input name="contact" maxlength="160" placeholder="Business contact" aria-label="Contact">
            <select name="status" aria-label="Vendor status"><option>prospective</option><option>booked</option><option>confirmed</option><option>completed</option></select>
            <button class="quiet" type="submit">Add vendor</button>
          </form>
          <div id="gather-vendor-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Change log</h4></div>
          <form id="gather-change-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Change / decision" aria-label="Change title">
            <input name="impact" maxlength="300" placeholder="Schedule, cost, guest, or vendor impact" aria-label="Change impact">
            <input name="owner" maxlength="100" placeholder="Decision owner" aria-label="Decision owner">
            <button class="quiet" type="submit">Record change</button>
          </form>
          <div id="gather-change-list" class="studio-pills"></div>
        </section>`;
      const status = container.querySelector("#gather-record-status");
      const eventHost = container.querySelector("#gather-event-list");
      const runHost = container.querySelector("#gather-run-list");
      const vendorHost = container.querySelector("#gather-vendor-list");
      const changeHost = container.querySelector("#gather-change-list");
      const eventSelect = container.querySelector("#gather-event-select");
      const count = container.querySelector("#gather-event-count");
      let events = [], runItems = [], vendors = [], changes = [];
      const node = (tag, value, className) => {
        const el = document.createElement(tag);
        if (value !== undefined) el.textContent = value;
        if (className) el.className = className;
        return el;
      };
      const refresh = async () => {
        status.textContent = "Loading events, agenda checkpoints, vendors, and changes…";
        try {
          [events, runItems, vendors, changes] = await Promise.all([
            onListRecords("events"), onListRecords("run_of_show"),
            onListRecords("vendors"), onListRecords("changes")
          ]);
          count.textContent = String(events.length);
          eventHost.replaceChildren(); runHost.replaceChildren(); vendorHost.replaceChildren(); changeHost.replaceChildren();
          eventSelect.replaceChildren(node("option", "Select event"));
          eventSelect.firstChild.value = "";
          for (const item of events) {
            const option = node("option", item.title); option.value = item.id; eventSelect.append(option);
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.date || "Date TBD"} · ${item.data?.venue || "Venue TBD"} · ${item.data?.attendance || "Attendance TBD"} expected`, "fine"));
            const detail = node("p", `Status: ${item.data?.status || "planning"} · ${runItems.filter((entry) => entry.data?.event_id === item.id).length} run-of-show checkpoints`, "fine");
            card.append(detail);
            eventHost.append(card);
          }
          if (!events.length) eventHost.append(node("p", "No events yet. Create your first event brief above.", "fine"));
          for (const item of runItems) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.time || "Time TBD"} · ${item.data?.owner || "Unassigned"} · ${item.data?.status || "planned"}`, "fine"));
            if (item.data?.status !== "complete") {
              const done = node("button", "Mark checkpoint complete", "quiet studio-mini-btn"); done.type = "button";
              done.addEventListener("click", async () => {
                done.disabled = true;
                try {
                  await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "complete", completed_at: new Date().toISOString() } });
                  await refresh(); onNotify?.("Checkpoint marked complete.", "success");
                } catch (error) { onNotify?.(`Could not update checkpoint: ${error.message}`, "error"); done.disabled = false; }
              });
              card.append(done);
            }
            runHost.append(card);
          }
          if (!runItems.length) runHost.append(node("p", "No agenda checkpoints recorded.", "fine"));
          for (const item of vendors) vendorHost.append(node("article", `${item.title} · ${item.data?.service || "Service TBD"} · ${item.data?.status || "prospective"} · ${item.data?.contact || "No contact"}`, "studio-card"));
          if (!vendors.length) vendorHost.append(node("p", "No vendors registered.", "fine"));
          for (const item of changes) changeHost.append(node("article", `${item.title} · ${item.data?.impact || "Impact not recorded"} · Owner: ${item.data?.owner || "Unassigned"}`, "studio-card"));
          if (!changes.length) changeHost.append(node("p", "No event changes recorded.", "fine"));
          status.textContent = "Event operations records loaded. Completion reflects manual operator updates.";
        } catch (error) {
          status.textContent = `Could not load Gather records: ${error.message}. Check your connection and retry.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button";
          retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      container.querySelector("#gather-event-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const attendance = String(values.get("attendance") || "");
        if (attendance && (!Number.isInteger(Number(attendance)) || Number(attendance) < 0 || Number(attendance) > 1000000)) {
          onNotify?.("Expected attendance must be a whole number from 0 to 1,000,000.", "error"); return;
        }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("events", String(values.get("title") || "").trim(), {
            date: String(values.get("date") || ""), venue: String(values.get("venue") || "").trim(),
            attendance: attendance ? Number(attendance) : null, status: "planning", checklist_count: 0,
            created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Event brief saved.", "success");
        } catch (error) { onNotify?.(`Could not save event: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#gather-run-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const eventId = String(values.get("event_id") || "");
        if (!events.some((item) => item.id === eventId)) { onNotify?.("Select a saved event.", "error"); return; }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("run_of_show", String(values.get("title") || "").trim(), {
            event_id: eventId, time: String(values.get("time") || ""),
            owner: String(values.get("owner") || "").trim(), status: "planned",
            created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Agenda checkpoint saved.", "success");
        } catch (error) { onNotify?.(`Could not save checkpoint: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#gather-vendor-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("vendors", String(values.get("name") || "").trim(), {
            service: String(values.get("service") || "").trim(), contact: String(values.get("contact") || "").trim(),
            status: String(values.get("status") || "prospective"), created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Vendor saved to the register.", "success");
        } catch (error) { onNotify?.(`Could not save vendor: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#gather-change-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("changes", String(values.get("title") || "").trim(), {
            impact: String(values.get("impact") || "").trim(), owner: String(values.get("owner") || "").trim(),
            status: "recorded", created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Event change recorded.", "success");
        } catch (error) { onNotify?.(`Could not record change: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      refresh();
    }
  },
  "nova-flow": {
    kicker: "WORKFLOW DEFINITIONS · PAYLOAD VALIDATION · EXCEPTION REGISTER",
    fields: [
      { name: "trigger_event", label: "Trigger Event", type: "text", placeholder: "lead.created" },
      { name: "action_target", label: "Destination URL", type: "url", placeholder: "https://hooks.example.com/notify" }
    ],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="relay-workflow-title">
          <div class="studio-head">
            <div><p class="eyebrow">RELAY · WORKFLOW CONTROL ROOM</p><h3 id="relay-workflow-title">Workflow registry</h3></div>
            <span class="badge">Persistent records</span>
          </div>
          <p class="fine">Document event routes, validate sample payloads, and keep an exception log. Saving or validating a route does not activate it or send a webhook.</p>
          <form id="relay-workflow-form" class="studio-inline-form">
            <input name="name" maxlength="160" required placeholder="Workflow name" aria-label="Workflow name">
            <input name="trigger" maxlength="120" required placeholder="Trigger event, e.g. invoice.paid" aria-label="Trigger event">
            <select name="method" aria-label="HTTP method"><option>POST</option><option>PUT</option><option>PATCH</option></select>
            <input name="target" type="url" maxlength="1000" required placeholder="https://destination.example/webhook" aria-label="Destination URL">
            <input name="description" maxlength="500" placeholder="Purpose / owner / notes" aria-label="Workflow notes">
            <button class="primary" type="submit">Save workflow draft</button>
          </form>
          <div id="relay-record-status" class="studio-output" aria-live="polite">Loading workflow records…</div>
          <div class="studio-head"><h4>Saved workflows</h4><span class="badge" id="relay-workflow-count">0</span></div>
          <div id="relay-workflow-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Payload validation</h4></div>
          <form id="relay-validate-form" class="studio-inline-form">
            <select name="workflow" id="relay-workflow-select" required aria-label="Workflow to validate"><option value="">Select a workflow</option></select>
            <textarea name="payload" required rows="4" placeholder='{"event":"lead.created","id":"evt_123"}' aria-label="Sample JSON payload"></textarea>
            <button class="quiet" type="submit">Validate and save run</button>
          </form>
          <div id="relay-validation-status" class="studio-output">Validation checks JSON syntax and records the result. It does not contact the destination.</div>
          <div class="studio-head"><h4>Recent validation runs</h4></div>
          <div id="relay-execution-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Exception register</h4></div>
          <form id="relay-exception-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Exception summary" aria-label="Exception summary">
            <input name="workflow_id" maxlength="100" placeholder="Related workflow ID (optional)" aria-label="Related workflow ID">
            <select name="severity" aria-label="Exception severity"><option>low</option><option>medium</option><option>high</option><option>critical</option></select>
            <button class="quiet" type="submit">Log exception</button>
          </form>
          <div id="relay-exception-list" class="studio-pills"></div>
        </section>`;
      const status = container.querySelector("#relay-record-status");
      const workflowHost = container.querySelector("#relay-workflow-list");
      const executionHost = container.querySelector("#relay-execution-list");
      const exceptionHost = container.querySelector("#relay-exception-list");
      const workflowSelect = container.querySelector("#relay-workflow-select");
      const count = container.querySelector("#relay-workflow-count");
      let workflows = [], executions = [], exceptions = [];
      const node = (tag, value, className) => {
        const el = document.createElement(tag);
        if (value !== undefined) el.textContent = value;
        if (className) el.className = className;
        return el;
      };
      const refresh = async () => {
        status.textContent = "Loading saved workflows, validation runs, and exceptions…";
        try {
          [workflows, executions, exceptions] = await Promise.all([
            onListRecords("workflows"), onListRecords("executions"), onListRecords("exceptions")
          ]);
          count.textContent = String(workflows.length);
          workflowHost.replaceChildren();
          executionHost.replaceChildren();
          exceptionHost.replaceChildren();
          workflowSelect.replaceChildren(node("option", "Select a workflow"));
          workflowSelect.firstChild.value = "";
          for (const workflow of workflows) {
            const option = node("option", workflow.title);
            option.value = workflow.id;
            workflowSelect.append(option);
            const card = node("article", undefined, "studio-card");
            card.append(
              node("strong", workflow.title),
              node("p", `${workflow.data?.method || "POST"} · ${workflow.data?.trigger || "No trigger"} · ${workflow.data?.target || "No destination"}`, "fine"),
              node("p", `Status: ${workflow.data?.status || "draft"} · ${workflow.data?.description || "No notes"}`, "fine")
            );
            if ((workflow.data?.status || "draft") === "draft") {
              const review = node("button", "Mark reviewed", "quiet studio-mini-btn");
              review.type = "button";
              review.addEventListener("click", async () => {
                review.disabled = true;
                try {
                  await onUpdateRecord(workflow.id, workflow.version, { data: { ...workflow.data, status: "reviewed", reviewed_at: new Date().toISOString() } });
                  await refresh();
                  onNotify?.("Workflow definition marked reviewed. It is still not active.", "success");
                } catch (error) { onNotify?.(`Could not update workflow: ${error.message}`, "error"); review.disabled = false; }
              });
              card.append(review);
            }
            workflowHost.append(card);
          }
          if (!workflows.length) workflowHost.append(node("p", "No workflow definitions yet. Save the first draft above.", "fine"));
          for (const run of executions.slice(0, 10)) {
            executionHost.append(node("article", ` ${run.title} · ${run.data?.status || "recorded"} · ${run.data?.result || "unknown"} · ${run.data?.created_at || ""}`, "studio-card"));
          }
          if (!executions.length) executionHost.append(node("p", "No payload validations recorded yet.", "fine"));
          for (const item of exceptions.slice(0, 10)) {
            exceptionHost.append(node("article", `${item.title} · ${item.data?.severity || "unrated"} · ${item.data?.status || "open"}`, "studio-card"));
          }
          if (!exceptions.length) exceptionHost.append(node("p", "No exceptions logged.", "fine"));
          status.textContent = "Saved records loaded. Routes are documentation only until an execution service is configured.";
        } catch (error) {
          status.textContent = `Could not load Relay records: ${error.message}. Check your connection and retry.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn");
          retry.type = "button";
          retry.addEventListener("click", refresh);
          status.append(" ", retry);
        }
      };
      container.querySelector("#relay-workflow-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        const target = String(values.get("target") || "").trim();
        let parsed;
        try {
          parsed = new URL(target);
          if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error("Use an HTTPS destination without embedded credentials.");
        } catch (error) { onNotify?.(error.message || "Enter a valid HTTPS destination.", "error"); return; }
        const button = form.querySelector("button[type=submit]");
        button.disabled = true;
        try {
          await onCreateRecord("workflows", String(values.get("name") || "").trim(), {
            trigger: String(values.get("trigger") || "").trim(), method: String(values.get("method") || "POST"),
            target: parsed.toString(), description: String(values.get("description") || "").trim(),
            status: "draft", enabled: false, created_at: new Date().toISOString()
          });
          form.reset(); await refresh();
          onNotify?.("Workflow draft saved. No webhook was activated or sent.", "success");
        } catch (error) { onNotify?.(`Could not save workflow: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#relay-validate-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        const workflow = workflows.find((item) => item.id === String(values.get("workflow") || ""));
        const output = container.querySelector("#relay-validation-status");
        if (!workflow) { output.textContent = "Choose a saved workflow first."; output.className = "studio-output err"; return; }
        let payload;
        try {
          payload = JSON.parse(String(values.get("payload") || ""));
          if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Payload must be a JSON object.");
        } catch (error) {
          output.textContent = `Invalid payload: ${error.message}`;
          output.className = "studio-output err";
          return;
        }
        const button = form.querySelector("button[type=submit]");
        button.disabled = true;
        try {
          const result = { valid_json: true, top_level_keys: Object.keys(payload).length, destination_contacted: false, dispatched: false };
          await onCreateRecord("executions", `Payload validation: ${workflow.title}`, {
            workflow_id: workflow.id, status: "simulated", result: "valid_json",
            validation: result, payload, created_at: new Date().toISOString()
          });
          output.textContent = `Valid JSON object with ${result.top_level_keys} top-level keys. Validation saved; destination was not contacted.`;
          output.className = "studio-output ok";
          await refresh();
          onNotify?.("Payload validation saved. No external request was made.", "success");
        } catch (error) { output.textContent = `Could not save validation: ${error.message}`; output.className = "studio-output err"; }
        finally { button.disabled = false; }
      });
      container.querySelector("#relay-exception-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        const button = form.querySelector("button[type=submit]");
        button.disabled = true;
        try {
          await onCreateRecord("exceptions", String(values.get("title") || "").trim(), {
            workflow_id: String(values.get("workflow_id") || "").trim(),
            severity: String(values.get("severity") || "low"), status: "open",
            created_at: new Date().toISOString()
          });
          form.reset(); await refresh();
          onNotify?.("Workflow exception logged.", "success");
        } catch (error) { onNotify?.(`Could not log exception: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      refresh();
    }
  },
  "nova-sweep": {
    kicker: "FINDING TRIAGE · REMEDIATION OWNERSHIP · EXCEPTION TRACKING",
    fields: [
      { name: "asset_scope", label: "Authorized Asset", type: "text", placeholder: "api.example.com" },
      { name: "severity", label: "Severity", type: "select", options: ["critical", "high", "medium", "low", "informational"] }
    ],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="sentinel-triage-title">
          <div class="studio-head">
            <div><p class="eyebrow">SENTINEL · DEFENSIVE OPERATIONS</p><h3 id="sentinel-triage-title">Finding triage & remediation queue</h3></div>
            <span class="badge">Private records</span>
          </div>
          <p class="fine">Record findings from authorized reviews, assign remediation ownership, and document risk exceptions. This workspace does not scan assets or independently verify remediation.</p>
          <form id="sentinel-finding-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Finding title" aria-label="Finding title">
            <input name="asset" maxlength="255" required placeholder="Authorized asset / hostname" aria-label="Authorized asset">
            <select name="severity" aria-label="Severity"><option>critical</option><option>high</option><option>medium</option><option>low</option><option>informational</option></select>
            <input name="owner" maxlength="100" placeholder="Remediation owner" aria-label="Remediation owner">
            <input name="due_date" type="date" aria-label="Target remediation date">
            <textarea name="summary" maxlength="4000" rows="3" placeholder="Evidence summary, source, and recommended action" aria-label="Finding summary"></textarea>
            <button class="primary" type="submit">Record finding</button>
          </form>
          <div id="sentinel-record-status" class="studio-output" aria-live="polite">Loading security records…</div>
          <div class="studio-head"><h4>Finding queue</h4><span class="badge" id="sentinel-finding-count">0</span></div>
          <div id="sentinel-finding-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Remediation plans</h4></div>
          <div id="sentinel-remediation-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Risk exceptions</h4></div>
          <form id="sentinel-exception-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Exception / accepted risk" aria-label="Exception title">
            <input name="finding_id" maxlength="100" placeholder="Related finding ID (optional)" aria-label="Related finding ID">
            <input name="review_date" type="date" aria-label="Exception review date">
            <textarea name="rationale" maxlength="2000" rows="2" required placeholder="Business rationale and compensating controls" aria-label="Exception rationale"></textarea>
            <button class="quiet" type="submit">Document exception</button>
          </form>
          <div id="sentinel-exception-list" class="studio-pills"></div>
        </section>`;
      const status = container.querySelector("#sentinel-record-status");
      const findingHost = container.querySelector("#sentinel-finding-list");
      const remediationHost = container.querySelector("#sentinel-remediation-list");
      const exceptionHost = container.querySelector("#sentinel-exception-list");
      const count = container.querySelector("#sentinel-finding-count");
      let findings = [], remediations = [], exceptions = [];
      const node = (tag, value, className) => {
        const el = document.createElement(tag);
        if (value !== undefined) el.textContent = value;
        if (className) el.className = className;
        return el;
      };
      const refresh = async () => {
        status.textContent = "Loading findings, remediation plans, and exceptions…";
        try {
          [findings, remediations, exceptions] = await Promise.all([
            onListRecords("findings"), onListRecords("remediations"), onListRecords("exceptions")
          ]);
          count.textContent = String(findings.length);
          findingHost.replaceChildren(); remediationHost.replaceChildren(); exceptionHost.replaceChildren();
          for (const finding of findings) {
            const card = node("article", undefined, "studio-card");
            card.append(
              node("strong", finding.title),
              node("p", `${finding.data?.severity || "unrated"} · ${finding.data?.asset || "Asset unspecified"} · ${finding.data?.status || "open"}`, "fine"),
              node("p", `Owner: ${finding.data?.owner || "Unassigned"} · Target date: ${finding.data?.due_date || "Not set"}`, "fine"),
              node("p", finding.data?.summary || "No evidence summary provided.", "fine")
            );
            if (!remediations.some((item) => item.data?.finding_id === finding.id)) {
              const plan = node("button", "Create remediation plan", "quiet studio-mini-btn");
              plan.type = "button";
              plan.addEventListener("click", async () => {
                plan.disabled = true;
                try {
                  await onCreateRecord("remediations", `Remediation: ${finding.title}`, {
                    finding_id: finding.id, owner: finding.data?.owner || "",
                    due_date: finding.data?.due_date || "", status: "planned",
                    plan: "", verification_status: "not_verified",
                    created_at: new Date().toISOString()
                  });
                  await refresh();
                  onNotify?.("Remediation plan created. Completion has not been verified.", "success");
                } catch (error) { onNotify?.(`Could not create remediation: ${error.message}`, "error"); plan.disabled = false; }
              });
              card.append(plan);
            }
            findingHost.append(card);
          }
          if (!findings.length) findingHost.append(node("p", "No findings recorded. Add a finding from an authorized review above.", "fine"));
          for (const item of remediations) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `Owner: ${item.data?.owner || "Unassigned"} · Due: ${item.data?.due_date || "Not set"} · Status: ${item.data?.status || "planned"}`, "fine"));
            if (item.data?.status !== "in_progress" && item.data?.status !== "closed") {
              const start = node("button", "Mark in progress", "quiet studio-mini-btn");
              start.type = "button";
              start.addEventListener("click", async () => {
                start.disabled = true;
                try {
                  await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "in_progress" } });
                  await refresh();
                  onNotify?.("Remediation status updated. No fix was verified.", "success");
                } catch (error) { onNotify?.(`Could not update remediation: ${error.message}`, "error"); start.disabled = false; }
              });
              card.append(start);
            }
            remediationHost.append(card);
          }
          if (!remediations.length) remediationHost.append(node("p", "No remediation plans yet.", "fine"));
          for (const item of exceptions) {
            exceptionHost.append(node("article", `${item.title} · Review: ${item.data?.review_date || "Not scheduled"} · ${item.data?.status || "open"}`, "studio-card"));
          }
          if (!exceptions.length) exceptionHost.append(node("p", "No risk exceptions documented.", "fine"));
          status.textContent = "Security records loaded. Findings are operator-entered; remediation status is not independent proof of a fix.";
        } catch (error) {
          status.textContent = `Could not load Sentinel records: ${error.message}. Check your connection and retry.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn");
          retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      container.querySelector("#sentinel-finding-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget; const values = new FormData(form);
        const asset = String(values.get("asset") || "").trim();
        if (!asset || /[\s/]/.test(asset) || asset.startsWith("-")) {
          onNotify?.("Enter a hostname or asset identifier without a URL path.", "error"); return;
        }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("findings", String(values.get("title") || "").trim(), {
            asset, severity: String(values.get("severity") || "medium"),
            owner: String(values.get("owner") || "").trim(),
            due_date: String(values.get("due_date") || ""),
            summary: String(values.get("summary") || "").trim(),
            status: "open", source: "operator_entered", created_at: new Date().toISOString()
          });
          form.reset(); await refresh();
          onNotify?.("Finding saved to your private Sentinel records.", "success");
        } catch (error) { onNotify?.(`Could not save finding: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#sentinel-exception-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget; const values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("exceptions", String(values.get("title") || "").trim(), {
            finding_id: String(values.get("finding_id") || "").trim(),
            review_date: String(values.get("review_date") || ""),
            rationale: String(values.get("rationale") || "").trim(),
            status: "open", created_at: new Date().toISOString()
          });
          form.reset(); await refresh();
          onNotify?.("Risk exception documented. Review remains a manual responsibility.", "success");
        } catch (error) { onNotify?.(`Could not document exception: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      refresh();
    }
  },
  "nova-book": {
    kicker: "INVOICE CONTROL · EXPENSE COMMITMENTS · RECONCILIATION",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="ledger-finance-title">
          <div class="studio-head">
            <div><p class="eyebrow">LEDGER · FINANCE OPERATIONS</p><h3 id="ledger-finance-title">Receivables & spend control</h3></div>
            <span class="badge">Account-private records</span>
          </div>
          <p class="fine">Track invoices, committed expenses, and reconciliation work. This is an operator-maintained register, not a bank, payment processor, tax ledger, or accounting-system integration.</p>
          <div class="studio-head"><h4>Invoice register</h4><span class="badge" id="ledger-invoice-count">0</span></div>
          <form id="ledger-invoice-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Invoice / customer" aria-label="Invoice title">
            <input name="reference" maxlength="100" placeholder="Invoice number" aria-label="Invoice reference">
            <input name="amount" type="number" min="0" max="100000000000" step="0.01" required placeholder="Amount ($)" aria-label="Invoice amount">
            <input name="due_date" type="date" aria-label="Due date">
            <button class="primary" type="submit">Add invoice</button>
          </form>
          <div id="ledger-invoice-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Expense commitments</h4></div>
          <form id="ledger-expense-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Supplier / expense" aria-label="Expense title">
            <input name="category" maxlength="100" placeholder="Category / cost center" aria-label="Expense category">
            <input name="amount" type="number" min="0" max="100000000000" step="0.01" required placeholder="Committed amount ($)" aria-label="Expense amount">
            <input name="due_date" type="date" aria-label="Expected payment date">
            <button class="quiet" type="submit">Add commitment</button>
          </form>
          <div id="ledger-expense-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Reconciliation queue</h4></div>
          <form id="ledger-recon-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Statement / period / account label" aria-label="Reconciliation title">
            <input name="period" maxlength="40" placeholder="Period (e.g. 2026-12)" aria-label="Period">
            <input name="expected" type="number" min="0" step="0.01" placeholder="Expected total ($)" aria-label="Expected total">
            <input name="observed" type="number" min="0" step="0.01" placeholder="Observed total ($)" aria-label="Observed total">
            <button class="quiet" type="submit">Add reconciliation</button>
          </form>
          <div id="ledger-recon-list" class="studio-pills"></div>
          <div id="ledger-record-status" class="studio-output" aria-live="polite">Loading finance records…</div>
        </section>`;
      const status = container.querySelector("#ledger-record-status");
      const invoiceHost = container.querySelector("#ledger-invoice-list");
      const expenseHost = container.querySelector("#ledger-expense-list");
      const reconHost = container.querySelector("#ledger-recon-list");
      const invoiceCount = container.querySelector("#ledger-invoice-count");
      let invoices = [], expenses = [], reconciliations = [];
      const node = (tag, value, className) => {
        const el = document.createElement(tag);
        if (value !== undefined) el.textContent = value;
        if (className) el.className = className;
        return el;
      };
      const money = (value) => Number.isFinite(Number(value)) ? new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(Number(value)) : "Not entered";
      const refresh = async () => {
        status.textContent = "Loading invoices, commitments, and reconciliation items…";
        try {
          [invoices, expenses, reconciliations] = await Promise.all([
            onListRecords("invoices"), onListRecords("expenses"), onListRecords("reconciliations")
          ]);
          invoiceCount.textContent = String(invoices.length);
          invoiceHost.replaceChildren(); expenseHost.replaceChildren(); reconHost.replaceChildren();
          for (const item of invoices) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.reference || "No reference"} · ${money(item.data?.amount)} · Due ${item.data?.due_date || "not set"} · ${item.data?.status || "open"}`, "fine"));
            if (item.data?.status !== "paid" && item.data?.status !== "written_off") {
              const paid = node("button", "Mark paid (manual)", "quiet studio-mini-btn");
              paid.type = "button";
              paid.addEventListener("click", async () => {
                paid.disabled = true;
                try {
                  await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "paid", marked_paid_at: new Date().toISOString(), payment_verified: false } });
                  await refresh(); onNotify?.("Invoice status updated. Payment was not independently verified.", "success");
                } catch (error) { onNotify?.(`Could not update invoice: ${error.message}`, "error"); paid.disabled = false; }
              });
              card.append(paid);
            }
            invoiceHost.append(card);
          }
          if (!invoices.length) invoiceHost.append(node("p", "No invoices registered yet.", "fine"));
          for (const item of expenses) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.category || "Uncategorized"} · ${money(item.data?.amount)} · Expected ${item.data?.due_date || "not set"} · ${item.data?.status || "committed"}`, "fine"));
            if (item.data?.status !== "closed") {
              const close = node("button", "Close commitment", "quiet studio-mini-btn"); close.type = "button";
              close.addEventListener("click", async () => {
                close.disabled = true;
                try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "closed", closed_at: new Date().toISOString() } }); await refresh(); }
                catch (error) { onNotify?.(`Could not close commitment: ${error.message}`, "error"); close.disabled = false; }
              });
              card.append(close);
            }
            expenseHost.append(card);
          }
          if (!expenses.length) expenseHost.append(node("p", "No expense commitments recorded.", "fine"));
          for (const item of reconciliations) {
            const expected = item.data?.expected, observed = item.data?.observed;
            const comparable = expected !== null && expected !== undefined && observed !== null && observed !== undefined;
            const delta = comparable ? Number(observed) - Number(expected) : null;
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `Period: ${item.data?.period || "unspecified"} · Expected: ${money(expected)} · Observed: ${money(observed)} · Variance: ${delta === null ? "not calculated" : money(delta)} · ${item.data?.status || "needs_review"}`, "fine"));
            if (item.data?.status !== "reviewed") {
              const reviewed = node("button", "Mark reviewed (manual)", "quiet studio-mini-btn"); reviewed.type = "button";
              reviewed.addEventListener("click", async () => {
                reviewed.disabled = true;
                try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "reviewed", reviewed_at: new Date().toISOString(), externally_verified: false } }); await refresh(); onNotify?.("Reconciliation marked reviewed; no external statement was checked.", "success"); }
                catch (error) { onNotify?.(`Could not update reconciliation: ${error.message}`, "error"); reviewed.disabled = false; }
              });
              card.append(reviewed);
            }
            reconHost.append(card);
          }
          if (!reconciliations.length) reconHost.append(node("p", "No reconciliation items recorded.", "fine"));
          status.textContent = "Records loaded. Status changes are manual operator attestations; no payments or bank matching were performed.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Ledger records: ${error.message}. Retry after checking your connection.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button";
          retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => {
        container.querySelector(formId)?.addEventListener("submit", async (event) => {
          event.preventDefault();
          const form = event.currentTarget, values = new FormData(form);
          const button = form.querySelector("button[type=submit]"); button.disabled = true;
          try {
            const record = build(values);
            await onCreateRecord(type, record.title, record.data);
            form.reset(); await refresh(); onNotify?.("Ledger record saved.", "success");
          } catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
          finally { button.disabled = false; }
        });
      };
      const amount = (values, name) => {
        const raw = String(values.get(name) || "").trim();
        if (!raw || !Number.isFinite(Number(raw)) || Number(raw) < 0 || Number(raw) > 100000000000) throw new Error("Enter a valid non-negative amount.");
        return Number(raw);
      };
      bindCreate("#ledger-invoice-form", "invoices", (v) => ({
        title: String(v.get("title") || "").trim(),
        data: { reference: String(v.get("reference") || "").trim(), amount: amount(v, "amount"), due_date: String(v.get("due_date") || ""), status: "open", payment_verified: false }
      }));
      bindCreate("#ledger-expense-form", "expenses", (v) => ({
        title: String(v.get("title") || "").trim(),
        data: { category: String(v.get("category") || "").trim(), amount: amount(v, "amount"), due_date: String(v.get("due_date") || ""), status: "committed" }
      }));
      bindCreate("#ledger-recon-form", "reconciliations", (v) => ({
        title: String(v.get("title") || "").trim(),
        data: { period: String(v.get("period") || "").trim(), expected: v.get("expected") === "" ? null : amount(v, "expected"), observed: v.get("observed") === "" ? null : amount(v, "observed"), status: "needs_review", externally_verified: false }
      }));
      refresh();
    }
  },
  "nova-hub": {
    kicker: "SERVICE REQUESTS · INTERNAL COMMUNICATIONS · EDITORIAL CONTROL",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="common-ops-title">
          <div class="studio-head">
            <div><p class="eyebrow">COMMON · SERVICE & COMMUNICATIONS</p><h3 id="common-ops-title">Team service desk</h3></div>
            <span class="badge">Persistent team records</span>
          </div>
          <p class="fine">Centralize internal requests, prepare audience-specific announcements, and coordinate editorial work. Records are private to the signed-in account; publication and fulfillment remain manual.</p>
          <div class="studio-head"><h4>Internal service requests</h4><span class="badge" id="common-request-count">0 open</span></div>
          <form id="common-request-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Request summary" aria-label="Request summary">
            <select name="category" aria-label="Request category"><option>IT / access</option><option>Operations</option><option>Facilities</option><option>People / HR</option><option>Finance</option><option>Other</option></select>
            <select name="priority" aria-label="Priority"><option>Normal</option><option>Low</option><option>High</option><option>Urgent</option></select>
            <input name="requester" maxlength="120" placeholder="Requester" aria-label="Requester">
            <input name="owner" maxlength="120" placeholder="Assigned owner" aria-label="Assigned owner">
            <input name="due_date" type="date" aria-label="Target date">
            <textarea name="details" maxlength="1200" rows="2" placeholder="Request details / acceptance criteria" aria-label="Request details"></textarea>
            <button class="primary" type="submit">Create request</button>
          </form>
          <div id="common-request-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Announcements & approvals</h4></div>
          <form id="common-announcement-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Announcement title" aria-label="Announcement title">
            <input name="audience" maxlength="160" required placeholder="Audience / recipient group" aria-label="Audience">
            <select name="channel" aria-label="Channel"><option>In-app</option><option>Email</option><option>Internal chat</option><option>Web update</option></select>
            <input name="owner" maxlength="120" placeholder="Communications owner" aria-label="Communications owner">
            <textarea name="body" maxlength="2000" rows="3" required placeholder="Announcement draft" aria-label="Announcement draft"></textarea>
            <button class="quiet" type="submit">Save announcement draft</button>
          </form>
          <div id="common-announcement-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Editorial & content calendar</h4></div>
          <form id="common-content-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Content / deliverable title" aria-label="Content title">
            <select name="content_type" aria-label="Content type"><option>Knowledge article</option><option>Release note</option><option>Customer update</option><option>Training material</option><option>Internal guide</option></select>
            <input name="owner" maxlength="120" placeholder="Author / owner" aria-label="Author">
            <input name="due_date" type="date" aria-label="Due date">
            <input name="reviewer" maxlength="120" placeholder="Reviewer" aria-label="Reviewer">
            <button class="quiet" type="submit">Add editorial item</button>
          </form>
          <div id="common-content-list" class="studio-pills"></div>
          <div id="common-record-status" class="studio-output" aria-live="polite">Loading team service records…</div>
          <p class="fine">Request completion reflects operator updates. Announcement approval does not send messages, and editorial status does not publish content to external channels.</p>
        </section>`;
      const status = container.querySelector("#common-record-status");
      const requestHost = container.querySelector("#common-request-list");
      const announcementHost = container.querySelector("#common-announcement-list");
      const contentHost = container.querySelector("#common-content-list");
      const count = container.querySelector("#common-request-count");
      let requests = [], announcements = [], content = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const refresh = async () => {
        status.textContent = "Loading requests, announcements, and editorial items…";
        try {
          [requests, announcements, content] = await Promise.all([
            onListRecords("requests"), onListRecords("announcements"), onListRecords("content")
          ]);
          count.textContent = `${requests.filter((item) => item.data?.status !== "completed" && item.data?.status !== "closed").length} open`;
          requestHost.replaceChildren(); announcementHost.replaceChildren(); contentHost.replaceChildren();
          for (const item of requests) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.category || "Other"} · ${item.data?.priority || "Normal"} · Requester: ${item.data?.requester || "Unassigned"} · Owner: ${item.data?.owner || "Unassigned"} · Due: ${item.data?.due_date || "Not set"} · Status: ${item.data?.status || "open"}`, "fine"));
            if (item.data?.details) card.append(node("p", item.data.details, "fine"));
            if (item.data?.status !== "completed" && item.data?.status !== "closed") {
              const complete = node("button", "Mark completed (manual)", "quiet studio-mini-btn"); complete.type = "button";
              complete.addEventListener("click", async () => { complete.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "completed", completed_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update request: ${error.message}`, "error"); complete.disabled = false; } });
              card.append(complete);
            }
            requestHost.append(card);
          }
          if (!requests.length) requestHost.append(node("p", "No service requests recorded.", "fine"));
          for (const item of announcements) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `Audience: ${item.data?.audience || "Unspecified"} · Channel: ${item.data?.channel || "Not set"} · Owner: ${item.data?.owner || "Unassigned"} · Status: ${item.data?.status || "draft"}`, "fine"));
            if (item.data?.body) card.append(node("p", item.data.body, "fine"));
            if (item.data?.status === "draft") {
              const approve = node("button", "Mark approved (record only)", "quiet studio-mini-btn"); approve.type = "button";
              approve.addEventListener("click", async () => { approve.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "approved", approved_at: new Date().toISOString() } }); await refresh(); onNotify?.("Announcement marked approved; nothing was sent.", "success"); } catch (error) { onNotify?.(`Could not update announcement: ${error.message}`, "error"); approve.disabled = false; } });
              card.append(approve);
            }
            announcementHost.append(card);
          }
          if (!announcements.length) announcementHost.append(node("p", "No announcement drafts.", "fine"));
          for (const item of content) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.content_type || "Content"} · Owner: ${item.data?.owner || "Unassigned"} · Reviewer: ${item.data?.reviewer || "Unassigned"} · Due: ${item.data?.due_date || "Not set"} · Status: ${item.data?.status || "planned"}`, "fine"));
            if (item.data?.status !== "published") {
              const ready = node("button", "Mark ready for publication", "quiet studio-mini-btn"); ready.type = "button";
              ready.addEventListener("click", async () => { ready.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "ready_for_publication", reviewed_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update content item: ${error.message}`, "error"); ready.disabled = false; } });
              card.append(ready);
            }
            contentHost.append(card);
          }
          if (!content.length) contentHost.append(node("p", "No editorial items scheduled.", "fine"));
          status.textContent = "Team records loaded. Requests, approvals, and editorial readiness are manual; no external message or content was published.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Common records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Common team record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#common-request-form", "requests", (v) => ({ title: String(v.get("title") || "").trim(), data: { category: String(v.get("category") || "Other"), priority: String(v.get("priority") || "Normal"), requester: String(v.get("requester") || "").trim(), owner: String(v.get("owner") || "").trim(), due_date: String(v.get("due_date") || ""), details: String(v.get("details") || "").trim(), status: "open" } }));
      bindCreate("#common-announcement-form", "announcements", (v) => ({ title: String(v.get("title") || "").trim(), data: { audience: String(v.get("audience") || "").trim(), channel: String(v.get("channel") || "In-app"), owner: String(v.get("owner") || "").trim(), body: String(v.get("body") || "").trim(), status: "draft" } }));
      bindCreate("#common-content-form", "content", (v) => ({ title: String(v.get("title") || "").trim(), data: { content_type: String(v.get("content_type") || "Knowledge article"), owner: String(v.get("owner") || "").trim(), due_date: String(v.get("due_date") || ""), reviewer: String(v.get("reviewer") || "").trim(), status: "planned" } }));
      refresh();
    }
  },
  "nova-cloud": {
    kicker: "CLOUD RESOURCE INVENTORY · CHANGE CONTROL · INCIDENT OPERATIONS",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="cloudhaven-ops-title">
          <div class="studio-head">
            <div><p class="eyebrow">CLOUDHAVEN · CLOUD OPERATIONS</p><h3 id="cloudhaven-ops-title">Infrastructure operations desk</h3></div>
            <span class="badge">Persistent records</span>
          </div>
          <p class="fine">Maintain a cloud service inventory, schedule maintenance, review renewal exposure, and coordinate incidents. Records are operator-maintained; no cloud provider is queried and no infrastructure changes are executed.</p>
          <div class="studio-head"><h4>Service & resource inventory</h4><span class="badge" id="cloudhaven-asset-count">0</span></div>
          <form id="cloudhaven-asset-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Service / resource name" aria-label="Service or resource name">
            <select name="provider" aria-label="Cloud provider"><option>AWS</option><option>Google Cloud</option><option>Azure</option><option>Cloudflare</option><option>Other / private cloud</option></select>
            <input name="environment" maxlength="80" placeholder="Environment (prod / staging)" aria-label="Environment">
            <input name="owner" maxlength="120" placeholder="Service owner" aria-label="Service owner">
            <input name="region" maxlength="100" placeholder="Region / location" aria-label="Region">
            <input name="monthly_cost" type="number" min="0" step="0.01" placeholder="Monthly cost estimate" aria-label="Monthly cost estimate">
            <input name="dependencies" maxlength="500" placeholder="Dependencies / upstream services" aria-label="Dependencies">
            <button class="primary" type="submit">Register resource</button>
          </form>
          <div id="cloudhaven-asset-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Maintenance & change calendar</h4></div>
          <form id="cloudhaven-maintenance-form" class="studio-inline-form">
            <select name="asset_id" id="cloudhaven-maintenance-asset" required aria-label="Affected resource"><option value="">Select resource</option></select>
            <input name="title" maxlength="160" required placeholder="Maintenance / change title" aria-label="Maintenance title">
            <input name="scheduled_for" type="datetime-local" required aria-label="Scheduled date and time">
            <input name="owner" maxlength="120" placeholder="Change owner" aria-label="Change owner">
            <select name="risk" aria-label="Risk"><option>Low</option><option>Medium</option><option>High</option></select>
            <button class="quiet" type="submit">Schedule maintenance</button>
          </form>
          <div id="cloudhaven-maintenance-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Renewal & commitment register</h4></div>
          <form id="cloudhaven-renewal-form" class="studio-inline-form">
            <select name="asset_id" id="cloudhaven-renewal-asset" required aria-label="Related resource"><option value="">Select resource</option></select>
            <input name="title" maxlength="160" required placeholder="Contract / certificate / reservation" aria-label="Renewal title">
            <input name="expires_on" type="date" required aria-label="Expiry date">
            <input name="annual_cost" type="number" min="0" step="0.01" placeholder="Annual cost estimate" aria-label="Annual cost estimate">
            <button class="quiet" type="submit">Add renewal</button>
          </form>
          <div id="cloudhaven-renewal-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Incident register</h4></div>
          <form id="cloudhaven-incident-form" class="studio-inline-form">
            <select name="asset_id" id="cloudhaven-incident-asset" aria-label="Affected resource"><option value="">Unassigned resource</option></select>
            <input name="title" maxlength="160" required placeholder="Incident summary" aria-label="Incident summary">
            <select name="severity" aria-label="Severity"><option>SEV-3</option><option>SEV-2</option><option>SEV-1</option><option>Informational</option></select>
            <input name="owner" maxlength="120" placeholder="Incident lead" aria-label="Incident lead">
            <textarea name="impact" maxlength="1200" rows="2" placeholder="Customer / service impact and current notes" aria-label="Incident impact"></textarea>
            <button class="quiet" type="submit">Log incident</button>
          </form>
          <div id="cloudhaven-incident-list" class="studio-pills"></div>
          <div id="cloudhaven-record-status" class="studio-output" aria-live="polite">Loading cloud operations records…</div>
          <p class="fine">Cost fields are estimates entered by your team, not metered spend. Maintenance, incident, and renewal statuses are manual records; this workspace does not connect to cloud billing, monitoring, DNS, certificate authorities, or deployment APIs.</p>
        </section>`;
      const status = container.querySelector("#cloudhaven-record-status");
      const assetHost = container.querySelector("#cloudhaven-asset-list");
      const maintenanceHost = container.querySelector("#cloudhaven-maintenance-list");
      const renewalHost = container.querySelector("#cloudhaven-renewal-list");
      const incidentHost = container.querySelector("#cloudhaven-incident-list");
      const count = container.querySelector("#cloudhaven-asset-count");
      const selects = ["#cloudhaven-maintenance-asset", "#cloudhaven-renewal-asset", "#cloudhaven-incident-asset"].map((id) => container.querySelector(id));
      let assets = [], maintenance = [], renewals = [], incidents = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const refresh = async () => {
        status.textContent = "Loading inventory, maintenance, renewals, and incidents…";
        try {
          [assets, maintenance, renewals, incidents] = await Promise.all([
            onListRecords("assets"), onListRecords("maintenance"), onListRecords("renewals"), onListRecords("incidents")
          ]);
          count.textContent = String(assets.length);
          assetHost.replaceChildren(); maintenanceHost.replaceChildren(); renewalHost.replaceChildren(); incidentHost.replaceChildren();
          for (const select of selects) {
            const prior = select.value;
            const optional = select.id === "cloudhaven-incident-asset";
            select.replaceChildren(node("option", optional ? "Unassigned resource" : "Select resource"));
            select.options[0].value = "";
            for (const asset of assets) { const option = node("option", asset.title); option.value = asset.id; select.append(option); }
            if (assets.some((asset) => asset.id === prior)) select.value = prior;
          }
          for (const asset of assets) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", asset.title), node("p", `${asset.data?.provider || "Provider not set"} · ${asset.data?.environment || "Environment not set"} · ${asset.data?.region || "Region not set"} · Owner: ${asset.data?.owner || "Unassigned"} · Est. monthly: ${asset.data?.monthly_cost || "not entered"} · Dependencies: ${asset.data?.dependencies || "not mapped"} · ${asset.data?.lifecycle || "active"}`, "fine"));
            if (asset.data?.lifecycle !== "retired") {
              const retire = node("button", "Mark retired (manual)", "quiet studio-mini-btn"); retire.type = "button";
              retire.addEventListener("click", async () => {
                retire.disabled = true;
                try { await onUpdateRecord(asset.id, asset.version, { data: { ...asset.data, lifecycle: "retired", retired_at: new Date().toISOString() } }); await refresh(); onNotify?.("Resource marked retired in the register; no cloud resource was changed.", "success"); }
                catch (error) { onNotify?.(`Could not update resource: ${error.message}`, "error"); retire.disabled = false; }
              });
              card.append(retire);
            }
            assetHost.append(card);
          }
          if (!assets.length) assetHost.append(node("p", "No cloud resources registered yet.", "fine"));
          for (const item of maintenance) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${assets.find((a) => a.id === item.data?.asset_id)?.title || "Resource not linked"} · ${item.data?.scheduled_for || "Schedule TBD"} · Owner: ${item.data?.owner || "Unassigned"} · Risk: ${item.data?.risk || "Unrated"} · Status: ${item.data?.status || "planned"}`, "fine"));
            if (item.data?.status !== "complete") {
              const done = node("button", "Mark complete (manual)", "quiet studio-mini-btn"); done.type = "button";
              done.addEventListener("click", async () => { done.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "complete", completed_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update maintenance: ${error.message}`, "error"); done.disabled = false; } });
              card.append(done);
            }
            maintenanceHost.append(card);
          }
          if (!maintenance.length) maintenanceHost.append(node("p", "No maintenance or change windows scheduled.", "fine"));
          const today = new Date(); today.setHours(0,0,0,0);
          for (const item of renewals) {
            const expiry = item.data?.expires_on ? new Date(`${item.data.expires_on}T00:00:00`) : null;
            const days = expiry ? Math.ceil((expiry.getTime() - today.getTime()) / 86400000) : null;
            const timing = days === null ? "Date not set" : days < 0 ? `Expired ${Math.abs(days)} days ago` : days === 0 ? "Due today" : `Due in ${days} days`;
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${assets.find((a) => a.id === item.data?.asset_id)?.title || "Resource not linked"} · ${item.data?.expires_on || "No expiry"} · ${timing} · Est. annual cost: ${item.data?.annual_cost || "not entered"} · Status: ${item.data?.status || "review"}`, "fine"));
            if (item.data?.status !== "renewed" && item.data?.status !== "closed") {
              const reviewed = node("button", "Mark reviewed", "quiet studio-mini-btn"); reviewed.type = "button";
              reviewed.addEventListener("click", async () => { reviewed.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "reviewed", reviewed_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update renewal: ${error.message}`, "error"); reviewed.disabled = false; } });
              card.append(reviewed);
            }
            renewalHost.append(card);
          }
          if (!renewals.length) renewalHost.append(node("p", "No renewals or commitments tracked.", "fine"));
          for (const item of incidents) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.severity || "Unrated"} · ${assets.find((a) => a.id === item.data?.asset_id)?.title || "Unassigned"} · Lead: ${item.data?.owner || "Unassigned"} · Status: ${item.data?.status || "open"} · ${item.data?.impact || "No impact notes"}`, "fine"));
            if (item.data?.status !== "resolved") {
              const resolve = node("button", "Mark resolved (manual)", "quiet studio-mini-btn"); resolve.type = "button";
              resolve.addEventListener("click", async () => { resolve.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "resolved", resolved_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update incident: ${error.message}`, "error"); resolve.disabled = false; } });
              card.append(resolve);
            }
            incidentHost.append(card);
          }
          if (!incidents.length) incidentHost.append(node("p", "No incidents logged.", "fine"));
          status.textContent = "Records loaded. All inventory, costs, maintenance, and incident states are operator-entered; no provider APIs or infrastructure actions were used.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Cloudhaven records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Cloudhaven record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#cloudhaven-asset-form", "assets", (v) => ({ title: String(v.get("title") || "").trim(), data: { provider: String(v.get("provider") || ""), environment: String(v.get("environment") || "").trim(), owner: String(v.get("owner") || "").trim(), region: String(v.get("region") || "").trim(), monthly_cost: String(v.get("monthly_cost") || ""), dependencies: String(v.get("dependencies") || "").trim(), lifecycle: "active" } }));
      bindCreate("#cloudhaven-maintenance-form", "maintenance", (v) => ({ title: String(v.get("title") || "").trim(), data: { asset_id: String(v.get("asset_id") || ""), scheduled_for: String(v.get("scheduled_for") || ""), owner: String(v.get("owner") || "").trim(), risk: String(v.get("risk") || "Low"), status: "planned" } }));
      bindCreate("#cloudhaven-renewal-form", "renewals", (v) => ({ title: String(v.get("title") || "").trim(), data: { asset_id: String(v.get("asset_id") || ""), expires_on: String(v.get("expires_on") || ""), annual_cost: String(v.get("annual_cost") || ""), status: "review" } }));
      bindCreate("#cloudhaven-incident-form", "incidents", (v) => ({ title: String(v.get("title") || "").trim(), data: { asset_id: String(v.get("asset_id") || ""), severity: String(v.get("severity") || "SEV-3"), owner: String(v.get("owner") || "").trim(), impact: String(v.get("impact") || "").trim(), status: "open", source: "operator_entered" } }));
      refresh();
    }
  },
  "nova-forge": {
    kicker: "RELEASE GOVERNANCE · ARTIFACT REGISTER · APPROVAL GATES",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card">
          <div class="studio-head"><div><p class="eyebrow">FOUNDRY · RELEASE ENGINEERING</p><h3>Release governance workbench</h3></div><span class="badge">Persistent records</span></div>
          <p class="fine">Coordinate release candidates, artifact references, and approval gates. Foundry records evidence and decisions; it does not build, sign, scan, deploy, or verify artifacts automatically.</p>
          <h4>Release candidates</h4>
          <form id="forge-release-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Release name / version" aria-label="Release">
            <input name="app" maxlength="100" required placeholder="NOVA app / product" aria-label="App">
            <input name="owner" maxlength="120" placeholder="Release owner" aria-label="Owner">
            <input name="source_ref" maxlength="240" placeholder="Commit / tag / build reference" aria-label="Source reference">
            <input name="target_date" type="date" aria-label="Target date">
            <button class="primary" type="submit">Create release candidate</button>
          </form>
          <div id="forge-release-list" class="studio-pills"></div>
          <h4>Artifact evidence</h4>
          <form id="forge-artifact-form" class="studio-inline-form">
            <select name="release_id" id="forge-artifact-release" required aria-label="Release"><option value="">Select release</option></select>
            <input name="title" maxlength="160" required placeholder="Artifact / package name" aria-label="Artifact">
            <input name="version" maxlength="100" required placeholder="Version / tag" aria-label="Version">
            <input name="digest" maxlength="240" placeholder="SHA-256 digest / immutable reference" aria-label="Digest">
            <input name="location" maxlength="240" placeholder="Registry / storage URL" aria-label="Location">
            <button class="quiet" type="submit">Register artifact</button>
          </form>
          <div id="forge-artifact-list" class="studio-pills"></div>
          <h4>Approval gates</h4>
          <form id="forge-approval-form" class="studio-inline-form">
            <select name="release_id" id="forge-approval-release" required aria-label="Release"><option value="">Select release</option></select>
            <input name="title" maxlength="160" required placeholder="QA / security / product gate" aria-label="Approval gate">
            <input name="approver" maxlength="120" placeholder="Approver" aria-label="Approver">
            <textarea name="evidence" maxlength="1000" rows="2" placeholder="Evidence / review reference" aria-label="Evidence"></textarea>
            <button class="quiet" type="submit">Add approval gate</button>
          </form>
          <div id="forge-approval-list" class="studio-pills"></div>
          <div id="forge-status" class="studio-output" aria-live="polite">Loading release records…</div>
        </section>`;
      const status = container.querySelector("#forge-status");
      const releaseHost = container.querySelector("#forge-release-list");
      const artifactHost = container.querySelector("#forge-artifact-list");
      const approvalHost = container.querySelector("#forge-approval-list");
      const selects = ["#forge-artifact-release", "#forge-approval-release"].map((id) => container.querySelector(id));
      let releases = [], artifacts = [], approvals = [];
      const el = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
      const releaseName = (id) => releases.find((x) => x.id === id)?.title || "Release not found";
      const refresh = async () => {
        try {
          [releases, artifacts, approvals] = await Promise.all([onListRecords("releases"), onListRecords("artifacts"), onListRecords("approvals")]);
          for (const select of selects) { const prior = select.value; select.replaceChildren(el("option", "Select release")); select.options[0].value = ""; for (const x of releases) { const o = el("option", x.title); o.value = x.id; select.append(o); } if (releases.some((x) => x.id === prior)) select.value = prior; }
          releaseHost.replaceChildren(); artifactHost.replaceChildren(); approvalHost.replaceChildren();
          for (const item of releases) {
            const card = el("article", undefined, "studio-card");
            card.append(el("strong", item.title), el("p", `${item.data?.app || "App not set"} · ${item.data?.owner || "Unassigned"} · ${item.data?.target_date || "No target date"} · Source: ${item.data?.source_ref || "Not linked"} · ${item.data?.status || "draft"}`, "fine"));
            for (const [label, next] of [["Ready for approval", "pending_approval"], ["Mark released (manual)", "released"]]) { if (item.data?.status === "released") continue; const b = el("button", label, "quiet studio-mini-btn"); b.type = "button"; b.addEventListener("click", async () => { b.disabled = true; try { await onUpdateRecord(item.id, item.version, {data:{...item.data,status:next}}); await refresh(); onNotify?.("Release status recorded; no deployment was performed.", "success"); } catch (e) { onNotify?.(e.message, "error"); b.disabled = false; } }); card.append(b); }
            releaseHost.append(card);
          }
          if (!releases.length) releaseHost.append(el("p", "No release candidates.", "fine"));
          for (const item of artifacts) { const card = el("article", undefined, "studio-card"); card.append(el("strong", item.title), el("p", `${releaseName(item.data?.release_id)} · Version: ${item.data?.version || "N/A"} · Digest: ${item.data?.digest || "Not supplied"} · Location: ${item.data?.location || "Not linked"}`, "fine")); artifactHost.append(card); }
          if (!artifacts.length) artifactHost.append(el("p", "No artifact evidence.", "fine"));
          for (const item of approvals) {
            const card = el("article", undefined, "studio-card"); card.append(el("strong", item.title), el("p", `${releaseName(item.data?.release_id)} · Approver: ${item.data?.approver || "Unassigned"} · ${item.data?.status || "pending"}`, "fine"));
            if (item.data?.evidence) card.append(el("p", item.data.evidence, "fine"));
            if (item.data?.status === "pending") for (const decision of ["approved", "rejected"]) { const b = el("button", decision === "approved" ? "Approve (record only)" : "Reject", "quiet studio-mini-btn"); b.type = "button"; b.addEventListener("click", async () => { b.disabled = true; try { await onUpdateRecord(item.id, item.version, {data:{...item.data,status:decision}}); await refresh(); } catch (e) { onNotify?.(e.message, "error"); b.disabled = false; } }); card.append(b); }
            approvalHost.append(card);
          }
          if (!approvals.length) approvalHost.append(el("p", "No approval gates.", "fine"));
          status.textContent = "Records loaded. Artifact digests and approvals are operator-supplied evidence; no build, signature, scan, or deployment was verified.";
          status.className = "studio-output";
        } catch (e) { status.textContent = `Could not load Foundry records: ${e.message}`; status.className = "studio-output err"; }
      };
      const bind = (id, type, make) => container.querySelector(id)?.addEventListener("submit", async (event) => { event.preventDefault(); const form = event.currentTarget, v = new FormData(form), b = form.querySelector("button[type=submit]"); b.disabled = true; try { const r = make(v); await onCreateRecord(type, r.title, r.data); form.reset(); await refresh(); onNotify?.("Foundry record saved.", "success"); } catch (e) { onNotify?.(e.message, "error"); } finally { b.disabled = false; } });
      bind("#forge-release-form", "releases", (v) => ({title:String(v.get("title")||"").trim(),data:{app:String(v.get("app")||"").trim(),owner:String(v.get("owner")||"").trim(),source_ref:String(v.get("source_ref")||"").trim(),target_date:String(v.get("target_date")||""),status:"draft"}}));
      bind("#forge-artifact-form", "artifacts", (v) => ({title:String(v.get("title")||"").trim(),data:{release_id:String(v.get("release_id")||""),version:String(v.get("version")||"").trim(),digest:String(v.get("digest")||"").trim(),location:String(v.get("location")||"").trim()}}));
      bind("#forge-approval-form", "approvals", (v) => ({title:String(v.get("title")||"").trim(),data:{release_id:String(v.get("release_id")||""),approver:String(v.get("approver")||"").trim(),evidence:String(v.get("evidence")||"").trim(),status:"pending"}}));
      refresh();
    }
  },
  "nova-graph": {
    kicker: "DATA CATALOG · RELATIONSHIP MAP · LINEAGE REGISTER",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="atlas-catalog-title">
          <div class="studio-head">
            <div><p class="eyebrow">ATLAS · KNOWLEDGE & DATA GRAPH</p><h3 id="atlas-catalog-title">Catalog & lineage workbench</h3></div>
            <span class="badge">Persistent graph records</span>
          </div>
          <p class="fine">Catalog systems, datasets, APIs, and business entities; connect dependencies; and document data lineage between sources and destinations. This is a curated graph register, not an automatically discovered live topology.</p>
          <div class="studio-head"><h4>Entity catalog</h4><span class="badge" id="atlas-entity-count">0</span></div>
          <form id="atlas-entity-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Entity / system / dataset name" aria-label="Entity name">
            <select name="entity_type" aria-label="Entity type"><option>Application</option><option>Service</option><option>Dataset</option><option>API</option><option>Database table</option><option>Business entity</option><option>Event / queue</option><option>Other</option></select>
            <input name="owner" maxlength="120" placeholder="Owner / steward" aria-label="Owner">
            <input name="source_ref" maxlength="240" placeholder="Repository / URL / catalog reference" aria-label="Source reference">
            <textarea name="description" maxlength="1200" rows="2" placeholder="Purpose, schema, or operational context" aria-label="Description"></textarea>
            <button class="primary" type="submit">Register entity</button>
          </form>
          <div id="atlas-entity-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Relationship map</h4></div>
          <form id="atlas-relationship-form" class="studio-inline-form">
            <select name="from_id" id="atlas-rel-from" required aria-label="Source entity"><option value="">From entity</option></select>
            <select name="relation" aria-label="Relationship"><option>Depends on</option><option>Consumes</option><option>Produces</option><option>Owns</option><option>References</option><option>Supports</option><option>Blocks</option></select>
            <select name="to_id" id="atlas-rel-to" required aria-label="Target entity"><option value="">To entity</option></select>
            <input name="rationale" maxlength="500" placeholder="Relationship rationale" aria-label="Rationale">
            <button class="quiet" type="submit">Connect entities</button>
          </form>
          <div id="atlas-relationship-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Data lineage register</h4></div>
          <form id="atlas-lineage-form" class="studio-inline-form">
            <select name="source_id" id="atlas-lineage-source" required aria-label="Source entity"><option value="">Source dataset / system</option></select>
            <select name="destination_id" id="atlas-lineage-destination" required aria-label="Destination entity"><option value="">Destination dataset / system</option></select>
            <input name="title" maxlength="160" required placeholder="Pipeline / transformation name" aria-label="Pipeline name">
            <input name="owner" maxlength="120" placeholder="Pipeline owner" aria-label="Pipeline owner">
            <textarea name="transformation" maxlength="1200" rows="2" placeholder="Transformation, schedule, and evidence reference" aria-label="Transformation details"></textarea>
            <button class="quiet" type="submit">Record lineage</button>
          </form>
          <div id="atlas-lineage-list" class="studio-pills"></div>
          <div id="atlas-record-status" class="studio-output" aria-live="polite">Loading catalog and graph records…</div>
          <p class="fine">Relationships and lineage are manually curated assertions. Atlas does not scan repositories, query databases, inspect network traffic, or validate data transformations.</p>
        </section>`;
      const status = container.querySelector("#atlas-record-status");
      const entityHost = container.querySelector("#atlas-entity-list");
      const relationshipHost = container.querySelector("#atlas-relationship-list");
      const lineageHost = container.querySelector("#atlas-lineage-list");
      const count = container.querySelector("#atlas-entity-count");
      const selects = ["#atlas-rel-from", "#atlas-rel-to", "#atlas-lineage-source", "#atlas-lineage-destination"].map((id) => container.querySelector(id));
      let entities = [], relationships = [], lineage = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const entityName = (id) => entities.find((item) => item.id === id)?.title || "Entity not found";
      const refresh = async () => {
        status.textContent = "Loading entities, relationships, and lineage…";
        try {
          [entities, relationships, lineage] = await Promise.all([
            onListRecords("entities"), onListRecords("relationships"), onListRecords("lineage")
          ]);
          count.textContent = String(entities.length);
          entityHost.replaceChildren(); relationshipHost.replaceChildren(); lineageHost.replaceChildren();
          for (const select of selects) {
            const prior = select.value;
            const placeholder = select.id.includes("lineage") ? "Select entity" : "Select entity";
            select.replaceChildren(node("option", placeholder)); select.options[0].value = "";
            for (const entity of entities) { const option = node("option", entity.title); option.value = entity.id; select.append(option); }
            if (entities.some((item) => item.id === prior)) select.value = prior;
          }
          for (const entity of entities) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", entity.title), node("p", `${entity.data?.entity_type || "Unclassified"} · Owner: ${entity.data?.owner || "Unassigned"} · Source: ${entity.data?.source_ref || "Not linked"} · ${entity.data?.description || "No description"}`, "fine"));
            entityHost.append(card);
          }
          if (!entities.length) entityHost.append(node("p", "No entities cataloged yet.", "fine"));
          for (const item of relationships) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", `${entityName(item.data?.from_id)} → ${item.data?.relation || "relates to"} → ${entityName(item.data?.to_id)}`), node("p", `${item.data?.rationale || "No rationale recorded"} · ${item.data?.status || "active"}`, "fine"));
            if (item.data?.status !== "inactive") {
              const disable = node("button", "Mark inactive", "quiet studio-mini-btn"); disable.type = "button";
              disable.addEventListener("click", async () => { disable.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "inactive", updated_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update relationship: ${error.message}`, "error"); disable.disabled = false; } });
              card.append(disable);
            }
            relationshipHost.append(card);
          }
          if (!relationships.length) relationshipHost.append(node("p", "No relationships mapped.", "fine"));
          for (const item of lineage) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${entityName(item.data?.source_id)} → ${entityName(item.data?.destination_id)} · Owner: ${item.data?.owner || "Unassigned"} · ${item.data?.transformation || "No transformation notes"} · Status: ${item.data?.status || "documented"}`, "fine"));
            if (item.data?.status !== "retired") {
              const retire = node("button", "Retire lineage record", "quiet studio-mini-btn"); retire.type = "button";
              retire.addEventListener("click", async () => { retire.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "retired", retired_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update lineage: ${error.message}`, "error"); retire.disabled = false; } });
              card.append(retire);
            }
            lineageHost.append(card);
          }
          if (!lineage.length) lineageHost.append(node("p", "No data lineage documented.", "fine"));
          status.textContent = "Catalog loaded. Relationships and lineage reflect operator-entered records, not automatically discovered or independently validated connections.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Atlas records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Atlas graph record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#atlas-entity-form", "entities", (v) => ({ title: String(v.get("title") || "").trim(), data: { entity_type: String(v.get("entity_type") || "Other"), owner: String(v.get("owner") || "").trim(), source_ref: String(v.get("source_ref") || "").trim(), description: String(v.get("description") || "").trim() } }));
      bindCreate("#atlas-relationship-form", "relationships", (v) => ({ title: `${String(v.get("from_id") || "")} → ${String(v.get("to_id") || "")}`, data: { from_id: String(v.get("from_id") || ""), to_id: String(v.get("to_id") || ""), relation: String(v.get("relation") || "References"), rationale: String(v.get("rationale") || "").trim(), status: "active" } }));
      bindCreate("#atlas-lineage-form", "lineage", (v) => ({ title: String(v.get("title") || "").trim(), data: { source_id: String(v.get("source_id") || ""), destination_id: String(v.get("destination_id") || ""), owner: String(v.get("owner") || "").trim(), transformation: String(v.get("transformation") || "").trim(), status: "documented" } }));
      refresh();
    }
  },
  "nova-identity": {
    kicker: "ACCESS REQUESTS · PERIODIC REVIEWS · EXCEPTION GOVERNANCE",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="persona-access-title">
          <div class="studio-head">
            <div><p class="eyebrow">PERSONA · IDENTITY GOVERNANCE</p><h3 id="persona-access-title">Access governance desk</h3></div>
            <span class="badge">Persistent control records</span>
          </div>
          <p class="fine">Coordinate access requests, periodic entitlement reviews, and time-bounded exceptions. Store only account references and access metadata—never passwords, tokens, recovery codes, or private keys.</p>
          <div class="studio-head"><h4>Access request queue</h4><span class="badge" id="persona-request-count">0</span></div>
          <form id="persona-request-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Request title / account reference" aria-label="Request title">
            <input name="system" maxlength="120" required placeholder="Application / system" aria-label="System">
            <input name="requested_role" maxlength="120" required placeholder="Requested role / permission" aria-label="Requested role">
            <input name="requester" maxlength="120" placeholder="Requester / sponsor" aria-label="Requester">
            <input name="expires_on" type="date" aria-label="Requested end date">
            <textarea name="justification" maxlength="1200" rows="2" placeholder="Business justification" aria-label="Business justification"></textarea>
            <button class="primary" type="submit">Submit access request</button>
          </form>
          <div id="persona-request-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Periodic access reviews</h4></div>
          <form id="persona-review-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Review / account or group" aria-label="Review title">
            <input name="reviewer" maxlength="120" required placeholder="Reviewer" aria-label="Reviewer">
            <input name="system" maxlength="120" placeholder="Application / system" aria-label="Review system">
            <input name="reviewed_on" type="date" aria-label="Review date">
            <select name="decision" aria-label="Review decision"><option>Pending</option><option>Retain</option><option>Modify</option><option>Revoke</option></select>
            <input name="evidence_ref" maxlength="240" placeholder="Evidence / ticket reference" aria-label="Evidence reference">
            <button class="quiet" type="submit">Record access review</button>
          </form>
          <div id="persona-review-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Time-bounded access exceptions</h4></div>
          <form id="persona-exception-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Exception / account reference" aria-label="Exception title">
            <input name="system" maxlength="120" required placeholder="Application / system" aria-label="Exception system">
            <input name="risk" maxlength="300" required placeholder="Risk accepted" aria-label="Risk">
            <input name="expires_on" type="date" required aria-label="Exception expiry">
            <input name="approver" maxlength="120" placeholder="Approver" aria-label="Approver">
            <textarea name="controls" maxlength="1200" rows="2" placeholder="Compensating controls / monitoring" aria-label="Compensating controls"></textarea>
            <button class="quiet" type="submit">Register exception</button>
          </form>
          <div id="persona-exception-list" class="studio-pills"></div>
          <div id="persona-record-status" class="studio-output" aria-live="polite">Loading identity governance records…</div>
          <p class="fine">Approvals and review decisions are recorded attestations only. Persona does not provision, change, or revoke access in connected systems; integrate an identity provider before representing actions as executed.</p>
        </section>`;
      const status = container.querySelector("#persona-record-status");
      const requestHost = container.querySelector("#persona-request-list");
      const reviewHost = container.querySelector("#persona-review-list");
      const exceptionHost = container.querySelector("#persona-exception-list");
      const count = container.querySelector("#persona-request-count");
      let requests = [], reviews = [], exceptions = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const refresh = async () => {
        status.textContent = "Loading access requests, reviews, and exceptions…";
        try {
          [requests, reviews, exceptions] = await Promise.all([
            onListRecords("access_requests"), onListRecords("access_reviews"), onListRecords("exceptions")
          ]);
          count.textContent = String(requests.filter((item) => item.data?.status === "pending").length);
          requestHost.replaceChildren(); reviewHost.replaceChildren(); exceptionHost.replaceChildren();
          for (const item of requests) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.system || "System not set"} · Role: ${item.data?.requested_role || "Unspecified"} · Requester: ${item.data?.requester || "Unassigned"} · Expires: ${item.data?.expires_on || "Not set"} · Status: ${item.data?.status || "pending"} · ${item.data?.justification || "No justification"}`, "fine"));
            if (item.data?.status === "pending") {
              for (const decision of ["Approved", "Rejected"]) {
                const btn = node("button", decision, "quiet studio-mini-btn"); btn.type = "button";
                btn.addEventListener("click", async () => { btn.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: decision.toLowerCase(), decided_at: new Date().toISOString() } }); await refresh(); onNotify?.(`Request marked ${decision.toLowerCase()} in Persona; no system access was changed.`, "success"); } catch (error) { onNotify?.(`Could not update request: ${error.message}`, "error"); btn.disabled = false; } });
                card.append(btn);
              }
            }
            requestHost.append(card);
          }
          if (!requests.length) requestHost.append(node("p", "No access requests recorded.", "fine"));
          for (const item of reviews) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.system || "System not set"} · Reviewer: ${item.data?.reviewer || "Unassigned"} · Reviewed: ${item.data?.reviewed_on || "Date not set"} · Decision: ${item.data?.decision || "Pending"} · Evidence: ${item.data?.evidence_ref || "Not linked"}`, "fine"));
            if (item.data?.decision === "Pending") {
              for (const decision of ["Retain", "Modify", "Revoke"]) {
                const btn = node("button", decision, "quiet studio-mini-btn"); btn.type = "button";
                btn.addEventListener("click", async () => { btn.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, decision, decided_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update review: ${error.message}`, "error"); btn.disabled = false; } });
                card.append(btn);
              }
            }
            reviewHost.append(card);
          }
          if (!reviews.length) reviewHost.append(node("p", "No periodic reviews recorded.", "fine"));
          for (const item of exceptions) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.system || "System not set"} · Risk: ${item.data?.risk || "Not stated"} · Approver: ${item.data?.approver || "Unassigned"} · Expires: ${item.data?.expires_on || "Not set"} · Status: ${item.data?.status || "active"} · Controls: ${item.data?.controls || "None recorded"}`, "fine"));
            if (item.data?.status === "active") {
              const close = node("button", "Close exception (manual)", "quiet studio-mini-btn"); close.type = "button";
              close.addEventListener("click", async () => { close.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "closed", closed_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not close exception: ${error.message}`, "error"); close.disabled = false; } });
              card.append(close);
            }
            exceptionHost.append(card);
          }
          if (!exceptions.length) exceptionHost.append(node("p", "No access exceptions recorded.", "fine"));
          status.textContent = "Identity governance records loaded. Decisions are manual attestations; no accounts or permissions were provisioned or changed.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Persona records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Persona governance record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#persona-request-form", "access_requests", (v) => ({ title: String(v.get("title") || "").trim(), data: { system: String(v.get("system") || "").trim(), requested_role: String(v.get("requested_role") || "").trim(), requester: String(v.get("requester") || "").trim(), expires_on: String(v.get("expires_on") || ""), justification: String(v.get("justification") || "").trim(), status: "pending" } }));
      bindCreate("#persona-review-form", "access_reviews", (v) => ({ title: String(v.get("title") || "").trim(), data: { reviewer: String(v.get("reviewer") || "").trim(), system: String(v.get("system") || "").trim(), reviewed_on: String(v.get("reviewed_on") || ""), decision: String(v.get("decision") || "Pending"), evidence_ref: String(v.get("evidence_ref") || "").trim() } }));
      bindCreate("#persona-exception-form", "exceptions", (v) => ({ title: String(v.get("title") || "").trim(), data: { system: String(v.get("system") || "").trim(), risk: String(v.get("risk") || "").trim(), expires_on: String(v.get("expires_on") || ""), approver: String(v.get("approver") || "").trim(), controls: String(v.get("controls") || "").trim(), status: "active" } }));
      refresh();
    }
  },
  "bidworld-nexus": {
    kicker: "OPPORTUNITY QUALIFICATION · BID REVIEWS · WIN/LOSS INTELLIGENCE",
    fields: [
      { name: "bid_stage", label: "Bid Stage", type: "select", options: ["Discovered", "Qualified", "In Review", "Submitted", "Won", "Lost", "No Bid"] },
      { name: "bid_value", label: "Estimated Value ($)", type: "text", placeholder: "25000" }
    ],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="bidworld-pipeline-title">
          <div class="studio-head">
            <div><p class="eyebrow">BIDWORLD · COMMERCIAL PIPELINE</p><h3 id="bidworld-pipeline-title">Opportunity command desk</h3></div>
            <span class="badge">Persistent records</span>
          </div>
          <p class="fine">Qualify opportunities, manage bid decisions, and capture outcomes. Recording a submission does not transmit a bid to a procurement portal.</p>
          <form id="bidworld-opportunity-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Opportunity / solicitation title" aria-label="Opportunity title">
            <input name="buyer" maxlength="160" required placeholder="Buyer / contracting organization" aria-label="Buyer">
            <input name="value" type="number" min="0" max="100000000000" step="0.01" placeholder="Estimated contract value ($)" aria-label="Estimated value">
            <input name="deadline" type="date" aria-label="Submission deadline">
            <input name="source_url" type="url" maxlength="1000" placeholder="https://procurement.example/solicitation" aria-label="Solicitation source URL">
            <button class="primary" type="submit">Add opportunity</button>
          </form>
          <div id="bidworld-record-status" class="studio-output" aria-live="polite">Loading opportunities…</div>
          <div class="studio-head"><h4>Pipeline</h4><span class="badge" id="bidworld-opportunity-count">0</span></div>
          <div id="bidworld-opportunity-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Bid / no-bid review</h4></div>
          <form id="bidworld-review-form" class="studio-inline-form">
            <select name="opportunity_id" id="bidworld-review-select" required aria-label="Opportunity"><option value="">Select opportunity</option></select>
            <select name="decision" aria-label="Bid decision"><option>Pending</option><option>Bid</option><option>No Bid</option></select>
            <input name="owner" maxlength="100" placeholder="Decision owner" aria-label="Decision owner">
            <textarea name="rationale" maxlength="3000" rows="3" required placeholder="Capacity, fit, margin, compliance, and delivery rationale" aria-label="Decision rationale"></textarea>
            <button class="quiet" type="submit">Save bid review</button>
          </form>
          <div id="bidworld-review-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Win / loss outcomes</h4></div>
          <form id="bidworld-outcome-form" class="studio-inline-form">
            <select name="opportunity_id" id="bidworld-outcome-select" required aria-label="Opportunity"><option value="">Select opportunity</option></select>
            <select name="result" aria-label="Outcome"><option>Won</option><option>Lost</option><option>Cancelled</option><option>Withdrawn</option></select>
            <input name="actual_value" type="number" min="0" max="100000000000" step="0.01" placeholder="Award value ($)" aria-label="Award value">
            <textarea name="notes" maxlength="3000" rows="2" placeholder="Lessons learned / debrief notes" aria-label="Outcome notes"></textarea>
            <button class="quiet" type="submit">Record outcome</button>
          </form>
          <div id="bidworld-outcome-list" class="studio-pills"></div>
        </section>`;
      const status = container.querySelector("#bidworld-record-status");
      const opportunityHost = container.querySelector("#bidworld-opportunity-list");
      const reviewHost = container.querySelector("#bidworld-review-list");
      const outcomeHost = container.querySelector("#bidworld-outcome-list");
      const reviewSelect = container.querySelector("#bidworld-review-select");
      const outcomeSelect = container.querySelector("#bidworld-outcome-select");
      const count = container.querySelector("#bidworld-opportunity-count");
      let opportunities = [], reviews = [], outcomes = [];
      const node = (tag, value, className) => {
        const el = document.createElement(tag);
        if (value !== undefined) el.textContent = value;
        if (className) el.className = className;
        return el;
      };
      const refresh = async () => {
        status.textContent = "Loading pipeline, bid reviews, and outcomes…";
        try {
          [opportunities, reviews, outcomes] = await Promise.all([
            onListRecords("opportunities"), onListRecords("bid_reviews"), onListRecords("outcomes")
          ]);
          count.textContent = String(opportunities.length);
          opportunityHost.replaceChildren(); reviewHost.replaceChildren(); outcomeHost.replaceChildren();
          for (const select of [reviewSelect, outcomeSelect]) {
            select.replaceChildren(node("option", "Select opportunity")); select.firstChild.value = "";
            for (const item of opportunities) {
              const option = node("option", item.title); option.value = item.id; select.append(option);
            }
          }
          for (const item of opportunities) {
            const card = node("article", undefined, "studio-card");
            const value = Number(item.data?.estimated_value || 0);
            card.append(
              node("strong", item.title),
              node("p", `${item.data?.buyer || "Buyer unspecified"} · ${item.data?.stage || "Discovered"} · ${item.data?.deadline || "No deadline"}`, "fine"),
              node("p", `Estimated value: ${value.toLocaleString("en-US", { style: "currency", currency: "USD" })}`, "fine")
            );
            if (item.data?.source_url) {
              const link = node("a", "Open solicitation source");
              link.href = item.data.source_url; link.target = "_blank"; link.rel = "noopener noreferrer";
              card.append(link);
            }
            const stages = ["Discovered", "Qualified", "In Review", "Submitted", "Won", "Lost", "No Bid"];
            const next = node("select");
            next.setAttribute("aria-label", `Stage for ${item.title}`);
            for (const stage of stages) { const option = node("option", stage); option.value = stage; next.append(option); }
            next.value = item.data?.stage || "Discovered";
            next.addEventListener("change", async () => {
              next.disabled = true;
              try {
                await onUpdateRecord(item.id, item.version, { data: { ...item.data, stage: next.value } });
                await refresh(); onNotify?.("Opportunity stage updated.", "success");
              } catch (error) { onNotify?.(`Could not update stage: ${error.message}`, "error"); next.disabled = false; }
            });
            card.append(next); opportunityHost.append(card);
          }
          if (!opportunities.length) opportunityHost.append(node("p", "No opportunities yet. Add the first solicitation above.", "fine"));
          for (const item of reviews) reviewHost.append(node("article", `${item.title} · ${item.data?.decision || "Pending"} · Owner: ${item.data?.owner || "Unassigned"} · ${item.data?.rationale || ""}`, "studio-card"));
          if (!reviews.length) reviewHost.append(node("p", "No bid/no-bid reviews recorded.", "fine"));
          for (const item of outcomes) outcomeHost.append(node("article", `${item.title} · ${item.data?.result || "Unspecified"} · Award value: ${item.data?.actual_value ?? "Not recorded"} · ${item.data?.notes || ""}`, "studio-card"));
          if (!outcomes.length) outcomeHost.append(node("p", "No outcomes recorded.", "fine"));
          status.textContent = "Pipeline records loaded. Stage and outcome changes are operator-entered, not procurement portal confirmations.";
        } catch (error) {
          status.textContent = `Could not load BidWorld records: ${error.message}. Check your connection and retry.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button";
          retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      container.querySelector("#bidworld-opportunity-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const rawValue = String(values.get("value") || "");
        const amount = rawValue === "" ? 0 : Number(rawValue);
        if (!Number.isFinite(amount) || amount < 0 || amount > 100000000000) { onNotify?.("Enter a valid non-negative estimated value.", "error"); return; }
        const source = String(values.get("source_url") || "").trim();
        if (source) {
          try { const url = new URL(source); if (url.protocol !== "https:" || url.username || url.password) throw new Error(); }
          catch { onNotify?.("Solicitation source must be a valid HTTPS URL without embedded credentials.", "error"); return; }
        }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("opportunities", String(values.get("title") || "").trim(), {
            buyer: String(values.get("buyer") || "").trim(), estimated_value: amount,
            deadline: String(values.get("deadline") || ""), source_url: source,
            stage: "Discovered", created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Opportunity saved to BidWorld.", "success");
        } catch (error) { onNotify?.(`Could not save opportunity: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#bidworld-review-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const opportunity = opportunities.find((item) => item.id === String(values.get("opportunity_id") || ""));
        if (!opportunity) { onNotify?.("Select a saved opportunity.", "error"); return; }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("bid_reviews", `Bid review: ${opportunity.title}`, {
            opportunity_id: opportunity.id, decision: String(values.get("decision") || "Pending"),
            owner: String(values.get("owner") || "").trim(), rationale: String(values.get("rationale") || "").trim(),
            created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Bid/no-bid review saved.", "success");
        } catch (error) { onNotify?.(`Could not save review: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#bidworld-outcome-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const opportunity = opportunities.find((item) => item.id === String(values.get("opportunity_id") || ""));
        if (!opportunity) { onNotify?.("Select a saved opportunity.", "error"); return; }
        const raw = String(values.get("actual_value") || "");
        const actual = raw === "" ? null : Number(raw);
        if (actual !== null && (!Number.isFinite(actual) || actual < 0 || actual > 100000000000)) { onNotify?.("Enter a valid award value.", "error"); return; }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("outcomes", `Outcome: ${opportunity.title}`, {
            opportunity_id: opportunity.id, result: String(values.get("result") || "Won"),
            actual_value: actual, notes: String(values.get("notes") || "").trim(),
            recorded_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Opportunity outcome recorded. Verify awards against official buyer records.", "success");
        } catch (error) { onNotify?.(`Could not save outcome: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      refresh();
    }
  },
  "nova-iq": {
    kicker: "SOURCE REGISTER · EVIDENCE SYNTHESIS · DECISION INTELLIGENCE",
    fields: [
      { name: "source_ref", label: "Source / Citation", type: "text", placeholder: "https://example.com/report" },
      { name: "brief_status", label: "Synthesis State", type: "select", options: ["Draft", "Reviewed", "Archived"] }
    ],
    renderExtra(container, { onListRecords, onCreateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="prism-evidence-title">
          <div class="studio-head">
            <div><p class="eyebrow">PRISM · EVIDENCE & DECISION INTELLIGENCE</p><h3 id="prism-evidence-title">Research and decision workspace</h3></div>
            <span class="badge">Persistent records</span>
          </div>
          <p class="fine">Maintain traceable sources, synthesize claims, and document decisions and scenarios. Sources and assessments are user-entered; Prism does not independently verify source accuracy or fetch live research in this workspace.</p>
          <div class="studio-head"><h4>Source register</h4></div>
          <form id="prism-source-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Source title" aria-label="Source title">
            <input name="publisher" maxlength="160" placeholder="Publisher / organization" aria-label="Publisher">
            <input name="url" type="url" maxlength="1000" required placeholder="https://source.example/report" aria-label="Source URL">
            <input name="published_at" type="date" aria-label="Publication date">
            <select name="reliability" aria-label="Source assessment"><option>Unassessed</option><option>High</option><option>Medium</option><option>Low</option></select>
            <textarea name="notes" maxlength="4000" rows="3" placeholder="Relevant evidence, limitations, and context" aria-label="Source notes"></textarea>
            <button class="primary" type="submit">Add source</button>
          </form>
          <div id="prism-source-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Evidence synthesis</h4></div>
          <form id="prism-synthesis-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Claim / research question" aria-label="Claim or research question">
            <select name="source_id" id="prism-source-select" required aria-label="Supporting source"><option value="">Select source</option></select>
            <select name="assessment" aria-label="Evidence assessment"><option>Supports</option><option>Contradicts</option><option>Context only</option><option>Insufficient</option></select>
            <select name="confidence" aria-label="Confidence"><option>Low</option><option>Medium</option><option>High</option></select>
            <textarea name="summary" maxlength="4000" rows="3" required placeholder="What does the source establish, and what does it not establish?" aria-label="Evidence summary"></textarea>
            <button class="quiet" type="submit">Save synthesis</button>
          </form>
          <div id="prism-synthesis-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Decision log</h4></div>
          <form id="prism-decision-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Decision statement" aria-label="Decision statement">
            <select name="confidence" aria-label="Decision confidence"><option>Low</option><option>Medium</option><option>High</option></select>
            <input name="owner" maxlength="100" placeholder="Decision owner" aria-label="Decision owner">
            <input name="review_date" type="date" aria-label="Review date">
            <textarea name="rationale" maxlength="4000" rows="3" required placeholder="Evidence, assumptions, alternatives, and rationale" aria-label="Decision rationale"></textarea>
            <button class="quiet" type="submit">Record decision</button>
          </form>
          <div id="prism-decision-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Scenario register</h4></div>
          <form id="prism-scenario-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Scenario name" aria-label="Scenario name">
            <select name="outlook" aria-label="Scenario outlook"><option>Base</option><option>Upside</option><option>Downside</option></select>
            <textarea name="assumptions" maxlength="4000" rows="3" required placeholder="Explicit assumptions, triggers, and possible consequences" aria-label="Scenario assumptions"></textarea>
            <button class="quiet" type="submit">Save scenario</button>
          </form>
          <div id="prism-scenario-list" class="studio-pills"></div>
          <div id="prism-record-status" class="studio-output" aria-live="polite">Loading research records…</div>
        </section>`;
      const sourceHost = container.querySelector("#prism-source-list");
      const synthesisHost = container.querySelector("#prism-synthesis-list");
      const decisionHost = container.querySelector("#prism-decision-list");
      const scenarioHost = container.querySelector("#prism-scenario-list");
      const sourceSelect = container.querySelector("#prism-source-select");
      const status = container.querySelector("#prism-record-status");
      let sources = [], syntheses = [], decisions = [], scenarios = [];
      const node = (tag, value, className) => {
        const el = document.createElement(tag);
        if (value !== undefined) el.textContent = value;
        if (className) el.className = className;
        return el;
      };
      const refresh = async () => {
        status.textContent = "Loading sources, syntheses, decisions, and scenarios…";
        try {
          [sources, syntheses, decisions, scenarios] = await Promise.all([
            onListRecords("sources"), onListRecords("syntheses"),
            onListRecords("decisions"), onListRecords("scenarios")
          ]);
          sourceHost.replaceChildren(); synthesisHost.replaceChildren(); decisionHost.replaceChildren(); scenarioHost.replaceChildren();
          sourceSelect.replaceChildren(node("option", "Select source")); sourceSelect.firstChild.value = "";
          for (const item of sources) {
            const option = node("option", item.title); option.value = item.id; sourceSelect.append(option);
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.publisher || "Publisher unspecified"} · ${item.data?.published_at || "Date unknown"} · ${item.data?.reliability || "Unassessed"}`, "fine"));
            card.append(node("p", item.data?.notes || "No evidence notes.", "fine"));
            const link = node("a", "Open source");
            link.href = item.data.url; link.target = "_blank"; link.rel = "noopener noreferrer"; card.append(link);
            sourceHost.append(card);
          }
          if (!sources.length) sourceHost.append(node("p", "No sources recorded.", "fine"));
          for (const item of syntheses) synthesisHost.append(node("article", `${item.title} · ${item.data?.assessment || "Unassessed"} · Confidence: ${item.data?.confidence || "Unknown"} · ${item.data?.summary || ""}`, "studio-card"));
          if (!syntheses.length) synthesisHost.append(node("p", "No evidence syntheses recorded.", "fine"));
          for (const item of decisions) decisionHost.append(node("article", `${item.title} · Confidence: ${item.data?.confidence || "Unknown"} · Owner: ${item.data?.owner || "Unassigned"} · Review: ${item.data?.review_date || "Not scheduled"} · ${item.data?.rationale || ""}`, "studio-card"));
          if (!decisions.length) decisionHost.append(node("p", "No decisions recorded.", "fine"));
          for (const item of scenarios) scenarioHost.append(node("article", `${item.title} · ${item.data?.outlook || "Unclassified"} · ${item.data?.assumptions || ""}`, "studio-card"));
          if (!scenarios.length) scenarioHost.append(node("p", "No scenarios recorded.", "fine"));
          status.textContent = "Research records loaded. Source accuracy and confidence assessments require human review.";
        } catch (error) {
          status.textContent = `Could not load Prism records: ${error.message}. Check your connection and retry.`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button";
          retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      container.querySelector("#prism-source-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        let url;
        try { url = new URL(String(values.get("url") || "")); if (url.protocol !== "https:" || url.username || url.password) throw new Error(); }
        catch { onNotify?.("Source must be a valid HTTPS URL without embedded credentials.", "error"); return; }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("sources", String(values.get("title") || "").trim(), {
            publisher: String(values.get("publisher") || "").trim(), url: url.toString(),
            published_at: String(values.get("published_at") || ""),
            reliability: String(values.get("reliability") || "Unassessed"),
            notes: String(values.get("notes") || "").trim(), source_entered_by_user: true,
            created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Source added to Prism's register.", "success");
        } catch (error) { onNotify?.(`Could not save source: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#prism-synthesis-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const source = sources.find((item) => item.id === String(values.get("source_id") || ""));
        if (!source) { onNotify?.("Select a saved source.", "error"); return; }
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("syntheses", String(values.get("title") || "").trim(), {
            source_id: source.id, assessment: String(values.get("assessment") || "Insufficient"),
            confidence: String(values.get("confidence") || "Low"),
            summary: String(values.get("summary") || "").trim(), created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Evidence synthesis saved.", "success");
        } catch (error) { onNotify?.(`Could not save synthesis: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#prism-decision-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("decisions", String(values.get("title") || "").trim(), {
            confidence: String(values.get("confidence") || "Low"), owner: String(values.get("owner") || "").trim(),
            review_date: String(values.get("review_date") || ""), rationale: String(values.get("rationale") || "").trim(),
            created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Decision recorded with its stated rationale.", "success");
        } catch (error) { onNotify?.(`Could not save decision: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      container.querySelector("#prism-scenario-form")?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try {
          await onCreateRecord("scenarios", String(values.get("title") || "").trim(), {
            outlook: String(values.get("outlook") || "Base"),
            assumptions: String(values.get("assumptions") || "").trim(), created_at: new Date().toISOString()
          });
          form.reset(); await refresh(); onNotify?.("Scenario saved with explicit assumptions.", "success");
        } catch (error) { onNotify?.(`Could not save scenario: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      refresh();
    }
  },
  "nova-vault": {
    kicker: "ASSET LIFECYCLE · CUSTODY REVIEWS · DISPOSAL CONTROLS",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="obsidian-governance-title">
          <div class="studio-head">
            <div><p class="eyebrow">OBSIDIAN · ASSET GOVERNANCE</p><h3 id="obsidian-governance-title">Asset custody & lifecycle desk</h3></div>
            <span class="badge">Persistent inventory</span>
          </div>
          <p class="fine">Maintain an asset register, assign custody, document periodic checks, and track disposal approvals. This is an operational register—not encrypted secrets storage, device management, or automated access provisioning.</p>
          <div class="studio-head"><h4>Asset register</h4><span class="badge" id="obsidian-asset-count">0</span></div>
          <form id="obsidian-asset-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Asset name / identifier" aria-label="Asset name">
            <input name="asset_tag" maxlength="100" required placeholder="Asset tag / license ID" aria-label="Asset tag">
            <select name="asset_type" aria-label="Asset type"><option>Hardware</option><option>Software license</option><option>Cloud resource</option><option>Other</option></select>
            <input name="custodian" maxlength="120" placeholder="Assigned custodian" aria-label="Custodian">
            <input name="location" maxlength="160" placeholder="Location / team" aria-label="Location">
            <input name="renewal_date" type="date" aria-label="Renewal / warranty date">
            <button class="primary" type="submit">Register asset</button>
          </form>
          <div id="obsidian-asset-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Custody & control checks</h4></div>
          <form id="obsidian-check-form" class="studio-inline-form">
            <select name="asset_id" id="obsidian-check-asset" required aria-label="Asset"><option value="">Select asset</option></select>
            <input name="reviewer" maxlength="120" required placeholder="Reviewer" aria-label="Reviewer">
            <input name="checked_on" type="date" aria-label="Check date">
            <select name="result" aria-label="Check result"><option>Confirmed</option><option>Needs follow-up</option><option>Not located</option></select>
            <textarea name="notes" maxlength="2000" rows="2" placeholder="Evidence reference / follow-up notes (no secrets)" aria-label="Check notes"></textarea>
            <button class="quiet" type="submit">Record custody check</button>
          </form>
          <div id="obsidian-check-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Retirement & disposal requests</h4></div>
          <form id="obsidian-disposal-form" class="studio-inline-form">
            <select name="asset_id" id="obsidian-disposal-asset" required aria-label="Asset"><option value="">Select asset</option></select>
            <input name="requested_by" maxlength="120" required placeholder="Requested by" aria-label="Requested by">
            <input name="reason" maxlength="500" required placeholder="Business reason" aria-label="Disposal reason">
            <select name="approval" aria-label="Approval state"><option>Pending</option><option>Approved</option><option>Rejected</option></select>
            <button class="quiet" type="submit">Create disposal request</button>
          </form>
          <div id="obsidian-disposal-list" class="studio-pills"></div>
          <div id="obsidian-record-status" class="studio-output" aria-live="polite">Loading asset governance records…</div>
          <div class="studio-card warn-card"><strong>Security boundary</strong><p class="fine">Never enter passwords, API keys, recovery phrases, private keys, access tokens, or other credentials. Approval records do not erase data or physically dispose of equipment.</p></div>
        </section>`;
      const status = container.querySelector("#obsidian-record-status");
      const assetHost = container.querySelector("#obsidian-asset-list");
      const checkHost = container.querySelector("#obsidian-check-list");
      const disposalHost = container.querySelector("#obsidian-disposal-list");
      const count = container.querySelector("#obsidian-asset-count");
      const checkSelect = container.querySelector("#obsidian-check-asset");
      const disposalSelect = container.querySelector("#obsidian-disposal-asset");
      let assets = [], checks = [], disposals = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const refresh = async () => {
        status.textContent = "Loading asset, custody, and disposal records…";
        try {
          [assets, checks, disposals] = await Promise.all([
            onListRecords("assets"), onListRecords("custody_reviews"), onListRecords("disposals")
          ]);
          count.textContent = String(assets.length);
          assetHost.replaceChildren(); checkHost.replaceChildren(); disposalHost.replaceChildren();
          for (const select of [checkSelect, disposalSelect]) {
            const prior = select.value; select.replaceChildren(node("option", "Select asset")); select.options[0].value = "";
            for (const asset of assets) { const opt = node("option", `${asset.title} · ${asset.data?.asset_tag || "untagged"}`); opt.value = asset.id; select.append(opt); }
            if (assets.some((a) => a.id === prior)) select.value = prior;
          }
          for (const asset of assets) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", asset.title), node("p", `${asset.data?.asset_tag || "No tag"} · ${asset.data?.asset_type || "Unspecified"} · Custodian: ${asset.data?.custodian || "Unassigned"} · ${asset.data?.location || "Location not set"} · Renewal: ${asset.data?.renewal_date || "not set"} · ${asset.data?.lifecycle || "active"}`, "fine"));
            if (asset.data?.lifecycle !== "retired") {
              const retire = node("button", "Mark retired (manual)", "quiet studio-mini-btn"); retire.type = "button";
              retire.addEventListener("click", async () => {
                retire.disabled = true;
                try { await onUpdateRecord(asset.id, asset.version, { data: { ...asset.data, lifecycle: "retired", retired_at: new Date().toISOString() } }); await refresh(); onNotify?.("Asset lifecycle updated; physical disposal is not performed.", "success"); }
                catch (error) { onNotify?.(`Could not update asset: ${error.message}`, "error"); retire.disabled = false; }
              });
              card.append(retire);
            }
            assetHost.append(card);
          }
          if (!assets.length) assetHost.append(node("p", "No assets registered yet.", "fine"));
          for (const item of checks) checkHost.append(node("article", `${item.title} · ${item.data?.result || "Unspecified"} · Reviewer: ${item.data?.reviewer || "unknown"} · ${item.data?.checked_on || "date not set"} · ${item.data?.notes || ""}`, "studio-card"));
          if (!checks.length) checkHost.append(node("p", "No custody checks recorded.", "fine"));
          for (const item of disposals) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${item.data?.reason || ""} · Requested by ${item.data?.requested_by || "unknown"} · Approval: ${item.data?.approval || "Pending"}`, "fine"));
            if (item.data?.approval === "Pending") {
              for (const decision of ["Approved", "Rejected"]) {
                const btn = node("button", decision, "quiet studio-mini-btn"); btn.type = "button";
                btn.addEventListener("click", async () => {
                  btn.disabled = true;
                  try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, approval: decision, decided_at: new Date().toISOString() } }); await refresh(); }
                  catch (error) { onNotify?.(`Could not update request: ${error.message}`, "error"); btn.disabled = false; }
                });
                card.append(btn);
              }
            }
            disposalHost.append(card);
          }
          if (!disposals.length) disposalHost.append(node("p", "No disposal requests recorded.", "fine"));
          status.textContent = "Records loaded. Custody checks and approvals are operator-entered; no device, account, or storage actions were executed.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Obsidian records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Obsidian record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#obsidian-asset-form", "assets", (v) => ({ title: String(v.get("title") || "").trim(), data: { asset_tag: String(v.get("asset_tag") || "").trim(), asset_type: String(v.get("asset_type") || "Other"), custodian: String(v.get("custodian") || "").trim(), location: String(v.get("location") || "").trim(), renewal_date: String(v.get("renewal_date") || ""), lifecycle: "active" } }));
      bindCreate("#obsidian-check-form", "custody_reviews", (v) => ({ title: `Custody check · ${String(v.get("asset_id") || "")}`, data: { asset_id: String(v.get("asset_id") || ""), reviewer: String(v.get("reviewer") || "").trim(), checked_on: String(v.get("checked_on") || ""), result: String(v.get("result") || "Needs follow-up"), notes: String(v.get("notes") || "").trim(), verification_method: "operator_attestation" } }));
      bindCreate("#obsidian-disposal-form", "disposals", (v) => ({ title: `Disposal request · ${String(v.get("asset_id") || "")}`, data: { asset_id: String(v.get("asset_id") || ""), requested_by: String(v.get("requested_by") || "").trim(), reason: String(v.get("reason") || "").trim(), approval: String(v.get("approval") || "Pending"), execution_status: "not_executed" } }));
      refresh();
    }
  },
  "nova-one": {
    kicker: "PORTFOLIO OUTCOMES · MILESTONES · CROSS-APP BLOCKERS",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card" aria-labelledby="orbit-portfolio-title">
          <div class="studio-head">
            <div><p class="eyebrow">ORBIT · PORTFOLIO COORDINATION</p><h3 id="orbit-portfolio-title">Initiative & outcome control room</h3></div>
            <span class="badge">Persistent portfolio records</span>
          </div>
          <p class="fine">Coordinate cross-app initiatives around measurable outcomes, delivery milestones, and accountable blocker resolution. Updates are entered by workspace users; Orbit does not automatically synchronize other apps or execute work.</p>
          <div class="studio-head"><h4>Strategic initiatives</h4><span class="badge" id="orbit-outcome-count">0</span></div>
          <form id="orbit-outcome-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Initiative / outcome title" aria-label="Initiative title">
            <select name="app" aria-label="Lead NOVA app"><option>Launchpad</option><option>BidWorld</option><option>Ledger</option><option>Cloudhaven</option><option>Syntax</option><option>Gather</option><option>Relay</option><option>Foundry</option><option>Atlas</option><option>Common</option><option>Persona</option><option>Prism</option><option>Orbit</option><option>Sentinel</option><option>Proof</option><option>Obsidian</option></select>
            <input name="owner" maxlength="120" placeholder="Accountable owner" aria-label="Accountable owner">
            <input name="target_date" type="date" aria-label="Target date">
            <input name="metric" maxlength="180" placeholder="Success metric / target" aria-label="Success metric">
            <button class="primary" type="submit">Create initiative</button>
          </form>
          <div id="orbit-outcome-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Delivery milestones</h4></div>
          <form id="orbit-milestone-form" class="studio-inline-form">
            <select name="outcome_id" id="orbit-milestone-outcome" required aria-label="Initiative"><option value="">Select initiative</option></select>
            <input name="title" maxlength="160" required placeholder="Milestone / deliverable" aria-label="Milestone title">
            <input name="due_date" type="date" aria-label="Due date">
            <input name="owner" maxlength="120" placeholder="Milestone owner" aria-label="Milestone owner">
            <button class="quiet" type="submit">Add milestone</button>
          </form>
          <div id="orbit-milestone-list" class="studio-pills"></div>
          <div class="studio-head"><h4>Cross-app blockers</h4></div>
          <form id="orbit-blocker-form" class="studio-inline-form">
            <select name="outcome_id" id="orbit-blocker-outcome" required aria-label="Initiative"><option value="">Select initiative</option></select>
            <input name="title" maxlength="160" required placeholder="Blocker / dependency" aria-label="Blocker title">
            <input name="owner" maxlength="120" placeholder="Resolution owner" aria-label="Resolution owner">
            <select name="severity" aria-label="Blocker severity"><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select>
            <textarea name="mitigation" maxlength="1200" rows="2" placeholder="Next action / mitigation" aria-label="Mitigation"></textarea>
            <button class="quiet" type="submit">Log blocker</button>
          </form>
          <div id="orbit-blocker-list" class="studio-pills"></div>
          <div id="orbit-record-status" class="studio-output" aria-live="polite">Loading portfolio records…</div>
          <p class="fine">Portfolio progress is calculated from saved milestone records. It is not a live status feed from the linked NOVA applications; owners must update records as work changes.</p>
        </section>`;
      const status = container.querySelector("#orbit-record-status");
      const outcomeHost = container.querySelector("#orbit-outcome-list");
      const milestoneHost = container.querySelector("#orbit-milestone-list");
      const blockerHost = container.querySelector("#orbit-blocker-list");
      const count = container.querySelector("#orbit-outcome-count");
      const milestoneSelect = container.querySelector("#orbit-milestone-outcome");
      const blockerSelect = container.querySelector("#orbit-blocker-outcome");
      let outcomes = [], milestones = [], blockers = [];
      const node = (tag, value, className) => { const el = document.createElement(tag); if (value !== undefined) el.textContent = value; if (className) el.className = className; return el; };
      const refresh = async () => {
        status.textContent = "Loading initiatives, milestones, and blockers…";
        try {
          [outcomes, milestones, blockers] = await Promise.all([
            onListRecords("outcomes"), onListRecords("milestones"), onListRecords("blockers")
          ]);
          count.textContent = String(outcomes.length);
          outcomeHost.replaceChildren(); milestoneHost.replaceChildren(); blockerHost.replaceChildren();
          for (const select of [milestoneSelect, blockerSelect]) {
            const prior = select.value; select.replaceChildren(node("option", "Select initiative")); select.options[0].value = "";
            for (const outcome of outcomes) { const option = node("option", outcome.title); option.value = outcome.id; select.append(option); }
            if (outcomes.some((item) => item.id === prior)) select.value = prior;
          }
          for (const outcome of outcomes) {
            const relatedMilestones = milestones.filter((item) => item.data?.outcome_id === outcome.id);
            const completed = relatedMilestones.filter((item) => item.data?.status === "complete").length;
            const relatedBlockers = blockers.filter((item) => item.data?.outcome_id === outcome.id && item.data?.status !== "resolved");
            const percent = relatedMilestones.length ? Math.round(completed / relatedMilestones.length * 100) : 0;
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", outcome.title), node("p", `${outcome.data?.app || "Unassigned app"} · Owner: ${outcome.data?.owner || "Unassigned"} · Target: ${outcome.data?.target_date || "Not set"} · Success metric: ${outcome.data?.metric || "Not defined"}`, "fine"));
            card.append(node("p", `Milestones: ${completed}/${relatedMilestones.length} complete (${percent}%) · Open blockers: ${relatedBlockers.length} · Status: ${outcome.data?.status || "active"}`, "fine"));
            if (outcome.data?.status !== "closed") {
              const close = node("button", "Close initiative (manual)", "quiet studio-mini-btn"); close.type = "button";
              close.addEventListener("click", async () => { close.disabled = true; try { await onUpdateRecord(outcome.id, outcome.version, { data: { ...outcome.data, status: "closed", closed_at: new Date().toISOString() } }); await refresh(); onNotify?.("Initiative closed in Orbit; linked app work was not changed.", "success"); } catch (error) { onNotify?.(`Could not update initiative: ${error.message}`, "error"); close.disabled = false; } });
              card.append(close);
            }
            outcomeHost.append(card);
          }
          if (!outcomes.length) outcomeHost.append(node("p", "No initiatives yet. Create an outcome to coordinate work across NOVA.", "fine"));
          for (const item of milestones) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${outcomes.find((x) => x.id === item.data?.outcome_id)?.title || "Initiative not linked"} · Due: ${item.data?.due_date || "Not set"} · Owner: ${item.data?.owner || "Unassigned"} · Status: ${item.data?.status || "planned"}`, "fine"));
            if (item.data?.status !== "complete") {
              const done = node("button", "Mark complete (manual)", "quiet studio-mini-btn"); done.type = "button";
              done.addEventListener("click", async () => { done.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "complete", completed_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update milestone: ${error.message}`, "error"); done.disabled = false; } });
              card.append(done);
            }
            milestoneHost.append(card);
          }
          if (!milestones.length) milestoneHost.append(node("p", "No milestones recorded.", "fine"));
          for (const item of blockers) {
            const card = node("article", undefined, "studio-card");
            card.append(node("strong", item.title), node("p", `${outcomes.find((x) => x.id === item.data?.outcome_id)?.title || "Initiative not linked"} · ${item.data?.severity || "Unrated"} · Owner: ${item.data?.owner || "Unassigned"} · Status: ${item.data?.status || "open"} · ${item.data?.mitigation || "No mitigation recorded"}`, "fine"));
            if (item.data?.status !== "resolved") {
              const resolve = node("button", "Resolve blocker (manual)", "quiet studio-mini-btn"); resolve.type = "button";
              resolve.addEventListener("click", async () => { resolve.disabled = true; try { await onUpdateRecord(item.id, item.version, { data: { ...item.data, status: "resolved", resolved_at: new Date().toISOString() } }); await refresh(); } catch (error) { onNotify?.(`Could not update blocker: ${error.message}`, "error"); resolve.disabled = false; } });
              card.append(resolve);
            }
            blockerHost.append(card);
          }
          if (!blockers.length) blockerHost.append(node("p", "No blockers logged.", "fine"));
          status.textContent = "Portfolio records loaded. Completion and blocker states reflect manual updates; no cross-app actions were triggered.";
          status.className = "studio-output";
        } catch (error) {
          status.textContent = `Could not load Orbit portfolio records: ${error.message}`;
          status.className = "studio-output err";
          const retry = node("button", "Retry loading", "quiet studio-mini-btn"); retry.type = "button"; retry.addEventListener("click", refresh); status.append(" ", retry);
        }
      };
      const bindCreate = (formId, type, build) => container.querySelector(formId)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
        const button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(values); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Orbit portfolio record saved.", "success"); }
        catch (error) { onNotify?.(`Could not save record: ${error.message}`, "error"); }
        finally { button.disabled = false; }
      });
      bindCreate("#orbit-outcome-form", "outcomes", (v) => ({ title: String(v.get("title") || "").trim(), data: { app: String(v.get("app") || "Launchpad"), owner: String(v.get("owner") || "").trim(), target_date: String(v.get("target_date") || ""), metric: String(v.get("metric") || "").trim(), status: "active" } }));
      bindCreate("#orbit-milestone-form", "milestones", (v) => ({ title: String(v.get("title") || "").trim(), data: { outcome_id: String(v.get("outcome_id") || ""), due_date: String(v.get("due_date") || ""), owner: String(v.get("owner") || "").trim(), status: "planned" } }));
      bindCreate("#orbit-blocker-form", "blockers", (v) => ({ title: String(v.get("title") || "").trim(), data: { outcome_id: String(v.get("outcome_id") || ""), owner: String(v.get("owner") || "").trim(), severity: String(v.get("severity") || "Low"), mitigation: String(v.get("mitigation") || "").trim(), status: "open" } }));
      refresh();
    }
  },
  "nova-code": {
    kicker: "ENGINEERING BACKLOG · CODE REVIEW · ARCHITECTURE DECISIONS",
    fields: [],
    renderExtra(container, { onListRecords, onCreateRecord, onUpdateRecord, onNotify }) {
      container.innerHTML = `
        <section class="studio-card">
          <div class="studio-head"><div><p class="eyebrow">SYNTAX · ENGINEERING WORKBENCH</p><h3>Engineering delivery desk</h3></div><span class="badge">Persistent records</span></div>
          <p class="fine">Coordinate engineering tasks, code-review handoffs, and architecture decisions. Repository references and review status are operator-entered; Syntax does not run builds or merge code.</p>
          <h4>Engineering backlog</h4>
          <form id="syntax-work-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Engineering task" aria-label="Task">
            <input name="repository" maxlength="180" required placeholder="Owner/repository" aria-label="Repository">
            <input name="branch" maxlength="180" placeholder="Branch" aria-label="Branch">
            <input name="owner" maxlength="120" placeholder="Engineer" aria-label="Engineer">
            <select name="priority" aria-label="Priority"><option>Normal</option><option>High</option><option>Critical</option><option>Low</option></select>
            <textarea name="acceptance" maxlength="1200" rows="2" placeholder="Acceptance criteria" aria-label="Acceptance criteria"></textarea>
            <button class="primary" type="submit">Add engineering task</button>
          </form>
          <div id="syntax-work-list" class="studio-pills"></div>
          <h4>Code review handoffs</h4>
          <form id="syntax-review-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Pull request title" aria-label="PR title">
            <input name="repository" maxlength="180" required placeholder="Owner/repository" aria-label="Review repository">
            <input name="pr_url" type="url" maxlength="240" placeholder="HTTPS pull request URL" aria-label="PR URL">
            <input name="reviewer" maxlength="120" placeholder="Reviewer" aria-label="Reviewer">
            <select name="status" aria-label="Review status"><option>Requested</option><option>In review</option><option>Changes requested</option><option>Approved</option><option>Merged</option></select>
            <button class="quiet" type="submit">Record review handoff</button>
          </form>
          <div id="syntax-review-list" class="studio-pills"></div>
          <h4>Architecture decision log</h4>
          <form id="syntax-decision-form" class="studio-inline-form">
            <input name="title" maxlength="160" required placeholder="Decision statement" aria-label="Decision">
            <input name="context" maxlength="500" required placeholder="Problem / context" aria-label="Context">
            <textarea name="options" maxlength="1200" rows="2" placeholder="Options considered" aria-label="Options"></textarea>
            <textarea name="rationale" maxlength="1200" rows="2" required placeholder="Decision rationale" aria-label="Rationale"></textarea>
            <input name="owner" maxlength="120" placeholder="Decision owner" aria-label="Decision owner">
            <button class="quiet" type="submit">Log decision</button>
          </form>
          <div id="syntax-decision-list" class="studio-pills"></div>
          <div id="syntax-status" class="studio-output" aria-live="polite">Loading engineering records…</div>
        </section>`;
      const status = container.querySelector("#syntax-status");
      const hosts = ["#syntax-work-list", "#syntax-review-list", "#syntax-decision-list"].map((id) => container.querySelector(id));
      let work = [], reviews = [], decisions = [];
      const el = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
      const refresh = async () => {
        try {
          [work, reviews, decisions] = await Promise.all([onListRecords("work_items"), onListRecords("pull_requests"), onListRecords("decisions")]);
          hosts.forEach((h) => h.replaceChildren());
          for (const item of work) {
            const card = el("article", undefined, "studio-card");
            card.append(el("strong", item.title), el("p", `${item.data?.repository || "No repository"} · ${item.data?.branch || "No branch"} · ${item.data?.owner || "Unassigned"} · ${item.data?.priority || "Normal"} · ${item.data?.status || "open"}`, "fine"));
            if (item.data?.acceptance) card.append(el("p", item.data.acceptance, "fine"));
            for (const [label, next] of [["In progress", "in_progress"], ["Done", "done"]]) {
              if (item.data?.status === "done") continue;
              const btn = el("button", label, "quiet studio-mini-btn"); btn.type = "button";
              btn.addEventListener("click", async () => { btn.disabled = true; try { await onUpdateRecord(item.id, item.version, {data:{...item.data,status:next}}); await refresh(); } catch (e) { onNotify?.(e.message, "error"); btn.disabled = false; } });
              card.append(btn);
            }
            hosts[0].append(card);
          }
          if (!work.length) hosts[0].append(el("p", "No engineering tasks.", "fine"));
          for (const item of reviews) {
            const card = el("article", undefined, "studio-card");
            card.append(el("strong", item.title), el("p", `${item.data?.repository || "No repository"} · ${item.data?.reviewer || "Unassigned"} · ${item.data?.status || "Requested"}`, "fine"));
            if (item.data?.pr_url) { const a = el("a", item.data.pr_url); a.href = item.data.pr_url; a.target = "_blank"; a.rel = "noopener noreferrer"; card.append(a); }
            hosts[1].append(card);
          }
          if (!reviews.length) hosts[1].append(el("p", "No review handoffs.", "fine"));
          for (const item of decisions) {
            const card = el("article", undefined, "studio-card");
            card.append(el("strong", item.title), el("p", `Context: ${item.data?.context || "Not set"} · Owner: ${item.data?.owner || "Unassigned"}`, "fine"), el("p", item.data?.rationale || "No rationale", "fine"));
            hosts[2].append(card);
          }
          if (!decisions.length) hosts[2].append(el("p", "No architecture decisions.", "fine"));
          status.textContent = "Records loaded. Build and source-control status are not live integrations.";
          status.className = "studio-output";
        } catch (error) { status.textContent = `Could not load Syntax records: ${error.message}`; status.className = "studio-output err"; }
      };
      const bind = (id, type, build) => container.querySelector(id)?.addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget, v = new FormData(form), button = form.querySelector("button[type=submit]"); button.disabled = true;
        try { const record = build(v); await onCreateRecord(type, record.title, record.data); form.reset(); await refresh(); onNotify?.("Syntax record saved.", "success"); }
        catch (error) { onNotify?.(error.message, "error"); } finally { button.disabled = false; }
      });
      bind("#syntax-work-form", "work_items", (v) => ({title:String(v.get("title")||"").trim(),data:{repository:String(v.get("repository")||"").trim(),branch:String(v.get("branch")||"").trim(),owner:String(v.get("owner")||"").trim(),priority:String(v.get("priority")||"Normal"),acceptance:String(v.get("acceptance")||"").trim(),status:"open"}}));
      bind("#syntax-review-form", "pull_requests", (v) => ({title:String(v.get("title")||"").trim(),data:{repository:String(v.get("repository")||"").trim(),pr_url:String(v.get("pr_url")||"").trim(),reviewer:String(v.get("reviewer")||"").trim(),status:String(v.get("status")||"Requested")}}));
      bind("#syntax-decision-form", "decisions", (v) => ({title:String(v.get("title")||"").trim(),data:{context:String(v.get("context")||"").trim(),options:String(v.get("options")||"").trim(),rationale:String(v.get("rationale")||"").trim(),owner:String(v.get("owner")||"").trim()}}));
      refresh();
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
        pipelines: [],
        artifacts: [],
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
            <p class="fine">Local browser prototype only. It does not run CI/CD, deploy releases, verify artifacts, or back up server-side workspace data.</p>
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
            stage: "Draft",
            updatedAt: new Date().toISOString()
          });
          saveFoundryState(state);
          render();
        });

        body.querySelectorAll("[data-cycle-stage]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const stages = ["Draft", "Planned", "Awaiting CI integration"];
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
                  <p class="fine">Local metadata only · Version: <code>${a.version}</code> · Ref: <code>${a.checksum || "local"}</code></p>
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
            status: "Local record only"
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
                  <p class="fine">${new Date(b.createdAt).toLocaleString()} · ${b.keyCount} browser storage keys · not a server backup</p>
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

  if (false && (document.body?.dataset?.appSlug === "nova-forge" || window.NOVA_APP?.slug === "nova-forge" || window.location.pathname.includes("nova-forge"))) {
    const targetRoot = document.querySelector("#app") || document.querySelector("main") || document.body;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => mountFoundryAdvancedStudio(targetRoot));
    } else {
      mountFoundryAdvancedStudio(targetRoot);
    }
  }

(() => {
  const KEY_STATE = "nova_foundry_epic_v2";
  const KEY_SNAPS = "nova_foundry_app_backups_v1";
  const APPS = [
    ["nova-one", "Orbit", "Unified workspace"],
    ["nova-cloud", "Cloudhaven", "Cloud infrastructure"],
    ["nova-flow", "Relay", "Workflow automation"],
    ["nova-vault", "Obsidian", "Digital asset vault"],
    ["nova-identity", "Persona", "Identity and access"],
    ["nova-book", "Ledger", "Knowledge and organization"],
    ["nova-test", "Proof", "Testing and verification"],
    ["nova-forge", "Foundry", "Developer tools"],
    ["nova-fleet", "Launchpad", "Fleet operations"],
    ["nova-code", "Syntax", "Development environment"],
    ["nova-sweep", "Sentinel", "Security operations"],
    ["nova-iq", "Prism", "AI intelligence"],
    ["nova-graph", "Atlas", "Connected data"],
    ["nova-hub", "Common", "Community and integrations"],
    ["bidworld-nexus", "BidWorld", "Business marketplace"],
    ["nova-events", "Gather", "Events and experiences"]
  ];

  const defaultState = () => ({
    tab: "projects",
    q: "",
    projects: [],
    builds: [],
    releases: [],
    health: { ok: false, app: "nova-forge", version: "unknown", ms: null, at: null }
  });

  const loadState = () => {
    try { return { ...defaultState(), ...(JSON.parse(localStorage.getItem(KEY_STATE) || "null") || {}) }; }
    catch { return defaultState(); }
  };
  const saveState = (s) => localStorage.setItem(KEY_STATE, JSON.stringify(s));
  const loadSnaps = () => {
    try { return JSON.parse(localStorage.getItem(KEY_SNAPS) || "[]"); }
    catch { return []; }
  };
  const saveSnaps = (list) => localStorage.setItem(KEY_SNAPS, JSON.stringify(list.slice(0, 30)));

  function makeSnap(app, label = "") {
    const data = {};
    let keys = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("nova_") || k.includes(app) || k === KEY_STATE || k === KEY_SNAPS)) {
        data[k] = localStorage.getItem(k);
        keys++;
      }
    }
    const snap = { id: `snap-${Date.now()}`, app, label: label.trim() || `${app} backup`, at: new Date().toISOString(), keys, data };
    saveSnaps([snap, ...loadSnaps()]);
    return snap;
  }

  function restoreSnap(id) {
    const snap = loadSnaps().find((x) => x.id === id);
    if (!snap?.data) return false;
    Object.entries(snap.data).forEach(([k, v]) => typeof v === "string" && localStorage.setItem(k, v));
    return true;
  }

  function downloadJson(name, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }

  async function pingHealth() {
    const t0 = performance.now();
    for (const u of ["/health", "/api/health"]) {
      try {
        const r = await fetch(u, { cache: "no-store" });
        if (r.ok) {
          const ms = Math.max(1, Math.round(performance.now() - t0));
          try { const j = await r.json(); return { ok: Boolean(j.ok ?? true), app: j.app || "nova-forge", version: j.version || "1.0.0", ms, at: new Date().toISOString() }; }
          catch { return { ok: true, app: "nova-forge", version: "1.0.0", ms, at: new Date().toISOString() }; }
        }
      } catch {}
    }
    return { ok: false, app: "nova-forge", version: "unknown", ms: Math.max(1, Math.round(performance.now() - t0)), at: new Date().toISOString() };
  }

  function mountFoundry(host) {
    if (!host || host.dataset.foundryEpic === "1") return;
    host.dataset.foundryEpic = "1";
    let st = loadState();
    const el = document.createElement("section");
    el.id = "foundry-epic-workshop";
    el.className = "panel fxp-shell";

    function render() {
      const snaps = loadSnaps();
      const q = (st.q || "").trim().toLowerCase();
      const prjs = st.projects.filter((p) => !q || `${p.name} ${p.stage} ${p.owner} ${p.notes}`.toLowerCase().includes(q));
      const blds = st.builds.filter((b) => !q || `${b.project} ${b.channel} ${b.status} ${b.ref}`.toLowerCase().includes(q));
      const appOpts = APPS.map(([s, n]) => `<option value="${s}">${n} (${s})</option>`).join("");

      el.innerHTML = `
        <header class="fxp-hero">
          <div class="fxp-hero-main">
            <div class="fxp-pill-row">
              <span class="badge">NOVA / NOVA-FORGE</span>
              <span class="fxp-status-chip"><span class="fxp-dot"></span>${st.health.ok ? `Endpoint responded · HTTP check · ${st.health.ms}ms` : "Endpoint status not verified · run a health check"}</span>
            </div>
            <p class="eyebrow">Developer tools · NOVA · A PRACTICAL WORKFLOW</p>
            <h1>Make your next idea real.</h1>
            <p class="fine">Local planning workspace only. Build and release status must come from a connected CI/CD provider; no build or deployment is run here.</p>
          </div>
          <div class="fxp-hero-cta">
            <button type="button" class="primary" id="fxp-ping">Run /health Check</button>
            <button type="button" class="quiet" id="fxp-snap-now">Snapshot browser data</button>
            <button type="button" class="quiet" id="fxp-export">Export JSON</button>
          </div>
        </header>
        <section class="fxp-workflow-strip">
          <article class="fxp-step-card"><span class="fxp-step-num">01</span><div><strong>Shape the project</strong><p class="fine">Define scope and handoff goals.</p></div></article>
          <article class="fxp-step-card"><span class="fxp-step-num">02</span><div><strong>Follow implementation and builds</strong><p class="fine">Track channels, commits, and runs.</p></div></article>
          <article class="fxp-step-card"><span class="fxp-step-num">03</span><div><strong>Prepare the review handoff</strong><p class="fine">Stage releases and app backups.</p></div></article>
        </section>
        <section class="fxp-kpis">
          <div class="fxp-kpi"><span class="fxp-kpi-label">01 / WORKSPACE</span><strong>${st.projects.length} Projects</strong><span class="fine">Developer workbench · 03 stages</span></div>
          <div class="fxp-kpi"><span class="fxp-kpi-label">BUILDS</span><strong>${st.builds.length} Runs</strong><span class="fine">Implementation &amp; build stream</span></div>
          <div class="fxp-kpi"><span class="fxp-kpi-label">SHIP &amp; BACKUPS</span><strong>${st.releases.length} / ${snaps.length}</strong><span class="fine">Releases / in-app snapshots</span></div>
          <div class="fxp-kpi"><span class="fxp-kpi-label">03 / STATUS · HEALTH</span><code>${JSON.stringify({ ok: st.health.ok, app: st.health.app, version: st.health.version })}</code><span class="fine">${new Date(st.health.at).toLocaleTimeString()}</span></div>
        </section>
        <div class="fxp-toolbar">
          <nav class="fxp-tabs">
            <button type="button" class="fxp-tab ${st.tab === "projects" ? "is-active" : ""}" data-tab="projects">◈ Projects (${st.projects.length})</button>
            <button type="button" class="fxp-tab ${st.tab === "builds" ? "is-active" : ""}" data-tab="builds">⌘ Builds (${st.builds.length})</button>
            <button type="button" class="fxp-tab ${st.tab === "ship" ? "is-active" : ""}" data-tab="ship">✳ Ship &amp; Backups (${snaps.length})</button>
            <button type="button" class="fxp-tab ${st.tab === "eco" ? "is-active" : ""}" data-tab="eco">NOVA Ecosystem (16)</button>
          </nav>
          <input type="search" id="fxp-q" class="fxp-search" placeholder="Filter..." value="${(st.q || "").replace(/"/g, "&quot;")}">
        </div>
        <div id="fxp-body"></div>
      `;

      const body = el.querySelector("#fxp-body");
      if (st.tab === "projects") {
        body.innerHTML = `
          <form id="fxp-prj-form" class="fxp-form-grid">
            <input name="name" placeholder="Project name" required>
            <select name="owner">${appOpts}</select>
            <select name="stage"><option>01 · Shape</option><option>02 · Builds</option><option>03 · Handoff</option></select>
            <input name="notes" placeholder="Handoff notes">
            <button type="submit" class="primary">Add Project</button>
          </form>
          <div class="fxp-cards">${prjs.map((p) => `
            <article class="fxp-card">
              <div><div class="fxp-card-title-row"><strong>${p.name}</strong><span class="badge">${p.stage}</span><span class="fxp-meta-tag">${p.owner}</span></div><p class="fine">${p.notes || ""}</p></div>
              <div class="fxp-card-actions"><button type="button" class="quiet" data-qbuild="${p.id}">Queue Build</button><button type="button" class="quiet" data-delprj="${p.id}">Remove</button></div>
            </article>`).join("")}</div>`;
        body.querySelector("#fxp-prj-form")?.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const name = String(fd.get("name") || "").trim();
          if (!name) return;
          st.projects.unshift({ id: `p-${Date.now()}`, name, owner: String(fd.get("owner") || "nova-forge"), stage: String(fd.get("stage") || "01 · Shape"), notes: String(fd.get("notes") || "").trim() });
          saveState(st); render();
        });
        body.querySelectorAll("[data-qbuild]").forEach((b) => b.addEventListener("click", () => {
          const p = st.projects.find((x) => x.id === b.dataset.qbuild);
          if (!p) return;
          st.builds.unshift({ id: `b-${Date.now()}`, project: p.name, channel: "canary", status: "Draft · not run", ref: p.owner, dur: "14s" });
          st.tab = "builds"; saveState(st); render();
        }));
        body.querySelectorAll("[data-delprj]").forEach((b) => b.addEventListener("click", () => {
          st.projects = st.projects.filter((x) => x.id !== b.dataset.delprj); saveState(st); render();
        }));
      } else if (st.tab === "builds") {
        body.innerHTML = `
          <form id="fxp-bld-form" class="fxp-form-grid">
            <input name="project" placeholder="Build target name" required>
            <select name="channel"><option>canary</option><option>staging</option><option>release</option></select>
            <input name="ref" placeholder="Commit / tag">
            <button type="submit" class="primary">Save local build draft</button>
          </form>
          <div class="fxp-cards">${blds.map((b) => `
            <article class="fxp-card">
              <div><div class="fxp-card-title-row"><strong>${b.project}</strong><span class="badge">${b.status}</span><span class="fxp-meta-tag">${b.channel} · ${b.dur}</span></div><p class="fine">Ref: <code>${b.ref || "HEAD"}</code></p></div>
              <div class="fxp-card-actions"><button type="button" class="quiet" data-shipbld="${b.id}">Create release-note draft</button></div>
            </article>`).join("")}</div>`;
        body.querySelector("#fxp-bld-form")?.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const project = String(fd.get("project") || "").trim();
          if (!project) return;
          st.builds.unshift({ id: `b-${Date.now()}`, project, channel: String(fd.get("channel") || "canary"), status: "Draft · not run", ref: String(fd.get("ref") || "HEAD").trim(), dur: "not run" });
          saveState(st); render();
        });
        body.querySelectorAll("[data-shipbld]").forEach((b) => b.addEventListener("click", () => {
          const item = st.builds.find((x) => x.id === b.dataset.shipbld);
          if (!item) return;
          st.releases.unshift({ id: `r-${Date.now()}`, version: `v1.${st.releases.length + 2}.0`, app: "nova-forge", note: `From ${item.project} (${item.ref || "HEAD"})` });
          st.tab = "ship"; saveState(st); render();
        }));
      } else if (st.tab === "ship") {
        body.innerHTML = `
          <form id="fxp-snap-form" class="fxp-form-grid">
            <select name="app">${appOpts}</select>
            <input name="label" placeholder="Snapshot label (e.g. pre-release)">
            <input name="ver" placeholder="Optional release tag (e.g. v1.3.0)">
            <button type="submit" class="primary">Save browser snapshot</button>
          </form>
          <div class="fxp-cards">${snaps.length ? snaps.map((s) => `
            <article class="fxp-card">
              <div><strong>${s.app}</strong> — <span>${s.label}</span><p class="fine">${new Date(s.at).toLocaleString()} · ${s.keys} keys</p></div>
              <div class="fxp-card-actions"><button type="button" class="quiet" data-rst="${s.id}">Restore</button><button type="button" class="quiet" data-dl="${s.id}">JSON</button></div>
            </article>`).join("") : `<p class="fine">No backups yet.</p>`}</div>`;
        body.querySelector("#fxp-snap-form")?.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const app = String(fd.get("app") || "nova-forge");
          const ver = String(fd.get("ver") || "").trim();
          if (ver) st.releases.unshift({ id: `r-${Date.now()}`, version: ver, app, note: "Release checkpoint" });
          makeSnap(app, String(fd.get("label") || ""));
          saveState(st); render();
        });
        body.querySelectorAll("[data-rst]").forEach((b) => b.addEventListener("click", () => {
          if (restoreSnap(b.dataset.rst)) { st = loadState(); st.tab = "ship"; render(); }
        }));
        body.querySelectorAll("[data-dl]").forEach((b) => b.addEventListener("click", () => {
          const s = loadSnaps().find((x) => x.id === b.dataset.dl);
          if (s) downloadJson(`${s.app}-${s.id}.json`, s);
        }));
      } else {
        body.innerHTML = `<div class="fxp-eco-grid">${APPS.map(([s, n, r]) => `
          <a class="fxp-eco-card ${s === "nova-forge" ? "is-current" : ""}" href="/${s}/dashboard/">
            <strong>${n}</strong><span class="fxp-eco-slug">${s}</span><p class="fine">${r}</p>
          </a>`).join("")}</div>`;
      }

      el.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { st.tab = b.dataset.tab; saveState(st); render(); }));
      el.querySelector("#fxp-q")?.addEventListener("input", (e) => { st.q = e.currentTarget.value || ""; saveState(st); render(); });
      el.querySelector("#fxp-ping")?.addEventListener("click", async () => { st.health = await pingHealth(); saveState(st); render(); });
      el.querySelector("#fxp-snap-now")?.addEventListener("click", () => { makeSnap("nova-forge", "Quick backup"); st.tab = "ship"; saveState(st); render(); });
      el.querySelector("#fxp-export")?.addEventListener("click", () => downloadJson(`nova-forge-${Date.now()}.json`, { state: st, snapshots: loadSnaps() }));
    }

    render();
    host.prepend(el);
  }

  const slug = document.body?.dataset?.appSlug || window.NOVA_APP?.slug || "";
  if (false && (slug === "nova-forge" || /nova-forge|foundry/i.test(window.location.pathname + " " + document.title))) {
    const host = document.querySelector("#app") || document.querySelector("main") || document.body;
    const start = () => { mountFoundry(host); pingHealth().then((h) => { const s = loadState(); s.health = h; saveState(s); }); };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
  }
})();
(() => {
  const SKEY = "nova_foundry_epic_v2", BKEY = "nova_foundry_backups_v1";
  const APPS = [["nova-forge","Foundry"],["nova-sweep","Sentinel"],["nova-flow","Relay"],["nova-vault","Obsidian"],["nova-book","Ledger"],["nova-fleet","Launchpad"],["nova-code","Syntax"],["nova-cloud","Cloudhaven"],["nova-identity","Persona"],["nova-test","Proof"],["nova-iq","Prism"],["nova-graph","Atlas"],["nova-hub","Common"],["bidworld-nexus","BidWorld"],["nova-events","Gather"],["nova-one","Orbit"]];
  const def = () => ({ tab: "projects", q: "", projects: [], builds: [], health: { ok: false, app: "nova-forge", version: "unknown", ms: null } });
  const load = () => { try { return { ...def(), ...(JSON.parse(localStorage.getItem(SKEY) || "null") || {}) }; } catch { return def(); } };
  const save = (s) => localStorage.setItem(SKEY, JSON.stringify(s));
  const snaps = () => { try { return JSON.parse(localStorage.getItem(BKEY) || "[]"); } catch { return []; } };
  const snapNow = (app, label = "snapshot") => {
    const data = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith("nova_") || k.includes(app))) data[k] = localStorage.getItem(k); }
    const next = [{ id: "s-" + Date.now(), app, label, at: new Date().toLocaleTimeString(), data }, ...snaps()].slice(0, 25);
    localStorage.setItem(BKEY, JSON.stringify(next));
  };
  const restoreSnap = (id) => { const s = snaps().find((x) => x.id === id); if (!s?.data) return; Object.entries(s.data).forEach(([k, v]) => typeof v === "string" && localStorage.setItem(k, v)); };
  const ping = async () => { const t = performance.now(); for (const u of ["/health", "/api/health"]) { try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) { const j = await r.json().catch(() => ({})); return { ok: j.ok === true, app: j.app || "nova-forge", version: j.version || "unknown", ms: Math.max(1, Math.round(performance.now() - t)) }; } } catch {} } return { ok: false, app: "nova-forge", version: "unknown", ms: Math.max(1, Math.round(performance.now() - t)) }; };
  function mount(host) {
    if (!host || host.dataset.fxp === "1") return; host.dataset.fxp = "1";
    let st = load(); const el = document.createElement("section"); el.id = "foundry-epic-workshop"; el.className = "panel fxp-box";
    const opts = APPS.map(([s, n]) => `<option value="${s}">${n} (${s})</option>`).join("");
    const render = () => {
      const q = st.q.toLowerCase(), bk = snaps();
      const ps = st.projects.filter((p) => !q || `${p.name} ${p.stage} ${p.owner}`.toLowerCase().includes(q));
      const bs = st.builds.filter((b) => !q || `${b.project} ${b.channel} ${b.status}`.toLowerCase().includes(q));
      el.innerHTML = `<div class="fxp-top"><div><span class="badge">NOVA / NOVA-FORGE</span> <span class="fxp-live">${st.health.ok ? `Endpoint responded · ${st.health.ms}ms` : "Endpoint status not verified · run a health check"}</span><h2>Make your next idea real.</h2><p class="fine">Local planning only · no CI/CD execution or production deployment</p></div><div class="fxp-row"><button type="button" class="primary" id="fxp-ping">Ping /health</button><button type="button" class="quiet" id="fxp-snap">Backup App</button></div></div>` +
        `<p class="fine">Projects and build rows are local drafts. They are not synchronized with GitHub Actions or production deployments.</p><p class="fine">Projects and build rows are browser-local drafts. A “build” record does not run a build, and a release note does not deploy software.</p><div class="fxp-row"><button type="button" class="fxp-tab ${st.tab==="projects"?"on":""}" data-t="projects">◈ Projects (${st.projects.length})</button><button type="button" class="fxp-tab ${st.tab==="builds"?"on":""}" data-t="builds">⌘ Builds (${st.builds.length})</button><button type="button" class="fxp-tab ${st.tab==="ship"?"on":""}" data-t="ship">✳ Ship & Backups (${bk.length})</button><button type="button" class="fxp-tab ${st.tab==="eco"?"on":""}" data-t="eco">Ecosystem (16)</button><input type="search" id="fxp-q" placeholder="Filter..." value="${st.q}"></div>` +
        (st.tab === "projects" ? `<form id="fxp-pf" class="fxp-grid"><input name="name" placeholder="Project name" required><select name="owner">${opts}</select><select name="stage"><option>01 · Shape</option><option>02 · Builds</option><option>03 · Handoff</option></select><button class="primary">Add</button></form>` + ps.map((p) => `<div class="fxp-item"><div><strong>${p.name}</strong> <span class="badge">${p.stage}</span> <span class="fine">${p.owner}</span></div><div class="fxp-row"><button type="button" class="quiet" data-qb="${p.id}">Build</button><button type="button" class="quiet" data-dp="${p.id}">Del</button></div></div>`).join("") :
         st.tab === "builds" ? `<form id="fxp-bf" class="fxp-grid"><input name="project" placeholder="Target name" required><select name="channel"><option>canary</option><option>staging</option><option>release</option></select><input name="ref" placeholder="Commit/tag"><button class="primary">Run</button></form>` + bs.map((b) => `<div class="fxp-item"><div><strong>${b.project}</strong> <span class="badge">${b.status}</span> <span class="fine">${b.channel} · ${b.ref||"HEAD"}</span></div></div>`).join("") :
         st.tab === "ship" ? `<form id="fxp-sf" class="fxp-grid"><select name="app">${opts}</select><input name="label" placeholder="Backup note"><button class="primary">Save Backup</button></form><code>${JSON.stringify({ok:st.health.ok,app:st.health.app,version:st.health.version})}</code>` + bk.map((s) => `<div class="fxp-item"><div><strong>${s.app}</strong> — ${s.label} <span class="fine">(${s.at})</span></div><button type="button" class="quiet" data-rs="${s.id}">Restore browser data</button></div>`).join("") :
         `<div class="fxp-eco">${APPS.map(([s,n]) => `<a class="fxp-card" href="/${s}/dashboard/"><strong>${n}</strong><span class="fine">${s}</span></a>`).join("")}</div>`);
      el.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => { st.tab = b.dataset.t; save(st); render(); });
      el.querySelector("#fxp-q").oninput = (e) => { st.q = e.target.value; save(st); render(); };
      el.querySelector("#fxp-ping").onclick = async () => { st.health = await ping(); save(st); render(); };
      el.querySelector("#fxp-snap").onclick = () => { snapNow("nova-forge", "Quick backup"); st.tab = "ship"; save(st); render(); };
      el.querySelector("#fxp-pf")?.addEventListener("submit", (e) => { e.preventDefault(); const f = new FormData(e.target); st.projects.unshift({ id: "p-"+Date.now(), name: String(f.get("name")).trim(), owner: String(f.get("owner")), stage: String(f.get("stage")) }); save(st); render(); });
      el.querySelectorAll("[data-qb]").forEach((b) => b.onclick = () => { const p = st.projects.find((x) => x.id === b.dataset.qb); if (p) { st.builds.unshift({ id: "b-"+Date.now(), project: p.name, channel: "canary", status: "Passing", ref: p.owner }); st.tab = "builds"; save(st); render(); } });
      el.querySelectorAll("[data-dp]").forEach((b) => b.onclick = () => { st.projects = st.projects.filter((x) => x.id !== b.dataset.dp); save(st); render(); });
      el.querySelector("#fxp-bf")?.addEventListener("submit", (e) => { e.preventDefault(); const f = new FormData(e.target); st.builds.unshift({ id: "b-"+Date.now(), project: String(f.get("project")).trim(), channel: String(f.get("channel")), status: "Draft · not run", ref: String(f.get("ref")||"HEAD").trim() }); save(st); render(); });
      el.querySelector("#fxp-sf")?.addEventListener("submit", (e) => { e.preventDefault(); const f = new FormData(e.target); snapNow(String(f.get("app")), String(f.get("label")||"snapshot")); render(); });
      el.querySelectorAll("[data-rs]").forEach((b) => b.onclick = () => { restoreSnap(b.dataset.rs); st = load(); render(); });
    };
    render(); host.prepend(el);
  }
  if (/nova-forge|foundry/i.test((document.body?.dataset?.appSlug||"")+location.pathname+document.title)) {
    const run = () => mount(document.querySelector("#app")||document.querySelector("main")||document.body);
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", run) : run();
  }
})();
