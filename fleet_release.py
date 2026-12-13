#!/usr/bin/env python3
import json
import re
import shutil
import subprocess
import time
import tomllib
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).resolve().parent
APPS = ROOT / "apps"
STAMP = datetime.now().strftime("%Y%m%d-%H%M%S")
REPORT = ROOT / f"FLEET_QUALITY_{STAMP}.json"
EXCLUDED = {"node_modules", ".git", ".wrangler", "dist", "build",
            ".next", ".venv", "venv", "coverage"}

results = []

def run(cmd, cwd, timeout=900):
    try:
        p = subprocess.run(
            cmd, cwd=cwd, text=True, capture_output=True,
            timeout=timeout
        )
        return p.returncode, (p.stdout + "\n" + p.stderr)[-5000:]
    except subprocess.TimeoutExpired:
        return 124, "TIMEOUT"
    except Exception as e:
        return 1, str(e)

def frontend_audit(app):
    files = []
    for p in app.rglob("*"):
        if not p.is_file() or any(x in EXCLUDED for x in p.parts):
            continue
        if p.suffix.lower() in {".html", ".htm"}:
            files.append(p)

    findings = []
    if not files:
        findings.append("No static HTML files discovered; inspect framework routes.")
        return findings

    for f in files[:30]:
        try:
            s = f.read_text(errors="ignore")
        except Exception:
            continue

        checks = {
            "title": r"<title[^>]*>.*?</title>",
            "meta description": r'<meta[^>]+name=["\']description["\']',
            "mobile viewport": r'<meta[^>]+name=["\']viewport["\']',
            "canonical": r'<link[^>]+rel=["\']canonical["\']',
            "Open Graph": r'<meta[^>]+property=["\']og:',
            "H1": r"<h1\b",
        }
        missing = [name for name, pattern in checks.items()
                   if not re.search(pattern, s, re.I | re.S)]
        if missing:
            findings.append(f"{f.relative_to(app)}: missing signals: "
                            + ", ".join(missing))

        if re.search(r"<img\b", s, re.I):
            imgs = re.findall(r"<img\b[^>]*>", s, re.I)
            if any(not re.search(r'\balt\s*=', tag, re.I) for tag in imgs):
                findings.append(f"{f.relative_to(app)}: image(s) missing alt attributes")

        if re.search(r"<button\b", s, re.I) and not re.search(
            r"<meta[^>]+name=[\"']viewport", s, re.I
        ):
            findings.append(f"{f.relative_to(app)}: check responsive layout")

    return findings

print("NOVA FLEET QUALITY PIPELINE")
print("Workspace:", ROOT)
print("Started:", datetime.now().isoformat())

for app in sorted(APPS.iterdir()):
    if not app.is_dir():
        continue

    package_file = app / "package.json"
    if not package_file.exists():
        continue

    item = {
        "app": app.name,
        "install": "SKIPPED",
        "test": "SKIPPED",
        "build": "SKIPPED",
        "wrangler": "SKIPPED",
        "frontend_findings": [],
        "logs": []
    }

    print(f"\n{'='*60}\nAPP: {app.name}")

    try:
        pkg = json.loads(package_file.read_text())
    except Exception as e:
        item["build"] = "FAIL"
        item["logs"].append(f"Invalid package.json: {e}")
        results.append(item)
        continue

    scripts = pkg.get("scripts", {})
    lock = app / "package-lock.json"

    if lock.exists():
        print("Installing locked dependencies...")
        code, log = run(["npm", "ci", "--no-audit", "--no-fund"], app)
        item["install"] = "PASS" if code == 0 else "FAIL"
        item["logs"].append("INSTALL:\n" + log)
    elif (app / "node_modules").exists():
        item["install"] = "EXISTING_NODE_MODULES"
    else:
        item["install"] = "NO_LOCKFILE"
        item["logs"].append("No package-lock.json; reproducible install not attempted.")

    if scripts.get("test") and item["install"] != "FAIL":
        print("Running tests...")
        code, log = run(["npm", "test", "--", "--run"], app)
        # Retry without runner-specific arguments for ordinary npm test scripts.
        if code != 0:
            code, log = run(["npm", "test"], app)
        item["test"] = "PASS" if code == 0 else "FAIL"
        item["logs"].append("TEST:\n" + log)

    if scripts.get("build") and item["install"] != "FAIL":
        print("Building...")
        code, log = run(["npm", "run", "build"], app)
        item["build"] = "PASS" if code == 0 else "FAIL"
        item["logs"].append("BUILD:\n" + log)

    cfg = app / "wrangler.toml"
    json_cfg = app / "wrangler.json"
    jsonc_cfg = app / "wrangler.jsonc"

    try:
        config = {}
        if cfg.exists():
            with cfg.open("rb") as f:
                config = tomllib.load(f)
        elif json_cfg.exists():
            config = json.loads(json_cfg.read_text())
        elif jsonc_cfg.exists():
            item["wrangler"] = "JSONC_REVIEW_REQUIRED"
        else:
            item["wrangler"] = "NO_CONFIG"

        if config:
            pages_dir = config.get("pages_build_output_dir")
            main = config.get("main")

            if pages_dir:
                output = app / pages_dir
                item["wrangler"] = (
                    "PAGES_OUTPUT_FOUND" if output.exists()
                    else "PAGES_OUTPUT_MISSING"
                )
                item["pages_output"] = str(pages_dir)
            elif main:
                if item["build"] == "PASS" or not scripts.get("build"):
                    print("Validating Worker with Wrangler dry-run...")
                    code, log = run(
                        ["npx", "--yes", "wrangler@4", "deploy", "--dry-run"],
                        app, timeout=600
                    )
                    item["wrangler"] = "PASS" if code == 0 else "FAIL"
                    item["logs"].append("WRANGLER DRY RUN:\n" + log)
                else:
                    item["wrangler"] = "BLOCKED_BUILD_FAILED"
            else:
                item["wrangler"] = "CONFIG_NEEDS_REVIEW"

    except Exception as e:
        item["wrangler"] = "CONFIG_ERROR"
        item["logs"].append(str(e))

    item["frontend_findings"] = frontend_audit(app)
    results.append(item)

    print("INSTALL:", item["install"])
    print("TEST:", item["test"])
    print("BUILD:", item["build"])
    print("WRANGLER:", item["wrangler"])
    print("FRONTEND FINDINGS:", len(item["frontend_findings"]))

summary = {
    "generated": datetime.now().isoformat(),
    "workspace": str(ROOT),
    "apps_scanned": len(results),
    "results": results
}

REPORT.write_text(json.dumps(summary, indent=2))

print("\n========== FLEET SUMMARY ==========")
for key in ("install", "test", "build", "wrangler"):
    print(f"\n{key.upper()}")
    for x in results:
        print(f"{x['app']}: {x[key]}")

print("\nREPORT:", REPORT)
print("Production deployments: NONE")
print("Preview deployments: NONE")
