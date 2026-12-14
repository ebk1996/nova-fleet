(() => {
  "use strict";
  const app = window.NOVA_APP;
  const byId = (id) => document.getElementById(id);
  const slug = app?.slug;
  const loginRequested = new URLSearchParams(location.search).get("login") === "1";
  if (!app || !slug) return;
  const state = { user: null, workspaces: [], workspace: null, register: false, programs: [], findings: [], hasPro: false };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const notice = (message, kind = "") => { const node = byId("notice"); node.textContent = message; node.className = `notice ${kind}`; };
  const api = async (path, options = {}) => {
    const response = await fetch(`/api/v1${path}`, { credentials: "include", cache: "no-store", ...options,
      headers: { "Accept": "application/json", ...(options.body ? {"Content-Type":"application/json"} : {}), ...(options.headers || {}) } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(payload.error || `Request failed (${response.status})`), { status: response.status });
    return payload;
  };
  const appName = app.name || app.brand;
  byId("brand-name").textContent = appName;
  byId("product-title").textContent = `${appName} workspace`;
  byId("product-category").textContent = app.category || "NOVA WORKSPACE";
  byId("product-description").textContent = app.description || app.tagline || "A private workspace for your team.";
  async function loadPlans() {
    try {
      const result = await api("/billing/plans");
      for (const plan of result.plans || []) {
        if (plan.id === "default") {
          const price = document.querySelector("[data-default-plan-price]");
          if (price) price.textContent = Number(plan.monthlyPrice) === 0 ? "Free" : `$${esc(plan.monthlyPrice)} / month`;
          continue;
        }
        const buttons = document.querySelectorAll(`[data-checkout-plan="${plan.id}"]`);
        const card = document.querySelector(`.plan-card [data-checkout-plan="${plan.id}"]`)?.closest(".plan-card");
        if (!buttons.length || !card) continue;
        card.querySelector("h3").innerHTML = `$${esc(plan.monthlyPrice)} <span>/ month</span>`;
        buttons.forEach((button) => { button.disabled = !plan.available; });
      }
      byId("pricing-status").textContent = "Monthly plans";
    } catch {
      byId("pricing-status").textContent = "Pricing unavailable";
    }
  }
  async function beginCheckout(plan) {
    if (!state.user) {
      notice("Sign in or create a NOVA account to choose a plan.");
      byId("auth-panel").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const buttons = document.querySelectorAll(`[data-checkout-plan="${plan}"]`);
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const response = await api("/billing/checkout", { method: "POST", body: JSON.stringify({ plan }) });
      if (!response.checkout_url) throw new Error("Checkout URL missing");
      location.assign(response.checkout_url);
    } catch (error) {
      notice(`Checkout unavailable: ${error.message}`, "error");
      buttons.forEach((button) => { button.disabled = false; });
    }
  }
  document.querySelectorAll("[data-checkout-plan]").forEach((button) => button.addEventListener("click", () => beginCheckout(button.dataset.checkoutPlan)));
  loadPlans();
  const modules = (app.modules || []).map((m) => ({ name: m[0], description: m[2] || m[1] || "Organize work for this area." }));
  const dataEntries = (workspace) => Array.isArray(workspace?.data?.entries) ? workspace.data.entries : [];

  function showAuth() {
    byId("auth-panel").hidden = false;
    byId("workspace-panel").hidden = true;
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
    byId("workspace-empty").hidden = state.workspaces.length > 0;
    byId("areas").replaceChildren();
    if (!state.workspace) return;
    const entries = dataEntries(state.workspace);
    for (const [index, area] of modules.entries()) {
      const section = document.createElement("section"); section.className = "area";
      const areaEntries = entries.filter((entry) => entry.area === area.name);
      section.innerHTML = `<h2>${esc(area.name)}</h2><p>${esc(area.description)}</p>
        <form class="area-form panel" data-area="${esc(area.name)}"><label>New item<input name="title" required maxlength="160" placeholder="Add to ${esc(area.name)}"></label><label>Details<textarea name="details" maxlength="4000" placeholder="Notes, owner, due date, or context"></textarea></label><button class="primary">Add item</button></form>
        <div class="items">${areaEntries.map((entry) => `<article class="item"><div class="item-top"><strong>${esc(entry.title)}</strong><div class="item-actions"><button class="quiet" data-toggle="${esc(entry.id)}">${entry.status === "done" ? "Reopen" : "Complete"}</button><button class="quiet" data-delete="${esc(entry.id)}" aria-label="Delete ${esc(entry.title)}">Delete</button></div></div>${entry.details ? `<p>${esc(entry.details)}</p>` : ""}<p class="fine">${entry.status === "done" ? "Completed" : "Open"}</p></article>`).join("")}</div>`;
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
    const payload = await api(`/workspaces?app_id=${encodeURIComponent(slug)}`);
    state.workspaces = payload.workspaces || [];
    state.workspace = state.workspaces[0] || null;
    byId("workspace-panel").hidden = false; byId("auth-panel").hidden = true;
    byId("account-label").textContent = state.user?.display_name || state.user?.email || "Signed in";
    byId("sign-out").hidden = false;
    notice(`Signed in as ${state.user?.email || "your NOVA account"}. Work here is private to ${appName}.`, "success");
    renderWorkspaces();
    await renderAdmin();
  }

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
    if (slug !== "nova-sweep") return;
    byId("bounty-panel").hidden = false;
    if (!state.user) { byId("bounty-plan-status").textContent = "Sign in required"; byId("bounty-locked").hidden = false; return; }
    try {
      const returningFromCheckout = new URLSearchParams(location.search).get("billing") === "success";
      const attempts = returningFromCheckout ? 7 : 1;
      for (let attempt = 0; attempt < attempts; attempt++) {
        const entitlements = await api("/entitlements/me");
        state.hasPro = (entitlements.entitlements || []).some((item) => item.product_id === "novasweep" && (!item.plan || item.plan === "pro") && item.active && item.status === "active");
        if (state.hasPro || attempt === attempts - 1) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      byId("bounty-plan-status").textContent = state.hasPro ? "Pro membership active" : "Pro membership required";
      byId("bounty-locked").hidden = state.hasPro; byId("bounty-content").hidden = !state.hasPro;
      if (state.hasPro) await loadBounty();
      else if (returningFromCheckout) notice("Checkout returned successfully. Waiting for the signed Stripe subscription event before enabling Pro access.");
    } catch (error) { byId("bounty-plan-status").textContent = "Membership unavailable"; byId("bounty-locked").hidden = false; notice(`Pro membership could not be checked: ${error.message}`, "error"); }
  }

  async function loadBounty() {
    const [programs, findings] = await Promise.all([api("/bounty/programs"), api("/bounty/findings")]);
    state.programs = programs.programs || []; state.findings = findings.findings || [];
    const select = byId("finding-form").elements.program_id; select.replaceChildren();
    for (const program of state.programs) { const option = document.createElement("option"); option.value = program.programId; option.textContent = program.name; select.append(option); }
    byId("program-list").innerHTML = state.programs.length ? state.programs.map((p) => `<article class="item"><strong>${esc(p.name)}</strong><p>${esc(p.programUrl)} · scope ${esc(p.scopeVersion)}</p><p class="fine">Expires ${esc(new Date(p.expiresAt).toLocaleDateString())} · ${p.assets.length} authorized assets</p></article>`).join("") : `<p class="fine">No programs saved yet.</p>`;
    byId("finding-list").innerHTML = state.findings.length ? state.findings.map((f) => `<article class="item"><div class="item-top"><strong>${esc(f.title)}</strong><span class="badge">${esc(f.severity)} · ${esc(f.status)}</span></div><p>${esc(f.asset)}</p><p>${esc(f.summary)}</p></article>`).join("") : `<p class="fine">No draft findings saved yet.</p>`;
  }

  byId("auth-mode").addEventListener("click", () => { state.register = !state.register; showAuth(); });
  byId("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
    const payload = { email: String(fd.get("email") || "").trim(), password: String(fd.get("password") || ""), ...(state.register ? { display_name: String(fd.get("display_name") || "").trim() } : {}) };
    try { await api(state.register ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify(payload) }); const result = await api("/auth/me"); state.user = result.user; await loadWorkspaces(); await renderBounty(); }
    catch (error) { notice(error.status === 409 ? "An account already exists for this email. Sign in instead." : `Account request failed: ${error.message}`, "error"); }
  });
  byId("sign-out").addEventListener("click", async () => { try { await api("/auth/logout", { method: "POST", body: "{}" }); } catch {} state.user = null; state.workspaces = []; state.workspace = null; showAuth(); byId("bounty-panel").hidden = true; notice("Signed out."); });
  byId("create-workspace").addEventListener("click", async () => {
    const input = byId("new-workspace-name"); const name = input.value.trim(); if (!name) { input.focus(); return; }
    try { await api("/workspaces", { method: "POST", body: JSON.stringify({ app_id: slug, name, data: { entries: [] } }) }); input.value = ""; await loadWorkspaces(); }
    catch (error) { notice(`Could not create workspace: ${error.message}`, "error"); }
  });
  byId("workspace-select").addEventListener("change", () => { state.workspace = state.workspaces.find((w) => w.workspaceId === byId("workspace-select").value) || null; renderWorkspaces(); });
  byId("refresh-bounty")?.addEventListener("click", () => loadBounty().catch((e) => notice(`Could not refresh bounty workspace: ${e.message}`, "error")));
  byId("refresh-admin")?.addEventListener("click", renderAdmin);
  byId("program-form")?.addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
    const payload = { name: String(fd.get("name") || "").trim(), program_url: String(fd.get("program_url") || "").trim(), scope_version: String(fd.get("scope_version") || "").trim(), expires_at: new Date(String(fd.get("expires_at"))).toISOString(), assets: String(fd.get("assets") || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean), authorization_confirmed: fd.get("authorization_confirmed") === "on" };
    try { await api("/bounty/programs", { method: "POST", body: JSON.stringify(payload) }); form.reset(); await loadBounty(); notice("Authorized program scope saved.", "success"); } catch (error) { notice(`Could not save program: ${error.message}`, "error"); }
  });
  byId("finding-form")?.addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const fd = new FormData(form);
    const payload = Object.fromEntries(["program_id","asset","title","severity","summary"].map((key) => [key, String(fd.get(key) || "").trim()]));
    try { await api("/bounty/findings", { method: "POST", body: JSON.stringify(payload) }); form.reset(); await loadBounty(); notice("Private draft finding saved.", "success"); } catch (error) { notice(`Could not save finding: ${error.message}`, "error"); }
  });

  (async () => {
    try { const me = await api("/auth/me"); state.user = me.user; await loadWorkspaces(); await renderBounty(); }
    catch (error) {
      if (error.status === 401) { showAuth(); notice("Sign in or create a NOVA account to open your private workspace."); }
      else { showAuth(); byId("auth-form").querySelectorAll("input,button").forEach((el) => { el.disabled = true; }); notice("The NOVA platform API is not connected. Configure this app's PLATFORM_API_URL and API service before enabling account access.", "error"); }
    }
  })();
})();
