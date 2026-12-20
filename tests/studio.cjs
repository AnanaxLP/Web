// Lokaler UI-Test mit Playwright und simulierten API-Antworten. Keine echten Konten.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

async function test() {
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width:1280, height:880 } });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", e => { errors.push(e); console.error(e); });
  const admin = { id:randomUUID(), email:"admin@example.test", status:"approved", is_admin:true };
  const friend = { id:randomUUID(), email:"test@example.test", status:"approved", is_admin:false };
  const db = {
    members:[admin,friend], posts:[], video_tags:[], audience_groups:[],
    categories:[
      { slug:"vlogs", name:"Vlogs", parent_group:"vlogs", sort_order:0, in_nav:true },
      { slug:"gaming", name:"Gaming", parent_group:"gaming", sort_order:1, in_nav:true },
      { slug:"classcraft-2", name:"ClassCraft 2", parent_group:"gaming", sort_order:2, in_nav:false },
    ],
    home_rows:[
      { id:randomUUID(), title:"Neu hinzugefügt", source_type:"latest", source_value:"", position:0, visible:true, max_items:5 },
      { id:randomUUID(), title:"Vlogs", source_type:"group", source_value:"vlogs", position:1, visible:true, max_items:5 },
      { id:randomUUID(), title:"Gaming", source_type:"group", source_value:"gaming", position:2, visible:true, max_items:5 },
      { id:randomUUID(), title:"Sammlungen", source_type:"collections", source_value:"", position:3, visible:true, max_items:5 },
      { id:randomUUID(), title:"News", source_type:"news", source_value:"", position:4, visible:true, max_items:3 },
    ],
    collections:[], collection_items:[],
    videos:["Eichstätt Vlog","Weihnachtsvlog","Der Auftakt"].map((title,i) => ({
      title, id:randomUUID(), youtube_id:"abcdefghij" + i, description:"Erinnerungen an eine gemeinsame Reise.",
      project:i === 2 ? "gaming" : "vlogs", created_at:"2026-03-0" + (3-i), tag_ids:[],
      release_date:null, event_date:[null,"2024-12-24","2024-01-05"][i],
      featured:false, featured_order:0, hero_cover_path:null, hero_position:"76% 24%", hero_style:{}
    }))
  };
  const base = "http://127.0.0.1:4187/";
  let visible = true;
  let migrated = true;
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === "/config.js") return route.fulfill({ contentType:"application/javascript",
      body:'const vibesConfig={url:"https://studio-test.supabase.co",publishableKey:"sb_publishable_example"};' });
    if (url.pathname.startsWith("/vendor/supabase-")) {
      const res = await route.fetch();
      return route.fulfill({ response:res, body:await res.text() + `
        ;const apiFactory = supabase.createClient;
        window.supabase = { createClient(url, key, opts) {
          const client = apiFactory(url, key, opts);
          client.auth.getSession = async () => ({data:{session:{user:{id:"${admin.id}"}}}});
          return client;
        }};` });
    }
    if (url.origin === new URL(base).origin) return route.continue();
    if (url.hostname === "i.ytimg.com") return route.fulfill({
      path:path.join(__dirname,"..","assets",url.pathname.includes("ij1") ? "weihnachten.webp" : "seefeld.webp")
    });
    if (url.hostname === "www.youtube.com" && url.pathname === "/oembed")
      return route.fulfill({ json:{title:"Neues Video"} });
    if (url.hostname !== "studio-test.supabase.co") return route.abort();
    const table = url.pathname.split("/").pop();
    const q = url.searchParams;
    if (!migrated && table === "posts") return route.fulfill({ status:404, json:{code:"PGRST205"} });
    let rows = db[table];
    if (!rows) return route.abort();
    if (table === "videos" && !visible) rows = [];
    if (q.has("id")) rows = rows.filter(r => r.id === q.get("id").slice(3));
    if (q.has("slug")) rows = rows.filter(r => r.slug === q.get("slug").slice(3));
    if (q.has("project")) rows = rows.filter(r => r.project === q.get("project").slice(3));
    if (q.has("collection_id")) rows = rows.filter(r => r.collection_id === q.get("collection_id").slice(3));
    if (q.has("video_id") && q.get("video_id").startsWith("in.(")) {
      const ids = q.get("video_id").slice(4, -1).split(",");
      rows = rows.filter(r => ids.includes(r.video_id));
    }
    if (q.has("is_admin")) rows = rows.filter(r => !r.is_admin);
    const method = req.method();
    if (method === "POST") {
      const payload = req.postDataJSON();
      const list = Array.isArray(payload) ? payload : [payload];
      const created = list.map(item => {
        if (table === "collection_items" && q.has("on_conflict")) {
          const existing = db[table].find(r => r.collection_id === item.collection_id && r.video_id === item.video_id);
          if (existing) { Object.assign(existing, item); return existing; }
        }
        const row = { id:randomUUID(), created_at:new Date().toISOString(), ...item };
        db[table].unshift(row);
        return row;
      });
      rows = created;
    }
    if (method === "PATCH") {
      const patch = req.postDataJSON();
      for (const item of rows) Object.assign(item, patch);
    }
    if (method === "DELETE") db[table] = db[table].filter(r => !rows.includes(r));
    return route.fulfill({ json:req.headers().accept?.includes("object") ? rows[0] : rows });
  });
  const click = selector => page.locator(selector).first().click();
  const fill = (name,value) => page.locator(`form [name="${name}"]`).fill(value);
  async function save() {
    await click('form button[type="submit"]');
    await page.locator("#panel").waitFor({ state:"hidden" });
  }
  async function capture(name) {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),name);
    if (process.env.STUDIO_SHOTS) await page.screenshot({path:path.join(process.env.STUDIO_SHOTS,name+".png")});
  }
  try {
    await page.goto(base+"#verwalten");
    await click('[data-tab="access"]');
    await click('[data-new="tag"]');
    await fill("label","Vlogs");
    await save();
    await click('[data-new="group"]');
    await fill("label","Kollegen");
    await click('[name="people"]');
    await click('[name="allow"]');
    await save();
    assert.deepEqual(db.audience_groups[0].allowed,[db.video_tags[0].id]);
    assert.deepEqual(db.audience_groups[0].member_ids,[friend.id]);
    await capture("groups");
    await click("[data-group]");
    await page.selectOption('[name="mode"]',"except");
    await click('[name="deny"]');
    await save();
    assert.deepEqual(db.audience_groups[0].denied,[db.video_tags[0].id]);
    assert.deepEqual(db.audience_groups[0].allowed,[]);
    await click('[data-tab="timeline"]');
    assert.equal(await page.locator("[data-edit]").count(),1);
    await click("[data-edit]");
    await fill("eventDate","2023-08-03");
    await fill("releaseDate","2024-03-01");
    await click('[name="tags"]');
    await save();
    assert.equal(db.videos[0].event_date,"2023-08-03");
    assert.deepEqual(db.videos[0].tag_ids,[db.video_tags[0].id]);
    await click('[data-new="timeline"]');
    await fill("videoTitle","Sommer am See");
    await fill("eventDate","2024-06-11");
    await fill("description","Bald in der Mediathek");
    await click('[name="tags"]');
    await save();
    assert.equal(db.videos[0].youtube_id,null);
    await click('nav [href="#timeline"]');
    await page.waitForSelector(".moment");
    assert.deepEqual(await page.locator(".moment time").evaluateAll(nodes=>nodes.map(el=>el.dateTime)),
      ["2023-08-03","2024-01-05","2024-06-11","2024-12-24"]);
    assert.equal(await page.locator(".pending button").count(),0);
    await capture("timeline");
    await click('[data-time="release"]');
    assert.equal(await page.locator(".moment").count(),3);
    assert.equal(await page.locator(".moment time").last().getAttribute("datetime"),"2024-03-01");
    await page.goto(base+"#verwalten");
    await click('[data-filter="plans"]');
    await click("[data-edit]");
    await fill("link","https://youtu.be/abcd1234efg");
    await save();
    assert.equal(db.videos[0].youtube_id,"abcd1234efg");
    assert.deepEqual(db.videos[0].tag_ids,[db.video_tags[0].id]);
    await click('[data-tab="videos"]');
    await click('[data-new="videos"]');
    await fill("link","https://youtu.be/abcd1234ghi");
    await click('[name="tags"]');
    await save();
    assert.deepEqual(db.videos[0].tag_ids,[db.video_tags[0].id]);
    await click('[data-tab="roadmap"]');
    for (const [i,title] of ["Weihnachtsvlog 2.0","Geschichten von Seefeld","Hüttenparty"].entries()) {
      await click('[data-new="roadmap"]');
      await fill("headline",title);
      await fill("start","2027-0" + (i*3+1));
      await fill("end","2027-0" + (i*3+2));
      await page.selectOption('[name="symbol"]',["camera","plane","home"][i]);
      await fill("body","Ein gemeinsamer Rückblick auf unsere letzten Schultage und die besten Momente der Reise.");
      await save();
    }
    await click('[data-tab="news"]');
    await click('[data-new="news"]');
    await fill("headline","Ein neuer Vlog");
    await fill("body","Schaut bei der Roadmap vorbei! <Test>");
    await save();

    // Website-Editor: Im Fokus, Schrift-Presets & Kategorien/Zeilen
    await click('[data-tab="focus"]');
    const focusVideo = db.videos.find(v => v.title === "Eichstätt Vlog");
    await click(`[data-focus-add="${focusVideo.id}"]`);
    await page.locator(`[data-focus-remove="${focusVideo.id}"]`).waitFor();
    await click(`.focus-list [data-edit-hero="${focusVideo.id}"]`);
    await page.locator('[data-word-chip="Vlog"]').click();
    await page.locator('[data-accent-preset="schweden"]').click();
    await save();
    assert.equal(db.videos.find(v => v.featured)?.hero_style?.accent_preset, "schweden");
    await click('[data-tab="layout"]');
    const gamingRow = db.home_rows.find(r => r.source_value === "gaming");
    await click(`[data-row-move="${gamingRow.id}:-1"]`);
    await click('[data-new="category"]');
    await fill("catName","Reisen");
    await save();
    assert(db.categories.some(c => c.slug === "reisen"));
    // Sammlungen anlegen und Netflix-Serien-Vorschau öffnen
    await click('[data-tab="collections"]');
    await click('[data-new-collection]');
    await fill("title","ClassCraft 2");
    await fill("subtitle","Staffel 2 · Gemeinsames SMP");
    await fill("description","Alle Folgen der zweiten Staffel.");
    await page.selectOption('form [name="category"]',"gaming");
    await click('[data-add-category]');
    await save();
    assert.equal(db.collections.length, 1);
    assert.equal(db.collection_items.length, 1);
    await click('nav [href="#startseite"]');
    await page.waitForSelector("#hero h1 em.accent-schweden");
    const shelfHeadings = await page.locator(".shelf h2").allInnerTexts();
    assert(shelfHeadings.indexOf("Gaming") < shelfHeadings.indexOf("Vlogs"), "Gaming sollte vor Vlogs stehen");
    await click('[data-open-collection]');
    await page.waitForSelector("#collection-modal[open]");
    await click('#collection-modal [data-close]');

    await click('nav [href="#roadmap"]');
    await page.waitForSelector(".stop");
    await capture("roadmap");
    await page.setViewportSize({width:375,height:812});
    await capture("mobile-roadmap");
    await click('nav [href="#startseite"]');
    await click("[data-jump]");
    await page.waitForSelector(".news-feed");
    assert.match(await page.locator(".news-feed").innerText(),/<Test>/);
    await click('nav [href="#timeline"]');
    await page.waitForSelector(".moment");
    await click('[data-time="event"]');
    await capture("mobile-timeline");
    await page.goto(base+"#verwalten");
    await click('[data-tab="videos"]');
    await capture("mobile-admin");
    await click("[data-edit]");
    await capture("mobile-edit");
    await click("#panel [data-close]");
    await click('[data-tab="news"]');
    await click("[data-post]");
    page.once("dialog", dialog => dialog.accept());
    await click(".remove");
    await page.waitForSelector("#panel",{state:"hidden"});
    assert.equal(db.posts.length,3);
    migrated = false;
    await page.reload();
    await page.getByText(/studio\.sql/).waitFor();
    migrated = true;
    admin.is_admin = false;
    await page.reload();
    await page.waitForSelector("#hero");
    assert.equal(await page.locator(".manage").count(),0);
    await click("#search");
    await page.waitForSelector("#results .card");
    visible = false;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForSelector(".no-videos");
    assert.equal(await page.locator("dialog[open]").count(),0);
    assert.equal(await page.locator(".card,[data-edit],.manage").count(),0);
    assert.deepEqual(errors,[]);
    console.log("OK: Verwaltung, Tags, Gruppen, Daten, Pläne, Veröffentlichung, Roadmap, News, Mobilansicht, leerer Katalog");
  } catch (error) {
    console.error((await page.locator("body").innerText()).slice(-800));
    throw error;
  } finally { await browser.close(); }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
