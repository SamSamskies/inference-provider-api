// Static site builder for the Inference Provider API website.
// Reads site/src/**, SPEC.md, and skills/build-with-ipa/SKILL.md and writes
// clean URLs, assets, search-index.json, llms.txt, llms-full.txt, and .md routes to site/dist/.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { htmlToMarkdown } from "./lib/html-to-md.mjs";
import {
  createHighlighterInstance,
  escapeHtml,
  highlightCode,
  renderSpecMarkdown,
  unescapeHtml,
} from "./lib/markdown.mjs";

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = dirname(SITE_DIR);
const SPEC_PATH = join(REPO_ROOT, "SPEC.md");
const SKILL_PATH = join(REPO_ROOT, "skills", "build-with-ipa", "SKILL.md");
const SRC_DIR = join(SITE_DIR, "src");
const PAGES_DIR = join(SRC_DIR, "pages");
const DIST_DIR = join(SITE_DIR, "dist");
export const DEFAULT_SITE_URL = "https://inferenceproviderapi.com";

const ROUTES = [
  { file: "index.html", route: "/", out: "index.html", mdOut: "index.md", ogImage: "home.png" },
  { file: "getting-started.html", route: "/getting-started/", out: "getting-started/index.html", mdOut: "getting-started.md", ogImage: "getting-started.png" },
  { file: "api.html", route: "/api/", out: "api/index.html", mdOut: "api.md", ogImage: "api.png" },
  { file: "spec.html", route: "/spec/", out: "spec/index.html", mdOut: "spec.md", ogImage: "spec.png" },
  { file: "tools.html", route: "/tools/", out: "tools/index.html", mdOut: "tools.md", ogImage: "tools.png" },
  { file: "ecosystem.html", route: "/ecosystem/", out: "ecosystem/index.html", mdOut: "ecosystem.md", ogImage: "ecosystem.png" },
  { file: "faq.html", route: "/faq/", out: "faq/index.html", mdOut: "faq.md", ogImage: "faq.png" },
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

    const cleanHeadingHtml = headingMatch[1]
      .replace(/<span\b[^>]*class="secnum"[^>]*>[\s\S]*?<\/span>/gi, "")
      .replace(/<a\b[^>]*class="anchor"[^>]*>[\s\S]*?<\/a>/gi, "");
    const title = stripTags(cleanHeadingHtml).replace(/#$/, "").trim();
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

function renderSpecNavigation(headings) {
  const sidebarItems = headings
    .filter((h) => h.level === 2)
    .map((h) => `            <li><a href="#${h.id}">${h.sectionNumber}. ${escapeHtml(h.text)}</a></li>`)
    .join("\n");

  const tocItems = headings
    .filter((h) => h.level === 2 || h.level === 3)
    .map((h) => {
      const cls = h.level === 3 ? ' class="toc-sub"' : "";
      return `            <li${cls}><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`;
    })
    .join("\n");

  return { sidebarItems, tocItems };
}

function formatSiteUrl(path, siteUrl) {
  return siteUrl ? `${siteUrl}${path}` : path;
}

function stripYamlFrontmatter(markdown) {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "");
}

function buildSitemapXml(routes, siteUrl) {
  const urls = routes
    .map((entry) => `  <url>\n    <loc>${escapeHtml(formatSiteUrl(entry.route, siteUrl))}</loc>\n  </url>`)
    .join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    "",
  ].join("\n");
}

function buildRobotsTxt(siteUrl) {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${formatSiteUrl("/sitemap.xml", siteUrl)}`,
    "",
  ].join("\n");
}

function buildLlmsTxt(pageEntries, siteUrl) {
  const byFile = new Map(pageEntries.map((p) => [p.file, p]));
  const docFiles = ["index.html", "getting-started.html", "api.html", "tools.html", "ecosystem.html", "faq.html"];
  const docLines = docFiles
    .map((file) => {
      const entry = byFile.get(file);
      return `- [${entry.meta.title}](${formatSiteUrl(`/${entry.mdOut}`, siteUrl)}): ${entry.meta.description}`;
    })
    .join("\n");

  return [
    "# Inference Provider API (IPA)",
    "",
    "> An open proposed browser API (Experimental Draft) for provider-agnostic, user-controlled AI inference on the web via `window.inference`. Applications send requests without API keys; the user's browser or extension handles origin-scoped permission and routes to cloud or local providers.",
    "",
    "All documentation pages are also available as clean Markdown sibling files (for example `/getting-started/` → `/getting-started.md`, `/` → `/index.md`, and `/spec/` → `/spec.md`).",
    "",
    "## Documentation",
    "",
    docLines,
    "",
    "## Specification",
    "",
    `- [Inference Provider API Specification (SPEC.md)](${formatSiteUrl("/spec.md", siteUrl)}): Canonical normative specification (Experimental Draft) covering types, behavior, errors, feature discovery, capabilities, and security.`,
    "",
    "## Agent Skill & Full Context",
    "",
    `- [build-with-ipa Skill (SKILL.md)](${formatSiteUrl("/skills/build-with-ipa/SKILL.md", siteUrl)}): Coding-agent skill for integrating \`window.inference\` into web apps.`,
    `- [Full documentation bundle (llms-full.txt)](${formatSiteUrl("/llms-full.txt", siteUrl)}): Combined single-file context containing all site docs, canonical SPEC.md, and the build-with-ipa skill.`,
    "",
    "## Optional",
    "",
    "- [GitHub Repository](https://github.com/SamSamskies/inference-provider-api): Source repository, TypeScript packages (`ipa-tools`, `ipa-prompt-api-fallback`), and live examples.",
    "- [Live Examples Gallery](https://samsamskies.github.io/inference-provider-api/): Interactive demos covering chat, tool calling, hosted search, images, typed decisions, speech, and Prompt API fallback.",
    "- [SPEC.md Commit History](https://github.com/SamSamskies/inference-provider-api/commits/main/SPEC.md): Canonical change history for the Experimental Draft specification.",
    "",
  ].join("\n");
}

function buildLlmsFullTxt(docMarkdowns, specMarkdown, skillMarkdown, siteUrl) {
  const cleanSkill = stripYamlFrontmatter(skillMarkdown).trim();
  const sections = [
    [
      "# Inference Provider API — Full Documentation Context",
      "",
      "Combined machine-readable context generated from the website documentation, canonical `SPEC.md`, and `skills/build-with-ipa/SKILL.md`.",
    ].join("\n"),
    ...docMarkdowns.map(({ route, mdOut, markdown }) => [
      `Source: ${formatSiteUrl(`/${mdOut}`, siteUrl)} (HTML: ${formatSiteUrl(route, siteUrl)})`,
      "",
      markdown.trim(),
    ].join("\n")),
    [
      `Source: ${formatSiteUrl("/spec.md", siteUrl)} (HTML: ${formatSiteUrl("/spec/", siteUrl)})`,
      "",
      specMarkdown.trim(),
    ].join("\n"),
    [
      `Source: ${formatSiteUrl("/skills/build-with-ipa/SKILL.md", siteUrl)}`,
      "",
      cleanSkill,
    ].join("\n"),
  ];

  return `${sections.join("\n\n---\n\n")}\n`;
}

export async function buildSite(options = {}) {
  const siteUrl = (options.siteUrl ?? process.env.SITE_URL ?? DEFAULT_SITE_URL).replace(/\/+$/, "");
  const baseLayout = readFileSync(join(SRC_DIR, "layouts", "base.html"), "utf8");
  const sidebarLayout = readFileSync(join(SRC_DIR, "layouts", "sidebar.html"), "utf8");
  const specMarkdown = readFileSync(SPEC_PATH, "utf8");
  const skillMarkdown = readFileSync(SKILL_PATH, "utf8");

  rmSync(DIST_DIR, { recursive: true, force: true });
  mkdirSync(join(DIST_DIR, "assets"), { recursive: true });
  mkdirSync(join(DIST_DIR, "og"), { recursive: true });

  cpSync(join(SRC_DIR, "assets", "site.css"), join(DIST_DIR, "assets", "site.css"));
  cpSync(join(SRC_DIR, "assets", "site.js"), join(DIST_DIR, "assets", "site.js"));
  cpSync(join(SRC_DIR, "assets", "favicon.svg"), join(DIST_DIR, "assets", "favicon.svg"));
  cpSync(join(SRC_DIR, "assets", "site-og"), join(DIST_DIR, "og"), {
    recursive: true,
    filter: (src) => src === join(SRC_DIR, "assets", "site-og") || src.endsWith(".png"),
  });
  cpSync(join(REPO_ROOT, "examples", "og"), join(DIST_DIR, "assets", "og"), {
    recursive: true,
    filter: (src) => src === join(REPO_ROOT, "examples", "og") || src.endsWith(".png"),
  });

  const highlighter = await createHighlighterInstance();
  const searchEntries = [];
  const docMarkdowns = [];
  const pageEntries = [];
  let markdownFiles = 0;

  try {
    const knownFiles = new Set(ROUTES.map((r) => r.file));
    for (const file of readdirSync(PAGES_DIR)) {
      if (file.endsWith(".html") && !knownFiles.has(file)) {
        throw new Error(`Unregistered page in site/src/pages/: ${file}`);
      }
    }

    const renderedSpec = renderSpecMarkdown(specMarkdown, {
      highlighter,
      repoRoot: REPO_ROOT,
    });
    const specNav = renderSpecNavigation(renderedSpec.headings);

    for (const entry of ROUTES) {
      const source = readFileSync(join(PAGES_DIR, entry.file), "utf8");
      const { meta, body } = parsePageMeta(source, entry.file);
      pageEntries.push({ ...entry, meta });

      const pageTitle = entry.route === "/"
        ? meta.title
        : `${meta.title} — Inference Provider API`;

      let preparedBody = body.replace("<!--@sidebar-->", markCurrentNav(sidebarLayout, entry.route));

      if (entry.route === "/spec/") {
        preparedBody = preparedBody
          .replace("<!--@spec-sidebar-->", specNav.sidebarItems)
          .replace("<!--@spec-title-->", escapeHtml(renderedSpec.title))
          .replace("<!--@spec-lede-->", renderedSpec.ledeHtml)
          .replace("<!--@spec-status-->", escapeHtml(renderedSpec.status))
          .replace("<!--@spec-body-->", renderedSpec.html)
          .replace("<!--@spec-toc-->", specNav.tocItems);

        writeFileSync(join(DIST_DIR, entry.mdOut), specMarkdown, "utf8");
        markdownFiles += 1;
      } else {
        const pageMarkdown = htmlToMarkdown(body, { title: meta.title });
        writeFileSync(join(DIST_DIR, entry.mdOut), pageMarkdown, "utf8");
        docMarkdowns.push({ route: entry.route, mdOut: entry.mdOut, markdown: pageMarkdown });
        markdownFiles += 1;
      }

      const renderedBody = highlightCodeBlocks(preparedBody, highlighter);

      const canonicalUrl = formatSiteUrl(entry.route, siteUrl);
      const mdUrl = formatSiteUrl(`/${entry.mdOut}`, siteUrl);
      const ogImageUrl = formatSiteUrl(`/og/${entry.ogImage}`, siteUrl);
      const ogImageAlt = meta.ogImageAlt ?? pageTitle;

      let html = baseLayout
        .replaceAll("<!--@title-->", escapeHtml(pageTitle))
        .replaceAll("<!--@description-->", escapeHtml(meta.description ?? ""))
        .replaceAll("<!--@canonical-->", escapeHtml(canonicalUrl))
        .replaceAll("<!--@mdUrl-->", escapeHtml(mdUrl))
        .replaceAll("<!--@ogImage-->", escapeHtml(ogImageUrl))
        .replaceAll("<!--@ogImageAlt-->", escapeHtml(ogImageAlt))
        .replace("<!--@content-->", renderedBody);

      html = markCurrentNav(html, entry.route);

      const outPath = join(DIST_DIR, entry.out);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, html, "utf8");

      searchEntries.push(...extractSearchEntries(html, meta, entry.route));
    }

    const skillOutPath = join(DIST_DIR, "skills", "build-with-ipa", "SKILL.md");
    mkdirSync(dirname(skillOutPath), { recursive: true });
    writeFileSync(skillOutPath, skillMarkdown, "utf8");
    markdownFiles += 1;

    writeFileSync(join(DIST_DIR, "sitemap.xml"), buildSitemapXml(ROUTES, siteUrl), "utf8");
    writeFileSync(join(DIST_DIR, "robots.txt"), buildRobotsTxt(siteUrl), "utf8");
    writeFileSync(join(DIST_DIR, "llms.txt"), buildLlmsTxt(pageEntries, siteUrl), "utf8");
    writeFileSync(
      join(DIST_DIR, "llms-full.txt"),
      buildLlmsFullTxt(docMarkdowns, specMarkdown, skillMarkdown, siteUrl),
      "utf8",
    );
    writeFileSync(join(DIST_DIR, "search-index.json"), JSON.stringify(searchEntries), "utf8");
  } finally {
    highlighter.dispose();
  }

  return { routes: ROUTES.length, markdownFiles, searchEntries: searchEntries.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = await buildSite();
  console.log(
    `Built ${result.routes} pages, ${result.markdownFiles} markdown files, and ${result.searchEntries} search entries into site/dist/`,
  );
}
