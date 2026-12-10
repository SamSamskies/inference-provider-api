// Build and verification script for the static site.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./build.mjs";
import { createHighlighterInstance, renderMarkdown } from "./lib/markdown.mjs";

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(SITE_DIR, "dist");

const EXPECTED_FILES = [
  "index.html",
  "getting-started/index.html",
  "api/index.html",
  "spec/index.html",
  "tools/index.html",
  "ecosystem/index.html",
  "faq/index.html",
  "assets/site.css",
  "assets/site.js",
  "search-index.json",
];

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

const pageIds = new Map();
const pageHtml = new Map();
for (const [route, rel] of ROUTE_TO_FILE) {
  const html = readFileSync(join(DIST_DIR, rel), "utf8");
  pageHtml.set(route, html);
  const ids = new Set();
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    ids.add(match[1]);
  }
  pageIds.set(route, ids);

  // Verify zero mockup leftovers or dead placeholder hrefs.
  assert.equal(html.includes("mockbar"), false, `${rel} contains mockbar`);
  assert.equal(html.includes("data-annotate"), false, `${rel} contains data-annotate`);
  assert.equal(html.includes("data-note="), false, `${rel} contains data-note`);
  assert.equal(/href="#"/.test(html), false, `${rel} contains dead href="#"`);
  assert.equal(/data-lang="[^"]+"/.test(html), false, `${rel} still contains unprocessed data-lang`);
}

// Verify root-relative internal links and fragment targets resolve.
for (const [route, html] of pageHtml) {
  for (const match of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
    const rawTarget = match[1];
    const [pathname, hash] = rawTarget.split("#");

    if (pathname.startsWith("/assets/") || pathname.endsWith(".json")) {
      const assetPath = join(DIST_DIR, pathname.slice(1));
      assert.ok(existsSync(assetPath), `${route}: missing asset ${rawTarget}`);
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
}

// Verify Shiki produced colored spans inside at least one code block on landing and API pages.
assert.match(pageHtml.get("/"), /<pre><code id="hero-code"><span style="color:#/i, "Landing hero code should be Shiki-highlighted");
assert.match(pageHtml.get("/api/"), /<pre><code id="api-types"><span style="color:#/i, "API types code should be Shiki-highlighted");

// Verify Markdown + Shiki pipeline (used by SPEC.md rendering in #102).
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

console.log(`site check passed: ${buildResult.routes} routes, ${searchIndex.length} search entries, all links & fragments verified.`);
