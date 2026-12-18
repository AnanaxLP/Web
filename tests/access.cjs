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
  } finally { await db.close(); }
}
test().catch(error => { console.error(error.message); process.exitCode = 1; });
