(() => {
  "use strict";

  const root = document.documentElement;
  const projectsArea = document.querySelector("#projects");
  const work = document.querySelector("#work");
  const archive = document.querySelector("#archive");
  const featuredGrid = document.querySelector(".featured-grid");
  const controls = document.querySelector("#project-controls");
  const emptyState = document.querySelector(".empty-state");
  const resultCount = document.querySelector("#result-count");
  const progress = document.querySelector(".scroll-progress");
  const motionButton = document.querySelector(".motion-button");
  const motionLabel = motionButton.querySelector("[data-motion-state]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const canAnimate = typeof Element.prototype.animate === "function";
  const categoryButtons = [...document.querySelectorAll("[data-category-filter]")];
  const techButtons = [...document.querySelectorAll("[data-tech]")];
  const resetButtons = [...document.querySelectorAll("[data-reset]")];
  const filters = { category: "all", technology: "" };

  const normalize = (text) => text.toLowerCase().replace(/[–—]/g, "-").replace(/[’‘]/g, "'");
  const projects = [...projectsArea.querySelectorAll(".project")].map((card) => ({
    card,
    title: card.querySelector("h3"),
    category: card.dataset.category,
    technologies: [...card.querySelectorAll("[data-tech]")].map((tag) => tag.dataset.tech),
    tags: card.querySelector(".project-category").textContent,
    summary: card.querySelector(".project-summary").textContent,
  }));

  const navItems = [...document.querySelectorAll(".section-nav a")].map((link) => ({
    link,
    target: document.getElementById(link.hash.slice(1)),
  }));
  let currentNav = navItems[0];
  let scrollFrame = 0;
  let userMotion = true;
  try {
    userMotion = localStorage.getItem("portfolio-motion") !== "off";
  } catch {
    // The control still applies for this page when storage is unavailable.
  }

  const motionEnabled = () => root.dataset.motion === "on";

  function setMotion() {
    const enabled = userMotion && !reducedMotion.matches;
    root.dataset.motion = enabled ? "on" : "off";
    motionLabel.textContent = enabled ? "On" : "Off";
    motionButton.setAttribute("aria-pressed", String(enabled));
    motionButton.disabled = reducedMotion.matches;
    motionButton.title = reducedMotion.matches ? "Your device prefers reduced motion" : "";

    if (!enabled) {
      for (const element of document.querySelectorAll("[data-reveal]")) {
        for (const animation of element.getAnimations?.() ?? []) animation.cancel();
      }
    }
    document.dispatchEvent(new Event("portfolio-motionchange"));
  }

  motionButton.hidden = false;
  motionButton.addEventListener("click", () => {
    if (reducedMotion.matches) return;
    userMotion = !userMotion;
    try {
      localStorage.setItem("portfolio-motion", userMotion ? "on" : "off");
    } catch {
      // Storage is optional when the page is opened directly from disk.
    }
    setMotion();
  });
  reducedMotion.addEventListener("change", setMotion);
  setMotion();

  function updateScroll() {
    scrollFrame = 0;
    const scrollable = root.scrollHeight - innerHeight;
    const travel = scrollable > 0 ? Math.min(1, Math.max(0, scrollY / scrollable)) : 0;
    progress.style.transform = `scaleX(${travel})`;

    const marker = Math.min(innerHeight * 0.32, 250);
    let active = navItems[0];
    for (const item of navItems) {
      if (!item.target.hidden && item.target.getBoundingClientRect().top <= marker) active = item;
    }
    if (scrollable > 0 && travel >= .995) active = navItems.at(-1);
    if (active === currentNav) return;
    currentNav.link.removeAttribute("aria-current");
    active.link.setAttribute("aria-current", "location");
    currentNav = active;
  }

  function queueScrollUpdate() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
  }

  addEventListener("scroll", queueScrollUpdate, { passive: true });
  addEventListener("resize", queueScrollUpdate, { passive: true });
  if ("ResizeObserver" in window) new ResizeObserver(queueScrollUpdate).observe(document.body);

  const layoutAnimations = new WeakMap();

  function applyFilters({ animate = true } = {}) {
    const animateLayout = animate && canAnimate && motionEnabled();
    const previous = new Map();
    if (animateLayout) {
      for (const { card } of projects) {
        layoutAnimations.get(card)?.cancel();
        if (!card.hidden) previous.set(card, card.getBoundingClientRect().top);
      }
    }

    const counts = new Map(categoryButtons.map((button) => [button.dataset.categoryFilter, 0]));
    const visible = [];
    for (const project of projects) {
      const { card, category, technologies } = project;
      const matchesTech = !filters.technology || technologies.includes(filters.technology);
      if (matchesTech) {
        counts.set("all", counts.get("all") + 1);
        counts.set(category, counts.get(category) + 1);
      }
      card.hidden = !matchesTech || (filters.category !== "all" && category !== filters.category);
      if (!card.hidden) visible.push(card);
    }

    featuredGrid.hidden = !visible.some((card) => featuredGrid.contains(card));
    archive.hidden = !visible.some((card) => archive.contains(card));
    emptyState.hidden = visible.length > 0;

    for (const button of categoryButtons) {
      const category = button.dataset.categoryFilter;
      button.setAttribute("aria-pressed", String(category === filters.category));
      button.querySelector("span").textContent = counts.get(category);
    }
    for (const button of techButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.tech === filters.technology));
    }
    const isFiltered = filters.category !== "all" || Boolean(filters.technology);
    for (const button of resetButtons) button.disabled = !isFiltered;

    const itemLabel = visible.length === 1 ? "project" : "projects";
    const activeTechnology = filters.technology ? ` · ${filters.technology}` : "";
    const nextCount = `${visible.length} ${itemLabel}${activeTechnology}`;
    if (resultCount.textContent !== nextCount) resultCount.textContent = nextCount;
    queueScrollUpdate();

    if (!animateLayout) return;
    const moves = visible.map((card) => ({ card, rect: card.getBoundingClientRect() }));
    for (const { card, rect } of moves) {
      if (rect.bottom < 0 || rect.top > innerHeight) continue;
      const previousTop = previous.get(card);
      const offset = previousTop === undefined ? 10 : previousTop - rect.top;
      if (Math.abs(offset) < 1) continue;
      const from = Math.min(55, Math.max(-55, offset));
      const animation = card.animate(
        [{ transform: `translateY(${from}px)`, opacity: previousTop === undefined ? .68 : 1 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: 240, easing: "cubic-bezier(.2, .72, .25, 1)" },
      );
      layoutAnimations.set(card, animation);
    }
  }

  function resetFilters(options) {
    filters.category = "all";
    filters.technology = "";
    applyFilters(options);
  }

  function scrollToHeading(heading) {
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start", behavior: motionEnabled() ? "smooth" : "auto" });
  }

  function filterBySkill(technology) {
    filters.category = "all";
    filters.technology = technology;
    applyFilters({ animate: false });
    scrollToHeading(work.querySelector("h2"));
  }

  controls.hidden = false;
  document.querySelector(".skills-hint").hidden = false;
  for (const button of techButtons) button.disabled = false;
  applyFilters({ animate: false });

  document.addEventListener("click", (event) => {
    const category = event.target.closest("[data-category-filter]");
    if (category) {
      filters.category = category.dataset.categoryFilter;
      applyFilters();
      return;
    }

    const tag = event.target.closest("[data-tech]");
    if (tag) {
      const technology = filters.technology === tag.dataset.tech ? "" : tag.dataset.tech;
      if (tag.closest(".skills-section")) {
        filterBySkill(technology);
      } else {
        filters.technology = technology;
        applyFilters();
      }
      return;
    }

    if (event.target.closest("[data-reset]")) {
      resetFilters();
      categoryButtons[0].focus({ preventScroll: true });
      return;
    }

    const archiveLink = event.target.closest('.section-nav a[href="#archive"]');
    if (archiveLink && archive.hidden) resetFilters({ animate: false });
  });

  let lastDrawer = null;
  projectsArea.addEventListener("toggle", (event) => {
    if (event.target.matches(".project-details[open]")) lastDrawer = event.target;
  }, true);

  if (canAnimate && "IntersectionObserver" in window) {
    const reveal = new IntersectionObserver((entries, observer) => {
      const visible = entries.filter((entry) => entry.isIntersecting);
      visible.forEach(({ target }, index) => {
        observer.unobserve(target);
        if (!motionEnabled() || target.getAnimations().length) return;
        target.animate(
          [{ opacity: .64, translate: "0 9px" }, { opacity: 1, translate: "0 0" }],
          { duration: 345, delay: Math.min(index, 4) * 35, easing: "cubic-bezier(.2, .72, .25, 1)", fill: "backwards" },
        );
      });
    }, { threshold: 0.12 });
    document.querySelectorAll("[data-reveal]").forEach((element) => reveal.observe(element));
  }

  let sheenFrame = 0;
  let sheenPointer;
  projectsArea.addEventListener("pointermove", (event) => {
    if (!finePointer.matches || event.pointerType === "touch" || !motionEnabled()) return;
    const card = event.target.closest(".project");
    if (!card) return;
    sheenPointer = { card, x: event.clientX, y: event.clientY };
    if (sheenFrame) return;
    sheenFrame = requestAnimationFrame(() => {
      sheenFrame = 0;
      const { card: active, x, y } = sheenPointer;
      const rect = active.getBoundingClientRect();
      active.style.setProperty("--spot-x", `${x - rect.left}px`);
      active.style.setProperty("--spot-y", `${y - rect.top}px`);
    });
  }, { passive: true });

  const palette = document.querySelector("#palette");
  const paletteButton = document.querySelector(".palette-trigger");
  const paletteInput = document.querySelector("#palette-query");
  const optionsList = document.querySelector("#palette-results");
  const noOptions = document.querySelector(".palette-empty");
  const paletteClose = document.querySelector(".palette-close");
  let previousFocus = null;
  let rows = [];
  let selected = -1;

  const projectCommands = projects.map(({ card, title, tags, summary, technologies }) => ({
    label: title.textContent,
    kind: "Project",
    terms: `${card.id} ${tags} ${summary} ${technologies.join(" ")}`,
    run() {
      if (card.hidden) resetFilters({ animate: false });
      try {
        history.pushState(null, "", `#${card.id}`);
      } catch {
        // A restricted file viewer can still scroll to the result.
      }
      scrollToHeading(title);
    },
  }));
  const skillCommands = [...new Set(projects.flatMap(({ technologies }) => technologies))].sort()
    .map((technology) => ({
      label: technology,
      kind: "Filter",
      terms: `filter skill stack technology ${technology}`,
      run() { filterBySkill(technology); },
    }));

  function linkCommand(anchor, label, terms) {
    return { label, kind: "Link", terms, run() { anchor.click(); } };
  }

  const directCommands = [
    linkCommand(document.querySelector("#profile-github"), "GitHub profile", "github source code repository"),
    linkCommand(document.querySelector("#profile-cv"), "Download CV", "cv resume résumé pdf download"),
  ];
  const projectLinks = projects.flatMap(({ card, title }) => [...card.querySelectorAll(".project-actions a")].map((anchor) => {
    const label = anchor.textContent.trim();
    const aliases = anchor.dataset.searchTerms ?? (label === "Live App" ? "live demo deployed app" : "");
    return linkCommand(anchor, `${label} · ${title.textContent}`, `${card.id} ${title.textContent} ${label} ${aliases}`);
  }));

  const liveCommand = projectLinks.find((command) => command.label.startsWith("Live App"));
  const suggested = [projectCommands[0], projectCommands[1], skillCommands.find((command) => command.label === "Python"), liveCommand, ...directCommands].filter(Boolean);
  const commands = [...projectCommands, ...skillCommands, ...directCommands, ...projectLinks].map((command) => ({
    ...command,
    searchLabel: normalize(command.label),
    searchTerms: normalize(`${command.label} ${command.terms}`),
  }));

  function moveSelection(index, scroll = true) {
    if (selected >= 0) rows[selected]?.node.setAttribute("aria-selected", "false");
    selected = index;
    const row = rows[index];
    if (!row) {
      paletteInput.removeAttribute("aria-activedescendant");
      return;
    }
    row.node.setAttribute("aria-selected", "true");
    paletteInput.setAttribute("aria-activedescendant", row.node.id);
    if (scroll) row.node.scrollIntoView({ block: "nearest" });
  }

  function renderOptions() {
    const query = normalize(paletteInput.value).trim();
    const tokens = query.split(/\s+/).filter(Boolean);
    const rank = (command) => {
      if (command.searchLabel === query) return 0;
      if (command.searchLabel.startsWith(query)) return 1;
      if (command.searchLabel.includes(query)) return 2;
      return command.kind === "Filter" ? 3 : 4;
    };
    const results = tokens.length
      ? commands.filter((command) => tokens.every((word) => command.searchTerms.includes(word))).sort((a, b) => rank(a) - rank(b))
      : suggested;

    rows = results.map((command, index) => {
      const node = document.createElement("li");
      node.id = `palette-option-${index}`;
      node.className = "palette-option";
      node.dataset.option = String(index);
      node.setAttribute("role", "option");
      node.setAttribute("aria-selected", "false");
      const name = document.createElement("span");
      const kind = document.createElement("span");
      name.textContent = command.label;
      kind.textContent = command.kind;
      node.append(name, kind);
      return { command, node };
    });
    optionsList.replaceChildren(...rows.map(({ node }) => node));
    optionsList.scrollTop = 0;
    noOptions.hidden = rows.length > 0;
    paletteInput.setAttribute("aria-expanded", String(rows.length > 0));
    moveSelection(rows.length ? 0 : -1, false);
  }

  function openPalette() {
    if (palette.open) return;
    previousFocus = document.activeElement;
    paletteInput.value = "";
    renderOptions();
    palette.showModal();
    paletteInput.focus({ preventScroll: true });
  }

  function runOption(index) {
    const choice = rows[index];
    if (!choice) return;
    previousFocus = null;
    palette.close("command");
    choice.command.run();
  }

  if (typeof palette.showModal === "function") {
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) paletteButton.querySelector("kbd").textContent = "Ctrl K";
    paletteButton.hidden = false;
    paletteButton.addEventListener("click", openPalette);
    paletteClose.addEventListener("click", () => palette.close());
    paletteInput.addEventListener("input", renderOptions);
    paletteInput.addEventListener("keydown", (event) => {
      if (event.isComposing || !rows.length) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        moveSelection((selected + step + rows.length) % rows.length);
      }
      if (event.key === "Enter") {
        event.preventDefault();
        runOption(selected);
      }
    });
    optionsList.addEventListener("click", (event) => {
      const option = event.target.closest("[data-option]");
      if (option) runOption(Number(option.dataset.option));
    });
    palette.addEventListener("close", () => {
      if (palette.open) return;
      paletteInput.setAttribute("aria-expanded", "false");
      paletteInput.removeAttribute("aria-activedescendant");
      previousFocus?.focus({ preventScroll: true });
      previousFocus = null;
    });
  }

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey
        && event.key.toLowerCase() === "k" && !paletteButton.hidden) {
      event.preventDefault();
      if (palette.open) palette.close();
      else openPalette();
      return;
    }
    if (event.key !== "Escape" || event.defaultPrevented || palette.open) return;
    const focusedDrawer = document.activeElement?.closest(".project-details[open]");
    const visibleDrawers = [...projectsArea.querySelectorAll(".project:not([hidden]) .project-details[open]")];
    const drawer = focusedDrawer || (visibleDrawers.includes(lastDrawer) ? lastDrawer : visibleDrawers.at(-1));
    if (!drawer) return;
    drawer.open = false;
    drawer.querySelector("summary").focus({ preventScroll: true });
  });
})();
