// Inference Provider API website — progressive enhancement only:
// every page is readable and navigable without this script.

// --- Polyfills, loaded only where native support is missing ---------------
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js");
}

const hasInvokers = "commandForElement" in HTMLButtonElement.prototype;

// --- Responsive primary navigation (one nav tree; popover when narrow) -----
const header = document.querySelector(".site-header");
const inner = header?.querySelector(".header-inner");
const menu = header?.querySelector("#site-menu");

if (header && inner && menu) {
  let lastWidth = 0;

  const layout = () => {
    const width = inner.clientWidth;
    const isWide = header.classList.contains("is-wide");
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

// --- Search dialog (static build-time index + light-dismiss fallback) ------
const searchDialog = document.getElementById("search");
const searchInput = searchDialog?.querySelector("input");
const searchTitle = searchDialog?.querySelector("#search-title");
const searchBody = searchDialog?.querySelector(".search-body");
const noResultsEl = searchDialog?.querySelector(".no-results");
const suggestedGroups = searchBody ? [...searchBody.querySelectorAll(".result-group")] : [];

let dynamicContainer = null;
let indexPromise = null;

function loadSearchIndex() {
  if (!indexPromise) {
    indexPromise = fetch("/search-index.json")
      .then((res) => (res.ok ? res.json() : []))
      .catch(() => []);
  }
  return indexPromise;
}

function appendHighlightedText(parent, text, tokens) {
  if (!tokens.length) {
    parent.textContent = text;
    return;
  }
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  let lastIndex = 0;
  for (const match of text.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parent.append(document.createTextNode(text.slice(lastIndex, idx)));
    }
    const mark = document.createElement("mark");
    mark.textContent = match[0];
    parent.append(mark);
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    parent.append(document.createTextNode(text.slice(lastIndex)));
  }
}

function createIconSvg(iconName) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${iconName || "book"}`);
  svg.append(use);
  return svg;
}

function scoreEntry(entry, tokens) {
  const titleLower = entry.title.toLowerCase();
  const pageLower = entry.page.toLowerCase();
  const textLower = entry.text.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    const inTitle = titleLower.includes(token);
    const inPage = pageLower.includes(token);
    const inText = textLower.includes(token);
    if (!inTitle && !inPage && !inText) return 0;
    if (inTitle) score += titleLower.startsWith(token) ? 12 : 8;
    if (inPage) score += 4;
    if (inText) score += 2;
  }
  if (!entry.url.includes("#")) score += 1;
  return score;
}

function renderSearchResults(entries, query) {
  if (!searchBody || !searchTitle || !noResultsEl) return;

  if (!dynamicContainer) {
    dynamicContainer = document.createElement("div");
    dynamicContainer.className = "search-dynamic";
    searchBody.insertBefore(dynamicContainer, noResultsEl);
  }
  dynamicContainer.replaceChildren();

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    for (const group of suggestedGroups) group.hidden = false;
    searchTitle.textContent = "Suggested";
    noResultsEl.hidden = true;
    return;
  }

  for (const group of suggestedGroups) group.hidden = true;

  const ranked = [];
  for (const entry of entries) {
    const score = scoreEntry(entry, tokens);
    if (score > 0) ranked.push({ entry, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 12).map((item) => item.entry);

  if (top.length === 0) {
    searchTitle.textContent = "No results";
    noResultsEl.hidden = false;
    return;
  }

  noResultsEl.hidden = true;
  searchTitle.textContent = `${top.length} ${top.length === 1 ? "result" : "results"}`;

  const byGroup = new Map();
  for (const item of top) {
    const groupName = item.group || "Docs";
    if (!byGroup.has(groupName)) byGroup.set(groupName, []);
    byGroup.get(groupName).push(item);
  }

  for (const [groupName, items] of byGroup) {
    const groupEl = document.createElement("div");
    groupEl.className = "result-group";
    const h2 = document.createElement("h2");
    h2.textContent = groupName;
    const ul = document.createElement("ul");

    for (const item of items) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.className = "result";
      a.href = item.url;
      a.append(createIconSvg(item.icon));

      const strong = document.createElement("strong");
      appendHighlightedText(strong, item.title, tokens);
      a.append(strong);

      const span = document.createElement("span");
      const subtitle = item.url.includes("#") && item.page !== item.title
        ? `${item.page} — ${item.excerpt}`
        : item.excerpt;
      appendHighlightedText(span, subtitle, tokens);
      a.append(span);

      li.append(a);
      ul.append(li);
    }

    groupEl.append(h2, ul);
    dynamicContainer.append(groupEl);
  }
}

addEventListener("keydown", (event) => {
  if (!searchDialog || searchDialog.open) return;
  const isShortcut = (event.key === "k" && (event.metaKey || event.ctrlKey)) ||
    (event.key === "/" && !event.target.closest("input, textarea, [contenteditable]"));
  if (isShortcut) {
    event.preventDefault();
    loadSearchIndex();
    searchDialog.showModal();
  }
});

document.querySelectorAll('button[command="show-modal"][commandfor="search"]').forEach((btn) => {
  btn.addEventListener("click", () => {
    loadSearchIndex();
  });
});

searchInput?.addEventListener("input", async (event) => {
  const query = event.target.value;
  const entries = await loadSearchIndex();
  renderSearchResults(entries, query);
});

searchDialog?.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const focusables = [searchInput, ...searchDialog.querySelectorAll(".result-group:not([hidden]) .result")]
    .filter(Boolean);
  if (focusables.length <= 1) return;
  const currentIndex = focusables.indexOf(document.activeElement);
  event.preventDefault();
  if (event.key === "ArrowDown") {
    const next = currentIndex < 0 ? 1 : (currentIndex + 1) % focusables.length;
    focusables[next].focus();
  } else {
    const prev = currentIndex <= 0 ? focusables.length - 1 : currentIndex - 1;
    focusables[prev].focus();
  }
});

searchDialog?.addEventListener("click", (event) => {
  const link = event.target.closest("a.result");
  if (!link) return;
  const targetUrl = new URL(link.href, location.href);
  if (targetUrl.pathname === location.pathname) {
    searchDialog.close();
  }
});

if (searchDialog && !("closedBy" in HTMLDialogElement.prototype)) {
  searchDialog.addEventListener("click", (event) => {
    if (event.target !== searchDialog) return;
    const rect = searchDialog.getBoundingClientRect();
    const isContent = rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!isContent) searchDialog.close();
  });
}

// --- Copy buttons (native Invoker Commands with fallback) ------------------
const timers = new WeakMap();
let lastMessage = "";

function report(button, ok) {
  const tip = button.nextElementSibling;
  if (!tip) return;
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
  const text = target?.innerText.trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    report(button, true);
  } catch {
    report(button, false);
  }
}

if (hasInvokers) {
  // Native 'command' events do not bubble, so listen on each target element.
  const boundTargets = new Set();
  for (const button of document.querySelectorAll('button[command="--copy"][commandfor]')) {
    const targetId = button.getAttribute("commandfor");
    const target = targetId ? document.getElementById(targetId) : null;
    if (!target || boundTargets.has(target)) continue;
    boundTargets.add(target);
    target.addEventListener("command", (event) => {
      if (event.command === "--copy") copy(event.source, event.target);
    });
  }
} else {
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

// --- Copy full page as Markdown (fetched from emitted .md route) ----------
const markdownCache = new Map();

function fetchMarkdown(url) {
  if (!markdownCache.has(url)) {
    const promise = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    }).catch((err) => {
      markdownCache.delete(url);
      throw err;
    });
    markdownCache.set(url, promise);
  }
  return markdownCache.get(url);
}

async function copyMarkdown(button, url) {
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      const blobPromise = fetchMarkdown(url).then((text) => new Blob([text], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blobPromise })]);
    } else {
      const text = await fetchMarkdown(url);
      await navigator.clipboard.writeText(text);
    }
    report(button, true);
  } catch {
    report(button, false);
  }
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-copy-markdown]");
  if (!button) return;
  const url = button.getAttribute("data-copy-markdown");
  if (url) copyMarkdown(button, url);
});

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

// --- Accessible capability tabs (focusgroup + hidden="until-found") -------
const tabContainers = [...document.querySelectorAll("[data-tabs]")];

if (tabContainers.length) {
  let useManualRoving = false;

  if (!Object.hasOwn(HTMLElement.prototype, "focusGroup")) {
    import("https://unpkg.com/@microsoft/focusgroup-polyfill@latest/dist/index.min.js")
      .then((mod) => mod.polyfill?.())
      .catch(() => {
        useManualRoving = true;
        for (const container of tabContainers) {
          const tabs = [...container.querySelectorAll('.tablist button[id]')];
          for (const tab of tabs) {
            tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
          }
        }
      });
  }

  for (const container of tabContainers) {
    const tablist = container.querySelector(".tablist");
    const tabs = tablist ? [...tablist.querySelectorAll("button[id]")] : [];
    const panels = [...container.querySelectorAll('[role="tabpanel"][aria-labelledby]')];
    if (!tablist || !tabs.length || !panels.length) continue;

    const panelByTabId = new Map(panels.map((p) => [p.getAttribute("aria-labelledby"), p]));
    const tabById = new Map(tabs.map((t) => [t.id, t]));

    const selectTab = (selectedTab, { scroll = true } = {}) => {
      for (const tab of tabs) {
        const isSelected = tab === selectedTab;
        tab.setAttribute("aria-selected", String(isSelected));
        tab.toggleAttribute("focusgroupstart", isSelected);
        if (useManualRoving) tab.tabIndex = isSelected ? 0 : -1;
        const panel = panelByTabId.get(tab.id);
        if (!panel) continue;
        if (isSelected) {
          panel.removeAttribute("hidden");
        } else {
          panel.hidden = "until-found";
        }
      }
      if (scroll) {
        selectedTab.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
      }
    };

    for (const tab of tabs) {
      tab.addEventListener("click", () => selectTab(tab));
      tab.addEventListener("focus", () => selectTab(tab));
    }

    tablist.addEventListener("keydown", (event) => {
      if (!useManualRoving) return;
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      const isRtl = getComputedStyle(tablist).direction === "rtl";
      let nextIdx = -1;
      if (event.key === "ArrowRight") nextIdx = (idx + (isRtl ? -1 : 1) + tabs.length) % tabs.length;
      else if (event.key === "ArrowLeft") nextIdx = (idx + (isRtl ? 1 : -1) + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIdx = 0;
      else if (event.key === "End") nextIdx = tabs.length - 1;
      if (nextIdx !== -1) {
        event.preventDefault();
        tabs[nextIdx].focus();
        selectTab(tabs[nextIdx]);
      }
    });

    container.addEventListener("beforematch", (event) => {
      const panel = event.target.closest?.('[role="tabpanel"]');
      const tab = panel ? tabById.get(panel.getAttribute("aria-labelledby")) : null;
      if (tab) selectTab(tab);
    });

    if (!CSS.supports("animation-timeline", "scroll()") && tabs.length > 1) {
      const first = tabs[0];
      const last = tabs[tabs.length - 1];
      const edgeObserver = new IntersectionObserver((entries) => {
        for (const { target, intersectionRatio } of entries) {
          if (target === first) tablist.classList.toggle("more-start", intersectionRatio < 1);
          if (target === last) tablist.classList.toggle("more-end", intersectionRatio < 1);
        }
      }, { root: tablist, threshold: 1, rootMargin: "1px" });
      edgeObserver.observe(first);
      edgeObserver.observe(last);
    }
  }
}
