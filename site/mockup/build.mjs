// Assembles the mockup pages: copies shared chrome (head, header, search,
// footer, mockup bar) from index.html into src/*.html and marks the current
// page in each nav. Mockup-only; run with `node site/mockup/build.mjs`.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const index = readFileSync(join(dir, "index.html"), "utf8");
const sidebar = readFileSync(join(dir, "src/_sidebar.html"), "utf8").trimEnd();

const slice = (start, end, includeEnd = true) => {
  const a = index.indexOf(start);
  const b = index.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`Marker not found: ${start} … ${end}`);
  return index.slice(a, includeEnd ? b + end.length : b);
};

const head = slice("<!doctype html>", "</head>");
const chrome = "    " + slice('<svg width="0"', "</dialog>");
const footer = "    " + slice('<footer class="site-footer">', "  </body>", false).trimEnd();

const current = (html, href) =>
  html.replaceAll(' aria-current="page"', "").replaceAll(`<a href="${href}">`, `<a href="${href}" aria-current="page">`);

for (const file of readdirSync(join(dir, "src"))) {
  if (!file.endsWith(".html") || file.startsWith("_")) continue;
  const src = readFileSync(join(dir, "src", file), "utf8");
  const title = src.match(/<!--@head:(.*?)-->/)[1];

  const html = src
    .replace(/<!--@head:.*?-->/, head.replace("— Mockup: Landing", `— Mockup: ${title}`))
    .replace("<!--@chrome-->", current(chrome, file))
    .replace("<!--@sidebar-->", current(sidebar, file))
    .replace("<!--@footer-->", `${current(footer, file)}\n  </body>\n</html>`);

  writeFileSync(join(dir, file), html);
  console.log(`built ${file}`);
}
