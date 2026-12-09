// IPA website mockup — shared behavior. Progressive enhancement only:
// every page is readable and navigable without this script.

// --- Polyfills, loaded only where native support is missing ---------------
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js");
}

const hasInvokers = "commandForElement" in HTMLButtonElement.prototype;

// --- Responsive primary navigation (one nav tree; popover when it does not fit)
const header = document.querySelector(".site-header");
const inner = header?.querySelector(".header-inner");
const menu = header?.querySelector("#site-menu");

if (header && inner && menu) {
  let lastWidth = 0;

  const layout = () => {
    const width = inner.clientWidth;
    const isWide = header.classList.contains("is-wide");
    // While collapsed, only re-measure when the header has grown.
    if (!isWide && width <= lastWidth) {
      lastWidth = width;
      return;
    }
    const wasOpen = menu.matches(":popover-open");
    inner.classList.add("is-measuring");
    header.classList.add("is-wide");
    menu.removeAttribute("popover");
    const fits = inner.scrollWidth <= inner.clientWidth;
    if (!fits) {
      header.classList.remove("is-wide");
      menu.setAttribute("popover", "auto");
      if (wasOpen) menu.showPopover();
    }
    requestAnimationFrame(() => inner.classList.remove("is-measuring"));
    lastWidth = width;
  };

  const ro = new ResizeObserver(layout);
  ro.observe(header);
  ro.observe(menu);
}

// --- Color scheme toggle (two-state: system <-> opposite of system) --------
const schemeMeta = document.querySelector('meta[name="color-scheme"]');
const darkQuery = matchMedia("(prefers-color-scheme: dark)");

const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* storage blocked: still apply for this page view */ }
  },
};

for (const button of document.querySelectorAll(".theme-toggle")) {
  button.addEventListener("click", () => {
    const current = schemeMeta.content;
    const rendered = current === "light dark" ? (darkQuery.matches ? "dark" : "light") : current;
    const target = rendered === "dark" ? "light" : "dark";
    const system = darkQuery.matches ? "dark" : "light";
    const stored = target === system ? null : target;
    storage.set("color-scheme", stored);
    schemeMeta.content = stored ?? "light dark";
  });
}

addEventListener("storage", (event) => {
  if (event.key === "color-scheme") schemeMeta.content = event.newValue ?? "light dark";
});

// --- Search dialog ---------------------------------------------------------
const searchDialog = document.getElementById("search");

addEventListener("keydown", (event) => {
  if (!searchDialog || searchDialog.open) return;
  const isShortcut = (event.key === "k" && (event.metaKey || event.ctrlKey)) ||
    (event.key === "/" && !event.target.closest("input, textarea, [contenteditable]"));
  if (isShortcut) {
    event.preventDefault();
    searchDialog.showModal();
  }
});

searchDialog?.querySelector("input")?.addEventListener("input", (event) => {
  const q = event.target.value.trim().toLowerCase();
  let shown = 0;
  for (const li of searchDialog.querySelectorAll(".result-group li")) {
    const match = !q || li.textContent.toLowerCase().includes(q);
    li.hidden = !match;
    if (match) shown++;
  }
  for (const group of searchDialog.querySelectorAll(".result-group")) {
    group.hidden = !group.querySelector("li:not([hidden])");
  }
  const empty = searchDialog.querySelector(".no-results");
  if (empty) empty.hidden = shown > 0;
});

if (searchDialog && !("closedBy" in HTMLDialogElement.prototype)) {
  const outside = (e, d) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  searchDialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, searchDialog); });
  searchDialog.addEventListener("pointerup", (e) => {
    if (pressedOutside && outside(e, searchDialog)) searchDialog.close();
  });
}

// --- Copy buttons ------------------------------------------------------------
const timers = new WeakMap();
let lastMessage = "";

function report(button, ok) {
  const tip = button.nextElementSibling;
  clearTimeout(timers.get(button));
  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");
  let message = ok ? "Copied" : "Copy failed";
  if (message === lastMessage) message += "\u00A0";
  lastMessage = message;
  tip.textContent = "";
  button.setAttribute(ok ? "data-copied" : "data-failed", "");
  requestAnimationFrame(() => (tip.textContent = message));
  timers.set(button, setTimeout(() => {
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    tip.textContent = "";
  }, 2000));
}

async function copy(button, target) {
  const text = target.innerText.trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    report(button, true);
  } catch {
    report(button, false);
  }
}

if (hasInvokers) {
  document.addEventListener("command", (event) => {
    if (event.command === "--copy") copy(event.source, event.target);
  }, true);
} else {
  // Minimal invoker-commands fallback for this mockup: copy + dialog open/close.
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    const button = event.target.closest("button[command][commandfor]");
    if (!button) return;
    const target = document.getElementById(button.getAttribute("commandfor"));
    if (!target) return;
    const command = button.getAttribute("command");
    if (command === "--copy") copy(button, target);
    else if (command === "show-modal") target.showModal();
    else if (command === "close") target.close();
  });
}

// --- Disclosure buttons (docs sidebar on narrow screens) --------------------
for (const button of document.querySelectorAll("[data-disclosure]")) {
  const panel = document.getElementById(button.getAttribute("aria-controls"));
  if (!panel) continue;
  const narrow = matchMedia(button.dataset.disclosure);
  const sync = () => {
    panel.hidden = narrow.matches;
    button.setAttribute("aria-expanded", String(!narrow.matches));
  };
  sync();
  narrow.addEventListener("change", sync);
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
  });
}

// --- Table of contents scrollspy -------------------------------------------
const tocLinks = [...document.querySelectorAll(".toc-nav ul:first-of-type a[href^='#']")];

if (tocLinks.length) {
  if (CSS.supports("scroll-target-group: auto")) {
    const sync = () => {
      const current = document.querySelector(".toc-nav a:target-current");
      for (const link of tocLinks) link.setAttribute("aria-current", link === current ? "true" : "false");
    };
    sync();
    document.addEventListener("scrollend", sync);
  } else {
    const sections = tocLinks
      .map((link) => document.getElementById(link.hash.slice(1)))
      .filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const link of tocLinks) {
          const active = link.hash === `#${entry.target.id}`;
          link.classList.toggle("target-current", active);
          link.setAttribute("aria-current", String(active));
        }
      }
    }, { rootMargin: "-20% 0px -70% 0px", threshold: 0 });
    for (const section of sections) observer.observe(section);
  }
}

// --- Mockup-only: placeholder annotations toggle ---------------------------
const annotate = document.querySelector("[data-annotate-toggle]");
const applyAnnotate = (on) => {
  document.documentElement.toggleAttribute("data-annotate", on);
  annotate?.setAttribute("aria-pressed", String(on));
};
applyAnnotate(storage.get("ipa-mock-annotate") === "1");
annotate?.addEventListener("click", () => {
  const on = !document.documentElement.hasAttribute("data-annotate");
  storage.set("ipa-mock-annotate", on ? "1" : null);
  applyAnnotate(on);
});
