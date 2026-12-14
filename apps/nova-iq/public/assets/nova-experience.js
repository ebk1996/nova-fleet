
import React from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";

const h = React.createElement;
const mount = document.getElementById("nova-experience");
const fallback = window.NOVA_FLEET_DATA || null;

async function start() {
  let data = fallback;
  try {
    const response = await fetch("/nova-data.json", {cache:"no-store"});
    if (response.ok) data = await response.json();
  } catch (e) {}
  if (!data || !data.current) return;

  const app = data.current;
  const apps = data.apps || [];

  function App() {
    const [retro, setRetro] = React.useState(
      document.documentElement.classList.contains("nova-retro")
    );
    function toggleTheme() {
      const next = !retro;
      setRetro(next);
      document.documentElement.classList.toggle("nova-retro", next);
      try { localStorage.setItem("nova-theme", next ? "retro" : "dark"); } catch(e) {}
    }
    React.useEffect(() => {
      try {
        const saved = localStorage.getItem("nova-theme");
        if (saved === "retro") {
          document.documentElement.classList.add("nova-retro");
          setRetro(true);
        }
      } catch(e) {}
    }, []);

    return h(React.Fragment, null,
      h("div", {className:"nova-topbar"},
        h("div", {className:"nova-brand"},
          h("span", {className:"nova-mark"}),
          h("span", null, app.brand, " / NOVA")
        ),
        h("nav", {className:"nova-nav"},
          h("a", {href:"#nova-products"}, "Ecosystem"),
          h("a", {href:"#nova-features"}, "Capabilities"),
          h("a", {href:"#nova-about"}, "About"),
          h("button", {className:"nova-theme-btn",onClick:toggleTheme}, retro ? "80s mode: ON" : "Switch to 80s mode")
        )
      ),
      h("section", {className:"nova-hero"},
        h("div", {className:"nova-eyebrow"}, app.role, "  /  NOVA PRODUCT"),
        h("h1", null, app.brand),
        h("p", null, app.tagline, " ", app.description),
        h("div", {className:"nova-actions"},
          h("a", {className:"nova-btn",href:"#nova-products"}, "Explore the NOVA ecosystem"),
          h("a", {className:"nova-btn secondary",href:"#nova-features"}, "Explore capabilities")
        )
      ),
      h("section", {className:"nova-section",id:"nova-features"},
        h("div", {className:"nova-section-head"},
          h("div", null,
            h("div", {className:"nova-eyebrow"}, "BUILT FOR THIS WORKFLOW"),
            h("h2", null, "A focused workspace."),
            h("p", null, "A distinct product experience, connected to the wider NOVA ecosystem.")
          )
        ),
        h("div", {className:"nova-grid"},
          (app.features || []).map((feature,i) =>
            h("article", {className:"nova-feature",key:feature},
              h("div", {className:"nova-eyebrow"}, "0" + (i+1)),
              h("h3", null, feature),
              h("p", null, "A dedicated capability area for the ", app.brand, " experience.")
            )
          )
        )
      ),
      h("section", {className:"nova-section",id:"nova-products"},
        h("div", {className:"nova-section-head"},
          h("div", null,
            h("div", {className:"nova-eyebrow"}, "THE CONNECTED ECOSYSTEM"),
            h("h2", null, "One network. Different superpowers."),
            h("p", null, "Move between NOVA products without losing the bigger picture.")
          )
        ),
        h("div", {className:"nova-grid"},
          apps.map(item =>
            h("article", {className:"nova-card",key:item.id},
              h("div", {className:"nova-card-top"},
                h("span", {className:"nova-chip"}, item.role),
                h("span", {className:"nova-eyebrow"}, item.status)
              ),
              h("h3", null, item.brand),
              h("p", null, item.tagline),
              item.url
                ? h("a", {href:item.url,target:"_blank",rel:"noopener noreferrer"}, "Open product ↗")
                : h("span", {className:"pending"}, "Preview connection pending")
            )
          )
        )
      ),
      h("section", {className:"nova-section",id:"nova-about"},
        h("div", {className:"nova-feature"},
          h("div", {className:"nova-eyebrow"}, "NOVA NETWORK"),
          h("h2", null, "Designed to work together."),
          h("p", null, "Each product keeps its own purpose, visual identity, and workflow while sharing a common product directory and connected navigation.")
        )
      ),
      h("footer", {className:"nova-footer"},
        h("span", null, "© NOVA ecosystem · ", app.brand),
        h("span", null, "Dark interface / Retro mode available")
      )
    );
  }
  createRoot(mount).render(h(App));
}
start();
