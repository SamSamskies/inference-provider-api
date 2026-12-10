// Shared Markdown + Shiki rendering helpers used by build.mjs and check.mjs.
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { Marked } from "marked";
import { createHighlighter } from "shiki";

const SHIKI_THEME = "tokyo-night";
const SHIKI_LANGS = ["js", "ts", "html", "bash", "json", "css", "markdown"];

const LANG_ALIASES = new Map([
  ["javascript", "js"],
  ["mjs", "js"],
  ["cjs", "js"],
  ["typescript", "ts"],
  ["tsx", "ts"],
  ["jsx", "js"],
  ["sh", "bash"],
  ["shell", "bash"],
  ["zsh", "bash"],
  ["md", "markdown"],
]);

/** Escape HTML special characters for safe text/attribute emission. */
export function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Unescape basic HTML entities from HTML-authored code blocks before highlighting. */
export function unescapeHtml(str) {
  return String(str)
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

/** Create a GitHub-style heading slug from plain heading text. */
export function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/<[^>]*>/g, "")
    .replace(/[`'".,/#!$%^&*;:{}=~()?[\]\\]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Initialize a reusable Shiki highlighter instance. */
export async function createHighlighterInstance() {
  return createHighlighter({
    themes: [SHIKI_THEME],
    langs: SHIKI_LANGS,
  });
}

function normalizeLang(lang) {
  if (!lang) return null;
  const clean = String(lang).trim().toLowerCase();
  const mapped = LANG_ALIASES.get(clean) ?? clean;
  return SHIKI_LANGS.includes(mapped) ? mapped : null;
}

/**
 * Highlight code to inner token HTML suitable for placing inside <code>...</code>.
 * Falls back to escaped plain text if the language is absent or unsupported.
 */
export function highlightCode(code, lang, highlighter) {
  const normalized = normalizeLang(lang);
  if (!normalized || !highlighter) {
    return escapeHtml(code);
  }
  const { tokens } = highlighter.codeToTokens(code, {
    lang: normalized,
    theme: SHIKI_THEME,
  });
  return tokens
    .map((line) =>
      line
        .map((token) => {
          const content = escapeHtml(token.content);
          const styles = [];
          if (token.color) styles.push(`color:${token.color}`);
          if (token.fontStyle && (token.fontStyle & 1)) styles.push("font-style:italic");
          if (token.fontStyle && (token.fontStyle & 2)) styles.push("font-weight:600");
          return styles.length ? `<span style="${styles.join(";")}">${content}</span>` : content;
        })
        .join(""),
    )
    .join("\n");
}

function copyControlMarkup(targetId, label) {
  return `<span class="copy"><button type="button" class="copy-button" command="--copy" commandfor="${escapeHtml(targetId)}" aria-label="${escapeHtml(label)}"><svg class="icon idle" aria-hidden="true"><use href="#i-copy" /></svg><svg class="icon done" aria-hidden="true"><use href="#i-check" /></svg></button><span class="tip" role="status"></span></span>`;
}

function renderTableHtml(token, parser) {
  const headerCells = token.header
    .map((cell) => {
      const align = cell.align ? ` style="text-align:${cell.align}"` : "";
      return `<th scope="col"${align}>${parser.parseInline(cell.tokens)}</th>`;
    })
    .join("");
  const bodyRows = token.rows
    .map((row) => {
      const cells = row
        .map((cell, idx) => {
          const align = cell.align ? ` style="text-align:${cell.align}"` : "";
          const label = unescapeHtml(cell.text ?? "").replace(/<[^>]*>/g, "").trim();
          const colLabel = unescapeHtml(token.header[idx]?.text ?? "").replace(/<[^>]*>/g, "").trim();
          if (idx === 0) {
            return `<th scope="row"${align}>${parser.parseInline(cell.tokens)}</th>`;
          }
          return `<td data-label="${escapeHtml(colLabel || label)}"${align}>${parser.parseInline(cell.tokens)}</td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("\n");
  const firstHeader = unescapeHtml(token.header[0]?.text ?? "").replace(/<[^>]*>/g, "").trim();
  const ariaLabel = firstHeader ? `${firstHeader} table` : "Data table";
  return `<div class="table-wrap" role="region" aria-label="${escapeHtml(ariaLabel)}" tabindex="0"><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`;
}

function renderCodeBlockHtml({ text, lang, codeId, highlighter }) {
  const labelLang = lang ? escapeHtml(lang.trim()) : "text";
  const highlighted = highlightCode(text, lang, highlighter);
  return [
    `<div class="code">`,
    `  <div class="code-head"><span>${labelLang}</span>${copyControlMarkup(codeId, `Copy ${labelLang} snippet`)}</div>`,
    `<pre><code id="${codeId}">${highlighted}</code></pre>`,
    `</div>\n`,
  ].join("\n");
}

function createSlugger() {
  const slugCounts = new Map();
  return (text) => {
    const base = slugify(text) || "section";
    const count = slugCounts.get(base) ?? 0;
    slugCounts.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

/**
 * Render Markdown to HTML using the site's code blocks, responsive table wrappers,
 * and unique heading anchors, also returning extracted headings for ToC generation.
 */
export function renderMarkdown(markdown, { highlighter, idPrefix = "md" } = {}) {
  const headings = [];
  const uniqueSlug = createSlugger();
  let codeCounter = 0;

  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const plain = unescapeHtml(inner.replace(/<[^>]*>/g, "")).trim();
        const id = uniqueSlug(plain);
        headings.push({ level: depth, id, text: plain });
        if (depth >= 2 && depth <= 4) {
          return `<h${depth} id="${id}" tabindex="-1">${inner}<a class="anchor" href="#${id}" aria-label="Link to ${escapeHtml(plain)}">#</a></h${depth}>\n`;
        }
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
      code({ text, lang }) {
        codeCounter += 1;
        return renderCodeBlockHtml({
          text,
          lang,
          codeId: `${idPrefix}-code-${codeCounter}`,
          highlighter,
        });
      },
      table(token) {
        return renderTableHtml(token, this.parser);
      },
    },
  });

  const html = marked.parse(markdown);
  return { html, headings };
}

function rewriteRepoLink(href, repoRoot, repoUrl) {
  if (!href || (!href.startsWith("./") && !href.startsWith("../"))) {
    return href;
  }
  const [rawPath, hash] = href.split("#");
  const cleanRel = rawPath.replace(/^\.\//, "").replace(/\/+$/, "");
  let kind = "blob";
  if (repoRoot) {
    const absPath = resolve(repoRoot, rawPath);
    if (existsSync(absPath) && statSync(absPath).isDirectory()) {
      kind = "tree";
    }
  }
  const baseUrl = repoUrl.replace(/\/+$/, "");
  return `${baseUrl}/${kind}/main/${cleanRel}${hash ? `#${hash}` : ""}`;
}

function isContentsList(token) {
  if (!token || token.type !== "list" || !token.items?.length) return false;
  return token.items.every((item) => {
    const trimmed = item.text.trim();
    return /^\[[^\]]+\]\(#[^)]+\)$/.test(trimmed);
  });
}

/**
 * Render canonical SPEC.md into sectioned HTML with numbered h2 sections,
 * heading anchors, Shiki code blocks, rewritten repo-relative links,
 * and extracted metadata/headings for the spec page layout.
 */
export function renderSpecMarkdown(
  markdown,
  {
    highlighter,
    repoRoot,
    repoUrl = "https://github.com/SamSamskies/inference-provider-api",
    idPrefix = "spec",
  } = {},
) {
  const marked = new Marked({ gfm: true, breaks: false });
  const rawTokens = marked.lexer(markdown);

  let title = "Inference Provider API";
  let ledeHtml = "";
  let ledeText = "";
  let status = "Experimental Draft";

  // Inspect leading header block (H1, subtitle lede, **Status:**, and ## Contents).
  const bodyTokens = [];
  let seenH1 = false;
  let seenLede = false;
  let seenStatus = false;
  let skipNextContentsList = false;

  for (const token of rawTokens) {
    if (!seenH1 && token.type === "heading" && token.depth === 1) {
      seenH1 = true;
      title = token.text.trim();
      continue;
    }
    if (seenH1 && !seenLede && token.type === "paragraph") {
      seenLede = true;
      ledeHtml = marked.parseInline(token.text.trim());
      ledeText = unescapeHtml(ledeHtml.replace(/<[^>]*>/g, "")).trim();
      continue;
    }
    if (seenH1 && !seenStatus && token.type === "paragraph") {
      const statusMatch = token.text.trim().match(/^\*\*Status:\*\*\s*(.+)$/);
      if (statusMatch) {
        seenStatus = true;
        status = statusMatch[1].trim();
        continue;
      }
    }
    if (token.type === "heading" && token.depth === 2 && token.text.trim().toLowerCase() === "contents") {
      skipNextContentsList = true;
      continue;
    }
    if (skipNextContentsList) {
      skipNextContentsList = false;
      if (isContentsList(token)) {
        continue;
      }
    }
    bodyTokens.push(token);
  }

  const headings = [];
  const uniqueSlug = createSlugger();
  let codeCounter = 0;
  let sectionCounter = 0;
  let currentSectionNumber = null;

  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const plain = unescapeHtml(inner.replace(/<[^>]*>/g, "")).trim();
        const id = uniqueSlug(plain);
        if (depth === 2) {
          // Id lives on the enclosing <section id="..."> to avoid duplicate IDs.
          headings.push({ level: 2, id, text: plain, sectionNumber: currentSectionNumber });
          return `<h2><span class="secnum">${currentSectionNumber}</span><span>${inner}</span><a class="anchor" href="#${id}" aria-label="Link to ${escapeHtml(plain)}">#</a></h2>\n`;
        }
        if (depth >= 3 && depth <= 4) {
          headings.push({ level: depth, id, text: plain });
          return `<h${depth} id="${id}" tabindex="-1"><span>${inner}</span><a class="anchor" href="#${id}" aria-label="Link to ${escapeHtml(plain)}">#</a></h${depth}>\n`;
        }
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
      code({ text, lang }) {
        codeCounter += 1;
        return renderCodeBlockHtml({
          text,
          lang,
          codeId: `${idPrefix}-code-${codeCounter}`,
          highlighter,
        });
      },
      table(token) {
        return renderTableHtml(token, this.parser);
      },
      link({ href, title: linkTitle, tokens }) {
        const resolvedHref = rewriteRepoLink(href, repoRoot, repoUrl);
        const text = this.parser.parseInline(tokens);
        const titleAttr = linkTitle ? ` title="${escapeHtml(linkTitle)}"` : "";
        return `<a href="${escapeHtml(resolvedHref)}"${titleAttr}>${text}</a>`;
      },
    },
  });

  // Group tokens into leading intro + one <section> per h2.
  const introTokens = [];
  const sections = [];
  let activeSection = null;

  for (const token of bodyTokens) {
    if (token.type === "heading" && token.depth === 2) {
      sectionCounter += 1;
      const plainHeading = unescapeHtml(marked.parseInline(token.text).replace(/<[^>]*>/g, "")).trim();
      const previewId = slugify(plainHeading) || `section-${sectionCounter}`;
      activeSection = { sectionNumber: sectionCounter, previewId, tokens: [token] };
      sections.push(activeSection);
    } else if (activeSection) {
      activeSection.tokens.push(token);
    } else {
      introTokens.push(token);
    }
  }

  const parts = [];
  if (introTokens.length) {
    introTokens.links = rawTokens.links;
    const introHtml = marked.parser(introTokens);
    if (introHtml.trim()) {
      parts.push(`<div class="spec-intro">\n${introHtml}</div>`);
    }
  }

  for (const section of sections) {
    currentSectionNumber = section.sectionNumber;
    const headingCountBefore = headings.length;
    section.tokens.links = rawTokens.links;
    const sectionHtml = marked.parser(section.tokens);
    const h2Heading = headings.slice(headingCountBefore).find((h) => h.level === 2);
    const sectionId = h2Heading?.id ?? section.previewId;
    parts.push(`<section id="${sectionId}" tabindex="-1">\n${sectionHtml}</section>`);
  }

  return {
    title,
    ledeHtml,
    ledeText,
    status,
    html: parts.join("\n\n"),
    headings,
  };
}
