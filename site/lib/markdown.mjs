// Shared Markdown + Shiki rendering helpers used by build.mjs and check.mjs.
import { Marked } from "marked";
import { createHighlighter } from "shiki";

const SHIKI_THEME = "github-dark-default";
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

/**
 * Render Markdown to HTML using the site's code blocks, responsive table wrappers,
 * and unique heading anchors, also returning extracted headings for ToC generation.
 */
export function renderMarkdown(markdown, { highlighter, idPrefix = "md" } = {}) {
  const headings = [];
  const slugCounts = new Map();
  let codeCounter = 0;

  const uniqueSlug = (text) => {
    const base = slugify(text) || "section";
    const count = slugCounts.get(base) ?? 0;
    slugCounts.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const plain = inner.replace(/<[^>]*>/g, "").trim();
        const id = uniqueSlug(plain);
        headings.push({ level: depth, id, text: plain });
        if (depth >= 2 && depth <= 4) {
          return `<h${depth} id="${id}" tabindex="-1">${inner}<a class="anchor" href="#${id}" aria-label="Link to ${escapeHtml(plain)}">#</a></h${depth}>\n`;
        }
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
      code({ text, lang }) {
        codeCounter += 1;
        const codeId = `${idPrefix}-code-${codeCounter}`;
        const labelLang = lang ? escapeHtml(lang.trim()) : "text";
        const highlighted = highlightCode(text, lang, highlighter);
        return [
          `<div class="code">`,
          `  <div class="code-head"><span>${labelLang}</span>${copyControlMarkup(codeId, `Copy ${labelLang} snippet`)}</div>`,
          `<pre><code id="${codeId}">${highlighted}</code></pre>`,
          `</div>\n`,
        ].join("\n");
      },
      table(token) {
        const headerCells = token.header
          .map((cell) => {
            const align = cell.align ? ` style="text-align:${cell.align}"` : "";
            return `<th scope="col"${align}>${this.parser.parseInline(cell.tokens)}</th>`;
          })
          .join("");
        const bodyRows = token.rows
          .map((row) => {
            const cells = row
              .map((cell, idx) => {
                const align = cell.align ? ` style="text-align:${cell.align}"` : "";
                const label = token.header[idx]?.text?.replace(/<[^>]*>/g, "").trim() ?? "";
                if (idx === 0) {
                  return `<th scope="row"${align}>${this.parser.parseInline(cell.tokens)}</th>`;
                }
                return `<td data-label="${escapeHtml(label)}"${align}>${this.parser.parseInline(cell.tokens)}</td>`;
              })
              .join("");
            return `<tr>${cells}</tr>`;
          })
          .join("\n");
        return `<div class="table-wrap" role="region" tabindex="0"><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`;
      },
    },
  });

  const html = marked.parse(markdown);
  return { html, headings };
}
