// Static site builder for the Inference Provider API website.
// Reads site/src/** and writes clean URLs + assets + search-index.json to site/dist/.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHighlighterInstance, escapeHtml, highlightCode, unescapeHtml } from "./lib/markdown.mjs";

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(SITE_DIR, "src");
const PAGES_DIR = join(SRC_DIR, "pages");
const DIST_DIR = join(SITE_DIR, "dist");

const ROUTES = [
  { file: "index.html", route: "/", out: "index.html" },
  { file: "getting-started.html", route: "/getting-started/", out: "getting-started/index.html" },
  { file: "api.html", route: "/api/", out: "api/index.html" },
  { file: "spec.html", route: "/spec/", out: "spec/index.html" },
  { file: "tools.html", route: "/tools/", out: "tools/index.html" },
  { file: "ecosystem.html", route: "/ecosystem/", out: "ecosystem/index.html" },
  { file: "faq.html", route: "/faq/", out: "faq/index.html" },
];

function parsePageMeta(source, filename) {
  const match = source.match(/^<!--@meta\s+(\{[\s\S]*?\})\s*-->\s*/);
  if (!match) {
    throw new Error(`Missing <!--@meta {...} --> header in ${filename}`);
  }
  const meta = JSON.parse(match[1]);
  const body = source.slice(match[0].length);
  return { meta, body };
}

function markCurrentNav(html, route) {
  const cleared = html.replaceAll(' aria-current="page"', "");
  if (route === "/") {
    return cleared.replaceAll('<a href="/">', '<a href="/" aria-current="page">');
  }
  return cleared.replaceAll(`<a href="${route}">`, `<a href="${route}" aria-current="page">`);
}

function highlightCodeBlocks(html, highlighter) {
  return html.replace(
    /<pre><code([^>]*)data-lang="([^"]+)"([^>]*)>([\s\S]*?)<\/code><\/pre>/g,
    (_full, beforeAttrs, lang, afterAttrs, inner) => {
      const attrs = `${beforeAttrs}${afterAttrs}`.trim();
      const rawCode = unescapeHtml(inner);
      const highlighted = highlightCode(rawCode, lang, highlighter);
      const attrSuffix = attrs ? ` ${attrs}` : "";
      return `<pre><code${attrSuffix}>${highlighted}</code></pre>`;
    },
  );
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&nbsp;", " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractIdSections(html) {
  const sections = [];
  const openRe = /<section\b([^>]*)>/gi;
  let openMatch;
  while ((openMatch = openRe.exec(html)) !== null) {
    const attrs = openMatch[1];
    const idMatch = attrs.match(/\bid="([^"]+)"/);
    if (!idMatch) continue;

    const bodyStart = openMatch.index + openMatch[0].length;
    let depth = 1;
    const tagRe = /<\/?section\b[^>]*>/gi;
    tagRe.lastIndex = bodyStart;
    let bodyEnd = -1;
    let tagMatch;
    while ((tagMatch = tagRe.exec(html)) !== null) {
      if (/^<\/section/i.test(tagMatch[0])) {
        depth -= 1;
        if (depth === 0) {
          bodyEnd = tagMatch.index;
          break;
        }
      } else {
        depth += 1;
      }
    }
    if (bodyEnd === -1) continue;
    sections.push({ id: idMatch[1], body: html.slice(bodyStart, bodyEnd) });
  }
  return sections;
}

function extractSearchEntries(fullHtml, meta, route) {
  const mainMatch = fullHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (!mainMatch) return [];
  const mainHtml = mainMatch[1];

  const entries = [];
  const seenUrls = new Set();

  for (const { id, body } of extractIdSections(mainHtml)) {
    const headingMatch = body.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
    if (!headingMatch) continue;

    const title = stripTags(headingMatch[1]).replace(/#$/, "").trim();
    const text = stripTags(body);
    if (!title || !text) continue;

    const url = `${route}#${id}`;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);

    const excerptSource = text.startsWith(title) ? text.slice(title.length).trim() : text;
    const excerpt = excerptSource.length > 130 ? `${excerptSource.slice(0, 127).trimEnd()}…` : excerptSource;

    entries.push({
      title,
      page: meta.title,
      group: meta.group ?? "Docs",
      icon: meta.icon ?? "book",
      url,
      excerpt: excerpt || meta.description || meta.title,
      text: `${meta.title} ${title} ${text}`.slice(0, 2500),
    });
  }

  if (entries.length === 0) {
    const text = stripTags(mainHtml);
    entries.push({
      title: meta.title,
      page: meta.title,
      group: meta.group ?? "Docs",
      icon: meta.icon ?? "book",
      url: route,
      excerpt: meta.description ?? meta.title,
      text: `${meta.title} ${text}`.slice(0, 2500),
    });
  } else {
    // Also index the page root so searching the page title directly surfaces the page itself.
    const pageText = stripTags(mainHtml).slice(0, 1800);
    entries.unshift({
      title: meta.title,
      page: meta.title,
      group: meta.group ?? "Docs",
      icon: meta.icon ?? "book",
      url: route,
      excerpt: meta.description ?? meta.title,
      text: `${meta.title} ${meta.description ?? ""} ${pageText}`.slice(0, 2000),
    });
  }

  return entries;
}

export async function buildSite() {
  const baseLayout = readFileSync(join(SRC_DIR, "layouts", "base.html"), "utf8");
  const sidebarLayout = readFileSync(join(SRC_DIR, "layouts", "sidebar.html"), "utf8");

  rmSync(DIST_DIR, { recursive: true, force: true });
  mkdirSync(join(DIST_DIR, "assets"), { recursive: true });

  cpSync(join(SRC_DIR, "assets", "site.css"), join(DIST_DIR, "assets", "site.css"));
  cpSync(join(SRC_DIR, "assets", "site.js"), join(DIST_DIR, "assets", "site.js"));

  const highlighter = await createHighlighterInstance();
  const searchEntries = [];

  try {
    const knownFiles = new Set(ROUTES.map((r) => r.file));
    for (const file of readdirSync(PAGES_DIR)) {
      if (file.endsWith(".html") && !knownFiles.has(file)) {
        throw new Error(`Unregistered page in site/src/pages/: ${file}`);
      }
    }

    for (const entry of ROUTES) {
      const source = readFileSync(join(PAGES_DIR, entry.file), "utf8");
      const { meta, body } = parsePageMeta(source, entry.file);

      const pageTitle = entry.route === "/"
        ? meta.title
        : `${meta.title} — Inference Provider API`;

      const renderedBody = highlightCodeBlocks(
        body.replace("<!--@sidebar-->", markCurrentNav(sidebarLayout, entry.route)),
        highlighter,
      );

      let html = baseLayout
        .replaceAll("<!--@title-->", escapeHtml(pageTitle))
        .replaceAll("<!--@description-->", escapeHtml(meta.description ?? ""))
        .replace("<!--@content-->", renderedBody);

      html = markCurrentNav(html, entry.route);

      const outPath = join(DIST_DIR, entry.out);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, html, "utf8");

      searchEntries.push(...extractSearchEntries(html, meta, entry.route));
    }

    writeFileSync(join(DIST_DIR, "search-index.json"), JSON.stringify(searchEntries), "utf8");
  } finally {
    highlighter.dispose();
  }

  return { routes: ROUTES.length, searchEntries: searchEntries.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = await buildSite();
  console.log(`Built ${result.routes} pages and ${result.searchEntries} search entries into site/dist/`);
}
