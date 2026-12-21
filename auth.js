// Der Browser steuert die Ansicht. Über Datenzugriff und Freigaben entscheidet Postgres.
(() => {
  const local = ["127.0.0.1", "localhost"].includes(location.hostname) || location.protocol === "file:";
  const baseUrl = new URL("./", location.href).href;
  const gate = $("#gate");
  const statuses = { pending: "Ausstehend", approved: "Freigeschaltet", blocked: "Gesperrt" };
  let client;
  let videoRows = [];
  let renewImages = 0;
  let revision = 0;
  let checking = false;
  let signedIn = false;
  let changeVersion = 0;
  let shownCollections = new Set(); // Zuletzt gezeigte Sammlungen, um entzogenen Zugriff zu erkennen.

  function action(label, run, primary = false) {
    const button = document.createElement("button");
    button.className = "action " + (primary ? "primary" : "secondary");
    button.textContent = label;
    button.onclick = async () => {
      button.disabled = true;
      try {
        await run();
      } finally {
        button.disabled = false;
      }
    };
    return button;
  }

  const collectionIds = () => new Set(window.vibesCollections?.getAll?.().map(collection => collection.id));

  function resetSession(keepCollections = false, keepSupport = false) {
    account = null;
    stopLengthReader();
    saved.clear();
    videoRows = [];
    studio = emptyStudio();
    manageTab = "videos";
    manageQuery = "";
    manageCategory = "all";
    focusQuery = "";
    focusPreviewIndex = 0;
    focusPreviewDevice = null;
    timelineMode = "event";
    window.vibesTimeline?.reset?.();
    if (!keepCollections) window.vibesCollections?.reset?.();
    if (!keepSupport) window.vibesSupport?.reset?.();
    setCategories(defaultCategories);
    setHomeRows(defaultHomeRows);
    setVideos([]);
    for (const modal of [detail, panel, $("#collection-modal")].filter(Boolean)) {
      modal.close();
      modal.replaceChildren();
    }
    app.replaceChildren();
    $("header").hidden = app.hidden = $("footer").hidden = true;
    window.scrollTo(0, 0);
  }

  function showGate(title, message, ...buttons) {
    if (account) resetSession(false);
    gate.hidden = false;
    document.title = title + " · VibesByAndrew";
    $("#gate-title").textContent = title;
    $("#gate-message").textContent = message;
    $("#gate-actions").replaceChildren(...buttons);
  }

  // Der Bucket ist privat. Freigeschaltete Konten bekommen befristete Bildadressen.
  const images = () => client.storage.from("video-thumbnails");
  const imageHours = 2;

  async function signUrls(paths) {
    const unique = [...new Set((paths || []).filter(Boolean))];
    if (!unique.length) return new Map();
    try {
      const { data, error } = await images().createSignedUrls(unique, imageHours * 3600);
      if (error) throw error;
      return new Map((data || []).map(item => [item.path, item.signedUrl]));
    } catch {
      return null;
    }
  }

  async function signImages(rows) {
    const paths = [];
    for (const row of rows) {
      if (row.thumbnail_path) paths.push(row.thumbnail_path);
      if (row.hero_cover_path) paths.push(row.hero_cover_path);
      if (row.image_path) paths.push(row.image_path);
    }
    if (!paths.length) return true;
    const urls = await signUrls(paths);
    if (!urls) return false;
    for (const row of rows) {
      if (row.thumbnail_path) row.thumbnail_url = urls.get(row.thumbnail_path) || row.thumbnail_url;
      if (row.hero_cover_path) row.hero_cover_url = urls.get(row.hero_cover_path) || row.hero_cover_url;
      if (row.image_path) row.image_url = urls.get(row.image_path) || row.image_url;
    }
    return true;
  }

  async function signAllImages(rows) {
    if (await signImages(rows)) renewImages = Date.now() + imageHours / 2 * 3600000;
  }

  function enter(member, rows = [], state = emptyStudio(), { keepCollections = false, keepSupport = false } = {}) {
    if (account) resetSession(keepCollections, keepSupport);
    videoRows = rows;
    studio = state;
    if (!member.preview) {
      setCategories(state.editorReady ? state.categories : defaultCategories);
      setHomeRows(state.editorReady ? state.homeRows : defaultHomeRows);
    }
    setVideos(rows, member.preview);
    account = member;
    saved = readList();
    shownCollections = collectionIds();
    gate.hidden = true;
    $("header").hidden = app.hidden = $("footer").hidden = false;
    render();
    updateHeader();
  }

  const reload = () => action("Erneut versuchen", () => location.reload(), true);
  const logout = () => action("Abmelden", async () => {
    revision++;
    signedIn = false;
    checking = false;
    showGate("Bis bald!", "Du wirst abgemeldet.");
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
      welcome();
    } catch {
      showGate("Abmeldung fehlgeschlagen", "Prüfe deine Verbindung und versuche es erneut.", logout());
    }
  });

  function welcome(message = "Melde dich mit Google an. Beim ersten Mal schickst du Andrew damit eine Anfrage für die Mediathek.") {
    signedIn = false;
    const login = action("Mit Google anmelden", async () => {
      try {
        const { error } = await client.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: baseUrl, queryParams: { prompt: "select_account" } },
        });
        if (error) throw error;
      } catch {
        welcome("Google konnte nicht geöffnet werden. Prüfe deine Verbindung und die Login-Einstellungen.");
      }
    });
    login.className = "action google";
    showGate("Willkommen!", message, login);
  }

  const isMissingTable = error => error && ["PGRST205", "42P01"].includes(error.code);

  // Bei geänderten Gruppen liefert dieselbe Abfrage eine andere Auswahl.
  // Nur bei Änderungen neu zeichnen, damit der Player und offene Formulare erhalten bleiben.
  async function loadLibrary(member, request) {
    const version = changeVersion;
    const videos = await client.from("videos").select("*").order("created_at", { ascending: false });
    if (videos.error) throw videos.error;
    if (request !== revision) return;
    const rows = videos.data;
    const next = emptyStudio();
    const posts = await client.from("posts").select("*").order("created_at", { ascending: false });
    if (posts.error && !isMissingTable(posts.error)) throw posts.error;
    if (!posts.error) {
      next.ready = true;
      next.posts = posts.data;
      const [catsRes, rowsRes] = await Promise.all([
        client.from("categories").select("*").order("sort_order").order("name"),
        client.from("home_rows").select("*").order("position").order("created_at"),
      ]);
      if (catsRes.error && !isMissingTable(catsRes.error)) throw catsRes.error;
      if (rowsRes.error && !isMissingTable(rowsRes.error)) throw rowsRes.error;
      if (!catsRes.error && !rowsRes.error) {
        next.editorReady = true;
        next.categories = catsRes.data || [];
        next.homeRows = rowsRes.data || [];
      }
      if (member.is_admin) {
        const [tags, groups, members] = await Promise.all([
          client.from("video_tags").select("*").order("name"),
          client.from("audience_groups").select("*").order("name"),
          client.from("members").select("id,email,status").eq("is_admin", false).order("email")
        ]);
        if (tags.error || groups.error || members.error) throw new Error("Verwaltung");
        Object.assign(next, { tags: tags.data, groups: groups.data, members: members.data });
      }
    }
    const [colState, supportState] = await Promise.all([
      window.vibesCollections?.fetchState ? window.vibesCollections.fetchState(client) : null,
      window.vibesSupport?.fetchState ? window.vibesSupport.fetchState(client) : null,
    ]);
    if (request !== revision || version !== changeVersion) return;
    const same = account?.id === member.id && account.is_admin === member.is_admin && account.email === member.email;
    const previous = new Map(videoRows.map(row => [row.id, row]));
    const previousPosts = new Map(studio.posts.map(post => [post.id, post]));
    const stripUrls = (key, value) => (key === "thumbnail_url" || key === "hero_cover_url" || key === "image_url") ? undefined : value;
    const baseChanged = !same || JSON.stringify(next, stripUrls) !== JSON.stringify(studio, stripUrls) ||
      JSON.stringify(rows) !== JSON.stringify(videoRows, stripUrls);
    const renew = Date.now() >= renewImages;
    const colCommit = colState && window.vibesCollections?.commitState
      ? await window.vibesCollections.commitState(colState, { signUrls: async p => (await signUrls(p)) || new Map(), renew: renew || !same, sameAccount: same })
      : { changed: false };
    if (request !== revision || version !== changeVersion) return;
    const supportCommit = supportState && window.vibesSupport?.commitState
      ? window.vibesSupport.commitState(supportState)
      : { changed: false };
    const nextCollections = collectionIds();
    const lostCollection = [...shownCollections].some(id => !nextCollections.has(id));
    const changed = baseChanged || Boolean(colCommit?.changed) || Boolean(supportCommit?.changed) || lostCollection;
    if (!changed && !renew) return;
    for (const row of rows) {
      const old = previous.get(row.id);
      if (same && old?.thumbnail_path === row.thumbnail_path && old?.thumbnail_url) row.thumbnail_url = old.thumbnail_url;
      if (same && old?.hero_cover_path === row.hero_cover_path && old?.hero_cover_url) row.hero_cover_url = old.hero_cover_url;
    }
    for (const post of next.posts) {
      const old = previousPosts.get(post.id);
      if (same && old?.image_path === post.image_path && old?.image_url) post.image_url = old.image_url;
    }
    if (renew || !same) await signAllImages([...rows, ...next.posts]);
    else {
      const needsSign = [
        ...rows.filter(row => (row.thumbnail_path && !row.thumbnail_url) || (row.hero_cover_path && !row.hero_cover_url)),
        ...next.posts.filter(post => post.image_path && !post.image_url),
      ];
      if (needsSign.length) await signImages(needsSign);
    }
    if (request !== revision || version !== changeVersion) return;
    if (!same) return enter(member, rows, next, { keepCollections: Boolean(colState), keepSupport: Boolean(supportState) });
    const visible = new Set(rows.map(row => row.id));
    const lostAccess = lostCollection || videoRows.some(row => !visible.has(row.id));
    if (lostAccess) {
      window.vibesStopCardPreview?.();
      for (const modal of [detail, panel, $("#collection-modal")].filter(Boolean)) {
        modal.close();
        modal.replaceChildren();
      }
    }
    shownCollections = nextCollections;
    const currentSlide = slide;
    studio = next;
    videoRows = rows;
    setCategories(next.editorReady ? next.categories : defaultCategories);
    setHomeRows(next.editorReady ? next.homeRows : defaultHomeRows);
    setVideos(rows);
    if (!changed) {
      slide = currentSlide;
      return;
    }
    saved = readList();
    render();
  }

  function applyChange(table, row, remove = false) {
    changeVersion++;
    const replace = (items, key = "id") => {
      const rest = items.filter(item => item[key] !== row[key]);
      return remove ? rest : [row, ...rest];
    };
    if (table === "videos") {
      videoRows = replace(videoRows).sort((a, b) => b.created_at.localeCompare(a.created_at));
      setVideos(videoRows);
      saved = readList();
      if (!remove && !row.youtube_id) videoFilter = "plans";
    } else if (table === "categories") {
      studio.categories = replace(studio.categories, "slug")
        .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || a.name.localeCompare(b.name, "de"));
      setCategories(studio.categories);
    } else if (table === "home_rows") {
      studio.homeRows = replace(studio.homeRows)
        .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
      setHomeRows(studio.homeRows);
    } else {
      const key = { video_tags: "tags", audience_groups: "groups", posts: "posts", members: "members" }[table];
      studio[key] = replace(studio[key]);
      if (key === "tags" || key === "groups") studio[key].sort((a, b) => a.name.localeCompare(b.name, "de"));
    }
    render();
  }

  // Auf dem Server gespeicherten Status erneut prüfen, auch bei unverändertem JWT.
  async function checkAccess() {
    const request = ++revision;
    checking = true;
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (request !== revision) return;
      if (error) throw error;
      if (!session) return welcome();
      signedIn = true;
      if (account && account.id !== session.user.id) showGate("Einen Moment …", "Konto wird gewechselt.");
      const result = await client.from("members").select("id,email,status,is_admin")
        .eq("id", session.user.id).single();
      if (request !== revision) return;
      if (result.error) throw result.error;
      const member = result.data;
      if (member.status === "approved") {
        await loadLibrary(member, request);
        return;
      }
      const blocked = member.status === "blocked";
      showGate(blocked ? "Zugang gesperrt" : "Anfrage gesendet",
        blocked ? "Dieses Konto hat keinen Zugriff. Bei Fragen melde dich bei Andrew."
          : "Andrew muss dein Konto (" + member.email + ") noch freischalten. Die Seite prüft das automatisch.",
        action("Status prüfen", checkAccess, true), logout());
    } catch (failure) {
      console.error("checkAccess failed:", failure);
      const hint = failure?.code || failure?.name || "";
      if (request === revision) showGate("Zugang nicht bestätigt",
        "Prüfe die Internetverbindung. Bei der Ersteinrichtung müssen das SQL-Skript und der Google-Login eingerichtet sein."
          + (hint ? " (" + hint + ")" : ""),
        action("Erneut prüfen", checkAccess, true), logout());
    } finally {
      if (request === revision) checking = false;
    }
  }

  function youtubeId(value) {
    try {
      const url = new URL(value.trim().replace(/^(?!https?:\/\/)/i, "https://"));
      const host = url.hostname.replace(/^(www|m|music)\./, "");
      const [, path, part] = url.pathname.split("/");
      let id;
      if (host === "youtu.be") id = path;
      if (host === "youtube.com" || host === "youtube-nocookie.com") {
        if (path === "watch") id = url.searchParams.get("v");
        if (["shorts", "embed", "live"].includes(path)) id = part;
      }
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  const videoFields = (row = {}, plan = false, datesFirst = false) => `
        <label>Titel<input name="videoTitle" maxlength="150" value="${escapeText(row.title || "")}"
          ${plan ? 'required placeholder="Titel des geplanten Videos"' : 'placeholder="Wird von YouTube übernommen"'}></label>
        <label>Kategorie<select name="project">${getCategories().map(cat =>
          `<option value="${escapeText(cat.slug)}" ${cat.slug === row.project ? "selected" : ""}>${escapeText(cat.name)}</option>`).join("")}</select></label>
        <label>Beschreibung (optional)<textarea name="description" rows="${row.id ? 5 : 3}" maxlength="1500">
${escapeText(row.description || "")}</textarea></label>
        ${datesFirst ? "" : dateFields(row, plan)}
        ${datesFirst ? "" : tagsField(row)}
        ${plan || datesFirst ? "" : '<div role="alert"></div>'}`;

  function addVideo() {
    if (!account?.is_admin) return;
    const owner = account;
    if (!studio.ready) return showPanel("Datenbank aktualisieren", "<p>Bitte zuerst supabase/studio.sql ausführen und neu laden.</p>");
    showPanel("Video hinzufügen", `
      <form id="video-form">
        <label>YouTube-Link<input name="link" type="text" inputmode="url" required autofocus
          placeholder="https://youtu.be/…" autocomplete="off"></label>
        <div class="video-info">
          <img hidden alt="Vorschaubild">
          <span role="status">Für nicht gelistete Videos muss YouTube das Einbetten erlauben.</span>
        </div>
        ${videoFields()}
        <div class="editor-buttons"><button class="action primary" type="submit">Video hinzufügen</button></div>
      </form>`);
    const form = $("#video-form");
    const { link, videoTitle, project, description } = form.elements;
    const status = form.querySelector('[role="status"]');
    const error = form.querySelector('[role="alert"]');
    const image = form.querySelector("img");
    const submit = form.querySelector("button");
    let current, timer, lookup;
    link.oninput = () => {
      const id = youtubeId(link.value);
      error.textContent = "";
      if (current === id) return;
      current = id;
      clearTimeout(timer);
      lookup?.abort();
      videoTitle.value = "";
      image.hidden = true;
      submit.disabled = true;
      if (!id) {
        status.textContent = "Füge einen vollständigen YouTube-Videolink ein.";
        return;
      }
      if (videoRows.some(row => row.youtube_id === id)) {
        status.textContent = "Dieses Video ist schon in der Mediathek.";
        return;
      }
      image.src = thumbnail(id);
      image.hidden = false;
      status.textContent = "Titel wird geladen …";
      const controller = new AbortController();
      lookup = controller;
      const { signal } = controller;
      timer = setTimeout(async () => {
        if (!form.isConnected) return;
        const timeout = setTimeout(() => controller.abort(), 6500);
        try {
          const response = await fetch("https://www.youtube.com/oembed?format=json&url=" +
            encodeURIComponent("https://www.youtube.com/watch?v=" + id), { signal });
          if (!response.ok) throw new Error();
          const data = await response.json();
          if (!data.title || signal.aborted) throw new Error();
          if (!videoTitle.value.trim()) videoTitle.value = data.title.slice(0, 150);
          status.textContent = "Du kannst den Titel vor dem Speichern ändern.";
        } catch {
          if (lookup === controller) status.textContent = "Titel nicht verfügbar. Prüfe den Link und gib den Titel selbst ein.";
        } finally {
          clearTimeout(timeout);
          if (lookup === controller) submit.disabled = false;
        }
      }, 300);
    };
    submit.disabled = true;
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || !current || owner !== account) return;
      const title = videoTitle.value.trim();
      if (!title) {
        error.textContent = "Bitte gib einen Titel ein.";
        videoTitle.focus();
        return;
      }
      error.textContent = "";
      const row = { title, youtube_id: current, project: project.value, description: description.value.trim(), ...videoMetadata(form) };
      submit.disabled = link.disabled = true;
      submit.textContent = "Wird gespeichert …";
      try {
        const { data, error: failure } = await client.from("videos").insert(row).select().single();
        if (failure) throw failure;
        if (owner !== account) return;
        manageQuery = "";
        applyChange("videos", data);
        if (form.isConnected) panel.close();
        if (!["startseite", "verwalten"].includes(route())) location.hash = "startseite";
        window.scrollTo(0, 0);
        notify("Video hinzugefügt");
      } catch (failure) {
        error.textContent = failure.code === "23505" ? "Dieses Video ist schon in der Mediathek."
          : ["42501", "PGRST204", "42703"].includes(failure.code) ?
            "Keine Schreibfreigabe. Prüfe deine Adminrolle und führe supabase/videos.sql im SQL Editor aus."
            : "Speichern fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.";
      } finally {
        submit.disabled = link.disabled = false;
        submit.textContent = "Video hinzufügen";
      }
    };
  }

  // Verkleinert das Bild im Browser. Dabei fallen auch Aufnahmeort und andere Metadaten weg.
  async function prepareImage(file) {
    if (file.size > 50 * 1024 * 1024) throw new Error("Das Bild ist größer als 50 MB.");
    const bitmap = await createImageBitmap(file).catch(() => {
      throw new Error("Dieses Bild lässt sich nicht öffnen. Nimm eine JPG-, PNG- oder WebP-Datei.");
    });
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const encode = (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
    let blob;
    for (const quality of [.9, .8, .65]) { // Detailreiche Bilder stärker komprimieren, bis sie in den Bucket passen.
      blob = await encode("image/webp", quality);
      if (blob?.type !== "image/webp") blob = await encode("image/jpeg", quality); // Safari erzeugt kein WebP.
      if (!blob || blob.size <= 2 * 1024 * 1024) break;
    }
    if (!blob) throw new Error("Das Bild konnte nicht verarbeitet werden.");
    if (blob.size > 2 * 1024 * 1024) throw new Error("Das Bild ist auch verkleinert zu groß. Nimm ein anderes Bild.");
    return blob;
  }

  const removeImage = path => images().remove([path]).catch(() => {});

  function saveError(failure, uploading) {
    if (failure.code === "PGRST116") return "Das Video oder die Freigabe hat sich geändert. Lade die Seite neu.";
    const status = Number(failure.statusCode || failure.status);
    if (["42501", "PGRST204", "42703"].includes(failure.code) || uploading && [400, 403, 404].includes(status)) {
      return "Keine Schreibfreigabe. Prüfe deine Adminrolle und führe die aktuellen SQL-Skripte im SQL Editor aus.";
    }
    return "Speichern fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.";
  }

  function nextFeaturedOrder() {
    return Math.max(-1, ...videoRows.filter(r => r.featured).map(r => Number(r.featured_order) || 0)) + 1;
  }

  // Hilfsfunktion: extrahiert klickbare Wort-Chips aus einem Titel (inkl. „Vlog“ aus Komposita wie „LeipzigVlog“).
  function titleWordChips(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    const chips = [];
    const seen = new Set();
    const push = word => {
      const key = word.toLowerCase();
      if (!word || seen.has(key)) return;
      seen.add(key);
      chips.push(word);
    };
    for (const w of words) {
      push(w);
      const vlogMatch = w.match(/(vlog)$/i);
      if (vlogMatch && w.length > 4) push(vlogMatch[1]);
    }
    return chips;
  }

  // Visueller Live-Editor für „Im Fokus“: Schrift, Wort-Presets (Schweden Vlog u. v. m.), separates Coverart
  // und getrenntes Bild-Layout für PC und Handy mit Live-Vorschau beider Geräte.
  function editHero(id) {
    const row = videoRows.find(video => video.id === id);
    const video = byId(id);
    if (!account?.is_admin || !row || !row.youtube_id || !video) return;
    if (!studio.editorReady) {
      return showPanel("Datenbank aktualisieren", "<p>Für den „Im Fokus“-Editor bitte zuerst <code>supabase/editor.sql</code> im Supabase SQL Editor ausführen und neu laden.</p>");
    }
    const owner = account;
    const initial = normalizeHeroStyle(row.hero_style, video);
    const state = {
      featured: Boolean(row.featured),
      hero_position: safeHeroPosition(row.hero_position),
      style: { ...initial },
    };
    let pickedHero = null;
    let pickedHeroUrl = null;
    let resetHeroCover = false;
    // Vorschau: "desktop" | "phone" | "both". target = Layout, das Regler und Presets gerade ändern.
    let view = matchMedia("(max-width: 680px)").matches ? "phone"
      : matchMedia("(min-width: 1000px)").matches ? "both" : "desktop";
    let target = view === "both" ? "phone" : view;
    let presetTarget = "";
    let pan = null;
    const deviceLabel = kind => kind === "phone" ? "Handy" : "PC";

    showPanel("Im Fokus gestalten", `
      <form id="hero-form">
        <div class="hero-designer" id="hero-designer">
          <div class="hero-view-bar">
            <div class="seg" role="group" aria-label="Vorschau">
              <button type="button" data-hero-view="desktop">${icon("monitor")}PC</button>
              <button type="button" data-hero-view="phone">${icon("phone")}Handy</button>
              <button type="button" class="seg-both" data-hero-view="both">${icon("layers")}Beide</button>
            </div>
            <span class="hero-view-hint" id="hero-view-hint"></span>
          </div>
          <div class="hero-sims" id="hero-sims"></div>
        </div>

        <label class="tick featured-toggle">
          <input type="checkbox" name="featured" ${state.featured ? "checked" : ""}>
          Dieses Video auf der Startseite unter „Im Fokus“ anzeigen
        </label>

        <fieldset class="hero-layout">
          <legend>Coverart &amp; Bildausschnitt</legend>
          <p class="image-state" id="hero-image-state" role="status"></p>
          <div class="actions image-actions">
            <button type="button" class="action secondary" data-hero-pick>${icon("image")}Eigenes Fokus-Coverart wählen</button>
            <button type="button" class="action secondary" data-hero-reset>Video-Thumbnail verwenden</button>
            <input type="file" name="heroFile" accept="image/jpeg,image/png,image/webp" aria-label="Eigenes Fokus-Coverart" hidden>
          </div>

          <div class="layout-head">
            <span class="sub-label">Layout bearbeiten für</span>
            <div class="seg" role="group" aria-label="Layout bearbeiten für">
              <button type="button" data-hero-target="desktop">${icon("monitor")}PC</button>
              <button type="button" data-hero-target="phone">${icon("phone")}Handy</button>
            </div>
            <span class="layout-tip" id="hero-layout-tip"></span>
          </div>

          <div class="hero-subrow" data-layout="phone">
            <span class="sub-label">Darstellung auf dem Handy</span>
            <div class="mode-grid">${Object.entries(HERO_MOBILE_MODES).map(([key, info]) =>
              `<button type="button" class="mode-card" data-hero-mode="${key}">
                <span class="mode-icon mode-${key}" aria-hidden="true"><i></i></span>
                <strong>${info.label}</strong><small>${escapeText(info.desc)}</small>
              </button>`).join("")}</div>
          </div>

          <div class="hero-subrow" data-layout="crop">
            <span class="sub-label">Schnell-Presets</span>
            <div class="choices compact" id="hero-pos-choices"></div>
          </div>
          <div class="range-grid" data-layout="crop">
            <label class="range-field"><span>Horizontal <output id="hero-out-x"></output></span>
              <input type="range" name="layoutX" min="0" max="100" step="1"></label>
            <label class="range-field"><span>Vertikal <output id="hero-out-y"></output></span>
              <input type="range" name="layoutY" min="0" max="100" step="1"></label>
            <label class="range-field"><span>Zoom <output id="hero-out-zoom"></output></span>
              <input type="range" name="layoutZoom" min="100" max="${Math.round(HERO_ZOOM_MAX * 100)}" step="1"></label>
          </div>
          <p class="layout-note" data-layout="framed">Das Handy zeigt das komplette 16:9-Bild unter der Kopfzeile – nichts wird abgeschnitten. Titel und Buttons stehen darunter.</p>

          <div class="hero-subrow" data-layout="phone">
            <span class="sub-label">Abdunklung hinter dem Titel</span>
            <div class="choices compact" id="hero-scrim-choices">${Object.entries(HERO_SCRIMS).map(([key, label]) =>
              `<button type="button" data-hero-scrim="${key}">${label}</button>`).join("")}</div>
          </div>

          <div class="actions image-actions layout-actions">
            <button type="button" class="action secondary" data-hero-copy-desktop data-layout="phone">${icon("monitor")}PC-Ausschnitt auf Handy übernehmen</button>
            <button type="button" class="action secondary" data-hero-layout-reset></button>
          </div>
          <small>Coverart und Layout gelten nur für das große Startbild. PC- und Handy-Layout werden getrennt gespeichert, das Thumbnail in den Videoreihen bleibt unberührt.</small>
        </fieldset>

        <fieldset>
          <legend>Schrift &amp; Presets</legend>
          <div class="date-fields">
            <label>Anzeige-Titel (optional)
              <input name="heroTitle" maxlength="150" value="${escapeText(state.style.title)}" placeholder="${escapeText(video.title.split(" | ")[0])}">
            </label>
            <label>Kopfzeile (Eyebrow)
              <input name="heroEyebrow" maxlength="40" value="${escapeText(state.style.eyebrow)}" placeholder="Leer = keine Kopfzeile">
            </label>
          </div>

          <div class="hero-subrow">
            <span class="sub-label">Wort oder Teil hervorheben (z. B. „Vlog“)</span>
            <div class="word-chips" id="hero-word-chips"></div>
            <input name="accentText" maxlength="60" value="${escapeText(state.style.accent_text === "__ALL__" ? "" : state.style.accent_text)}"
              placeholder="Oder beliebiges Wort / Textteil tippen, z. B. Vlog">
          </div>

          <div class="hero-subrow">
            <span class="sub-label">Akzent-Preset (für das gewählte Wort)</span>
            <div class="preset-grid" id="hero-accent-presets"></div>
          </div>

          <div class="hero-subrow">
            <span class="sub-label">Hauptschrift (Titel-Stil)</span>
            <div class="style-grid" id="hero-title-styles">${Object.entries(HERO_TITLE_STYLES).map(([key, info]) =>
              `<button type="button" class="style-card" data-title-style="${key}" aria-pressed="${state.style.title_style === key}">
                <span class="style-sample hero-style-${key}">Eichstätt</span>
                <small>${info.label}</small>
              </button>`).join("")}</div>
          </div>

          <div class="hero-controls-row">
            <div class="hero-subrow">
              <span class="sub-label">Schriftgröße</span>
              <div class="choices compact" id="hero-size-choices">${Object.entries(HERO_SIZES).map(([key, label]) =>
                `<button type="button" data-hero-size="${key}" aria-pressed="${state.style.size === key}">${label}</button>`).join("")}</div>
            </div>
            <div class="hero-subrow">
              <span class="sub-label">Akzentfarbe</span>
              <div class="swatch-row" id="hero-color-swatches">
                ${HERO_COLORS.map(hex => `<button type="button" class="swatch" data-hero-color="${hex}" style="--sw:${hex}"
                  aria-label="Farbe ${hex}" aria-pressed="${state.style.color.toLowerCase() === hex}"></button>`).join("")}
                <label class="swatch custom-swatch" title="Eigene Farbe wählen">
                  <input type="color" name="heroColor" value="${state.style.color}" aria-label="Eigene Akzentfarbe">
                </label>
              </div>
            </div>
          </div>
        </fieldset>

        <div role="alert"></div>
        <div class="editor-buttons">
          <button class="action primary" type="submit">Speichern</button>
          <button class="action secondary" type="button" data-hero-style-reset>Schrift zurücksetzen</button>
        </div>
      </form>`, { wide: true, sheet: "hero" });

    const form = $("#hero-form");
    const { featured, heroFile, heroTitle, heroEyebrow, accentText, heroColor, layoutX, layoutY, layoutZoom } = form.elements;
    const designer = $("#hero-designer");
    const simsBox = $("#hero-sims");
    const viewHint = $("#hero-view-hint");
    const layoutTip = $("#hero-layout-tip");
    const posChoices = $("#hero-pos-choices");
    const outX = $("#hero-out-x");
    const outY = $("#hero-out-y");
    const outZoom = $("#hero-out-zoom");
    const imageState = $("#hero-image-state");
    const wordChipsBox = $("#hero-word-chips");
    const presetGrid = $("#hero-accent-presets");
    const pickBtn = form.querySelector("[data-hero-pick]");
    const resetBtn = form.querySelector("[data-hero-reset]");
    const layoutResetBtn = form.querySelector("[data-hero-layout-reset]");
    const resetStyleBtn = form.querySelector("[data-hero-style-reset]");
    const submitBtn = form.querySelector('[type="submit"]');
    const error = form.querySelector('[role="alert"]');
    // Neu skalieren, wenn sich die Breite ändert (Fenster, Scrollleiste). rAF vermeidet ResizeObserver-Schleifen.
    let stageWidth = 0;
    const resizer = typeof ResizeObserver === "function" ? new ResizeObserver(entries => {
      const width = Math.round(entries[0].contentRect.width);
      if (width === stageWidth) return;
      stageWidth = width;
      requestAnimationFrame(() => window.vibesFitHeroSims?.(designer));
    }) : null;
    resizer?.observe(designer);

    panel.addEventListener("close", () => {
      URL.revokeObjectURL(pickedHeroUrl);
      resizer?.disconnect();
    }, { once: true });

    function currentDisplayTitle() {
      return state.style.title.trim() || video.title.split(" | ")[0];
    }

    function currentBackdropSrc() {
      if (pickedHeroUrl) return pickedHeroUrl;
      if (resetHeroCover) return photo(video.cover);
      return video.heroCover || photo(video.cover);
    }

    // Layout-Werte des gerade bearbeiteten Geräts (PC: hero_position + desktopZoom, Handy: mobilePos + mobileZoom).
    const targetPos = () => target === "phone" ? state.style.mobilePos : state.hero_position;
    const targetZoom = () => safeHeroZoom(target === "phone" ? state.style.mobileZoom : state.style.desktopZoom);
    function setPos(device, pos) {
      if (device === "phone") state.style.mobilePos = safeHeroPosition(pos, HERO_DEFAULT_POS_M);
      else state.hero_position = safeHeroPosition(pos);
    }
    function setZoom(device, zoom) {
      if (device === "phone") state.style.mobileZoom = safeHeroZoom(zoom);
      else state.style.desktopZoom = safeHeroZoom(zoom);
    }
    const panEnabled = device => device !== "phone" || state.style.mobileMode !== "framed";

    function syncWordChips() {
      const display = currentDisplayTitle();
      const chips = titleWordChips(display);
      const selected = state.style.accent_text;
      wordChipsBox.innerHTML = [
        `<button type="button" class="word-chip" data-word-chip="" aria-pressed="${!selected}">Keines</button>`,
        ...chips.map(w => `<button type="button" class="word-chip" data-word-chip="${escapeText(w)}"
          aria-pressed="${selected.toLowerCase() === w.toLowerCase()}">${escapeText(w)}</button>`),
        `<button type="button" class="word-chip" data-word-chip="__ALL__" aria-pressed="${selected === "__ALL__"}">Ganzer Titel</button>`,
      ].join("");
    }

    function syncPresetCards() {
      const sampleWord = state.style.accent_text && state.style.accent_text !== "__ALL__"
        ? state.style.accent_text.slice(0, 12) : "Vlog";
      presetGrid.innerHTML = Object.entries(HERO_ACCENT_PRESETS).map(([key, info]) => {
        const sample = key === "none"
          ? `<span class="preset-plain">${escapeText(sampleWord)}</span>`
          : `<em class="hero-accent accent-${key}">${escapeText(sampleWord)}</em>`;
        return `<button type="button" class="preset-card" data-accent-preset="${key}" style="--hero-accent:${state.style.color}"
          aria-pressed="${state.style.accent_preset === key}">
          <span class="preset-sample">${sample}</span>
          <strong>${info.label}</strong>
          <small>${info.desc}</small>
        </button>`;
      }).join("");
    }

    function syncImageState() {
      const hasCustom = Boolean(pickedHero || (!resetHeroCover && row.hero_cover_path));
      imageState.textContent = pickedHero
        ? "Neues Fokus-Coverart ausgewählt. Es wird erst beim Speichern übernommen."
        : hasCustom
          ? "Eigenes Fokus-Coverart aktiv (Thumbnail bleibt unverändert)."
          : resetHeroCover && row.hero_cover_path
            ? "Verwendet wieder das Video-Thumbnail. Das Fokus-Coverart wird beim Speichern entfernt."
            : "Verwendet aktuell das normale Video-Thumbnail.";
      resetBtn.hidden = !hasCustom;
    }

    // Komplett neu zeichnen (Titel, Schrift, Bild, Ansicht oder Handy-Modus geändert).
    function syncSims() {
      const style = normalizeHeroStyle(state.style, video);
      const devices = view === "both" ? ["desktop", "phone"] : [view];
      simsBox.innerHTML = '<span class="sim-probe" aria-hidden="true"></span>' + devices.map(device => heroSimHtml(video, device, {
        styleOverride: style,
        backdropSrc: currentBackdropSrc(),
        positionOverride: state.hero_position,
        target: view === "both" && device === target,
      })).join("");
      designer.dataset.view = view;
      window.vibesFitHeroSims?.(designer);
      window.vibesFitHeroTitles?.(simsBox);
      syncLayout();
    }

    // Schneller Weg für Ziehen und Regler: nur CSS-Variablen und Klassen der vorhandenen Vorschau ändern.
    function syncLayout() {
      const style = normalizeHeroStyle(state.style, video);
      const vars = heroLayoutVarMap(style, state.hero_position);
      simsBox.querySelectorAll(".backdrop, .backdrop-ambient").forEach(img => {
        for (const [name, value] of Object.entries(vars)) img.style.setProperty(name, value);
      });
      simsBox.querySelectorAll(".sim-hero").forEach(hero => applyHeroSectionClasses(hero, style));
      simsBox.querySelectorAll(".sim-slot").forEach(slot => {
        slot.classList.toggle("is-target", view === "both" && slot.dataset.sim === target);
        slot.classList.toggle("can-pan", panEnabled(slot.dataset.sim));
      });
      syncLayoutControls();
    }

    function setRange(input, output, value, text, min, max) {
      input.value = value;
      input.style.setProperty("--fill", ((value - min) / (max - min) * 100).toFixed(1) + "%");
      output.textContent = text;
    }

    function syncLayoutControls() {
      const phone = target === "phone";
      const framed = phone && state.style.mobileMode === "framed";
      const [x, y] = parseHeroPos(targetPos()) || [50, 50];
      const zoom = targetZoom();
      setRange(layoutX, outX, x, x + " %", 0, 100);
      setRange(layoutY, outY, y, y + " %", 0, 100);
      setRange(layoutZoom, outZoom, Math.round(zoom * 100), zoom.toFixed(2).replace(".", ",") + "×", 100, HERO_ZOOM_MAX * 100);
      if (presetTarget !== target) {
        presetTarget = target;
        posChoices.innerHTML = Object.entries(phone ? HERO_MOBILE_POSITIONS : HERO_POSITIONS).map(([pos, label]) =>
          `<button type="button" data-hero-pos="${pos}">${label}</button>`).join("");
      }
      const current = safeHeroPosition(targetPos(), phone ? HERO_DEFAULT_POS_M : HERO_DEFAULT_POS);
      posChoices.querySelectorAll("[data-hero-pos]").forEach(b => b.setAttribute("aria-pressed", b.dataset.heroPos === current));
      form.querySelectorAll('[data-layout="phone"]').forEach(el => el.hidden = !phone);
      form.querySelectorAll('[data-layout="crop"]').forEach(el => el.hidden = framed);
      form.querySelectorAll('[data-layout="framed"]').forEach(el => el.hidden = !framed);
      form.querySelectorAll("[data-hero-view]").forEach(b => b.setAttribute("aria-pressed", b.dataset.heroView === view));
      form.querySelectorAll("[data-hero-target]").forEach(b => b.setAttribute("aria-pressed", b.dataset.heroTarget === target));
      form.querySelectorAll("[data-hero-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.heroMode === state.style.mobileMode));
      form.querySelectorAll("[data-hero-scrim]").forEach(b => b.setAttribute("aria-pressed", b.dataset.heroScrim === state.style.mobileScrim));
      layoutResetBtn.textContent = `${deviceLabel(target)}-Layout zurücksetzen`;
      layoutTip.textContent = framed ? "Komplettes Bild – kein Ausschnitt nötig."
        : view === "both" ? `Regler steuern das ${deviceLabel(target)}-Layout.`
          : `Ziehe das Bild in der ${deviceLabel(target)}-Vorschau.`;
      viewHint.textContent = view === "both" ? "Ziehen in einer Vorschau verschiebt deren Ausschnitt"
        : panEnabled(view) ? "Bild ziehen = Ausschnitt verschieben" : "";
    }

    function syncPreview() {
      syncWordChips();
      syncPresetCards();
      syncImageState();
      syncSims();
      form.querySelectorAll("[data-title-style]").forEach(b =>
        b.setAttribute("aria-pressed", b.dataset.titleStyle === state.style.title_style));
      form.querySelectorAll("[data-hero-size]").forEach(b =>
        b.setAttribute("aria-pressed", b.dataset.heroSize === state.style.size));
      form.querySelectorAll("[data-hero-color]").forEach(b =>
        b.setAttribute("aria-pressed", b.dataset.heroColor === state.style.color.toLowerCase()));
      heroColor.value = state.style.color;
    }

    function busy(active, label = "Speichern") {
      for (const element of form.elements) element.disabled = active;
      form.querySelectorAll("button").forEach(b => b.disabled = active);
      submitBtn.textContent = label;
    }

    featured.onchange = () => { state.featured = featured.checked; };
    heroTitle.oninput = () => { state.style.title = heroTitle.value; syncPreview(); };
    heroEyebrow.oninput = () => { state.style.eyebrow = heroEyebrow.value; syncPreview(); };
    accentText.oninput = () => {
      state.style.accent_text = accentText.value.trim();
      if (state.style.accent_text && state.style.accent_preset === "none") state.style.accent_preset = "schweden";
      syncPreview();
    };
    heroColor.oninput = () => { state.style.color = safeHexColor(heroColor.value); syncPreview(); };
    layoutX.oninput = layoutY.oninput = () => {
      setPos(target, formatHeroPos([clampHeroPct(Number(layoutX.value)), clampHeroPct(Number(layoutY.value))]));
      syncLayout();
    };
    layoutZoom.oninput = () => {
      setZoom(target, Number(layoutZoom.value) / 100);
      syncLayout();
    };

    form.addEventListener("click", event => {
      const btn = event.target.closest("button");
      if (!btn) return;
      const d = btn.dataset;
      if (d.wordChip !== undefined) {
        state.style.accent_text = d.wordChip;
        accentText.value = d.wordChip === "__ALL__" ? "" : d.wordChip;
        if (d.wordChip && state.style.accent_preset === "none") state.style.accent_preset = "schweden";
        if (!d.wordChip) state.style.accent_preset = "none";
        syncPreview();
      } else if (d.accentPreset) {
        state.style.accent_preset = d.accentPreset;
        if (d.accentPreset !== "none" && !state.style.accent_text) {
          const chips = titleWordChips(currentDisplayTitle());
          const smart = chips.find(w => /^vlog$/i.test(w)) || chips[chips.length - 1] || "__ALL__";
          state.style.accent_text = smart;
          accentText.value = smart === "__ALL__" ? "" : smart;
        }
        syncPreview();
      } else if (d.titleStyle) {
        state.style.title_style = d.titleStyle;
        syncPreview();
      } else if (d.heroSize) {
        state.style.size = d.heroSize;
        syncPreview();
      } else if (d.heroColor) {
        state.style.color = safeHexColor(d.heroColor);
        syncPreview();
      } else if (d.heroView) {
        view = ["desktop", "phone", "both"].includes(d.heroView) ? d.heroView : "desktop";
        if (view !== "both") target = view;
        syncSims();
      } else if (d.heroTarget) {
        target = d.heroTarget === "phone" ? "phone" : "desktop";
        if (view !== "both" && view !== target) {
          view = target;
          syncSims();
        } else syncLayout();
      } else if (d.heroPos) {
        setPos(target, d.heroPos);
        syncLayout();
      } else if (d.heroMode) {
        state.style.mobileMode = Object.hasOwn(HERO_MOBILE_MODES, d.heroMode) ? d.heroMode : "cover";
        syncSims(); // Der Modus fügt die unscharfe Hintergrundkopie hinzu oder entfernt sie.
      } else if (d.heroScrim) {
        state.style.mobileScrim = Object.hasOwn(HERO_SCRIMS, d.heroScrim) ? d.heroScrim : "normal";
        syncLayout();
      } else if ("heroCopyDesktop" in d) {
        state.style.mobileMode = "cover";
        state.style.mobilePos = state.hero_position;
        state.style.mobileZoom = safeHeroZoom(state.style.desktopZoom);
        syncSims();
        layoutTip.textContent = "PC-Ausschnitt fürs Handy übernommen.";
      } else if ("heroLayoutReset" in d) {
        if (target === "phone") {
          Object.assign(state.style, { mobileMode: "cover", mobilePos: HERO_DEFAULT_POS_M, mobileZoom: 1, mobileScrim: "normal" });
        } else {
          state.hero_position = HERO_DEFAULT_POS;
          state.style.desktopZoom = 1;
        }
        syncSims();
      }
    });

    // Drag-to-Pan direkt in der Vorschau: Bewegung in Prozent des überstehenden Bildanteils umrechnen.
    simsBox.addEventListener("pointerdown", event => {
      const slot = event.target.closest(".sim-slot");
      if (!slot || !event.isPrimary || event.pointerType === "mouse" && event.button !== 0 || submitBtn.disabled) return;
      const device = slot.dataset.sim === "phone" ? "phone" : "desktop";
      if (target !== device) {
        target = device;
        syncLayout();
      }
      const img = slot.querySelector(".sim-hero .backdrop");
      if (!img || !panEnabled(device)) return;
      event.preventDefault();
      const zoom = targetZoom();
      const naturalW = img.naturalWidth || 16;
      const naturalH = img.naturalHeight || 9;
      const boxW = img.offsetWidth / zoom;
      const boxH = img.offsetHeight / zoom;
      const cover = Math.max(boxW / naturalW, boxH / naturalH);
      const [x, y] = parseHeroPos(targetPos()) || [50, 50];
      pan = {
        id: event.pointerId, device, slot, startX: event.clientX, startY: event.clientY, x, y,
        overX: zoom * naturalW * cover - boxW,
        overY: zoom * naturalH * cover - boxH,
        scale: parseFloat(slot.style.getPropertyValue("--s")) || 1,
      };
      try { slot.setPointerCapture(event.pointerId); } catch { /* Ohne Capture funktioniert Ziehen innerhalb der Vorschau. */ }
      slot.classList.add("is-panning");
    });
    simsBox.addEventListener("pointermove", event => {
      if (!pan || event.pointerId !== pan.id) return;
      const dx = (event.clientX - pan.startX) / pan.scale;
      const dy = (event.clientY - pan.startY) / pan.scale;
      const x = pan.overX > 1 ? clampHeroPct(pan.x - dx / pan.overX * 100) : pan.x;
      const y = pan.overY > 1 ? clampHeroPct(pan.y - dy / pan.overY * 100) : pan.y;
      setPos(pan.device, formatHeroPos([x, y]));
      syncLayout();
    });
    const endPan = event => {
      if (!pan || event.pointerId !== pan.id) return;
      pan.slot.classList.remove("is-panning");
      pan = null;
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) simsBox.addEventListener(type, endPan);

    pickBtn.onclick = () => heroFile.click();
    resetBtn.onclick = () => {
      URL.revokeObjectURL(pickedHeroUrl);
      pickedHero = null;
      pickedHeroUrl = null;
      resetHeroCover = true;
      error.textContent = "";
      syncPreview();
    };
    resetStyleBtn.onclick = () => {
      // Nur die Schrift zurücksetzen, das PC- und Handy-Layout bleibt erhalten.
      Object.assign(state.style, {
        title: "", eyebrow: "", title_style: "compact", size: "md",
        accent_text: "", accent_preset: "none", color: "#ffce25",
      });
      heroTitle.value = "";
      heroEyebrow.value = "";
      accentText.value = "";
      syncPreview();
    };
    heroFile.onchange = async () => {
      const source = heroFile.files[0];
      if (!source) return;
      error.textContent = "";
      busy(true, "Coverart wird vorbereitet …");
      try {
        const blob = await prepareImage(source);
        if (form.isConnected && panel.open) {
          URL.revokeObjectURL(pickedHeroUrl);
          pickedHero = blob;
          pickedHeroUrl = URL.createObjectURL(blob);
          resetHeroCover = false;
          syncPreview();
        }
      } catch (failure) {
        error.textContent = failure.message;
      } finally {
        heroFile.value = "";
        busy(false);
      }
    };

    syncPreview();

    form.onsubmit = async event => {
      event.preventDefault();
      if (submitBtn.disabled || owner !== account) return;
      error.textContent = "";
      // normalizeHeroStyle liefert nur bekannte Schlüssel mit geprüften Werten (Texte gekürzt, Zahlen geklemmt, Enums).
      const cleanStyle = normalizeHeroStyle(state.style, video);
      if (JSON.stringify(cleanStyle).length > 1800) {
        error.textContent = "Titel oder Kopfzeile sind zu lang. Bitte kürzen.";
        return;
      }
      const patch = {
        featured: state.featured,
        hero_position: safeHeroPosition(state.hero_position),
        hero_style: cleanStyle,
      };
      if (state.featured && !row.featured) patch.featured_order = nextFeaturedOrder();
      if (resetHeroCover && row.hero_cover_path) patch.hero_cover_path = null;
      busy(true, "Wird gespeichert …");
      let uploading = false;
      try {
        if (pickedHero) {
          uploading = true;
          const path = `${id}/${crypto.randomUUID()}.${pickedHero.type === "image/webp" ? "webp" : "jpg"}`;
          const upload = await images().upload(path, pickedHero, { contentType: pickedHero.type, cacheControl: "3600" });
          if (upload.error) throw upload.error;
          uploading = false;
          patch.hero_cover_path = path;
        }
        const { data, error: failure } = await client.from("videos").update(patch).eq("id", id).select().single();
        if (failure) {
          if (pickedHero && failure.code) removeImage(patch.hero_cover_path);
          throw failure;
        }
        if ("hero_cover_path" in patch && row.hero_cover_path) removeImage(row.hero_cover_path);
        data.thumbnail_url = row.thumbnail_url;
        if (data.hero_cover_path === row.hero_cover_path) data.hero_cover_url = row.hero_cover_url;
        else if (data.hero_cover_path) await signImages([data]);
        else data.hero_cover_url = null;
        if (owner !== account) return;
        applyChange("videos", data);
        if (form.isConnected) panel.close();
        notify("Im Fokus gespeichert");
      } catch (failure) {
        error.textContent = saveError(failure, uploading);
      } finally {
        busy(false);
      }
    };
  }

  function editVideo(id) {
    const row = videoRows.find(video => video.id === id);
    if (!account?.is_admin || !row) return;
    const owner = account;
    if (!row.youtube_id) return editor("timeline", row);
    const datesFirst = manageTab === "timeline";
    showPanel(datesFirst ? "Timeline bearbeiten" : "Video bearbeiten", `
      <form id="video-form">
        ${datesFirst ? `<strong>${escapeText(row.title)}</strong>${dateFields(row, false)}${tagsField(row)}
          <button class="action primary" type="submit">Speichern</button>
          <details><summary>Weitere Videodetails</summary>` : ""}
        <div class="cover"><img alt="Vorschaubild"></div>
        <p class="image-state" role="status"></p>
        <div class="actions image-actions">
          <button type="button" class="action secondary" data-pick>Eigenes Thumbnail wählen</button>
          <button type="button" class="action secondary" data-reset>YouTube-Bild verwenden</button>
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp" aria-label="Eigenes Bild" hidden>
        </div>
        ${videoFields(row, false, datesFirst)}
        ${!datesFirst && studio.editorReady ? `<fieldset><legend>Im Fokus (Startbild)</legend>
          <label class="tick"><input type="checkbox" name="featured" ${row.featured ? "checked" : ""}>Auf der Startseite unter „Im Fokus“ anzeigen</label>
          <div class="actions image-actions">
            <button type="button" class="action secondary" data-open-hero>${icon("sparkles")}Schrift, Presets &amp; eigenes Fokus-Coverart anpassen</button>
          </div>
          <small>Fokus-Coverart und Titel-Schrift können getrennt vom Video-Thumbnail gestaltet werden.</small>
        </fieldset>` : ""}
        ${datesFirst ? '</details><div role="alert"></div>' : '<div class="editor-buttons"><button class="action primary" type="submit">Speichern</button></div>'}
      </form>`);
    const form = $("#video-form");
    const { file, videoTitle, project, description, featured } = form.elements;
    const preview = form.querySelector("img");
    const state = form.querySelector(".image-state");
    const error = form.querySelector('[role="alert"]');
    const pick = form.querySelector("[data-pick]");
    const reset = form.querySelector("[data-reset]");
    const openHeroBtn = form.querySelector("[data-open-hero]");
    const submit = form.querySelector('[type="submit"]');
    const youtubeImage = thumbnail(row.youtube_id);
    const unavailable = "Das eigene Bild ist gerade nicht abrufbar. Zu sehen ist das YouTube-Bild.";
    videoTitle.placeholder = "";
    let picked; // Neues, noch nicht gespeichertes Bild
    let useYoutube = !row.thumbnail_path;
    let pickedUrl;

    if (openHeroBtn) {
      openHeroBtn.onclick = () => {
        panel.close();
        editHero(id);
      };
    }

    function setImage(blob, youtube = false) {
      URL.revokeObjectURL(pickedUrl);
      picked = blob;
      pickedUrl = blob && URL.createObjectURL(blob);
      useYoutube = youtube;
      preview.src = pickedUrl || (youtube ? youtubeImage : photo(rowCover(row)));
      state.textContent = picked ? "Neues Bild. Es wird erst beim Speichern übernommen."
        : !youtube ? (row.thumbnail_url ? "Eigenes Bild" : unavailable)
        : row.thumbnail_path ? "YouTube-Bild. Das eigene Bild wird beim Speichern entfernt." : "YouTube-Bild";
      reset.hidden = youtube;
    }
    preview.onerror = () => {
      if (!pickedUrl && preview.src !== youtubeImage) {
        preview.src = youtubeImage;
        state.textContent = unavailable;
      }
    };
    panel.addEventListener("close", () => URL.revokeObjectURL(pickedUrl), { once: true });
    setImage(null, useYoutube);

    function busy(active, label = "Speichern") {
      for (const element of form.elements) element.disabled = active;
      submit.textContent = label;
    }

    pick.onclick = () => file.click();
    reset.onclick = () => {
      error.textContent = "";
      setImage(null, true);
      pick.focus();
    };
    file.onchange = async () => {
      const source = file.files[0];
      if (!source) return;
      error.textContent = "";
      busy(true, "Bild wird vorbereitet …");
      try {
        const blob = await prepareImage(source);
        if (form.isConnected && panel.open) setImage(blob);
      } catch (failure) {
        error.textContent = failure.message;
      } finally {
        file.value = "";
        busy(false);
      }
    };

    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || owner !== account) return;
      const values = {
        title: videoTitle.value.trim(),
        project: project.value,
        description: description.value.trim(),
        ...videoMetadata(form, row),
      };
      if (featured && studio.editorReady) {
        values.featured = featured.checked;
        if (featured.checked && !row.featured) values.featured_order = nextFeaturedOrder();
      }
      if (!values.title || values.title.length > 150) {
        error.textContent = values.title ? "Der Titel darf höchstens 150 Zeichen lang sein." : "Bitte gib einen Titel ein.";
        videoTitle.focus();
        return;
      }
      error.textContent = "";
      // Nur geänderte Felder senden, damit parallele Änderungen an anderen Feldern erhalten bleiben.
      const patch = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== row[key]));
      if (useYoutube && row.thumbnail_path) patch.thumbnail_path = null;
      if (!picked && !Object.keys(patch).length) {
        panel.close();
        return;
      }
      busy(true, "Wird gespeichert …");
      let uploading = false;
      try {
        if (picked) {
          uploading = true;
          const path = `${id}/${crypto.randomUUID()}.${picked.type === "image/webp" ? "webp" : "jpg"}`;
          const upload = await images().upload(path, picked, { contentType: picked.type, cacheControl: "3600" });
          if (upload.error) throw upload.error;
          uploading = false;
          patch.thumbnail_path = path;
        }
        const update = client.from("videos").update(patch).eq("id", id);
        if (patch.tag_ids) update.eq("tag_ids", "{" + row.tag_ids.join(",") + "}");
        const { data, error: failure } = await update.select().single();
        if (failure) {
          // Ohne Code ist offen, ob die Änderung ankam. Dann bleibt das hochgeladene Bild liegen.
          if (picked && failure.code) removeImage(patch.thumbnail_path);
          throw failure;
        }
        if ("thumbnail_path" in patch && row.thumbnail_path) removeImage(row.thumbnail_path);
        data.hero_cover_url = row.hero_cover_url;
        if (data.thumbnail_path === row.thumbnail_path) data.thumbnail_url = row.thumbnail_url;
        else await signImages([data]);
        if (owner !== account) return;
        applyChange("videos", data);
        if (form.isConnected) panel.close();
        app.querySelector(`[data-edit="${id}"]`)?.focus({ preventScroll: true });
        notify("Änderungen gespeichert");
      } catch (failure) {
        error.textContent = saveError(failure, uploading);
        if (owner === account && !(form.isConnected && panel.open)) notify(error.textContent);
      } finally {
        busy(false);
      }
    };
  }

  // Schnelle Studio-Aktionen für Im Fokus, Zeilen-Reihenfolge & Kategorien.
  async function focusToggle(id, add) {
    const row = videoRows.find(v => v.id === id);
    if (!row || !account?.is_admin || !studio.editorReady) return;
    const owner = account;
    const patch = add ? { featured: true, featured_order: nextFeaturedOrder() } : { featured: false };
    const { data, error } = await client.from("videos").update(patch).eq("id", id).select().single();
    if (owner !== account) return;
    if (error) return notify("Änderung fehlgeschlagen");
    data.thumbnail_url = row.thumbnail_url;
    data.hero_cover_url = row.hero_cover_url;
    applyChange("videos", data);
    notify(add ? "Zu „Im Fokus“ hinzugefügt" : "Aus „Im Fokus“ entfernt");
  }

  async function focusMove(id, delta) {
    if (!account?.is_admin || !studio.editorReady) return;
    const owner = account;
    const pinned = videoRows.filter(r => r.youtube_id && r.featured)
      .sort((a, b) => (Number(a.featured_order) || 0) - (Number(b.featured_order) || 0) || b.created_at.localeCompare(a.created_at));
    const idx = pinned.findIndex(r => r.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= pinned.length) return;
    [pinned[idx], pinned[target]] = [pinned[target], pinned[idx]];
    const updates = pinned.map((r, pos) =>
      client.from("videos").update({ featured_order: pos }).eq("id", r.id).select().single()
    );
    const results = await Promise.all(updates);
    if (owner !== account) return;
    if (results.some(r => r.error)) return notify("Reihenfolge konnte nicht gespeichert werden");
    for (const res of results) {
      const old = videoRows.find(v => v.id === res.data.id);
      if (old) {
        res.data.thumbnail_url = old.thumbnail_url;
        res.data.hero_cover_url = old.hero_cover_url;
      }
      applyChange("videos", res.data);
    }
    notify("Reihenfolge aktualisiert");
  }

  async function rowMove(id, delta) {
    if (!account?.is_admin || !studio.editorReady) return;
    const owner = account;
    const rows = [...studio.homeRows].sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
    const idx = rows.findIndex(r => r.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= rows.length) return;
    [rows[idx], rows[target]] = [rows[target], rows[idx]];
    const results = await Promise.all(rows.map((r, pos) =>
      client.from("home_rows").update({ position: pos }).eq("id", r.id).select().single()
    ));
    if (owner !== account) return;
    if (results.some(r => r.error)) return notify("Reihenfolge konnte nicht gespeichert werden");
    for (const res of results) applyChange("home_rows", res.data);
    notify("Zeilenreihenfolge gespeichert");
  }

  async function rowToggle(id) {
    const row = studio.homeRows.find(r => r.id === id);
    if (!row || !account?.is_admin || !studio.editorReady) return;
    const owner = account;
    const { data, error } = await client.from("home_rows").update({ visible: !row.visible }).eq("id", id).select().single();
    if (owner !== account) return;
    if (error) return notify("Zeile konnte nicht geändert werden");
    applyChange("home_rows", data);
    notify(data.visible ? "Zeile eingeblendet" : "Zeile ausgeblendet");
  }

  async function categoryMove(slug, delta) {
    if (!account?.is_admin || !studio.editorReady) return;
    const owner = account;
    const cats = [...studio.categories].sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || a.name.localeCompare(b.name, "de"));
    const idx = cats.findIndex(c => c.slug === slug);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= cats.length) return;
    [cats[idx], cats[target]] = [cats[target], cats[idx]];
    const results = await Promise.all(cats.map((c, pos) =>
      client.from("categories").update({ sort_order: pos }).eq("slug", c.slug).select().single()
    ));
    if (owner !== account) return;
    if (results.some(r => r.error)) return notify("Reihenfolge konnte nicht gespeichert werden");
    for (const res of results) applyChange("categories", res.data);
    notify("Kategorie-Reihenfolge gespeichert");
  }

  async function reassignCategory(oldSlug, newSlug) {
    const owner = account;
    const res = await client.from("videos").update({ project: newSlug }).eq("project", oldSlug).select();
    if (owner !== account) return;
    if (res.error) throw new Error("Videos konnten nicht verschoben werden.");
    for (const updated of (res.data || [])) {
      const old = videoRows.find(v => v.id === updated.id);
      if (old) {
        updated.thumbnail_url = old.thumbnail_url;
        updated.hero_cover_url = old.hero_cover_url;
      }
      applyChange("videos", updated);
    }
  }

  function editor(type, row = {}) {
    openEditor(type, row, { client, videoFields, youtubeId, applyChange, reassignCategory });
  }

  app.addEventListener("click", event => {
    if (!account?.is_admin || route() !== "verwalten" || !studio.ready) return;
    const button = event.target.closest("button");
    if (!button) return;
    const {
      edit, tag, group, post, category, homeRow,
      focusAdd, focusRemove, focusMove: fMove,
      rowMove: rMove, rowToggle: rToggle, catMove: cMove,
      new: create
    } = button.dataset;
    if (edit) return editVideo(edit);
    if (focusAdd) return focusToggle(focusAdd, true);
    if (focusRemove) return focusToggle(focusRemove, false);
    if (fMove) {
      const [id, d] = fMove.split(":");
      return focusMove(id, Number(d));
    }
    if (rMove) {
      const [id, d] = rMove.split(":");
      return rowMove(id, Number(d));
    }
    if (rToggle) return rowToggle(rToggle);
    if (cMove) {
      const [slug, d] = cMove.split(":");
      return categoryMove(slug, Number(d));
    }
    if (create === "videos") return addVideo();
    if (create === "review") return review();
    if (create) return editor(create);
    if (category) return editor("category", studio.categories.find(c => c.slug === category) || {});
    if (homeRow) return editor("home-row", studio.homeRows.find(r => r.id === homeRow) || {});
    if (tag) return editor("tag", studio.tags.find(t => t.id === tag));
    if (group) return editor("group", studio.groups.find(g => g.id === group));
    if (post) {
      const row = studio.posts.find(p => p.id === post);
      editor(row.kind, row);
    }
  });

  async function review() {
    if (!account?.is_admin) return;
    showPanel("Freigaben", '<p role="status" id="review-status">Konten werden geladen …</p><div id="members"></div>');
    const target = $("#members");
    const status = $("#review-status");
    try {
      const { data, error } = await client.from("members").select("id,email,status")
        .eq("is_admin", false).order("created_at", { ascending: false });
      if (error) throw error;
      if (!target.isConnected || !account?.is_admin) return;
      const waiting = data.filter(m => m.status === "pending").length;
      status.textContent = data.length ? "Offene Anfragen (" + waiting + ")" : "Noch keine weiteren Konten.";
      data.sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
      for (const member of data) {
        const row = document.createElement("div");
        row.className = "member";
        const email = document.createElement("strong");
        email.textContent = member.email;
        const state = document.createElement("span");
        const controls = document.createElement("div");
        controls.className = "actions";
        row.append(email, state, controls);
        target.append(row);
        function choice(label, next) {
          return action(label, async () => {
            controls.querySelectorAll("button").forEach(button => button.disabled = true);
            try {
              const result = await client.from("members").update({ status: next })
                .eq("id", member.id).eq("status", member.status).select("id").single();
              if (result.error) throw result.error;
              if (!target.isConnected || !account?.is_admin) return;
              applyChange("members", { ...member, status: next });
              await review();
            } catch {
              state.textContent = "Änderung fehlgeschlagen. Bitte neu laden.";
              controls.replaceChildren(action("Neu laden", review));
            }
          }, next === "approved");
        }
        state.textContent = statuses[member.status];
        if (member.status !== "approved") controls.append(choice("Freigeben", "approved"));
        if (member.status !== "blocked") controls.append(choice(member.status === "pending" ? "Ablehnen" : "Sperren", "blocked"));
      }
    } catch {
      status.textContent = "Konten konnten nicht geladen werden.";
      target.replaceChildren(action("Neu laden", review));
    }
  }

  $("#profile").onclick = () => {
    if (!account) return;
    showPanel(account.preview ? "Lokale Vorschau" : "Mein Konto",
      `<p id="identity"></p><div class="actions profile-actions">
      <a class="action secondary" href="#liste">${icon("bookmark")} Meine Liste (${saved.size})</a>
      <a class="action secondary" href="#faq">${icon("help")} FAQ</a>
      <button type="button" class="action secondary" data-open-bug>${icon("bug")} Bug melden</button></div>`);
    $("#identity").textContent = account.preview ? "Du siehst nur die Beispieldaten." : account.email;
    const actions = $(".profile-actions");
    if (account.is_admin) {
      const manageLink = document.createElement("a");
      manageLink.className = "action secondary";
      manageLink.href = "#verwalten";
      manageLink.textContent = "Website-Editor";
      manageLink.onclick = () => { manageTab = "videos"; manageQuery = ""; if (route() === "verwalten") render(); };
      actions.append(action("+ Video hinzufügen", addVideo, true), manageLink, action("Freigaben", review));
    }
    actions.append(account.preview ? action("Zur Anmeldung", () => location.reload()) : logout());
  };

  window.vibesStudioHost = {
    getClient: () => client || null,
    prepareImage,
    images,
    removeImage,
    signUrls: async paths => (await signUrls(paths)) || new Map(),
    onCollectionsChanged: () => {
      changeVersion++;
      shownCollections = collectionIds();
      render();
    },
    onSupportChanged: () => {
      changeVersion++;
      render();
    },
    openHeroEditor: id => editHero(id),
    openVideoEditor: id => editVideo(id),
  };

  async function start() {
    const { url, publishableKey } = vibesConfig;
    if (local && !url && !publishableKey) {
      showGate("Willkommen!", "Der Google-Login ist noch nicht eingerichtet. Bis dahin kannst du die Mediathek mit Beispieldaten ansehen.",
        action("Vorschau öffnen", () => enter({ id: "demo", preview: true }), true));
      return;
    }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !/^sb_publishable_[\w-]+$/.test(publishableKey)) {
      showGate("Login noch nicht eingerichtet", "In config.js fehlen die Projekt-URL oder der öffentliche Supabase-Schlüssel.", reload());
      return;
    }
    if (location.protocol === "file:") {
      showGate("Lokalen Server starten", "Starte node server.mjs und öffne http://localhost:4187/ im Browser.");
      return;
    }
    client = supabase.createClient(url, publishableKey, {
      auth: { flowType: "pkce", detectSessionInUrl: false },
    });
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    if (code || params.has("error") || location.hash.startsWith("#error=")) {
      history.replaceState(null, "", baseUrl);
      const failed = !code || (await client.auth.exchangeCodeForSession(code)).error;
      // Ein fremder oder alter Link darf eine bestehende Anmeldung nicht unterbrechen.
      if (failed && !(await client.auth.getSession()).data.session) {
        return welcome(code ? "Die Anmeldung ist abgelaufen. Bitte starte sie im selben Browser erneut."
          : "Anmeldung abgebrochen. Du kannst es erneut versuchen.");
      }
    }
    client.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT") {
        revision++;
        checking = false;
        welcome();
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        setTimeout(checkAccess, 0);
      }
    });
    await checkAccess();
    const refresh = () => {
      if (!document.hidden && !checking && signedIn) checkAccess();
    };
    document.addEventListener("visibilitychange", refresh);
    setInterval(refresh, 90000);
  }

  start().catch(() => showGate("Anmeldung nicht verfügbar",
    "Prüfe die Supabase-Konfiguration und lade die Seite erneut.", reload()));
})();
