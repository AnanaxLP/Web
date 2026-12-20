// Sammlungen: Karten, Serien-Vorschau und Verwaltung.
// Angezeigt werden ausschließlich Zeilen, die Postgres für das Konto freigibt.
(() => {
  const emptyState = () => ({ ready: false, collections: [], items: [] });
  let state = emptyState();
  let urls = new Map(); // Speicherpfad → befristete Bildadresse
  let version = 0; // Eine langsame Bildsignierung darf neuere Daten nicht überschreiben.
  let modal = null;
  let openId = null;
  let shownHtml = "";
  let shownSpec = ""; // Vorschau-Einstellungen stehen nicht im HTML, deshalb separat vergleichen.
  let manageFilter = "";
  let moving = false;
  let heroPreview = null;

  Object.assign(icons, {
    lower: '<path d="M12 4v16m-7-7 7 7 7-7"/>',
    volumeOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/>',
    volumeOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="m22 9-6 6m0-6 6 6"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    replay: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  });

  function parsePreviewSeconds(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return 0;
    if (/^\d+$/.test(raw)) return Math.min(43200, Number(raw));
    const parts = raw.split(":").map(Number);
    if (parts.length === 2 && parts.every(Number.isFinite) && parts[0] >= 0 && parts[1] >= 0 && parts[1] < 60) {
      return Math.min(43200, parts[0] * 60 + parts[1]);
    }
    if (parts.length === 3 && parts.every(Number.isFinite) && parts.every(n => n >= 0) && parts[1] < 60 && parts[2] < 60) {
      return Math.min(43200, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
    return null;
  }

  function formatPreviewSeconds(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    if (!total) return "";
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = n => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function extractYoutubeId(value) {
    const trimmed = String(value ?? "").trim();
    if (!trimmed) return null;
    if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
    try {
      const url = new URL(trimmed.replace(/^(?!https?:\/\/)/i, "https://"));
      const host = url.hostname.replace(/^(www|m|music)\./, "");
      const [, p, part] = url.pathname.split("/");
      let id;
      if (host === "youtu.be") id = p;
      if (host === "youtube.com" || host === "youtube-nocookie.com") {
        if (p === "watch") id = url.searchParams.get("v");
        if (["shorts", "embed", "live"].includes(p)) id = part;
      }
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  // Beispiele für die lokale Designvorschau. Die Motive liegen in assets/.
  const demos = [
    {
      title: "ClassCraft 2", subtitle: "Staffel 2 · Gemeinsames SMP", badge: "Minecraft Serie",
      category_slug: "classcraft-2", cover: "classcraft", backdrop: "dorf",
      description: "Eine Klasse, ein Server und keine Regeln, die länger als eine Folge halten. In der zweiten Staffel bauen wir unser Dorf auf, suchen Diamanten und verlieren dabei erstaunlich oft unsere Betten.\n\nVom ersten Baum bis zur Kupferkrise: alle Folgen in der richtigen Reihenfolge.",
      videos: [1, 2, 3, 4, 5, 6, 7].map(number => "cc2-" + number),
    },
    {
      title: "ClassCraft 3", subtitle: "Staffel 3 · Neue Welt, neues Chaos", badge: "Minecraft Serie",
      category_slug: "classcraft-3", cover: "gold", backdrop: "classcraft",
      description: "Neue Welt, neue Rüstung, dieselben Leute. Staffel 3 beginnt mit Kupfer und landet ziemlich schnell in der Küche.",
      videos: ["kupfer", "kochen"],
    },
    {
      title: "ManHunt", subtitle: "Einer flieht, alle anderen jagen", badge: "Projekt",
      category_slug: "manhunt", cover: "manhunt", backdrop: "nether",
      description: "Ein Läufer, ein Ziel und eine Gruppe, die ihn auf keinen Fall ankommen lassen will. Drei Folgen Flucht quer durch die Overworld bis in den Nether.",
      videos: ["auftakt", "erwischt", "nether"],
    },
    {
      title: "HüttenParty", subtitle: "Ein Wochenende am Lagerfeuer", badge: "Vlog-Reihe",
      category_slug: "huettenparty", cover: "party", backdrop: "haus",
      description: "Ankommen, Feuer machen, viel zu spät ins Bett. Das ganze Wochenende in der Hütte, vom Best-of bis zum Morgen danach.",
      videos: ["party", "nacht", "morgen"],
    },
  ];

  /* Daten */
  const sortCollections = rows => [...rows].sort((a, b) =>
    a.sort_order - b.sort_order || b.created_at.localeCompare(a.created_at));
  const sortItems = rows => [...rows].sort((a, b) =>
    a.position - b.position || a.created_at.localeCompare(b.created_at));
  const imagePaths = rows => rows.flatMap(row => [row.cover_path, row.backdrop_path]).filter(Boolean);
  const categoryList = () => typeof getCategories === "function" ? getCategories() :
    Object.entries(series).map(([slug, name]) => ({ slug, name,
      parent_group: slug === "vlogs" || slug === "huettenparty" ? "vlogs" : "gaming" }));
  const categoryOf = slug => categoryList().find(category => category.slug === slug);
  const categoryName = slug => categoryOf(slug)?.name || "";
  const belongsTo = (collection, category) => collection.category_slug === category
    || categoryOf(collection.category_slug)?.parent_group === category;
  const countLabel = count => count === 1 ? "1 Folge" : count ? count + " Folgen" : "Noch keine Folgen";
  const host = () => window.vibesStudioHost;

  function reset() {
    version++;
    stopHeroPreview();
    state = emptyState();
    urls = new Map();
    manageFilter = "";
    $("#collection-modal")?.close();
  }

  function setPreview() {
    version++;
    urls = new Map();
    const created_at = "2025-01-01T00:00:00Z";
    state = {
      ready: true,
      collections: demos.map(({ videos, ...demo }, index) =>
        ({ ...demo, id: "demo-" + demo.category_slug, sort_order: index, tag_ids: [], created_at })),
      items: demos.flatMap(demo => demo.videos.map((video_id, position) => ({
        collection_id: "demo-" + demo.category_slug, video_id, position, created_at,
        episode_label: examples.find(video => video.id === video_id)?.episode || "",
      }))),
    };
  }

  async function fetchState(client) {
    const results = await Promise.all([
      client.from("collections").select("*")
        .order("sort_order", { ascending: true }).order("created_at", { ascending: false }),
      client.from("collection_items").select("*")
        .order("position", { ascending: true }).order("created_at", { ascending: true }),
    ]);
    for (const { error } of results) {
      if (!error) continue;
      if (["PGRST205", "42P01"].includes(error.code)) return emptyState();
      throw error;
    }
    return { ready: true, collections: results[0].data, items: results[1].data };
  }

  async function sign(paths, signUrls) {
    if (!paths.length || !signUrls) return new Map();
    try {
      return await signUrls(paths) || new Map();
    } catch {
      return new Map(); // Ohne Adresse erscheint das Bild der ersten Folge.
    }
  }

  async function commitState(next, { signUrls, renew = false, sameAccount = false } = {}) {
    const turn = ++version;
    const incoming = {
      ready: Boolean(next?.ready),
      collections: sortCollections(next?.collections || []),
      items: sortItems(next?.items || []),
    };
    const paths = imagePaths(incoming.collections);
    const kept = new Map(sameAccount ? paths.filter(path => urls.has(path)).map(path => [path, urls.get(path)]) : []);
    const missing = paths.filter(path => !kept.has(path));
    const signed = await sign(renew ? paths : missing, signUrls);
    if (turn !== version) return { changed: false };
    // Ein Bild, das bisher fehlte, zählt als Änderung. Eine erneuerte Adresse nicht.
    const changed = JSON.stringify(incoming) !== JSON.stringify(state) || missing.some(path => signed.get(path));
    for (const [path, url] of signed) if (url) kept.set(path, url);
    state = incoming;
    urls = kept;
    return { changed };
  }

  function normalizeCollection(row) {
    const videos = state.items.filter(item => item.collection_id === row.id).flatMap(item => {
      const video = byId(item.video_id);
      return video ? [{ ...video, episode_label: item.episode_label || "" }] : [];
    });
    return {
      ...row, videos, videoCount: videos.length,
      coverUrl: row.cover ? photo(row.cover) : urls.get(row.cover_path) || "",
      backdropUrl: row.backdrop ? photo(row.backdrop) : urls.get(row.backdrop_path) || "",
    };
  }
  const getAll = () => state.collections.map(normalizeCollection);
  const getOne = id => getAll().find(collection => collection.id === id);
  // Ohne sichtbare Folge ist eine Sammlung nur für Admins interessant.
  const listed = () => getAll().filter(collection => collection.videoCount || account?.is_admin);

  function matchesQuery(query, collection) {
    const fold = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    const text = fold([collection.title, collection.subtitle, collection.badge, collection.description,
      categoryName(collection.category_slug), ...tagNames(collection.tag_ids)].join(" "));
    return fold(query).trim().split(/\s+/).every(term => text.includes(term));
  }

  // Nach einer Änderung im Browser. Der Host verwirft damit auch laufende, ältere Abfragen.
  function publish() {
    version++;
    if (host()?.onCollectionsChanged) host().onCollectionsChanged();
    else render();
  }

  /* Karten und Seiten */
  function artwork(collection, source, attributes = "") {
    const first = collection.videos[0];
    const firstUrl = first ? photo(first.cover) : "";
    const src = source || firstUrl;
    if (!src) return `<span class="collection-blank">${icon("layers")}</span>`;
    const fallback = src !== firstUrl ? firstUrl : first.youtube ? thumbnail(first.youtube) : "";
    return `<img src="${escapeText(src)}" ${fallback && fallback !== src ? `data-fallback="${escapeText(fallback)}"` : ""} ${attributes} alt="">`;
  }
  const cardArt = (collection, attributes = 'loading="lazy"') =>
    artwork(collection, collection.coverUrl || (collection.videoCount ? "" : collection.backdropUrl), attributes);
  const badgeText = collection => `${escapeText(collection.badge)} · ${countLabel(collection.videoCount)}`;
  const sublineText = collection => escapeText(collection.subtitle || categoryName(collection.category_slug));

  const card = collection => `<button class="collection-card" data-open-collection="${collection.id}">
    <span class="collection-art">
      ${cardArt(collection)}
      <span class="collection-badge">${badgeText(collection)}</span>
      <span class="collection-copy"><strong>${escapeText(collection.title)}</strong>
        <span>${sublineText(collection)}</span></span>
    </span>
  </button>`;

  const rowCard = collection => `<button class="collection-row" data-open-collection="${collection.id}">
    <span class="cover">${cardArt(collection)}</span>
    <span class="collection-row-copy"><small>${badgeText(collection)}</small>
      <strong>${escapeText(collection.title)}</strong><span>${sublineText(collection)}</span></span>
    ${icon("right")}
  </button>`;

  function shelfHtml(title, { category = "", maxItems = 5, showLink = true } = {}) {
    const matches = listed().filter(collection => !category || belongsTo(collection, category)).slice(0, maxItems);
    if (!matches.length) return "";
    return `<section class="shelf collections-shelf">
      <div class="section-title"><h2>${escapeText(title)}</h2>
        ${showLink ? `<a href="#sammlungen">Alle anzeigen ${icon("right")}</a>` : ""}</div>
      <div class="collection-grid" style="--cards:${Math.min(5, Math.max(3, matches.length))}">${matches.map(card).join("")}</div>
    </section>`;
  }

  function categoryShelfHtml(categoryId) {
    const matches = listed().filter(collection => belongsTo(collection, categoryId));
    if (!matches.length) return "";
    return `<section class="collections-strip" aria-label="Sammlungen">
      <h2>${matches.length === 1 ? "Sammlung" : "Sammlungen"}</h2>
      <div class="collection-rows">${matches.map(rowCard).join("")}</div></section>`;
  }

  const newButton = () => `<button class="action primary" data-new-collection>${icon("plus")}Sammlung erstellen</button>`;

  function pageHtml() {
    const all = listed();
    const admin = account?.is_admin && state.ready;
    if (!all.length) return `<div class="empty">${icon("layers")}<h2>Noch keine Sammlungen</h2>
      <p>${admin ? "Fasse zusammengehörige Videos zu einer Serie mit eigenem Coverart zusammen."
        : account?.is_admin ? "Bitte zuerst supabase/collections.sql im Supabase SQL Editor ausführen und die Seite neu laden."
        : "Sobald es Serien oder Projekte gibt, findest du sie hier."}</p>
      ${admin ? newButton() : '<a class="action primary" href="#alle">Videos entdecken</a>'}</div>`;
    return `<div class="collections-top"><p>Serien, Staffeln und Projekte am Stück. Alle Folgen in der richtigen Reihenfolge.</p>
      ${admin ? newButton() : ""}</div>
      <div class="collection-grid collection-page">${all.map(card).join("")}</div>`;
  }

  function searchMatchesHtml(query) {
    if (!query?.trim()) return "";
    const matches = listed().filter(collection => matchesQuery(query, collection));
    if (!matches.length) return "";
    return `<section class="collection-hits" aria-label="Sammlungen"><h3>Sammlungen</h3>
      <div class="collection-rows">${matches.map(rowCard).join("")}</div></section>`;
  }

  /* Serien-Vorschau */
  function ensureModal() {
    if (modal?.isConnected) return modal;
    modal = $("#collection-modal");
    if (!modal) {
      modal = document.createElement("dialog");
      modal.id = "collection-modal";
      modal.setAttribute("aria-labelledby", "collection-modal-title");
      document.body.append(modal);
    }
    const dialog = modal;
    const outside = event => {
      if (event.target !== dialog) return false;
      const rect = dialog.getBoundingClientRect();
      return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    };
    let pressed = false;
    dialog.addEventListener("pointerdown", event => pressed = outside(event));
    dialog.addEventListener("click", event => {
      if (pressed && outside(event)) dialog.close();
    });
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      stopHeroPreview();
      openId = null;
      shownHtml = "";
      dialog.replaceChildren();
    });
    return modal;
  }

  /* Netflix-artige Live-Vorschau im Kopfbereich der Sammlung */
  function getPreviewSpec(collectionOrId) {
    const collection = typeof collectionOrId === "string" ? getOne(collectionOrId) : collectionOrId;
    if (!collection) return null;
    const mode = collection.preview_mode || "first";
    if (mode === "off") return null;
    const start = Math.max(0, Number(collection.preview_start) || 0);
    const duration = collection.preview_duration === undefined || collection.preview_duration === null
      ? 45 : Math.max(0, Number(collection.preview_duration) || 0);
    let youtubeId = null;
    if (mode === "youtube") {
      youtubeId = collection.preview_youtube_id || null;
    } else if (mode === "video") {
      youtubeId = collection.videos.find(v => v.id === collection.preview_video_id)?.youtube
        || byId(collection.preview_video_id)?.youtube
        || collection.videos.find(v => v.youtube)?.youtube || null;
    } else {
      youtubeId = collection.videos.find(v => v.youtube)?.youtube || null;
    }
    if (youtubeId) return { kind: "youtube", youtubeId, start, duration };
    // In der lokalen Designvorschau gibt es keine YouTube-IDs: dezente Bild-Vorschau aus den Folgen.
    const frames = [...new Set(collection.videos.flatMap(v => (v.photos || [v.cover]).map(photo)).filter(Boolean))];
    if (frames.length > 1) return { kind: "slideshow", frames };
    return null;
  }

  function stopHeroPreview() {
    if (!heroPreview) return;
    heroPreview.cancelled = true;
    clearTimeout(heroPreview.delayTimer);
    clearTimeout(heroPreview.endTimer);
    clearInterval(heroPreview.slideTimer);
    try { heroPreview.player?.destroy?.(); } catch { /* Ignorieren */ }
    heroPreview.layer?.remove();
    heroPreview.hero?.classList.remove("preview-playing", "preview-paused", "preview-ended");
    heroPreview = null;
  }

  function pauseHeroPreview() {
    if (!heroPreview) return;
    clearTimeout(heroPreview.delayTimer);
    clearTimeout(heroPreview.endTimer);
    if (heroPreview.kind === "youtube") {
      try { heroPreview.player?.pauseVideo?.(); } catch { /* Ignorieren */ }
    }
    if (heroPreview.kind === "slideshow") {
      clearInterval(heroPreview.slideTimer);
      heroPreview.slideTimer = null;
    }
    heroPreview.paused = true;
    syncHeroPreviewControls();
  }

  function syncHeroPreviewControls() {
    if (!heroPreview || !heroPreview.controls?.isConnected) return;
    const { controls, hero, kind, muted, paused, ended, started } = heroPreview;
    hero.classList.toggle("preview-playing", started && !ended);
    hero.classList.toggle("preview-paused", Boolean(paused));
    hero.classList.toggle("preview-ended", Boolean(ended));
    const muteBtn = controls.querySelector("[data-preview-mute]");
    const toggleBtn = controls.querySelector("[data-preview-toggle]");
    const statusPill = controls.querySelector(".preview-pill");
    if (muteBtn) {
      muteBtn.hidden = kind !== "youtube" || !started || ended;
      muteBtn.innerHTML = icon(muted ? "volumeOff" : "volumeOn");
      muteBtn.setAttribute("aria-label", muted ? "Ton einschalten" : "Ton ausschalten");
      muteBtn.setAttribute("aria-pressed", String(!muted));
      muteBtn.title = muted ? "Ton einschalten" : "Ton ausschalten";
    }
    if (toggleBtn) {
      const symbol = ended ? "replay" : paused || !started ? "play" : "pause";
      const label = ended ? "Vorschau wiederholen" : paused || !started ? "Vorschau abspielen" : "Vorschau pausieren";
      toggleBtn.innerHTML = icon(symbol);
      toggleBtn.setAttribute("aria-label", label);
      toggleBtn.title = label;
    }
    if (statusPill) {
      statusPill.hidden = !started || paused || ended;
    }
  }

  function mountHeroYoutube(ctx) {
    const { hero, spec } = ctx;
    if (ctx.cancelled || !hero.isConnected || !modal?.open) return;
    ctx.layer?.remove();
    const layer = document.createElement("div");
    layer.className = "collection-preview-layer";
    const frame = document.createElement("iframe");
    frame.title = "Sammlungs-Vorschau";
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.allow = "autoplay; encrypted-media; picture-in-picture";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    const params = new URLSearchParams({
      autoplay: "1", mute: ctx.muted ? "1" : "0", controls: "0", rel: "0",
      playsinline: "1", fs: "0", disablekb: "1", iv_load_policy: "3",
      enablejsapi: "1", origin: location.origin,
    });
    if (spec.start > 0) params.set("start", String(spec.start));
    if (spec.duration > 0) params.set("end", String(spec.start + spec.duration));
    frame.src = `https://www.youtube-nocookie.com/embed/${spec.youtubeId}?${params}`;
    layer.append(frame);
    hero.prepend(layer);
    ctx.layer = layer;

    loadPlayerApi().then(YT => {
      if (ctx.cancelled || !frame.isConnected || !modal?.open) return;
      ctx.player = new YT.Player(frame, {
        events: {
          onReady({ target }) {
            if (ctx.cancelled) return;
            if (ctx.muted) target.mute();
            else target.unMute();
            if (!ctx.paused && !detail.open) target.playVideo();
          },
          onStateChange({ data }) {
            if (ctx.cancelled || !frame.isConnected) return;
            if (data === 1) { // PLAYING
              ctx.started = true;
              ctx.paused = false;
              ctx.ended = false;
              clearTimeout(ctx.endTimer);
              if (spec.duration > 0) {
                ctx.endTimer = setTimeout(() => {
                  if (ctx.cancelled || ctx.paused) return;
                  try { ctx.player?.pauseVideo?.(); } catch { /* Ignorieren */ }
                  ctx.ended = true;
                  syncHeroPreviewControls();
                }, spec.duration * 1000 + 800);
              }
              syncHeroPreviewControls();
            } else if (data === 2) { // PAUSED
              ctx.paused = true;
              clearTimeout(ctx.endTimer);
              syncHeroPreviewControls();
            } else if (data === 0) { // ENDED
              ctx.ended = true;
              ctx.paused = false;
              clearTimeout(ctx.endTimer);
              syncHeroPreviewControls();
            }
          },
          onError() {
            if (ctx.cancelled) return;
            ctx.controls?.remove();
            stopHeroPreview();
          },
        },
      });
    }).catch(() => {
      // Ohne API läuft das stummgeschaltete Vorschau-Iframe trotzdem an.
      if (ctx.cancelled || !frame.isConnected) return;
      ctx.started = true;
      ctx.paused = false;
      syncHeroPreviewControls();
    });
  }

  function mountHeroSlideshow(ctx) {
    const { hero, spec } = ctx;
    if (ctx.cancelled || !hero.isConnected || !modal?.open) return;
    ctx.layer?.remove();
    const layer = document.createElement("div");
    layer.className = "collection-preview-layer slideshow";
    const img = document.createElement("img");
    img.alt = "";
    img.src = spec.frames[ctx.frameIndex % spec.frames.length];
    layer.append(img);
    hero.prepend(layer);
    ctx.layer = layer;
    ctx.started = true;
    ctx.paused = false;
    ctx.ended = false;
    syncHeroPreviewControls();
    clearInterval(ctx.slideTimer);
    ctx.slideTimer = setInterval(() => {
      if (ctx.cancelled || ctx.paused || detail.open || !img.isConnected) return;
      ctx.frameIndex = (ctx.frameIndex + 1) % spec.frames.length;
      img.classList.add("is-fading");
      setTimeout(() => {
        if (ctx.cancelled || !img.isConnected) return;
        img.src = spec.frames[ctx.frameIndex];
        img.classList.remove("is-fading");
      }, 280);
    }, 3600);
  }

  function startHeroPreview(collection) {
    stopHeroPreview();
    const hero = modal?.querySelector(".collection-hero");
    const spec = getPreviewSpec(collection);
    if (!hero || !spec) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const controls = document.createElement("div");
    controls.className = "collection-preview-controls";
    controls.innerHTML = `<span class="preview-pill" hidden><i></i>Vorschau</span>
      ${spec.kind === "youtube" ? `<button type="button" class="round" data-preview-mute hidden aria-label="Ton einschalten">${icon("volumeOff")}</button>` : ""}
      <button type="button" class="round" data-preview-toggle aria-label="Vorschau steuern">${icon(reduced ? "play" : "pause")}</button>`;
    hero.append(controls);

    const ctx = {
      hero, controls, spec, kind: spec.kind,
      muted: true, paused: reduced, ended: false, started: false,
      cancelled: false, player: null, layer: null,
      delayTimer: null, endTimer: null, slideTimer: null, frameIndex: 0,
    };
    heroPreview = ctx;
    syncHeroPreviewControls();

    controls.addEventListener("click", event => {
      const btn = event.target.closest("button");
      if (!btn || heroPreview !== ctx) return;
      if ("previewMute" in btn.dataset) {
        ctx.muted = !ctx.muted;
        try {
          if (ctx.muted) ctx.player?.mute?.();
          else {
            ctx.player?.unMute?.();
            ctx.player?.setVolume?.(100);
          }
        } catch { /* Ignorieren */ }
        syncHeroPreviewControls();
      } else if ("previewToggle" in btn.dataset) {
        if (ctx.kind === "youtube") {
          if (!ctx.layer) {
            ctx.paused = false;
            mountHeroYoutube(ctx);
          } else if (ctx.ended) {
            ctx.ended = false;
            ctx.paused = false;
            try {
              ctx.player?.seekTo?.(spec.start || 0, true);
              ctx.player?.playVideo?.();
            } catch {
              mountHeroYoutube(ctx);
            }
          } else if (ctx.paused) {
            ctx.paused = false;
            try { ctx.player?.playVideo?.(); } catch { mountHeroYoutube(ctx); }
          } else {
            pauseHeroPreview();
          }
          syncHeroPreviewControls();
        } else {
          if (!ctx.layer || ctx.paused) mountHeroSlideshow(ctx);
          else pauseHeroPreview();
        }
      }
    });

    if (!reduced) {
      ctx.delayTimer = setTimeout(() => {
        if (ctx.cancelled || detail.open) return;
        if (spec.kind === "youtube") mountHeroYoutube(ctx);
        else mountHeroSlideshow(ctx);
      }, 450);
    }
  }

  // Pausiert die Hintergrund-Vorschau automatisch, sobald ein Video im Player (#detail) geöffnet wird.
  new MutationObserver(() => {
    if (detail.open) pauseHeroPreview();
  }).observe(detail, { attributes: true, attributeFilter: ["open"] });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseHeroPreview();
  });

  function years(videos) {
    const all = [...new Set(videos.map(video => String(year(video) || "")).filter(Boolean))].sort();
    return all.length > 1 ? all[0] + "–" + all.at(-1) : all[0] || "";
  }

  const episodeRow = (video, index) => {
    const label = video.episode_label || video.episode || "";
    return `<li><button class="episode" data-collection-play="${video.id}">
      <span class="episode-number" aria-hidden="true">${index + 1}</span>
      <span class="cover">${coverImage(video, 'loading="lazy"')}
        <span class="duration">${escapeText(video.duration)}</span>
        <span class="open-icon">${icon("play")}</span></span>
      <span class="episode-copy">${label ? `<small>${escapeText(label)}</small>` : ""}
        <strong>${escapeText(video.title)}</strong>
        <span class="byline">${escapeText(year(video))}</span>
        ${video.description ? `<span class="episode-text">${escapeText(video.description)}</span>` : ""}</span>
    </button></li>`;
  };

  function previewHtml(collection) {
    const { videos } = collection;
    const first = videos[0];
    const firstLabel = first?.episode_label || first?.episode || "";
    const category = categoryOf(collection.category_slug);
    // Heißt die Sammlung wie ihre Kategorie, steht stattdessen der Bereich in der Zeile.
    const area = category?.name === collection.title ? categoryName(category.parent_group) : category?.name;
    const meta = [area, countLabel(videos.length), years(videos)].filter(Boolean).map(escapeText).join("<i></i>");
    const tags = tagBadges(collection.tag_ids);
    return `<div class="collection-bar">${closeButton}</div>
      <div class="collection-hero">
        ${artwork(collection, collection.backdropUrl || collection.coverUrl)}
        <div class="collection-heading">
          <span class="collection-kicker">${escapeText(collection.badge)}</span>
          <h2 id="collection-modal-title">${escapeText(collection.title)}</h2>
          ${collection.subtitle ? `<p class="collection-tagline">${escapeText(collection.subtitle)}</p>` : ""}
          <div class="meta">${meta}</div>
          <div class="actions">
            ${first ? `<button class="action primary" data-collection-play="${first.id}" autofocus>${icon("play")}${
              firstLabel && firstLabel.length <= 20 ? escapeText(firstLabel) + " abspielen" : "Abspielen"}</button>` : ""}
            ${account?.is_admin ? `<button class="action secondary" data-edit-collection="${collection.id}">${icon("edit")}Bearbeiten</button>` : ""}
          </div>
        </div>
      </div>
      <div class="collection-body">
        ${collection.description ? `<p class="collection-about">${escapeText(collection.description)}</p>` : ""}
        ${tags ? `<div class="collection-tags">${tags}</div>` : ""}
        <div class="collection-list-title"><h3>Folgen</h3>${first ? `<span>${countLabel(videos.length)}</span>` : ""}</div>
        ${first ? `<ol class="episodes">${videos.map(episodeRow).join("")}</ol>` :
          `<div class="collection-empty">${icon("layers")}<p>${account?.is_admin
            ? "Diese Sammlung hat noch keine Folgen. Über „Bearbeiten“ nimmst du Videos auf."
            : "Hier gibt es für dich gerade keine Folgen."}</p></div>`}
      </div>`;
  }

  function openPreview(collectionId) {
    const collection = account && getOne(collectionId);
    if (!collection) return notify("Diese Sammlung ist nicht mehr verfügbar.");
    window.vibesStopCardPreview?.();
    const dialog = ensureModal();
    openId = collectionId;
    dialog.innerHTML = shownHtml = previewHtml(collection);
    shownSpec = JSON.stringify(getPreviewSpec(collection));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    startHeroPreview(collection);
  }

  // Nach jedem Neuzeichnen der Seite auch die offene Vorschau abgleichen, z. B. bei entzogenem Zugriff.
  new MutationObserver(() => {
    if (!openId || !modal?.open) return;
    const collection = account && getOne(openId);
    if (!collection) return modal.close();
    const html = previewHtml(collection);
    const spec = JSON.stringify(getPreviewSpec(collection));
    if (html === shownHtml && spec === shownSpec) return;
    const top = modal.scrollTop;
    stopHeroPreview();
    modal.innerHTML = shownHtml = html;
    shownSpec = spec;
    modal.scrollTop = top;
    startHeroPreview(collection);
  }).observe(app, { childList: true });

  /* Verwaltung */
  const filtered = () => manageFilter.trim() ? getAll().filter(collection => matchesQuery(manageFilter, collection)) : getAll();
  const resultLabel = count => count === 1 ? "1 Sammlung" : count + " Sammlungen";

  function manageRows(collections) {
    if (!collections.length) return `<p class="hint">${manageFilter.trim() ? "Keine Treffer."
      : "Noch keine Sammlungen. Lege z. B. eine für „ClassCraft 2“ an."}</p>`;
    // Beim Filtern fehlen die Nachbarn, deshalb lässt sich nur die vollständige Liste sortieren.
    const sortable = !manageFilter.trim() && collections.length > 1;
    return `<ul class="manage manage-collections">${collections.map((collection, index) => {
      const name = escapeText(collection.title);
      const moveButton = (step, label, symbol, disabled) => `<button class="action secondary" data-collection-move="${step}"
        data-collection-id="${collection.id}" aria-label="${label}: ${name}" title="${label}" ${disabled ? "disabled" : ""}>${icon(symbol)}</button>`;
      return `<li><span class="cover">${cardArt(collection)}</span>
        <div><strong>${name}</strong>
          <span class="byline">${[collection.badge, categoryName(collection.category_slug) || "Ohne Kategorie",
            countLabel(collection.videoCount)].map(escapeText).join(" · ")}</span>
          ${tagBadges(collection.tag_ids)}</div>
        <div class="collection-actions">
          ${sortable ? moveButton(-1, "Nach oben", "up", !index)
            + moveButton(1, "Nach unten", "lower", index === collections.length - 1) : ""}
          <button class="action secondary" data-open-collection="${collection.id}" aria-label="Vorschau: ${name}">${icon("eye")}<span>Vorschau</span></button>
          <button class="action secondary" data-edit-collection="${collection.id}" aria-label="Bearbeiten: ${name}">${icon("edit")}<span>Bearbeiten</span></button>
        </div></li>`;
    }).join("")}</ul>`;
  }

  function manageHtml() {
    if (!state.ready) return '<p class="hint">Für Sammlungen bitte supabase/collections.sql im Supabase SQL Editor ausführen und die Seite neu laden.</p>';
    const collections = filtered();
    return `<div class="section-title"><h2>Sammlungen</h2>${newButton()}</div>
      <p class="hint">Die Reihenfolge gilt für die Startseite und die Seite „Sammlungen“. Freunde sehen eine Sammlung erst, wenn mindestens eine Folge für sie sichtbar ist.</p>
      <label class="field">${icon("search")}<input type="search" id="collection-search" value="${escapeText(manageFilter)}"
        aria-label="Sammlungen filtern" placeholder="Titel, Badge, Kategorie oder Tag …"></label>
      <p id="collection-count" role="status">${resultLabel(collections.length)}</p>
      <div id="collection-list">${manageRows(collections)}</div>`;
  }

  function errorText(failure, uploading = false) {
    const status = Number(failure.statusCode || failure.status);
    if (failure.code === "PGRST116") return "Die Sammlung hat sich geändert oder wurde gelöscht. Bitte lade die Seite neu.";
    if (failure.code === "23503") return "Ein ausgewähltes Video gibt es nicht mehr. Bitte lade die Seite neu.";
    if (failure.code === "23514") return "Die Datenbank hat eine Eingabe abgelehnt. Bitte prüfe die Textlängen.";
    if (["42501", "PGRST204", "PGRST205", "42703", "42P01"].includes(failure.code) || uploading && [400, 403, 404].includes(status)) {
      return "Keine Schreibfreigabe. Prüfe deine Adminrolle und führe supabase/collections.sql im SQL Editor aus.";
    }
    return "Speichern fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.";
  }

  function adopt(row, items) {
    state = {
      ready: true,
      collections: sortCollections([row, ...state.collections.filter(other => other.id !== row.id)]),
      items: sortItems([...state.items.filter(item => item.collection_id !== row.id), ...items]),
    };
  }

  async function move(id, step) {
    const owner = account;
    const client = host()?.getClient();
    const from = state.collections.findIndex(row => row.id === id);
    const to = from + step;
    if (!owner?.is_admin || !client || moving || from < 0 || to < 0 || to >= state.collections.length) return;
    const order = [...state.collections];
    order.splice(to, 0, ...order.splice(from, 1));
    moving = true;
    app.querySelectorAll("[data-collection-move]").forEach(button => button.disabled = true);
    const results = await Promise.all(order.map((row, sort_order) => row.sort_order === sort_order ? null :
      client.from("collections").update({ sort_order }).eq("id", row.id).select().single()));
    moving = false;
    if (owner !== account) return;
    // Auch bei einem Teilfehler den tatsächlich gespeicherten Stand zeigen.
    const updated = new Map(results.filter(result => result?.data).map(({ data }) => [data.id, data]));
    state = { ...state, collections: sortCollections(state.collections.map(row => updated.get(row.id) || row)) };
    publish();
    const failure = results.find(result => result?.error)?.error;
    if (failure) notify(errorText(failure));
    const buttons = [...app.querySelectorAll(`[data-collection-id="${id}"]`)];
    (buttons.find(button => !button.disabled && Number(button.dataset.collectionMove) === step)
      || buttons.find(button => !button.disabled))?.focus({ preventScroll: true });
  }

  // Folgennummer aus Angaben wie „Folge 3“ oder „ClassCraft 3 #2“.
  const episodeNumber = video => Number(`${video.episode || ""} ${video.title}`
    .match(/(?:#|\b(?:folge|episode|teil)\s*)(\d{1,4})\b/i)?.[1]) || 0;
  const suggestedLabel = video => video.episode || (episodeNumber(video) ? "Folge " + episodeNumber(video) : "");
  function inEpisodeOrder(videos) {
    const oldestFirst = [...videos].reverse(); // Der Katalog beginnt mit dem neuesten Video.
    const when = video => video.event || video.date || "";
    return videos.every(episodeNumber) ? oldestFirst.sort((a, b) => episodeNumber(a) - episodeNumber(b))
      : oldestFirst.sort((a, b) => when(a).localeCompare(when(b)));
  }

  const artField = (kind, title, pick, clear) => `<fieldset data-art="${kind}"><legend>${title}</legend>
    <div class="art-frame"><img hidden alt="Vorschau: ${title}">${icon("image")}</div>
    <p class="image-state" role="status"></p>
    <div class="actions image-actions">
      <button type="button" class="action secondary" data-pick>${pick}</button>
      <button type="button" class="action secondary" data-clear>${clear}</button>
      <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="${pick}" hidden>
    </div></fieldset>`;

  function editorFields(row) {
    const categories = [...categoryList()];
    // Eine inzwischen gelöschte Kategorie bleibt auswählbar, damit Speichern sie nicht still entfernt.
    if (row.category_slug && !categoryOf(row.category_slug)) categories.push({ slug: row.category_slug, name: row.category_slug });
    return `<label>Titel<input name="title" value="${escapeText(row.title)}" maxlength="150" required placeholder="z. B. ClassCraft 2"></label>
      <label>Untertitel (optional)<input name="subtitle" value="${escapeText(row.subtitle)}" maxlength="200" placeholder="z. B. Staffel 2 · Gemeinsames SMP"></label>
      <div class="date-fields">
        <label>Badge<input name="badge" value="${escapeText(row.badge)}" maxlength="40" placeholder="Sammlung" list="collection-badges" autocomplete="off"></label>
        <label>Kategorie<select name="category"><option value="">Allgemein / Keine</option>${categories.map(({ slug, name }) =>
          `<option value="${escapeText(slug)}" ${slug === row.category_slug ? "selected" : ""}>${escapeText(name)}</option>`).join("")}</select></label>
      </div>
      <datalist id="collection-badges"><option value="Serie"></option><option value="Minecraft Serie"></option>
        <option value="Staffel 1"></option><option value="Staffel 2"></option><option value="Projekt"></option></datalist>
      <label>Beschreibung (optional)<textarea name="description" rows="5" maxlength="3000">
${escapeText(row.description)}</textarea></label>
      <div class="art-fields">
        ${artField("cover", "Coverart", "Coverart wählen", "Standardbild verwenden")}
        ${artField("backdrop", "Banner für die Vorschau", "Banner wählen", "Coverart verwenden")}
      </div>
      <fieldset class="episode-editor"><legend>Folgen <span data-total></span></legend>
        <ol data-episodes></ol>
        <label class="field">${icon("search")}<input type="search" data-video-search autocomplete="off"
          aria-label="Videos zum Hinzufügen suchen" placeholder="Video suchen und hinzufügen …"></label>
        <div data-video-results></div>
        <button type="button" class="action secondary" data-add-category></button>
      </fieldset>
      <fieldset class="preview-editor"><legend>Vorschau-Video (Netflix-Effekt)</legend>
        <label>Automatische Vorschau beim Öffnen<select name="previewMode">
          <option value="first" ${(row.preview_mode || "first") === "first" ? "selected" : ""}>Automatisch (erste Folge)</option>
          <option value="video" ${row.preview_mode === "video" ? "selected" : ""}>Bestimmte Folge aus dieser Sammlung</option>
          <option value="youtube" ${row.preview_mode === "youtube" ? "selected" : ""}>Eigener YouTube-Trailer / Clip</option>
          <option value="off" ${row.preview_mode === "off" ? "selected" : ""}>Aus (nur Bannerbild)</option>
        </select></label>
        <label data-preview-video hidden>Folge für die Vorschau<select name="previewVideo"></select></label>
        <label data-preview-youtube hidden>YouTube-Link oder ID für den Trailer
          <input name="previewYoutube" value="${escapeText(row.preview_youtube_id ? "https://youtu.be/" + row.preview_youtube_id : "")}"
            placeholder="https://youtu.be/…" autocomplete="off"></label>
        <div class="date-fields" data-preview-timing>
          <label>Startzeit (optional, z. B. 0:30)
            <input name="previewStart" value="${escapeText(formatPreviewSeconds(row.preview_start))}" placeholder="0:00" maxlength="10"></label>
          <label>Vorschau-Dauer<select name="previewDuration">
            ${[[20, "20 Sekunden"], [30, "30 Sekunden"], [45, "45 Sekunden (Standard)"], [60, "60 Sekunden"], [90, "90 Sekunden"], [0, "Komplettes Video"]]
              .map(([sec, lbl]) => `<option value="${sec}" ${(row.preview_duration ?? 45) === sec ? "selected" : ""}>${lbl}</option>`).join("")}
          </select></label>
        </div>
        <small>Startet in der Serien-Vorschau automatisch stumm im Hintergrund – mit 1-Klick-Tonbutton wie bei Netflix.</small>
      </fieldset>
      ${tagsField(row)}`;
  }

  function openEditor(collectionId = null) {
    if (!account?.is_admin) return;
    if (!state.ready) return showPanel("Datenbank aktualisieren", "<p>Bitte zuerst supabase/collections.sql ausführen und neu laden.</p>");
    const owner = account;
    let row = collectionId ? state.collections.find(collection => collection.id === collectionId) : null;
    if (collectionId && !row) return notify("Diese Sammlung ist nicht mehr verfügbar.");
    // Das Formular liegt in #panel. Eine offene Vorschau würde es verdecken.
    const returnToPreview = Boolean(modal?.open);
    modal?.close();
    let items = row ? state.items.filter(item => item.collection_id === row.id) : []; // Stand in der Datenbank
    const episodes = items.map(({ video_id, episode_label }) => ({ video_id, episode_label }));

    showPanel(row ? "Sammlung bearbeiten" : "Sammlung erstellen", `<form id="studio-form" class="collection-form">
      ${editorFields(row || { badge: "Sammlung" })}<div role="alert"></div><div class="editor-buttons">
      <button class="action primary" type="submit">Speichern</button>
      <button class="remove" type="button" ${row ? "" : "hidden"}>Löschen</button></div></form>`, { wide: true });
    const form = $("#studio-form");
    const controls = form.elements;
    const error = form.querySelector('[role="alert"]');
    const submit = form.querySelector('[type="submit"]');
    const remove = form.querySelector(".remove");
    const list = form.querySelector("[data-episodes]");
    const search = form.querySelector("[data-video-search]");
    const results = form.querySelector("[data-video-results]");
    const addCategory = form.querySelector("[data-add-category]");
    const findVideo = id => byId(id) || milestones.find(video => video.id === id);
    const visible = () => form.isConnected && panel.open;

    const art = ["cover", "backdrop"].map(kind => {
      const root = form.querySelector(`[data-art="${kind}"]`);
      return {
        kind, key: kind + "_path", blob: null, blobUrl: "", cleared: false,
        image: root.querySelector("img"), status: root.querySelector(".image-state"),
        pick: root.querySelector("[data-pick]"), clear: root.querySelector("[data-clear]"), file: root.querySelector("input"),
      };
    });
    const stored = part => !part.cleared && row?.[part.key] || "";
    const ownImage = part => part.blobUrl || urls.get(stored(part)) || "";
    function setArt(part, blob, cleared) {
      URL.revokeObjectURL(part.blobUrl);
      Object.assign(part, { blob, cleared, blobUrl: blob ? URL.createObjectURL(blob) : "" });
      drawArt();
    }
    function drawArt() {
      const first = findVideo(episodes[0]?.video_id);
      const standard = ownImage(art[0]) || (first ? photo(first.cover) : "");
      for (const part of art) {
        const src = ownImage(part) || standard;
        part.image.hidden = !src;
        if (src) part.image.src = src;
        part.clear.hidden = !part.blob && !stored(part);
        part.status.textContent = part.blob ? "Neues Bild. Es wird erst beim Speichern übernommen."
          : stored(part) ? (ownImage(part) ? "Eigenes Bild" : "Das eigene Bild ist gerade nicht abrufbar.")
          : row?.[part.key] ? "Das eigene Bild wird beim Speichern entfernt."
          : part.kind === "cover" ? "Standard: Bild der ersten Folge" : "Standard: gleiche Ansicht wie die Coverart";
      }
    }

    function lock(active, label = "Speichern") {
      form.inert = active;
      form.ariaBusy = String(active);
      submit.textContent = label;
    }
    function fail(message) {
      error.textContent = message;
      if (visible()) submit.focus({ preventScroll: true });
      else if (owner === account) notify(message);
    }

    for (const part of art) {
      part.image.onerror = () => part.image.hidden = true;
      part.pick.onclick = () => part.file.click();
      part.clear.onclick = () => {
        setArt(part, null, true);
        part.pick.focus();
      };
      part.file.onchange = async () => {
        const source = part.file.files[0];
        if (!source) return;
        error.textContent = "";
        lock(true, "Bild wird vorbereitet …");
        try {
          const blob = await host().prepareImage(source);
          if (visible()) setArt(part, blob, false);
        } catch (failure) {
          error.textContent = failure.message;
        } finally {
          part.file.value = "";
          lock(false);
        }
      };
    }
    panel.addEventListener("close", () => art.forEach(part => URL.revokeObjectURL(part.blobUrl)), { once: true });

    function drawEpisodes() {
      form.querySelector("[data-total]").textContent = `(${episodes.length})`;
      list.innerHTML = episodes.map((episode, index) => {
        const video = findVideo(episode.video_id);
        const title = escapeText(video ? video.title : "Video nicht verfügbar");
        const button = (attribute, label, symbol, disabled) => `<button type="button" class="round" ${attribute}
          aria-label="${label}: ${title}" title="${label}" ${disabled ? "disabled" : ""}>${icon(symbol)}</button>`;
        return `<li data-index="${index}"><span class="episode-number">${index + 1}</span>
          ${video?.youtube ? `<span class="cover">${coverImage(video, 'loading="lazy"')}</span>` : placeholder()}
          <strong>${title}${video?.planned ? " (In Planung)" : ""}</strong>
          <input data-label value="${escapeText(episode.episode_label)}" maxlength="60" placeholder="z. B. Folge ${index + 1}"
            aria-label="Folgen-Label: ${title}">
          <div class="episode-buttons">
            ${button('data-shift="-1"', "Nach oben", "up", !index)}
            ${button('data-shift="1"', "Nach unten", "lower", index === episodes.length - 1)}
            ${button("data-drop", "Entfernen", "close")}
          </div></li>`;
      }).join("") || '<li class="episode-none">Noch keine Folgen. Suche unten nach Videos oder nimm eine ganze Kategorie auf.</li>';
    }

    const available = () => catalog.filter(video => !episodes.some(episode => episode.video_id === video.id));
    const inCategory = () => available().filter(video => video.project === controls.category.value);
    function drawResults() {
      const query = search.value.trim();
      const found = query ? findVideos(query, available()) : inCategory();
      const more = found.length - 6;
      results.innerHTML = found.slice(0, 6).map(video => `<button type="button" class="video-result" data-add-video="${video.id}">
          <span class="cover">${coverImage(video, 'loading="lazy"')}</span>
          <span><strong>${escapeText(video.title)}</strong>
            <span class="byline">${escapeText(categoryName(video.project))}<i></i>${escapeText(year(video))}</span></span>
          ${icon("plus")}</button>`).join("")
        + (more > 0 ? `<p>${more === 1 ? "1 weiteres Video" : more + " weitere Videos"}. Grenze die Suche ein.</p>` : "")
        + (query && !found.length ? "<p>Keine weiteren Videos gefunden.</p>" : "");
      const count = inCategory().length;
      addCategory.disabled = !count;
      addCategory.innerHTML = `${icon("plus")}Alle Videos dieser Kategorie hinzufügen${count ? ` (${count})` : ""}`;
      addCategory.title = controls.category.value ? "" : "Wähle oben zuerst eine Kategorie.";
    }
    function drawPreviewSettings() {
      const mode = controls.previewMode.value;
      form.querySelector("[data-preview-video]").hidden = mode !== "video";
      form.querySelector("[data-preview-youtube]").hidden = mode !== "youtube";
      form.querySelector("[data-preview-timing]").hidden = mode === "off";
      const currentVal = controls.previewVideo.value || row?.preview_video_id || "";
      const options = episodes.map((ep, idx) => {
        const v = findVideo(ep.video_id);
        return `<option value="${ep.video_id}">${idx + 1}. ${escapeText(v ? v.title : "Video")}</option>`;
      });
      controls.previewVideo.innerHTML = options.join("") || '<option value="">Zuerst oben Folgen hinzufügen</option>';
      if (currentVal && episodes.some(ep => ep.video_id === currentVal)) controls.previewVideo.value = currentVal;
    }
    function drawAll() {
      drawEpisodes();
      drawResults();
      drawArt();
      drawPreviewSettings();
    }
    const add = video => episodes.push({ video_id: video.id, episode_label: suggestedLabel(video) });

    search.oninput = drawResults;
    controls.category.onchange = drawResults;
    controls.previewMode.onchange = drawPreviewSettings;
    // Enter in der Suche nimmt den ersten Treffer auf, statt das Formular zu speichern.
    search.onkeydown = event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const id = search.value.trim() && results.querySelector("[data-add-video]")?.dataset.addVideo;
      if (!id) return;
      add(byId(id));
      search.value = "";
      drawAll();
    };
    list.oninput = event => {
      const index = event.target.closest("[data-index]")?.dataset.index;
      if (index) episodes[index].episode_label = event.target.value;
    };
    // Enter springt zum nächsten Label, damit sich eine Staffel zügig beschriften lässt.
    list.onkeydown = event => {
      if (event.key !== "Enter" || !event.target.matches("[data-label]")) return;
      event.preventDefault();
      event.target.closest("li").nextElementSibling?.querySelector("[data-label]").focus();
    };
    list.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      const index = Number(button.closest("[data-index]").dataset.index);
      const [episode] = episodes.splice(index, 1);
      const shift = Number(button.dataset.shift) || 0;
      if (shift) episodes.splice(index + shift, 0, episode);
      drawAll();
      const target = list.querySelector(`[data-index="${shift ? index + shift : Math.min(index, episodes.length - 1)}"]`);
      const same = shift ? target?.querySelector(`[data-shift="${shift}"]:not(:disabled)`) : target?.querySelector("[data-drop]");
      (same || target?.querySelector("button:not(:disabled)") || addCategory).focus({ preventScroll: true });
    };
    results.onclick = event => {
      const button = event.target.closest("[data-add-video]");
      const video = button && byId(button.dataset.addVideo);
      if (!video) return;
      const index = [...results.children].indexOf(button);
      add(video);
      drawAll();
      const rest = results.querySelectorAll("button");
      rest[Math.min(index, rest.length - 1)]?.focus({ preventScroll: true });
    };
    addCategory.onclick = () => {
      inEpisodeOrder(inCategory()).forEach(add);
      drawAll();
    };
    drawAll();

    function formValues() {
      const tag_ids = new FormData(form).getAll("tags");
      const sameTags = row && row.tag_ids.length === tag_ids.length && row.tag_ids.every(id => tag_ids.includes(id));
      const base = {
        title: controls.title.value.trim(), subtitle: controls.subtitle.value.trim(),
        badge: controls.badge.value.trim() || "Sammlung", category_slug: controls.category.value,
        description: controls.description.value.trim(), tag_ids: sameTags ? row.tag_ids : tag_ids,
      };
      const previewMode = controls.previewMode.value;
      const previewStart = parsePreviewSeconds(controls.previewStart.value);
      if (previewStart === null) throw new Error("Bitte gib die Startzeit als Sekunden oder mm:ss an (z. B. 0:30).");
      const previewDuration = Math.max(0, Math.min(600, Number(controls.previewDuration.value) || 0));
      let previewYoutubeId = null;
      if (previewMode === "youtube") {
        previewYoutubeId = extractYoutubeId(controls.previewYoutube.value);
        if (!previewYoutubeId) throw new Error("Bitte gib einen gültigen YouTube-Link für den Vorschau-Trailer ein.");
      }
      const previewVideoId = previewMode === "video" ? (controls.previewVideo.value || null) : null;
      const hasPreviewCols = Boolean(row && "preview_mode" in row) || state.collections.some(c => "preview_mode" in c);
      const changedPreview = previewMode !== "first" || previewStart !== 0 || previewDuration !== 45
        || Boolean(previewVideoId) || Boolean(previewYoutubeId);
      if (hasPreviewCols || changedPreview) {
        Object.assign(base, {
          preview_mode: previewMode,
          preview_video_id: previewVideoId,
          preview_youtube_id: previewYoutubeId,
          preview_start: previewStart,
          preview_duration: previewDuration,
        });
      }
      return base;
    }

    async function save() {
      const client = host()?.getClient();
      if (form.inert || owner !== account || !owner.is_admin || !client) return;
      error.textContent = "";
      let values;
      try {
        values = formValues();
      } catch (validationError) {
        error.textContent = validationError.message;
        return;
      }
      if (!values.title) {
        error.textContent = "Bitte gib einen Titel ein.";
        controls.title.focus();
        return;
      }
      lock(true, "Wird gespeichert …");
      const created = !row;
      let uploaded = [];
      let uploading = false;
      let written = false;
      const unwrap = ({ data, error: failure }) => {
        if (failure) throw failure;
        written = true;
        return data;
      };
      try {
        // Der Bildpfad enthält die id. Neue Sammlungen deshalb zuerst anlegen.
        if (created) {
          row = unwrap(await client.from("collections").insert(values).select().single());
          remove.hidden = false;
        }
        // Nur geänderte Felder senden, damit parallele Änderungen an anderen Feldern erhalten bleiben.
        const patch = Object.fromEntries(Object.entries(values).filter(([key, value]) => key === "tag_ids"
          ? value.join() !== row.tag_ids.join() : value !== row[key]));
        for (const part of art) {
          if (part.blob) {
            uploading = true;
            const path = `collections/${row.id}/${crypto.randomUUID()}.${part.blob.type === "image/webp" ? "webp" : "jpg"}`;
            const upload = await host().images().upload(path, part.blob, { contentType: part.blob.type, cacheControl: "3600" });
            if (upload.error) throw upload.error;
            uploading = false;
            uploaded.push(path);
            patch[part.key] = path;
          } else if (stored(part) !== (row[part.key] || "")) patch[part.key] = null;
        }
        if (Object.keys(patch).length) {
          let update = client.from("collections").update(patch).eq("id", row.id);
          // Keine zwischenzeitlich geänderten Einschränkungen überschreiben.
          if (patch.tag_ids) update = update.eq("tag_ids", "{" + row.tag_ids.join(",") + "}");
          const previous = row;
          row = unwrap(await update.select().single());
          uploaded = [];
          for (const part of art) {
            if (!(part.key in patch)) continue;
            if (previous[part.key]) host().removeImage(previous[part.key]);
            Object.assign(part, { blob: null, cleared: false });
          }
        }
        const dropped = items.map(item => item.video_id).filter(id => !episodes.some(episode => episode.video_id === id));
        if (dropped.length) {
          unwrap(await client.from("collection_items").delete().eq("collection_id", row.id).in("video_id", dropped));
          items = items.filter(item => !dropped.includes(item.video_id));
        }
        const changes = episodes.map(({ video_id, episode_label }, position) =>
          ({ collection_id: row.id, video_id, position, episode_label: episode_label.trim() })).filter(next => {
          const old = items.find(item => item.video_id === next.video_id);
          return !old || old.position !== next.position || old.episode_label !== next.episode_label;
        });
        if (changes.length) {
          const saved = unwrap(await client.from("collection_items")
            .upsert(changes, { onConflict: "collection_id,video_id" }).select());
          items = [...items.filter(item => !saved.some(next => next.video_id === item.video_id)), ...saved];
        }
        await signNew(row);
        if (owner !== account) return;
        lock(false);
        adopt(row, items);
        if (created) manageFilter = "";
        const stillOpen = visible();
        if (form.isConnected) panel.close();
        publish();
        if (returnToPreview && stillOpen) openPreview(row.id);
        else app.querySelector(`[data-edit-collection="${row.id}"]`)?.focus({ preventScroll: true });
        notify(created ? "Sammlung erstellt" : "Änderungen gespeichert");
      } catch (failure) {
        // Ohne Code ist offen, ob die Änderung ankam. Dann bleiben hochgeladene Bilder liegen.
        if (uploading || failure.code) uploaded.forEach(path => host().removeImage(path));
        const message = errorText(failure, uploading);
        if (written && owner === account) {
          await signNew(row);
          adopt(row, items);
          publish();
          drawArt();
        }
        lock(false);
        fail(written ? "Nur teilweise gespeichert, der Rest steht noch im Formular. " + message : message);
      }
    }

    async function signNew(collection) {
      const signed = await sign(imagePaths([collection]).filter(path => !urls.has(path)), host().signUrls);
      for (const [path, url] of signed) if (url) urls.set(path, url);
    }

    async function removeCollection() {
      const client = host()?.getClient();
      if (form.inert || owner !== account || !owner.is_admin || !client || !row) return;
      if (!confirm(`Sammlung „${row.title}“ wirklich löschen? Die Videos bleiben in der Mediathek.`)) return;
      error.textContent = "";
      lock(true);
      try {
        const { data, error: failure } = await client.from("collections").delete().eq("id", row.id).select().single();
        if (failure) throw failure;
        imagePaths([data]).forEach(path => host().removeImage(path));
        if (owner !== account) return;
        state = {
          ...state, collections: state.collections.filter(other => other.id !== data.id),
          items: state.items.filter(item => item.collection_id !== data.id),
        };
        if (form.isConnected) panel.close();
        publish();
        notify("Sammlung gelöscht");
      } catch (failure) {
        lock(false);
        fail(errorText(failure).replace("Speichern", "Löschen"));
      }
    }

    form.onsubmit = event => { event.preventDefault(); save(); };
    remove.onclick = removeCollection;
  }

  /* Ereignisse */
  document.addEventListener("click", event => {
    const control = event.target.closest("[data-open-collection], [data-edit-collection], [data-new-collection], [data-collection-move], [data-collection-play]");
    if (!control) return;
    const { openCollection, editCollection, newCollection, collectionMove, collectionId, collectionPlay } = control.dataset;
    if (openCollection) openPreview(openCollection);
    else if (editCollection) openEditor(editCollection);
    else if (newCollection !== undefined) openEditor();
    else if (collectionMove) move(collectionId, Number(collectionMove));
    else {
      pauseHeroPreview();
      const video = byId(collectionPlay);
      if (video) showDetail(video);
      else notify("Dieses Video ist nicht mehr verfügbar.");
    }
  });

  app.addEventListener("input", event => {
    if (event.target.id !== "collection-search") return;
    manageFilter = event.target.value;
    const collections = filtered();
    $("#collection-count").textContent = resultLabel(collections.length);
    $("#collection-list").innerHTML = manageRows(collections);
  });

  window.vibesCollections = {
    reset, setPreview, fetchState, commitState, getAll, getPreviewSpec, shelfHtml, categoryShelfHtml,
    pageHtml, searchMatchesHtml, openPreview, manageHtml, openEditor,
  };
})();
