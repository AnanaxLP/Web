// Öffentliche Ansichten verwenden ausschließlich die von Postgres freigegebenen Zeilen.
const emptyStudio = () => ({
  ready: false,
  editorReady: false,
  tags: [],
  groups: [],
  members: [],
  posts: [],
  categories: [],
  homeRows: [],
});
let studio = emptyStudio();
let timelineMode = "event";
let manageTab = "videos";
let manageQuery = "";
let manageCategory = "all";
let focusQuery = "";
let focusPreviewIndex = 0;
let focusPreviewDevice = null; // "desktop" | "phone"; ohne Auswahl passend zum aktuellen Bildschirm
let videoFilter = "all";
const tagNames = ids => studio.tags.filter(tag => ids?.includes(tag.id)).map(tag => tag.name);
const tagBadges = ids => tagNames(ids).map(name => `<span class="tag">${escapeText(name)}</span>`).join("");
const dateLabel = (iso, options = { dateStyle: "long" }) =>
  new Date(iso).toLocaleDateString("de-DE", { ...options, timeZone: "UTC" });
const monthLabel = iso => dateLabel(iso, { month: "long", year: "numeric" });
const today = () => new Date().toLocaleDateString("sv-SE");
const postsOf = kind => studio.posts.filter(post => post.kind === kind)
  .sort((a, b) => (kind === "news" ? -1 : 1) * a.starts_on.localeCompare(b.starts_on)
    || b.created_at.localeCompare(a.created_at));
function period({kind, starts_on: start, ends_on: end}) {
  if (kind === "news") return dateLabel(start);
  if (!end || start === end) return monthLabel(start);
  if (start.slice(0,4) !== end.slice(0,4)) return monthLabel(start) + " – " + monthLabel(end);
  if (start.endsWith("-01-01") && end.endsWith("-12-01")) return start.slice(0,4);
  return dateLabel(start, {month:"long"}) + " – " + monthLabel(end);
}
const choiceBar = (options, selected, key, label) =>
  `<div class="choices" role="group" aria-label="${label}">${Object.entries(options).map(([id, name]) =>
    `<button data-${key}="${id}" aria-pressed="${selected === id}">${escapeText(name)}</button>`).join("")}</div>`;
const placeholder = () => `<span class="cover pending-art">${icon("clock")}</span>`;
Object.assign(icons, {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  camera: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
  star: '<path d="m12 2 3 6.4 7 1-5 5 .9 7-5.9-3.1-6 3.1 1-7-5-5 7-1z"/>',
  plane: '<path d="m3 13 7-4V4a2 2 0 0 1 4 0v5l7 4v3l-7-2v4l2 2v2l-4-1-4 1v-2l2-2v-4l-7 2z"/>',
  music: '<path d="M9 18V6l12-3v12M9 10l12-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="15" rx="3" ry="2.5"/>',
  game: '<path d="M8 6h8c3 0 4 1 5 5l1 5c.6 4-2 5-5 2l-2-2H9l-2 2c-3 3-5.6 2-5-2l1-5c1-4 2-5 5-5ZM6 11h4m-2-2v4m7-1h.1M18 10h.1"/>',
  home: '<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3z"/>'
});
const symbols = { camera: "Video", plane: "Reise", game: "Gaming", music: "Musik", home: "Zuhause", star: "Highlight" };

function slugifyCategory(text) {
  return String(text || "")
    .toLowerCase()
    .replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss")
    .normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

function timeline() {
  if (window.vibesTimeline?.renderHtml) return window.vibesTimeline.renderHtml();
  return '<p class="hint"><code>timeline.js</code> wurde nicht geladen. Starte den lokalen Server (<code>node server.mjs</code>) neu und lade die Seite neu.</p>';
}

const paperclipSvg = `<svg class="paperclip-svg" viewBox="0 0 36 66" fill="none" aria-hidden="true">
  <path d="M12 22V12a8 8 0 0 1 16 0v32a11 11 0 0 1-22 0V17a5 5 0 0 1 10 0v26a2.5 2.5 0 0 0 5 0V14"
    stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

function roadmap() {
  const posts = postsOf("roadmap");
  if (!posts.length) return '<p class="hint">Noch keine Releases angekündigt.</p>';
  let previous;
  return `<ol class="road">${posts.map(post => {
    const y = post.starts_on.slice(0, 4);
    const heading = y !== previous ? `<li class="road-year"><h2>${y}</h2></li>` : "";
    previous = y;
    const previewUrl = post.image_url ? photo(post.image_url) : "";
    const noteHtml = previewUrl ? `<button type="button" class="road-note" data-road-preview="${post.id}"
      aria-label="Vorschaubild vergrößern: ${escapeText(post.title)}" title="Vorschaubild ansehen">
      <span class="paperclip" aria-hidden="true">${paperclipSvg}</span>
      <span class="road-note-frame"><img src="${escapeText(previewUrl)}" loading="lazy" alt=""></span>
      <span class="road-note-caption">Vorschau</span>
    </button>` : "";
    return `${heading}<li class="stop ${previewUrl ? "has-note" : ""}" data-symbol="${post.symbol}">
      <span class="medal">${icon(post.symbol)}</span>
      <article class="${previewUrl ? "has-preview" : ""}"><time datetime="${post.starts_on}">${period(post)}</time><h2>${escapeText(post.title)}</h2>
      <p>${escapeText(post.body)}</p>${noteHtml}</article></li>`;
  }).join("")}</ol>`;
}

function updateNewsIndicator(id) {
  const key = "vibes-news:" + account.id;
  const newest = postsOf("news")[0]?.id;
  let unread = false;
  try {
    if (newest && id === "news") localStorage.setItem(key, newest);
    unread = newest && localStorage.getItem(key) !== newest;
  } catch { /* Kein Lesestatus ohne lokalen Speicher. */ }
  $("#news").classList.toggle("read", !unread);
  $("#news").setAttribute("aria-label", unread ? "News · Neuer Beitrag" : "News");
}

function newsShelf(title = "News", limit = 3) {
  const posts = postsOf("news").slice(0, limit);
  if (!posts.length) return "";
  return `<section class="shelf"><div class="section-title"><h2>${escapeText(title)}</h2>
    <a href="#news">Alle anzeigen ${icon("right")}</a></div>
    <div class="bulletins">${posts.map(post => `<a href="#news" data-jump="${post.id}">
      <time datetime="${post.starts_on}">${period(post)}</time>
      <strong>${escapeText(post.title)}</strong><p>${escapeText(post.body)}</p></a>`).join("")}</div></section>`;
}

function newsPage() {
  const posts = postsOf("news");
  return posts.length ? `<div class="news-feed">${posts.map(post =>
    `<article id="news-${post.id}"><time datetime="${post.starts_on}">${period(post)}</time>
      <h2>${escapeText(post.title)}</h2><p>${escapeText(post.body)}</p></article>`).join("")}</div>`
    : '<p class="hint">Noch keine Neuigkeiten.</p>';
}

const tabs = {
  videos: "Videos",
  focus: "Im Fokus",
  layout: "Kategorien & Zeilen",
  collections: "Sammlungen",
  timeline: "Timeline",
  roadmap: "Roadmap",
  news: "News",
  access: "Tags & Gruppen",
  faq: "FAQ",
  bugs: "Bugreports",
};
const createButton = (type, name) => `<button class="action primary" data-new="${type}">${icon("plus")}${escapeText(name)}</button>`;
const editButton = (type, row, key = "id") => `<button class="action secondary" data-${type}="${escapeText(row[key])}"
  aria-label="Bearbeiten: ${escapeText(row.title || row.name)}">${icon("edit")}<span>Bearbeiten</span></button>`;
const missingDates = () => catalog.filter(v => !v.event);

function filteredVideos() {
  let source = manageTab === "videos" ? catalog : videoFilter === "missing" ? missingDates()
    : videoFilter === "plans" ? milestones.filter(v => v.planned) : milestones;
  if (manageTab === "videos" && manageCategory !== "all") {
    source = source.filter(v => v.project === manageCategory);
  }
  return findVideos(manageQuery, source);
}

function manageRows(videos) {
  if (!videos.length) return `<p class="hint">${manageQuery ? "Keine Treffer." :
    manageTab === "timeline" && videoFilter === "missing" ? "Alle Videos haben ein Ereignisdatum." : "Noch keine Einträge."}</p>`;
  return `<ul class="manage">${videos.map(video => `<li>
    ${video.planned ? placeholder() : `<span class="cover">${coverImage(video, 'loading="lazy"')}</span>`}
    <div><strong>${escapeText(video.title)}</strong>
      <span class="byline">${escapeText(categoryLabel(video.project))} · ${video.planned ? "In Planung" :
        (video.release ? "Release " : "Hinzugefügt ") + dateLabel(video.date, {dateStyle:"medium"})}
      ${video.ownCover ? " · Eigenes Bild" : ""}</span>
      <span class="byline">${video.event ? "Ereignis am " + dateLabel(video.event) : "Ereignisdatum fehlt"}</span>
      <div class="badge-row">
        ${video.featured ? '<span class="pill accent">Im Fokus</span>' : ""}
        ${video.ownHeroCover ? '<span class="pill">Fokus-Cover</span>' : ""}
        ${tagBadges(video.tags)}
      </div></div>
    <div class="row-actions">
      ${!video.planned && studio.editorReady ? `<button class="action secondary" data-edit-hero="${video.id}"
        title="Im Fokus: Schrift & Coverart anpassen" aria-label="Fokus gestalten: ${escapeText(video.title)}">${icon("sparkles")}<span>Fokus</span></button>` : ""}
      ${editButton("edit", video)}
    </div>
  </li>`).join("")}</ul>`;
}

function styleSummary(video) {
  const s = normalizeHeroStyle(video.heroStyle, video);
  const parts = [];
  if (s.title_style && HERO_TITLE_STYLES[s.title_style]) parts.push(HERO_TITLE_STYLES[s.title_style].label);
  if (s.accent_preset && s.accent_preset !== "none" && s.accent_text) {
    const label = HERO_ACCENT_PRESETS[s.accent_preset]?.label || s.accent_preset;
    parts.push(`${label} („${s.accent_text === "__ALL__" ? "Ganzer Titel" : s.accent_text}“)`);
  }
  if (video.ownHeroCover) parts.push("Eigenes Fokus-Coverart");
  return parts.join(" · ") || "Standard-Design";
}

function focusAddRows() {
  const available = findVideos(focusQuery, catalog.filter(v => !v.featured));
  if (!available.length) {
    return `<p class="hint">${focusQuery ? "Keine passenden Videos gefunden." : "Alle veröffentlichten Videos sind bereits in „Im Fokus“."}</p>`;
  }
  return `<ul class="manage compact-media">${available.slice(0, 24).map(video => `<li>
    <span class="cover">${coverImage(video, 'loading="lazy"')}</span>
    <div>
      <strong>${escapeText(video.title)}</strong>
      <span class="byline">${escapeText(categoryLabel(video.project))} · ${video.date ? dateLabel(video.date, {dateStyle:"medium"}) : ""}</span>
    </div>
    <button class="action secondary" data-focus-add="${video.id}">${icon("plus")}<span>Zu Im Fokus</span></button>
  </li>`).join("")}</ul>`;
}

// Live-Vorschau „Im Fokus“: simulierter PC (1440 × 810) und simuliertes Handy (375 px breit).
// studio.css bildet darin das echte Startbild in festen Pixeln nach – unabhängig vom aktuellen Bildschirm.
const SIM_SIZES = { desktop: "PC · 1440 px", phone: "Handy · 375 px" };
const SIM_NAV = ["Startseite", "Vlogs", "Gaming", "Timeline", "Roadmap"];
const simDevice = device => device === "phone" ? "phone" : "desktop";
const defaultSimDevice = () => matchMedia("(max-width: 680px)").matches ? "phone" : "desktop";

function heroSimHtml(video, device, { styleOverride = null, backdropSrc = null, positionOverride = null, target = false } = {}) {
  const kind = simDevice(device);
  const phone = kind === "phone";
  const style = normalizeHeroStyle(styleOverride ?? video.heroStyle, video);
  const count = highlights.length;
  const current = Math.max(0, highlights.indexOf(video));
  const dots = Array.from({ length: count }, (_, i) => `<span${i === current ? ' class="on"' : ""}></span>`).join("");
  const nav = SIM_NAV.map((label, i) => i ? `<span>${label}</span>` : `<b>${label}</b>`).join("");
  return `<div class="sim-slot sim-slot-${kind}${target ? " is-target" : ""}" data-sim="${kind}">
    <div class="sim-device">
      <div class="sim-screen" role="img" aria-label="Vorschau ${phone ? "auf dem Handy" : "auf dem PC"}">
        <div class="sim-viewport sim-${kind}" aria-hidden="true">
          <div class="sim-header">
            <span class="sim-brand"><img src="assets/ananas.svg" alt="">VibesByAndrew</span>
            <span class="sim-nav">${nav}</span>
            <span class="sim-tools">${icon("search")}${icon("bell")}<span class="sim-avatar"></span></span>
          </div>
          <div class="sim-hero ${heroSectionClasses(style)}">
            ${heroContentHtml(video, { preview: true, styleOverride: style, backdropSrc, positionOverride })}
            ${count > 1 ? `<div class="sim-slider"><span class="sim-round">${icon("left")}</span>
              <span class="sim-dots">${dots}</span><span class="sim-round">${icon("right")}</span></div>` : ""}
          </div>
          <div class="sim-shelf"><strong>Neu hinzugefügt</strong><div class="sim-cards">${"<i></i>".repeat(phone ? 3 : 5)}</div></div>
        </div>
      </div>
    </div>
    <span class="sim-label">${icon(phone ? "phone" : "monitor")}<span>${SIM_SIZES[kind]}</span><em>wird bearbeitet</em></span>
  </div>`;
}

// Skaliert die simulierten Bildschirme passend in ihren Bereich (.hero-sims, Höhe über .sim-probe aus dem CSS).
function fitHeroSims(root = document) {
  root.querySelectorAll(".hero-sims").forEach(box => {
    const width = box.clientWidth;
    const slots = [...box.querySelectorAll(".sim-slot")].filter(slot => slot.offsetParent !== null);
    if (!width || !slots.length) return;
    const maxHeight = box.querySelector(".sim-probe")?.offsetHeight || 360;
    const parts = slots.map(slot => {
      const viewport = slot.querySelector(".sim-viewport");
      const frame = getComputedStyle(slot.querySelector(".sim-device"));
      return {
        slot,
        w: viewport.offsetWidth || 1,
        h: viewport.offsetHeight || 1,
        bh: parseFloat(frame.paddingLeft) + parseFloat(frame.paddingRight),
        bv: parseFloat(frame.paddingTop) + parseFloat(frame.paddingBottom),
      };
    });
    const style = getComputedStyle(box);
    const stacked = style.flexDirection === "column" || parts.length === 1;
    const fit = part => Math.min((maxHeight - part.bv) / part.h, (width - part.bh) / part.w);
    let scales;
    if (stacked) {
      scales = parts.map(fit);
    } else {
      // Nebeneinander: gleiche Gerätehöhe, zusammen höchstens so breit wie der Bereich.
      const gap = parseFloat(style.columnGap) || 0;
      const ratio = parts.reduce((sum, part) => sum + part.w / part.h, 0);
      const fixed = parts.reduce((sum, part) => sum + part.bh - part.w / part.h * part.bv, 0) + gap * (parts.length - 1);
      const height = Math.min(maxHeight, (width - fixed) / ratio);
      scales = parts.map(part => (height - part.bv) / part.h);
    }
    parts.forEach((part, i) => part.slot.style.setProperty("--s", Math.max(.05, Math.min(1, scales[i])).toFixed(4)));
  });
}
window.vibesFitHeroSims = fitHeroSims;

function focusOverview() {
  if (!studio.editorReady) {
    return '<p class="hint">Für „Im Fokus“, Schrift-Presets, eigenes Fokus-Coverart sowie Kategorien &amp; Zeilen bitte <code>supabase/editor.sql</code> im Supabase SQL Editor ausführen und die Seite neu laden.</p>';
  }
  const pinned = catalog.filter(v => v.featured)
    .sort((a, b) => a.featuredOrder - b.featuredOrder || b.date.localeCompare(a.date));
  const previewList = pinned.length ? pinned : highlights;
  if (focusPreviewIndex >= previewList.length) focusPreviewIndex = 0;
  const active = previewList[focusPreviewIndex];
  const device = simDevice(focusPreviewDevice || defaultSimDevice());

  const previewHtml = active ? `
    <div class="focus-preview-card">
      <div class="focus-preview-bar">
        <div class="choices compact" role="group" aria-label="Vorschau-Slide">
          ${previewList.map((v, i) => `<button data-focus-slide="${i}" aria-pressed="${i === focusPreviewIndex}">#${i + 1} ${escapeText(v.title.split(" | ")[0].slice(0, 22))}</button>`).join("")}
        </div>
        <div class="seg" role="group" aria-label="Vorschau auf PC oder Handy">
          ${["desktop", "phone"].map(kind => `<button data-focus-device="${kind}" aria-pressed="${kind === device}">${icon(kind === "phone" ? "phone" : "monitor")}${kind === "phone" ? "Handy" : "PC"}</button>`).join("")}
        </div>
        <button class="action primary" data-edit-hero="${active.id}">${icon("sparkles")}<span>Schrift &amp; Coverart gestalten</span></button>
      </div>
      <div class="hero-sims focus-stage" data-view="${device}">
        <span class="sim-probe" aria-hidden="true"></span>
        ${heroSimHtml(active, device)}
      </div>
    </div>` : '<p class="hint">Füge zuerst Videos hinzu, um „Im Fokus“ zu gestalten.</p>';

  const activeListHtml = pinned.length ? `<ul class="manage focus-list">${pinned.map((video, idx) => `<li>
    <span class="cover focus-thumb">
      ${heroBackdropImage(video, 'loading="lazy"')}
      <span class="rank-badge">#${idx + 1}</span>
    </span>
    <div>
      <strong>${escapeText(video.title)}</strong>
      <span class="byline">${escapeText(categoryLabel(video.project))} · ${escapeText(styleSummary(video))}</span>
      <div class="badge-row">
        ${video.ownHeroCover ? '<span class="pill accent">Eigenes Fokus-Coverart</span>' : '<span class="pill">Nutzt Thumbnail</span>'}
      </div>
    </div>
    <div class="row-actions">
      <button class="round small" data-focus-move="${video.id}:-1" ${idx === 0 ? "disabled" : ""} aria-label="Nach oben" title="Nach oben">${icon("up")}</button>
      <button class="round small" data-focus-move="${video.id}:1" ${idx === pinned.length - 1 ? "disabled" : ""} aria-label="Nach unten" title="Nach unten">${icon("down")}</button>
      <button class="action secondary" data-edit-hero="${video.id}">${icon("sparkles")}<span>Design &amp; Cover</span></button>
      <button class="round small danger" data-focus-remove="${video.id}" aria-label="Aus Im Fokus entfernen" title="Aus Im Fokus entfernen">${icon("close")}</button>
    </div>
  </li>`).join("")}</ul>` : `<div class="studio-notice">
    <strong>Automatische Auswahl aktiv</strong>
    <p>Momentan zeigt „Im Fokus“ automatisch die 4 neuesten Videos. Wähle unten ein oder mehrere Videos aus, um genau festzulegen, was im Startbild erscheint.</p>
  </div>`;

  return `
    <div class="section-title"><h2>Im Fokus · Live-Vorschau</h2><span class="pill ${pinned.length ? "accent" : ""}">${pinned.length ? pinned.length + " festgelegt" : "Automatisch"}</span></div>
    ${previewHtml}
    <div class="section-title"><h2>Aktive Videos in „Im Fokus“</h2></div>
    <p class="hint">Bestimme Reihenfolge, Schrift-Presets (inkl. Schweden-Vlog-Design) und ein eigenes Fokus-Coverart — dein normales Video-Thumbnail bleibt dabei unverändert.</p>
    ${activeListHtml}
    <div class="section-title"><h2>Video zu „Im Fokus“ hinzufügen</h2></div>
    <label class="field">${icon("search")}<input type="search" id="focus-add-search" value="${escapeText(focusQuery)}"
      aria-label="Videos für Im Fokus suchen" placeholder="Video suchen und hinzufügen …"></label>
    <div id="focus-add-results">${focusAddRows()}</div>`;
}

function rowSourceLabel(row) {
  if (row.source_type === "latest") return `Neu hinzugefügt · max. ${row.max_items}`;
  if (row.source_type === "group") return `Rubrik: ${row.source_value === "vlogs" ? "Vlogs" : "Gaming"} · max. ${row.max_items}`;
  if (row.source_type === "category") return `Kategorie: ${categoryLabel(row.source_value)} · max. ${row.max_items}`;
  if (row.source_type === "collections") {
    return `Sammlungen${row.source_value ? " (" + categoryLabel(row.source_value) + ")" : ""} · max. ${row.max_items}`;
  }
  if (row.source_type === "news") return `News · max. ${row.max_items}`;
  if (row.source_type === "tag") {
    const t = studio.tags.find(tag => tag.id === row.source_value)?.name || "Tag";
    return `Tag: ${t} · max. ${row.max_items}`;
  }
  return row.source_type;
}

const groupLabel = g => g === "vlogs" ? "Rubrik: Vlogs" : g === "gaming" ? "Rubrik: Gaming" : "Eigene Rubrik";

function layoutOverview() {
  if (!studio.editorReady) {
    return '<p class="hint">Für Kategorien und Startseiten-Zeilen bitte <code>supabase/editor.sql</code> im Supabase SQL Editor ausführen und die Seite neu laden.</p>';
  }
  const rows = [...studio.homeRows].sort((a, b) => a.position - b.position);
  const cats = [...studio.categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "de"));
  const videoCounts = new Map();
  for (const v of milestones) videoCounts.set(v.project, (videoCounts.get(v.project) || 0) + 1);

  return `
    <div class="section-title"><h2>Zeilen auf der Startseite</h2>${createButton("home-row", "Zeile hinzufügen")}</div>
    <p class="hint">Lege genau fest, in welcher Zeile Gaming, Vlogs, Neu hinzugefügt, Sammlungen, eigene Kategorien oder News angezeigt werden.</p>
    <ul class="manage compact layout-list">${rows.map((row, idx) => `<li class="${row.visible ? "" : "is-hidden"}">
      <div class="layout-info">
        <span class="rank-pill">Zeile ${idx + 1}</span>
        <div>
          <strong>${escapeText(row.title)}</strong>
          <span class="byline">${escapeText(rowSourceLabel(row))}${row.visible ? "" : " · Ausgeblendet"}</span>
        </div>
      </div>
      <div class="row-actions">
        <button class="round small" data-row-move="${row.id}:-1" ${idx === 0 ? "disabled" : ""} aria-label="Zeile nach oben" title="Nach oben">${icon("up")}</button>
        <button class="round small" data-row-move="${row.id}:1" ${idx === rows.length - 1 ? "disabled" : ""} aria-label="Zeile nach unten" title="Nach unten">${icon("down")}</button>
        <button class="round small" data-row-toggle="${row.id}" aria-label="${row.visible ? "Ausblenden" : "Einblenden"}" title="${row.visible ? "Ausblenden" : "Einblenden"}">${icon(row.visible ? "eye" : "eyeOff")}</button>
        ${editButton("home-row", row)}
      </div>
    </li>`).join("") || '<p class="hint">Noch keine Zeilen angelegt.</p>'}</ul>

    <div class="section-title"><h2>Kategorien</h2>${createButton("category", "Kategorie erstellen")}</div>
    <p class="hint">Erstelle neue Kategorien, benenne bestehende um und bestimme, ob sie unter Vlogs, Gaming oder als eigene Rubrik erscheinen.</p>
    <ul class="manage compact layout-list">${cats.map((cat, idx) => {
      const count = videoCounts.get(cat.slug) || 0;
      return `<li>
        <div class="layout-info">
          <span class="rank-pill">#${idx + 1}</span>
          <div>
            <strong>${escapeText(cat.name)}</strong>
            <span class="byline">${escapeText(groupLabel(cat.parent_group))} · /${escapeText(cat.slug)} · ${count === 1 ? "1 Video" : count + " Videos"}</span>
            <div class="badge-row">${cat.in_nav ? '<span class="pill accent">Im Hauptmenü</span>' : ""}</div>
          </div>
        </div>
        <div class="row-actions">
          <button class="round small" data-cat-move="${escapeText(cat.slug)}:-1" ${idx === 0 ? "disabled" : ""} aria-label="Kategorie nach oben" title="Nach oben">${icon("up")}</button>
          <button class="round small" data-cat-move="${escapeText(cat.slug)}:1" ${idx === cats.length - 1 ? "disabled" : ""} aria-label="Kategorie nach unten" title="Nach unten">${icon("down")}</button>
          ${editButton("category", cat, "slug")}
        </div>
      </li>`;
    }).join("")}</ul>`;
}

function accessOverview() {
  return `<div class="section-title"><h2>Tags</h2>${createButton("tag","Tag erstellen")}</div>
    <div class="tag-list">${studio.tags.map(tag => `<button class="tag" data-tag="${tag.id}">${escapeText(tag.name)} ${icon("edit")}</button>`).join("") ||
      "Erstelle zuerst einen Tag, z. B. „Familienvlog“."}</div>
    <div class="section-title"><h2>Gruppen</h2>${createButton("group","Gruppe erstellen")}</div>
    <p class="hint">Ohne Gruppe sehen freigeschaltete Personen nur Inhalte ohne Tags. Alle Tags eines Eintrags müssen erlaubt sein. Eine Sperre gilt in jeder Gruppe. Admins sehen alles.</p>
    <ul class="manage compact">${studio.groups.map(g => `<li><div><strong>${escapeText(g.name)}</strong>
      <span class="byline">${g.member_ids.length === 1 ? "1 Konto" : g.member_ids.length + " Konten"} · ${g.all_except ? "Alle Inhalte" : "Nur ausgewählte Tags"}</span>
      ${tagBadges(g.allowed)}${g.denied.length ? `<div class="excluded">Gesperrt ${tagBadges(g.denied)}</div>` : ""}
      </div>${editButton("group",g)}</li>`).join("")}</ul>
    <div class="section-title"><h2>Konten</h2><button class="action secondary" data-new="review">Freigaben</button></div>
    <ul class="manage compact">${studio.members.map(m => `<li><div><strong>${escapeText(m.email)}</strong>
      <span class="byline">${m.status === "approved" ? "Freigeschaltet" : m.status === "pending" ? "Ausstehend" : "Gesperrt"} ·
      ${studio.groups.filter(g => g.member_ids.includes(m.id)).map(g => escapeText(g.name)).join(", ") || "Ohne Gruppe"}</span></div></li>`).join("") || "Noch keine weiteren Konten."}</ul>`;
}

function manageTabBar() {
  const openBugs = window.vibesSupport?.openBugCount?.() || 0;
  return `<div class="choices" role="group" aria-label="Verwaltung">${Object.entries(tabs).map(([id, name]) => {
    const badge = id === "bugs" && openBugs > 0
      ? `<span class="tab-badge" aria-label="${openBugs} offen">${openBugs}</span>`
      : "";
    return `<button data-tab="${id}" aria-pressed="${manageTab === id}">${escapeText(name)}${badge}</button>`;
  }).join("")}</div>`;
}

function manage() {
  const header = manageTabBar();
  if (!studio.ready) return '<p class="hint">Für die neue Verwaltung bitte supabase/studio.sql im Supabase SQL Editor ausführen und die Seite neu laden.</p>';
  if (manageTab === "focus") return header + focusOverview();
  if (manageTab === "layout") return header + layoutOverview();
  if (manageTab === "collections") {
    return header + (window.vibesCollections?.manageHtml?.()
      || '<p class="hint"><code>collections.js</code> wurde nicht geladen. Starte den lokalen Server (<code>node server.mjs</code>) neu und lade die Seite neu.</p>');
  }
  if (manageTab === "faq") {
    return header + (window.vibesSupport?.manageFaqHtml?.()
      || '<p class="hint"><code>support.js</code> wurde nicht geladen. Starte den lokalen Server (<code>node server.mjs</code>) neu und lade die Seite neu.</p>');
  }
  if (manageTab === "bugs") {
    return header + (window.vibesSupport?.manageBugsHtml?.()
      || '<p class="hint"><code>support.js</code> wurde nicht geladen. Starte den lokalen Server (<code>node server.mjs</code>) neu und lade die Seite neu.</p>');
  }
  if (manageTab === "access") return header + accessOverview();
  const isTimeline = manageTab === "timeline";
  const isVideos = isTimeline || manageTab === "videos";
  const posts = postsOf(manageTab);
  const title = isTimeline ? "Ereignisse" : tabs[manageTab];
  const add = { videos:"Video hinzufügen", timeline:"Video planen", roadmap:"Release planen", news:"News schreiben" };
  const top = header + `<div class="section-title"><h2>${title}</h2>${createButton(manageTab,add[manageTab])}</div>`;
  if (!isVideos) return top + `<ul class="manage ${manageTab === "roadmap" ? "roadmap-manage" : "compact"}">${posts.map(post => {
    const previewUrl = manageTab === "roadmap" && post.image_url ? photo(post.image_url) : "";
    return `<li class="${previewUrl ? "has-thumb" : ""}">
      ${previewUrl ? `<span class="cover"><img src="${escapeText(previewUrl)}" loading="lazy" alt=""></span>` : ""}
      <div><strong>${escapeText(post.title)}</strong><span class="byline">${period(post)}${post.image_path ? " · Vorschaubild" : ""}</span>${tagBadges(post.tag_ids)}</div>
      ${editButton("post", post)}</li>`;
  }).join("") || "Noch keine Einträge."}</ul>`;
  const catOptions = { all: "Alle" };
  if (manageTab === "videos") {
    for (const c of getCategories()) {
      if (catalog.some(v => v.project === c.slug)) catOptions[c.slug] = c.name;
    }
    if (!Object.hasOwn(catOptions, manageCategory)) manageCategory = "all";
  }
  const results = filteredVideos();
  return top + `${isTimeline ? choiceBar({missing:"Datum fehlt (" + missingDates().length + ")", plans:"In Planung", all:"Alle"},videoFilter,"filter","Status")
    : Object.keys(catOptions).length > 2 ? choiceBar(catOptions, manageCategory, "catfilter", "Kategorie filtern") : ""}
    <label class="field">${icon("search")}<input type="search" id="manage-search" value="${escapeText(manageQuery)}"
      aria-label="Videos filtern" placeholder="Titel, Kategorie oder Tag …"></label>
    <p id="manage-count" role="status">${results.length} Treffer</p>
    <div id="manage-results">${manageRows(results)}</div>`;
}

app.addEventListener("input", event => {
  if (event.target.id === "manage-search") {
    manageQuery = event.target.value;
    const results = filteredVideos();
    $("#manage-count").textContent = results.length + " Treffer";
    $("#manage-results").innerHTML = manageRows(results);
  }
  if (event.target.id === "focus-add-search") {
    focusQuery = event.target.value;
    const box = $("#focus-add-results");
    if (box) box.innerHTML = focusAddRows();
  }
});

app.addEventListener("click", event => {
  const control = event.target.closest("button, a");
  if (!control) return;
  const { time, tab, filter, catfilter, focusSlide, focusDevice, jump, roadPreview } = control.dataset;
  if (roadPreview) {
    const post = studio.posts.find(p => p.id === roadPreview);
    const src = post?.image_url ? photo(post.image_url) : "";
    if (!post || !src) return;
    showPanel(post.title, `<div class="road-lightbox">
      <div class="road-lightbox-img"><img src="${escapeText(src)}" alt="${escapeText(post.title)}"></div>
      <div class="byline">${escapeText(period(post))}</div>
      ${post.body ? `<p>${escapeText(post.body)}</p>` : ""}
    </div>`, { wide: true });
    return;
  }
  if (jump) window.addEventListener("hashchange", () => document.getElementById("news-" + jump)?.scrollIntoView(), { once:true });
  if (time) timelineMode = time;
  else if (focusSlide !== undefined) {
    focusPreviewIndex = Number(focusSlide) || 0;
  } else if (focusDevice) {
    focusPreviewDevice = simDevice(focusDevice);
  } else if (catfilter) {
    manageCategory = catfilter;
  } else if (tab || filter) {
    if (tab) {
      manageTab = tab;
      manageCategory = "all";
    }
    videoFilter = filter || (tab === "timeline" ? "missing" : "all");
    manageQuery = "";
  } else return;
  render();
  const key = time ? "time" : tab ? "tab" : filter ? "filter" : catfilter ? "catfilter"
    : focusDevice ? "focus-device" : "focus-slide";
  app.querySelector('[aria-pressed="true"][data-' + key + ']')?.focus({preventScroll:true});
});

function checkFields(name, options, selected = []) {
  return options.map(option => `<label class="tick"><input type="checkbox" name="${name}" value="${escapeText(option.id)}"
    ${selected.includes(option.id) ? "checked" : ""}>${escapeText(option.name)}</label>`).join("");
}
// Im Dashboard gelöschte Tags bleiben angehakt sichtbar, damit Speichern sie nicht still entfernt.
const tagOptions = (selected = []) => [...studio.tags, ...selected
  .filter(id => !studio.tags.some(tag => tag.id === id)).map(id => ({ id, name: "Gelöschter Tag" }))];
function tagsField(row) {
  return `<fieldset><legend>Tags & Sichtbarkeit</legend>
    <div class="checks">${checkFields("tags", tagOptions(row.tag_ids), row.tag_ids) || "Lege zuerst unter „Tags & Gruppen“ einen Tag an."}</div>
    <small>Ohne Tags auch für Konten ohne Gruppe sichtbar. Mit Tags gelten die Gruppenregeln.</small></fieldset>`;
}
const dateFields = (row, plan) => `<div class="date-fields">
  <label>Ereignisdatum<input type="date" name="eventDate" value="${row.event_date || ""}" ${plan ? "required" : ""}></label>
  ${plan && !row.id ? "" : `<label>Release-Datum<input type="date" name="releaseDate" value="${row.release_date || ""}" ${plan ? "disabled" : ""}></label>`}
  </div>${plan ? "" : '<small>Ohne Release-Datum gilt das Hinzufügedatum. Das Ereignisdatum bestimmt die chronologische Reihenfolge.</small>'}`;
function videoMetadata(form, row = {}) {
  const values = {
    event_date: form.elements.eventDate.value || null,
    release_date: form.elements.releaseDate?.value || null,
    tag_ids: new FormData(form).getAll("tags")
  };
  if (row.id && row.tag_ids.length === values.tag_ids.length && row.tag_ids.every(id => values.tag_ids.includes(id))) {
    values.tag_ids = row.tag_ids;
  }
  return values;
}

function groupFields(row) {
  const members = studio.members.map(m => ({ id:m.id, name:m.email +
    (m.status === "approved" ? "" : m.status === "pending" ? " · Ausstehend" : " · Gesperrt") }));
  return `<fieldset><legend>Konten</legend><div class="checks people">${checkFields("people", members, row.member_ids) ||
    "Noch keine weiteren Konten."}</div><small>Die Kontofreigabe bleibt separat erforderlich.</small></fieldset>
    <label>Zugriff<select name="mode"><option value="only">Nur ausgewählte Tags</option>
      <option value="except" ${row.all_except ? "selected" : ""}>Alle außer gesperrten Tags</option></select></label>
    <fieldset data-allow><legend>Erlauben</legend><div class="checks">${checkFields("allow", tagOptions(row.allowed), row.allowed) ||
      "Noch keine Tags."}</div><small>Ohne Auswahl gibt diese Gruppe keine Inhalte frei. Unmarkierte Inhalte sind ausgeschlossen.</small></fieldset>
    <fieldset><legend>Immer sperren</legend><div class="checks">${checkFields("deny", tagOptions(row.denied), row.denied) ||
      "Noch keine Tags."}</div><small>Eine Sperre hat Vorrang, auch bei mehreren Gruppen. „Alle außer“ erlaubt auch neue Tags und Inhalte ohne Tags.</small></fieldset>`;
}
function postFields(kind, row) {
  return `<label>Titel<input name="headline" value="${escapeText(row.title || "")}" maxlength="150" required></label>
    ${kind === "news" ? `<label>Beitragsdatum<input type="date" name="start" value="${row.starts_on || today()}" required></label>
      <small>Der Beitrag ist nach dem Speichern sichtbar.</small>` :
      `<div class="date-fields"><label>Release ab<input type="month" name="start" placeholder="JJJJ-MM" value="${row.starts_on?.slice(0,7) || ""}" required></label>
        <label>Bis (optional)<input type="month" name="end" placeholder="JJJJ-MM" value="${row.ends_on?.slice(0,7) || ""}"></label></div>
        <label>Symbol<select name="symbol">${Object.entries(symbols).map(([id, name]) =>
          `<option value="${id}" ${id === row.symbol ? "selected" : ""}>${name}</option>`).join("")}</select></label>
        <fieldset class="roadmap-art"><legend>Vorschaubild / vorläufiges Thumbnail (optional)</legend>
          <div class="cover roadmap-art-preview" hidden><img alt="Vorschaubild"></div>
          <p class="image-state" data-post-image-state role="status"></p>
          <div class="actions image-actions">
            <button type="button" class="action secondary" data-post-pick>${icon("image")}Bild wählen</button>
            <button type="button" class="action secondary" data-post-clear hidden>Bild entfernen</button>
            <input type="file" name="postFile" accept="image/jpeg,image/png,image/webp" aria-label="Vorschaubild wählen" hidden>
          </div>
          <small>Hängt schräg mit Büroklammer als kleine Mini-Vorschau direkt an der Roadmap-Karte.</small>
        </fieldset>`}
    <label>${kind === "news" ? "Beitrag" : "Beschreibung"}<textarea name="body" rows="6" maxlength="4000" ${kind === "news" ? "required" : ""}>
${escapeText(row.body || "")}</textarea></label>${tagsField(row)}`;
}

// Kategorien erstellen, bearbeiten, umbenennen oder sicher löschen.
function openCategoryEditor(row, { client, applyChange, reassignCategory }) {
  const owner = account;
  const editing = Boolean(row.slug);
  const usedCount = editing ? milestones.filter(v => v.project === row.slug).length : 0;
  const others = studio.categories.filter(c => c.slug !== row.slug);
  const canDelete = editing && others.length > 0;
  showPanel(editing ? "Kategorie bearbeiten" : "Kategorie erstellen", `<form id="studio-form">
    <label>Name<input name="catName" required maxlength="50" value="${escapeText(row.name || "")}" placeholder="z. B. Reisevlogs oder Minecraft"></label>
    ${editing
      ? `<small>URL-Kürzel: <code>#${escapeText(row.slug)}</code> · ${usedCount === 1 ? "1 Video zugeordnet" : usedCount + " Videos zugeordnet"}</small>`
      : `<label>URL-Kürzel (Slug)<input name="slug" required maxlength="50" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="z. B. reisevlogs" autocomplete="off"></label>
         <small>Kleinbuchstaben, Zahlen und Bindestriche. Wird automatisch aus dem Namen erzeugt.</small>`}
    <label>Rubrik<select name="parentGroup">
      <option value="vlogs" ${row.parent_group === "vlogs" ? "selected" : ""}>Vlogs (erscheint als Filter unter Vlogs)</option>
      <option value="gaming" ${!row.parent_group || row.parent_group === "gaming" ? "selected" : ""}>Gaming (erscheint als Filter unter Gaming)</option>
      <option value="custom" ${row.parent_group === "custom" ? "selected" : ""}>Eigene Rubrik (eigenständig)</option>
    </select></label>
    <label class="tick"><input type="checkbox" name="inNav" ${row.in_nav ? "checked" : ""}>Oben im Hauptmenü anzeigen</label>
    ${canDelete && usedCount > 0 ? `<fieldset><legend>Falls diese Kategorie gelöscht wird</legend>
      <label>Vorhandene Videos verschieben nach<select name="reassignTo">${others.map(c =>
        `<option value="${escapeText(c.slug)}">${escapeText(c.name)}</option>`).join("")}</select></label>
    </fieldset>` : ""}
    <div role="alert"></div>
    <div class="editor-buttons">
      <button class="action primary" type="submit">Speichern</button>
      ${canDelete ? '<button class="remove" type="button">Kategorie löschen</button>' : ""}
    </div>
  </form>`);
  const form = $("#studio-form");
  const { catName, slug, parentGroup, inNav, reassignTo } = form.elements;
  const error = form.querySelector('[role="alert"]');
  if (!editing && slug) {
    let customSlug = false;
    slug.oninput = () => { customSlug = Boolean(slug.value.trim()); };
    catName.oninput = () => { if (!customSlug) slug.value = slugifyCategory(catName.value); };
  }
  async function run(remove) {
    if (owner !== account || !owner?.is_admin || form.ariaBusy === "true") return;
    if (remove) {
      const msg = usedCount > 0
        ? `Kategorie „${row.name}“ löschen? Die ${usedCount} Videos werden vorher in „${categoryLabel(reassignTo.value)}“ verschoben.`
        : `Kategorie „${row.name}“ wirklich löschen?`;
      if (!confirm(msg)) return;
    }
    const buttons = form.querySelectorAll("button");
    error.textContent = "";
    try {
      form.ariaBusy = "true";
      buttons.forEach(b => b.disabled = true);
      if (remove) {
        if (usedCount > 0) await reassignCategory(row.slug, reassignTo.value);
        if (owner !== account) return;
        const res = await client.from("categories").delete().eq("slug", row.slug).select().single();
        if (res.error) throw new Error("Kategorie konnte nicht gelöscht werden.");
        if (owner !== account) return;
        if (form.isConnected) panel.close();
        applyChange("categories", res.data, true);
        notify("Kategorie gelöscht");
        return;
      }
      const name = catName.value.trim();
      const targetSlug = editing ? row.slug : slugifyCategory(slug.value || name);
      if (!name) throw new Error("Bitte gib einen Namen ein.");
      if (!targetSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(targetSlug)) {
        throw new Error("Bitte wähle ein gültiges URL-Kürzel (nur Kleinbuchstaben, Zahlen und Bindestriche).");
      }
      const reserved = ["startseite", "alle", "timeline", "roadmap", "news", "liste", "verwalten", "sammlungen", "faq"];
      if (!editing && reserved.includes(targetSlug)) {
        throw new Error("Dieses Kürzel ist für eine Seite der Website reserviert.");
      }
      const nextOrder = editing ? row.sort_order : Math.max(-1, ...studio.categories.map(c => Number(c.sort_order) || 0)) + 1;
      const payload = { name, parent_group: parentGroup.value, in_nav: inNav.checked, sort_order: nextOrder };
      if (!editing) payload.slug = targetSlug;
      const query = editing
        ? client.from("categories").update(payload).eq("slug", row.slug)
        : client.from("categories").insert(payload);
      const res = await query.select().single();
      if (res.error) {
        throw new Error(res.error.code === "23505"
          ? "Dieser Name oder dieses URL-Kürzel ist bereits vergeben."
          : "Speichern fehlgeschlagen. Prüfe deine Eingaben.");
      }
      if (owner !== account) return;
      if (form.isConnected) panel.close();
      applyChange("categories", res.data, false);
      notify(editing ? "Kategorie aktualisiert" : "Kategorie erstellt");
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      form.ariaBusy = "false";
      buttons.forEach(b => b.disabled = false);
    }
  }
  form.onsubmit = event => { event.preventDefault(); run(false); };
  if (canDelete) form.querySelector(".remove").onclick = () => run(true);
}

// Startseiten-Zeilen konfigurieren (welche Zeile Gaming, Vlogs, Sammlungen, eigene Kategorien usw. zeigt).
function openHomeRowEditor(row, { client, applyChange }) {
  const owner = account;
  const editing = Boolean(row.id);
  const sourceTypes = {
    latest: "Neu hinzugefügt (alle Videos)",
    group: "Rubrik (Vlogs oder Gaming)",
    category: "Einzelne Kategorie",
    collections: "Sammlungen",
    news: "News-Beiträge",
    tag: "Videos mit bestimmtem Tag",
  };
  showPanel(editing ? "Startseiten-Zeile bearbeiten" : "Startseiten-Zeile hinzufügen", `<form id="studio-form">
    <label>Inhalt dieser Zeile<select name="sourceType">${Object.entries(sourceTypes).map(([id, label]) =>
      `<option value="${id}" ${(row.source_type || "category") === id ? "selected" : ""}>${label}</option>`).join("")}</select></label>
    <label data-source-value>Auswahl<select name="sourceValue"></select></label>
    <label>Überschrift der Zeile<input name="rowTitle" required maxlength="80" value="${escapeText(row.title || "")}" placeholder="z. B. Gaming, Vlogs oder ClassCraft"></label>
    <label>Maximale Einträge<input name="maxItems" type="number" min="1" max="20" value="${row.max_items || 5}" required></label>
    <label class="tick"><input type="checkbox" name="visible" ${row.visible !== false ? "checked" : ""}>Auf der Startseite anzeigen</label>
    <div role="alert"></div>
    <div class="editor-buttons">
      <button class="action primary" type="submit">Speichern</button>
      ${editing ? '<button class="remove" type="button">Zeile löschen</button>' : ""}
    </div>
  </form>`);
  const form = $("#studio-form");
  const { sourceType, sourceValue, rowTitle, maxItems, visible } = form.elements;
  const valueWrap = form.querySelector("[data-source-value]");
  const error = form.querySelector('[role="alert"]');
  let touchedTitle = editing;
  rowTitle.oninput = () => { touchedTitle = Boolean(rowTitle.value.trim()); };

  function syncValueOptions(initialValue = null) {
    const type = sourceType.value;
    let opts = [];
    if (type === "group") {
      opts = [["vlogs", labels.vlogs || "Vlogs"], ["gaming", labels.gaming || "Gaming"]];
    } else if (type === "category") {
      opts = getCategories().map(c => [c.slug, c.name]);
    } else if (type === "collections") {
      opts = [["", "Alle Sammlungen"], ...getCategories().map(c => [c.slug, "Nur Kategorie: " + c.name])];
    } else if (type === "tag") {
      opts = studio.tags.map(t => [t.id, t.name]);
    }
    valueWrap.hidden = opts.length === 0;
    sourceValue.innerHTML = opts.map(([val, label]) =>
      `<option value="${escapeText(val)}">${escapeText(label)}</option>`).join("");
    if (initialValue !== null && opts.some(([v]) => v === initialValue)) {
      sourceValue.value = initialValue;
    }
    if (!touchedTitle) {
      const defaults = { latest: "Neu hinzugefügt", collections: "Sammlungen", news: "News" };
      if (defaults[type]) rowTitle.value = defaults[type];
      else if (opts.length) rowTitle.value = opts.find(([v]) => v === sourceValue.value)?.[1]?.replace(/^Nur Kategorie: /, "") || "";
    }
  }
  sourceType.onchange = () => syncValueOptions(null);
  sourceValue.onchange = () => {
    if (!touchedTitle) {
      const sel = sourceValue.selectedOptions[0];
      if (sel) rowTitle.value = sel.textContent.replace(/^Nur Kategorie: /, "");
    }
  };
  syncValueOptions(row.source_value ?? "");

  async function run(remove) {
    if (owner !== account || !owner?.is_admin || form.ariaBusy === "true") return;
    if (remove && !confirm(`Zeile „${row.title}“ von der Startseite entfernen?`)) return;
    const buttons = form.querySelectorAll("button");
    error.textContent = "";
    try {
      form.ariaBusy = "true";
      buttons.forEach(b => b.disabled = true);
      if (remove) {
        const res = await client.from("home_rows").delete().eq("id", row.id).select().single();
        if (res.error) throw new Error("Zeile konnte nicht gelöscht werden.");
        if (owner !== account) return;
        if (form.isConnected) panel.close();
        applyChange("home_rows", res.data, true);
        notify("Zeile gelöscht");
        return;
      }
      const title = rowTitle.value.trim();
      if (!title) throw new Error("Bitte gib eine Überschrift ein.");
      if (sourceType.value === "tag" && !sourceValue.value) throw new Error("Bitte erstelle zuerst einen Tag.");
      const nextPos = editing ? row.position : Math.max(-1, ...studio.homeRows.map(r => Number(r.position) || 0)) + 1;
      const payload = {
        title,
        source_type: sourceType.value,
        source_value: valueWrap.hidden ? "" : sourceValue.value,
        max_items: Math.max(1, Math.min(20, Number(maxItems.value) || 5)),
        visible: visible.checked,
        position: nextPos,
      };
      const query = editing
        ? client.from("home_rows").update(payload).eq("id", row.id)
        : client.from("home_rows").insert(payload);
      const res = await query.select().single();
      if (res.error) throw new Error("Speichern fehlgeschlagen. Prüfe deine Eingaben.");
      if (owner !== account) return;
      if (form.isConnected) panel.close();
      applyChange("home_rows", res.data, false);
      notify(editing ? "Zeile aktualisiert" : "Zeile hinzugefügt");
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      form.ariaBusy = "false";
      buttons.forEach(b => b.disabled = false);
    }
  }
  form.onsubmit = event => { event.preventDefault(); run(false); };
  if (editing) form.querySelector(".remove").onclick = () => run(true);
}

// Die Formulare für Gruppen, Beiträge und Platzhalter teilen sich den Speicherablauf.
function openEditor(type, row, { client, videoFields, youtubeId, applyChange, reassignCategory }) {
  if (type === "category") return openCategoryEditor(row, { client, applyChange, reassignCategory });
  if (type === "home-row") return openHomeRowEditor(row, { client, applyChange });
  const owner = account;
  const config = {
    group: ["Gruppe", "audience_groups"], tag: ["Tag", "video_tags"],
    timeline: ["Geplantes Video", "videos"], roadmap: ["Roadmap-Eintrag", "posts"], news: ["News-Beitrag", "posts"]
  };
  const [title, table] = config[type];
  let fields;
  if (table === "posts") fields = postFields(type, row);
  else if (type === "timeline") fields = `${row.id ? `<label>YouTube-Link zum Veröffentlichen
    <input name="link" placeholder="Leer lassen, solange das Video geplant ist"></label>
    <small>Mit Link wird das Video sofort abspielbar. Der Link bleibt anschließend fest.</small>` : ""}
    ${videoFields(row, true)}`;
  else fields = `<label>Name<input name="label" required maxlength="50" value="${escapeText(row.name || "")}"></label>
    ${type === "group" ? groupFields(row) : ""}`;
  const removable = row.id && type !== "tag";
  showPanel(title + (row.id ? " bearbeiten" : " erstellen"), `<form id="studio-form">
    ${fields}<div role="alert"></div><div class="editor-buttons">
    <button class="action primary" type="submit">Speichern</button>
    ${removable ? '<button class="remove" type="button">Löschen</button>' : ""}</div></form>`);
  const form = $("#studio-form");
  const controls = form.elements;
  const error = form.querySelector('[role="alert"]');
  if (type === "group") {
    controls.mode.onchange = () => form.querySelector("[data-allow]").hidden = controls.mode.value === "except";
    controls.mode.onchange();
  }
  if (type === "timeline" && row.id) {
    controls.link.oninput = () => {
      const disabled = !controls.link.value.trim();
      controls.releaseDate.disabled = disabled;
      controls.releaseDate.value = disabled ? "" : controls.releaseDate.value || today();
    };
  }
  let pickedPostArt = null;
  let pickedPostArtUrl = "";
  let clearPostArt = false;
  if (type === "roadmap") {
    const fileInput = controls.postFile;
    const previewWrap = form.querySelector(".roadmap-art-preview");
    const previewImg = previewWrap.querySelector("img");
    const artState = form.querySelector("[data-post-image-state]");
    const pickBtn = form.querySelector("[data-post-pick]");
    const clearBtn = form.querySelector("[data-post-clear]");
    function drawPostArt() {
      const src = pickedPostArtUrl || (!clearPostArt && row.image_url ? photo(row.image_url) : "");
      previewWrap.hidden = !src;
      if (src) previewImg.src = src;
      const hasImage = Boolean(pickedPostArt || (!clearPostArt && row.image_path));
      clearBtn.hidden = !hasImage;
      artState.textContent = pickedPostArt
        ? "Neues Vorschaubild. Es wird erst beim Speichern übernommen."
        : !clearPostArt && row.image_path
          ? (row.image_url ? "Eigenes Vorschaubild" : "Das Vorschaubild ist gerade nicht abrufbar.")
          : clearPostArt && row.image_path
            ? "Das Vorschaubild wird beim Speichern entfernt."
            : "Noch kein Vorschaubild ausgewählt.";
    }
    pickBtn.onclick = () => fileInput.click();
    clearBtn.onclick = () => {
      URL.revokeObjectURL(pickedPostArtUrl);
      pickedPostArt = null;
      pickedPostArtUrl = "";
      clearPostArt = true;
      error.textContent = "";
      drawPostArt();
      pickBtn.focus();
    };
    fileInput.onchange = async () => {
      const source = fileInput.files[0];
      if (!source) return;
      error.textContent = "";
      const buttons = form.querySelectorAll("button");
      form.ariaBusy = "true";
      buttons.forEach(b => b.disabled = true);
      try {
        const blob = await window.vibesStudioHost.prepareImage(source);
        if (form.isConnected && panel.open) {
          URL.revokeObjectURL(pickedPostArtUrl);
          pickedPostArt = blob;
          pickedPostArtUrl = URL.createObjectURL(blob);
          clearPostArt = false;
          drawPostArt();
        }
      } catch (failure) {
        error.textContent = failure.message;
      } finally {
        fileInput.value = "";
        form.ariaBusy = "false";
        buttons.forEach(b => b.disabled = false);
      }
    };
    panel.addEventListener("close", () => URL.revokeObjectURL(pickedPostArtUrl), { once: true });
    drawPostArt();
  }
  function values() {
    const data = new FormData(form);
    if (type === "timeline") {
      const youtube_id = youtubeId(data.get("link") || "");
      if (data.get("link")?.trim() && !youtube_id) throw new Error("Bitte prüfe den YouTube-Link.");
      return { title:data.get("videoTitle").trim(), description:data.get("description").trim(), project:data.get("project"),
        youtube_id, ...videoMetadata(form, row) };
    }
    if (table === "posts") {
      const month = type === "roadmap";
      const starts_on = data.get("start") + (month ? "-01" : "");
      const ends_on = data.get("end") ? data.get("end") + "-01" : null;
      if (ends_on && ends_on < starts_on) throw new Error("Das Ende liegt vor dem Beginn.");
      const body = data.get("body").trim();
      if (!month && !body) throw new Error("Bitte schreibe einen Beitrag.");
      return { kind:type, title:data.get("headline").trim(), body, starts_on, ends_on,
        symbol:data.get("symbol") || "star", tag_ids:data.getAll("tags") };
    }
    const name = data.get("label").trim();
    if (type === "tag") return { name };
    const all_except = data.get("mode") === "except";
    const allowed = all_except ? [] : data.getAll("allow");
    const denied = data.getAll("deny");
    if (allowed.some(id => denied.includes(id))) throw new Error("Derselbe Tag ist erlaubt und gesperrt.");
    return { name, member_ids:data.getAll("people"), all_except, allowed, denied };
  }
  async function save(remove) {
    if (owner !== account || !owner?.is_admin || form.ariaBusy === "true") return;
    if (remove && !confirm(title + " wirklich löschen?" + (type === "group" ?
      " Die Zugriffsrechte der Mitglieder werden neu berechnet. Ohne Gruppe sehen sie Inhalte ohne Tags." : ""))) return;
    const buttons = form.querySelectorAll("button");
    error.textContent = "";
    let uploadedPostPath = null;
    try {
      const payload = remove ? null : values();
      if (payload && !(payload.title || payload.name)) throw new Error("Bitte gib einen Namen oder Titel ein.");
      if (type === "roadmap" && !remove && clearPostArt && row.image_path) {
        payload.image_path = null;
      }
      form.ariaBusy = "true";
      buttons.forEach(b => b.disabled = true);
      const query = client.from(table);
      let mutation = remove ? query.delete() : row.id ? query.update(payload) : query.insert(payload);
      if (row.id) mutation = mutation.eq("id", row.id);
      if (row.id && type === "timeline") mutation = mutation.is("youtube_id", null);
      // Keine zwischenzeitlich geänderten Einschränkungen überschreiben.
      if (row.id && row.tag_ids) mutation = mutation.eq("tag_ids", "{" + row.tag_ids.join(",") + "}");
      if (row.id && type === "group") {
        mutation = mutation.eq("all_except", row.all_except);
        for (const key of ["member_ids", "allowed", "denied"]) {
          mutation = mutation.eq(key, "{" + row[key].join(",") + "}");
        }
      }
      let result = await mutation.select().single();
      if (result.error) {
        const code = result.error.code;
        throw new Error(code === "23505" ? "Dieser Name oder YouTube-Link ist schon vergeben." :
          code === "PGRST116" ? "Der Eintrag hat sich geändert. Bitte lade neu." :
          ["PGRST204", "42703"].includes(code) ? "Bitte zuerst das aktualisierte supabase/studio.sql im Supabase SQL Editor ausführen." :
          "Speichern fehlgeschlagen. Prüfe deine Eingaben und die Verbindung.");
      }
      let savedRow = result.data;
      if (type === "roadmap") {
        if (remove) {
          if (savedRow.image_path) window.vibesStudioHost?.removeImage?.(savedRow.image_path);
        } else if (pickedPostArt) {
          const ext = pickedPostArt.type === "image/webp" ? "webp" : "jpg";
          const path = `posts/${savedRow.id}/${crypto.randomUUID()}.${ext}`;
          const upload = await window.vibesStudioHost.images().upload(path, pickedPostArt, {
            contentType: pickedPostArt.type, cacheControl: "3600",
          });
          if (upload.error) {
            const st = Number(upload.error.statusCode || upload.error.status);
            throw new Error([400, 403, 404].includes(st)
              ? "Bildupload abgelehnt. Bitte zuerst das aktualisierte supabase/studio.sql im SQL Editor ausführen."
              : "Bildupload fehlgeschlagen. Prüfe deine Verbindung.");
          }
          uploadedPostPath = path;
          const imgUpdate = await client.from("posts").update({ image_path: path }).eq("id", savedRow.id).select().single();
          if (imgUpdate.error) {
            if (imgUpdate.error.code) window.vibesStudioHost?.removeImage?.(path);
            throw new Error(["PGRST204", "42703"].includes(imgUpdate.error.code)
              ? "Bitte zuerst das aktualisierte supabase/studio.sql im Supabase SQL Editor ausführen."
              : "Vorschaubild konnte nicht verknüpft werden.");
          }
          if (row.image_path && row.image_path !== path) window.vibesStudioHost?.removeImage?.(row.image_path);
          uploadedPostPath = null;
          savedRow = imgUpdate.data;
          const signed = await window.vibesStudioHost.signUrls([path]).catch(() => new Map());
          savedRow.image_url = signed.get(path) || "";
        } else if (clearPostArt && row.image_path) {
          window.vibesStudioHost?.removeImage?.(row.image_path);
          savedRow.image_url = "";
        } else if (savedRow.image_path && savedRow.image_path === row.image_path) {
          savedRow.image_url = row.image_url;
        }
      }
      if (owner !== account) return;
      if (form.isConnected) panel.close();
      applyChange(table, savedRow, remove);
      notify(remove ? "Eintrag gelöscht" : "Gespeichert");
    } catch (failure) {
      if (uploadedPostPath) window.vibesStudioHost?.removeImage?.(uploadedPostPath);
      error.textContent = failure.message;
    } finally {
      form.ariaBusy = "false";
      buttons.forEach(b => b.disabled = false);
    }
  }
  form.onsubmit = event => { event.preventDefault(); save(false); };
  if (removable) form.querySelector(".remove").onclick = () => save(true);
}
