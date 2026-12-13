#!/usr/bin/env python3
import json
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent.parent
APPS = ROOT / "apps"

PRODUCTS = [
    ("nova-one", "NovaOne", []),
    ("nova-cloud", "NovaCloud", ["nova-one"]),
    ("nova-flow", "NovaFlow", ["nova-one"]),
    ("nova-vault", "NovaVault", ["nova-one", "nova-cloud"]),
    ("nova-identity", "NovaIdentity", ["nova-one"]),
    ("nova-hub", "NovaHub", ["nova-one", "nova-identity"]),
    ("nova-test", "NovaTest", ["nova-one"]),
    ("nova-forge", "NovaForge", ["nova-one", "nova-flow", "nova-test"]),
    ("nova-fleet", "NovaFleet", ["nova-one", "nova-cloud", "nova-test"]),
    ("nova-code", "NovaCode", ["nova-one", "nova-forge"]),
    ("nova-sweep", "NovaSweep", ["nova-one", "nova-vault"]),
    ("nova-iq", "NovaIQ", ["nova-one", "nova-vault"]),
    ("nova-graph", "NovaGraph", ["nova-one", "nova-cloud"]),
    ("nova-book", "NovaBook", ["nova-one", "nova-identity", "nova-vault"]),
    ("bidworld-nexus", "BidWorld Nexus", ["nova-one", "nova-identity", "nova-hub"]),
    ("nova-events", "NovaEvents", ["nova-one", "nova-identity", "nova-hub"]),
]

CONTACT = "thebigbadwolf669@gmail.com"

def build_order():
    graph = {slug: deps for slug, _, deps in PRODUCTS}
    known = set(graph)
    for app, deps in graph.items():
        missing = set(deps) - known
        if missing:
            raise ValueError(f"{app}: missing dependencies {missing}")

    done, active, order = set(), set(), []

    def visit(app):
        if app in active:
            raise ValueError(f"Dependency cycle: {app}")
        if app in done:
            return
        active.add(app)
        for dep in graph[app]:
            visit(dep)
        active.remove(app)
        done.add(app)
        order.append(app)

    for app in graph:
        visit(app)
    return order

def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")

def generate(slug, title):
    root = APPS / slug
    if root.exists() and any(root.iterdir()):
        raise RuntimeError(f"Refusing to overwrite existing app: {root}")

    root.mkdir(parents=True, exist_ok=True)

    package = {
        "name": slug,
        "version": "1.0.0",
        "private": True,
        "type": "module",
        "scripts": {
            "build": "node --check src/index.js",
            "test": "node --test",
            "deploy:preview": "wrangler deploy --env preview"
        },
        "devDependencies": {"wrangler": "^4.0.0"}
    }

    worker = f'''export default {{
  async fetch(request, env) {{
    const url = new URL(request.url);

    if (url.pathname === "/health") {{
      return Response.json({{
        ok: true,
        app: "{slug}",
        version: "1.0.0"
      }});
    }}

    if (url.pathname === "/contact" && request.method === "POST") {{
      return Response.json({{
        ok: false,
        message: "Email delivery provider not configured",
        contact: env.CONTACT_EMAIL
      }}, {{status: 503}});
    }}

    return Response.json({{
      name: "{title}",
      status: "scaffold",
      health: "/health"
    }});
  }}
}};
'''

    wrangler = f'''name = "{slug}"
main = "src/index.js"
compatibility_date = "2026-12-12"

[vars]
APP_NAME = "{title}"
CONTACT_EMAIL = "{CONTACT}"

[env.preview]
name = "{slug}-preview"

[env.preview.vars]
APP_NAME = "{title} Preview"
CONTACT_EMAIL = "{CONTACT}"
'''

    test = '''import { test } from "node:test";
import assert from "node:assert/strict";

test("Worker runtime is available", () => {
  assert.equal(typeof Response.json, "function");
});
'''

    write(root / "src/index.js", worker)
    write(root / "test/basic.test.js", test)
    write(root / "package.json", json.dumps(package, indent=2) + "\n")
    write(root / "wrangler.toml", wrangler)
    write(root / ".gitignore",
          "node_modules/\n.env\n.env.*\n.dev.vars\n.wrangler/\n")
    write(root / "README.md",
          f"# {title}\n\nNOVA application scaffold.\n")

def main():
    order = build_order()

    for slug, title, _ in PRODUCTS:
        generate(slug, title)
        print("GENERATED:", slug)

    registry = ROOT / "registry"
    registry.mkdir(exist_ok=True)

    (registry / "build-graph.json").write_text(
        json.dumps({
            "generated": datetime.now(timezone.utc).isoformat(),
            "production_auto_deploy": False,
            "build_order": order,
            "products": [
                {"slug": s, "name": n, "dependencies": d}
                for s, n, d in PRODUCTS
            ]
        }, indent=2) + "\n"
    )

    (registry / "admin-registry.json").write_text(
        json.dumps({
            "contact_email": CONTACT,
            "entries": [{
                "product": n,
                "domain": "",
                "admin_url": "",
                "username": "",
                "mfa": "not_configured",
                "deployment": "not_deployed"
            } for _, n, _ in PRODUCTS]
        }, indent=2) + "\n"
    )

    (registry / "payout-registry.json").write_text(
        json.dumps({
            "warning": "Payout information not supplied; no banking data stored.",
            "entries": [{
                "product": n,
                "provider": "",
                "payee": "",
                "currency": "",
                "masked_destination": "",
                "status": "not_configured"
            } for _, n, _ in PRODUCTS]
        }, indent=2) + "\n"
    )

    print("\nNOVA FACTORY GENERATION COMPLETE")
    print("Applications:", len(PRODUCTS))
    print("Build order:", " -> ".join(order))
    print("Workspace:", ROOT)

if __name__ == "__main__":
    main()
