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
const contactHtml = await readFile(path.join(sourceDir, "contact.html"), "utf8");
const contactCss = await readFile(path.join(sourceDir, "contact.css"), "utf8");
const contactJs = await readFile(path.join(sourceDir, "contact.js"), "utf8");
const contentCss = await readFile(path.join(sourceDir, "product-content.css"), "utf8");
const docsHtml = await readFile(path.join(sourceDir, "docs.html"), "utf8");
const workflowMap = JSON.parse(await readFile(path.join(sourceDir, "product-workflows.json"), "utf8"));
const entries = (await import("node:fs/promises")).readdir;
let built = 0;
for (const app of await entries(appsDir, { withFileTypes: true })) {
  if (!app.isDirectory()) continue;
  const base = path.join(appsDir, app.name);
  let configSource;
  try { configSource = await readFile(path.join(base, "public", "assets", "nova-ui-config.js"), "utf8"); }
  catch { continue; }
  if (!configSource.startsWith("window.NOVA_APP=")) continue;
  const config = JSON.parse(configSource.slice("window.NOVA_APP=".length).trim().replace(/;$/, ""));
  const workflow = workflowMap[config.slug];
  if (!workflow) throw new Error(`${app.name}: product workflow missing for ${config.slug}`);
  const glyphs = {"nova-one":"◎","nova-cloud":"☁","nova-flow":"⇢","nova-vault":"⬡","nova-identity":"◇","nova-book":"▤","nova-test":"✓","nova-forge":"⚙","nova-fleet":"⌗","nova-code":"</>","nova-sweep":"⛨","nova-iq":"✧","nova-graph":"⌖","nova-hub":"◉","bidworld-nexus":"↗","nova-events":"◷"};
  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const productSection = `<section class="site-workflow" id="product-workflow"><div class="site-workflow-copy"><p class="site-workflow-kicker">${escapeHtml(config.category)} · A PRACTICAL WORKFLOW</p><h2>${escapeHtml(workflow[0])}</h2><p>${escapeHtml(config.description)}</p><div class="site-workflow-steps">${workflow.slice(1).map((step, index) => `<article><span>0${index + 1}</span><strong>${escapeHtml(step)}</strong></article>`).join("")}</div></div><aside class="site-workflow-art" aria-label="${escapeHtml(config.name)} ${escapeHtml(config.category)} illustration"><div class="site-art-orbit"><i></i><i></i><i></i><b>${glyphs[config.slug] || "N"}</b></div><small>NOVA / ${escapeHtml(config.slug.toUpperCase())}</small><strong>${escapeHtml(config.name)}</strong></aside></section>`;
  const dashboardSection = `<section class="panel site-dashboard-workflow"><p class="site-workflow-kicker">${escapeHtml(config.category)} · A PRACTICAL WORKFLOW</p><h2>${escapeHtml(workflow[0])}</h2><p>${escapeHtml(config.description)}</p><div class="site-workflow-steps">${workflow.slice(1).map((step, index) => `<article><span>0${index + 1}</span><strong>${escapeHtml(step)}</strong></article>`).join("")}</div></section>`;
  const landingPath = path.join(base, "public", "index.html");
  const landing = await readFile(landingPath, "utf8");
  const cleanLanding = landing
    .replace(/(<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg">)+/g, "")
    .replaceAll('<div class="module-foot">EXPLORE WORKSPACE ↗</div>', '<a class="module-foot" href="/dashboard/">OPEN IN DASHBOARD ↗</a>')
    .replace(/<section class="site-workflow" id="product-workflow">[\s\S]*?<\/section>/g, "")
    .replace(contactHtml, "")
    .replace(/<link rel="stylesheet" href="\/assets\/nova-product-content\.css">/g, "")
    .replace(/<link rel="stylesheet" href="\/assets\/nova-contact\.css">/g, "")
    .replace(/<script src="\/assets\/nova-contact\.js" defer><\/script>/g, "")
    .replace('<button class="nova-contact-open" type="button" data-contact-open>Contact</button>', "");
  const linkedLanding = cleanLanding.replace(
    /<div class="hero-actions">[\s\S]*?<\/div>/,
    '<div class="hero-actions"><a class="btn primary" href="/dashboard/">Open your dashboard <span>↗</span></a><a class="btn" href="/login/">Sign in</a><a class="btn" href="/dashboard/#pricing-panel">View plans <span>↗</span></a><a class="btn" href="/docs/">API docs</a></div>'
  );
  const brandedLanding = linkedLanding
    .replace('<span class="brand-mark">N</span>', '<span class="brand-mark"><svg class="nova-brand-mark" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="novaMarkInline" x1="10" y1="54" x2="54" y2="10"><stop stop-color="#16D9F5"/><stop offset=".52" stop-color="#397BFF"/><stop offset="1" stop-color="#A855F7"/></linearGradient></defs><path d="M10 47.8V16.6c0-5.8 7.2-8.4 11-3.9L43 41.2V16.3c0-5.6 8.5-5.6 8.5 0v31.2c0 5.8-7.1 8.3-10.9 3.9L18.5 22.7v25.1c0 5.6-8.5 5.6-8.5 0Z" fill="url(#novaMarkInline)"/></svg></span>')
    .replace('<meta name="viewport" content="width=device-width,initial-scale=1">', '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/svg+xml" href="/favicon.svg">')
    .replace('<div class="top-actions">', '<div class="top-actions"><button class="nova-contact-open" type="button" data-contact-open>Contact</button>')
    .replace(/(<section class="hero">[\s\S]*?<\/section>)/, `$1${productSection}`)
    .replace("</head>", '<link rel="stylesheet" href="/assets/nova-product-content.css"><link rel="stylesheet" href="/assets/nova-contact.css"><script src="/assets/nova-contact.js" defer></script></head>')
    .replace("</body>", `${contactHtml}</body>`);
  if (brandedLanding !== landing) await writeFile(landingPath, brandedLanding);
  const withSeo = await readFile(landingPath, "utf8");
  const origin = (withSeo.match(/<link rel="canonical" href="(https:\/\/[^"]+)"/)?.[1] || "").replace(/\/$/, "");
  if (!origin) throw new Error(`${app.name}: canonical URL missing from public landing page`);
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: config.name,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: origin + "/",
    description: config.description,
    offers: [
      { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Free workspace" },
      { "@type": "Offer", price: "3", priceCurrency: "USD", description: "Basic monthly" },
      { "@type": "Offer", price: "6", priceCurrency: "USD", description: "Pro monthly" }
    ]
  });
  const seoHead = `<link rel="canonical" href="${origin}/"><meta property="og:url" content="${origin}/"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapeHtml(config.name)} | NOVA"><meta name="twitter:description" content="${escapeHtml(config.description)}"><script type="application/ld+json">${jsonLd}</script>`;
  const convert = `<section id="nova-convert"><div class="section-head"><div><h2>Start free. Keep the work.</h2><p>Create one NOVA account and use it on every product. Upgrade only when you want restorable snapshots or Pro tools.</p></div><span class="micro">SIGN UP</span></div><div class="modules"><article class="module"><div class="module-icon">1</div><h3>Open a free workspace</h3><p>No card. Your data stays private to your account and can be downloaded as JSON.</p><a class="module-foot" href="/dashboard/?login=1">CREATE AN ACCOUNT ↗</a></article><article class="module"><div class="module-icon">2</div><h3>Stay for the record</h3><p>Basic keeps ten snapshots with a safety copy before every restore. That is the reason teams do not start over.</p><a class="module-foot" href="/dashboard/#pricing-panel">SEE BASIC ↗</a></article><article class="module"><div class="module-icon">3</div><h3>Leave without losing the month</h3><p>Turn renewal off in the billing portal. Paid tools stay on until the period you already paid for ends.</p><a class="module-foot" href="/docs/">READ THE API ↗</a></article></div></section>`;
  let seoLanding = withSeo.replace(/<link rel="canonical" href="https:\/\/[^"]+">/, seoHead);
  seoLanding = seoLanding.replace(/<section id="nova-convert">[\s\S]*?<\/section>/, "");
  seoLanding = seoLanding.replace("<footer>", `${convert}<footer>`);
  if (seoLanding !== withSeo) await writeFile(landingPath, seoLanding);
  const canonical = origin;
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
  ).replace('<meta name="theme-color" content="#0a1020">', '<meta name="theme-color" content="#0a1020"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="stylesheet" href="/assets/nova-product-content.css"><link rel="stylesheet" href="/assets/nova-contact.css"><script src="/assets/nova-contact.js" defer></script>')
   .replace('<nav><a href="/">Product home</a>', '<nav><button class="nova-contact-open" type="button" data-contact-open>Contact</button><a href="/">Product home</a>')
   .replace('<!--workflow-->', dashboardSection)
   .replace("</body>", `${contactHtml}</body>`);
  await writeFile(path.join(out, "index.html"), appHtml);
  const docValues = { NAME: config.name, SLUG: config.slug, CATEGORY: config.category, DESCRIPTION: config.description, ORIGIN: canonical.replace(/\/$/, ""),
    HEADLINE: workflow[0], STEP1: workflow[1], STEP2: workflow[2], STEP3: workflow[3], AREA: config.modules[0][0], ACCENT: accent, ACCENT2: accent2 };
  await mkdir(path.join(base, "public", "docs"), { recursive: true });
  await writeFile(path.join(base, "public", "docs", "index.html"), docsHtml.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => escapeHtml(docValues[key])));
  const loginDir = path.join(base, "public", "login");
  await mkdir(loginDir, { recursive: true });
  await writeFile(path.join(loginDir, "index.html"), `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="0;url=/dashboard/?login=1#auth-panel"><title>Sign in | NOVA</title></head><body><p>Opening sign in… <a href="/dashboard/?login=1#auth-panel">Continue</a></p><script>location.replace("/dashboard/?login=1#auth-panel");</script></body></html>\n`);
  await writeFile(path.join(assets, "nova-dashboard.js"), js);
  await writeFile(path.join(assets, "nova-app-studios.js"), await readFile(path.join(sourceDir, "app-studios.js"), "utf8"));
  await writeFile(path.join(base, "public", "app-studios.css"), await readFile(path.join(sourceDir, "app-studios.css"), "utf8"));
  await writeFile(path.join(assets, "nova-dashboard.css"), css);
  await writeFile(path.join(assets, "nova-dashboard-brand.css"), brandCss);
  await writeFile(path.join(assets, "nova-pricing.css"), pricingCss);
  await writeFile(path.join(assets, "nova-mark.svg"), novaMark);
  await writeFile(path.join(assets, "nova-contact.css"), contactCss);
  await writeFile(path.join(assets, "nova-contact.js"), contactJs);
  await writeFile(path.join(assets, "nova-product-content.css"), contentCss);
  await writeFile(path.join(base, "public", "favicon.svg"), novaMark);
  const appStylePath = path.join(assets, "style.css");
  const appStyle = await readFile(appStylePath, "utf8");
  const markStyle = ".brand-mark .nova-brand-mark{display:block;width:27px;height:27px;fill:none;stroke:#07131c;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}.brand-mark .nova-brand-mark .orbit{stroke:#e5fffa;stroke-width:1.25;opacity:.9}.brand-mark .nova-brand-mark circle{fill:#e5fffa;stroke:none}\n";
  if (!appStyle.includes(".brand-mark .nova-brand-mark")) await writeFile(appStylePath, appStyle + markStyle);
  const workerConfigPath = path.join(base, "wrangler.toml");
  const workerConfig = (await readFile(workerConfigPath, "utf8"))
    .replaceAll("notifications@novacode.win", "noreply@novacode.win")
    .replace('run_worker_first = ["/health", "/api/*"]', 'run_worker_first = ["/health", "/api/*", "/contact"]');
  await writeFile(workerConfigPath, workerConfig);
  const cacheHeaders = `/assets/*\n  Cache-Control: public, max-age=300, stale-while-revalidate=86400\n\n/favicon.svg\n  Cache-Control: public, max-age=300, stale-while-revalidate=86400\n`;\n  await writeFile(path.join(base, "public", "_headers"), cacheHeaders);\n  await writeFile(path.join(base, "public", "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /dashboard/\nDisallow: /login/\nDisallow: /api/\nSitemap: ${canonical}/sitemap.xml\n`);
  await writeFile(path.join(base, "public", "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${canonical}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url><url><loc>${canonical}/docs/</loc><changefreq>monthly</changefreq><priority>0.6</priority></url></urlset>\n`);
  built++;
}
if (built !== 16) throw new Error(`Expected dashboards for 16 apps; generated ${built}`);
console.log(`Built dashboard assets for ${built} apps.`);
