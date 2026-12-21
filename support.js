// Bearbeitbare FAQs und internes Bugreport-System.
// Angezeigt werden ausschließlich Zeilen, die Postgres für das Konto freigibt.
(() => {
  const BUG_CATEGORIES = {
    video: "Video / Player",
    design: "Darstellung / Design",
    mobile: "Handy / Mobil",
    tv: "TV / Konsole",
    other: "Sonstiges",
  };
  const BUG_STATUSES = {
    open: "Offen",
    in_progress: "In Arbeit",
    done: "Erledigt",
  };

  Object.assign(icons, {
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.7 2.7 0 0 1 5.1.9c0 1.8-2.5 2.1-2.5 3.6"/><path d="M12 17.5h.01"/>',
    bug: '<path d="M9 7a3 3 0 0 1 6 0"/><rect x="7" y="7" width="10" height="12" rx="5"/><path d="M12 7v12M4 11h3m10 0h3M4 15h3m10 0h3M5.5 7.5 7.5 9m11-1.5L16.5 9"/>',
    message: '<path d="M21 12a8 8 0 0 1-8 8H5l2-3.5A8 8 0 1 1 21 12Z"/>',
    lower: icons.lower || '<path d="M12 4v16m-7-7 7 7 7-7"/>',
  });

  const DEMO_FAQS = [
    {
      id: "demo-faq-1",
      category: "Zugang",
      question: "Wie funktioniert der Zugang zu VibesByAndrew?",
      answer: "Melde dich einfach mit deinem Google-Konto an. Beim ersten Login geht automatisch eine Anfrage an Andrew.\n\nSobald dein Konto freigeschaltet ist, öffnet sich die Mediathek von selbst – die Seite prüft den Status regelmäßig im Hintergrund.",
      sort_order: 0,
      visible: true,
      created_at: "2026-01-01T10:00:00Z",
      updated_at: "2026-01-01T10:00:00Z",
    },
    {
      id: "demo-faq-2",
      category: "Videos",
      question: "Warum sehe ich manche Videos oder Sammlungen nicht?",
      answer: "Einzelne Videos, Sammlungen und News sind über Gruppen und Tags freigegeben – zum Beispiel für Freunde, Familie oder bestimmte Projekte.\n\nDu siehst automatisch genau die Inhalte, die für dein Konto freigeschaltet wurden.",
      sort_order: 1,
      visible: true,
      created_at: "2026-01-02T10:00:00Z",
      updated_at: "2026-01-02T10:00:00Z",
    },
    {
      id: "demo-faq-3",
      category: "Videos",
      question: "Ein Video lädt nicht oder zeigt einen YouTube-Fehler – was hilft?",
      answer: "Tippe im Videofenster unten auf „Standard-Player versuchen“ oder öffne das Video direkt über „Auf YouTube öffnen“.\n\nFalls Werbeblocker oder strenge Cookie-Regeln aktiv sind, blockieren sie manchmal den eingebetteten YouTube-Player.",
      sort_order: 2,
      visible: true,
      created_at: "2026-01-03T10:00:00Z",
      updated_at: "2026-01-03T10:00:00Z",
    },
    {
      id: "demo-faq-4",
      category: "Funktionen",
      question: "Wofür ist „Meine Liste“ und bleibt sie gespeichert?",
      answer: "Mit „+ Meine Liste“ kannst du dir Videos merken, die du später ansehen oder schneller wiederfinden möchtest.\n\nDie Liste wird lokal in deinem aktuellen Browser für dein Konto gespeichert.",
      sort_order: 3,
      visible: true,
      created_at: "2026-01-04T10:00:00Z",
      updated_at: "2026-01-04T10:00:00Z",
    },
    {
      id: "demo-faq-5",
      category: "Geräte",
      question: "Kann ich VibesByAndrew auf dem Fernseher oder der Xbox bedienen?",
      answer: "Ja! Die Mediathek unterstützt TV-Fernbedienungen, Tastatur-Pfeiltasten und Xbox-Controller.\n\nMit dem D-Pad oder den Pfeiltasten navigierst du durch alle Reihen, A/Enter öffnet ein Video, B/Esc geht zurück und Y öffnet direkt die Suche.",
      sort_order: 4,
      visible: true,
      created_at: "2026-01-05T10:00:00Z",
      updated_at: "2026-01-05T10:00:00Z",
    },
    {
      id: "demo-faq-6",
      category: "Funktionen",
      question: "Wie kann ich einen Fehler melden oder Feedback geben?",
      answer: "Klicke unten auf „Bug melden“, im Footer oder in deinem Profil-Menü. Dort kannst du das Problem kurz beschreiben und optional Seiten- und Bildschirm-Infos mitsenden.\n\nUnter „Meine Meldungen“ siehst du jederzeit den aktuellen Status und eventuelle Rückmeldungen von Andrew.",
      sort_order: 5,
      visible: true,
      created_at: "2026-01-06T10:00:00Z",
      updated_at: "2026-01-06T10:00:00Z",
    },
  ];

  const emptyState = () => ({
    faqsReady: false,
    bugsReady: false,
    faqsError: false,
    bugsError: false,
    faqs: [],
    bugs: [],
  });

  let state = emptyState();
  let faqQuery = "";
  let faqCategory = "all";
  let bugModalTab = "new";
  let adminBugFilter = "open";
  let adminFaqBusy = false;
  const adminBugBusy = new Set();

  const host = () => window.vibesStudioHost;
  const isMissingTable = error => Boolean(error && ["PGRST205", "42P01"].includes(error.code));

  const sortFaqs = rows => [...(rows || [])].sort((a, b) =>
    (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)
    || String(a.created_at || "").localeCompare(String(b.created_at || ""))
  );

  const sortBugs = rows => [...(rows || [])].sort((a, b) =>
    String(b.created_at || "").localeCompare(String(a.created_at || ""))
  );

  function renderParagraphs(text) {
    const clean = String(text ?? "").replace(/\r\n/g, "\n").trim();
    if (!clean) return "";
    return clean
      .split(/\n{2,}/)
      .map(block => `<p>${escapeText(block).replace(/\n/g, "<br>")}</p>`)
      .join("");
  }

  function formatDateTime(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return String(iso).slice(0, 10);
    }
  }

  function normalizeText(value) {
    return String(value || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  }

  function detectDeviceLabel() {
    const ua = navigator.userAgent || "";
    if (/\b(Xbox|PlayStation|Nintendo)\b/i.test(ua)) return "Konsole";
    if (/\b(Tizen|Web0S|SmartTV|AFT[A-Z0-9]|BRAVIA|Android TV|AppleTV)\b/i.test(ua)) return "Smart-TV";
    if (/iPad|Tablet/i.test(ua) || (navigator.maxTouchPoints > 1 && Math.min(window.innerWidth, window.innerHeight) >= 700)) {
      return "Tablet";
    }
    if (/Mobi|Android|iPhone|iPod/i.test(ua) || window.innerWidth <= 680) return "Mobil";
    return "Desktop";
  }

  function currentTechInfo() {
    const pageRoute = ("#" + route()).slice(0, 120);
    const deviceInfo = `${window.innerWidth}×${window.innerHeight} · ${detectDeviceLabel()}`.slice(0, 300);
    return {
      pageRoute,
      deviceInfo,
      preview: `${pageRoute} · ${deviceInfo}`,
    };
  }

  function reset() {
    state = emptyState();
    faqQuery = "";
    faqCategory = "all";
    bugModalTab = "new";
    adminBugFilter = "open";
    adminFaqBusy = false;
    adminBugBusy.clear();
  }

  function setPreview() {
    state = {
      faqsReady: true,
      bugsReady: true,
      faqsError: false,
      bugsError: false,
      faqs: DEMO_FAQS.map(item => ({ ...item })),
      bugs: [],
    };
  }

  async function fetchState(client) {
    const next = emptyState();
    if (!client) return next;
    const safeQuery = async run => {
      try {
        return await run();
      } catch (error) {
        return { error };
      }
    };
    const [faqRes, bugRes] = await Promise.all([
      safeQuery(() => client.from("faqs").select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })),
      safeQuery(() => client.from("bug_reports").select("*")
        .order("created_at", { ascending: false })),
    ]);

    if (faqRes && !faqRes.error) {
      next.faqsReady = true;
      next.faqs = sortFaqs(faqRes.data);
    } else if (faqRes?.error && !isMissingTable(faqRes.error)) {
      next.faqsError = true;
    }

    if (bugRes && !bugRes.error) {
      next.bugsReady = true;
      next.bugs = sortBugs(bugRes.data);
    } else if (bugRes?.error && !isMissingTable(bugRes.error)) {
      next.bugsError = true;
    }

    return next;
  }

  function commitState(next) {
    const incoming = {
      faqsReady: Boolean(next?.faqsReady),
      bugsReady: Boolean(next?.bugsReady),
      faqsError: Boolean(next?.faqsError),
      bugsError: Boolean(next?.bugsError),
      faqs: sortFaqs(next?.faqs),
      bugs: sortBugs(next?.bugs),
    };
    const changed = JSON.stringify(incoming) !== JSON.stringify(state);
    state = incoming;
    return { changed };
  }

  function publish() {
    if (host()?.onSupportChanged) host().onSupportChanged();
    else render();
  }

  function openBugCount() {
    if (!state.bugsReady) return 0;
    return state.bugs.filter(item => item.status === "open").length;
  }

  /* Startseite: dezente Support-Karte ganz unten */
  function homeBannerHtml() {
    return `<section class="shelf support-banner-wrap" aria-label="Hilfe und Feedback">
      <div class="support-banner">
        <div class="support-banner-copy">
          <span class="support-banner-icon" aria-hidden="true">${icon("help")}</span>
          <div>
            <h2>Fragen oder einen Fehler entdeckt?</h2>
            <p>Antworten auf häufige Fragen findest du in den FAQs – oder melde ein Problem direkt an Andrew.</p>
          </div>
        </div>
        <div class="support-banner-actions">
          <a class="action secondary" href="#faq">${icon("help")}<span>FAQ ansehen</span></a>
          <button type="button" class="action primary" data-open-bug>${icon("bug")}<span>Bug melden</span></button>
        </div>
      </div>
    </section>`;
  }

  /* Öffentliche FAQ-Seite (#faq) */
  function visibleFaqs() {
    return sortFaqs(state.faqs.filter(item => item.visible !== false));
  }

  function faqCategories(list) {
    const out = [];
    const seen = new Set();
    for (const item of list) {
      const cat = String(item.category || "").trim();
      if (!cat) continue;
      const key = cat.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cat);
    }
    return out;
  }

  function filteredFaqs(list) {
    let items = list;
    if (faqCategory !== "all") {
      const target = faqCategory.toLowerCase();
      items = items.filter(item => String(item.category || "").trim().toLowerCase() === target);
    }
    const terms = normalizeText(faqQuery).trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return items;
    return items.filter(item => {
      const hay = normalizeText([item.question, item.answer, item.category].join(" "));
      return terms.every(term => hay.includes(term));
    });
  }

  function faqItemsHtml(items) {
    if (!items.length) {
      return `<p class="hint faq-empty">${faqQuery || faqCategory !== "all"
        ? "Keine passenden Fragen gefunden. Probier einen anderen Suchbegriff oder wähle „Alle“."
        : "Aktuell sind noch keine Fragen hinterlegt."}</p>`;
    }
    return items.map(faq => {
      const cat = String(faq.category || "").trim();
      return `<details class="faq-item">
        <summary>
          <span class="faq-summary-main">
            ${cat ? `<span class="faq-cat-tag">${escapeText(cat)}</span>` : ""}
            <span class="faq-question">${escapeText(faq.question)}</span>
          </span>
          <span class="faq-chevron" aria-hidden="true">${icon("down")}</span>
        </summary>
        <div class="faq-answer">${renderParagraphs(faq.answer)}</div>
      </details>`;
    }).join("");
  }

  function faqPageHtml() {
    const cta = `<div class="faq-cta">
      <div>
        <h2>Problem nicht dabei?</h2>
        <p>Melde uns Fehler oder Fragen direkt im Bugreport-Formular – inklusive Rückmeldung und Statusübersicht.</p>
      </div>
      <div class="faq-cta-actions">
        ${account?.is_admin ? `<button type="button" class="action secondary" data-jump-manage-faq>${icon("edit")}<span>FAQs verwalten</span></button>` : ""}
        <button type="button" class="action primary" data-open-bug>${icon("bug")}<span>Bug melden</span></button>
      </div>
    </div>`;

    if (!state.faqsReady) {
      const msg = state.faqsError
        ? '<p class="hint">Die FAQs konnten gerade nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.</p>'
        : account?.is_admin
          ? '<p class="hint">Die FAQ-Tabelle wurde noch nicht eingerichtet. Führe <code>supabase/support.sql</code> im Supabase SQL Editor aus und lade die Seite neu.</p>'
          : '<p class="hint">Aktuell sind noch keine FAQs verfügbar.</p>';
      return `<div class="faq-shell">${msg}${cta}</div>`;
    }

    const list = visibleFaqs();
    const cats = faqCategories(list);
    if (faqCategory !== "all" && !cats.some(c => c.toLowerCase() === faqCategory.toLowerCase())) {
      faqCategory = "all";
    }
    const matches = filteredFaqs(list);
    const showSearch = list.length >= 4;

    const searchHtml = showSearch
      ? `<label class="field faq-search">${icon("search")}<input type="search" id="faq-search"
          value="${escapeText(faqQuery)}" aria-label="FAQs durchsuchen"
          placeholder="Fragen durchsuchen …"></label>`
      : "";

    const catPillsHtml = cats.length
      ? `<div class="choices faq-cats" role="group" aria-label="FAQ-Kategorien">
          <button type="button" data-faq-cat="all" aria-pressed="${faqCategory === "all"}">Alle</button>
          ${cats.map(cat => `<button type="button" data-faq-cat="${escapeText(cat)}"
            aria-pressed="${faqCategory.toLowerCase() === cat.toLowerCase()}">${escapeText(cat)}</button>`).join("")}
        </div>`
      : "";

    const countText = (showSearch || cats.length)
      ? `<p id="faq-count" class="faq-count" aria-live="polite">${matches.length === 1 ? "1 Eintrag" : matches.length + " Einträge"}</p>`
      : "";

    return `<div class="faq-shell">
      <p class="hint faq-intro">Antworten rund um Zugang, Videos, Geräte und Funktionen von VibesByAndrew.</p>
      ${searchHtml}
      ${catPillsHtml}
      ${countText}
      <div id="faq-list" class="faq-list">${faqItemsHtml(matches)}</div>
      ${cta}
    </div>`;
  }

  /* Bugreport-Modal (#panel): „Bug melden“ & „Meine Meldungen“ */
  function myBugReports() {
    if (!account) return [];
    return sortBugs(state.bugs.filter(item => item.user_id === account.id));
  }

  function statusBadgeHtml(status) {
    const safe = Object.hasOwn(BUG_STATUSES, status) ? status : "open";
    return `<span class="bug-status bug-status-${safe}">${escapeText(BUG_STATUSES[safe])}</span>`;
  }

  function categoryBadgeHtml(cat) {
    const safe = Object.hasOwn(BUG_CATEGORIES, cat) ? cat : "other";
    return `<span class="pill">${escapeText(BUG_CATEGORIES[safe])}</span>`;
  }

  function myBugsHtml(list) {
    if (!account?.preview && !state.bugsReady) {
      return state.bugsError
        ? '<p class="hint">Deine Meldungen konnten gerade nicht geladen werden. Bitte lade die Seite neu.</p>'
        : account?.is_admin
          ? '<p class="hint">Die Bugreport-Tabelle existiert noch nicht. Bitte zuerst <code>supabase/support.sql</code> im Supabase SQL Editor ausführen.</p>'
          : '<p class="hint">Das Bugreport-System ist aktuell noch nicht aktiviert.</p>';
    }
    if (!list.length) {
      return `<div class="bug-empty">
        ${icon("bug")}
        <h3>Noch keine Meldungen</h3>
        <p>Wenn dir ein Fehler auffällt, kannst du ihn hier melden und später den Status verfolgen.</p>
        <button type="button" class="action primary" data-bug-modal-tab="new">${icon("plus")}<span>Bug melden</span></button>
      </div>`;
    }
    return `<div class="bug-user-list">${list.map(report => {
      const techParts = [report.page_route, report.device_info].filter(Boolean);
      return `<article class="bug-user-card">
        <div class="bug-card-head">
          <div class="bug-badges">
            ${statusBadgeHtml(report.status)}
            ${categoryBadgeHtml(report.category)}
          </div>
          <time datetime="${escapeText(report.created_at || "")}">${escapeText(formatDateTime(report.created_at))}</time>
        </div>
        <h3>${escapeText(report.title)}</h3>
        <div class="bug-desc">${renderParagraphs(report.description)}</div>
        ${techParts.length ? `<div class="bug-tech-line">Mitgesendet: ${escapeText(techParts.join(" · "))}</div>` : ""}
        ${report.admin_note ? `<div class="bug-admin-reply">
          <div class="bug-reply-head">${icon("message")}<span>Rückmeldung von Andrew</span></div>
          <div class="bug-reply-body">${renderParagraphs(report.admin_note)}</div>
        </div>` : ""}
      </article>`;
    }).join("")}</div>`;
  }

  function openBugReport(initialTab = "new") {
    if (!account) return;
    bugModalTab = initialTab === "mine" ? "mine" : "new";
    renderBugModal();
  }

  function renderBugModal() {
    if (!account) return;
    const owner = account;
    const mine = myBugReports();
    const tech = currentTechInfo();

    const tabsHtml = `<div class="choices compact bug-modal-tabs" role="group" aria-label="Bugreport-Ansicht">
      <button type="button" data-bug-modal-tab="new" aria-pressed="${bugModalTab === "new"}">Bug melden</button>
      <button type="button" data-bug-modal-tab="mine" aria-pressed="${bugModalTab === "mine"}">Meine Meldungen${mine.length ? " (" + mine.length + ")" : ""}</button>
    </div>`;

    let bodyHtml;
    if (bugModalTab === "mine") {
      bodyHtml = myBugsHtml(mine);
    } else if (!owner.preview && !state.bugsReady) {
      bodyHtml = state.bugsError
        ? '<p class="hint">Das Bugreport-System konnte gerade nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.</p>'
        : owner.is_admin
          ? '<p class="hint">Für das Bugreport-System bitte zuerst <code>supabase/support.sql</code> im Supabase SQL Editor ausführen und die Seite neu laden.</p>'
          : '<p class="hint">Das Bugreport-System ist aktuell noch nicht aktiviert. Bitte versuche es später erneut.</p>';
    } else {
      bodyHtml = `<form id="bug-form">
        <label>Kategorie
          <select name="category">
            ${Object.entries(BUG_CATEGORIES).map(([key, label]) =>
              `<option value="${key}">${escapeText(label)}</option>`).join("")}
          </select>
        </label>
        <label>Kurztitel
          <input name="title" required maxlength="150" placeholder="z. B. Video startet auf dem Handy nicht">
        </label>
        <label>Beschreibung
          <textarea name="description" rows="5" required maxlength="3000"
            placeholder="Was genau ist passiert? Auf welcher Seite oder bei welchem Video tritt der Fehler auf?"></textarea>
        </label>
        <div class="bug-tech-opt">
          <label class="tick">
            <input type="checkbox" name="includeTech" checked>
            <span>Technische Infos mitsenden (Seite &amp; Bildschirmgröße)</span>
          </label>
          <small class="tech-preview" id="bug-tech-preview">Wird mitgesendet: <code>${escapeText(tech.preview)}</code></small>
        </div>
        <div role="alert"></div>
        <div class="editor-buttons">
          <button class="action primary" type="submit">${icon("bug")}Bug absenden</button>
        </div>
      </form>`;
    }

    showPanel("Bug melden", `${tabsHtml}<div class="bug-modal-body">${bodyHtml}</div>`);

    const form = $("#bug-form");
    if (!form) return;
    const { category, title, description, includeTech } = form.elements;
    const techPreview = $("#bug-tech-preview");
    const errorEl = form.querySelector('[role="alert"]');
    const submitBtn = form.querySelector('[type="submit"]');

    includeTech.onchange = () => {
      if (!techPreview) return;
      techPreview.innerHTML = includeTech.checked
        ? `Wird mitgesendet: <code>${escapeText(tech.preview)}</code>`
        : "Es werden keine technischen Infos mitgesendet.";
    };

    form.onsubmit = async event => {
      event.preventDefault();
      if (owner !== account || form.ariaBusy === "true") return;
      const cleanTitle = title.value.trim();
      const cleanDesc = description.value.trim();
      const cleanCat = Object.hasOwn(BUG_CATEGORIES, category.value) ? category.value : "other";
      if (!cleanTitle || cleanTitle.length > 150) {
        errorEl.textContent = cleanTitle ? "Der Titel darf höchstens 150 Zeichen lang sein." : "Bitte gib einen kurzen Titel ein.";
        title.focus();
        return;
      }
      if (!cleanDesc || cleanDesc.length > 3000) {
        errorEl.textContent = cleanDesc ? "Die Beschreibung darf höchstens 3000 Zeichen lang sein." : "Bitte beschreibe das Problem kurz.";
        description.focus();
        return;
      }
      errorEl.textContent = "";
      const payload = {
        title: cleanTitle,
        category: cleanCat,
        description: cleanDesc,
        page_route: includeTech.checked ? tech.pageRoute : "",
        device_info: includeTech.checked ? tech.deviceInfo : "",
      };

      form.ariaBusy = "true";
      for (const el of form.elements) el.disabled = true;
      submitBtn.textContent = "Wird gesendet …";

      try {
        let created;
        if (owner.preview) {
          const now = new Date().toISOString();
          created = {
            id: crypto.randomUUID(),
            user_id: owner.id,
            user_email: "vorschau@vibesbyandrew.local",
            ...payload,
            status: "open",
            admin_note: "",
            created_at: now,
            updated_at: now,
          };
        } else {
          const client = host()?.getClient?.();
          if (!client) throw new Error("Keine Verbindung zur Datenbank.");
          const { data, error: failure } = await client
            .from("bug_reports")
            .insert(payload)
            .select()
            .single();
          if (failure) {
            if (isMissingTable(failure)) {
              throw new Error("Die Bugreport-Tabelle fehlt noch in Supabase (supabase/support.sql).");
            }
            if (failure.code === "42501") {
              throw new Error("Keine Berechtigung zum Senden. Prüfe deinen Kontostatus.");
            }
            throw new Error("Senden fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.");
          }
          created = data;
        }
        if (owner !== account) return;
        state.bugs = sortBugs([created, ...state.bugs.filter(item => item.id !== created.id)]);
        publish();
        notify("Bugreport gesendet");
        if (form.isConnected && panel.open) {
          bugModalTab = "mine";
          renderBugModal();
        }
      } catch (failure) {
        errorEl.textContent = failure.message || "Senden fehlgeschlagen.";
        if (form.isConnected) {
          form.ariaBusy = "false";
          for (const el of form.elements) el.disabled = false;
          submitBtn.innerHTML = `${icon("bug")}Bug absenden`;
        }
      }
    };
  }

  /* Admin-Tab: FAQ-Verwaltung (#verwalten -> faq) */
  function manageFaqHtml() {
    if (!state.faqsReady) {
      return state.faqsError
        ? '<p class="hint">Die FAQs konnten nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.</p>'
        : '<p class="hint">Für bearbeitbare FAQs bitte <code>supabase/support.sql</code> im Supabase SQL Editor ausführen und die Seite neu laden.</p>';
    }
    const list = sortFaqs(state.faqs);
    const rows = list.length
      ? `<ul class="manage compact layout-list faq-manage-list">${list.map((faq, idx) => {
          const cat = String(faq.category || "").trim();
          const excerpt = String(faq.answer || "").replace(/\s+/g, " ").trim().slice(0, 140);
          return `<li class="${faq.visible === false ? "is-hidden" : ""}">
            <div class="layout-info">
              <span class="rank-pill">#${idx + 1}</span>
              <div class="faq-manage-copy">
                <strong>${escapeText(faq.question)}</strong>
                <span class="byline">${escapeText(excerpt)}${faq.answer?.length > 140 ? " …" : ""}</span>
                <div class="badge-row">
                  ${cat ? `<span class="pill">${escapeText(cat)}</span>` : ""}
                  <span class="pill ${faq.visible === false ? "" : "accent"}">${faq.visible === false ? "Versteckt" : "Sichtbar"}</span>
                </div>
              </div>
            </div>
            <div class="row-actions">
              <button type="button" class="round small" data-faq-move="${escapeText(faq.id)}:-1" ${idx === 0 ? "disabled" : ""} aria-label="Nach oben" title="Nach oben">${icon("up")}</button>
              <button type="button" class="round small" data-faq-move="${escapeText(faq.id)}:1" ${idx === list.length - 1 ? "disabled" : ""} aria-label="Nach unten" title="Nach unten">${icon("down")}</button>
              <button type="button" class="round small" data-faq-toggle="${escapeText(faq.id)}" aria-label="${faq.visible === false ? "Einblenden" : "Verstecken"}" title="${faq.visible === false ? "Einblenden" : "Verstecken"}">${icon(faq.visible === false ? "eyeOff" : "eye")}</button>
              <button type="button" class="action secondary" data-edit-faq="${escapeText(faq.id)}" aria-label="Bearbeiten: ${escapeText(faq.question)}">${icon("edit")}<span>Bearbeiten</span></button>
              <button type="button" class="round small danger" data-delete-faq="${escapeText(faq.id)}" aria-label="Löschen: ${escapeText(faq.question)}" title="Löschen">${icon("trash")}</button>
            </div>
          </li>`;
        }).join("")}</ul>`
      : '<p class="hint">Noch keine FAQ-Einträge vorhanden. Erstelle oben die erste Frage.</p>';

    return `<div class="section-title">
        <h2>FAQ verwalten</h2>
        <button type="button" class="action primary" data-new-faq>${icon("plus")}Frage hinzufügen</button>
      </div>
      <p class="hint">Sichtbare Einträge erscheinen direkt auf der <a class="inline-link" href="#faq">FAQ-Seite</a>. Mit den Pfeilen legst du die Reihenfolge fest.</p>
      ${rows}`;
  }

  function openFaqEditor(id = null) {
    if (!account?.is_admin) return;
    if (!state.faqsReady) {
      return showPanel("Datenbank aktualisieren", "<p>Bitte zuerst <code>supabase/support.sql</code> im Supabase SQL Editor ausführen und neu laden.</p>");
    }
    const owner = account;
    const row = id ? state.faqs.find(item => item.id === id) : null;
    if (id && !row) return;
    const editing = Boolean(row);
    const existingCats = faqCategories(state.faqs);

    showPanel(editing ? "FAQ bearbeiten" : "FAQ hinzufügen", `<form id="faq-form">
      <label>Frage
        <input name="question" required maxlength="200" value="${escapeText(row?.question || "")}" placeholder="z. B. Wie funktioniert die Freigabe?">
      </label>
      <label>Kategorie (optional)
        <input name="category" maxlength="60" list="faq-cat-list" value="${escapeText(row?.category || "")}" placeholder="z. B. Zugang, Videos, Geräte">
        <datalist id="faq-cat-list">${existingCats.map(c => `<option value="${escapeText(c)}"></option>`).join("")}</datalist>
      </label>
      <label>Antwort
        <textarea name="answer" rows="6" required maxlength="4000" placeholder="Antwort eingeben …">${escapeText(row?.answer || "")}</textarea>
        <small>Zeilenumbrüche und Absätze werden auf der FAQ-Seite sauber übernommen.</small>
      </label>
      <label class="tick">
        <input type="checkbox" name="visible" ${row?.visible !== false ? "checked" : ""}>
        <span>Auf der FAQ-Seite sichtbar anzeigen</span>
      </label>
      <div role="alert"></div>
      <div class="editor-buttons">
        <button class="action primary" type="submit">Speichern</button>
        ${editing ? '<button class="remove" type="button" data-faq-modal-delete>Löschen</button>' : ""}
      </div>
    </form>`);

    const form = $("#faq-form");
    const { question, category, answer, visible } = form.elements;
    const errorEl = form.querySelector('[role="alert"]');
    const deleteBtn = form.querySelector("[data-faq-modal-delete]");

    async function run(remove) {
      if (owner !== account || !owner?.is_admin || form.ariaBusy === "true") return;
      if (remove && !confirm(`FAQ „${row.question}“ wirklich löschen?`)) return;
      errorEl.textContent = "";
      const buttons = form.querySelectorAll("button");

      if (!remove) {
        const q = question.value.trim();
        const a = answer.value.trim();
        const c = category.value.trim();
        if (!q || q.length > 200) {
          errorEl.textContent = q ? "Die Frage darf höchstens 200 Zeichen lang sein." : "Bitte gib eine Frage ein.";
          question.focus();
          return;
        }
        if (!a || a.length > 4000) {
          errorEl.textContent = a ? "Die Antwort darf höchstens 4000 Zeichen lang sein." : "Bitte gib eine Antwort ein.";
          answer.focus();
          return;
        }
        if (c.length > 60) {
          errorEl.textContent = "Die Kategorie darf höchstens 60 Zeichen lang sein.";
          category.focus();
          return;
        }
      }

      form.ariaBusy = "true";
      buttons.forEach(b => b.disabled = true);

      try {
        const client = host()?.getClient?.();
        if (remove) {
          if (!owner.preview) {
            if (!client) throw new Error("Keine Verbindung zur Datenbank.");
            const res = await client.from("faqs").delete().eq("id", row.id).select().single();
            if (res.error) throw new Error("Löschen fehlgeschlagen. Bitte versuche es erneut.");
          }
          if (owner !== account) return;
          state.faqs = state.faqs.filter(item => item.id !== row.id);
          if (form.isConnected) panel.close();
          publish();
          notify("FAQ gelöscht");
          return;
        }

        const nextOrder = editing
          ? (Number(row.sort_order) || 0)
          : Math.max(-1, ...state.faqs.map(item => Number(item.sort_order) || 0)) + 1;
        const payload = {
          question: question.value.trim(),
          category: category.value.trim(),
          answer: answer.value.trim(),
          visible: visible.checked,
          sort_order: nextOrder,
        };

        let savedRow;
        if (owner.preview) {
          const now = new Date().toISOString();
          savedRow = editing
            ? { ...row, ...payload, updated_at: now }
            : { id: crypto.randomUUID(), ...payload, created_at: now, updated_at: now };
        } else {
          if (!client) throw new Error("Keine Verbindung zur Datenbank.");
          const query = editing
            ? client.from("faqs").update(payload).eq("id", row.id)
            : client.from("faqs").insert(payload);
          const res = await query.select().single();
          if (res.error) {
            throw new Error(isMissingTable(res.error)
              ? "Bitte zuerst supabase/support.sql im Supabase SQL Editor ausführen."
              : "Speichern fehlgeschlagen. Prüfe deine Eingaben und die Verbindung.");
          }
          savedRow = res.data;
        }
        if (owner !== account) return;
        state.faqs = sortFaqs([savedRow, ...state.faqs.filter(item => item.id !== savedRow.id)]);
        if (form.isConnected) panel.close();
        publish();
        notify(editing ? "FAQ aktualisiert" : "FAQ hinzugefügt");
      } catch (failure) {
        errorEl.textContent = failure.message || "Aktion fehlgeschlagen.";
      } finally {
        if (form.isConnected) {
          form.ariaBusy = "false";
          buttons.forEach(b => b.disabled = false);
        }
      }
    }

    form.onsubmit = event => { event.preventDefault(); run(false); };
    if (deleteBtn) deleteBtn.onclick = () => run(true);
  }

  async function moveFaq(id, delta) {
    if (!account?.is_admin || !state.faqsReady || adminFaqBusy) return;
    const owner = account;
    const list = sortFaqs(state.faqs);
    const idx = list.findIndex(item => item.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= list.length) return;
    adminFaqBusy = true;
    try {
      [list[idx], list[target]] = [list[target], list[idx]];
      if (owner.preview) {
        state.faqs = sortFaqs(list.map((item, pos) => ({ ...item, sort_order: pos })));
      } else {
        const client = host()?.getClient?.();
        if (!client) return notify("Keine Verbindung");
        const results = await Promise.all(list.map((item, pos) =>
          client.from("faqs").update({ sort_order: pos }).eq("id", item.id).select().single()
        ));
        if (owner !== account) return;
        if (results.some(res => res.error)) return notify("Reihenfolge konnte nicht gespeichert werden");
        state.faqs = sortFaqs(results.map(res => res.data));
      }
      if (owner !== account) return;
      publish();
      notify("Reihenfolge gespeichert");
    } finally {
      adminFaqBusy = false;
    }
  }

  async function toggleFaqVisible(id) {
    if (!account?.is_admin || !state.faqsReady || adminFaqBusy) return;
    const owner = account;
    const row = state.faqs.find(item => item.id === id);
    if (!row) return;
    adminFaqBusy = true;
    try {
      const nextVisible = row.visible === false;
      let updated;
      if (owner.preview) {
        updated = { ...row, visible: nextVisible, updated_at: new Date().toISOString() };
      } else {
        const client = host()?.getClient?.();
        if (!client) return notify("Keine Verbindung");
        const { data, error } = await client.from("faqs").update({ visible: nextVisible }).eq("id", id).select().single();
        if (owner !== account) return;
        if (error) return notify("Sichtbarkeit konnte nicht geändert werden");
        updated = data;
      }
      state.faqs = sortFaqs([updated, ...state.faqs.filter(item => item.id !== id)]);
      publish();
      notify(updated.visible ? "FAQ eingeblendet" : "FAQ versteckt");
    } finally {
      adminFaqBusy = false;
    }
  }

  async function deleteFaq(id) {
    if (!account?.is_admin || !state.faqsReady || adminFaqBusy) return;
    const owner = account;
    const row = state.faqs.find(item => item.id === id);
    if (!row || !confirm(`FAQ „${row.question}“ wirklich löschen?`)) return;
    adminFaqBusy = true;
    try {
      if (!owner.preview) {
        const client = host()?.getClient?.();
        if (!client) return notify("Keine Verbindung");
        const { error } = await client.from("faqs").delete().eq("id", id).select().single();
        if (owner !== account) return;
        if (error) return notify("FAQ konnte nicht gelöscht werden");
      }
      state.faqs = state.faqs.filter(item => item.id !== id);
      publish();
      notify("FAQ gelöscht");
    } finally {
      adminFaqBusy = false;
    }
  }

  /* Admin-Tab: Bugreports-Postfach (#verwalten -> bugs) */
  function manageBugsHtml() {
    if (!state.bugsReady) {
      return state.bugsError
        ? '<p class="hint">Bugreports konnten nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.</p>'
        : '<p class="hint">Für das Bugreport-Postfach bitte <code>supabase/support.sql</code> im Supabase SQL Editor ausführen und die Seite neu laden.</p>';
    }

    const all = sortBugs(state.bugs);
    const counts = {
      open: all.filter(b => b.status === "open").length,
      in_progress: all.filter(b => b.status === "in_progress").length,
      done: all.filter(b => b.status === "done").length,
      all: all.length,
    };
    const filtered = adminBugFilter === "all" ? all : all.filter(b => b.status === adminBugFilter);

    const filterHtml = `<div class="choices bug-admin-filters" role="group" aria-label="Status filtern">
      <button type="button" data-bug-filter="open" aria-pressed="${adminBugFilter === "open"}">Offen (${counts.open})</button>
      <button type="button" data-bug-filter="in_progress" aria-pressed="${adminBugFilter === "in_progress"}">In Arbeit (${counts.in_progress})</button>
      <button type="button" data-bug-filter="done" aria-pressed="${adminBugFilter === "done"}">Erledigt (${counts.done})</button>
      <button type="button" data-bug-filter="all" aria-pressed="${adminBugFilter === "all"}">Alle (${counts.all})</button>
    </div>`;

    const listHtml = filtered.length
      ? `<div class="bug-admin-list">${filtered.map(bug => {
          const techParts = [bug.page_route, bug.device_info].filter(Boolean);
          return `<article class="bug-admin-card" data-bug-card="${escapeText(bug.id)}">
            <div class="bug-card-head">
              <div class="bug-badges">
                ${statusBadgeHtml(bug.status)}
                ${categoryBadgeHtml(bug.category)}
              </div>
              <div class="bug-meta">
                <span class="bug-sender">${escapeText(bug.user_email || "Unbekanntes Konto")}</span>
                <time datetime="${escapeText(bug.created_at || "")}">${escapeText(formatDateTime(bug.created_at))}</time>
              </div>
            </div>
            <h3>${escapeText(bug.title)}</h3>
            <div class="bug-desc">${renderParagraphs(bug.description)}</div>
            ${techParts.length ? `<div class="bug-tech-line">Kontext: <code>${escapeText(techParts.join(" · "))}</code></div>` : ""}
            <form class="bug-admin-form" data-bug-admin-form="${escapeText(bug.id)}">
              <div class="bug-status-switch" role="group" aria-label="Status ändern">
                <span class="sub-label">Status:</span>
                ${Object.entries(BUG_STATUSES).map(([key, label]) => `<button type="button"
                  data-bug-status="${escapeText(bug.id)}:${key}"
                  aria-pressed="${bug.status === key}">${escapeText(label)}</button>`).join("")}
              </div>
              <label class="bug-note-field">
                <span>Admin-Notiz / Rückmeldung (für den Nutzer unter „Meine Meldungen“ sichtbar)</span>
                <textarea name="adminNote" rows="2" maxlength="1000" placeholder="Optionale Antwort oder Hinweis …">${escapeText(bug.admin_note || "")}</textarea>
              </label>
              <div class="bug-admin-actions">
                <button type="submit" class="action secondary">${icon("check")}<span>Notiz speichern</span></button>
                <button type="button" class="remove" data-bug-delete="${escapeText(bug.id)}">Löschen</button>
              </div>
            </form>
          </article>`;
        }).join("")}</div>`
      : `<p class="hint">${all.length
          ? "Keine Bugreports mit diesem Status."
          : "Noch keine Bugreports eingegangen."}</p>`;

    return `<div class="section-title"><h2>Bugreports</h2></div>
      <p class="hint">Hier landen Fehlermeldungen von freigeschalteten Nutzern. Status und optionale Rückmeldung erscheinen sofort in „Meine Meldungen“.</p>
      ${filterHtml}
      ${listHtml}`;
  }

  async function updateBugReport(id, patch, toastText) {
    if (!account?.is_admin || !state.bugsReady || adminBugBusy.has(id)) return;
    const owner = account;
    const existing = state.bugs.find(item => item.id === id);
    if (!existing) return;
    adminBugBusy.add(id);
    const card = app.querySelector(`[data-bug-card="${id}"]`);
    const buttons = card ? card.querySelectorAll("button") : [];
    buttons.forEach(b => b.disabled = true);
    try {
      const cleanPatch = {
        status: Object.hasOwn(BUG_STATUSES, patch.status) ? patch.status : existing.status,
        admin_note: String(patch.admin_note ?? existing.admin_note ?? "").trim().slice(0, 1000),
      };
      let updated;
      if (owner.preview) {
        updated = { ...existing, ...cleanPatch, updated_at: new Date().toISOString() };
      } else {
        const client = host()?.getClient?.();
        if (!client) return notify("Keine Verbindung");
        const { data, error } = await client
          .from("bug_reports")
          .update(cleanPatch)
          .eq("id", id)
          .select()
          .single();
        if (owner !== account) return;
        if (error) return notify("Speichern fehlgeschlagen");
        updated = data;
      }
      state.bugs = sortBugs([updated, ...state.bugs.filter(item => item.id !== id)]);
      publish();
      notify(toastText);
    } finally {
      adminBugBusy.delete(id);
      buttons.forEach(b => { if (b.isConnected) b.disabled = false; });
    }
  }

  async function deleteBugReport(id) {
    if (!account?.is_admin || !state.bugsReady || adminBugBusy.has(id)) return;
    const owner = account;
    const existing = state.bugs.find(item => item.id === id);
    if (!existing || !confirm(`Bugreport „${existing.title}“ wirklich löschen?`)) return;
    adminBugBusy.add(id);
    try {
      if (!owner.preview) {
        const client = host()?.getClient?.();
        if (!client) return notify("Keine Verbindung");
        const { error } = await client.from("bug_reports").delete().eq("id", id).select().single();
        if (owner !== account) return;
        if (error) return notify("Bugreport konnte nicht gelöscht werden");
      }
      state.bugs = state.bugs.filter(item => item.id !== id);
      publish();
      notify("Bugreport gelöscht");
    } finally {
      adminBugBusy.delete(id);
    }
  }

  /* Ereignisse (100 % CSP-konform ohne Inline-Handler) */
  document.addEventListener("click", event => {
    const control = event.target.closest(
      "[data-open-bug], [data-bug-modal-tab], [data-faq-cat], [data-jump-manage-faq], " +
      "[data-new-faq], [data-edit-faq], [data-faq-move], [data-faq-toggle], [data-delete-faq], " +
      "[data-bug-filter], [data-bug-status], [data-bug-delete]"
    );
    if (!control) return;
    const d = control.dataset;

    if ("openBug" in d) {
      openBugReport(d.openBug === "mine" ? "mine" : "new");
      return;
    }
    if (d.bugModalTab) {
      bugModalTab = d.bugModalTab === "mine" ? "mine" : "new";
      renderBugModal();
      panel.querySelector(`[data-bug-modal-tab="${bugModalTab}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (d.faqCat !== undefined) {
      faqCategory = d.faqCat || "all";
      const list = visibleFaqs();
      const matches = filteredFaqs(list);
      const box = $("#faq-list");
      const count = $("#faq-count");
      if (box) box.innerHTML = faqItemsHtml(matches);
      if (count) count.textContent = matches.length === 1 ? "1 Eintrag" : matches.length + " Einträge";
      app.querySelectorAll("[data-faq-cat]").forEach(btn => {
        btn.setAttribute("aria-pressed", btn.dataset.faqCat.toLowerCase() === faqCategory.toLowerCase());
      });
      return;
    }
    if ("jumpManageFaq" in d && account?.is_admin) {
      manageTab = "faq";
      location.hash = "verwalten";
      if (route() === "verwalten") render();
      return;
    }

    if (!account?.is_admin) return;
    if ("newFaq" in d) return openFaqEditor(null);
    if (d.editFaq) return openFaqEditor(d.editFaq);
    if (d.faqMove) {
      const [id, delta] = d.faqMove.split(":");
      return moveFaq(id, Number(delta));
    }
    if (d.faqToggle) return toggleFaqVisible(d.faqToggle);
    if (d.deleteFaq) return deleteFaq(d.deleteFaq);

    if (d.bugFilter) {
      adminBugFilter = d.bugFilter;
      render();
      app.querySelector(`[data-bug-filter="${adminBugFilter}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (d.bugStatus) {
      const sep = d.bugStatus.lastIndexOf(":");
      const id = d.bugStatus.slice(0, sep);
      const nextStatus = d.bugStatus.slice(sep + 1);
      const card = control.closest("[data-bug-card]");
      const note = card?.querySelector('textarea[name="adminNote"]')?.value;
      return updateBugReport(id, { status: nextStatus, admin_note: note }, `Status: ${BUG_STATUSES[nextStatus] || nextStatus}`);
    }
    if (d.bugDelete) return deleteBugReport(d.bugDelete);
  });

  app.addEventListener("input", event => {
    if (event.target.id !== "faq-search") return;
    faqQuery = event.target.value;
    const matches = filteredFaqs(visibleFaqs());
    const box = $("#faq-list");
    const count = $("#faq-count");
    if (box) box.innerHTML = faqItemsHtml(matches);
    if (count) count.textContent = matches.length === 1 ? "1 Eintrag" : matches.length + " Einträge";
  });

  app.addEventListener("submit", event => {
    const form = event.target.closest("[data-bug-admin-form]");
    if (!form || !account?.is_admin) return;
    event.preventDefault();
    const id = form.dataset.bugAdminForm;
    const note = form.elements.adminNote?.value || "";
    updateBugReport(id, { admin_note: note }, "Rückmeldung gespeichert");
  });

  window.vibesSupport = {
    reset,
    setPreview,
    fetchState,
    commitState,
    openBugCount,
    homeBannerHtml,
    faqPageHtml,
    openBugReport,
    manageFaqHtml,
    manageBugsHtml,
  };
})();
