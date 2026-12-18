// Öffentliche Designvorschau. Laufzeiten, einige Daten und Motive sind Beispiele.
// Private Videos und ihre YouTube-IDs gehören später in den geschützten Katalog.
const series = {
  gaming: "Gaming",
  vlogs: "Vlogs",
  huettenparty: "HüttenParty",
  "classcraft-2": "ClassCraft 2",
  "classcraft-3": "ClassCraft 3",
  "the-finals": "The Finals",
  manhunt: "ManHunt",
};

const examples = [
  {
    id: "schweden", project: "vlogs", title: "Schweden Vlog", cover: "schweden", duration: "38:24", year: 2025,
    description: "Eine Woche in Schweden mit den Jungs. Zwischen roten Hütten, kalten Seen und viel zu wenig Schlaf.",
    photos: ["fahrt", "haus", "see", "schweden"],
  },
  {
    id: "weihnachten", project: "vlogs", title: "Weihnachtsvlog 2.0", cover: "weihnachten", duration: "24:16",
    date: "2023-12-17", episode: "Teil 1",
    description: "Nach dem ersten Weihnachtsvlog gibt’s eine Fortsetzung. Diesmal mit Flo, den letzten Proben und unserem Weihnachtskonzert.",
    photos: ["weihnachten", "chor"],
  },
  {
    id: "kochen", project: "classcraft-3", title: "Koch-FIEBER mit Oli", cover: "classcraft", duration: "18:42",
    episode: "Folge 2", year: 2025, description: "Oli und ich übernehmen die Küche. Wer kümmert sich jetzt um die Mine?",
    photos: ["dorf", "classcraft", "gold"],
  },
  {
    id: "eichstaett", project: "vlogs", title: "Eichstätt Vlog", cover: "eichstaett", duration: "32:08", date: "2023-06-21",
    description: "Mit unserem Chor geht’s nach Eichstätt. Wir lernen die Gastfamilien kennen und proben gemeinsam für das Sommerkonzert.",
    photos: ["fahrt", "eichstaett", "chor"],
  },
  {
    id: "turnier", project: "the-finals", title: "Alle guten Dinge sind 4...", cover: "finals", duration: "14:35",
    episode: "Turnier", year: 2025, description: "Noch eine Runde im Turnier. Diesmal haben wir einen Plan für den letzten Cashout.",
    photos: ["arena", "finals"],
  },
  {
    id: "seefeld", project: "vlogs", title: "Geschichten von Seefeld", cover: "seefeld", duration: "41:09", date: "2023-07-28",
    description: "Klassenfahrt nach Seefeld. Ein paar Tage in den Bergen und die Geschichten, die wir uns heute noch erzählen.",
    photos: ["fahrt", "seefeld", "party"],
  },
  {
    id: "leipzig", project: "vlogs", title: "LeipzigVlog", cover: "leipzig", duration: "19:27",
    date: "2023-08-18", description: "Ein Sommertag in Leipzig, vom ersten Spaziergang bis zum Blick über die Stadt bei Nacht.",
  },
  {
    id: "party", project: "huettenparty", title: "HüttenParty Highlights", cover: "party", duration: "12:02",
    episode: "Best Of", year: 2024, description: "Die besten Momente vom Wochenende in der Hütte, vom Ankommen bis zum letzten Holzscheit im Feuer.",
    photos: ["haus", "party", "nacht"],
  },
  {
    id: "chorlager", project: "vlogs", title: "The Voice of Chorlager", cover: "chor", duration: "21:45",
    date: "2023-10-18", description: "Das Chorlager bekommt seine eigene Talentshow. Wer traut sich allein ans Mikro?",
  },
  {
    id: "kupfer", project: "classcraft-3", title: "Kupferrüstung in Minecraft?!", cover: "gold", duration: "22:34",
    episode: "Folge 1", year: 2025, description: "Zum Start der dritten Staffel testen wir, wie weit wir mit einer Rüstung aus Kupfer kommen.",
  },
  {
    id: "nacht", project: "huettenparty", title: "Nachts um halb drei", cover: "nacht", duration: "0:57",
    episode: "Short", year: 2024,
  },
  {
    id: "morgen", project: "huettenparty", title: "Der Morgen danach", cover: "haus", duration: "8:14",
    episode: "Vlog", year: 2024,
  },
  {
    id: "nach-eichstaett", project: "vlogs", title: "Nach EichstättVlog", cover: "fahrt", duration: "13:23", date: "2023-06-23",
    description: "Zurück von der Chorreise. Ein kleiner Nachklapp mit allem, was nach Eichstätt noch passiert ist.",
  },
  {
    id: "chortag", project: "vlogs", title: "SpontanerChorTagVlog", cover: "chor", duration: "10:11", date: "2023-06-18",
    description: "Ganz plötzlich wollten alle einen Vlog vom Chorprobentag.",
  },
  {
    id: "eskalation", project: "the-finals", title: "Hier ist eindeutig zu viel los für mich..", cover: "arena",
    duration: "15:31", year: 2024, description: "Mit StealthySnow und CrystalImpala in der Arena.",
  },
  ...[
    ["auftakt", "ManHunt Auftakt", "manhunt", "26:14"],
    ["erwischt", "Fast erwischt", "classcraft", "20:05"],
    ["nether", "Das Nether-Problem", "nether", "16:53"],
  ].map(([id, title, cover, duration], index) => ({
    id, title, cover, duration, project: "manhunt", episode: "Folge " + (index + 1), year: 2024,
  })),
  ...[
    ["Kupfer an die Macht!", "gold", "17:14"],
    ["Niklas beklaut Lurz", "manhunt", "19:54"],
    ["Villager Struggel ist real", "dorf", "21:36"],
    ["Warum klauen alle mein Bett?", "classcraft", "15:56"],
    ["Niklas bringt mich um...", "nether", "13:21"],
    ["Niklas Full Dia?", "diamanten", "12:07"],
    ["Der Beginn von ClassCraft 2", "classcraft", "20:15"],
  ].map(([title, cover, duration], index) => ({
    id: "cc2-" + (7 - index), title, cover, duration, project: "classcraft-2", episode: "Folge " + (7 - index), year: 2023,
  })),
  ...[
    ["Realtalk wo ist der Schuss hin?", "arena", "0:38"],
    ["Es war schon ein bisschen witzig", "finals", "0:27"],
    ["„Hinter dir in der Tür!“", "arena", "0:51"],
  ].map(([title, cover, duration], index) => ({
    id: "short-" + index, title, cover, duration, project: "the-finals", episode: "Short", year: 2024,
  })),
];

const exampleMilestones = [
  { title: "WeihnachtsVlog", date: "2022-12-12" },
  { title: "Weihnachtsvlog Extended Scenes", date: "2022-12-21" },
  { title: "Vlog – Musik Exkursion Edition", date: "2023-03-28" },
  ...examples.filter(video => video.date),
].sort((a, b) => b.date.localeCompare(a.date));
