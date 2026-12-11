// Build and verification script for the static site.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite, DEFAULT_SITE_URL } from "./build.mjs";
import { createHighlighterInstance, renderMarkdown, slugify } from "./lib/markdown.mjs";

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = dirname(SITE_DIR);
const DIST_DIR = join(SITE_DIR, "dist");
const EXPECTED_SITE_URL = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");

const EXPECTED_FILES = [
  "index.html",
  "getting-started/index.html",
  "api/index.html",
  "spec/index.html",
  "tools/index.html",
  "ecosystem/index.html",
  "faq/index.html",
  "index.md",
  "getting-started.md",
  "api.md",
  "spec.md",
  "tools.md",
  "ecosystem.md",
  "faq.md",
  "skills/build-with-ipa/SKILL.md",
  "llms.txt",
  "llms-full.txt",
  "sitemap.xml",
  "robots.txt",
  "assets/site.css",
  "assets/site.js",
  "assets/favicon.svg",
  "og/home.png",
  "og/getting-started.png",
  "og/api.png",
  "og/spec.png",
  "og/tools.png",
  "og/ecosystem.png",
  "og/faq.png",
  "search-index.json",
];

const ROUTE_TO_MD = new Map([
  ["/", "index.md"],
  ["/getting-started/", "getting-started.md"],
  ["/api/", "api.md"],
  ["/spec/", "spec.md"],
  ["/tools/", "tools.md"],
  ["/ecosystem/", "ecosystem.md"],
  ["/faq/", "faq.md"],
]);

const ROUTE_TO_OG = new Map([
  ["/", "home.png"],
  ["/getting-started/", "getting-started.png"],
  ["/api/", "api.png"],
  ["/spec/", "spec.png"],
  ["/tools/", "tools.png"],
  ["/ecosystem/", "ecosystem.png"],
  ["/faq/", "faq.png"],
]);

const ROUTE_TO_FILE = new Map([
  ["/", "index.html"],
  ["/getting-started/", "getting-started/index.html"],
  ["/api/", "api/index.html"],
  ["/spec/", "spec/index.html"],
  ["/tools/", "tools/index.html"],
  ["/ecosystem/", "ecosystem/index.html"],
  ["/faq/", "faq/index.html"],
]);

const buildResult = await buildSite();
assert.equal(buildResult.routes, 7, "Expected 7 built routes");
assert.equal(buildResult.markdownFiles, 8, "Expected 8 emitted markdown files");

for (const rel of EXPECTED_FILES) {
  const fullPath = join(DIST_DIR, rel);
  assert.ok(existsSync(fullPath), `Missing built file: ${rel}`);
  assert.ok(statSync(fullPath).size > 0, `Built file is empty: ${rel}`);
}

const searchIndex = JSON.parse(readFileSync(join(DIST_DIR, "search-index.json"), "utf8"));
assert.ok(Array.isArray(searchIndex) && searchIndex.length >= 7, "search-index.json should contain entries");
for (const route of ROUTE_TO_FILE.keys()) {
  assert.ok(
    searchIndex.some((entry) => entry.url === route || entry.url.startsWith(`${route}#`)),
    `Missing search-index entries for route ${route}`,
  );
}
assert.ok(
  searchIndex.some((entry) => entry.url === "/faq/#faq-privacy-group"),
  "Nested FAQ privacy group should be indexed for deep-link search",
);
assert.ok(
  searchIndex.some((entry) => entry.url === "/spec/#typed-decisions-system-one"),
  "Canonical SPEC.md section should be indexed in search-index.json",
);
assert.ok(
  searchIndex.some((entry) => entry.url === "/spec/#bounded-speech"),
  "Canonical SPEC.md bounded speech section should be indexed in search-index.json",
);
assert.ok(
  searchIndex.some((entry) => entry.url === "/spec/#security" && entry.title === "Security"),
  "Spec search entry should have clean unnumbered title",
);

const PLACEHOLDER_RE = /placeholder:|placeholder answer:|lorem ipsum|media-ph|confirm at build|final copy in implementation|submission criteria/i;

const pageIds = new Map();
const pageHtml = new Map();
for (const [route, rel] of ROUTE_TO_FILE) {
  const html = readFileSync(join(DIST_DIR, rel), "utf8");
  pageHtml.set(route, html);
  const ids = new Set();
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    assert.equal(ids.has(match[1]), false, `${rel}: duplicate id="${match[1]}"`);
    ids.add(match[1]);
  }
  pageIds.set(route, ids);

  // Verify zero mockup leftovers, placeholder copy, or dead placeholder hrefs.
  assert.equal(html.includes("mockbar"), false, `${rel} contains mockbar`);
  assert.equal(html.includes("data-annotate"), false, `${rel} contains data-annotate`);
  assert.equal(html.includes("data-note="), false, `${rel} contains data-note`);
  assert.equal(html.includes("noindex"), false, `${rel} still contains noindex`);
  assert.equal(/<!--@[a-zA-Z0-9_-]+-->/.test(html), false, `${rel} contains unresolved template token`);
  assert.equal(PLACEHOLDER_RE.test(html), false, `${rel} contains leftover placeholder text or class`);
  assert.equal(/href="#"/.test(html), false, `${rel} contains dead href="#"`);
  assert.equal(/data-lang="[^"]+"/.test(html), false, `${rel} still contains unprocessed data-lang`);

  // Verify SEO, canonical, alternate Markdown, Open Graph, and Twitter Card metadata.
  const expectedCanonical = `${EXPECTED_SITE_URL}${route}`;
  const expectedMdUrl = `${EXPECTED_SITE_URL}/${ROUTE_TO_MD.get(route)}`;
  const expectedOgImage = `${EXPECTED_SITE_URL}/og/${ROUTE_TO_OG.get(route)}`;

  assert.match(html, /<title>[^<]+<\/title>/, `${rel} missing non-empty <title>`);
  assert.match(html, /<meta name="description" content="[^"]+" \/>/, `${rel} missing non-empty meta description`);
  assert.ok(
    html.includes(`<link rel="canonical" href="${expectedCanonical}" />`),
    `${rel} missing canonical link ${expectedCanonical}`,
  );
  assert.ok(
    html.includes(`<link rel="alternate" type="text/markdown" href="${expectedMdUrl}" />`),
    `${rel} missing markdown alternate link ${expectedMdUrl}`,
  );
  assert.ok(html.includes('<meta property="og:type" content="website" />'), `${rel} missing og:type`);
  assert.ok(
    html.includes('<meta property="og:site_name" content="Inference Provider API" />'),
    `${rel} missing og:site_name`,
  );
  assert.match(html, /<meta property="og:title" content="[^"]+" \/>/, `${rel} missing og:title`);
  assert.match(html, /<meta property="og:description" content="[^"]+" \/>/, `${rel} missing og:description`);
  assert.ok(
    html.includes(`<meta property="og:url" content="${expectedCanonical}" />`),
    `${rel} missing og:url matching canonical`,
  );
  assert.ok(
    html.includes(`<meta property="og:image" content="${expectedOgImage}" />`),
    `${rel} missing og:image ${expectedOgImage}`,
  );
  assert.ok(
    existsSync(join(DIST_DIR, "og", ROUTE_TO_OG.get(route))),
    `${rel} referenced OG image missing in site/dist/og/`,
  );
  assert.match(html, /<meta property="og:image:alt" content="[^"]+" \/>/, `${rel} missing og:image:alt`);
  assert.ok(html.includes('<meta property="og:image:width" content="1200" />'), `${rel} missing og:image:width`);
  assert.ok(html.includes('<meta property="og:image:height" content="630" />'), `${rel} missing og:image:height`);
  assert.ok(
    html.includes('<meta name="twitter:card" content="summary_large_image" />'),
    `${rel} missing twitter:card`,
  );
  assert.match(html, /<meta name="twitter:title" content="[^"]+" \/>/, `${rel} missing twitter:title`);
  assert.match(html, /<meta name="twitter:description" content="[^"]+" \/>/, `${rel} missing twitter:description`);
  assert.ok(
    html.includes(`<meta name="twitter:image" content="${expectedOgImage}" />`),
    `${rel} missing twitter:image`,
  );
  assert.match(html, /<meta name="twitter:image:alt" content="[^"]+" \/>/, `${rel} missing twitter:image:alt`);
}

// Verify root-relative internal links, markdown/text routes, copy targets, and fragment targets resolve.
for (const [route, html] of pageHtml) {
  for (const match of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
    const rawTarget = match[1];
    const [pathname, hash] = rawTarget.split("#");

    if (
      pathname.startsWith("/assets/") ||
      pathname.endsWith(".json") ||
      pathname.endsWith(".md") ||
      pathname.endsWith(".txt") ||
      pathname.endsWith(".xml")
    ) {
      const assetPath = join(DIST_DIR, pathname.slice(1));
      assert.ok(existsSync(assetPath), `${route}: missing file ${rawTarget}`);
      assert.ok(statSync(assetPath).size > 0, `${route}: empty file ${rawTarget}`);
      continue;
    }

    const targetRoute = pathname.endsWith("/") ? pathname : `${pathname}/`;
    assert.ok(ROUTE_TO_FILE.has(targetRoute), `${route}: unknown internal route ${rawTarget}`);
    if (hash) {
      const ids = pageIds.get(targetRoute);
      assert.ok(ids.has(hash), `${route}: broken fragment ${rawTarget}`);
    }
  }

  // Same-page fragment links (#foo)
  for (const match of html.matchAll(/\bhref="#([^"]+)"/g)) {
    const hash = match[1];
    assert.ok(pageIds.get(route).has(hash), `${route}: broken local fragment #${hash}`);
  }

  // Copy-as-Markdown targets
  for (const match of html.matchAll(/\bdata-copy-markdown="(\/[^"]+)"/g)) {
    const targetPath = join(DIST_DIR, match[1].slice(1));
    assert.ok(existsSync(targetPath), `${route}: missing data-copy-markdown target ${match[1]}`);
    assert.ok(statSync(targetPath).size > 0, `${route}: empty data-copy-markdown target ${match[1]}`);
  }
}

// Verify Shiki produced colored spans inside at least one code block on landing, API, and spec pages.
assert.match(pageHtml.get("/"), /<pre><code id="hero-code"><span style="color:#/i, "Landing hero code should be Shiki-highlighted");
assert.match(pageHtml.get("/api/"), /<pre><code id="api-types"><span style="color:#/i, "API types code should be Shiki-highlighted");
for (const tabCodeId of [
  "ex-chat",
  "ex-tools",
  "ex-search",
  "ex-images",
  "ex-decide",
  "ex-transcribe",
  "ex-synthesize",
  "ex-options",
]) {
  assert.match(
    pageHtml.get("/api/"),
    new RegExp(`<pre><code id="${tabCodeId}"><span style="color:#`, "i"),
    `API capability example #${tabCodeId} should be Shiki-highlighted`,
  );
}
assert.match(pageHtml.get("/spec/"), /<pre><code id="spec-code-1"><span style="color:#/i, "Spec code blocks should be Shiki-highlighted");

// Verify canonical SPEC.md single-source-of-truth invariants.
const canonicalSpec = readFileSync(join(REPO_ROOT, "SPEC.md"), "utf8");
const emittedSpecMd = readFileSync(join(DIST_DIR, "spec.md"), "utf8");
assert.equal(emittedSpecMd, canonicalSpec, "site/dist/spec.md must match canonical SPEC.md verbatim");

const canonicalSkill = readFileSync(join(REPO_ROOT, "skills", "build-with-ipa", "SKILL.md"), "utf8");
const emittedSkillMd = readFileSync(join(DIST_DIR, "skills", "build-with-ipa", "SKILL.md"), "utf8");
assert.equal(emittedSkillMd, canonicalSkill, "Emitted SKILL.md must match skills/build-with-ipa/SKILL.md verbatim");

const specHtml = pageHtml.get("/spec/");
assert.equal(specHtml.includes("Placeholder:"), false, "/spec/ must not contain placeholder text");
assert.equal(/href="\.\.?\//.test(specHtml), false, "/spec/ must rewrite repo-relative links");
assert.ok(specHtml.includes("Experimental Draft"), "/spec/ should display Experimental Draft status");
assert.ok(
  specHtml.includes("https://github.com/SamSamskies/inference-provider-api/commits/main/SPEC.md"),
  "/spec/ should link to SPEC.md commit history",
);

const specIds = pageIds.get("/spec/");
const specHeadings = [...canonicalSpec.matchAll(/^(#{2,3})\s+(.+)$/gm)]
  .map((m) => ({ depth: m[1].length, text: m[2].trim() }))
  .filter((h) => !(h.depth === 2 && h.text.toLowerCase() === "contents"));
for (const heading of specHeadings) {
  const id = slugify(heading.text);
  assert.ok(specIds.has(id), `/spec/ missing heading anchor id="${id}" for "${heading.text}"`);
}

// Verify sitemap.xml and robots.txt outputs.
const sitemapXml = readFileSync(join(DIST_DIR, "sitemap.xml"), "utf8");
assert.ok(
  sitemapXml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'),
  "sitemap.xml missing urlset namespace",
);
const locMatches = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
assert.equal(locMatches.length, ROUTE_TO_FILE.size, "sitemap.xml should list all 7 routes");
for (const route of ROUTE_TO_FILE.keys()) {
  assert.ok(
    locMatches.includes(`${EXPECTED_SITE_URL}${route}`),
    `sitemap.xml missing route ${EXPECTED_SITE_URL}${route}`,
  );
}

const robotsTxt = readFileSync(join(DIST_DIR, "robots.txt"), "utf8");
assert.ok(robotsTxt.includes("User-agent: *"), "robots.txt missing User-agent: *");
assert.ok(robotsTxt.includes("Allow: /"), "robots.txt missing Allow: /");
assert.ok(
  robotsTxt.includes(`Sitemap: ${EXPECTED_SITE_URL}/sitemap.xml`),
  "robots.txt missing Sitemap directive",
);

// Verify llms.txt & llms-full.txt outputs.
const llmsTxt = readFileSync(join(DIST_DIR, "llms.txt"), "utf8");
for (const expectedLink of [
  `${EXPECTED_SITE_URL}/index.md`,
  `${EXPECTED_SITE_URL}/getting-started.md`,
  `${EXPECTED_SITE_URL}/api.md`,
  `${EXPECTED_SITE_URL}/spec.md`,
  `${EXPECTED_SITE_URL}/tools.md`,
  `${EXPECTED_SITE_URL}/ecosystem.md`,
  `${EXPECTED_SITE_URL}/faq.md`,
  `${EXPECTED_SITE_URL}/skills/build-with-ipa/SKILL.md`,
  `${EXPECTED_SITE_URL}/llms-full.txt`,
]) {
  assert.ok(llmsTxt.includes(expectedLink), `llms.txt missing link to ${expectedLink}`);
}
const escapedSiteUrl = EXPECTED_SITE_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const match of llmsTxt.matchAll(new RegExp(`\\]\\((?:${escapedSiteUrl})?(/[^)]+)\\)`, "g"))) {
  const target = join(DIST_DIR, match[1].slice(1));
  assert.ok(existsSync(target), `llms.txt broken local link ${match[1]}`);
}

const llmsFullTxt = readFileSync(join(DIST_DIR, "llms-full.txt"), "utf8");
assert.ok(llmsFullTxt.includes("Typed decisions (System One)"), "llms-full.txt should include full SPEC.md content");
assert.ok(llmsFullTxt.includes("# Build with IPA"), "llms-full.txt should include build-with-ipa SKILL.md");
assert.ok(llmsFullTxt.includes("## Surface"), "llms-full.txt should include site docs markdown");

// Verify generated .md doc pages are clean Markdown without leaked layout tags or placeholders.
for (const mdName of ["index.md", "getting-started.md", "api.md", "tools.md", "ecosystem.md", "faq.md"]) {
  const mdText = readFileSync(join(DIST_DIR, mdName), "utf8");
  assert.match(mdText, /^#\s+/, `${mdName} should start with an H1 heading`);
  assert.equal(PLACEHOLDER_RE.test(mdText), false, `${mdName} contains leftover placeholder text`);
  const outsideCode = mdText.replace(/```[\s\S]*?```/g, "");
  assert.equal(
    /<(div|section|svg|button|nav|article|aside)\b/i.test(outsideCode),
    false,
    `${mdName} contains leaked layout HTML outside code blocks`,
  );
}

// Verify Markdown + Shiki helper pipeline directly.
const highlighter = await createHighlighterInstance();
try {
  const sample = [
    "## Sample Section",
    "",
    "| Col A | Col B |",
    "| --- | --- |",
    "| `foo` | bar |",
    "",
    "```ts",
    "const x: string = 'ok';",
    "```",
  ].join("\n");
  const { html, headings } = renderMarkdown(sample, { highlighter });
  assert.equal(headings.length, 1);
  assert.equal(headings[0].id, "sample-section");
  assert.match(html, /<h2 id="sample-section"/);
  assert.match(html, /<div class="table-wrap"/);
  assert.match(html, /<span style="color:#/);
} finally {
  highlighter.dispose();
}

// Verify site/mockup/ is removed and vercel.json is valid and targets site/dist.
assert.equal(existsSync(join(SITE_DIR, "mockup")), false, "site/mockup/ must be removed");
const vercelConfig = JSON.parse(readFileSync(join(REPO_ROOT, "vercel.json"), "utf8"));
assert.equal(vercelConfig.outputDirectory, "site/dist", "vercel.json must target site/dist");

console.log(
  `site check passed: ${buildResult.routes} routes, ${buildResult.markdownFiles} markdown files, ${searchIndex.length} search entries, sitemap/robots/OG/links verified.`,
);
