from pathlib import Path
import json

ROOT = Path("apps")
OUT = Path("FLEET_FRONTEND_SCAN.md")
SKIP = {
    "node_modules", ".git", ".wrangler", "dist", "build",
    ".next", "coverage", ".venv", "venv"
}
PRIORITY = {
    "index.html", "app.html", "layout.html",
    "index.css", "style.css", "global.css", "globals.css",
    "app.css", "main.css", "index.js", "index.ts",
    "index.jsx", "index.tsx", "app.jsx", "app.tsx",
    "layout.jsx", "layout.tsx"
}
EXTENSIONS = {".html", ".css", ".jsx", ".tsx", ".vue", ".svelte"}

def eligible(p):
    return p.is_file() and p.suffix.lower() in EXTENSIONS and not any(
        part in SKIP for part in p.parts
    )

with OUT.open("w") as out:
    out.write("# NOVA FLEET FRONTEND ENGINEERING SCAN\n")

    for app in sorted(ROOT.iterdir()):
        package = app / "package.json"
        if not app.is_dir() or not package.exists():
            continue

        try:
            pkg = json.loads(package.read_text())
        except Exception:
            pkg = {}

        out.write(f"\n## {app.name}\n")
        out.write(f"Package: {pkg.get('name', 'unknown')}\n")
        out.write("Scripts: " + json.dumps(pkg.get("scripts", {})) + "\n")

        files = sorted(
            (p for p in app.rglob("*") if eligible(p)),
            key=lambda p: (
                p.name not in PRIORITY,
                len(p.relative_to(app).parts),
                str(p)
            )
        )

        out.write(f"Frontend files: {len(files)}\n")

        for f in files[:12]:
            try:
                content = f.read_text(errors="replace")
            except Exception:
                continue

            out.write(f"\n### FILE: {f.relative_to(app)}\n")
            out.write("```" + f.suffix.lstrip(".") + "\n")
            out.write(content[:4500])
            if len(content) > 4500:
                out.write("\n[TRUNCATED]")
            out.write("\n```\n")

print("Created:", OUT)
print("Size:", OUT.stat().st_size, "bytes")
