#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "packages", "nova-dashboard");
const appsDir = path.join(root, "apps");
  const html = await readFile(path.join(sourceDir, "dashboard.html"), "utf8");
const js = await readFile(path.join(sourceDir, "dashboard.js"), "utf8");
const css = await readFile(path.join(sourceDir, "dashboard.css"), "utf8");
const brandCss = await readFile(path.join(sourceDir, "dashboard-brand.css"), "utf8");
const novaMark = await readFile(path.join(sourceDir, "nova-mark.svg"), "utf8");
const pricingCss = await readFile(path.join(sourceDir, "pricing.css"), "utf8");
const entries = (await import("node:fs/promises")).readdir;
let built = 0;
for (const app of await entries(appsDir, { withFileTypes: true })) {
  if (!app.isDirectory()) continue;
  const base = path.join(appsDir, app.name);
  let config;
  try { config = await readFile(path.join(base, "public", "assets", "nova-ui-config.js"), "utf8"); }
  catch { continue; }
  if (!config.startsWith("window.NOVA_APP=")) continue;
  const landingPath = path.join(base, "public", "index.html");
  const landing = await readFile(landingPath, "utf8");
  const linkedLanding = landing.replace(
    /<div class="hero-actions">[\s\S]*?<\/div>/,
    '<div class="hero-actions"><a class="btn primary" href="/dashboard/">Open your dashboard <span>↗</span></a><a class="btn" href="/login/">Sign in</a><a class="btn" href="/dashboard/#pricing-panel">View plans <span>↗</span></a></div>'
  );
  const brandedLanding = linkedLanding
    .replace('<span class="brand-mark">N</span>', '<span class="brand-mark"><svg class="nova-brand-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M8 24V8l16 16V8"/><path class="orbit" d="M5.5 17.5c2.8-2.2 5.6-3.1 8.3-2.6"/><circle cx="24" cy="8" r="2.2"/></svg></span>')
    .replace('<meta name="viewport" content="width=device-width,initial-scale=1">', '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/svg+xml" href="/favicon.svg">');
  if (brandedLanding !== landing) await writeFile(landingPath, brandedLanding);
  const canonical = brandedLanding.match(/<link rel="canonical" href="(https:\/\/[^\"]+)"/)?.[1];
  if (!canonical) throw new Error(`${app.name}: canonical URL missing from public landing page`);
  const out = path.join(base, "public", "dashboard");
  const assets = path.join(base, "public", "assets");
  await mkdir(out, { recursive: true });
  const tokenBlock = landing.match(/<style>:root\{([^}]+)\}<\/style>/)?.[1] || "";
  const accent = tokenBlock.match(/--app-accent:(#[a-f\d]{3,8})/i)?.[1] || "#7dd3fc";
  const accent2 = tokenBlock.match(/--app-accent2:(#[a-f\d]{3,8})/i)?.[1] || "#537bea";
  const layoutNames = ["orbit", "editorial", "grid", "signal"];
  const layoutIndex = [...app.name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % layoutNames.length;
  const appHtml = html.replace(
    '<html lang="en">',
    `<html lang="en" style="--app-accent:${accent};--app-accent2:${accent2}">`
  ).replace(
    "<body>",
    `<body data-layout="${layoutNames[layoutIndex]}">`
  );
  await writeFile(path.join(out, "index.html"), appHtml);
  const loginDir = path.join(base, "public", "login");
  await mkdir(loginDir, { recursive: true });
  await writeFile(path.join(loginDir, "index.html"), `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="0;url=/dashboard/?login=1#auth-panel"><title>Sign in | NOVA</title></head><body><p>Opening sign in… <a href="/dashboard/?login=1#auth-panel">Continue</a></p><script>location.replace("/dashboard/?login=1#auth-panel");</script></body></html>\n`);
  await writeFile(path.join(assets, "nova-dashboard.js"), js);
  await writeFile(path.join(assets, "nova-dashboard.css"), css);
  await writeFile(path.join(assets, "nova-dashboard-brand.css"), brandCss);
  await writeFile(path.join(assets, "nova-pricing.css"), pricingCss);
  await writeFile(path.join(assets, "nova-mark.svg"), novaMark);
  await writeFile(path.join(base, "public", "favicon.svg"), novaMark);
  const appStylePath = path.join(assets, "style.css");
  const appStyle = await readFile(appStylePath, "utf8");
  const markStyle = ".brand-mark .nova-brand-mark{display:block;width:27px;height:27px;fill:none;stroke:#07131c;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}.brand-mark .nova-brand-mark .orbit{stroke:#e5fffa;stroke-width:1.25;opacity:.9}.brand-mark .nova-brand-mark circle{fill:#e5fffa;stroke:none}\n";
  if (!appStyle.includes(".brand-mark .nova-brand-mark")) await writeFile(appStylePath, appStyle + markStyle);
  await writeFile(path.join(base, "public", "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /dashboard/\nDisallow: /login/\nDisallow: /api/\nSitemap: ${canonical}/sitemap.xml\n`);
  await writeFile(path.join(base, "public", "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${canonical}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url></urlset>\n`);
  built++;
}
if (built !== 16) throw new Error(`Expected dashboards for 16 apps; generated ${built}`);
console.log(`Built dashboard assets for ${built} apps.`);
