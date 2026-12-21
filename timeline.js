// Editorial- & Kino-Timeline mit intelligenter Sortierung, Tages-Storyboards und Jahres-Navigation.
(() => {
  const state = {
    mode: "event",     // "event" (Chronologisch) | "release" (Release-Datum)
    order: "asc",      // "asc" (Älteste zuerst) | "desc" (Neueste zuerst)
    rubric: "all",     // "all" | "vlogs" | "gaming" | "cat:<slug>"
    activeYear: null,
  };

  let yearObserver = null;

  Object.assign(icons, {
    sortAsc: '<path d="M12 19V5m-5 5 5-5 5 5"/>',
    sortDesc: '<path d="M12 5v14m-5-5 5 5 5-5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  });

  // Extrahiert explizite Folgen-/Teilnummern (#1, Folge 2, Teil 3, Part 1, Tag 2, Episode 4 usw.),
  // ohne Seriennummern wie „ClassCraft 2“ fälschlich als Folge 2 zu deuten.
  function extractSequenceNumber(video) {
    if (!video) return null;
    if (video.episode != null) {
      const epRaw = String(video.episode).trim();
      if (/^\d{1,4}$/.test(epRaw)) return Number(epRaw);
    }
    const sources = [video.episode, video.title].filter(Boolean);
    for (let i = 0; i < sources.length; i++) {
      const text = String(sources[i]);
      const hashMatch = text.match(/#\s*(\d{1,4})\b/);
      if (hashMatch) return Number(hashMatch[1]);
      const wordMatch = text.match(
        /(?:^|[\s([\-–—|/:.,])(?:folge|teil|part|tag|episode|ep\.?|kapitel|chapter|runde|day|nr\.?)\s*#?\s*(\d{1,4})\b/i
      );
      if (wordMatch) return Number(wordMatch[1]);
    }
    return null;
  }

  function extractSequenceBadge(video, fallbackIndex) {
    const seq = extractSequenceNumber(video);
    if (seq !== null) return "#" + seq;
    return "#" + (fallbackIndex + 1);
  }

  function itemDate(video, mode) {
    const chrono = mode === "event";
    return chrono && !account?.preview ? (video.event || "") : (video.date || "");
  }

  function itemRubricKey(video) {
    if (!video?.project) return "";
    const grp = categoryGroup(video.project);
    if (grp === "vlogs") return "vlogs";
    if (grp === "gaming") return "gaming";
    return "cat:" + video.project;
  }

  function itemTone(video) {
    if (video.planned || !video.id) return "planned";
    const key = itemRubricKey(video);
    if (key === "vlogs") return "vlogs";
    if (key === "gaming") return "gaming";
    if (key.startsWith("cat:")) return "custom";
    return "vlogs";
  }

  // Strikt transitive Sortierung mit mehrstufigem Tie-Breaker:
  // 1. Datum -> 2. Folgen-/Teilnummer -> 3. createdAt -> 4. Titel (numerisch-alphabetisch) -> 5. ID
  function sortItems(items, mode, order) {
    const dir = order === "asc" ? 1 : -1;
    const decorated = items.map((video, index) => ({
      video,
      index,
      date: itemDate(video, mode),
      seq: extractSequenceNumber(video),
      createdAt: String(video.createdAt || video.created_at || ""),
      title: String(video.title || ""),
      id: String(video.id || ""),
    }));

    decorated.sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp * dir;

      if (a.seq !== null || b.seq !== null) {
        if (a.seq !== null && b.seq !== null) {
          if (a.seq !== b.seq) return (a.seq - b.seq) * dir;
        } else {
          return (a.seq !== null ? -1 : 1) * dir;
        }
      }

      if (a.createdAt || b.createdAt) {
        if (a.createdAt && b.createdAt) {
          const createdCmp = a.createdAt.localeCompare(b.createdAt);
          if (createdCmp !== 0) return createdCmp * dir;
        } else {
          return (a.createdAt ? -1 : 1) * dir;
        }
      }

      const titleCmp = a.title.localeCompare(b.title, "de", { numeric: true, sensitivity: "base" });
      if (titleCmp !== 0) return titleCmp * dir;

      const idCmp = a.id.localeCompare(b.id);
      if (idCmp !== 0) return idCmp * dir;

      return (a.index - b.index) * dir;
    });

    return decorated.map(entry => entry.video);
  }

  function buildRubricOptions(items) {
    const counts = new Map();
    for (let i = 0; i < items.length; i++) {
      const key = itemRubricKey(items[i]);
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    const opts = [{ key: "all", label: "Alle", tone: "all", count: items.length }];
    if (counts.has("vlogs")) {
      opts.push({ key: "vlogs", label: labels.vlogs || "Vlogs", tone: "vlogs", count: counts.get("vlogs") });
    }
    if (counts.has("gaming")) {
      opts.push({ key: "gaming", label: labels.gaming || "Gaming", tone: "gaming", count: counts.get("gaming") });
    }
    const cats = typeof getCategories === "function" ? getCategories() : [];
    for (let i = 0; i < cats.length; i++) {
      const cat = cats[i];
      if (cat.parent_group !== "custom") continue;
      const key = "cat:" + cat.slug;
      if (counts.has(key)) {
        opts.push({ key, label: cat.name, tone: "custom", count: counts.get(key) });
      }
    }
    return opts;
  }

  function formatDurationBadge(video) {
    if (video.youtube && typeof lengths === "object" && Number(lengths[video.youtube]) > 0) {
      return typeof lengthText === "function" ? lengthText(lengths[video.youtube]) : "";
    }
    if (video.duration && video.duration !== "YouTube") return video.duration;
    return "";
  }

  function groupTimeline(sortedItems, mode) {
    const years = [];
    const yearMap = new Map();

    for (let i = 0; i < sortedItems.length; i++) {
      const video = sortedItems[i];
      const date = itemDate(video, mode);
      const y = date.slice(0, 4);
      const mKey = date.slice(0, 7);

      let yearBucket = yearMap.get(y);
      if (!yearBucket) {
        yearBucket = { year: y, count: 0, plannedCount: 0, months: [], monthMap: new Map() };
        yearMap.set(y, yearBucket);
        years.push(yearBucket);
      }
      yearBucket.count++;
      if (video.planned || !video.id) yearBucket.plannedCount++;

      let monthBucket = yearBucket.monthMap.get(mKey);
      if (!monthBucket) {
        monthBucket = {
          key: mKey,
          label: dateLabel(date, { month: "long" }),
          days: [],
          dayMap: new Map(),
        };
        yearBucket.monthMap.set(mKey, monthBucket);
        yearBucket.months.push(monthBucket);
      }

      let dayBucket = monthBucket.dayMap.get(date);
      if (!dayBucket) {
        dayBucket = { date, items: [] };
        monthBucket.dayMap.set(date, dayBucket);
        monthBucket.days.push(dayBucket);
      }
      dayBucket.items.push(video);
    }

    return years;
  }

  function renderPlannedArt(compact) {
    return `<span class="cover tl-blueprint-art${compact ? " is-compact" : ""}">
      <span class="tl-blueprint-inner">
        ${icon("clock")}
        <span>In Planung</span>
      </span>
    </span>`;
  }

  function renderSingleDay(day, mode) {
    const video = day.items[0];
    const date = day.date;
    const pending = Boolean(video.planned || !video.id);
    const tone = itemTone(video);
    const catName = video.project ? categoryLabel(video.project) : "";
    const duration = !pending ? formatDurationBadge(video) : "";
    const addedNote = !pending && mode === "release" && !video.release && !account?.preview ? "Hinzugefügt" : "";
    const dayNum = dateLabel(date, { day: "numeric" });
    const monthShort = dateLabel(date, { month: "long" });
    const weekday = dateLabel(date, { weekday: "long" });
    const fullDate = dateLabel(date, { day: "numeric", month: "long" });
    const seqNum = extractSequenceNumber(video);
    const episodeTag = video.episode
      ? video.episode
      : seqNum !== null && !new RegExp("#\\s*" + seqNum + "\\b").test(video.title || "")
        ? "#" + seqNum
        : "";

    const metaParts = [];
    if (catName) {
      metaParts.push(`<span class="tl-rubric-tag" data-tone="${tone}"><i></i>${escapeText(catName)}</span>`);
    }
    if (pending) {
      metaParts.push(`<span class="tl-plan-pill">${icon("clock")}<span>In Planung</span></span>`);
    } else if (episodeTag) {
      metaParts.push(`<span class="tl-ep-pill">${escapeText(episodeTag)}</span>`);
    }
    if (addedNote) {
      metaParts.push(`<span class="tl-meta-note">${escapeText(addedNote)}</span>`);
    }

    const media = pending
      ? renderPlannedArt(false)
      : `<span class="cover tl-card-cover">
          ${coverImage(video, 'loading="lazy"')}
          ${duration ? `<span class="duration">${escapeText(duration)}</span>` : ""}
          <span class="tl-play-veil" aria-hidden="true"><span class="tl-play-orb">${icon("play")}</span></span>
        </span>`;

    const cardContent = `
      ${media}
      <span class="tl-card-body">
        <span class="tl-card-meta">${metaParts.join("")}</span>
        <strong class="tl-card-title">${escapeText(video.title)}</strong>
        ${video.description ? `<span class="tl-card-desc">${escapeText(video.description)}</span>` : ""}
      </span>
      ${pending ? "" : `<span class="tl-card-cue" aria-hidden="true">${icon("right")}</span>`}
    `;

    const cardTag = pending
      ? `<div class="tl-card is-planned" data-tone="planned">${cardContent}</div>`
      : `<button type="button" class="tl-card" data-tone="${tone}" data-open="${escapeText(video.id)}">${cardContent}</button>`;

    return `<li class="tl-day tl-single${pending ? " is-planned" : ""}" data-tone="${tone}">
      <div class="tl-date-col">
        <time datetime="${escapeText(date)}" class="tl-date-desktop">
          <span class="tl-day-num">${escapeText(dayNum)}</span>
          <span class="tl-day-month">${escapeText(monthShort)}</span>
          <span class="tl-day-week">${escapeText(weekday)}</span>
        </time>
        <time datetime="${escapeText(date)}" class="tl-date-mobile">${escapeText(fullDate)}</time>
      </div>
      <div class="tl-node-col" aria-hidden="true"><span class="tl-node"></span></div>
      <div class="tl-content-col">${cardTag}</div>
    </li>`;
  }

  function renderClusterDay(day, mode) {
    const items = day.items;
    const date = day.date;
    const count = items.length;
    const dayNum = dateLabel(date, { day: "numeric" });
    const monthLong = dateLabel(date, { month: "long" });
    const weekday = dateLabel(date, { weekday: "long" });
    const fullDate = dateLabel(date, { day: "numeric", month: "long" });

    // Bestimme gemeinsamen Ton & Serien-Überschrift, falls alle Videos aus derselben Kategorie stammen.
    const uniqueProjects = [...new Set(items.map(v => v.project).filter(Boolean))];
    const sharedCategory = uniqueProjects.length === 1 ? categoryLabel(uniqueProjects[0]) : "";
    const uniqueTones = [...new Set(items.map(itemTone))];
    const clusterTone = uniqueTones.length === 1 ? uniqueTones[0] : "vlogs";
    const allPlanned = items.every(v => v.planned || !v.id);
    const colsClass = count === 2 ? "cols-2" : "cols-3";

    const tilesHtml = items.map((video, idx) => {
      const pending = Boolean(video.planned || !video.id);
      const tone = itemTone(video);
      const badge = extractSequenceBadge(video, idx);
      const catName = video.project ? categoryLabel(video.project) : "";
      const duration = !pending ? formatDurationBadge(video) : "";
      const addedNote = !pending && mode === "release" && !video.release && !account?.preview ? "Hinzugefügt" : "";

      const media = pending
        ? `<span class="tl-tile-media">${renderPlannedArt(true)}<span class="tl-step">${escapeText(badge)}</span></span>`
        : `<span class="tl-tile-media">
            <span class="cover tl-tile-cover">
              ${coverImage(video, 'loading="lazy"')}
              ${duration ? `<span class="duration">${escapeText(duration)}</span>` : ""}
              <span class="tl-play-veil" aria-hidden="true"><span class="tl-play-orb">${icon("play")}</span></span>
            </span>
            <span class="tl-step">${escapeText(badge)}</span>
          </span>`;

      const meta = [
        catName && !sharedCategory ? `<span class="tl-tile-cat" data-tone="${tone}">${escapeText(catName)}</span>` : "",
        pending ? `<span class="tl-plan-pill compact">${icon("clock")}<span>In Planung</span></span>` : "",
        addedNote ? `<span class="tl-meta-note">${escapeText(addedNote)}</span>` : "",
      ].filter(Boolean).join("");

      const inner = `
        ${media}
        <span class="tl-tile-body">
          ${meta ? `<span class="tl-tile-meta">${meta}</span>` : ""}
          <strong class="tl-tile-title">${escapeText(video.title)}</strong>
          ${video.description ? `<span class="tl-tile-desc">${escapeText(video.description)}</span>` : ""}
        </span>
      `;

      return pending
        ? `<div class="tl-tile is-planned" data-tone="planned">${inner}</div>`
        : `<button type="button" class="tl-tile" data-tone="${tone}" data-open="${escapeText(video.id)}">${inner}</button>`;
    }).join("");

    const headingLabel = sharedCategory ? sharedCategory : "Am selben Tag";
    const subLabel = count + " Momente · " + fullDate;

    return `<li class="tl-day tl-cluster${allPlanned ? " is-planned" : ""}" data-tone="${clusterTone}">
      <div class="tl-date-col">
        <time datetime="${escapeText(date)}" class="tl-date-desktop">
          <span class="tl-day-num">${escapeText(dayNum)}</span>
          <span class="tl-day-month">${escapeText(monthLong)}</span>
          <span class="tl-day-week">${escapeText(weekday)}</span>
          <span class="tl-day-count">${count} Momente</span>
        </time>
        <div class="tl-date-mobile-row">
          <time datetime="${escapeText(date)}" class="tl-date-mobile">${escapeText(fullDate)}</time>
          <span class="tl-day-count">${count} Momente</span>
        </div>
      </div>
      <div class="tl-node-col" aria-hidden="true"><span class="tl-node is-cluster"></span></div>
      <div class="tl-content-col">
        <div class="tl-cluster-box" data-tone="${clusterTone}">
          <div class="tl-cluster-head">
            <div class="tl-cluster-title">
              <span class="tl-cluster-icon" aria-hidden="true">${icon("film")}</span>
              <strong>${escapeText(headingLabel)}</strong>
            </div>
            <span class="tl-cluster-badge">${escapeText(subLabel)}</span>
          </div>
          <div class="tl-cluster-grid ${colsClass}" data-count="${count}">
            ${tilesHtml}
          </div>
        </div>
      </div>
    </li>`;
  }

  function renderHtml() {
    const mode = state.mode;
    const chrono = mode === "event";
    const order = state.order;
    const allEligible = milestones.filter(v => itemDate(v, mode) && (chrono || (!v.planned && v.id)));
    const rubricOptions = buildRubricOptions(allEligible);

    if (state.rubric !== "all" && !rubricOptions.some(opt => opt.key === state.rubric)) {
      state.rubric = "all";
    }

    const filtered = state.rubric === "all"
      ? allEligible
      : allEligible.filter(v => itemRubricKey(v) === state.rubric);

    const sorted = sortItems(filtered, mode, order);
    const years = groupTimeline(sorted, mode);
    const missing = chrono && state.rubric === "all"
      ? catalog.filter(v => !itemDate(v, mode) && !account?.preview)
      : [];

    // Statistik-Zeile (z. B. "24 Erinnerungen · 2022–2026")
    const totalCount = sorted.length;
    const plannedCount = sorted.filter(v => v.planned || !v.id).length;
    const yearNumbers = years.map(y => Number(y.year)).filter(Number.isFinite);
    const minYear = yearNumbers.length ? Math.min(...yearNumbers) : null;
    const maxYear = yearNumbers.length ? Math.max(...yearNumbers) : null;
    const yearSpan = minYear && maxYear ? (minYear === maxYear ? String(minYear) : minYear + "–" + maxYear) : "";
    const countLabel = totalCount === 1 ? "1 Erinnerung" : totalCount + " Erinnerungen";
    const statsParts = [countLabel];
    if (yearSpan) statsParts.push(yearSpan);
    if (plannedCount > 0) statsParts.push(plannedCount + " geplant");
    const shortStatsParts = [String(totalCount)];
    if (yearSpan) shortStatsParts.push(yearSpan);

    if (!state.activeYear || !years.some(y => y.year === state.activeYear)) {
      state.activeYear = years[0]?.year || null;
    }

    const modeBar = `<div class="choices tl-mode-switch" role="group" aria-label="Zeitachse">
      <button type="button" data-tl-mode="event" aria-pressed="${mode === "event"}">Chronologisch</button>
      <button type="button" data-tl-mode="release" aria-pressed="${mode === "release"}">Release-Datum</button>
    </div>`;

    const dirLabel = order === "asc" ? "Älteste zuerst" : "Neueste zuerst";
    const dirToggle = `<button type="button" class="tl-dir-btn" data-tl-dir aria-label="Sortierrichtung umkehren: aktuell ${dirLabel}">
      ${icon(order === "asc" ? "sortAsc" : "sortDesc")}
      <span>${dirLabel}</span>
    </button>`;

    const rubricBar = rubricOptions.length > 2 ? `<div class="tl-rubric-bar" role="group" aria-label="Rubrik filtern">
      ${rubricOptions.map(opt => `<button type="button" class="tl-chip" data-tl-rubric="${escapeText(opt.key)}"
        data-tone="${opt.tone}" aria-pressed="${state.rubric === opt.key}">
        ${opt.tone !== "all" ? '<span class="tl-chip-dot" aria-hidden="true"></span>' : ""}
        <span>${escapeText(opt.label)}</span>
        <span class="tl-chip-count">${opt.count}</span>
      </button>`).join("")}
    </div>` : "";

    const deckHtml = `<div class="tl-deck">
      <div class="tl-toolbar">
        <div class="tl-controls">
          ${modeBar}
          ${dirToggle}
        </div>
        <div class="tl-stats" aria-live="polite" title="${escapeText(statsParts.join(" · "))}">
          ${icon("calendar")}
          <span class="tl-stats-full">${escapeText(statsParts.join(" · "))}</span>
          <span class="tl-stats-short" aria-hidden="true">${escapeText(shortStatsParts.join(" · "))}</span>
        </div>
      </div>
      ${rubricBar}
    </div>`;

    const yearRailHtml = years.length > 1 ? `<div class="tl-year-rail" role="navigation" aria-label="Zu Jahr springen">
      <span class="tl-year-rail-label">Jahre</span>
      <div class="tl-year-list">
        ${years.map(y => `<button type="button" class="tl-year-pill" data-tl-jump="${escapeText(y.year)}"
          aria-current="${state.activeYear === y.year ? "true" : "false"}">
          <span>${escapeText(y.year)}</span>
          <small>${y.count}</small>
        </button>`).join("")}
      </div>
    </div>` : "";

    const streamHtml = years.length ? `<div class="tl-stream">
      ${years.map(yearBucket => {
        const momentWord = yearBucket.count === 1 ? "Moment" : "Momente";
        const yearSub = yearBucket.plannedCount > 0
          ? `${yearBucket.count} ${momentWord} · ${yearBucket.plannedCount} geplant`
          : `${yearBucket.count} ${momentWord}`;
        const monthsHtml = yearBucket.months.map(monthBucket => `
          <div class="tl-month">
            <div class="tl-month-head">
              <span class="tl-month-label">${escapeText(monthBucket.label)}</span>
              <span class="tl-month-tick" aria-hidden="true"></span>
              <span class="tl-month-line" aria-hidden="true"></span>
            </div>
            <ol class="tl-days">
              ${monthBucket.days.map(day => day.items.length > 1
                ? renderClusterDay(day, mode)
                : renderSingleDay(day, mode)).join("")}
            </ol>
          </div>
        `).join("");

        return `<section class="tl-year" id="tl-year-${escapeText(yearBucket.year)}" data-tl-year-section="${escapeText(yearBucket.year)}">
          <div class="tl-year-head">
            <div class="tl-year-anchor" aria-hidden="true"><span class="tl-year-diamond"></span></div>
            <div class="tl-year-title-wrap">
              <h2 class="tl-year-num">${escapeText(yearBucket.year)}</h2>
              <span class="tl-year-rule" aria-hidden="true"></span>
              <span class="tl-year-count">${escapeText(yearSub)}</span>
            </div>
          </div>
          ${monthsHtml}
        </section>`;
      }).join("")}
    </div>` : `<div class="tl-empty">
      <p class="hint">${state.rubric !== "all"
        ? "In dieser Rubrik gibt es aktuell keine Einträge für die Timeline."
        : chrono ? "Noch keine Ereignisse eingetragen." : "Noch keine Videos veröffentlicht."}</p>
      ${state.rubric !== "all" ? '<button type="button" class="action secondary" data-tl-reset>Alle Rubriken anzeigen</button>' : ""}
    </div>`;

    const undatedHtml = missing.length ? `<section class="undated tl-undated">
      <div class="tl-undated-head">
        <h2>Noch ohne Ereignisdatum</h2>
        <span class="tl-year-count">${missing.length === 1 ? "1 Video" : missing.length + " Videos"}</span>
      </div>
      ${grid(missing)}
    </section>` : "";

    return `<div class="tl-wrap">${deckHtml}${yearRailHtml}${streamHtml}${undatedHtml}</div>`;
  }

  function highlightYearPill(year) {
    if (!year) return;
    state.activeYear = year;
    const pills = app.querySelectorAll(".tl-year-pill");
    let activeEl = null;
    for (let i = 0; i < pills.length; i++) {
      const pill = pills[i];
      const match = pill.dataset.tlJump === year;
      pill.setAttribute("aria-current", match ? "true" : "false");
      if (match) activeEl = pill;
    }
    const list = app.querySelector(".tl-year-list");
    if (list && activeEl && typeof revealActive === "function") {
      revealActive(list, activeEl);
    }
  }

  function disconnectObserver() {
    if (yearObserver) {
      yearObserver.disconnect();
      yearObserver = null;
    }
  }

  function onRendered() {
    disconnectObserver();
    if (route() !== "timeline") return;

    const rubricBar = app.querySelector(".tl-rubric-bar");
    if (rubricBar && typeof revealActive === "function") {
      revealActive(rubricBar, rubricBar.querySelector('[aria-pressed="true"]'));
    }

    const sections = [...app.querySelectorAll("[data-tl-year-section]")];
    if (sections.length < 2 || typeof IntersectionObserver === "undefined") return;

    const visibleYears = new Map();
    yearObserver = new IntersectionObserver(entries => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const yr = entry.target.dataset.tlYearSection;
        if (entry.isIntersecting) visibleYears.set(yr, entry.boundingClientRect.top);
        else visibleYears.delete(yr);
      }
      if (!visibleYears.size) return;
      let chosen = null;
      let bestTop = Infinity;
      visibleYears.forEach((top, yr) => {
        if (Math.abs(top - 160) < bestTop) {
          bestTop = Math.abs(top - 160);
          chosen = yr;
        }
      });
      if (chosen && chosen !== state.activeYear) highlightYearPill(chosen);
    }, {
      rootMargin: "-140px 0px -55% 0px",
      threshold: [0, 0.1],
    });

    for (let i = 0; i < sections.length; i++) yearObserver.observe(sections[i]);
  }

  app.addEventListener("click", event => {
    if (route() !== "timeline") return;
    const btn = event.target.closest("button");
    if (!btn) return;
    const d = btn.dataset;

    if (d.tlMode) {
      if (state.mode !== d.tlMode) {
        state.mode = d.tlMode;
        // Chronologisch startet standardmäßig mit Älteste zuerst (#1 → #2 → #3),
        // Release-Datum standardmäßig mit Neueste zuerst (#3 → #2 → #1).
        state.order = d.tlMode === "event" ? "asc" : "desc";
        if (typeof timelineMode !== "undefined") timelineMode = d.tlMode;
        state.activeYear = null;
        render();
      }
      app.querySelector(`[data-tl-mode="${state.mode}"]`)?.focus({ preventScroll: true });
      return;
    }

    if ("tlDir" in d) {
      state.order = state.order === "asc" ? "desc" : "asc";
      state.activeYear = null;
      render();
      app.querySelector("[data-tl-dir]")?.focus({ preventScroll: true });
      return;
    }

    if (d.tlRubric) {
      state.rubric = d.tlRubric;
      state.activeYear = null;
      render();
      const targetBtn = [...app.querySelectorAll("[data-tl-rubric]")].find(el => el.dataset.tlRubric === state.rubric);
      targetBtn?.focus({ preventScroll: true });
      return;
    }

    if ("tlReset" in d) {
      state.rubric = "all";
      state.activeYear = null;
      render();
      return;
    }

    if (d.tlJump) {
      const target = document.getElementById("tl-year-" + d.tlJump);
      if (target) {
        highlightYearPill(d.tlJump);
        const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    }
  });

  function reset() {
    disconnectObserver();
    state.mode = "event";
    state.order = "asc";
    state.rubric = "all";
    state.activeYear = null;
  }

  window.vibesTimeline = {
    renderHtml,
    onRendered,
    reset,
    sortItems,
    extractSequenceNumber,
    getState: () => ({ ...state }),
  };
})();
