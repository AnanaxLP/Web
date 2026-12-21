// Kompatibilität für ältere Smart-TV-Browser (z. B. LG webOS / älteres Chromium).
if (!Object.hasOwn) {
  Object.hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
}
if (!Array.prototype.at) {
  Array.prototype.at = function (index) {
    const i = Math.trunc(index) || 0;
    return this[i < 0 ? this.length + i : i];
  };
}
if (!String.prototype.replaceAll) {
  String.prototype.replaceAll = function (search, replacement) {
    return this.split(search).join(replacement);
  };
}
if (typeof Element !== "undefined" && !Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...nodes) {
    while (this.firstChild) this.removeChild(this.firstChild);
    this.append(...nodes);
  };
}
if (typeof crypto !== "undefined" && !crypto.randomUUID && crypto.getRandomValues) {
  crypto.randomUUID = () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  };
}

const $ = selector => document.querySelector(selector);
const app = $("#app");
const panel = $("#panel");
const detail = $("#detail");

const icons = {
  search: '<circle cx="10.8" cy="10.8" r="7.6"/><path d="m16.5 16.5 5 5"/>',
  bell: '<path d="M5.2 10a6.8 6.8 0 1 1 13.6 0c0 4 2.2 5 2.2 7H3c0-2 2.2-3 2.2-7M10 20a2.3 2.3 0 0 0 4 0M12 2v1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 4c0-1.6 1.6-2.3 3-1.5l13 8q2 1.5 0 3l-13 8C6.6 22.3 5 21.6 5 20Z"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
  bookmark: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  edit: '<path d="m4 20 1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L9 19zM14 6l4 4"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/><path d="M19 3v4m2-2h-4"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="m3 3 18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.3M6.6 6.6C4 8.3 2 12 2 12s3.5 7 10 7a10.2 10.2 0 0 0 4.7-1.1"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>',
  monitor: '<rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.8 18.3h2.4"/>',
  move: '<path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14"/>',
  volumeOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/>',
  volumeOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="m22 9-6 6m0-6 6 6"/>',
};

function icon(name) {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ""}</svg>`;
}

document.querySelectorAll("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));

// Standard-Kategorien und Startseiten-Zeilen (werden bei aktivem Editor durch Supabase ersetzt).
const defaultCategories = [
  { slug: "vlogs", name: "Vlogs", parent_group: "vlogs", sort_order: 0, in_nav: true },
  { slug: "huettenparty", name: "HüttenParty", parent_group: "vlogs", sort_order: 1, in_nav: false },
  { slug: "gaming", name: "Gaming", parent_group: "gaming", sort_order: 2, in_nav: true },
  { slug: "classcraft-3", name: "ClassCraft 3", parent_group: "gaming", sort_order: 3, in_nav: false },
  { slug: "classcraft-2", name: "ClassCraft 2", parent_group: "gaming", sort_order: 4, in_nav: false },
  { slug: "manhunt", name: "ManHunt", parent_group: "gaming", sort_order: 5, in_nav: false },
  { slug: "the-finals", name: "The Finals", parent_group: "gaming", sort_order: 6, in_nav: false },
];

const defaultHomeRows = [
  { id: "row-latest", title: "Neu hinzugefügt", source_type: "latest", source_value: "", position: 0, visible: true, max_items: 5 },
  { id: "row-vlogs", title: "Vlogs", source_type: "group", source_value: "vlogs", position: 1, visible: true, max_items: 5 },
  { id: "row-gaming", title: "Gaming", source_type: "group", source_value: "gaming", position: 2, visible: true, max_items: 5 },
  { id: "row-collections", title: "Sammlungen", source_type: "collections", source_value: "", position: 3, visible: true, max_items: 5 },
  { id: "row-news", title: "News", source_type: "news", source_value: "", position: 4, visible: true, max_items: 3 },
];

const coreLabels = {
  startseite: "Startseite", alle: "Alle Videos", vlogs: "Vlogs", gaming: "Gaming",
  sammlungen: "Sammlungen", timeline: "Timeline", liste: "Meine Liste",
  verwalten: "Verwaltung", news: "News", roadmap: "Roadmap", faq: "FAQ",
};

let categories = defaultCategories.map(c => ({ ...c }));
let homeRows = defaultHomeRows.map(r => ({ ...r }));
const labels = { ...coreLabels, ...series };

const getCategories = () => categories;
const getHomeRows = () => homeRows;
const categoryBySlug = slug => categories.find(c => c.slug === slug) || null;
const categoryLabel = slug => series[slug] || labels[slug] || slug;

function categoryGroup(slug) {
  const found = categoryBySlug(slug);
  if (found) return found.parent_group;
  if (["vlogs", "huettenparty"].includes(slug)) return "vlogs";
  return "gaming";
}

function setCategories(list) {
  const source = Array.isArray(list) && list.length ? list : defaultCategories;
  categories = [...source].map(c => ({
    slug: c.slug,
    name: c.name,
    parent_group: c.parent_group || (["vlogs", "huettenparty"].includes(c.slug) ? "vlogs" : "gaming"),
    sort_order: Number(c.sort_order) || 0,
    in_nav: Boolean(c.in_nav),
  })).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "de"));

  for (const key of Object.keys(series)) delete series[key];
  for (const key of Object.keys(labels)) delete labels[key];
  Object.assign(labels, coreLabels);
  for (const cat of categories) {
    series[cat.slug] = cat.name;
    labels[cat.slug] = cat.name;
  }
  renderNav();
}

function setHomeRows(list) {
  const source = Array.isArray(list) ? list : defaultHomeRows; // Leer heißt, dass alle Zeilen ausgeblendet sind.
  homeRows = [...source].map((row, index) => ({
    id: row.id,
    title: row.title,
    source_type: row.source_type,
    source_value: row.source_value || "",
    position: Number.isFinite(Number(row.position)) ? Number(row.position) : index,
    visible: row.visible !== false,
    max_items: Math.max(1, Math.min(20, Number(row.max_items) || 5)),
  })).sort((a, b) => a.position - b.position);
}

// Schrift- und Design-Presets für „Im Fokus“.
const HERO_TITLE_STYLES = {
  classic: { label: "Kino-Standard", desc: "Groß & kräftig" },
  compact: { label: "Kompakt", desc: "Für längere Titel" },
  script: { label: "Handschrift", desc: "Caveat komplett" },
  poster: { label: "Filmplakat", desc: "Großbuchstaben" },
  editorial: { label: "Editorial", desc: "Edle Serife" },
  gaming: { label: "Gaming", desc: "Schräg & kraftvoll" },
  minimal: { label: "Minimal", desc: "Schlank & modern" },
};

const HERO_ACCENT_PRESETS = {
  none: { label: "Kein Akzent", desc: "Schlicht" },
  schweden: { label: "Schweden Vlog", desc: "Handschrift + Schwung" },
  "script-clean": { label: "Handschrift", desc: "Leicht schräg" },
  marker: { label: "Marker", desc: "Pinsel-Highlight" },
  neon: { label: "Kino-Neon", desc: "Leuchtender Schein" },
  outline: { label: "Umriss", desc: "Kontur-Schrift" },
  badge: { label: "Sticker", desc: "Kräftiges Label" },
  "serif-italic": { label: "Editorial", desc: "Kursive Serife" },
  gradient: { label: "Verlauf", desc: "Goldener Glanz" },
};

const HERO_SIZES = { sm: "Klein", md: "Normal", lg: "Groß", xl: "Extra Groß" };
const HERO_COLORS = ["#ffce25", "#ffffff", "#67d4ff", "#ff6b7a", "#5ee6b8", "#c094ff", "#ff9f43"];
const HERO_POSITIONS = {
  "76% 24%": "Standard",
  "50% 50%": "Mitte",
  "50% 18%": "Oben",
  "50% 82%": "Unten",
  "22% 35%": "Links",
  "82% 35%": "Rechts",
};

// Handy-Layout: Auf Hochformat zählt vor allem die horizontale Position (das 16:9-Bild füllt die Höhe).
const HERO_MOBILE_POSITIONS = {
  "50% 25%": "Mitte",
  "15% 30%": "Links",
  "32% 30%": "Halb links",
  "68% 30%": "Halb rechts",
  "85% 30%": "Rechts",
};
const HERO_MOBILE_MODES = {
  cover: { label: "Vollbild", desc: "Bildfüllend mit eigenem Ausschnitt & Zoom" },
  framed: { label: "Komplettes 16:9-Bild", desc: "Nichts wird abgeschnitten – ideal bei Text am Rand" },
};
const HERO_SCRIMS = { soft: "Dezent", normal: "Normal", strong: "Stark" };
const HERO_DEFAULT_POS = "76% 24%";
const HERO_DEFAULT_POS_M = "50% 25%";
const HERO_ZOOM_MAX = 1.8;

const safeHexColor = color => /^#[0-9a-fA-F]{6}$/.test(color || "") ? color : "#ffce25";
const clampHeroPct = value => Math.min(100, Math.max(0, Math.round(value)));
// „X% Y%“ mit Werten von 0 bis 100. Alles andere ergibt null, damit nie fremdes CSS ins style-Attribut gelangt.
function parseHeroPos(pos) {
  const match = /^(\d{1,3}(?:\.\d{1,2})?)%\s+(\d{1,3}(?:\.\d{1,2})?)%$/.exec(typeof pos === "string" ? pos.trim() : "");
  return match ? [clampHeroPct(Number(match[1])), clampHeroPct(Number(match[2]))] : null;
}
const formatHeroPos = ([x, y]) => `${x}% ${y}%`;
const safeHeroPosition = (pos, fallback = HERO_DEFAULT_POS) => {
  const parsed = parseHeroPos(pos);
  return parsed ? formatHeroPos(parsed) : fallback;
};
const safeHeroZoom = value => {
  const zoom = Number(value);
  return Number.isFinite(zoom) ? Math.round(Math.min(HERO_ZOOM_MAX, Math.max(1, zoom)) * 100) / 100 : 1;
};
// Steuerzeichen würden im JSON mehrfach so lang (\u0001) und haben in Titeln nichts verloren.
const cleanHeroText = (value, max) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";

// Rückwärtskompatibel: Alte Einträge ohne Layout-Felder bekommen sichere Standardwerte.
function normalizeHeroLayout(input) {
  return {
    desktopZoom: safeHeroZoom(input.desktopZoom),
    mobileMode: Object.hasOwn(HERO_MOBILE_MODES, input.mobileMode) ? input.mobileMode : "cover",
    mobilePos: safeHeroPosition(input.mobilePos, HERO_DEFAULT_POS_M),
    mobileZoom: safeHeroZoom(input.mobileZoom),
    mobileScrim: Object.hasOwn(HERO_SCRIMS, input.mobileScrim) ? input.mobileScrim : "normal",
  };
}

function normalizeHeroStyle(raw, video = null) {
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const isDemoSchweden = video?.id === "schweden" && !Object.keys(input).length;
  if (isDemoSchweden) {
    return {
      title: "", eyebrow: "", title_style: "classic", size: "md",
      accent_text: "Vlog", accent_preset: "schweden", color: "#ffce25",
      ...normalizeHeroLayout(input),
    };
  }
  const hasCustom = Object.keys(input).length > 0;
  const fallbackTitleStyle = !hasCustom && (video?.youtube || slide > 0) ? "compact" : "classic";
  return {
    title: cleanHeroText(input.title, 150),
    eyebrow: cleanHeroText(input.eyebrow, 40),
    title_style: Object.hasOwn(HERO_TITLE_STYLES, input.title_style) ? input.title_style : fallbackTitleStyle,
    size: Object.hasOwn(HERO_SIZES, input.size) ? input.size : "md",
    accent_text: cleanHeroText(input.accent_text, 60),
    accent_preset: Object.hasOwn(HERO_ACCENT_PRESETS, input.accent_preset) ? input.accent_preset : "none",
    color: safeHexColor(input.color),
    ...normalizeHeroLayout(input),
  };
}

// CSS-Variablen für PC (-d) und Handy (-m). style.css wählt je nach Bildschirmbreite die passenden Werte.
// Alle Werte stammen aus parseHeroPos/safeHeroZoom und sind reine Zahlen.
function heroLayoutVarMap(style, desktopPos) {
  const [dx, dy] = parseHeroPos(desktopPos) || [76, 24];
  const [mx, my] = parseHeroPos(style.mobilePos) || [50, 25];
  return {
    "--hero-x-d": dx + "%", "--hero-y-d": dy + "%", "--hero-zoom-d": String(safeHeroZoom(style.desktopZoom)),
    "--hero-x-m": mx + "%", "--hero-y-m": my + "%", "--hero-zoom-m": String(safeHeroZoom(style.mobileZoom)),
  };
}
const heroLayoutVars = (style, desktopPos) =>
  Object.entries(heroLayoutVarMap(style, desktopPos)).map(([name, value]) => `${name}:${value}`).join(";");

// Klassen für den Hero-Container (#hero bzw. die Vorschau): Handy-Modus und Abdunklung.
const heroSectionClasses = style =>
  `hero-m-${Object.hasOwn(HERO_MOBILE_MODES, style.mobileMode) ? style.mobileMode : "cover"} ` +
  `hero-scrim-${Object.hasOwn(HERO_SCRIMS, style.mobileScrim) ? style.mobileScrim : "normal"}`;

function applyHeroSectionClasses(element, style) {
  for (const mode of Object.keys(HERO_MOBILE_MODES)) element.classList.toggle("hero-m-" + mode, style.mobileMode === mode);
  for (const scrim of Object.keys(HERO_SCRIMS)) element.classList.toggle("hero-scrim-" + scrim, style.mobileScrim === scrim);
}

function renderHeroTitleHtml(displayTitle, style) {
  const text = displayTitle || "";
  const preset = style.accent_preset;
  const accent = style.accent_text;
  if (!preset || preset === "none" || !accent) return escapeText(text);
  if (accent === "__ALL__") {
    return `<em class="hero-accent accent-${preset}">${escapeText(text)}</em>`;
  }
  const lower = text.toLowerCase();
  const needle = accent.toLowerCase();
  const idx = lower.indexOf(needle);
  if (idx === -1) return escapeText(text);
  const before = text.slice(0, idx);
  const matched = text.slice(idx, idx + accent.length);
  const after = text.slice(idx + accent.length);
  return `${escapeText(before)}<em class="hero-accent accent-${preset}">${escapeText(matched)}</em>${escapeText(after)}`;
}

let catalog = examples;
let milestones = exampleMilestones;
const byId = id => catalog.find(video => video.id === id);
const withoutHd = new Set(); // Videos, für die YouTube kein HD-Bild hat
const thumbnail = id => `https://i.ytimg.com/vi/${id}/${withoutHd.has(id) ? "hqdefault" : "hq720"}.jpg`;
// Nur https- und blob-Adressen, YouTube-Bilder und einfache Dateinamen aus assets/ sind erlaubt.
const photo = name => !name ? "" : /^(https:\/\/|blob:)/.test(name) ? name :
  name.startsWith("yt:") ? thumbnail(name.slice(3)) : /^[a-z0-9-]+$/.test(name) ? `assets/${name}.webp` : "";
const rowCover = row => row.thumbnail_url || "yt:" + row.youtube_id;
const year = video => video.year || (video.date ? video.date.slice(0, 4) : "");
const gaming = video => categoryGroup(video.project) === "gaming";
const isVlog = video => categoryGroup(video.project) === "vlogs";
const demoHighlights = ["schweden", "kochen", "seefeld", "turnier"].map(byId);
const demoLatest = ["weihnachten", "kochen", "eichstaett", "turnier", "seefeld"].map(byId);
let highlights = demoHighlights;
let latest = demoLatest;
const escapeText = text => String(text ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// Ist ein eigenes Bild nicht abrufbar, erscheint wieder das YouTube-Bild.
function coverImage(video, attributes = "") {
  const fallback = video.cover?.startsWith("https:") && video.youtube
    ? `data-fallback="${escapeText(thumbnail(video.youtube))}"` : "";
  return `<img src="${escapeText(photo(video.cover))}" ${fallback} ${attributes} alt="">`;
}

// Für „Im Fokus“ darf ein separates Coverart gesetzt sein, ohne das Thumbnail zu verändern.
// Position und Zoom kommen als CSS-Variablen ins style-Attribut (PC und Handy getrennt, siehe heroLayoutVars).
function heroBackdropImage(video, attributes = "", overrideSrc = null, positionOverride = null, styleOverride = null) {
  const custom = overrideSrc || video.heroCover;
  const src = custom ? photo(custom) : photo(video.cover);
  const fallbackTarget = custom ? photo(video.cover)
    : video.cover?.startsWith("https:") && video.youtube ? thumbnail(video.youtube) : "";
  const fallback = fallbackTarget && fallbackTarget !== src ? `data-fallback="${escapeText(fallbackTarget)}"` : "";
  const pos = safeHeroPosition(positionOverride || video.heroPosition);
  const style = styleOverride || normalizeHeroStyle(video.heroStyle, video);
  return `<img src="${escapeText(src)}" ${fallback} style="${heroLayoutVars(style, pos)}" ${attributes} alt="">`;
}

document.addEventListener("error", ({ target }) => {
  const fallback = target.dataset?.fallback;
  if (!fallback) return;
  delete target.dataset.fallback;
  target.src = fallback;
}, true);

// Fehlt das HD-Bild, liefert YouTube einen grauen Platzhalter mit 120 Pixeln Breite. Dann die kleine Fassung laden.
document.addEventListener("load", ({ target }) => {
  if (target.naturalWidth !== 120) return;
  const id = target.src.match(/^https:\/\/i\.ytimg\.com\/vi\/([\w-]+)\/hq720\.jpg$/)?.[1];
  if (!id) return;
  withoutHd.add(id);
  target.src = thumbnail(id);
}, true);

function setVideos(rows, preview = false) {
  slide = 0;
  if (preview) {
    setCategories(defaultCategories);
    setHomeRows(defaultHomeRows);
    catalog = examples;
    milestones = exampleMilestones;
    highlights = demoHighlights;
    latest = demoLatest;
    window.vibesCollections?.setPreview?.();
    window.vibesSupport?.setPreview?.();
    return;
  }
  milestones = rows.map(row => ({
    id: row.id, youtube: row.youtube_id, cover: rowCover(row),
    heroCover: row.hero_cover_url || null,
    ownCover: Boolean(row.thumbnail_path),
    ownHeroCover: Boolean(row.hero_cover_path),
    heroPosition: row.hero_position || "76% 24%",
    heroStyle: row.hero_style && typeof row.hero_style === "object" ? row.hero_style : {},
    featured: Boolean(row.featured),
    featuredOrder: Number(row.featured_order) || 0,
    title: row.title, description: row.description || "", project: row.project || "vlogs",
    date: row.release_date || row.created_at?.slice(0, 10) || "", event: row.event_date,
    release: row.release_date, createdAt: row.created_at || "", tags: row.tag_ids || [], planned: !row.youtube_id, duration: "YouTube"
  }));
  catalog = milestones.filter(video => !video.planned);
  const pinned = catalog.filter(video => video.featured)
    .sort((a, b) => a.featuredOrder - b.featuredOrder || b.date.localeCompare(a.date));
  highlights = pinned.length ? pinned : catalog.slice(0, 4);
  latest = catalog.slice(0, 5);
}

let account = null;
let saved = new Set();
const listKey = () => account.preview ? "vibes-list" : "vibes-list:" + account.id;

function readList() {
  try {
    return new Set(JSON.parse(localStorage.getItem(listKey()) || "[]").filter(byId));
  } catch {
    return new Set();
  }
}

let slide = 0;
let toastTimer;
function notify(message) {
  clearTimeout(toastTimer);
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
}

function listLabel(id) {
  return icon(saved.has(id) ? "check" : "plus") + "Meine Liste";
}

function listButton(id) {
  return `<button class="action secondary" data-save="${id}" aria-pressed="${saved.has(id)}">${listLabel(id)}</button>`;
}

function toggleSaved(id) {
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  let message = saved.has(id) ? "Zur Liste hinzugefügt" : "Aus der Liste entfernt";
  try {
    localStorage.setItem(listKey(), JSON.stringify([...saved]));
  } catch {
    message += " · Nur für diese Sitzung";
  }
  document.querySelectorAll(`[data-save="${id}"]`).forEach(button => {
    button.setAttribute("aria-pressed", saved.has(id));
    button.innerHTML = listLabel(id);
  });
  if (!detail.open) notify(message);
  if (route() === "liste") render();
}

function heroContentHtml(video, { preview = false, styleOverride = null, backdropSrc = null, positionOverride = null } = {}) {
  const [rawName, ...extra] = video.title.split(" | ");
  const style = normalizeHeroStyle(styleOverride ?? video.heroStyle, video);
  const displayName = style.title || rawName;
  const titleHtml = renderHeroTitleHtml(displayName, style);
  const minutes = (video.duration || "").split(":")[0];
  const metaHtml = video.youtube
    ? [escapeText(categoryLabel(video.project)), ...extra.map(escapeText)].filter(Boolean).join("<i></i>") + lengthHtml(video.youtube)
    : `${year(video)}<i></i>${minutes} Min.<i></i>${escapeText(slide ? categoryLabel(video.project) : "Reisevlog")} <b>HD</b>`;
  const classes = [
    `hero-style-${style.title_style}`,
    `hero-size-${style.size}`,
    style.title_style === "compact" ? "alternate" : "",
  ].filter(Boolean).join(" ");
  const imgAttrs = `class="backdrop hero-m-${style.mobileMode}"${preview ? "" : ' fetchpriority="high"'}`;
  // „Komplettes 16:9-Bild“ auf dem Handy: unscharfe Kopie dahinter sorgt für den nahtlosen Kino-Übergang.
  const ambient = style.mobileMode === "framed"
    ? heroBackdropImage(video, 'class="backdrop-ambient" aria-hidden="true"', backdropSrc, positionOverride, style) : "";
  return `
    ${ambient}${heroBackdropImage(video, imgAttrs, backdropSrc, positionOverride, style)}
    <div class="hero-copy" style="--hero-accent:${style.color}">
      ${style.eyebrow ? `<div class="eyebrow"><span></span>${escapeText(style.eyebrow)}</div>` : ""}
      <h1 class="${classes}">${titleHtml}</h1>
      <div class="meta">${metaHtml}</div>
      <p>${escapeText(video.description || "")}</p>
      <div class="actions">
        ${preview
          ? `<span class="action primary" aria-hidden="true">${icon("play")}${video.youtube ? "Abspielen" : "Vorschau"}</span>`
          : `<button type="button" class="action primary" data-open="${video.id}">${icon("play")}${video.youtube ? "Abspielen" : "Vorschau"}</button>`}
        ${preview ? `<span class="action secondary" aria-hidden="true">${icon("plus")}Meine Liste</span>` : listButton(video.id)}
      </div>
    </div>`;
}

function hero() {
  if (!highlights.length) return "";
  if (slide >= highlights.length) slide = 0;
  readLengths(highlights.map(video => video.youtube));
  const video = highlights[slide];
  const adminQuickEdit = account?.is_admin && studio.editorReady
    ? `<button class="hero-edit-btn" data-edit-hero="${video.id}" title="Titel, Schrift und Coverart für „Im Fokus“ bearbeiten">${icon("sparkles")}<span>Fokus bearbeiten</span></button>`
    : "";
  return `
    ${heroContentHtml(video)}
    ${adminQuickEdit}
    <div class="slider" ${highlights.length < 2 ? "hidden" : ""}>
      <button class="round" data-step="-1" aria-label="Vorheriges Highlight">${icon("left")}</button>
      <div class="dots">${highlights.map((v, i) => `<button data-slide="${i}" aria-label="${escapeText(v.title)}" aria-pressed="${i === slide}"></button>`).join("")}</div>
      <button class="round" data-step="1" aria-label="Nächstes Highlight">${icon("right")}</button>
    </div>`;
}

function card(video) {
  return `<button class="card" data-open="${video.id}">
    <span class="cover">
      ${coverImage(video, 'loading="lazy"')}
      <span class="duration">${video.duration}</span>
      <span class="open-icon">${icon(video.youtube || video.photos ? "play" : "info")}</span>
    </span>
    <strong>${escapeText(video.title)}</strong>
    <span class="byline">${escapeText(categoryLabel(video.project))}<i></i>${escapeText(video.episode || year(video))}</span>
  </button>`;
}

function grid(videos) {
  if (!videos.length) return "<p>Noch keine Videos.</p>";
  return `<div class="grid">${videos.map(card).join("")}</div>`;
}

function shelf(title, link, videos) {
  if (!videos.length) return "";
  return `<section class="shelf">
    <div class="section-title"><h2>${escapeText(title)}</h2>${link ? `<a href="#${escapeText(link)}">Alle anzeigen ${icon("right")}</a>` : ""}</div>
    ${grid(videos)}
  </section>`;
}

function homeRowHtml(row) {
  if (!row.visible) return "";
  const limit = row.max_items || 5;
  if (row.source_type === "latest") {
    const items = catalog === examples && limit === 5 ? demoLatest : catalog.slice(0, limit);
    return shelf(row.title, "alle", items);
  }
  if (row.source_type === "group") {
    const target = row.source_value || "vlogs";
    let items;
    if (catalog === examples && limit === 5 && target === "vlogs") {
      items = ["schweden", "leipzig", "chorlager", "party", "nach-eichstaett"].map(byId).filter(Boolean);
    } else if (catalog === examples && limit === 5 && target === "gaming") {
      items = ["kupfer", "auftakt", "eskalation", "cc2-5", "cc2-2"].map(byId).filter(Boolean);
    } else {
      items = catalog.filter(v => categoryGroup(v.project) === target).slice(0, limit);
    }
    return shelf(row.title, target, items);
  }
  if (row.source_type === "category") {
    const slug = row.source_value;
    const items = catalog.filter(v => v.project === slug).slice(0, limit);
    return shelf(row.title, slug, items);
  }
  if (row.source_type === "collections") {
    return window.vibesCollections?.shelfHtml?.(row.title, {
      category: row.source_value || "",
      maxItems: limit,
      showLink: true,
    }) || "";
  }
  if (row.source_type === "news") {
    return newsShelf(row.title, limit);
  }
  if (row.source_type === "tag") {
    const items = catalog.filter(v => v.tags?.includes(row.source_value)).slice(0, limit);
    return shelf(row.title, "alle", items);
  }
  return "";
}

function home() {
  const heroHtml = highlights.length ? hero() : ""; // hero() setzt zuerst den gültigen Slide.
  const featured = highlights.length
    ? `<section id="hero" class="${heroSectionClasses(normalizeHeroStyle(highlights[slide].heroStyle, highlights[slide]))}"
        aria-label="Highlights" aria-live="polite">${heroHtml}</section>`
    : `<section class="no-videos"><h1>Noch keine Videos</h1><p>Für dich ist gerade kein Video verfügbar.</p>
        <a href="#timeline">Zur Timeline ${icon("right")}</a></section>`;
  const rowsHtml = homeRows.map(homeRowHtml).join("");
  const supportHtml = window.vibesSupport?.homeBannerHtml?.() || "";
  return featured + rowsHtml + supportHtml;
}

function library(id) {
  if (id === "verwalten") return manage();
  if (id === "timeline") return timeline();
  if (id === "roadmap") return roadmap();
  if (id === "news") return newsPage();
  if (id === "faq") {
    return window.vibesSupport?.faqPageHtml?.()
      || '<p class="hint"><code>support.js</code> wurde nicht geladen. Starte den lokalen Server (<code>node server.mjs</code>) neu und lade die Seite neu.</p>';
  }
  if (id === "sammlungen") {
    return window.vibesCollections?.pageHtml?.()
      || '<p class="hint"><code>collections.js</code> wurde nicht geladen. Starte den lokalen Server (<code>node server.mjs</code>) neu und lade die Seite neu.</p>';
  }
  if (id === "liste") {
    return saved.size ? grid([...saved].reverse().map(byId).filter(Boolean)) :
      `<div class="empty">${icon("bookmark")}<h2>Deine Liste ist noch leer</h2>
      <p>Öffne ein Video und tippe auf „+ Meine Liste“, um es hier zu speichern.</p>
      <a class="action primary" href="#alle">Videos entdecken</a></div>`;
  }
  const activeGroup = group(id);
  let filters = [];
  if (id !== "alle" && (activeGroup === "gaming" || activeGroup === "vlogs")) {
    const subs = categories.filter(c => c.parent_group === activeGroup && c.slug !== activeGroup).map(c => c.slug);
    if (subs.length) filters = [activeGroup, ...subs];
  }
  const videos = catalog.filter(v => {
    if (id === "alle") return true;
    if (id === "gaming") return gaming(v);
    if (id === "vlogs") return isVlog(v);
    return v.project === id;
  });
  const links = filters.map((key, index) =>
    `<a href="#${escapeText(key)}" ${key === id ? 'aria-current="page"' : ""}>${escapeText(index ? categoryLabel(key) : "Alle")}</a>`
  ).join("");
  const collectionsBlock = id !== "alle" ? (window.vibesCollections?.categoryShelfHtml?.(id) || "") : "";
  return (links ? `<div class="filters">${links}</div>` : "") + collectionsBlock + grid(videos);
}

function group(id) {
  if (["startseite", "alle", "timeline", "roadmap", "news", "liste", "verwalten", "sammlungen", "faq"].includes(id)) {
    return id === "alle" ? "startseite" : id;
  }
  if (id === "vlogs" || id === "gaming") return id;
  const cat = categoryBySlug(id);
  if (cat) return cat.parent_group === "custom" ? cat.slug : cat.parent_group;
  return id;
}

function renderNav() {
  const nav = $("header nav");
  if (!nav) return;
  const hasVlogs = categories.some(c => c.parent_group === "vlogs" || c.slug === "vlogs");
  const hasGaming = categories.some(c => c.parent_group === "gaming" || c.slug === "gaming");
  const extraNav = categories.filter(c => c.in_nav && !["vlogs", "gaming"].includes(c.slug));
  const hasCollections = (window.vibesCollections?.getAll?.().length || 0) > 0 || Boolean(account?.is_admin);
  const items = [
    `<a href="#startseite">Startseite</a>`,
    hasVlogs ? `<a href="#vlogs">${escapeText(labels.vlogs || "Vlogs")}</a>` : "",
    hasGaming ? `<a href="#gaming">${escapeText(labels.gaming || "Gaming")}</a>` : "",
    ...extraNav.map(c => `<a href="#${escapeText(c.slug)}">${escapeText(c.name)}</a>`),
    hasCollections ? `<a href="#sammlungen">Sammlungen</a>` : "",
    `<a href="#timeline">Timeline</a>`,
    `<a href="#roadmap">Roadmap</a>`,
    `<a href="#liste" aria-label="Meine Liste"><span>Meine Liste</span><span data-icon="bookmark">${icon("bookmark")}</span></a>`,
  ].filter(Boolean);
  nav.innerHTML = items.join("");
}

function route() {
  const id = location.hash.slice(1);
  if (id === "verwalten" && !account?.is_admin) return "startseite";
  return Object.hasOwn(labels, id) ? id : "startseite";
}

function render() {
  if (!account) return;
  renderNav();
  const id = route();
  document.title = (labels[id] || "Startseite") + " · VibesByAndrew";
  document.querySelectorAll("nav a").forEach(link => {
    if (link.hash === "#" + group(id)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const studioBtn = $("#studio-btn");
  if (studioBtn) {
    studioBtn.hidden = !account.is_admin;
    studioBtn.classList.toggle("active", id === "verwalten");
  }
  updateNewsIndicator(id);
  app.innerHTML = id === "startseite" ? home() :
    `<section class="library"><h1>${escapeText(labels[id] || id)}</h1>${library(id)}</section>`;
  const nav = $("header nav");
  const current = nav?.querySelector("a[aria-current]");
  if (current) revealActive(nav, current);
  else if (nav) nav.scrollLeft = 0; // Seiten ohne eigenen Menüpunkt (z. B. News) beginnen links.
  app.querySelectorAll(".filters, .library > .choices, .focus-preview-bar .choices").forEach(bar =>
    revealActive(bar, bar.querySelector('[aria-current], [aria-pressed="true"]')));
  if (id === "timeline") window.vibesTimeline?.onRendered?.();
  window.vibesFitHeroSims?.(app);
  fitHeroTitles(app);
}

// Wischbare Leisten (Navigation, Filter, Editor-Tabs): den aktiven Eintrag mittig einblenden.
function revealActive(bar, active) {
  if (!bar || !active || bar.scrollWidth <= bar.clientWidth + 1) return;
  const box = bar.getBoundingClientRect();
  const item = active.getBoundingClientRect();
  bar.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
}

// Große Fokus-Titel sollen nicht mitten im Wort umbrechen (z. B. „Kupferrüstung“ im Gaming-Preset).
// Ist ein einzelnes Wort breiter als die Zeile, wird die Schrift schrittweise verkleinert.
function fitHeroTitles(root = document) {
  root.querySelectorAll(".hero-copy h1").forEach(title => {
    title.style.fontSize = "";
    if (!title.clientWidth) return;
    title.classList.add("fitting");
    const base = parseFloat(getComputedStyle(title).fontSize) || 0;
    const min = Math.max(18, base * 0.5);
    let size = base;
    let previous = Infinity;
    for (let step = 0; step < 14 && size > min && title.scrollWidth > title.clientWidth + 2; step++) {
      const ratio = title.scrollWidth / title.clientWidth;
      if (ratio > previous - 0.001) { // Hilft Verkleinern nicht (z. B. Breite in em), bleibt die Originalgröße.
        title.style.fontSize = "";
        break;
      }
      previous = ratio;
      size = Math.max(min, size * 0.93);
      title.style.fontSize = size.toFixed(1) + "px";
    }
    title.classList.remove("fitting");
  });
}
window.vibesFitHeroTitles = fitHeroTitles;
let fitTimer;
window.addEventListener("resize", () => {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => {
    window.vibesFitHeroSims?.();
    fitHeroTitles();
    revealActive($("header nav"), $("header nav a[aria-current]"));
  }, 120);
});
// Webfonts (Inter, Caveat) ändern die Wortbreiten: nach dem Laden erneut prüfen.
document.fonts?.ready?.then(() => fitHeroTitles());
document.fonts?.addEventListener?.("loadingdone", () => fitHeroTitles());

const closeButton = `<button class="round close" aria-label="Schließen" data-close>${icon("close")}</button>`;
function showPanel(heading, content, { wide = false, sheet = "" } = {}) {
  panel.classList.toggle("wide-panel", Boolean(wide));
  panel.classList.toggle("search-panel", sheet === "search"); // Auf dem Handy: volle Höhe, Suchfeld bleibt oben.
  panel.classList.toggle("hero-panel", sheet === "hero"); // Fokus-Designer: breiter für PC- und Handy-Vorschau.
  panel.innerHTML = `${closeButton}<h2 id="heading">${escapeText(heading)}</h2>${content}`;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}

function findVideos(query, source = catalog) {
  const normalize = term => term.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return source;
  return source.filter(video => {
    const text = normalize([video.title, categoryLabel(video.project), video.episode, year(video), video.description,
      video.event, ...tagNames(video.tags)].join(" "));
    return terms.every(term => text.includes(term));
  });
}

function search() {
  showPanel("Suche", `<label class="field">${icon("search")}<input type="search" autofocus
      aria-label="Videos suchen" placeholder="Titel, Serie, Sammlung oder Folge suchen …"></label>
    <p id="count" aria-live="polite"></p><div id="collection-results"></div><div id="results"></div>`, { sheet: "search" });
  const input = $("#panel input");
  function update() {
    const results = findVideos(input.value);
    const colHtml = window.vibesCollections?.searchMatchesHtml?.(input.value) || "";
    $("#collection-results").innerHTML = colHtml;
    $("#count").textContent = results.length
      ? results.length + (results.length === 1 ? " Video" : " Videos")
      : colHtml ? "Passende Sammlungen gefunden" : "Keine Treffer. Probier einen anderen Begriff.";
    $("#results").innerHTML = results.length ? grid(results) : (colHtml ? "" : "<p>Noch keine Videos.</p>");
  }
  input.addEventListener("input", update);
  update();
}

let playerApi;
let activePlayer;
function loadPlayerApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!playerApi) {
    playerApi = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      script.onerror = reject;
      script.src = "https://www.youtube.com/iframe_api";
      document.head.append(script);
    });
  }
  return playerApi;
}

// YouTube nennt die Videolänge nur im Player. Ein unsichtbarer Player lädt die Videos dafür,
// ohne sie abzuspielen. Die Längen bleiben im Arbeitsspeicher und enden mit der Sitzung.
try {
  localStorage.removeItem("vibes-lengths"); // Eine frühere Fassung hat hier YouTube-IDs abgelegt.
} catch { /* Ohne Speicher gibt es nichts aufzuräumen. */ }
let lengths = {};
let lengthQueue = [];
const askedLengths = new Set(); // Pro Sitzung jedes Video nur einmal abfragen.
let readingLengths = false;
let lengthPlayer = null;
let lengthBox = null;
let lengthRunId = 0; // Ein gestoppter Durchlauf darf nichts mehr eintragen.

function lengthText(seconds) {
  if (seconds < 60) return Math.round(seconds) + " Sek.";
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return [hours && hours + " Std.", minutes % 60 && minutes % 60 + " Min."].filter(Boolean).join(" ");
}

function lengthHtml(id) {
  const seconds = Number(lengths[id]);
  return `<span data-length="${id}" ${seconds > 0 ? "" : "hidden"}><i></i><span>${seconds > 0 ? lengthText(seconds) : ""}</span></span>`;
}

async function readLengths(ids) {
  lengthQueue = [...new Set(ids)].filter(id => id && !lengths[id] && !askedLengths.has(id));
  if (readingLengths || !lengthQueue.length) return;
  readingLengths = true;
  const runId = ++lengthRunId;
  try {
    const YT = await loadPlayerApi();
    if (runId !== lengthRunId) return;
    lengthBox = document.createElement("div");
    lengthBox.className = "length-reader";
    lengthBox.inert = true;
    lengthBox.append(document.createElement("div"));
    document.body.append(lengthBox);
    await new Promise((resolve, reject) => {
      setTimeout(reject, 10000);
      lengthPlayer = new YT.Player(lengthBox.firstChild, {
        host: "https://www.youtube-nocookie.com", width: 200, height: 200,
        playerVars: { origin: location.origin }, events: { onReady: resolve },
      });
    });
    if (runId !== lengthRunId) return;
    while (lengthQueue.length) {
      const id = lengthQueue.shift();
      askedLengths.add(id);
      lengthPlayer.cueVideoById(id);
      for (let i = 0; i < 25; i++) {
        await new Promise(resolve => setTimeout(resolve, 200));
        if (runId !== lengthRunId) return;
        const seconds = lengthPlayer.getVideoData()?.video_id === id ? lengthPlayer.getDuration() : 0;
        if (!(seconds > 0)) continue;
        lengths[id] = seconds;
        document.querySelectorAll(`[data-length="${id}"]`).forEach(el => {
          el.lastElementChild.textContent = lengthText(seconds);
          el.hidden = false;
        });
        break;
      }
    }
  } catch { /* Ohne YouTube bleibt die Länge weg. */ }
  finally {
    if (runId === lengthRunId) closeLengthPlayer();
  }
}

function closeLengthPlayer() {
  lengthRunId++;
  try { lengthPlayer?.destroy?.(); } catch { /* Ignorieren */ }
  lengthBox?.remove();
  lengthPlayer = lengthBox = null;
  readingLengths = false;
}

// Beim Abmelden, Kontowechsel oder Sperren: Player sofort beenden und alle YouTube-IDs vergessen.
function stopLengthReader() {
  closeLengthPlayer();
  lengths = {};
  lengthQueue = [];
  askedLengths.clear();
}

function stopPlayer() {
  activePlayer?.destroy();
  activePlayer = null;
}

window.vibesPlayerControl = {
  togglePlay() {
    if (!activePlayer?.getPlayerState) return false;
    try {
      const state = activePlayer.getPlayerState();
      if (state === 1) activePlayer.pauseVideo();
      else activePlayer.playVideo();
      return true;
    } catch {
      return false;
    }
  },
  seekBy(seconds) {
    if (!activePlayer?.getCurrentTime) return false;
    try {
      const now = Number(activePlayer.getCurrentTime()) || 0;
      activePlayer.seekTo(Math.max(0, now + seconds), true);
      return true;
    } catch {
      return false;
    }
  },
  requestFullscreen() {
    const frame = detail.querySelector(".preview iframe");
    if (!frame) return false;
    try {
      (frame.requestFullscreen || frame.webkitRequestFullscreen)?.call(frame);
      return true;
    } catch {
      return false;
    }
  },
};

function setupPlayer(video) {
  const container = detail.querySelector(".preview");
  const status = detail.querySelector("[data-player-status]");
  const toggle = detail.querySelector("[data-switch-player]");
  const messages = {
    2: "Prüfe die Video-ID im YouTube-Link.",
    5: "Der Browser konnte das Video im HTML5-Player nicht abspielen.",
    100: "YouTube findet dieses Video nicht oder es ist privat.",
    101: "YouTube erlaubt die Wiedergabe in dieser Einbettung nicht.",
    153: "YouTube konnte die einbettende Website nicht erkennen."
  };
  function mount(standard) {
    stopPlayer();
    status.textContent = "";
    const frame = document.createElement("iframe");
    frame.title = video.title;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    const host = standard ? "www.youtube.com" : "www.youtube-nocookie.com";
    const params = new URLSearchParams({autoplay: "1", rel: "0", enablejsapi: "1", origin: location.origin});
    frame.src = `https://${host}/embed/${video.youtube}?${params}`;
    container.replaceChildren(frame);
    toggle.textContent = standard ? "Zurück zum Datenschutzmodus" : "Standard-Player versuchen";
    toggle.onclick = () => mount(!standard);
    loadPlayerApi().then(YT => {
      if (!frame.isConnected || !detail.open) return;
      activePlayer = new YT.Player(frame, { events: {
        onError({data}) {
          if (!frame.isConnected) return;
          const localError = location.hostname === "127.0.0.1" && [101, 150].includes(data);
          const reason = localError
            ? "Öffne die Mediathek über http://localhost:4187/ und melde dich dort erneut an."
            : messages[data === 150 ? 101 : data] || "Wiedergabe fehlgeschlagen.";
          status.textContent = `YouTube-Fehler ${data} · ${reason}`;
        },
        onStateChange({data}) {
          if (data === 1 && frame.isConnected) status.textContent = "";
        }
      }});
    }).catch(() => {
      if (frame.isConnected) status.textContent = "Die YouTube-Fehlerdiagnose konnte nicht geladen werden.";
    });
  }
  mount(false);
}

function showDetail(video) {
  if (!video) return;
  stopCardPreview();
  stopPlayer();
  const photos = video.photos || [video.cover];
  const gallery = photos.length > 1;
  detail.innerHTML = `${closeButton}
    <div class="preview">
      ${video.youtube ? "" : `<img src="${escapeText(photo(photos[0]))}" alt="">`}
      ${gallery ? `<button class="round prev" data-photo="-1" aria-label="Vorheriges Bild">${icon("left")}</button>
        <button class="round next" data-photo="1" aria-label="Nächstes Bild">${icon("right")}</button>
        <span class="duration" aria-live="polite"></span>` : ""}
    </div>
    <div class="detail-body">
      ${video.youtube ? '<div data-player-status role="status"></div>' : ""}
      <div class="byline">${escapeText(categoryLabel(video.project))}<i></i>${year(video)}<i></i>${escapeText(video.duration)}${video.episode ? "<i></i>" + escapeText(video.episode) : ""}</div>
      <h2 id="title">${escapeText(video.title)}</h2>
      ${video.description ? `<p>${escapeText(video.description || "")}</p>` : ""}
      ${listButton(video.id)}
      ${video.youtube ? `<small class="player-options">
          <button type="button" data-fullscreen-player>Vollbild</button>
          <button type="button" data-switch-player>Standard-Player versuchen</button>
          <a href="https://youtu.be/${video.youtube}" target="_blank" rel="noopener">Auf YouTube öffnen ↗</a>
        </small>`
        : "<small>Designvorschau mit Beispielbildern. Das Video ist noch nicht verknüpft.</small>"}
    </div>`;
  if (video.youtube) {
    setupPlayer(video);
    const fsBtn = detail.querySelector("[data-fullscreen-player]");
    if (fsBtn) fsBtn.onclick = () => window.vibesPlayerControl.requestFullscreen();
  }
  if (gallery) {
    let current = 0;
    function move(step) {
      current = (current + step + photos.length) % photos.length;
      $(".preview img").src = photo(photos[current]);
      $(".preview .duration").textContent = `Bild ${current + 1} / ${photos.length}`;
    }
    move(0);
    detail.querySelectorAll("[data-photo]").forEach(button => {
      button.onclick = () => move(Number(button.dataset.photo));
    });
    detail.onkeydown = event => {
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    };
  } else {
    detail.onkeydown = null;
  }
  detail.showModal();
}

detail.addEventListener("close", () => {
  if (!detail.open) {
    stopPlayer();
    detail.replaceChildren();
  }
});
$("#search").onclick = search;
$("#news").onclick = () => { location.hash = "news"; };
const studioBtn = $("#studio-btn");
if (studioBtn) {
  studioBtn.onclick = () => {
    if (!account?.is_admin) return;
    if (location.hash === "#verwalten") window.scrollTo({ top: 0, behavior: "smooth" });
    else location.hash = "verwalten";
  };
}

function selectSlide(index) {
  if (!highlights.length) return;
  slide = (index + highlights.length) % highlights.length;
  const area = $("#hero");
  const old = [...area.querySelectorAll(".backdrop")].pop();
  const oldAmbient = [...area.querySelectorAll(".backdrop-ambient")].pop();
  const { transform } = old ? getComputedStyle(old) : { transform: "none" };
  area.innerHTML = hero();
  const video = highlights[slide];
  applyHeroSectionClasses(area, normalizeHeroStyle(video.heroStyle, video));
  fitHeroTitles(area);
  if (!old || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Das alte Bild bleibt stehen, bis das neue geladen und eingeblendet ist.
  // Seine Layout-Variablen (PC/Handy) bleiben im style-Attribut erhalten.
  const fresh = area.querySelector(".backdrop");
  if (!fresh) return;
  const freshAmbient = area.querySelector(".backdrop-ambient");
  old.style.animation = "none";
  old.style.transform = transform;
  fresh.style.opacity = 0;
  if (freshAmbient) freshAmbient.style.opacity = 0;
  area.prepend(old);
  if (oldAmbient) area.prepend(oldAmbient);
  fresh.decode().catch(() => {}).then(() => {
    fresh.style.opacity = "";
    if (freshAmbient) {
      freshAmbient.style.opacity = "";
      freshAmbient.animate({ opacity: [0, 1] }, { duration: 800, easing: "ease" });
    }
    return fresh.animate({ opacity: [0, 1] }, { duration: 800, easing: "ease" }).finished;
  }).catch(() => {}).then(() => {
    old.remove();
    oldAmbient?.remove();
  });
}

let swipe;
document.addEventListener("pointerdown", event => {
  swipe = null;
  if (event.pointerType !== "touch" || !event.isPrimary || event.target.closest("button")) return;
  const area = event.target.closest("#hero, .preview");
  if (area) swipe = { area, x: event.clientX, y: event.clientY, id: event.pointerId };
});

document.addEventListener("pointerup", event => {
  if (swipe?.id !== event.pointerId) return;
  const { area, x, y } = swipe;
  swipe = null;
  const dx = event.clientX - x;
  if (Math.abs(dx) < 48 || Math.abs(dx) < 2 * Math.abs(event.clientY - y)) return;
  const step = dx < 0 ? 1 : -1;
  if (area.id === "hero") selectSlide(slide + step);
  else area.querySelector(`[data-photo="${step}"]`)?.click();
});

document.addEventListener("click", event => {
  const control = event.target.closest("button, a");
  if (!control) return;
  const data = control.dataset;
  if (data.open) showDetail(byId(data.open));
  if (data.save) toggleSaved(data.save);
  if ("close" in data) control.closest("dialog")?.close();
  if (data.editHero) window.vibesStudioHost?.openHeroEditor?.(data.editHero);
  if (control.matches("a")) {
    panel.close();
    if (control.hash === location.hash) window.scrollTo(0, 0);
  }
  if (data.step || data.slide) {
    selectSlide(data.step ? slide + Number(data.step) : Number(data.slide));
    if (event.detail === 0) {
      const selector = data.step ? `[data-step="${data.step}"]` : `[data-slide="${slide}"]`;
      $(selector)?.focus({preventScroll: true});
    }
  }
});

// Nur schließen, wenn der Klick außerhalb beginnt. Text markieren darf das Formular nicht verwerfen.
for (const modal of [detail, panel]) {
  const outside = event => {
    if (event.target !== modal) return false;
    const rect = modal.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressed = false;
  modal.addEventListener("pointerdown", event => pressed = outside(event));
  modal.addEventListener("click", event => {
    if (pressed && outside(event)) modal.close();
  });
}

window.addEventListener("hashchange", () => {
  stopCardPreview();
  detail.close();
  panel.close();
  $("#collection-modal")?.close?.();
  render();
  window.scrollTo(0, 0);
});
function updateHeader() {
  $("header").classList.toggle("solid", window.scrollY > 24 || route() !== "startseite");
}
window.addEventListener("scroll", updateHeader, { passive: true });
window.addEventListener("hashchange", updateHeader);
$("#top").onclick = () => window.scrollTo({top: 0, behavior: "smooth"});
updateHeader();

/* YouTube-/Netflix-artige Hover-Vorschau auf Video- und Sammlungs-Karten (Desktop mit Maus) */
let hoverPreview = null;
let hoverDelay = null;
let hoverTarget = null;

function stopCardPreview() {
  clearTimeout(hoverDelay);
  hoverDelay = null;
  hoverTarget = null;
  if (!hoverPreview) return;
  hoverPreview.cancelled = true;
  clearTimeout(hoverPreview.endTimer);
  try { hoverPreview.player?.destroy?.(); } catch { /* Ignorieren */ }
  hoverPreview.layer?.remove();
  hoverPreview.card?.classList.remove("preview-active");
  hoverPreview = null;
}
window.vibesStartCardPreview = startCardPreview;
window.vibesStopCardPreview = stopCardPreview;

function cardPreviewSpec(cardEl) {
  if (cardEl.dataset.open) {
    const v = byId(cardEl.dataset.open);
    if (v?.youtube) return { youtubeId: v.youtube, start: 0, duration: 30 };
  }
  if (cardEl.dataset.openCollection) {
    const spec = window.vibesCollections?.getPreviewSpec?.(cardEl.dataset.openCollection);
    if (spec?.kind === "youtube") return spec;
  }
  return null;
}

function startCardPreview(cardEl) {
  stopCardPreview();
  if (document.hidden || detail.open || panel.open || $("#collection-modal")?.open || !cardEl.isConnected) return;
  const spec = cardPreviewSpec(cardEl);
  const hostBox = cardEl.querySelector(".cover, .collection-art");
  if (!spec || !hostBox) return;

  const layer = document.createElement("span");
  layer.className = "card-preview-layer";
  const frame = document.createElement("iframe");
  frame.title = "Videovorschau";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.allow = "autoplay; encrypted-media; picture-in-picture";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  const params = new URLSearchParams({
    autoplay: "1", mute: "1", controls: "0", rel: "0",
    playsinline: "1", fs: "0", disablekb: "1", iv_load_policy: "3",
    enablejsapi: "1", origin: location.origin,
  });
  if (spec.start > 0) params.set("start", String(spec.start));
  if (spec.duration > 0) params.set("end", String(spec.start + spec.duration));
  frame.src = `https://www.youtube-nocookie.com/embed/${spec.youtubeId}?${params}`;

  const muteToggle = document.createElement("span");
  muteToggle.className = "hover-mute";
  muteToggle.setAttribute("role", "button");
  muteToggle.setAttribute("data-hover-mute", "");
  muteToggle.setAttribute("aria-label", "Vorschau-Ton einschalten");
  muteToggle.title = "Ton einschalten";
  muteToggle.innerHTML = icon("volumeOff");

  const pill = document.createElement("span");
  pill.className = "hover-pill";
  pill.textContent = "Vorschau";

  layer.append(frame, pill, muteToggle);
  hostBox.append(layer);

  const ctx = { card: cardEl, layer, player: null, muted: true, cancelled: false, endTimer: null };
  hoverPreview = ctx;

  loadPlayerApi().then(YT => {
    if (ctx.cancelled || !frame.isConnected) return;
    ctx.player = new YT.Player(frame, {
      events: {
        onReady({ target }) {
          if (ctx.cancelled) return;
          target.mute();
          target.playVideo();
        },
        onStateChange({ data }) {
          if (ctx.cancelled || !frame.isConnected) return;
          if (data === 1) {
            cardEl.classList.add("preview-active");
            clearTimeout(ctx.endTimer);
            if (spec.duration > 0) {
              ctx.endTimer = setTimeout(() => {
                if (!ctx.cancelled && hoverPreview === ctx) stopCardPreview();
              }, spec.duration * 1000 + 600);
            }
          } else if (data === 0) {
            if (hoverPreview === ctx) stopCardPreview();
          }
        },
        onError() {
          if (hoverPreview === ctx) stopCardPreview();
        },
      },
    });
  }).catch(() => {
    if (!ctx.cancelled && frame.isConnected) cardEl.classList.add("preview-active");
  });
}

document.addEventListener("pointerover", event => {
  if (event.pointerType !== "mouse") return;
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (detail.open || panel.open || $("#collection-modal")?.open) return;
  const cardEl = event.target.closest(".card[data-open], .collection-card[data-open-collection]");
  if (!cardEl || cardEl.closest("dialog")) return;
  if (cardEl === hoverTarget || cardEl === hoverPreview?.card) return;
  stopCardPreview();
  hoverTarget = cardEl;
  hoverDelay = setTimeout(() => {
    if (hoverTarget === cardEl) startCardPreview(cardEl);
  }, 650);
});

document.addEventListener("pointerout", event => {
  const activeCard = hoverPreview?.card || hoverTarget;
  if (!activeCard) return;
  if (event.relatedTarget && activeCard.contains(event.relatedTarget)) return;
  if (activeCard.contains(event.target)) stopCardPreview();
});

// Klick auf den Ton-Button innerhalb einer Karte schaltet nur den Vorschau-Ton um, ohne das Video zu öffnen.
document.addEventListener("click", event => {
  const muteBtn = event.target.closest("[data-hover-mute]");
  if (!muteBtn || !hoverPreview) return;
  event.preventDefault();
  event.stopPropagation();
  hoverPreview.muted = !hoverPreview.muted;
  try {
    if (hoverPreview.muted) hoverPreview.player?.mute?.();
    else {
      hoverPreview.player?.unMute?.();
      hoverPreview.player?.setVolume?.(100);
    }
  } catch { /* Ignorieren */ }
  muteBtn.innerHTML = icon(hoverPreview.muted ? "volumeOff" : "volumeOn");
  muteBtn.setAttribute("aria-label", hoverPreview.muted ? "Vorschau-Ton einschalten" : "Vorschau-Ton ausschalten");
  muteBtn.title = hoverPreview.muted ? "Ton einschalten" : "Ton ausschalten";
  muteBtn.classList.toggle("unmuted", !hoverPreview.muted);
}, true);

window.addEventListener("scroll", stopCardPreview, { passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) stopCardPreview(); });
