// Minimal zero-dependency dev server for site/dist/ with rebuild on site/src/,
// SPEC.md, and skills/build-with-ipa/SKILL.md edits.
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./build.mjs";

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = dirname(SITE_DIR);
const SPEC_PATH = join(REPO_ROOT, "SPEC.md");
const SKILL_PATH = join(REPO_ROOT, "skills", "build-with-ipa", "SKILL.md");
const SRC_DIR = join(SITE_DIR, "src");
const DIST_DIR = join(SITE_DIR, "dist");
const PORT = Number(process.env.PORT || 4321);

const MIME = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".txt", "text/plain; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
]);

await buildSite();

let timer = null;
function scheduleRebuild(label) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      const result = await buildSite();
      console.log(`Rebuilt (${label}): ${result.routes} pages, ${result.markdownFiles} markdown files`);
    } catch (error) {
      console.error("Rebuild failed:", error);
    }
  }, 100);
}

watch(SRC_DIR, { recursive: true }, (_event, filename) => {
  if (filename) scheduleRebuild(filename);
});
watch(SPEC_PATH, () => scheduleRebuild("SPEC.md"));
watch(SKILL_PATH, () => scheduleRebuild("skills/build-with-ipa/SKILL.md"));

function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const candidate = join(DIST_DIR, clean);
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    return candidate;
  }
  const indexCandidate = join(candidate, "index.html");
  if (existsSync(indexCandidate) && statSync(indexCandidate).isFile()) {
    return indexCandidate;
  }
  return null;
}

const server = createServer((req, res) => {
  const filePath = resolveFile(req.url ?? "/");
  if (!filePath) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const type = MIME.get(extname(filePath)) ?? "application/octet-stream";
  res.writeHead(200, { "content-type": type });
  res.end(readFileSync(filePath));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Previewing site/dist/ at http://127.0.0.1:${PORT}/`);
});
