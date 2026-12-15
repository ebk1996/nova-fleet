(() => {
  "use strict";
  const mount = async () => {
    const host = document.querySelector("[data-fleet-console]") || document.getElementById("fleet-custom-console");
    if (!host) return;
    let cfg = null;
    try {
      const r = await fetch("/fleet-console.json", { cache: "no-store" });
      if (r.ok) cfg = await r.json();
    } catch (_) {}
    if (!cfg) return;

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

    const planes = (cfg.reference_planes || []).map((p) => `<button type="button" class="fleet-plane-btn" data-plane="${esc(p)}">${esc(p)}</button>`).join("");
    const feats = (cfg.features || []).map((f) => `<li>${esc(f)}</li>`).join("");
    const loops = (cfg.acquisition_and_retention?.retention_loops || []).map((l) => `<li>${esc(l)}</li>`).join("");
    const stages = (cfg.sentinel_workflow?.pipeline || []).map((s) => `<span class="fleet-stage">${esc(s)}</span>`).join(" → ");

    host.innerHTML = `
      <div class="fleet-console" data-app="${esc(cfg.app_id)}">
        <div class="fleet-console-header">
          <div>
            <span class="fleet-kicker">NOVA FLEET • ${esc(cfg.app_id)}</span>
            <h2>${esc(cfg.brand)} Developer &amp; Retention Console</h2>
            <p>${esc(cfg.tagline)}</p>
          </div>
          <div class="fleet-planes" role="group" aria-label="Reference Cloud Planes">${planes}</div>
        </div>
        <div class="fleet-console-grid">
          <article class="fleet-panel">
            <h3>Product &amp; Developer Capabilities</h3>
            <ul>${feats}</ul>
            <p class="fleet-meta">North Star: <code>${esc(cfg.acquisition_and_retention?.north_star_metric || "")}</code></p>
          </article>
          <article class="fleet-panel">
            <h3>Customer Acquisition &amp; Retention</h3>
            <ul>${loops}</ul>
            <p class="fleet-meta">Channels: <code>${esc((cfg.acquisition_and_retention?.acquisition_channels || []).join(", "))}</code></p>
          </article>
          <article class="fleet-panel">
            <h3>Sentinel Triage &amp; Policy Guardrail</h3>
            <p>Mode: <strong>${esc(cfg.sentinel_workflow?.mode || "review-gated")}</strong></p>
            <div class="fleet-stages">${stages}</div>
          </article>
        </div>
      </div>
    `;

    host.querySelectorAll(".fleet-plane-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        host.querySelectorAll(".fleet-plane-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        host.setAttribute("data-selected-plane", btn.getAttribute("data-plane") || "all");
      });
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
