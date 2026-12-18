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
};

function icon(name) {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

document.querySelectorAll("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));

let catalog = examples;
let milestones = exampleMilestones;
const byId = id => catalog.find(video => video.id === id);
const thumbnail = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const photo = name => name.startsWith("https:") ? name :
  name.startsWith("yt:") ? thumbnail(name.slice(3)) : `assets/${name}.webp`;
const rowCover = row => row.thumbnail_url || "yt:" + row.youtube_id;
const year = video => video.year || video.date.slice(0, 4);
const gaming = video => !["vlogs", "huettenparty"].includes(video.project);
const demoHighlights = ["schweden", "kochen", "seefeld", "turnier"].map(byId);
const demoLatest = ["weihnachten", "kochen", "eichstaett", "turnier", "seefeld"].map(byId);
let highlights = demoHighlights;
let latest = demoLatest;
const escapeText = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// Ist ein eigenes Bild nicht abrufbar, erscheint wieder das YouTube-Bild.
function coverImage(video, attributes = "") {
  const fallback = video.cover.startsWith("https:") ? `data-fallback="${thumbnail(video.youtube)}"` : "";
  return `<img src="${escapeText(photo(video.cover))}" ${fallback} ${attributes} alt="">`;
}

document.addEventListener("error", ({ target }) => {
  const fallback = target.dataset?.fallback;
  if (!fallback) return;
  delete target.dataset.fallback;
  target.src = fallback;
}, true);

function setVideos(rows) {
  slide = 0;
  if (!rows.length) {
    catalog = examples;
    milestones = exampleMilestones;
    highlights = demoHighlights;
    latest = demoLatest;
    return;
  }
  catalog = rows.map(row => ({
    id: row.id, youtube: row.youtube_id, cover: rowCover(row), ownCover: Boolean(row.thumbnail_path),
    title: row.title, description: row.description || "", project: row.project || "vlogs",
    date: row.created_at?.slice(0, 10) || "", duration: "YouTube"
  }));
  milestones = catalog.filter(v => v.date);
  highlights = catalog.slice(0, 4);
  latest = catalog.slice(0, 5);
}

const labels = {
  startseite: "Startseite", alle: "Alle Videos", gaming: "Gaming", timeline: "Timeline",
  liste: "Meine Liste", verwalten: "Videos verwalten", ...series,
};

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

function hero() {
  const video = highlights[slide];
  const title = video.id === "schweden" ? 'Schweden <em>Vlog</em>' : escapeText(video.title);
  const minutes = video.duration.split(":")[0];
  return `
    ${coverImage(video, 'class="backdrop" fetchpriority="high"')}
    <div class="hero-copy">
      <div class="eyebrow"><span></span>Im Fokus</div>
      <h1 class="${slide || video.youtube ? "alternate" : ""}">${title}</h1>
      <div class="meta">${video.youtube ? series[video.project] + " · YouTube" : `${year(video)}<i></i>${minutes} Min.<i></i>${slide ? series[video.project] : "Reisevlog"} <b>HD</b>`}</div>
      <p>${escapeText(video.description || "")}</p>
      <div class="actions">
        <button class="action primary" data-open="${video.id}">${icon("play")}${video.youtube ? "Abspielen" : "Vorschau"}</button>
        ${listButton(video.id)}
      </div>
    </div>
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
    <span class="byline">${series[video.project]}<i></i>${video.episode || year(video)}</span>
  </button>`;
}

function grid(videos) {
  if (!videos.length) return "<p>Noch keine Videos.</p>";
  return `<div class="grid">${videos.map(card).join("")}</div>`;
}

function shelf(title, link, videos) {
  if (!videos.length) return "";
  return `<section class="shelf">
    <div class="section-title"><h2>${title}</h2><a href="#${link}">Alle anzeigen ${icon("right")}</a></div>
    ${grid(videos)}
  </section>`;
}

function home() {
  const vlogs = catalog === examples ? ["schweden", "leipzig", "chorlager", "party", "nach-eichstaett"].map(byId) : catalog.filter(v => !gaming(v)).slice(0, 5);
  const games = catalog === examples ? ["kupfer", "auftakt", "eskalation", "cc2-5", "cc2-2"].map(byId) : catalog.filter(gaming).slice(0, 5);
  return `<section id="hero" aria-label="Highlights" aria-live="polite">${hero()}</section>
    ${shelf("Neu hinzugefügt", "alle", latest)}
    ${shelf("Vlogs", "vlogs", vlogs)}
    ${shelf("Gaming", "gaming", games)}`;
}

function timeline() {
  return `<ol class="timeline">${milestones.map(item => {
    const date = new Date(item.date).toLocaleDateString("de-DE", {dateStyle: "long", timeZone: "UTC"});
    const content = item.id
      ? `<button data-open="${item.id}">${coverImage(item)}${escapeText(item.title)} ${icon("right")}</button>`
      : `<span>${escapeText(item.title)}</span>`;
    return `<li><time datetime="${item.date}">${date}</time>${content}</li>`;
  }).join("")}</ol>`;
}

// Übersicht für Admins. Die Bearbeitung selbst steht in auth.js.
let manageQuery = "";
function manageRows() {
  const videos = findVideos(manageQuery);
  if (!videos.length) return "<p>Keine Treffer. Probier einen anderen Begriff.</p>";
  return `<ul class="manage">${videos.map(video => `<li>
    <span class="cover">${coverImage(video, 'loading="lazy"')}</span>
    <div><strong>${escapeText(video.title)}</strong>
      <span class="byline">${series[video.project]}<i></i>${new Date(video.date).toLocaleDateString("de-DE", {timeZone: "UTC"})}${video.ownCover ? "<i></i>Eigenes Bild" : ""}</span></div>
    <button class="action secondary" data-edit="${video.id}" aria-label="Bearbeiten: ${escapeText(video.title)}">${icon("edit")}<span>Bearbeiten</span></button>
  </li>`).join("")}</ul>`;
}

function manage() {
  if (catalog === examples) return "<p>Noch keine eigenen Videos. Füge das erste über dein Profil hinzu.</p>";
  return `<label class="field">${icon("search")}<input type="search" id="manage-search" value="${escapeText(manageQuery)}"
      aria-label="Videos filtern" placeholder="Titel oder Kategorie …"></label>
    <p id="manage-count" role="status">${videoCount(findVideos(manageQuery).length)}</p>
    <div id="manage-results">${manageRows()}</div>`;
}

const videoCount = count => count === 1 ? "1 Video" : count + " Videos";
app.addEventListener("input", event => {
  if (event.target.id !== "manage-search") return;
  manageQuery = event.target.value;
  $("#manage-count").textContent = videoCount(findVideos(manageQuery).length);
  $("#manage-results").innerHTML = manageRows();
});

function library(id) {
  if (id === "verwalten") return manage();
  if (id === "timeline") return timeline();
  if (id === "liste") {
    return saved.size ? grid([...saved].reverse().map(byId)) :
      `<div class="empty">${icon("bookmark")}<h2>Deine Liste ist noch leer</h2>
      <p>Öffne ein Video und tippe auf „+ Meine Liste“, um es hier zu speichern.</p>
      <a class="action primary" href="#alle">Videos entdecken</a></div>`;
  }
  const filters = id === "alle" ? [] : group(id) === "gaming"
    ? ["gaming", "classcraft-3", "classcraft-2", "manhunt", "the-finals"]
    : ["vlogs", "huettenparty"];
  const videos = catalog.filter(v => {
    if (id === "alle") return true;
    if (id === "gaming") return gaming(v);
    if (id === "vlogs") return !gaming(v);
    return v.project === id;
  });
  const links = filters.map((key, index) =>
    `<a href="#${key}" ${key === id ? 'aria-current="page"' : ""}>${index ? labels[key] : "Alle"}</a>`
  ).join("");
  return (links ? `<div class="filters">${links}</div>` : "") + grid(videos);
}

function group(id) {
  if (id === "huettenparty") return "vlogs";
  if (Object.hasOwn(series, id) && id !== "vlogs") return "gaming";
  return id === "alle" ? "startseite" : id;
}

function route() {
  const id = location.hash.slice(1);
  if (id === "verwalten" && !account?.is_admin) return "startseite";
  return Object.hasOwn(labels, id) ? id : "startseite";
}

function render() {
  if (!account) return;
  const id = route();
  document.title = labels[id] + " · VibesByAndrew";
  document.querySelectorAll("nav a").forEach(link => {
    if (link.hash === "#" + group(id)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  app.innerHTML = id === "startseite" ? home() :
    `<section class="library"><h1>${labels[id]}</h1>${library(id)}</section>`;
}

const closeButton = `<button class="round close" aria-label="Schließen" data-close>${icon("close")}</button>`;
function showPanel(heading, content) {
  panel.innerHTML = `${closeButton}<h2 id="heading">${heading}</h2>${content}`;
  panel.showModal();
}

function findVideos(query) {
  const normalize = term => term.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const terms = normalize(query).trim().split(/\s+/);
  return catalog.filter(video => {
    const text = normalize([video.title, series[video.project], video.episode, year(video), video.description].join(" "));
    return terms.every(term => text.includes(term));
  });
}

function search() {
  showPanel("Suche", `<label class="field">${icon("search")}<input type="search" autofocus
      aria-label="Videos suchen" placeholder="Titel, Serie oder Folge suchen …"></label>
    <p id="count" aria-live="polite"></p><div id="results"></div>`);
  const input = $("#panel input");
  function update() {
    const results = findVideos(input.value);
    $("#count").textContent = results.length ? results.length + " Treffer" : "Keine Treffer. Probier einen anderen Begriff.";
    $("#results").innerHTML = grid(results);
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

function stopPlayer() {
  activePlayer?.destroy();
  activePlayer = null;
}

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
  stopPlayer();
  const photos = video.photos || [video.cover];
  const gallery = photos.length > 1;
  detail.innerHTML = `${closeButton}
    <div class="preview">
      ${video.youtube ? "" : `<img src="${photo(photos[0])}" alt="">`}
      ${gallery ? `<button class="round prev" data-photo="-1" aria-label="Vorheriges Bild">${icon("left")}</button>
        <button class="round next" data-photo="1" aria-label="Nächstes Bild">${icon("right")}</button>
        <span class="duration" aria-live="polite"></span>` : ""}
    </div>
    <div class="detail-body">
      ${video.youtube ? '<div data-player-status role="status"></div>' : ""}
      <div class="byline">${series[video.project]}<i></i>${year(video)}<i></i>${video.duration}${video.episode ? "<i></i>" + video.episode : ""}</div>
      <h2 id="title">${escapeText(video.title)}</h2>
      ${video.description ? `<p>${escapeText(video.description || "")}</p>` : ""}
      ${listButton(video.id)}
      ${video.youtube ? `<small class="player-options">
          <button type="button" data-switch-player>Standard-Player versuchen</button>
          <a href="https://youtu.be/${video.youtube}" target="_blank" rel="noopener">Auf YouTube öffnen ↗</a>
        </small>`
        : "<small>Designvorschau mit Beispielbildern. Das Video ist noch nicht verknüpft.</small>"}
    </div>`;
  if (video.youtube) setupPlayer(video);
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
$("#news").onclick = () => {
  $("#news").classList.add("read");
  showPanel("Neuigkeiten", `<p>Neu hinzugefügt</p>${grid(latest)}`);
};

function selectSlide(index) {
  slide = (index + highlights.length) % highlights.length;
  $("#hero").innerHTML = hero();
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
  if ("close" in data) control.closest("dialog").close();
  if (control.matches("a")) {
    panel.close();
    if (control.hash === location.hash) window.scrollTo(0, 0);
  }
  if (data.step || data.slide) {
    selectSlide(data.step ? slide + Number(data.step) : Number(data.slide));
    if (event.detail === 0) {
      const selector = data.step ? `[data-step="${data.step}"]` : `[data-slide="${slide}"]`;
      $(selector).focus({preventScroll: true});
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
  detail.close();
  panel.close();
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
