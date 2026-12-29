/*
 * FPScope UI
 * Loads data/estimator-data.json, wires up the searchable dropdowns and
 * renders the estimate. Calculation lives in js/calculator.js.
 */
(function () {
  "use strict";

  var calculator = window.FPScopeCalculator;
  var DATA_URL = "data/estimator-data.json";
  var SCALE_MAX_FPS = 200;

  var state = {
    data: null,
    lists: null,
    selection: null,
    result: null,
    comboboxes: Object.create(null),
    openKey: null
  };

  var dom = {};

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                      */
  /* ------------------------------------------------------------------ */

  function byId(id) {
    return document.getElementById(id);
  }

  function setText(id, text) {
    var element = byId(id);
    if (element) {
      element.textContent = text;
    }
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function roundTo(value, decimals) {
    var factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  function formatNumber(value, decimals) {
    return calculator.formatNumber(value, decimals);
  }

  function normalizeText(value) {
    return String(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function formatDate(value) {
    if (typeof value !== "string" || value.trim() === "") {
      return "date not set";
    }

    var date;
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (match) {
      date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    } else {
      date = new Date(value);
    }

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    try {
      return new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC"
      }).format(date);
    } catch (error) {
      return value;
    }
  }

  function versionLabel(meta) {
    return meta && meta.version ? "v" + meta.version : "unversioned";
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                               */
  /* ------------------------------------------------------------------ */

  function cacheDom() {
    dom.form = byId("estimator-form");
    dom.resetButton = byId("reset-button");
    dom.resultPanel = byId("result-panel");
    dom.resultSkeleton = byId("result-skeleton");
    dom.resultContent = byId("result-content");
    dom.resultError = byId("result-error");
    dom.errorTitle = byId("error-title");
    dom.errorSummary = byId("error-summary");
    dom.errorList = byId("error-list");
    dom.errorHint = byId("error-hint");
    dom.fpsRange = byId("fps-range");
    dom.cpuLimitRow = byId("cpu-limit-row");
    dom.cpuLimitBar = byId("cpu-limit-bar");
    dom.gpuLimitRow = byId("gpu-limit-row");
    dom.gpuLimitBar = byId("gpu-limit-bar");
    dom.ramNote = byId("ram-note");
    dom.mathSteps = byId("math-steps");
    dom.mathResult = byId("math-result");
    dom.mathDetails = byId("math-details");
    dom.scaleRange = byId("scale-range");
    dom.scaleMarker = byId("scale-marker");
    dom.ratingLegend = byId("rating-legend");
    dom.resultAnnouncer = byId("result-announcer");
  }

  function init() {
    cacheDom();
    if (!dom.form || !dom.resultPanel) {
      return;
    }

    dom.resultPanel.setAttribute("aria-busy", "true");
    setControlsDisabled(true);

    dom.form.addEventListener("submit", function (event) {
      event.preventDefault();
    });
    dom.form.addEventListener("change", handleFormChange);
    dom.resetButton.addEventListener("click", resetToDefaults);
    document.addEventListener("pointerdown", handleDocumentPointerDown);

    if (!calculator) {
      showDataError({ type: "missing-calculator" });
      return;
    }

    loadData();
  }

  async function loadData() {
    if (window.location.protocol === "file:") {
      showDataError({ type: "file" });
      return;
    }

    var response;
    try {
      response = await fetch(DATA_URL, { cache: "no-store" });
    } catch (error) {
      showDataError({
        type: "network",
        message: error && error.message ? error.message : "Unknown network error."
      });
      return;
    }

    if (!response.ok) {
      showDataError({
        type: "network",
        message: "The server answered with HTTP " + response.status + " (" + (response.statusText || "request failed") + ")."
      });
      return;
    }

    var data;
    try {
      data = await response.json();
    } catch (parseError) {
      showDataError({ type: "parse", message: parseError && parseError.message ? parseError.message : "Invalid JSON." });
      return;
    }

    var errors = calculator.validateData(data);
    if (errors.length > 0) {
      showDataError({ type: "validation", errors: errors });
      return;
    }

    initializeWithData(data);
  }

  function setControlsDisabled(disabled) {
    if (!dom.form) {
      return;
    }
    Array.prototype.forEach.call(dom.form.querySelectorAll("input, button"), function (control) {
      control.disabled = disabled;
    });
  }

  function showDataError(info) {
    dom.resultSkeleton.hidden = true;
    dom.resultContent.hidden = true;
    dom.resultError.hidden = false;
    dom.resultPanel.dataset.rating = "unplayable";
    dom.resultPanel.setAttribute("aria-busy", "false");
    setControlsDisabled(true);
    dom.errorList.replaceChildren();
    dom.errorList.hidden = true;
    dom.errorHint.hidden = true;

    // The inputs stay disabled until valid data arrives; stop them from saying “Loading…”.
    ["game", "cpu", "gpu"].forEach(function (key) {
      var input = dom.form.querySelector('[data-combobox="' + key + '"] .combobox-input');
      if (input) {
        input.placeholder = "Data unavailable";
      }
      setText(key + "-hint", "Waiting for valid data");
    });

    var title = "Couldn’t load the data";
    var summary = "";

    if (info.type === "file") {
      title = "Open FPScope through a local server";
      summary = "Your browser blocked data/estimator-data.json because this page was opened directly from disk. The site is fine — it just needs to be served over http://localhost so it can read the JSON file.";
      dom.errorHint.hidden = false;
    } else if (info.type === "parse") {
      title = "The data file has a JSON error";
      summary = "data/estimator-data.json could not be read as JSON. Check for a missing comma, an extra comma before a closing bracket, or a missing quote. Parser message: " + info.message;
    } else if (info.type === "validation") {
      title = "The data file needs a small fix";
      summary = "The file is valid JSON, but " + info.errors.length + " " + (info.errors.length === 1 ? "entry needs" : "entries need") + " attention before an estimate can be calculated:";
      dom.errorList.hidden = false;
      info.errors.forEach(function (message) {
        var item = document.createElement("li");
        item.textContent = message;
        dom.errorList.appendChild(item);
      });
    } else if (info.type === "missing-calculator") {
      title = "The calculator script is missing";
      summary = "js/calculator.js could not be loaded. Make sure the js folder sits next to index.html and contains calculator.js and app.js.";
    } else {
      title = "Couldn’t load the data file";
      summary = "The browser could not load data/estimator-data.json. " + (info.message || "Check that the file exists and the local server is still running, then refresh.");
    }

    dom.errorTitle.textContent = title;
    dom.errorSummary.textContent = summary;
    dom.resultAnnouncer.textContent = "Estimate unavailable. " + title + ".";
  }

  /* ------------------------------------------------------------------ */
  /* Initialise with valid data                                         */
  /* ------------------------------------------------------------------ */

  function initializeWithData(data) {
    state.data = data;
    state.lists = calculator.getOptionLists(data);

    updateStaticMeta(data);
    renderLegend(data);
    setupComboboxes(data);

    state.selection = calculator.resolveSelection(data, readSelectionFromUrl());
    syncControlsFromSelection();

    setControlsDisabled(false);
    dom.resetButton.disabled = false;
    dom.resultSkeleton.hidden = true;
    dom.resultError.hidden = true;
    dom.resultContent.hidden = false;
    dom.resultPanel.setAttribute("aria-busy", "false");
    document.documentElement.dataset.fpscopeReady = "true";

    renderResult();
    writeSelectionToUrl();
  }

  function updateStaticMeta(data) {
    var meta = data.meta || {};
    var version = versionLabel(meta);
    var updated = formatDate(meta.updated);
    var dataKind = meta.isPlaceholder ? "placeholder values" : "custom values";

    setText("hero-games", String(data.games.length));
    setText("hero-cpus", String(data.cpus.length));
    setText("hero-gpus", String(data.gpus.length));
    setText("hero-version", version);
    setText("data-games-count", String(data.games.length));
    setText("data-cpus-count", String(data.cpus.length));
    setText("data-gpus-count", String(data.gpus.length));
    setText("data-meta-line", "Data " + version + " · updated " + updated + " · " + dataKind);
    setText("footer-version", "Data " + version);
    setText("footer-updated", updated);
  }

  function renderLegend(data) {
    var ratings = data.model.ratings.slice().sort(function (a, b) {
      return a.minFps - b.minFps;
    });
    var fragment = document.createDocumentFragment();

    ratings.forEach(function (rating) {
      var item = document.createElement("div");
      item.className = "legend-item";
      item.dataset.rating = rating.id;

      var dot = document.createElement("span");
      dot.className = "legend-dot";
      dot.setAttribute("aria-hidden", "true");

      var body = document.createElement("div");
      body.className = "legend-body";

      var head = document.createElement("div");
      head.className = "legend-head";

      var name = document.createElement("strong");
      name.className = "legend-name";
      name.textContent = rating.label;

      var range = document.createElement("span");
      range.className = "legend-range";
      range.textContent = rating.rangeText || (rating.minFps >= 0 ? rating.minFps + "+ FPS" : "");

      head.appendChild(name);
      head.appendChild(range);
      body.appendChild(head);

      if (rating.summary) {
        var description = document.createElement("p");
        description.className = "legend-summary";
        description.textContent = rating.summary;
        body.appendChild(description);
      }

      item.appendChild(dot);
      item.appendChild(body);
      fragment.appendChild(item);
    });

    dom.ratingLegend.replaceChildren(fragment);
  }

  /* ------------------------------------------------------------------ */
  /* Searchable dropdowns                                               */
  /* ------------------------------------------------------------------ */

  function mapGameOption(game) {
    var meta = game.genre || "Game";
    return {
      value: game.id,
      label: game.name,
      meta: meta,
      badge: game.profile || "",
      scoreText: "",
      haystack: normalizeText([game.name, game.genre, game.profile, game.id].join(" "))
    };
  }

  function mapCpuOption(cpu) {
    var meta = [cpu.brand, cpu.cores, cpu.year].filter(function (part) {
      return part !== undefined && part !== null && part !== "";
    }).join(" · ");
    return {
      value: cpu.id,
      label: cpu.name,
      meta: meta || "Processor",
      badge: "",
      scoreText: "≈ " + formatNumber(cpu.score, 2),
      haystack: normalizeText([cpu.name, cpu.brand, cpu.cores, cpu.year, cpu.note, cpu.id, cpu.score].join(" "))
    };
  }

  function mapGpuOption(gpu) {
    var vram = gpu.vramGb ? gpu.vramGb + " GB VRAM" : "";
    var meta = [gpu.brand, vram, gpu.year].filter(function (part) {
      return part !== undefined && part !== null && part !== "";
    }).join(" · ");
    return {
      value: gpu.id,
      label: gpu.name,
      meta: meta || "Graphics card",
      badge: "",
      scoreText: "≈ " + formatNumber(gpu.score, 2),
      haystack: normalizeText([gpu.name, gpu.brand, vram, gpu.year, gpu.note, gpu.id, gpu.score].join(" "))
    };
  }

  function setupComboboxes(data) {
    var referenceScore = data.meta.reference.score;
    var configs = {
      game: {
        list: state.lists.games,
        map: mapGameOption,
        placeholder: "Search games…",
        hint: function (count) { return count + " titles · type to filter"; }
      },
      cpu: {
        list: state.lists.cpus,
        map: mapCpuOption,
        placeholder: "Search CPUs…",
        hint: function (count) { return count + " CPUs · reference score " + referenceScore; }
      },
      gpu: {
        list: state.lists.gpus,
        map: mapGpuOption,
        placeholder: "Search GPUs…",
        hint: function (count) { return count + " GPUs · reference score " + referenceScore; }
      }
    };

    Object.keys(configs).forEach(function (key) {
      var config = configs[key];
      var container = dom.form.querySelector('[data-combobox="' + key + '"]');
      if (!container) {
        return;
      }

      var input = container.querySelector(".combobox-input");
      var toggle = container.querySelector('[data-role="toggle"]');
      var list = container.querySelector('[role="listbox"]');
      var options = config.list.map(config.map);

      var cb = {
        key: key,
        container: container,
        input: input,
        toggle: toggle,
        list: list,
        options: options,
        filtered: [],
        activeIndex: -1,
        isOpen: false,
        justOpened: false,
        selectedId: null
      };
      state.comboboxes[key] = cb;

      input.disabled = false;
      toggle.disabled = false;
      input.placeholder = config.placeholder;
      setText(key + "-hint", config.hint(options.length));

      input.addEventListener("focus", function () {
        handleComboboxFocus(cb);
      });

      input.addEventListener("click", function () {
        if (!cb.isOpen) {
          openCombobox(cb, { showAll: true, selectText: true });
          cb.justOpened = false;
        } else if (cb.justOpened) {
          // The focus event may have opened the list a moment before this click.
          cb.input.select();
          cb.justOpened = false;
        }
      });

      input.addEventListener("input", function () {
        cb.justOpened = false;
        openCombobox(cb, { showAll: false, selectText: false, query: input.value });
      });

      input.addEventListener("keydown", function (event) {
        handleComboboxKeydown(cb, event);
      });

      toggle.addEventListener("click", function () {
        if (cb.isOpen) {
          closeCombobox(cb, { restoreLabel: true });
          return;
        }
        input.focus({ preventScroll: true });
        if (!cb.isOpen) {
          openCombobox(cb, { showAll: true, selectText: true });
        } else {
          input.select();
        }
        cb.justOpened = false;
      });

      list.addEventListener("mousedown", function (event) {
        if (closestOption(event.target)) {
          event.preventDefault();
        }
      });

      list.addEventListener("click", function (event) {
        var optionEl = closestOption(event.target);
        if (optionEl) {
          selectComboboxOption(cb, optionEl.dataset.value);
        }
      });

      list.addEventListener("mousemove", function (event) {
        var optionEl = closestOption(event.target);
        if (!optionEl) {
          return;
        }
        var index = Number(optionEl.dataset.index);
        if (Number.isInteger(index) && index !== cb.activeIndex) {
          setActiveIndex(cb, index, false);
        }
      });
    });
  }

  function closestOption(target) {
    if (target && typeof target.closest === "function") {
      return target.closest('[role="option"]');
    }
    return null;
  }

  function optionElementId(cb, index) {
    return cb.key + "-option-" + index;
  }

  function tokenizeQuery(query) {
    return normalizeText(query).trim().split(/\s+/).filter(function (token) {
      return token.length > 0;
    });
  }

  function openCombobox(cb, options) {
    if (state.openKey && state.openKey !== cb.key) {
      closeCombobox(state.comboboxes[state.openKey], { restoreLabel: true });
    }

    state.openKey = cb.key;
    cb.isOpen = true;
    cb.justOpened = Boolean(options.selectText);
    cb.container.classList.add("is-open");
    cb.input.setAttribute("aria-expanded", "true");
    cb.list.hidden = false;

    var query = options.showAll ? "" : (typeof options.query === "string" ? options.query : cb.input.value);
    renderComboboxList(cb, query);

    if (options.selectText) {
      cb.input.select();
    }
  }

  function closeCombobox(cb, options) {
    if (!cb) {
      return;
    }

    cb.isOpen = false;
    cb.justOpened = false;
    cb.activeIndex = -1;
    cb.filtered = [];
    cb.container.classList.remove("is-open");
    cb.input.setAttribute("aria-expanded", "false");
    cb.input.removeAttribute("aria-activedescendant");
    cb.list.hidden = true;
    cb.list.replaceChildren();

    if (options && options.restoreLabel) {
      var selected = cb.options.find(function (option) {
        return option.value === cb.selectedId;
      });
      if (selected) {
        cb.input.value = selected.label;
      }
      if (options.selectText) {
        cb.input.select();
      }
    }

    if (state.openKey === cb.key) {
      state.openKey = null;
    }
  }

  function renderComboboxList(cb, query) {
    var tokens = tokenizeQuery(query);
    var matches = cb.options.filter(function (option) {
      return tokens.every(function (token) {
        return option.haystack.indexOf(token) !== -1;
      });
    });

    cb.filtered = matches;
    cb.list.replaceChildren();

    if (matches.length === 0) {
      cb.activeIndex = -1;
      cb.input.removeAttribute("aria-activedescendant");
      var empty = document.createElement("li");
      empty.className = "combobox-empty";
      empty.setAttribute("role", "presentation");
      empty.textContent = query.trim()
        ? "No matches for “" + query.trim() + "”. Try fewer words or a brand name."
        : "Nothing to show.";
      cb.list.appendChild(empty);
      return;
    }

    if (tokens.length === 0) {
      var selectedIndex = matches.findIndex(function (option) {
        return option.value === cb.selectedId;
      });
      cb.activeIndex = selectedIndex >= 0 ? selectedIndex : 0;
    } else {
      cb.activeIndex = 0;
    }

    var fragment = document.createDocumentFragment();
    matches.forEach(function (option, index) {
      fragment.appendChild(buildOptionElement(cb, option, index));
    });
    cb.list.appendChild(fragment);

    cb.input.setAttribute("aria-activedescendant", optionElementId(cb, cb.activeIndex));
    scrollOptionIntoView(cb, cb.list.children[cb.activeIndex]);
  }

  function buildOptionElement(cb, option, index) {
    var li = document.createElement("li");
    li.className = "combobox-option" + (index === cb.activeIndex ? " is-active" : "");
    li.id = optionElementId(cb, index);
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", option.value === cb.selectedId ? "true" : "false");
    li.dataset.value = option.value;
    li.dataset.index = String(index);

    var main = document.createElement("span");
    main.className = "option-main";

    var name = document.createElement("span");
    name.className = "option-name";
    name.textContent = option.label;

    var meta = document.createElement("span");
    meta.className = "option-meta";
    meta.textContent = option.meta;

    main.appendChild(name);
    main.appendChild(meta);
    li.appendChild(main);

    if (option.scoreText) {
      var score = document.createElement("span");
      score.className = "option-score";
      score.textContent = option.scoreText;
      score.title = "Placeholder score (reference = 100)";
      li.appendChild(score);
    } else if (option.badge) {
      var tag = document.createElement("span");
      tag.className = "option-tag";
      tag.textContent = option.badge;
      li.appendChild(tag);
    }

    return li;
  }

  function scrollOptionIntoView(cb, optionEl) {
    if (!optionEl) {
      return;
    }
    var top = optionEl.offsetTop;
    var bottom = top + optionEl.offsetHeight;
    var viewTop = cb.list.scrollTop;
    var viewBottom = viewTop + cb.list.clientHeight;

    if (top < viewTop) {
      cb.list.scrollTop = Math.max(0, top - 6);
    } else if (bottom > viewBottom) {
      cb.list.scrollTop = bottom - cb.list.clientHeight + 6;
    }
  }

  function setActiveIndex(cb, index, shouldScroll) {
    if (cb.filtered.length === 0) {
      cb.activeIndex = -1;
      cb.input.removeAttribute("aria-activedescendant");
      return;
    }

    var count = cb.filtered.length;
    var next = ((index % count) + count) % count;
    cb.activeIndex = next;

    var children = cb.list.children;
    for (var i = 0; i < children.length; i += 1) {
      children[i].classList.toggle("is-active", i === next);
    }

    cb.input.setAttribute("aria-activedescendant", optionElementId(cb, next));
    if (shouldScroll) {
      scrollOptionIntoView(cb, children[next]);
    }
  }

  function handleComboboxFocus(cb) {
    if (state.openKey && state.openKey !== cb.key) {
      closeCombobox(state.comboboxes[state.openKey], { restoreLabel: true });
    }
    if (!cb.isOpen) {
      openCombobox(cb, { showAll: true, selectText: true, forceOpen: true });
    } else {
      cb.input.select();
    }
  }

  function handleComboboxKeydown(cb, event) {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    var key = event.key;

    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (!cb.isOpen) {
        openCombobox(cb, { showAll: true, selectText: false, forceOpen: true });
      }
      setActiveIndex(cb, cb.activeIndex + (key === "ArrowDown" ? 1 : -1), true);
      return;
    }

    if (key === "Enter") {
      if (!cb.isOpen) {
        event.preventDefault();
        openCombobox(cb, { showAll: true, selectText: true, forceOpen: true });
        return;
      }
      if (cb.activeIndex >= 0 && cb.filtered[cb.activeIndex]) {
        event.preventDefault();
        selectComboboxOption(cb, cb.filtered[cb.activeIndex].value);
      }
      return;
    }

    if (key === "Escape") {
      if (cb.isOpen) {
        event.preventDefault();
        closeCombobox(cb, { restoreLabel: true, selectText: true });
      }
      return;
    }

    if (key === "Tab") {
      if (cb.isOpen) {
        closeCombobox(cb, { restoreLabel: true });
      }
      return;
    }

    if (key === "Home" || key === "End") {
      if (cb.isOpen) {
        event.preventDefault();
        setActiveIndex(cb, key === "Home" ? 0 : cb.filtered.length - 1, true);
      }
    }
  }

  function selectComboboxOption(cb, value) {
    var option = cb.options.find(function (item) {
      return item.value === value;
    });
    if (!option) {
      return;
    }

    cb.selectedId = value;
    cb.input.value = option.label;
    closeCombobox(cb, { restoreLabel: false });

    if (document.activeElement === cb.input) {
      cb.input.select();
    }

    var field = cb.key + "Id";
    if (state.selection && state.selection[field] !== value) {
      state.selection[field] = value;
      renderResult();
      writeSelectionToUrl();
    }
  }

  function handleDocumentPointerDown(event) {
    if (!state.openKey) {
      return;
    }
    var cb = state.comboboxes[state.openKey];
    if (cb && !cb.container.contains(event.target)) {
      closeCombobox(cb, { restoreLabel: true });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Selection, URL state and reset                                     */
  /* ------------------------------------------------------------------ */

  function readSelectionFromUrl() {
    var params = new URLSearchParams(window.location.search);
    return {
      gameId: params.get("game"),
      cpuId: params.get("cpu"),
      gpuId: params.get("gpu"),
      ram: params.get("ram"),
      resolution: params.get("resolution"),
      settings: params.get("settings")
    };
  }

  function writeSelectionToUrl() {
    if (!state.selection) {
      return;
    }
    try {
      var params = new URLSearchParams();
      params.set("game", state.selection.gameId);
      params.set("cpu", state.selection.cpuId);
      params.set("gpu", state.selection.gpuId);
      params.set("ram", state.selection.ram);
      params.set("resolution", state.selection.resolution);
      params.set("settings", state.selection.settings);

      var url = new URL(window.location.href);
      url.search = params.toString();
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (error) {
      // Updating the address bar is a convenience; a sandboxed preview may block it.
    }
  }

  function syncControlsFromSelection() {
    Object.keys(state.comboboxes).forEach(function (key) {
      var cb = state.comboboxes[key];
      var field = key + "Id";
      cb.selectedId = state.selection[field];
      var selected = cb.options.find(function (option) {
        return option.value === cb.selectedId;
      });
      cb.input.value = selected ? selected.label : "";
    });

    ["ram", "resolution", "settings"].forEach(function (name) {
      var value = String(state.selection[name]);
      Array.prototype.forEach.call(dom.form.querySelectorAll('input[name="' + name + '"]'), function (radio) {
        radio.checked = radio.value === value;
      });
    });
  }

  function handleFormChange(event) {
    var target = event.target;
    if (!target || target.type !== "radio" || !state.selection) {
      return;
    }
    if (target.name !== "ram" && target.name !== "resolution" && target.name !== "settings") {
      return;
    }
    if (state.selection[target.name] === target.value) {
      return;
    }

    state.selection[target.name] = target.value;
    renderResult();
    writeSelectionToUrl();
  }

  function resetToDefaults() {
    if (!state.data) {
      return;
    }
    if (state.openKey) {
      closeCombobox(state.comboboxes[state.openKey], { restoreLabel: true });
    }
    state.selection = calculator.resolveSelection(state.data, {});
    syncControlsFromSelection();
    renderResult();
    writeSelectionToUrl();
    dom.mathDetails.open = false;
  }

  /* ------------------------------------------------------------------ */
  /* Render the result                                                  */
  /* ------------------------------------------------------------------ */

  function updateLimitRow(row, bar, percent, isBottleneck) {
    row.classList.toggle("is-bottleneck", isBottleneck);
    bar.style.setProperty("--bar-width", Math.max(percent, 1.5).toFixed(1) + "%");
  }

  function computeScale(result) {
    var lowPercent = clamp((result.low / SCALE_MAX_FPS) * 100, 0, 100);
    var highPercent = clamp((result.high / SCALE_MAX_FPS) * 100, 0, 100);
    var width = Math.max(highPercent - lowPercent, 1.2);
    var start = Math.min(lowPercent, 100 - width);
    if (start < 0) {
      start = 0;
    }
    width = Math.min(width, 100 - start);
    if (width < 1.2) {
      width = 1.2;
      start = 100 - width;
    }
    return {
      rangeStart: roundTo(start, 2),
      rangeWidth: roundTo(width, 2),
      marker: roundTo(clamp((result.midpoint / SCALE_MAX_FPS) * 100, 0, 100), 2)
    };
  }

  function appendMathStep(list, label, parts) {
    var li = document.createElement("li");
    var labelEl = document.createElement("strong");
    labelEl.className = "math-label";
    labelEl.textContent = label + ": ";
    li.appendChild(labelEl);

    var expression = document.createElement("span");
    expression.className = "math-expr";
    parts.forEach(function (part) {
      if (typeof part === "string") {
        expression.appendChild(document.createTextNode(part));
      } else {
        var strong = document.createElement("strong");
        strong.textContent = part.strong;
        expression.appendChild(strong);
      }
    });

    li.appendChild(expression);
    list.appendChild(li);
  }

  function renderMath(result) {
    var list = dom.mathSteps;
    var factors = result.factors;
    var selection = result.selection;
    var range = result.rating.rangeText || (result.rating.minFps + "+ FPS");

    list.replaceChildren();

    appendMathStep(list, "CPU limit", [
      "reference ",
      formatNumber(result.game.referenceCpuLimit, 1),
      " × (CPU score ",
      formatNumber(result.cpu.score, 2),
      " ÷ 100) = ",
      { strong: "≈ " + formatNumber(result.cpuLimit, 1) + " FPS" }
    ]);

    appendMathStep(list, "GPU limit", [
      "reference ",
      formatNumber(result.game.referenceGpuLimit, 1),
      " × (GPU score ",
      formatNumber(result.gpu.score, 2),
      " ÷ 100) × resolution factor ",
      formatNumber(factors.resolution, 2),
      " × settings factor ",
      formatNumber(factors.settings, 2),
      " = ",
      { strong: "≈ " + formatNumber(result.gpuLimit, 1) + " FPS" }
    ]);

    appendMathStep(list, "Lower limit", [
      "lower of ≈ ",
      formatNumber(result.cpuLimit, 1),
      " and ≈ ",
      formatNumber(result.gpuLimit, 1),
      " FPS = ",
      { strong: "≈ " + formatNumber(result.limitingLimit, 1) + " FPS" },
      " → ",
      { strong: result.bottleneckLabel + " bottleneck" },
      " (margin " + formatNumber(result.gapPercent, 1) + "%)."
    ]);

    appendMathStep(list, "RAM + midpoint", [
      "≈ ",
      formatNumber(result.limitingLimit, 1),
      " × RAM factor ",
      formatNumber(factors.ram, 2),
      " (",
      selection.ram,
      " GB) = ",
      { strong: "≈ " + formatNumber(result.midpoint, 1) + " FPS" }
    ]);

    appendMathStep(list, "Range + rating", [
      "≈ ",
      formatNumber(result.midpoint, 1),
      " FPS ± ",
      formatNumber(factors.rangePercent, 1),
      "% → ",
      { strong: result.low + "–" + result.high + " FPS" },
      " → ",
      { strong: result.rating.label },
      " (" + range + ")."
    ]);

    dom.mathResult.textContent = "Placeholder estimate: " + result.low + "–" + result.high + " FPS · " + result.rating.label + " · " + result.bottleneckLabel + " bottleneck. The inputs above are placeholders, not measured benchmarks.";
  }

  function renderResult() {
    var result = calculator.calculateEstimate(state.data, state.selection);
    state.result = result;

    dom.resultPanel.dataset.rating = result.rating.id;
    dom.resultPanel.setAttribute("aria-busy", "false");

    setText("result-badge-text", result.placeholder ? "Placeholder estimate" : "Model estimate");
    setText("result-game-name", result.game.name);
    setText("result-config", result.selection.resolution + " · " + result.selection.settings + " settings · " + result.selection.ram + " GB RAM");
    setText("fps-low", String(result.low));
    setText("fps-high", String(result.high));
    dom.fpsRange.setAttribute("aria-label", "Estimated " + result.low + " to " + result.high + " FPS (placeholder)");

    var ratingRange = result.rating.rangeText || (result.rating.minFps + "+ FPS");
    setText("rating-label", result.rating.label);
    setText("rating-desc", ratingRange + (result.rating.summary ? " · " + result.rating.summary : ""));

    setText("bottleneck-badge", result.bottleneckLabel);
    setText("bottleneck-heading", result.bottleneckLabel + " is the bottleneck");
    setText("bottleneck-summary", result.bottleneckSummary);
    setText("cpu-limit-value", "≈ " + formatNumber(result.cpuLimit, 1));
    setText("gpu-limit-value", "≈ " + formatNumber(result.gpuLimit, 1));
    updateLimitRow(dom.cpuLimitRow, dom.cpuLimitBar, result.cpuBarPercent, result.bottleneck === "cpu");
    updateLimitRow(dom.gpuLimitRow, dom.gpuLimitBar, result.gpuBarPercent, result.bottleneck === "gpu");

    setText("upgrade-heading", result.suggestion.title);
    setText("upgrade-summary", result.suggestion.text);
    if (result.suggestion.ramNote) {
      dom.ramNote.textContent = result.suggestion.ramNote;
      dom.ramNote.hidden = false;
    } else {
      dom.ramNote.textContent = "";
      dom.ramNote.hidden = true;
    }

    var scale = computeScale(result);
    dom.scaleRange.style.setProperty("--range-start", scale.rangeStart + "%");
    dom.scaleRange.style.setProperty("--range-width", scale.rangeWidth + "%");
    dom.scaleMarker.style.setProperty("--marker", scale.marker + "%");

    renderMath(result);

    dom.resultAnnouncer.textContent = "Placeholder estimate: " + result.low + " to " + result.high + " FPS. Rating: " + result.rating.label + ". " + result.bottleneckLabel + " bottleneck.";
  }

  /* Small read-only hook for debugging in the browser console. */
  window.FPScopeApp = {
    getSelection: function () { return state.selection ? Object.assign({}, state.selection) : null; },
    getResult: function () { return state.result; },
    isReady: function () { return Boolean(state.data && state.result); }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
