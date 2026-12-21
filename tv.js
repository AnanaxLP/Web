// TV-, Fernbedienungs- und Xbox-Controller-Navigation (2D Spatial Navigation + Gamepad API).
(() => {
  const TV_UA = /\b(Xbox|Tizen|Web0S|SmartTV|AFT[A-Z0-9]|BRAVIA|Android TV|AppleTV|PlayStation|Nintendo)\b/i;
  const FOCUSABLE = 'a[href], button:not([disabled]), summary, input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  let activeMode = null; // null | "keys" | "gamepad"
  let hudEl = null;
  let hudFadeTimer = null;
  let focusPreviewTimer = null;
  let rafId = null;
  let lastMousePos = null;
  let lastPageFocus = null;
  let lastCollectionFocus = null;
  const heldState = new Map();
  const repeatNext = new Map();
  let lastHudText = "";

  const isTvDevice = () => TV_UA.test(navigator.userAgent) || new URLSearchParams(location.search).get("tv") === "1";
  const isTextInput = el => {
    if (!el) return false;
    if (el.tagName === "TEXTAREA" || el.isContentEditable) return true;
    if (el.tagName !== "INPUT") return false;
    return !["checkbox", "radio", "button", "submit", "reset", "file", "color", "range"].includes(el.type);
  };

  function getActiveModal() {
    const colModal = $("#collection-modal");
    if (detail?.open) return detail;
    if (panel?.open) return panel;
    if (colModal?.open) return colModal;
    return null;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest("[hidden], [inert], [aria-hidden='true']")) return false;
    if (el.matches(".hover-mute")) return false;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  }

  function collectFocusables(root) {
    if (!root) return [];
    return [...root.querySelectorAll(FOCUSABLE)].filter(isVisible);
  }

  function getScopeElements() {
    const modal = getActiveModal();
    if (modal) return { modal, elements: collectFocusables(modal) };
    const gate = $("#gate");
    if (gate && !gate.hidden) return { modal: gate, elements: collectFocusables(gate) };
    return {
      modal: null,
      header: collectFocusables($("header")),
      body: [...collectFocusables(app), ...collectFocusables($("footer"))],
    };
  }

  function ensureHud() {
    if (hudEl?.isConnected) return hudEl;
    hudEl = document.createElement("div");
    hudEl.id = "tv-hud";
    hudEl.setAttribute("aria-hidden", "true");
    document.body.append(hudEl);
    return hudEl;
  }

  function updateHud() {
    if (!activeMode) return;
    const el = ensureHud();
    const gp = activeMode === "gamepad";
    const key = (k, label) => `<span class="tv-key"><kbd>${k}</kbd>${label}</span>`;
    const modal = getActiveModal();
    let items;
    if (modal === detail) {
      items = gp
        ? [key("A", "Play / Pause"), key("X", "Meine Liste"), key("LB / RB", "±10 Sek."), key("B", "Zurück")]
        : [key("Leertaste", "Play / Pause"), key("F", "Vollbild"), key("Esc", "Zurück")];
    } else if (modal?.id === "collection-modal") {
      items = gp
        ? [key("D-Pad", "Folgen"), key("A", "Abspielen"), key("X", "Vorschau-Ton"), key("B", "Zurück")]
        : [key("Pfeile", "Folgen"), key("Enter", "Abspielen"), key("M", "Vorschau-Ton"), key("Esc", "Zurück")];
    } else if (modal === panel) {
      items = gp
        ? [key("D-Pad", "Wählen"), key("A", "Öffnen"), key("B", "Schließen")]
        : [key("Pfeile", "Wählen"), key("Enter", "Öffnen"), key("Esc", "Schließen")];
    } else if (route() === "startseite") {
      items = gp
        ? [key("D-Pad", "Navigieren"), key("A", "Öffnen"), key("LB / RB", "Im Fokus"), key("Y", "Suche"), key("Menü", "Navigation")]
        : [key("Pfeile", "Navigieren"), key("Enter", "Öffnen"), key("Tab / Esc", "Zurück")];
    } else {
      items = gp
        ? [key("D-Pad", "Navigieren"), key("A", "Öffnen"), key("LB / RB", "Filter"), key("Y", "Suche"), key("B", "Zurück")]
        : [key("Pfeile", "Navigieren"), key("Enter", "Öffnen"), key("Esc", "Zurück")];
    }
    const html = items.join("");
    if (html !== lastHudText) {
      el.innerHTML = html;
      lastHudText = html;
    }
    el.classList.remove("idle");
    clearTimeout(hudFadeTimer);
    hudFadeTimer = setTimeout(() => el.classList.add("idle"), 5500);
  }

  function setTvMode(mode) {
    if (!mode) {
      if (isTvDevice() || hasConnectedGamepad()) return;
      activeMode = null;
      document.body.classList.remove("tv-mode", "gamepad-mode");
      clearTimeout(focusPreviewTimer);
      return;
    }
    activeMode = mode;
    document.body.classList.add("tv-mode");
    document.body.classList.toggle("gamepad-mode", mode === "gamepad");
    updateHud();
  }

  function hasConnectedGamepad() {
    try {
      return [...(navigator.getGamepads?.() || [])].some(Boolean);
    } catch {
      return false;
    }
  }

  function focusElement(el, { scroll = true } = {}) {
    if (!el || !isVisible(el)) return false;
    el.focus({ preventScroll: true });
    if (scroll) {
      const inHeader = Boolean(el.closest("header"));
      const inHero = Boolean(el.closest("#hero"));
      const inDialog = Boolean(el.closest("dialog"));
      if (inHero && !inDialog) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (!inHeader) {
        el.scrollIntoView({
          behavior: "smooth",
          block: inDialog ? "nearest" : "center",
          inline: "center",
        });
      }
    }
    scheduleFocusPreview(el);
    updateHud();
    return true;
  }

  function scheduleFocusPreview(el) {
    clearTimeout(focusPreviewTimer);
    window.vibesStopCardPreview?.();
    if (!activeMode || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!el || getActiveModal()) return;
    const card = el.matches?.(".card[data-open], .collection-card[data-open-collection]") ? el : null;
    if (!card || card.closest("dialog")) return;
    focusPreviewTimer = setTimeout(() => {
      if (document.activeElement === card && activeMode && !getActiveModal()) {
        window.vibesStartCardPreview?.(card);
      }
    }, 900);
  }

  function focusDefault() {
    const scope = getScopeElements();
    if (scope.modal) {
      const m = scope.modal;
      const preferred =
        m === detail ? m.querySelector("[data-fullscreen-player], [data-save], [data-close]")
        : m.id === "collection-modal" ? m.querySelector(".action.primary, .episode, [data-close]")
        : m === panel ? m.querySelector("input:not([hidden]), .action.primary, button:not([data-close])")
        : m.querySelector(".action.primary, button");
      return focusElement(preferred && isVisible(preferred) ? preferred : scope.elements[0]);
    }
    const primary =
      app.querySelector("#hero .action.primary")
      || app.querySelector(".collection-card, .card, .filters a[aria-current], .choices button[aria-pressed='true'], button, a[href]")
      || scope.header[0];
    return focusElement(primary);
  }

  // Geometrische 2D-Richtungssuche mit Reihen-Priorität (wie bei Netflix auf Konsole/TV).
  function pickCandidate(current, candidates, dir) {
    const cr = current.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;
    const horizontal = dir === "left" || dir === "right";
    const isCardLike = el => el.matches(".card, .collection-card, .episode, .moment-body, .collection-row, .tl-card, .tl-tile");
    const fromCard = isCardLike(current);

    let best = null;
    let bestScore = Infinity;

    for (const el of candidates) {
      if (el === current) continue;
      const tr = el.getBoundingClientRect();
      const tx = tr.left + tr.width / 2;
      const ty = tr.top + tr.height / 2;

      if (dir === "right" && !(tx > cx + 4 && tr.left >= cr.left + 2)) continue;
      if (dir === "left" && !(tx < cx - 4 && tr.right <= cr.right - 2)) continue;
      if (dir === "down" && !(ty > cy + 4 && tr.top >= cr.top + 4)) continue;
      if (dir === "up" && !(ty < cy - 4 && tr.bottom <= cr.bottom - 4)) continue;

      let score;
      if (horizontal) {
        const overlapY = Math.max(0, Math.min(cr.bottom, tr.bottom) - Math.max(cr.top, tr.top));
        const minH = Math.min(cr.height, tr.height);
        const sameBand = overlapY >= minH * 0.2 || Math.abs(ty - cy) <= Math.max(cr.height, tr.height) * 0.72;
        if (!sameBand) continue;
        const gapX = dir === "right" ? Math.max(0, tr.left - cr.right) : Math.max(0, cr.left - tr.right);
        const dy = Math.abs(ty - cy);
        score = gapX + dy * 2.6;
      } else {
        const gapY = dir === "down" ? Math.max(0, tr.top - cr.bottom) : Math.max(0, cr.top - tr.bottom);
        const overlapX = Math.max(0, Math.min(cr.right, tr.right) - Math.max(cr.left, tr.left));
        const gapX = overlapX > 0 ? 0 : Math.min(Math.abs(tr.left - cr.right), Math.abs(cr.left - tr.right));
        const centerDx = Math.abs(tx - cx);
        // Bevorzugt die nächste Reihe direkt darüber/darunter statt weit seitliche „Alle anzeigen“-Links.
        score = gapY + gapX * 2.5 + centerDx * 0.35;
        if (fromCard && isCardLike(el)) score *= 0.88;
      }

      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  function navigate(dir) {
    const scope = getScopeElements();
    const current = document.activeElement;

    if (scope.modal) {
      if (!current || !scope.modal.contains(current) || !isVisible(current)) {
        return focusDefault();
      }
      const next = pickCandidate(current, scope.elements, dir);
      if (next) return focusElement(next);
      // Im Scroll-Modal weiter scrollen, falls ganz unten/oben noch Text steht.
      if (dir === "down") scope.modal.scrollBy({ top: 180, behavior: "smooth" });
      if (dir === "up") scope.modal.scrollBy({ top: -180, behavior: "smooth" });
      return false;
    }

    const inHeader = Boolean(current && current.closest("header") && isVisible(current));
    const inBody = Boolean(current && (current.closest("#app") || current.closest("footer")) && isVisible(current));

    if (!inHeader && !inBody) return focusDefault();

    if (inHeader) {
      if (dir === "left" || dir === "right") {
        const next = pickCandidate(current, scope.header, dir);
        if (next) return focusElement(next);
      } else if (dir === "down") {
        const target =
          app.querySelector("#hero .action.primary")
          || app.querySelector(".filters a[aria-current], .choices button[aria-pressed='true'], .collection-card, .card, button, a[href]")
          || scope.body[0];
        if (target) return focusElement(target);
      }
      return false;
    }

    // Im Hauptinhalt (#app / footer): zuerst im Body suchen, erst ganz oben in den Header wechseln.
    const next = pickCandidate(current, scope.body, dir);
    if (next) return focusElement(next);

    if (dir === "up") {
      const navTarget = $("header nav a[aria-current]") || scope.header[0];
      if (navTarget) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return focusElement(navTarget, { scroll: false });
      }
    }
    return false;
  }

  function focusHeaderToggle() {
    if (getActiveModal()) return;
    const current = document.activeElement;
    if (current?.closest("header")) {
      focusDefault();
    } else {
      const navTarget = $("header nav a[aria-current]") || $("header nav a");
      if (navTarget) focusElement(navTarget, { scroll: false });
    }
  }

  function handleBack() {
    window.vibesStopCardPreview?.();
    const modal = getActiveModal();
    if (modal) {
      modal.close();
      return true;
    }
    if (route() !== "startseite") {
      location.hash = "startseite";
      return true;
    }
    if (window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      focusDefault();
      return true;
    }
    return false;
  }

  function handleActivate() {
    const active = document.activeElement;
    if (detail?.open && (!active || active === document.body || active.closest(".preview"))) {
      if (window.vibesPlayerControl?.togglePlay?.()) return;
    }
    if (!active || active === document.body || !isVisible(active)) {
      focusDefault();
      return;
    }
    if (active.matches("input[type='checkbox']")) {
      active.checked = !active.checked;
      active.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    active.click();
  }

  function handleShoulder(step) {
    const modal = getActiveModal();
    if (modal === detail) {
      if (detail.querySelector(".preview iframe")) {
        window.vibesPlayerControl?.seekBy?.(step * 10);
      } else {
        detail.querySelector(`[data-photo="${step}"]`)?.click();
      }
      return;
    }
    if (modal) return;
    if (route() === "startseite") {
      $(`#hero [data-step="${step}"]`)?.click();
      return;
    }
    // Auf Unterseiten & Verwaltung zwischen Filterchips / Tabs blättern.
    const tabs = [...app.querySelectorAll(".choices:first-of-type button, .filters a")].filter(isVisible);
    if (tabs.length > 1) {
      const idx = tabs.findIndex(el => el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-current") === "page");
      const next = tabs[(Math.max(0, idx) + step + tabs.length) % tabs.length];
      next.click();
    }
  }

  function handleSecondaryAction() {
    const modal = getActiveModal();
    if (modal?.id === "collection-modal") {
      modal.querySelector("[data-preview-mute]:not([hidden])")?.click();
      return;
    }
    if (modal === detail) {
      detail.querySelector("[data-save]")?.click();
      return;
    }
    if (!modal && route() === "startseite") {
      $("#hero [data-save]")?.click();
    }
  }

  function toggleSearch() {
    if (!account) return; // Auf der Anmeldeseite gibt es nichts zu durchsuchen.
    if (panel?.open && $("#panel input[type='search']")) {
      panel.close();
    } else if (!detail?.open) {
      $("#collection-modal")?.close();
      $("#search")?.click();
    }
  }

  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
    } catch { /* Ignorieren */ }
  }

  /* Tastatur- und TV-Fernbedienungs-Events */
  document.addEventListener("keydown", event => {
    const target = event.target;
    const typing = isTextInput(target);
    const inSelect = target?.tagName === "SELECT";
    const key = event.key;
    const code = event.keyCode;

    // LG webOS (461), Samsung Tizen (10009), Android TV / BrowserBack
    const isTvBack = key === "BrowserBack" || key === "GoBack" || key === "XF86Back" || code === 461 || code === 10009;
    if (isTvBack || (key === "Backspace" && !typing)) {
      event.preventDefault();
      setTvMode(activeMode || "keys");
      handleBack();
      return;
    }

    if (key === "Escape" && !getActiveModal() && activeMode) {
      if (handleBack()) event.preventDefault();
      return;
    }

    if (key === "MediaPlayPause" && detail?.open) {
      event.preventDefault();
      window.vibesPlayerControl?.togglePlay?.();
      return;
    }

    if (!typing && !inSelect && detail?.open) {
      if (key === " " && target === document.body) {
        event.preventDefault();
        window.vibesPlayerControl?.togglePlay?.();
        return;
      }
      if ((key === "f" || key === "F") && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        window.vibesPlayerControl?.requestFullscreen?.();
        return;
      }
    }

    if (!typing && (key === "m" || key === "M") && $("#collection-modal")?.open) {
      event.preventDefault();
      $("#collection-modal [data-preview-mute]:not([hidden])")?.click();
      return;
    }

    const dirMap = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
    const dir = dirMap[key];
    if (!dir) return;

    if (inSelect) return;
    if (typing) {
      // Aus einem Suchfeld mit Pfeil nach unten direkt in die Treffer springen.
      if (dir === "down" && target.type === "search") {
        event.preventDefault();
        setTvMode(activeMode || "keys");
        navigate("down");
      }
      return;
    }

    event.preventDefault();
    setTvMode(activeMode || "keys");
    navigate(dir);
  });

  /* Mausbewegung deaktiviert TV-Fokus-Modus wieder (außer auf echten TVs/Xbox mit Controller) */
  document.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || !activeMode) return;
    if (!lastMousePos) {
      lastMousePos = { x: event.clientX, y: event.clientY };
      return;
    }
    if (Math.hypot(event.clientX - lastMousePos.x, event.clientY - lastMousePos.y) > 28) {
      lastMousePos = { x: event.clientX, y: event.clientY };
      if (activeMode === "keys") setTvMode(null);
    }
  }, { passive: true });

  /* Fokus bei Dialog-Öffnen, Schließen und Seitenwechsel erhalten */
  document.addEventListener("focusin", event => {
    const el = event.target;
    if (!el || el === document.body) return;
    if (el.closest("#collection-modal")) lastCollectionFocus = el;
    else if (!el.closest("dialog")) lastPageFocus = el;
  });

  function watchDialog(dialog) {
    if (!dialog) return;
    let wasOpen = dialog.open;
    new MutationObserver(() => {
      if (dialog.open === wasOpen) return;
      wasOpen = dialog.open;
      if (dialog.open) {
        if (activeMode) {
          requestAnimationFrame(() => {
            if (dialog.open && !dialog.contains(document.activeElement)) focusDefault();
          });
        }
      } else if (activeMode) {
        requestAnimationFrame(() => {
          const colModal = $("#collection-modal");
          if (dialog === detail && colModal?.open) {
            if (lastCollectionFocus && isVisible(lastCollectionFocus)) focusElement(lastCollectionFocus, { scroll: false });
            else focusDefault();
          } else if (lastPageFocus && isVisible(lastPageFocus)) {
            focusElement(lastPageFocus, { scroll: false });
          } else {
            focusDefault();
          }
        });
      }
      updateHud();
    }).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }

  for (const d of [detail, panel, $("#collection-modal")].filter(Boolean)) watchDialog(d);

  window.addEventListener("hashchange", () => {
    if (!activeMode) return;
    requestAnimationFrame(() => focusDefault());
  });

  /* Xbox / Standard Gamepad API Loop */
  function fireButton(id, pressed, onPress, repeatable = false) {
    const now = performance.now();
    const prev = Boolean(heldState.get(id));
    heldState.set(id, pressed);
    if (!pressed) {
      repeatNext.delete(id);
      return;
    }
    if (!prev) {
      setTvMode("gamepad");
      onPress();
      if (repeatable) repeatNext.set(id, now + 340);
      return;
    }
    if (repeatable && now >= (repeatNext.get(id) || Infinity)) {
      repeatNext.set(id, now + 125);
      onPress();
    }
  }

  function pollGamepads() {
    const pads = [...(navigator.getGamepads?.() || [])].filter(Boolean);
    if (!pads.length) {
      rafId = null;
      return;
    }
    const pad = pads[0];
    const btn = i => Boolean(pad.buttons[i]?.pressed);
    const ax0 = pad.axes[0] || 0;
    const ax1 = pad.axes[1] || 0;
    const ax3 = pad.axes[3] || 0;

    fireButton("up", btn(12) || ax1 < -0.55, () => navigate("up"), true);
    fireButton("down", btn(13) || ax1 > 0.55, () => navigate("down"), true);
    fireButton("left", btn(14) || ax0 < -0.55, () => navigate("left"), true);
    fireButton("right", btn(15) || ax0 > 0.55, () => navigate("right"), true);

    fireButton("a", btn(0), handleActivate, false);
    fireButton("b", btn(1), handleBack, false);
    fireButton("x", btn(2), handleSecondaryAction, false);
    fireButton("y", btn(3), toggleSearch, false);
    fireButton("lb", btn(4), () => handleShoulder(-1), false);
    fireButton("rb", btn(5), () => handleShoulder(1), false);
    fireButton("view", btn(8), toggleFullscreen, false);
    fireButton("menu", btn(9), focusHeaderToggle, false);

    // Rechter Analog-Stick scrollt weich durch Listen & Sammlungs-Vorschau.
    if (Math.abs(ax3) > 0.35) {
      setTvMode("gamepad");
      const target = getActiveModal() || window;
      const delta = Math.round(ax3 * 22);
      if (target === window) window.scrollBy(0, delta);
      else target.scrollTop += delta;
    }

    rafId = requestAnimationFrame(pollGamepads);
  }

  function startGamepadPolling() {
    if (!rafId) rafId = requestAnimationFrame(pollGamepads);
  }

  window.addEventListener("gamepadconnected", () => {
    setTvMode("gamepad");
    startGamepadPolling();
  });
  window.addEventListener("gamepaddisconnected", () => {
    if (!hasConnectedGamepad() && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  // Sofort aktivieren auf Xbox / Smart-TVs oder wenn bereits ein Controller verbunden ist.
  if (isTvDevice()) setTvMode("gamepad");
  if (hasConnectedGamepad()) {
    setTvMode("gamepad");
    startGamepadPolling();
  }

  window.vibesTv = {
    enable: (mode = "gamepad") => setTvMode(mode),
    disable: () => { activeMode = null; document.body.classList.remove("tv-mode", "gamepad-mode"); },
    navigate,
    back: handleBack,
    focusDefault,
  };
})();
