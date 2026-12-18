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

  function showGate(title, message, ...buttons) {
    if (account) {
      account = null;
      saved.clear();
      videoRows = [];
      setVideos([]);
      for (const modal of [detail, panel]) {
        modal.close();
        modal.replaceChildren();
      }
      app.replaceChildren();
      $("header").hidden = app.hidden = $("footer").hidden = true;
      window.scrollTo(0, 0);
    }
    gate.hidden = false;
    document.title = title + " · VibesByAndrew";
    $("#gate-title").textContent = title;
    $("#gate-message").textContent = message;
    $("#gate-actions").replaceChildren(...buttons);
  }

  // Der Bucket ist privat. Freigeschaltete Konten bekommen befristete Bildadressen.
  const images = () => client.storage.from("video-thumbnails");
  const imageHours = 6;
  async function signImages(rows) {
    const own = rows.filter(row => row.thumbnail_path);
    if (!own.length) return true;
    try {
      const { data, error } = await images().createSignedUrls(own.map(row => row.thumbnail_path), imageHours * 3600);
      if (error) throw error;
      const urls = new Map(data.map(item => [item.path, item.signedUrl]));
      for (const row of own) row.thumbnail_url = urls.get(row.thumbnail_path) || row.thumbnail_url;
      return true;
    } catch {
      return false;
    }
  }

  async function signAllImages(rows) {
    if (await signImages(rows)) renewImages = Date.now() + imageHours / 2 * 3600000;
  }

  function enter(member, rows = []) {
    if (account?.id === member.id && account.is_admin === member.is_admin && account.email === member.email) return;
    if (account) showGate("Einen Moment …", "Konto wird gewechselt.");
    videoRows = rows;
    setVideos(rows);
    account = member;
    saved = readList();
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
        if (account?.id === member.id && account.is_admin === member.is_admin && account.email === member.email) {
          if (Date.now() < renewImages) return;
          await signAllImages(videoRows);
          for (const row of videoRows) {
            const video = byId(row.id);
            if (video) video.cover = rowCover(row);
          }
          return;
        }
        const videos = await client.from("videos").select("*");
        if (request !== revision) return;
        if (videos.error) return showGate("Videos nicht verfügbar", "Die Mediathek konnte nicht geladen werden.",
          action("Erneut versuchen", checkAccess, true), logout());
        const rows = videos.data.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
        await signAllImages(rows);
        if (request !== revision) return;
        return enter(member, rows);
      }
      const blocked = member.status === "blocked";
      showGate(blocked ? "Zugang gesperrt" : "Anfrage gesendet",
        blocked ? "Dieses Konto hat keinen Zugriff. Bei Fragen melde dich bei Andrew."
          : "Andrew muss dein Konto (" + member.email + ") noch freischalten. Die Seite prüft das automatisch.",
        action("Status prüfen", checkAccess, true), logout());
    } catch {
      if (request === revision) showGate("Zugang nicht bestätigt",
        "Prüfe die Internetverbindung. Bei der Ersteinrichtung müssen das SQL-Skript und der Google-Login eingerichtet sein.",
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

  const videoFields = (row = {}) => `
        <label>Titel<input name="videoTitle" maxlength="150" value="${escapeText(row.title || "")}"
          placeholder="Wird von YouTube übernommen"></label>
        <label>Kategorie<select name="project">${Object.entries(series).map(([id, name]) =>
          `<option value="${id}" ${id === row.project ? "selected" : ""}>${name}</option>`).join("")}</select></label>
        <label>Beschreibung (optional)<textarea name="description" rows="${row.id ? 5 : 3}" maxlength="1500">
${escapeText(row.description || "")}</textarea></label>
        <div role="alert"></div>`;

  function addVideo() {
    if (!account?.is_admin) return;
    const owner = account;
    showPanel("Video hinzufügen", `
      <form id="video-form">
        <label>YouTube-Link<input name="link" type="text" inputmode="url" required autofocus
          placeholder="https://youtu.be/…" autocomplete="off"></label>
        <div class="video-info">
          <img hidden alt="Vorschaubild">
          <span role="status">Für nicht gelistete Videos muss YouTube das Einbetten erlauben.</span>
        </div>
        ${videoFields()}
        <button class="action primary" type="submit">Video hinzufügen</button>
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
      const row = { title, youtube_id: current, project: project.value, description: description.value.trim() };
      submit.disabled = link.disabled = true;
      submit.textContent = "Wird gespeichert …";
      try {
        const { data, error: failure } = await client.from("videos").insert(row).select().single();
        if (failure) throw failure;
        if (owner !== account) return;
        videoRows.unshift(data);
        setVideos(videoRows);
        saved = readList();
        if (form.isConnected) panel.close();
        if (route() !== "startseite") location.hash = "startseite";
        else render();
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
    if (file.size > 20 * 1024 * 1024) throw new Error("Das Bild ist größer als 20 MB.");
    const bitmap = await createImageBitmap(file).catch(() => {
      throw new Error("Dieses Bild lässt sich nicht öffnen. Nimm eine JPG-, PNG- oder WebP-Datei.");
    });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, .85));
    let blob = await encode("image/webp");
    if (blob?.type !== "image/webp") blob = await encode("image/jpeg"); // Safari erzeugt kein WebP.
    if (!blob) throw new Error("Das Bild konnte nicht verarbeitet werden.");
    if (blob.size > 2 * 1024 * 1024) throw new Error("Das Bild ist auch verkleinert zu groß. Nimm ein anderes Bild.");
    return blob;
  }

  const removeImage = path => images().remove([path]).catch(() => {});

  function saveError(failure, uploading) {
    if (failure.code === "PGRST116") return "Das Video fehlt oder dein Konto hat keine Adminrechte mehr. Lade die Seite neu.";
    const status = Number(failure.statusCode || failure.status);
    if (["42501", "PGRST204", "42703"].includes(failure.code) || uploading && [400, 403, 404].includes(status)) {
      return "Keine Schreibfreigabe. Prüfe deine Adminrolle und führe supabase/edit-videos.sql im SQL Editor aus.";
    }
    return "Speichern fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.";
  }

  function editVideo(id) {
    const row = videoRows.find(video => video.id === id);
    if (!account?.is_admin || !row) return;
    const owner = account;
    showPanel("Video bearbeiten", `
      <form id="video-form">
        <div class="cover"><img alt="Vorschaubild"></div>
        <p class="image-state" role="status"></p>
        <div class="actions image-actions">
          <button type="button" class="action secondary" data-pick>Eigenes Bild wählen</button>
          <button type="button" class="action secondary" data-reset>YouTube-Bild verwenden</button>
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp" aria-label="Eigenes Bild" hidden>
        </div>
        ${videoFields(row)}
        <button class="action primary" type="submit">Speichern</button>
      </form>`);
    const form = $("#video-form");
    const { file, videoTitle, project, description } = form.elements;
    const preview = form.querySelector("img");
    const state = form.querySelector(".image-state");
    const error = form.querySelector('[role="alert"]');
    const pick = form.querySelector("[data-pick]");
    const reset = form.querySelector("[data-reset]");
    const submit = form.querySelector('[type="submit"]');
    const youtubeImage = thumbnail(row.youtube_id);
    const unavailable = "Das eigene Bild ist gerade nicht abrufbar. Zu sehen ist das YouTube-Bild.";
    videoTitle.placeholder = "";
    let picked; // Neues, noch nicht gespeichertes Bild
    let useYoutube = !row.thumbnail_path;
    let pickedUrl;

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
      const values = { title: videoTitle.value.trim(), project: project.value, description: description.value.trim() };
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
          const upload = await images().upload(path, picked, { contentType: picked.type, cacheControl: "31536000" });
          if (upload.error) throw upload.error;
          uploading = false;
          patch.thumbnail_path = path;
        }
        const { data, error: failure } = await client.from("videos").update(patch).eq("id", id).select().single();
        if (failure) {
          // Ohne Code ist offen, ob die Änderung ankam. Dann bleibt das hochgeladene Bild liegen.
          if (picked && failure.code) removeImage(patch.thumbnail_path);
          throw failure;
        }
        if ("thumbnail_path" in patch && row.thumbnail_path) removeImage(row.thumbnail_path);
        if (data.thumbnail_path === row.thumbnail_path) data.thumbnail_url = row.thumbnail_url;
        else await signImages([data]);
        if (owner !== account) return;
        videoRows = videoRows.map(video => video.id === id ? data : video);
        setVideos(videoRows);
        render();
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

  app.addEventListener("click", event => {
    const button = event.target.closest("[data-edit]");
    if (button) editVideo(button.dataset.edit);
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
              const result = await client.from("members").update({status: next})
                .eq("id", member.id).eq("status", member.status).select("id").single();
              if (result.error) throw result.error;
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
      <a class="action secondary" href="#liste">${icon("bookmark")} Meine Liste (${saved.size})</a></div>`);
    $("#identity").textContent = account.preview ? "Du siehst nur die Beispieldaten." : account.email;
    const actions = $(".profile-actions");
    if (account.is_admin) {
      const manageLink = document.createElement("a");
      manageLink.className = "action secondary";
      manageLink.href = "#verwalten";
      manageLink.textContent = "Videos verwalten";
      actions.append(action("+ Video hinzufügen", addVideo, true), manageLink, action("Freigaben", review));
    }
    actions.append(account.preview ? action("Zur Anmeldung", () => location.reload()) : logout());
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
      if (!code) return welcome("Anmeldung abgebrochen. Du kannst es erneut versuchen.");
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) return welcome("Die Anmeldung ist abgelaufen. Bitte starte sie im selben Browser erneut.");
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
    setInterval(refresh, 30000);
  }

  start().catch(() => showGate("Anmeldung nicht verfügbar",
    "Prüfe die Supabase-Konfiguration und lade die Seite erneut.", reload()));
})();
