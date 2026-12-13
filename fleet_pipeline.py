#!/usr/bin/env python3
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APPS = ROOT / "apps"

def run(command, cwd):
    print(f"\n$ {' '.join(command)}")
    return subprocess.run(command, cwd=cwd).returncode

def main():
    if not APPS.is_dir():
        raise SystemExit("ERROR: apps/ directory not found")

    apps = sorted(p for p in APPS.iterdir() if p.is_dir())
    results = []

    print(f"\nDISCOVERED {len(apps)} APPLICATION DIRECTORIES")

    for app in apps:
        package_file = app / "package.json"
        package = {}
        if package_file.exists():
            try:
                package = json.loads(package_file.read_text())
            except Exception as exc:
                print(f"INVALID package.json: {app.name}: {exc}")

        scripts = package.get("scripts", {})
        configs = [
            p.name for p in app.iterdir()
            if p.name in (
                "wrangler.toml", "wrangler.json",
                "wrangler.jsonc"
            )
        ]

        print("\n" + "=" * 60)
        print("APP:", app.name)
        print("PACKAGE:", package.get("name", "not defined"))
        print("SCRIPTS:", ", ".join(scripts.keys()) or "none")
        print("WRANGLER CONFIG:", ", ".join(configs) or "none")

        build_status = "NOT AVAILABLE"
        if "build" in scripts:
            code = run(["npm", "run", "build"], app)
            build_status = "PASS" if code == 0 else f"FAIL ({code})"

        results.append({
            "app": app.name,
            "package": package.get("name"),
            "scripts": scripts,
            "wrangler_configs": configs,
            "build": build_status
        })

    output = ROOT / "FLEET_PREFLIGHT.json"
    output.write_text(json.dumps(results, indent=2))

    print("\n" + "=" * 60)
    print("PREFLIGHT SUMMARY")
    for item in results:
        print(f"{item['app']}: {item['build']}")
    print(f"\nReport saved: {output}")

if __name__ == "__main__":
    main()
