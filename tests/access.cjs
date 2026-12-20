// Isolierter PostgreSQL-Test mit @electric-sql/pglite, ohne Zugangsdaten.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");
const sql = name => readFileSync(path.join(__dirname, "..", "supabase", name + ".sql"), "utf8");

// Bearbeiten und Vorschaubilder nach supabase/edit-videos.sql.
async function editing({db, rows, login, admin, friend}) {
  const owner = () => db.exec("reset role");
  const everything = async () => {
    await owner();
    return [await rows("select id,title,youtube_id,description,project,created_at from videos order by id"),
      await rows("select * from members order by id")];
  };
  const before = await everything();
  await db.exec(sql("edit-videos"));
  assert.deepEqual(await everything(), before);

  const [{id}] = await rows("select id from videos where youtube_id = 'abcdefghijk'");
  const [{id: other}] = await rows("select id from videos where youtube_id = '00000000000'");
  const image = (video, ending = "webp") => `${video}/11111111-1111-4111-8111-111111111111.${ending}`;
  const edit = (values, video = id) => rows(`update videos set ${values} where id = '${video}' returning title`);
  const upload = (name, bucket = "video-thumbnails") =>
    rows(`insert into storage.objects(bucket_id,name) values ('${bucket}','${name}') returning name`);
  const remove = () => rows("delete from storage.objects returning name");
  const images = async () => (await rows("select name from storage.objects")).map(row => row.name);
  const denied = {code:"42501"};
  const setFriend = async values => {
    await owner();
    await db.exec(`update members set ${values} where id = '${friend}'`);
    await login(friend);
  };

  await login(admin);
  assert.deepEqual(await edit("title='Neu', description='Text', project='manhunt'"), [{title:"Neu"}]);
  for (const values of ["youtube_id='zzzzzzzzzzz'", "created_at=now()", "id=gen_random_uuid()"]) {
    await assert.rejects(edit(values), denied);
  }
  await assert.rejects(edit("title='  '"), denied);
  await assert.rejects(edit(`title='${"x".repeat(151)}'`), denied);
  for (const values of ["project='unbekannt'", `description='${"x".repeat(1501)}'`,
    "thumbnail_path='https://example.test/bild.webp'", `thumbnail_path='${image(other)}'`]) {
    await assert.rejects(edit(values), {code:"23514"});
  }

  assert.deepEqual(await upload(image(id)), [{name:image(id)}]);
  await assert.rejects(upload(image(id)), {code:"23505"});
  for (const name of [image("22222222-2222-4222-8222-222222222222"), image(id, "svg"), `${id}/bild.webp`, "bild.webp"]) {
    await assert.rejects(upload(name), denied);
  }
  assert.deepEqual(await rows(`update storage.objects set name='${image(other)}' returning name`), []);
  assert.equal((await edit(`thumbnail_path='${image(id)}'`)).length, 1);

  // Fremde Buckets bleiben gesperrt und werden nicht verändert.
  await owner();
  await db.exec("insert into storage.buckets(id,name) values ('privat','privat')");
  await db.exec("insert into storage.objects(bucket_id,name) values ('privat','fremd.webp')");
  await login(admin);
  await assert.rejects(upload(image(id), "privat"), denied);
  assert.deepEqual(await images(), [image(id)]);

  for (const status of ["pending", "blocked", "approved"]) {
    await setFriend(`status='${status}'`);
    assert.deepEqual(await images(), status === "approved" ? [image(id)] : [], status);
    assert.equal((await rows("select * from videos")).length, status === "approved" ? 2 : 0, status);
    assert.deepEqual(await edit("title='Fremd'"), [], status);
    assert.deepEqual(await edit("thumbnail_path=null"), [], status);
    await assert.rejects(upload(image(other)), denied);
    assert.deepEqual(await remove(), [], status);
  }
  await owner();
  await db.exec("set role anon");
  await assert.rejects(edit("title='Fremd'"), denied);
  await assert.rejects(upload(image(other)), denied);
  assert.deepEqual(await images(), []);
  assert.deepEqual(await remove(), []);

  // Der Server prüft die Adminrolle bei jeder Änderung neu.
  await setFriend("is_admin=true");
  assert.equal((await edit("title='Zweiter Admin'")).length, 1);
  await setFriend("is_admin=false");
  assert.deepEqual(await edit("title='Fremd'"), []);

  // Wiederholen behält Daten, setzt den Bucket wieder auf privat und verdoppelt keine Regeln.
  await owner();
  await db.exec("update storage.buckets set public = true");
  const full = async () => [await rows("select * from videos order by id"), await rows("select * from storage.objects order by id"),
    await rows("select schemaname, policyname from pg_policies order by 1, 2"),
    await rows("select conname from pg_constraint where conrelid = 'videos'::regclass order by 1")];
  const saved = await full();
  await db.exec(sql("edit-videos"));
  await db.exec(sql("videos"));
  assert.deepEqual(await full(), saved);
  assert.deepEqual(await rows("select id, public from storage.buckets order by id"),
    [{id:"privat",public:true}, {id:"video-thumbnails",public:false}]);

  await login(admin);
  assert.deepEqual(await rows("select title, thumbnail_path from videos where youtube_id = 'abcdefghijk'"),
    [{title:"Zweiter Admin",thumbnail_path:image(id)}]);
  assert.equal((await edit("thumbnail_path=null")).length, 1);
  assert.deepEqual(await remove(), [{name:image(id)}]);
}

async function studio({db, rows, login, admin, friend}) {
  await db.exec("reset role");
  await db.exec(sql("studio"));
  const titles = async table => (await rows("select title from " + table + " order by title")).map(r => r.title);
  const denied = {code:"42501"};
  await login(friend);
  assert.equal((await titles("videos")).length, 2);
  await login(admin);
  const [{id: vlog}, {id: family}] = await rows("insert into video_tags(name) values ('Vlogs'),('Familie') returning id");
  const one = `array['${vlog}']::uuid[]`;
  const both = `array['${vlog}','${family}']::uuid[]`;
  const members = `array['${friend}']::uuid[]`;
  const [{id}] = await rows(`update videos set tag_ids=${both}, event_date='2023-02-01'
    where youtube_id='abcdefghijk' returning id`);
  const image = id + "/11111111-1111-4111-8111-111111111111.webp";
  await db.exec(`insert into storage.objects(bucket_id,name) values ('video-thumbnails','${image}');
    update videos set thumbnail_path='${image}' where id='${id}';
    insert into videos(title, event_date, tag_ids) values ('Plan','2024-01-01',${one});
    insert into posts(kind,title,starts_on,tag_ids) values
      ('news','Familie','2026-01-01',${both}),('roadmap','Reise','2026-05-01',${one});`);
  await assert.rejects(rows("insert into videos(title) values ('Ohne Datum')"), {code:"23514"});
  await assert.rejects(rows("update videos set youtube_id=null where youtube_id is not null"), denied);
  assert.deepEqual(await rows("delete from videos where youtube_id is not null returning title"), []);
  await login(friend);
  assert.deepEqual(await titles("videos"), ["Sample"]);
  assert.deepEqual(await titles("posts"), []);
  await login(admin);
  await db.exec(`insert into audience_groups(name,member_ids,allowed) values ('Kollegen',${members},${one})`);
  await login(friend);
  assert.deepEqual(await titles("videos"), ["Plan"]);
  assert.deepEqual(await titles("posts"), ["Reise"]);
  for (const table of ["video_tags","audience_groups","storage.objects"]) {
    assert.deepEqual(await rows("select * from " + table), []);
  }
  await assert.rejects(rows("insert into audience_groups(name,all_except) values ('Alle',true)"), denied);
  await assert.rejects(rows("insert into video_tags(name) values ('Test')"), denied);
  await assert.rejects(rows("insert into posts(title,kind,starts_on) values ('Test','news',now())"), denied);
  assert.deepEqual(await rows("update videos set tag_ids='{}' returning id"), []);
  assert.deepEqual(await rows("delete from posts returning id"), []);
  await login(admin);
  await db.exec(`insert into audience_groups(name,member_ids,all_except,denied)
    values ('Alles außer Familie',${members},true,array['${family}']::uuid[]);
    update audience_groups set allowed=${both} where name='Kollegen'`);
  await login(friend);
  assert.deepEqual(await titles("videos"), ["Plan","Sample"]);
  assert.deepEqual(await titles("posts"), ["Reise"]);
  await login(admin);
  await db.exec("delete from audience_groups where all_except");
  await db.exec("reset role");
  await db.exec(sql("studio"));
  await login(admin);
  const [{id: roadId}] = await rows("select id from posts where kind='roadmap' limit 1");
  const roadArt = `posts/${roadId}/44444444-4444-4444-8444-444444444444.webp`;
  await db.exec(`
    insert into storage.objects(bucket_id,name) values ('video-thumbnails','${roadArt}');
    update posts set image_path='${roadArt}' where id='${roadId}';
  `);
  await login(friend);
  assert.deepEqual(await titles("videos"), ["Plan","Zweiter Admin"]);
  assert.deepEqual(await titles("posts"), ["Familie","Reise"]);
  assert.deepEqual((await rows("select name from storage.objects order by name")).map(r => r.name), [image, roadArt].sort());
  await login(admin);
  await db.exec("update videos set youtube_id='aaaaaaaaaaa', release_date='2026-03-01' where title='Plan'");
  await db.exec("update members set status='blocked' where not is_admin");
  await login(friend);
  for (const table of ["videos","posts","storage.objects"]) assert.deepEqual(await rows("select * from " + table), []);
  await db.exec("reset role; set role anon");
  for (const table of ["video_tags","audience_groups","posts"]) await assert.rejects(rows("select * from " + table), denied);
}

async function editor({db, rows, login, admin, friend}) {
  const denied = {code:"42501"};
  await db.exec("reset role");
  await db.exec(sql("editor"));
  await db.exec("update members set status='approved' where not is_admin");

  await login(admin);
  assert.equal((await rows("select slug from categories")).length, 7);
  assert.equal((await rows("select id from home_rows")).length, 5);

  await db.exec("insert into categories(slug,name,parent_group,sort_order,in_nav) values ('reisen','Reisen','custom',7,true)");
  await assert.rejects(rows("insert into categories(slug,name) values ('startseite','Startseite')"), {code:"23514"});
  const [{id}] = await rows("select id from videos where youtube_id='abcdefghijk'");
  const heroArt = id + "/22222222-2222-4222-8222-222222222222.webp";
  await db.exec(`
    insert into storage.objects(bucket_id,name) values ('video-thumbnails','${heroArt}');
    update videos set project='reisen', featured=true, featured_order=0, hero_cover_path='${heroArt}',
      hero_position='50% 50%', hero_style='{"title_style":"classic","accent_text":"Vlog","accent_preset":"schweden","color":"#ffce25"}'::jsonb
      where id='${id}';
  `);
  await assert.rejects(rows(`update videos set project='gibts-nicht' where id='${id}'`), {code:"23503"});
  await assert.rejects(rows(`update videos set hero_style='"text"'::jsonb where id='${id}'`), {code:"23514"});
  await db.exec("insert into home_rows(title,source_type,source_value,position,visible,max_items) values ('Reisen','category','reisen',5,true,6)");

  await db.exec("update home_rows set visible=false where source_type='news'");
  assert.equal((await rows("select id from home_rows")).length, 6, "admin should see hidden rows");

  await login(friend);
  assert.equal((await rows("select slug from categories")).length, 8);
  assert.equal((await rows("select id from home_rows")).length, 5);
  assert.deepEqual(await rows("select id from home_rows where source_type='news' or not visible"), [], "hidden rows must stay private");
  const objs = (await rows("select name from storage.objects order by name")).map(r => r.name);
  assert(objs.includes(heroArt), "approved friend should see hero_cover_path for permitted video");
  await assert.rejects(rows("insert into categories(slug,name) values ('hack','Hack')"), denied);
  await assert.rejects(rows("insert into home_rows(title,source_type) values ('Hack','latest')"), denied);
  assert.deepEqual(await rows("update home_rows set visible=false returning id"), []);
  assert.deepEqual(await rows("update videos set featured=false returning id"), []);
  for (const status of ["pending", "blocked", "approved"]) {
    await db.exec(`reset role; update members set status='${status}' where id='${friend}'`);
    await login(friend);
    assert.equal((await rows("select id from home_rows")).length, status === "approved" ? 5 : 0, status);
  }

  await db.exec("reset role; set role anon");
  for (const table of ["categories","home_rows"]) await assert.rejects(rows("select * from " + table), denied);

  // Wiederholen behält eigene Kategorien und Zeilen.
  await db.exec("reset role");
  await db.exec(sql("editor"));
  await login(admin);
  assert.equal((await rows("select slug from categories")).length, 8);
  assert.equal((await rows("select id from home_rows")).length, 6);
}

async function collections({db, rows, login, admin, friend}) {
  const denied = {code:"42501"};
  await db.exec("reset role");
  await db.exec(sql("collections"));
  await login(admin);
  const [{id: vlog}] = await rows("select id from video_tags where name='Vlogs'");
  const [{id: vid}] = await rows("select id from videos where youtube_id='abcdefghijk'");
  const [{id: cid}] = await rows(`insert into collections(title,subtitle,badge,description,category_slug,tag_ids)
    values ('ClassCraft 2','Staffel 2','Minecraft Serie','Alle Folgen','classcraft-2',array['${vlog}']::uuid[]) returning id`);
  const art = `collections/${cid}/33333333-3333-4333-8333-333333333333.webp`;
  await db.exec(`
    insert into storage.objects(bucket_id,name) values ('video-thumbnails','${art}');
    update collections set cover_path='${art}', backdrop_path='${art}' where id='${cid}';
    insert into collection_items(collection_id,video_id,position,episode_label) values ('${cid}','${vid}',0,'Folge 1');
  `);
  await login(friend);
  assert.equal((await rows("select id from collections")).length, 1);
  assert.equal((await rows("select id from collection_items")).length, 1);
  const objs = (await rows("select name from storage.objects")).map(r => r.name);
  assert(objs.includes(art), "approved friend should see collection cover_path");
  assert(objs.some(n => n.endsWith("22222222-2222-4222-8222-222222222222.webp")), "hero_cover_path must stay readable after collections.sql");
  await assert.rejects(rows("insert into collections(title) values ('Hack')"), denied);
  assert.deepEqual(await rows("delete from collections returning id"), []);
  await db.exec("reset role; set role anon");
  for (const table of ["collections","collection_items"]) await assert.rejects(rows("select * from " + table), denied);
  // Wiederholen von editor.sql nach collections.sql darf Sammlungsbilder nicht sperren.
  await db.exec("reset role");
  await db.exec(sql("editor"));
  await login(friend);
  assert((await rows("select name from storage.objects")).some(r => r.name === art), "collection art must stay readable after re-running editor.sql");
  // Dasselbe gilt für studio.sql nach editor.sql und collections.sql.
  await db.exec("reset role");
  await db.exec(sql("studio"));
  await login(friend);
  const kept = (await rows("select name from storage.objects")).map(r => r.name);
  assert(kept.includes(art), "collection art must stay readable after re-running studio.sql");
  assert(kept.some(n => n.endsWith("22222222-2222-4222-8222-222222222222.webp")), "hero_cover_path must stay readable after re-running studio.sql");

  // Eine Sammlung ohne eigene Tags verrät sich erst, wenn eine Folge für das Konto sichtbar ist.
  await login(admin);
  const [{id: secret}] = await rows("insert into video_tags(name) values ('Geheim') returning id");
  await db.exec(`insert into audience_groups(name,member_ids,all_except,denied)
    values ('Alles außer Geheim',array['${friend}']::uuid[],true,array['${secret}']::uuid[])`);
  const [{id: locked}] = await rows(`insert into videos(title,youtube_id,tag_ids)
    values ('Gesperrt','ggggggggggg',array['${secret}']::uuid[]) returning id`);
  const [{id: plan}] = await rows("insert into videos(title,event_date) values ('Geplant','2027-01-01') returning id");
  const [{id: hidden}] = await rows("insert into collections(title) values ('Überraschung') returning id");
  const hiddenArt = `collections/${hidden}/44444444-4444-4444-8444-444444444444.webp`;
  await db.exec(`insert into storage.objects(bucket_id,name) values ('video-thumbnails','${hiddenArt}');
    update collections set cover_path='${hiddenArt}' where id='${hidden}'`);
  const addItem = async video => {
    await login(admin);
    await db.exec(`insert into collection_items(collection_id,video_id) values ('${hidden}','${video}')`);
  };
  const visible = async () => {
    await login(friend);
    return [(await rows(`select id from collections where id='${hidden}'`)).length,
      (await rows(`select video_id from collection_items where collection_id='${hidden}'`)).map(r => r.video_id),
      (await rows("select name from storage.objects")).some(r => r.name === hiddenArt)];
  };
  assert.deepEqual(await visible(), [0, [], false], "empty collection must stay private");
  await addItem(locked);
  assert.deepEqual(await visible(), [0, [], false], "collection with only a blocked episode must stay private");
  await addItem(plan);
  assert.deepEqual(await visible(), [0, [], false], "a planned video must not reveal the collection");
  await login(admin);
  assert.equal((await rows("select id from collections")).length, 2, "admin should see every collection");
  assert.equal((await rows("select id from collection_items")).length, 3);
  await addItem(vid);
  const [count, items, artVisible] = await visible();
  assert.equal(count, 1, "collection should appear with its first visible episode");
  assert.deepEqual(items.sort(), [plan, vid].sort(), "blocked episodes must stay private");
  assert(artVisible, "cover should be readable with the collection");
  // Eigene Tags der Sammlung gelten weiterhin zusätzlich.
  await login(admin);
  await db.exec(`update collections set tag_ids=array['${secret}']::uuid[] where id='${hidden}'`);
  assert.deepEqual(await visible(), [0, [], false], "collection tags still apply");
  await db.exec("reset role; set role anon");
  await assert.rejects(rows(`select vibes_private.can_view_collection('${hidden}','{}')`), denied);
}

async function test() {
  const db = new PGlite();
  const admin = "00000000-0000-4000-8000-000000000001";
  const friend = "00000000-0000-4000-8000-000000000002";
  const rows = async query => (await db.query(query)).rows;
  const login = id => db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${id}'`);
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql stable as $$
        select current_setting('request.jwt.claim.sub', true)::uuid
      $$;
      create table auth.users (
        id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz,
        raw_app_meta_data jsonb default '{"provider":"google"}'
      );
      create schema storage;
      grant usage on schema storage to anon, authenticated;
      create table storage.buckets (
        id text primary key, name text not null unique, public boolean default false,
        file_size_limit bigint, allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
        name text, unique (bucket_id, name)
      );
      alter table storage.buckets enable row level security;
      alter table storage.objects enable row level security;
      grant all on storage.buckets, storage.objects to anon, authenticated;
      insert into auth.users(id,email,email_confirmed_at) values ('${admin}', 'owner@example.test', now());
    `);
    await db.exec(sql("setup"));
    await assert.rejects(db.exec(sql("edit-videos")), /zuerst supabase\/setup\.sql/);
    await db.exec("rollback");
    await db.exec(sql("videos"));
    await db.exec(sql("videos"));
    const add = "insert into videos(title,youtube_id,project,description) values ('Test','abcdefghijk','gaming','Test') returning title";
    await db.exec(`
      insert into auth.users(id,email) values ('${friend}', 'friend@example.test');
      insert into auth.users(email,email_confirmed_at,raw_app_meta_data)
        values ('unrelated@example.test',now(),'{"provider":"email"}');
      insert into public.videos(title,youtube_id) values ('Sample','00000000000');
    `);
    assert.deepEqual(await rows("select status, is_admin from members"), [{status:"pending",is_admin:false}]);
    await db.exec(`update auth.users set email_confirmed_at = now() where id = '${friend}'`);
    await db.exec(sql("admin").replace("DEINE-USER-UID", admin));
    await db.exec("set role anon");
    for (const table of ["members", "videos"]) {
      await assert.rejects(rows("select * from " + table), {code:"42501"});
    }
    await login(friend);
    await assert.rejects(rows(add), {code:"42501"});
    assert.deepEqual(await rows("select id,status from members"), [{id:friend,status:"pending"}]);
    assert.deepEqual(await rows("select * from videos"), []);
    assert.deepEqual(await rows("update members set status='approved' returning id"), []);
    await assert.rejects(rows("update members set is_admin=true"), {code:"42501"});
    await login(admin);
    assert.equal((await rows("select * from members")).length, 2);
    assert.deepEqual(await rows("update members set status='approved' returning id"), [{id:friend}]);
    // Eine spätere Änderung im Auth-Konto überschreibt weder Freigabe-Adresse noch Status.
    await db.exec(`reset role; update auth.users set email='neu@example.test' where id='${friend}'`);
    assert.deepEqual(await rows(`select email, status from members where id='${friend}'`),
      [{email:"friend@example.test",status:"approved"}]);
    await login(friend);
    await assert.rejects(rows(add), {code:"42501"});
    assert.equal((await rows("select * from videos")).length, 1);
    await assert.rejects(rows("delete from videos"), {code:"42501"});
    await login(admin);
    assert.deepEqual(await rows(add), [{title:"Test"}]);
    await assert.rejects(rows(add), {code:"23505"});
    await db.exec("update members set status='blocked'");
    await login(friend);
    await assert.rejects(rows(add), {code:"42501"});
    assert.deepEqual(await rows("select * from videos"), []);
    assert.deepEqual(await rows("select status from members"), [{status:"blocked"}]);
    console.log("OK: Google, Admin, Gast, ausstehend, Freigabe und Sperre");
    await editing({db, rows, login, admin, friend});
    console.log("OK: Bearbeiten, Vorschaubilder und wiederholte Migration");
    await studio({db, rows, login, admin, friend});
    console.log("OK: Gruppen, Tag-Kombinationen, Sperren, Planung, Beiträge und Bildzugriff");
    await editor({db, rows, login, admin, friend});
    console.log("OK: Website-Editor (Kategorien, Startseiten-Zeilen, Im Fokus, Schrift-Presets, Fokus-Coverart)");
    await collections({db, rows, login, admin, friend});
    console.log("OK: Sammlungen (RLS, nur mit sichtbarer Folge, Coverart & Wiederholbarkeit mit editor.sql und studio.sql)");
  } finally { await db.close(); }
}
test().catch(error => { console.error(error.message); process.exitCode = 1; });
