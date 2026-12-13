from pathlib import Path
import re, json, tomllib

root = Path("apps")
report = []

for app in sorted(root.iterdir()):
    src = app / "src/index.js"
    pkgfile = app / "package.json"
    cfgfile = app / "wrangler.toml"

    if not src.exists():
        continue

    code = src.read_text(errors="replace")
    pkg = json.loads(pkgfile.read_text()) if pkgfile.exists() else {}
    cfg = tomllib.loads(cfgfile.read_text()) if cfgfile.exists() else {}

    routes = re.findall(
        r'url\.pathname\s*===?\s*["\']([^"\']+)',
        code
    )

    methods = re.findall(
        r'request\.method\s*===?\s*["\']([^"\']+)',
        code
    )

    html = bool(re.search(r'<html|<!doctype html', code, re.I))
    assets = list(app.glob("public/**")) + list(app.glob("assets/**"))

    report.append({
        "app": app.name,
        "package": pkg.get("name"),
        "worker_bytes": len(code),
        "routes": sorted(set(routes)),
        "methods": sorted(set(methods)),
        "inline_html": html,
        "asset_directories": bool(assets),
        "email_binding": "EMAIL" in code,
        "contact_from": "CONTACT_FROM" in code,
        "default_scaffold": '"status": "scaffold"' in code or "'status': 'scaffold'" in code,
        "wrangler_name": cfg.get("name"),
        "wrangler_main": cfg.get("main"),
        "scripts": pkg.get("scripts", {})
    })

out = root.parent / "FLEET_ARCHITECTURE.json"
out.write_text(json.dumps(report, indent=2))

print("APPLICATIONS:", len(report))
print("INLINE HTML:", sum(x["inline_html"] for x in report))
print("WITH ASSET DIRECTORIES:", sum(x["asset_directories"] for x in report))
print("CONTACT HANDLERS:", sum("/contact" in x["routes"] for x in report))
print("SCAFFOLDS:", sum(x["default_scaffold"] for x in report))
print("REPORT:", out)

print("\n===== APPLICATION SUMMARY =====")
for x in report:
    print(
        f"{x['app']:18} "
        f"routes={','.join(x['routes']) or 'none':22} "
        f"html={str(x['inline_html']):5} "
        f"scaffold={x['default_scaffold']}"
    )
