(() => {
  "use strict";
  const app = window.NOVA_APP;
  const byId = (id) => document.getElementById(id);
  const slug = app?.slug;
  const loginRequested = new URLSearchParams(location.search).get("login") === "1";
  if (!app || !slug) return;
  const state = { user: null, workspaces: [], workspace: null, register: false, programs: [], findings: [], backups: [], entitlements: null };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const notice = (message, kind = "") => { const node = byId("notice"); node.textContent = message; node.className = `notice ${kind}`; };
  const api = async (path, options = {}) => {
    const response = await fetch(`/api/v1${path}`, { credentials: "include", cache: "no-store", ...options,
      headers: { "Accept": "application/json", ...(options.body ? {"Content-Type":"application/json"} : {}), ...(options.headers || {}) } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(payload.error || `Request failed (${response.status})`), { status: response.status, code: payload.error });
    return payload;
  };
  const MESSAGES = {
    billing_not_configured: "payments aren't switched on yet. You have not been charged; please try again later or use Contact.",
    checkout_unavailable: "Stripe didn't respond. You have not been charged; try again in a minute.",
    already_subscribed: "you already have a subscription. Use Manage subscription to change it.",
    billing_customer_not_found: "there's no billing record for this account yet.",
    invalid_credentials: "that email and password don't match.",
    account_exists: "an account already exists for this email. Sign in instead.",
    password_must_be_12_to_128_characters: "passwords need 12 to 128 characters.",
    too_many_attempts: "too many attempts. Wait 15 minutes and try again.",
    registration_rate_limited: "too many new accounts from this network. Wait 15 minutes.",
    workspace_data_too_large: "this workspace is full (64 KB). Delete some items or start another workspace.",
    subscription_required: "this needs a paid plan."
  };
  const friendly = (error) => MESSAGES[error.code] || error.message;
  const appName = app.name || app.brand;
  byId("brand-name").textContent = appName;
  byId("product-title").textContent = `${appName} workspace`;
  byId("product-category").textContent = app.category || "NOVA WORKSPACE";
  byId("product-description").textContent = app.description || app.tagline || "A private workspace for your team.";
  byId("nova-cycle-panel").hidden = slug !== "nova-fleet" && slug !== "nova-code";
  let plans = null, billingReady = false;
  const PENDING = "nova-pending-plan";
  const remember = (plan) => { try { plan ? sessionStorage.setItem(PENDING, plan) : sessionStorage.removeItem(PENDING); } catch {} };
  const remembered = () => { try { return sessionStorage.getItem(PENDING); } catch { return null; } };
  const planName = (plan) => plan === "pro" ? "Pro" : plan === "basic" ? "Basic" : "Free";
  const subscriber = () => Boolean(state.entitlements?.subscribed || state.entitlements?.payment_overdue);
  function paintPlanButtons() {
    const current = state.user ? state.entitlements?.plan : null;
    document.querySelectorAll("[data-checkout-plan]").forEach((button) => {
      const plan = button.dataset.checkoutPlan;
      button.disabled = false; button.removeAttribute("aria-busy");
      button.textContent = current === plan ? "Current plan · Manage" : state.user && subscriber() ? `Switch to ${planName(plan)}` : `Choose ${planName(plan)}`;
    });
  }
  async function loadPlans() {
    try {
      const result = await api("/billing/plans");
      plans = result.plans || []; billingReady = Boolean(result.billingEnabled);
      for (const plan of plans) {
        const card = document.querySelector(`.plan-card [data-checkout-plan="${plan.id}"]`)?.closest(".plan-card");
        if (card) card.querySelector("h3").innerHTML = `$${esc(plan.monthlyPrice)} <span>/ month</span>`;
      }
      byId("pricing-status").textContent = !billingReady ? "Payments not switched on yet" : result.billingMode === "test" ? "Test mode" : "Monthly plans";
    } catch {
      byId("pricing-status").textContent = "Pricing unavailable";
    }
  }
  async function openPortal(button) {
    button.disabled = true; button.setAttribute("aria-busy", "true"); notice("Opening your billing page…");
    try {
      const result = await api("/billing/portal", { method: "POST", body: "{}" });
      if (!result.portal_url) throw new Error("Billing portal URL is missing");
      location.assign(result.portal_url);
    } catch (error) {
      notice(`Subscription management is unavailable: ${friendly(error)}`, "error");
      button.disabled = false; button.removeAttribute("aria-busy");
    }
  }
  async function beginCheckout(plan, button) {
    if (!state.user) {
      remember(plan); state.register = true; showAuth();
      notice(`Create your account (or sign in) and we'll take you straight to the ${planName(plan)} checkout.`);
      byId("auth-panel").scrollIntoView({ behavior: "smooth", block: "center" });
      byId("auth-form").elements.email.focus({ preventScroll: true });
      return;
    }
    if (subscriber()) return openPortal(button || byId("membership-manage"));
    const buttons = document.querySelectorAll(`[data-checkout-plan="${plan}"]`);
    buttons.forEach((item) => { item.disabled = true; item.setAttribute("aria-busy", "true"); item.textContent = "Opening secure checkout…"; });
    notice("Opening Stripe's secure checkout…");
    try {
      const response = await api("/billing/checkout", { method: "POST", body: JSON.stringify({ plan }) });
      if (!response.checkout_url) throw new Error("Checkout URL missing");
      location.assign(response.checkout_url);
    } catch (error) {
      paintPlanButtons();
      notice(`Checkout didn't open: ${friendly(error)}`, "error");
    }
  }
  async function loadEntitlements() {
    if (!state.user) return;
    const params = new URLSearchParams(location.search);
    const outcome = params.get("billing");
    try {
      const checkoutSuccess = outcome === "success";
      const attempts = checkoutSuccess ? 15 : 1;
      for (let attempt = 0; attempt < attempts; attempt++) {
        state.entitlements = await api("/entitlements/me");
        if (state.entitlements.subscribed || attempt === attempts - 1) break;
        notice("Payment received by Stripe. Unlocking your plan…");
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      const plan = state.entitlements.plan || "free";
      const title = plan === "free" ? "Free workspace" : `NOVA ${planName(plan)}`;
      byId("membership-title").textContent = title;
      byId("membership-badge").textContent = plan.toUpperCase();
      byId("membership-description").textContent = state.entitlements.payment_overdue
        ? "Your last payment didn't go through. Update your card to keep backups and Pro tools."
        : state.entitlements.subscribed
          ? "Paid tools stay on in all 16 dashboards until this period ends. Manage the card or plan here instead of starting a second checkout."
          : "Start free. Basic keeps ten restorable snapshots of your work. Pro adds Command planning and Sentinel bounty records.";
      const subscription = state.entitlements.subscription;
      byId("membership-renewal").textContent = subscription?.current_period_end
        ? `${subscription.cancel_at_period_end ? "Access ends" : "Renews"} ${new Date(subscription.current_period_end * 1000).toLocaleDateString()}.`
        : "";
      byId("membership-panel").hidden = false;
      byId("membership-manage").hidden = !subscriber();
      byId("membership-manage").textContent = state.entitlements.payment_overdue ? "Update payment method" : "Manage subscription";
      byId("membership-upgrade").hidden = subscriber();
      const waiting = checkoutSuccess && !state.entitlements.subscribed;
      byId("membership-recheck").hidden = !waiting;
      const proLink = byId("pro-link");
      const target = slug === "nova-sweep" ? ["https://fleet.novacode.win/dashboard/", "Open NOVA Command"] : ["https://sweep.novacode.win/dashboard/", "Open Sentinel bounty workspace"];
      proLink.hidden = plan !== "pro"; proLink.href = target[0]; proLink.textContent = target[1];
      paintPlanButtons();
      return { outcome, waiting, title };
    } catch {
      state.entitlements = null;
      byId("membership-panel").hidden = false;
      byId("membership-title").textContent = "Plan status unavailable";
      byId("membership-description").textContent = "Your workspaces are still available. Plan details will return when billing is reachable.";
      byId("membership-badge").textContent = "CHECKING";
      byId("membership-manage").hidden = true;
    }
  }
  function announceCheckout(result) {
    if (!result?.outcome) return;
    if (result.outcome === "success") notice(result.waiting ? "Stripe hasn't confirmed the subscription yet. Wait a moment, then use “Check payment again”. Don't pay twice." : `Payment confirmed. ${result.title} is active.`, result.waiting ? "" : "success");
    if (result.outcome === "cancel") notice("Checkout closed. You have not been charged.");
    if (result.outcome === "portal") notice("Billing changes saved. Plan updates can take a few seconds.", "success");
    if (!result.waiting) history.replaceState(null, "", location.pathname);
  }
  async function downloadWorkspace() {
    if (!state.workspace) { notice("Choose a workspace before downloading it.", "error"); return; }
    const bundle = { format: "nova-workspace", schema_version: 1, app_id: slug, app_name: appName,
      exported_at: new Date().toISOString(), workspace: state.workspace };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${slug}-${state.workspace.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "workspace"}.nova.json`;
    anchor.click(); URL.revokeObjectURL(url); notice("Workspace JSON downloaded. Import it into another NOVA dashboard when you are ready.", "success");
  }
  async function importWorkspace(file) {
    if (!file) return;
    if (file.size > 65536) throw new Error("Workspace file must be 64 KB or smaller.");
    const bundle = JSON.parse(await file.text());
    if (bundle.format !== "nova-workspace" || bundle.schema_version !== 1 || bundle.app_id !== slug || !bundle.workspace || typeof bundle.workspace.data !== "object")
      throw new Error("This file is not a compatible workspace export for this NOVA app.");
    const data = JSON.parse(JSON.stringify(bundle.workspace.data));
    if (data.entries !== undefined && !Array.isArray(data.entries)) throw new Error("Workspace entries must be a list.");
    if (Array.isArray(data.entries)) data.entries = data.entries.slice(0,500).map((item) => ({
      id: crypto.randomUUID(), area: modules.some((area) => area.name === item.area) ? item.area : modules[0]?.name || "Workspace",
      title: String(item.title || "Imported item").slice(0,160), details: String(item.details || "").slice(0,4000),
      status: item.status === "done" ? "done" : "open", created_at: new Date().toISOString(),
    }));
    const name = String(bundle.workspace.name || "Imported workspace").slice(0,120);
    const result = await api("/workspaces", { method: "POST", body: JSON.stringify({ app_id: slug, name: `${name} (import)`.slice(0,120), data }) });
    await loadWorkspaces();
    state.workspace = state.workspaces.find((item) => item.workspaceId === result.workspace.workspaceId) || state.workspace;
    renderWorkspaces(); notice("Workspace imported and saved to your NOVA account.", "success");
  }
  document.querySelectorAll("[data-checkout-plan]").forEach((button) => button.addEventListener("click", () => beginCheckout(button.dataset.checkoutPlan, button)));
  const plansLoaded = loadPlans();
  addEventListener("pageshow", (event) => { if (event.persisted) paintPlanButtons(); });
  const modules = (app.modules || []).map((m) => ({ name: m[0], description: m[2] || m[1] || "Organize work for this area." }));
  const dataEntries = (workspace) => Array.isArray(workspace?.data?.entries) ? workspace.data.entries : [];

  function showAuth() {
    byId("auth-panel").hidden = false;
    byId("workspace-panel").hidden = true;
    byId("backup-panel").hidden = true;
    byId("portfolio-panel").hidden = true;
    byId("bounty-panel").hidden = true;
    byId("membership-panel").hidden = true;
    byId("locked-panel").hidden = true;
    byId("account-label").textContent = "Not signed in";
    byId("sign-out").hidden = true;
    byId("auth-title").textContent = state.register ? "Create your NOVA account" : "Sign in to continue";
    byId("display-name-field").hidden = !state.register;
    byId("auth-form").elements.password.autocomplete = state.register ? "new-password" : "current-password";
    byId("auth-submit").textContent = state.register ? "Create account" : "Sign in";
    byId("auth-mode").textContent = state.register ? "I already have an account" : "Create an account";
    if (loginRequested) requestAnimationFrame(() => {
      byId("auth-panel").scrollIntoView({ behavior: "smooth", block: "center" });
      byId("auth-form").elements.email?.focus({ preventScroll: true });
    });
  }

  function renderWorkspaces() {
    const select = byId("workspace-select");
    select.replaceChildren();
    for (const workspace of state.workspaces) {
      const option = document.createElement("option"); option.value = workspace.workspaceId; option.textContent = workspace.name; select.append(option);
    }
    select.value = state.workspace?.workspaceId || "";
    renderOverview();
    byId("workspace-empty").hidden = state.workspaces.length > 0;
    byId("areas").replaceChildren();
    if (!state.workspace) return;
    const entries = dataEntries(state.workspace);
    for (const [index, area] of modules.entries()) {
      const section = document.createElement("section"); section.className = "area";
      const areaEntries = entries.filter((entry) => entry.area === area.name);
      section.innerHTML = `<h2>${esc(area.name)}</h2><p>${esc(area.description)}</p>
        <form class="area-form panel" data-area="${esc(area.name)}"><label>New item<input name="title" required maxlength="160" placeholder="Add to ${esc(area.name)}"></label><label>Details<textarea name="details" maxlength="4000" placeholder="Notes, owner, due date, or context"></textarea></label><button class="primary">Add item</button></form>
        <div class="items">${areaEntries.length ? "" : `<p class="area-empty">Nothing here yet. Add your first item above.</p>`}${areaEntries.map((entry) => `<article class="item ${entry.status === "done" ? "done" : ""}"><div class="item-top"><strong>${esc(entry.title)}</strong><div class="item-actions"><button class="quiet" data-toggle="${esc(entry.id)}">${entry.status === "done" ? "Reopen" : "Complete"}</button><button class="quiet" data-delete="${esc(entry.id)}" aria-label="Delete ${esc(entry.title)}">Delete</button></div></div>${entry.details ? `<p>${esc(entry.details)}</p>` : ""}<p class="fine">${entry.status === "done" ? "Completed" : "Open"}</p></article>`).join("")}</div>`;
      section.querySelector("form").addEventListener("submit", async (event) => {
        event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
        const next = [...entries, { id: crypto.randomUUID(), area: area.name, title: String(fd.get("title") || "").trim(), details: String(fd.get("details") || "").trim(), status: "open", created_at: new Date().toISOString() }];
        await saveWorkspace(next, form.querySelector("button"));
      });
      section.querySelectorAll("[data-toggle]").forEach((button) => button.addEventListener("click", () => {
        const next = entries.map((entry) => entry.id === button.dataset.toggle ? { ...entry, status: entry.status === "done" ? "open" : "done" } : entry); saveWorkspace(next, button);
      }));
      section.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => {
        const next = entries.filter((entry) => entry.id !== button.dataset.delete); saveWorkspace(next, button);
      }));
      byId("areas").append(section);
    }
  }

  function renderOverview() {
    const node = byId("overview");
    if (!state.workspace) { node.innerHTML = ""; return; }
    const entries = dataEntries(state.workspace);
    const card = (label, list) => {
      const done = list.filter((item) => item.status === "done").length;
      const percent = list.length ? Math.round(done / list.length * 100) : 0;
      return `<article class="stat-card"><span>${esc(label)}</span><strong>${list.length - done} open</strong><div class="meter" aria-hidden="true"><i style="width:${percent}%"></i></div><span>${done} of ${list.length} done</span></article>`;
    };
    node.innerHTML = card("All work", entries) + modules.map((area) => card(area.name, entries.filter((item) => item.area === area.name))).join("");
  }

  const starterEntries = () => [...document.querySelectorAll(".site-dashboard-workflow article strong")].map((step, index) => ({
    id: crypto.randomUUID(), area: modules[index % modules.length]?.name || "Workspace", title: step.textContent, details: "", status: "open", created_at: new Date().toISOString() }));

  async function saveWorkspace(entries, button) {
    if (!state.workspace) return;
    if (button) button.disabled = true;
    try {
      const payload = await api(`/workspaces/${encodeURIComponent(state.workspace.workspaceId)}`, { method: "PATCH", body: JSON.stringify({ data: { ...state.workspace.data, entries } }) });
      state.workspace = payload.workspace;
      state.workspaces = state.workspaces.map((item) => item.workspaceId === state.workspace.workspaceId ? state.workspace : item);
      notice("Workspace saved.", "success"); renderWorkspaces();
    } catch (error) { notice(`Could not save this workspace: ${error.message}`, "error"); if (button) button.disabled = false; }
  }

  async function loadWorkspaces() {
    byId("auth-panel").hidden = true;
    byId("account-label").textContent = state.user?.display_name || state.user?.email || "Signed in";
    byId("sign-out").hidden = false;
    notice(`Signed in as ${state.user?.email || "your NOVA account"}. Work here is private to ${appName}.`, "success");
    const checkout = await loadEntitlements();
    announceCheckout(checkout);
    const locked = Boolean(state.entitlements?.paid_required && !state.entitlements.subscribed);
    byId("locked-panel").hidden = !locked;
    const freeCard = document.querySelector("[data-free-features]")?.closest(".plan-card");
    if (freeCard) freeCard.hidden = Boolean(state.entitlements?.paid_required);
    const pending = remembered(); remember(null);
    if (pending && !subscriber()) { await plansLoaded; beginCheckout(pending); }
    if (locked) {
      for (const id of ["workspace-panel", "backup-panel", "portfolio-panel", "bounty-panel"]) byId(id).hidden = true;
      return;
    }
    const payload = await api(`/workspaces?app_id=${encodeURIComponent(slug)}`);
    state.workspaces = payload.workspaces || [];
    state.workspace = state.workspaces.find((item) => item.workspaceId === state.workspace?.workspaceId) || state.workspaces[0] || null;
    byId("workspace-panel").hidden = false;
    renderWorkspaces();
    byId("backup-panel").hidden = false;
    const hasBasic = ["basic", "pro"].includes(state.entitlements?.plan);
    byId("backup-upgrade").hidden = hasBasic;
    byId("backup-versions").hidden = !hasBasic;
    byId("backup-controls").hidden = !hasBasic;
    byId("backup-list").hidden = !hasBasic;
    if (hasBasic) await loadBackups();
    if (slug === "nova-fleet") { byId("portfolio-panel").hidden = false; await loadPortfolio(); }
    if (slug === "nova-sweep") await renderBounty();
    await renderAdmin();
  }

  async function loadBackups() {
    if (!state.user) return;
    const versionSelect = byId("backup-version");
    const versions = await api(`/backups/versions?app_id=${encodeURIComponent(slug)}`);
    versionSelect.replaceChildren();
    byId("backup-versions").innerHTML = (versions.versions || []).map((item) =>
      `<article class="version-card"><strong>${esc(item.label)}</strong><span>${esc(item.backupCount)} snapshots</span><span class="fine">${item.latestBackup ? `Latest ${esc(new Date(item.latestBackup).toLocaleString())}` : "No backup yet"}</span></article>`
    ).join("");
    for (const item of versions.versions || []) {
      const option = document.createElement("option"); option.value = String(item.version); option.textContent = `${item.label} · ${item.backupCount} backups`; versionSelect.append(option);
    }
    const backupQuery = state.workspace ? `?app_id=${encodeURIComponent(slug)}&workspace_id=${encodeURIComponent(state.workspace.workspaceId)}` : `?app_id=${encodeURIComponent(slug)}`;
    const payload = await api(`/backups${backupQuery}`);
    state.backups = payload.backups || [];
    byId("create-backup").disabled = !state.workspace;
    byId("backup-list").innerHTML = state.backups.length ? state.backups.map((backup) =>
      `<article class="item backup-item"><div class="item-top"><strong>${esc(backup.label)} · NOVA ${esc(backup.version)}</strong><button class="quiet" data-restore-backup="${esc(backup.backupId)}">Restore</button></div><p>${esc(backup.dataBytes)} bytes · ${esc(new Date(backup.createdAt).toLocaleString())}</p></article>`
    ).join("") : `<p class="fine">${state.workspace ? "No snapshots for this workspace yet." : "Create a workspace above before saving its first snapshot."}</p>`;
    byId("backup-list").querySelectorAll("[data-restore-backup]").forEach((button) => button.addEventListener("click", async () => {
      if (!confirm("Restore this snapshot? The current workspace will be saved as a safety snapshot first.")) return;
      button.disabled = true;
      try { await api(`/backups/${encodeURIComponent(button.dataset.restoreBackup)}/restore`, { method:"POST", body:JSON.stringify({ confirm:true }) }); await loadWorkspaces(); notice("Snapshot restored. A safety snapshot was also created.","success"); }
      catch (error) { notice(`Could not restore snapshot: ${error.message}`,"error"); button.disabled=false; }
    }));
  }

  async function loadPortfolio() {
    const portfolio = await api("/apps");
    const apps = portfolio.apps || [];
    const versions = portfolio.versions || [];
    const bounty = portfolio.bounty || {};
    byId("portfolio-summary").innerHTML = [
      ["NOVA products", apps.length],
      ["Workspaces", apps.reduce((sum,item)=>sum+Number(item.workspaceCount||0),0)],
      ["Saved backups", apps.reduce((sum,item)=>sum+Number(item.backupCount||0),0)],
      ["Bounty records", bounty.findingsRecorded || 0],
    ].map(([label,value])=>`<article class="stat-card"><span>${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
    byId("portfolio-apps").innerHTML = apps.map((item)=>`<a class="portfolio-card" href="${esc(item.url)}/dashboard/"><span class="eyebrow">${esc(item.category)}</span><strong>${esc(item.name)}</strong><span>${esc(item.workspaceCount)} workspaces · ${esc(item.backupCount)} backups</span><span class="fine">${item.latestBackup ? `Latest backup ${esc(new Date(item.latestBackup).toLocaleDateString())}` : "No backup yet"}</span></a>`).join("");
    byId("portfolio-versions").innerHTML = versions.map((item)=>`<article class="version-card"><strong>${esc(item.label)}</strong><span>${esc(item.backupCount)} snapshots across your apps</span><span class="fine">${item.latestBackup ? `Latest ${esc(new Date(item.latestBackup).toLocaleString())}` : "No backup yet"}</span></article>`).join("");
    const isPro = state.entitlements?.plan === "pro";
    byId("automation-panel").hidden = !isPro;
    byId("command-upgrade").hidden = isPro;
    if (isPro) {
      const [programPayload,taskPayload] = await Promise.all([api("/bounty/programs"),api("/command/tasks")]);
      state.programs = programPayload.programs || [];
      const programSelect = byId("agent-program");
      programSelect.replaceChildren();
      const emptyProgram=document.createElement("option"); emptyProgram.value=""; emptyProgram.textContent="No target program"; programSelect.append(emptyProgram);
      for (const program of state.programs) { const option=document.createElement("option"); option.value=program.programId; option.textContent=`${program.name} · ${program.scopeReviewStatus}`; programSelect.append(option); }
      renderTasks(taskPayload.tasks || []);
    }
  }

  function renderTasks(tasks) {
    byId("agent-tasks").innerHTML = tasks.length ? tasks.map((task)=>`<article class="item"><div class="item-top"><strong>${esc(task.kind)} · ${esc(task.status)}</strong><span class="fine">${esc(new Date(task.created).toLocaleString())}</span></div><p>${esc(task.payload?.goal || task.payload?.topic || "Bounded review")}</p><details><summary>Review result</summary><pre>${esc(JSON.stringify(task.result,null,2))}</pre></details></article>`).join("") : `<p class="fine">No agent tasks have run yet.</p>`;
  }

  async function refreshTasks() { const payload=await api("/command/tasks"); renderTasks(payload.tasks||[]); }

  async function renderAdmin() {
    if (slug !== "nova-fleet" || state.user?.role !== "admin") return;
    byId("admin-panel").hidden = false;
    try {
      const overview = await api("/admin/overview");
      byId("admin-stats").innerHTML = [
        ["Accounts", overview.identity.users], ["Workspaces", overview.identity.workspaces],
        ["Active subscriptions", overview.billing.activeSubscriptions], ["Authorized programs", overview.bounty.programs],
        ["Draft findings", overview.bounty.draftFindings], ["Billing", overview.billing.billingEnabled ? overview.billing.billingMode : "disabled"],
      ].map(([label, value]) => `<article class="item"><span class="fine">${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
      byId("admin-apps").innerHTML = (overview.apps || []).map((item) => `<a class="item" href="${esc(item.url)}"><strong>${esc(item.id)}</strong><span class="fine">Open product ↗</span></a>`).join("");
      notice("Admin overview refreshed.", "success");
    } catch (error) { notice(`Admin overview unavailable: ${error.message}`, "error"); }
  }

  async function renderBounty() {
    if (slug !== "nova-sweep" || (state.entitlements?.paid_required && !state.entitlements.subscribed)) return;
    byId("bounty-panel").hidden = false;
    const isPro = state.entitlements?.plan === "pro";
    byId("bounty-locked").hidden = isPro;
    byId("bounty-stats").hidden = !isPro;
    byId("bounty-content").hidden = !isPro;
    if (!isPro) { byId("bounty-plan-status").textContent = "Pro required"; return; }
    byId("bounty-content").hidden = false;
    byId("bounty-plan-status").textContent = "Private records · scope review required";
    try { await loadBounty(); }
    catch (error) { notice(`Could not load bounty records: ${error.message}`, "error"); }
  }

  async function loadBounty() {
    const [programs, findings, stats, targets] = await Promise.all([api("/bounty/programs"), api("/bounty/findings"), api("/bounty/stats"), api("/bounty/targets")]);
    state.programs = programs.programs || []; state.findings = findings.findings || [];
    byId("bounty-stats").innerHTML = [
      ["Active programs",stats.activePrograms||0], ["Scope review needed",stats.scopeReviewRequired||0],
      ["Declared targets",stats.declaredTargets||0], ["Findings recorded",stats.findingsRecorded||0],
      ["Confirmed by reviewer",stats.confirmedFindings||0], ["Critical / high",Number(stats.findingsBySeverity?.critical||0)+Number(stats.findingsBySeverity?.high||0)],
    ].map(([label,value])=>`<article class="stat-card"><span>${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
    const select = byId("finding-form").elements.program_id; select.replaceChildren();
    for (const program of state.programs) { const option = document.createElement("option"); option.value = program.programId; option.textContent = program.name; select.append(option); }
    byId("program-list").innerHTML = state.programs.length ? state.programs.map((p) => `<article class="item"><div class="item-top"><strong>${esc(p.name)}</strong><span class="badge">${esc(p.scopeReviewStatus)}</span></div><p><a href="${esc(p.programUrl)}" target="_blank" rel="noopener noreferrer">Program policy ↗</a> · scope ${esc(p.scopeVersion)}</p><p>${p.assets.length} included hosts${p.excludedAssets?.length ? ` · ${p.excludedAssets.length} excluded` : ""} · expires ${esc(new Date(p.expiresAt).toLocaleDateString())}</p>${p.scopeReviewStatus === "needs_review" ? `<button class="quiet" data-review-scope="${esc(p.programId)}">I reviewed this exact scope</button>` : ""}</article>`).join("") : `<p class="fine">No programs saved yet.</p>`;
    byId("target-list").innerHTML = (targets.targets || []).length ? targets.targets.map((item)=>`<article class="item"><div class="item-top"><strong>${esc(item.asset)}</strong><span class="badge">${esc(item.scope)} · ${esc(item.reviewStatus)}</span></div><p>${esc(item.program)} · scope ${esc(item.scopeVersion)} · expires ${esc(new Date(item.expiresAt).toLocaleDateString())}</p></article>`).join("") : `<p class="fine">No program targets have been added.</p>`;
    byId("finding-list").innerHTML = state.findings.length ? state.findings.map((f) => `<article class="item"><div class="item-top"><strong>${esc(f.title)}</strong><span class="badge">${esc(f.severity)} · ${esc(f.status)}</span></div><p>${esc(f.asset)}</p><p>${esc(f.summary)}</p></article>`).join("") : `<p class="fine">No draft findings saved yet.</p>`;
    byId("program-list").querySelectorAll("[data-review-scope]").forEach((button)=>button.addEventListener("click",async()=>{
      if(!confirm("Confirm you reviewed this program's current written scope and exclusions? This does not authorize automated testing."))return;
      button.disabled=true;
      try{await api(`/bounty/programs/${encodeURIComponent(button.dataset.reviewScope)}/review`,{method:"POST",body:JSON.stringify({scope_review_status:"verified",review_confirmed:true})});await loadBounty();notice("Scope marked reviewed. No external tests were run.","success");}
      catch(error){notice(`Scope review failed: ${error.message}`,"error");button.disabled=false;}
    }));
  }

  byId("auth-mode").addEventListener("click", () => { state.register = !state.register; showAuth(); });
  byId("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
    const payload = { email: String(fd.get("email") || "").trim(), password: String(fd.get("password") || ""), ...(state.register ? { display_name: String(fd.get("display_name") || "").trim() } : {}) };
    try { await api(state.register ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify(payload) }); const result = await api("/auth/me"); state.user = result.user; form.reset(); await loadWorkspaces(); await renderBounty(); }
    catch (error) { notice(`Account request failed: ${friendly(error)}`, "error"); }
  });
  byId("sign-out").addEventListener("click", async () => { try { await api("/auth/logout", { method: "POST", body: "{}" }); } catch {} state.user = null; state.workspaces = []; state.workspace = null; state.entitlements = null; remember(null); paintPlanButtons(); showAuth(); byId("bounty-panel").hidden = true; notice("Signed out."); });
  byId("download-workspace").addEventListener("click", () => downloadWorkspace());
  byId("import-workspace-file").addEventListener("change", async (event) => { try { await importWorkspace(event.currentTarget.files?.[0]); } catch (error) { notice(`Could not import workspace: ${error.message}`, "error"); } finally { event.currentTarget.value = ""; } });
  byId("membership-manage").addEventListener("click", () => openPortal(byId("membership-manage")));
  byId("membership-recheck").addEventListener("click", () => loadWorkspaces().catch((error) => notice(friendly(error), "error")));
  byId("quick-start").addEventListener("click", async () => {
    const button = byId("quick-start"); button.disabled = true;
    try { await api("/workspaces", { method: "POST", body: JSON.stringify({ app_id: slug, name: "My first workspace", data: { entries: starterEntries() } }) }); await loadWorkspaces(); notice("Workspace created with a starter checklist. Edit it to fit your work.", "success"); }
    catch (error) { notice(`Could not create workspace: ${friendly(error)}`, "error"); }
    finally { button.disabled = false; }
  });
  byId("auth-benefits").innerHTML = modules.map((area) => `<li><strong>${esc(area.name)}</strong>${esc(area.description)}</li>`).join("");
  byId("create-workspace").addEventListener("click", async () => {
    const input = byId("new-workspace-name"); const name = input.value.trim(); if (!name) { input.focus(); return; }
    try { await api("/workspaces", { method: "POST", body: JSON.stringify({ app_id: slug, name, data: { entries: [] } }) }); input.value = ""; await loadWorkspaces(); }
    catch (error) { notice(`Could not create workspace: ${error.message}`, "error"); }
  });
  byId("create-backup").addEventListener("click", async () => {
    if (!state.workspace) { notice("Create a workspace before saving a snapshot.", "error"); return; }
    const button=byId("create-backup"); button.disabled=true;
    try { const result=await api("/backups",{method:"POST",body:JSON.stringify({workspace_id:state.workspace.workspaceId,version_no:Number(byId("backup-version").value)})}); await loadBackups(); notice(`NOVA ${result.backup.version} snapshot saved.`,"success"); }
    catch(error){notice(`Could not save snapshot: ${error.message}`,"error");}
    finally{button.disabled=!state.workspace;}
  });
  byId("refresh-backups").addEventListener("click",()=>loadBackups().catch((error)=>notice(`Could not load backups: ${error.message}`,"error")));
  byId("refresh-portfolio").addEventListener("click",()=>loadPortfolio().catch((error)=>notice(`Could not load NOVA portfolio: ${error.message}`,"error")));
  byId("refresh-tasks").addEventListener("click",()=>refreshTasks().catch((error)=>notice(`Could not load agent tasks: ${error.message}`,"error")));
  byId("agent-task-form").addEventListener("submit",async(event)=>{
    event.preventDefault(); const form=event.currentTarget; const fd=new FormData(form); const agent=String(fd.get("agent")||"product"); const programId=String(fd.get("program_id")||"");
    if((agent==="bounty"||agent==="security")&&!programId){notice("Choose a saved bounty program before requesting a scoped security review.","error");return;}
    const kind=agent==="swarm"?"swarm_review":agent==="bounty"?"bounty_plan":agent==="security"?"security_review":"agent_plan";
    try{const task=await api("/command/tasks",{method:"POST",body:JSON.stringify({kind,payload:{agent:agent==="swarm"?"security":agent,goal:String(fd.get("goal")||"").trim(),app:slug,program_id:programId}})});await refreshTasks();notice(`Review recorded as ${task.status}. No external requests were made.`,task.status==="completed"?"success":"");}
    catch(error){notice(`Could not create review: ${error.message}`,"error");}
  });
  byId("workspace-select").addEventListener("change", () => { state.workspace = state.workspaces.find((w) => w.workspaceId === byId("workspace-select").value) || null; renderWorkspaces(); });
  byId("refresh-bounty")?.addEventListener("click", () => loadBounty().catch((e) => notice(`Could not refresh bounty workspace: ${e.message}`, "error")));
  byId("refresh-admin")?.addEventListener("click", renderAdmin);
  byId("program-form")?.addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
    const payload = { name: String(fd.get("name") || "").trim(), program_url: String(fd.get("program_url") || "").trim(), policy_url:String(fd.get("policy_url")||"").trim(), policy_snapshot_id:String(fd.get("policy_snapshot_id")||"").trim(), scope_version: String(fd.get("scope_version") || "").trim(), expires_at: new Date(String(fd.get("expires_at"))).toISOString(), assets: String(fd.get("assets") || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean), excluded_assets:String(fd.get("excluded_assets")||"").split(/\r?\n/).map((x)=>x.trim()).filter(Boolean), authorization_confirmed: fd.get("authorization_confirmed") === "on" };
    try { await api("/bounty/programs", { method: "POST", body: JSON.stringify(payload) }); form.reset(); byId("policy-snapshot-id").value=""; await loadBounty(); notice("Program scope saved for review. No testing was started.", "success"); } catch (error) { notice(`Could not save program: ${error.message}`, "error"); }
  });
  byId("import-policy")?.addEventListener("click",async()=>{
    const form=byId("program-form");const policyUrl=String(new FormData(form).get("policy_url")||"").trim();
    if(!policyUrl){notice("Enter a public policy URL from a supported bounty platform first.","error");return;}
    const button=byId("import-policy");button.disabled=true;byId("policy-import-status").textContent="Fetching public policy…";
    try{const result=await api("/bounty/policy/import",{method:"POST",body:JSON.stringify({policy_url:policyUrl})});byId("policy-snapshot-id").value=result.policySnapshotId;byId("policy-excerpt").value=result.excerpt||"";const assetsField=form.elements.assets;if(!assetsField.value&&result.candidateAssets?.length)assetsField.value=result.candidateAssets.join("\n");byId("policy-import-status").textContent=`Fetched ${result.candidateAssets.length} candidate hosts. Review policy and set exact included/excluded scope manually.`;}
    catch(error){byId("policy-import-status").textContent=`Policy import failed: ${error.message}`;}
    finally{button.disabled=false;}
  });
  byId("finding-form")?.addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
    const payload = Object.fromEntries(["program_id","asset","title","severity","summary"].map((key) => [key, String(fd.get(key) || "").trim()]));
    try { await api("/bounty/findings", { method: "POST", body: JSON.stringify(payload) }); form.reset(); await loadBounty(); notice("Private draft finding saved.", "success"); } catch (error) { notice(`Could not save finding: ${error.message}`, "error"); }
  });

  const shell = document.querySelector(".app-shell");
  const sideToggle = byId("sidebar-toggle");
  const sideKey = "nova-sidebar";
  const setSidebar = (open, persist = true) => {
    shell.classList.toggle("is-collapsed", !open);
    sideToggle.setAttribute("aria-expanded", String(open));
    sideToggle.textContent = open ? "Hide sidebar" : "Show sidebar";
    if (persist) { try { localStorage.setItem(sideKey, open ? "open" : "closed"); } catch {} }
  };
  let stored = null;
  try { stored = localStorage.getItem(sideKey); } catch {}
  setSidebar(stored ? stored === "open" : matchMedia("(min-width: 960px)").matches, false);
  sideToggle.addEventListener("click", () => setSidebar(shell.classList.contains("is-collapsed")));
  const jumps = [
    ["Plan", "membership-panel"],
    ["Workspace", "workspace-panel"],
    ["Fleet", "portfolio-panel"],
    ["Backups", "backup-panel"],
    ["Command", "automation-panel"],
    ["Bounty", "bounty-panel"],
    ["Billing", "pricing-panel"],
    ["Admin", "admin-panel"],
    ["New workspace", "new-workspace-name"],
    ["Sign out", "sign-out"]
  ];
  const go = (id) => {
    const node = byId(id);
    if (!node || node.hidden) { notice("That section is not open yet. Sign in or pick a plan first.", "error"); return; }
    if (id === "new-workspace-name") node.focus();
    if (id === "sign-out") { node.click(); return; }
    node.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelectorAll(".side-nav button").forEach((button) => button.toggleAttribute("aria-current", button.dataset.jump === id));
  };
  document.querySelectorAll(".side-nav button").forEach((button) => button.addEventListener("click", () => go(button.dataset.jump)));
  const palette = byId("command-palette");
  const commandInput = byId("command-input");
  const commandList = byId("command-list");
  let commandIndex = 0;
  const renderCommands = () => {
    const query = commandInput.value.trim().toLowerCase();
    const items = jumps.filter(([label]) => label.toLowerCase().includes(query));
    commandList.innerHTML = items.map(([label, id], index) => `<li><button type="button" data-cmd="${id}" aria-selected="${index === commandIndex}">${esc(label)}</button></li>`).join("") || "<li><button type='button' disabled>No matches</button></li>";
    commandList.querySelectorAll("button[data-cmd]").forEach((button) => button.addEventListener("click", () => { closePalette(); go(button.dataset.cmd); }));
  };
  const openPalette = () => { palette.hidden = false; commandIndex = 0; commandInput.value = ""; renderCommands(); commandInput.focus(); };
  const closePalette = () => { palette.hidden = true; };
  byId("command-open").addEventListener("click", openPalette);
  palette.addEventListener("click", (event) => { if (event.target === palette) closePalette(); });
  commandInput.addEventListener("input", () => { commandIndex = 0; renderCommands(); });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); palette.hidden ? openPalette() : closePalette(); return; }
    if (palette.hidden) return;
    const buttons = [...commandList.querySelectorAll("button[data-cmd]")];
    if (event.key === "Escape") { event.preventDefault(); closePalette(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); commandIndex = Math.min(commandIndex + 1, Math.max(buttons.length - 1, 0)); renderCommands(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); commandIndex = Math.max(commandIndex - 1, 0); renderCommands(); }
    else if (event.key === "Enter" && buttons[commandIndex]) { event.preventDefault(); closePalette(); go(buttons[commandIndex].dataset.cmd); }
  });

  (async () => {
    if (new URLSearchParams(location.search).get("billing") === "cancel") remember(null);
    try { const me = await api("/auth/me"); state.user = me.user; await loadWorkspaces(); await renderBounty(); if (location.hash === "#pricing-panel") byId("pricing-panel").scrollIntoView(); }
    catch (error) {
      if (error.status === 401) { showAuth(); notice("Sign in or create a NOVA account to open your private workspace."); }
      else { showAuth(); byId("auth-form").querySelectorAll("input,button").forEach((el) => { el.disabled = true; }); notice("The NOVA platform API is not connected. Configure this app's PLATFORM_API_URL and API service before enabling account access.", "error"); }
    }
  })();
})();
