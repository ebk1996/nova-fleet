
import React from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
const h = React.createElement;
const data = {"title": "BidWorld", "worker": "bidwell-preview", "url": "https://bidworld.novacode.win", "description": "Discover opportunities and make your next move.", "products": [{"name": "Cloudhaven", "slug": "nova-cloud", "url": "https://cloud.novacode.win", "description": "Cloud infrastructure, without limits.", "color": "#38bdf8"}, {"name": "Syntax", "slug": "nova-code", "url": "https://code.novacode.win", "description": "Build, create, and ship.", "color": "#a78bfa"}, {"name": "Gather", "slug": "nova-events", "url": "https://events.novacode.win", "description": "Bring people and experiences together.", "color": "#f59e0b"}, {"name": "Launchpad", "slug": "nova-fleet", "url": "https://fleet.novacode.win", "description": "Your command center for the NOVA ecosystem.", "color": "#60a5fa"}, {"name": "Relay", "slug": "nova-flow", "url": "https://relay.novacode.win", "description": "Make every workflow move.", "color": "#fb923c"}, {"name": "Foundry", "slug": "nova-forge", "url": "https://forge.novacode.win", "description": "Turn ambitious ideas into products.", "color": "#f97316"}, {"name": "Atlas", "slug": "nova-graph", "url": "https://graph.novacode.win", "description": "Connect information. Discover relationships.", "color": "#2dd4bf"}, {"name": "Common", "slug": "nova-hub", "url": "https://hub.novacode.win", "description": "One ecosystem. Infinite possibilities.", "color": "#818cf8"}, {"name": "Persona", "slug": "nova-identity", "url": "https://identity.novacode.win", "description": "Identity and access, thoughtfully connected.", "color": "#f472b6"}, {"name": "Prism", "slug": "nova-iq", "url": "https://iq.novacode.win", "description": "Intelligence for your next big idea.", "color": "#c084fc"}, {"name": "Orbit", "slug": "nova-one", "url": "https://orbit.novacode.win", "description": "Everything working together.", "color": "#67e8f9"}, {"name": "Sentinel", "slug": "nova-sweep", "url": "https://sweep.novacode.win", "description": "See more. Protect more.", "color": "#34d399"}, {"name": "Proof", "slug": "nova-test", "url": "https://proof.novacode.win", "description": "Test confidently. Deliver reliably.", "color": "#bef264"}, {"name": "Obsidian", "slug": "nova-vault", "url": "https://vault.novacode.win", "description": "Your digital assets, securely organized.", "color": "#d6b36a"}, {"name": "BidWorld", "slug": "bidworld-nexus", "url": "https://bidworld.novacode.win", "description": "Discover opportunities and make your next move.", "color": "#fbbf24"}, {"name": "Ledger", "slug": "nova-book", "url": "https://ledger.novacode.win", "description": "Bring your information together.", "color": "#93c5fd"}]};
function NovaExperience() {
 return h("div", {className:"nova-brand-shell"},
  h("nav", {className:"nova-topbar"},
   h("a", {className:"nova-logo", href:data.url}, "NOVA / " + data.title.toUpperCase()),
   h("a", {href:"https://hub.novacode.win"}, "Explore ecosystem ↗")
  ),
  h("section", {className:"nova-hero"},
   h("span", {className:"nova-eyebrow"}, "NOVA TECHNOLOGY"),
   h("h1", null, data.title),
   h("p", null, data.description),
   h("a", {className:"nova-action", href:data.url}, "Explore " + data.title + " →")
  ),
  h("div", {className:"nova-section-title"},
   h("h2", null, "The NOVA ecosystem"),
   h("p", null, "Independent products. One connected vision.")
  ),
  h("section", {className:"nova-products"},
   ...data.products.map(p => h("a", {
      className:"nova-product-card", href:p.url, key:p.slug,
      "aria-label":"Open " + p.name
   },
    h("strong", {style:{color:p.color}}, p.name + " ↗"),
    h("small", null, p.description)
   ))
  )
 );
}
const root = document.getElementById("nova-react-root");
if (root) createRoot(root).render(h(NovaExperience));
