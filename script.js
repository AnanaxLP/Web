const image = (seed, w = 1600, h = 900) =>
  `url("https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}")`;

const youtubeSearch = (title) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`AnanaxLP ${title}`)}`;

const tabs = [
  { id: "startseite", label: "Startseite" },
  { id: "vlogs", label: "Vlogs" },
  { id: "classcraft-2", label: "ClassCraft 2" },
  { id: "the-finals", label: "The Finals" },
  { id: "huettenparty", label: "HüttenParty" },
  { id: "manhunt", label: "ManHunt" },
  { id: "classcraft-3", label: "ClassCraft 3" },
];

const projects = {
  "startseite": {
    label: "VibesByAndrew",
    heroClass: "",
    heroFont: "",
    image: image("vibesbyandrew-night-city", 2200, 1300),
    tagline: "This Website provides you with all important Projects done by Andrew..",
  },
  vlogs: {
    label: "Vlogs",
    heroClass: "",
    heroFont: "",
    image: image("vibesbyandrew-friends-vlogs", 2200, 1300),
    tagline: "Einblick in unser Leben - Paulaner Garten",
    description:
      "Vlogs, Ausflüge, Chortage und die legendären Weihnachtswochen gesammelt an einem Platz.",
    videos: [
      {
        title: "Weihnachtsvlog 2.0 (Part 1)",
        episode: "17/12/23",
        image: image("weihnachtsvlog-2-part-1"),
        description:
          "Die Legacy aus 2022 geht weiter: Weihnachtskonzert, Simpleclub, Proben und sehr viel Dezember-Energie.",
      },
      {
        title: "Eichstätt Vlog",
        episode: "21/6/23",
        image: image("eichstaett-vlog"),
        description:
          "Der Chor besucht Eichstätt, wird in Gastfamilien aufgeteilt und nimmt Kurs auf Sommerkonzert.",
      },
      {
        title: "SpontanerChorTagVlog",
        episode: "18/6/23",
        image: image("spontaner-chor-tag-vlog"),
        description: "Ganz plötzlich wollten alle einen Vlog vom Chor-Probentag.",
      },
      {
        title: "Nach EichstättVlog",
        episode: "23/6/23",
        image: image("nach-eichstaett-vlog"),
        description: "Der kleine Nachklapp, wenn ein Trip einfach noch Content übrig lässt.",
      },
      {
        title: "LeipzigVlog",
        episode: "18/8/23",
        image: image("leipzig-vlog"),
        description: "Sommer, Stadt, Freunde und viel zu viele spontane Szenen.",
      },
      {
        title: "The Voice of Chorlager",
        episode: "18/10/23",
        image: image("voice-of-chorlager"),
        description: "Chorlager, aber mit Talent-Show-Vibes.",
      },
    ],
  },
  "classcraft-2": {
    label: "ClassCraft 2",
    heroClass: "",
    heroFont: "",
    image: image("classcraft-2-minecraft-river", 2200, 1300),
    tagline: "Kann man Dings machen, dass man nicht so high Dings hat? - Angelika",
    description:
      "Die zweite Minecraft-Staffel: Kupfer, Chaos, Villager und Momente, die keiner richtig erklären kann.",
    videos: [
      {
        title: "Kupfer an die Macht!",
        episode: "Folge 7",
        image: image("classcraft-2-kupfer-an-die-macht"),
      },
      {
        title: "Niklas beklaut Lurz",
        episode: "Folge 6",
        image: image("classcraft-2-niklas-beklaut-lurz"),
      },
      {
        title: "Villager Struggel ist real",
        episode: "Folge 5",
        image: image("classcraft-2-villager-struggel"),
      },
      {
        title: "Warum klauen alle mein Bett?",
        episode: "Folge 4",
        image: image("classcraft-2-bett"),
      },
      {
        title: "Niklas bringt mich um...",
        episode: "Folge 3",
        image: image("classcraft-2-niklas-bringt-mich-um"),
      },
      {
        title: "Niklas Full Dia?",
        episode: "Folge 2",
        image: image("classcraft-2-full-dia"),
      },
    ],
  },
  "the-finals": {
    label: "The Finals",
    heroClass: "compact",
    heroFont: "heavy-title",
    image: image("the-finals-arena", 2200, 1100),
    tagline: "Arena, Teamplay und sehr viel Eskalation.",
    description:
      "Competitive Clips aus The Finals, wenn alles gleichzeitig explodiert und trotzdem jemand den Cashout will.",
    videos: [
      {
        title: "Alle guten Dinge sind 4...",
        episode: "Turnier",
        image: image("the-finals-alle-guten-dinge"),
      },
      {
        title: "Hier ist eindeutig zu viel los für mich..",
        episode: "Mit StealthySnow und CrystalImpala",
        image: image("the-finals-zu-viel-los"),
      },
    ],
  },
  huettenparty: {
    label: "HüttenParty",
    heroClass: "compact",
    heroFont: "marker-title",
    image: image("huettenparty-vibes", 2200, 1100),
    tagline: "Eine Sammlung für alles, was nicht in eine normale Kategorie passt.",
    description:
      "Party-, Freunde- und Ausflugsclips, die ihren eigenen Platz verdient haben.",
    videos: [
      {
        title: "HüttenParty Highlights",
        episode: "Best Of",
        image: image("huettenparty-highlights"),
      },
      {
        title: "Nachts um halb drei",
        episode: "Short",
        image: image("huettenparty-nachts"),
      },
      {
        title: "Der Morgen danach",
        episode: "Vlog",
        image: image("huettenparty-morgen"),
      },
    ],
  },
  manhunt: {
    label: "ManHunt",
    heroClass: "compact",
    heroFont: "marker-title",
    image: image("minecraft-manhunt-forest", 2200, 1100),
    tagline: "Jagen, rennen, schreien, weiter rennen.",
    description:
      "Minecraft-ManHunt-Folgen und Clips, wenn die Verfolger näher kommen als geplant.",
    videos: [
      {
        title: "ManHunt Auftakt",
        episode: "Folge 1",
        image: image("manhunt-auftakt"),
      },
      {
        title: "Fast erwischt",
        episode: "Folge 2",
        image: image("manhunt-fast-erwischt"),
      },
      {
        title: "Das Nether-Problem",
        episode: "Folge 3",
        image: image("manhunt-nether"),
      },
    ],
  },
  "classcraft-3": {
    label: "ClassCraft 3",
    heroClass: "",
    heroFont: "heavy-title",
    image: image("classcraft-3-gold-room", 2200, 1300),
    tagline: "ClassCraft 3, ein kleines Minecraft Projekt",
    description:
      "Die neue Staffel mit Kupfer, Koch-Fieber, besseren Thumbnails und noch mehr Minecraft-Drama.",
    videos: [
      {
        title: "Koch-FIEBER mit Oli | ClassCraft 3 #2",
        episode: "Folge 2",
        image: image("classcraft-3-koch-fieber"),
      },
      {
        title: "Kupferrüstung in Minecraft?! | ClassCraft 3 #1",
        episode: "Folge 1",
        image: image("classcraft-3-kupferruestung"),
      },
    ],
  },
};

const timeline = [
  { title: "WeihnachtsVlog", date: "12/12/22", x: "3%", y: "1.6rem", color: "#a51717" },
  { title: "Weihnachtsvlog Extended Scenes", date: "21/12/22", x: "5%", y: "-3.2rem", color: "#a51717" },
  { title: "Vlog - Musik Exkursion Edition", date: "28/3/23", x: "28%", y: "2.2rem", color: "#a51717" },
  { title: "SpontanerChorTagVlog", date: "18/6/23", x: "48%", y: "1.2rem", color: "#111111" },
  { title: "Eichstätt Vlog", date: "21/6/23", x: "50%", y: "-3.2rem", color: "#555555" },
  { title: "Nach EichstättVlog", date: "23/6/23", x: "51%", y: "3rem", color: "#555555" },
  { title: "Geschichten von Seefeld", date: "28/7/23", x: "58%", y: "-0.1rem", color: "#777777" },
  { title: "LeipzigVlog", date: "18/8/23", x: "63%", y: "2.4rem", color: "#a51717" },
  { title: "The Voice of Chorlager", date: "18/10/23", x: "78%", y: "2.2rem", color: "#8d1b1b" },
  { title: "WeihnachtsVlog 2.0", date: "17/12/23", x: "92%", y: "2.1rem", color: "#a51717" },
];

const app = document.querySelector("#app");
const navMenu = document.querySelector("#navMenu");
const navToggle = document.querySelector("#navToggle");
const navCurrentLabel = document.querySelector("#navCurrentLabel");
const searchPanel = document.querySelector("#searchPanel");
const searchInput = document.querySelector("#searchInput");
const searchResults = document.querySelector("#searchResults");
const toTop = document.querySelector("#toTop");

function renderNavigation() {
  navMenu.innerHTML = tabs
    .map((tab) => `<a href="#${tab.id}" data-tab="${tab.id}">${tab.label}</a>`)
    .join("");
}

function videoUrl(video) {
  return video.url || youtubeSearch(video.title);
}

function styleVar(name, value) {
  return `${name}: ${value};`;
}

function renderHero(project) {
  return `
    <section class="hero ${project.heroClass || ""}" style="${styleVar("--hero-image", project.image)}">
      <div class="hero-title-box">
        <h1 class="hero-title ${project.heroFont || ""}">${project.label}</h1>
      </div>
      <a class="scroll-cue" href="#content" aria-label="Zum Inhalt springen"></a>
    </section>
  `;
}

function renderVideoCard(video, theme = "dark") {
  return `
    <article class="video-card ${theme === "light" ? "light" : ""}">
      <a
        class="thumb"
        href="${videoUrl(video)}"
        target="_blank"
        rel="noreferrer"
        style="${styleVar("--image", video.image)}"
        aria-label="${video.title} auf YouTube suchen"
      >
        <span class="thumb-channel">AnanaxLP<span>${video.episode || "Video"}</span></span>
        <span class="play" aria-hidden="true"></span>
        <span class="watch">Ansehen auf YouTube</span>
      </a>
      <h3 class="video-title">${video.title}</h3>
      ${video.episode ? `<p class="episode">${video.episode}</p>` : ""}
    </article>
  `;
}

function renderHome() {
  const featured = ["vlogs", "classcraft-2", "classcraft-3"].map((id) => projects[id]);
  const latest = [
    ...projects["classcraft-3"].videos,
    ...projects["the-finals"].videos,
    ...projects["vlogs"].videos.slice(0, 1),
  ].slice(0, 3);

  return `
    ${renderHero(projects.startseite)}
    <section class="intro-band" id="content">
      <p>${projects.startseite.tagline}</p>
    </section>
    <section class="section">
      <div class="section-inner">
        <h2 class="section-heading red">News</h2>
        <div class="news-grid">
          ${latest
            .map(
              (video) => `
                <a class="news-card" href="${videoUrl(video)}" target="_blank" rel="noreferrer">
                  <span class="news-card-image" style="${styleVar("--image", video.image)}"></span>
                  <div>
                    <h3>${video.title}</h3>
                    <p>${video.episode || "Neues Projekt"}</p>
                  </div>
                </a>
              `,
            )
            .join("")}
        </div>
      </div>
    </section>
    <section class="section alt">
      <div class="section-inner">
        <h2 class="section-heading">Alle Tabs</h2>
        <div class="overview-grid">
          ${tabs
            .filter((tab) => tab.id !== "startseite")
            .map((tab) => {
              const project = projects[tab.id];
              return `
                <a class="overview-card" href="#${tab.id}">
                  <span class="overview-card-image" style="${styleVar("--image", project.image)}"></span>
                  <div>
                    <h3>${project.label}</h3>
                    <p>${project.description}</p>
                  </div>
                </a>
              `;
            })
            .join("")}
        </div>
      </div>
    </section>
    <section class="section" id="content-overview">
      <div class="content-banner" style="${styleVar("--banner-image", image("content-low-poly", 2200, 500))}">
        <h2>Content</h2>
      </div>
      <div class="feature-list">
        ${featured
          .map(
            (project) => `
              <a class="feature-row" href="#${tabs.find((tab) => tab.label === project.label).id}">
                <span class="feature-image" style="${styleVar("--image", project.image)}"></span>
                <span class="feature-copy">
                  <h3>${project.label}</h3>
                  <p>${project.tagline}</p>
                </span>
              </a>
            `,
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderTimeline() {
  return `
    <section class="section" id="timeline">
      <div class="section-inner">
        <h2 class="section-heading">Timeline</h2>
      </div>
      <div class="timeline-wrap">
        <div class="timeline">
          ${timeline
            .map(
              (event) => `
                <div class="timeline-event" style="--x: ${event.x}; --y: ${event.y}; --event-color: ${event.color};">
                  <strong>${event.title}</strong>
                  <span>${event.date}</span>
                  <i class="timeline-dot" aria-hidden="true"></i>
                </div>
              `,
            )
            .join("")}
          <div class="timeline-track">
            <div class="timeline-months">
              <span>Dec</span><span>2023</span><span>Apr</span><span>Jun</span><span>Aug</span><span>Oct</span><span>Dec</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderProject(id) {
  const project = projects[id];
  const isVlogs = id === "vlogs";
  const isDarkGrid = id === "classcraft-2";
  const gridClass = project.videos.length <= 2 ? "wide" : "";
  const firstVideo = project.videos[0];

  return `
    ${renderHero(project)}
    <section class="intro-band" id="content">
      <p>${project.tagline}</p>
    </section>
    ${isVlogs ? renderTimeline() : ""}
    ${
      isVlogs && firstVideo
        ? `
          <section class="section dark">
            <div class="section-inner split-showcase">
              ${renderVideoCard(firstVideo)}
              <div class="showcase-copy">
                <h2>${firstVideo.title}</h2>
                <p>${firstVideo.description}</p>
              </div>
            </div>
          </section>
        `
        : ""
    }
    <section class="section ${isDarkGrid ? "dark" : ""}">
      <div class="section-inner">
        <h2 class="section-heading">${isVlogs ? "Vlogs" : project.label}</h2>
        <div class="video-grid ${gridClass}">
          ${project.videos.map((video) => renderVideoCard(video, isDarkGrid ? "dark" : "light")).join("")}
        </div>
      </div>
    </section>
    ${
      id === "the-finals"
        ? `
          <section class="section">
            <div class="section-inner">
              <h2 class="section-heading">Shorts</h2>
              <div class="video-grid">
                ${["Realtalk wo ist der Schuss hin?", "Es war schon ein bisschen witzig", '"Hinter dir in der Tür!"']
                  .map((title) =>
                    renderVideoCard(
                      {
                        title,
                        episode: "Short",
                        image: image(`the-finals-short-${title}`),
                      },
                      "light",
                    ),
                  )
                  .join("")}
              </div>
            </div>
          </section>
        `
        : ""
    }
  `;
}

function renderPage(id) {
  const currentId = projects[id] ? id : "startseite";
  navCurrentLabel.textContent = tabs.find((tab) => tab.id === currentId).label;
  document.title = `${projects[currentId].label} | VibesByAndrew`;
  app.innerHTML = currentId === "startseite" ? renderHome() : renderProject(currentId);
  document.querySelectorAll("[data-tab]").forEach((item) => {
    item.classList.toggle("active", item.dataset.tab === currentId);
  });
  window.scrollTo({ top: 0, behavior: "instant" });
}

function currentRoute() {
  return window.location.hash.replace("#", "") || "startseite";
}

function allVideos() {
  return Object.entries(projects).flatMap(([projectId, project]) =>
    (project.videos || []).map((video) => ({
      ...video,
      project: project.label,
      projectId,
    })),
  );
}

function renderSearchResults(query = "") {
  const normalized = query.trim().toLowerCase();
  const results = allVideos().filter((video) =>
    `${video.title} ${video.episode || ""} ${video.project}`.toLowerCase().includes(normalized),
  );

  if (!normalized) {
    searchResults.innerHTML = `<p class="result">Tippe etwas ein, um Projekte zu finden.</p>`;
    return;
  }

  searchResults.innerHTML =
    results
      .map(
        (video) => `
          <a class="result" href="#${video.projectId}" data-search-result>
            <strong>${video.title}</strong>
            <span>${video.project} ${video.episode ? `- ${video.episode}` : ""}</span>
          </a>
        `,
      )
      .join("") || `<p class="result">Nichts gefunden. Versuch einen anderen Begriff.</p>`;
}

renderNavigation();
renderPage(currentRoute());
renderSearchResults();

navToggle.addEventListener("click", () => {
  const open = navMenu.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(open));
});

navMenu.addEventListener("click", () => {
  navMenu.classList.remove("open");
  navToggle.setAttribute("aria-expanded", "false");
});

window.addEventListener("hashchange", () => renderPage(currentRoute()));

document.addEventListener("click", (event) => {
  if (!event.target.closest(".nav-shell")) {
    navMenu.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
  }
});

document.querySelector("#searchToggle").addEventListener("click", () => {
  searchPanel.classList.add("open");
  searchPanel.setAttribute("aria-hidden", "false");
  searchInput.focus();
});

document.querySelector("#searchClose").addEventListener("click", closeSearch);

searchPanel.addEventListener("click", (event) => {
  if (event.target === searchPanel || event.target.closest("[data-search-result]")) {
    closeSearch();
  }
});

searchInput.addEventListener("input", () => renderSearchResults(searchInput.value));

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeSearch();
  }
});

function closeSearch() {
  searchPanel.classList.remove("open");
  searchPanel.setAttribute("aria-hidden", "true");
  searchInput.value = "";
  renderSearchResults();
}

window.addEventListener("scroll", () => {
  toTop.classList.toggle("visible", window.scrollY > 800);
});

toTop.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});
