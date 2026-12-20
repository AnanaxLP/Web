-- Website-Editor: Kategorien, Startseiten-Zeilen, „Im Fokus“-Auswahl, Schrift-Presets und eigenes Fokus-Coverart.
-- Einmal nach setup.sql, videos.sql, edit-videos.sql und studio.sql im Supabase SQL Editor ausführen. Wiederholbar.
begin;

do $$
begin
  if to_regprocedure('vibes_private.can_view(uuid[])') is null then
    raise exception 'Bitte zuerst supabase/studio.sql ausführen.';
  end if;
end;
$$;

-- Dynamische Kategorien (ersetzen die feste Prüfliste auf videos.project).
create table if not exists public.categories (
  slug text primary key check (
    length(slug) between 1 and 50
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and slug not in ('startseite', 'alle', 'timeline', 'roadmap', 'news', 'liste', 'verwalten', 'sammlungen')
  ),
  name text not null check (length(btrim(name)) between 1 and 50),
  parent_group text not null default 'gaming' check (parent_group in ('vlogs', 'gaming', 'custom')),
  sort_order integer not null default 0,
  in_nav boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists categories_name_unique on public.categories (lower(btrim(name)));

do $$
begin
  if not exists (select 1 from public.categories) then
    insert into public.categories (slug, name, parent_group, sort_order, in_nav) values
      ('vlogs', 'Vlogs', 'vlogs', 0, true),
      ('huettenparty', 'HüttenParty', 'vlogs', 1, false),
      ('gaming', 'Gaming', 'gaming', 2, true),
      ('classcraft-3', 'ClassCraft 3', 'gaming', 3, false),
      ('classcraft-2', 'ClassCraft 2', 'gaming', 4, false),
      ('manhunt', 'ManHunt', 'gaming', 5, false),
      ('the-finals', 'The Finals', 'gaming', 6, false)
    on conflict (slug) do nothing;
  end if;

  -- Bestehende Projektwerte aus videos absichern, bevor der Fremdschlüssel gesetzt wird.
  insert into public.categories (slug, name, parent_group, sort_order, in_nav)
  select distinct v.project,
    initcap(replace(v.project, '-', ' ')),
    case when v.project in ('vlogs', 'huettenparty') then 'vlogs' else 'gaming' end,
    100,
    false
  from public.videos v
  where v.project is not null
    and not exists (select 1 from public.categories c where c.slug = v.project)
  on conflict (slug) do nothing;
end;
$$;

-- Alte feste project-Check-Regel entfernen und über categories absichern.
do $$
declare con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'public.videos'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%project%'
  loop
    execute format('alter table public.videos drop constraint %I', con.conname);
  end loop;
end;
$$;

alter table public.videos drop constraint if exists videos_project_fkey;
alter table public.videos add constraint videos_project_fkey
  foreign key (project) references public.categories(slug) on update cascade on delete restrict;

-- Konfigurierbare Zeilen auf der Startseite.
create table if not exists public.home_rows (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  source_type text not null check (source_type in ('latest', 'group', 'category', 'collections', 'news', 'tag')),
  source_value text not null default '' check (length(source_value) <= 60),
  position integer not null default 0,
  visible boolean not null default true,
  max_items integer not null default 5 check (max_items between 1 and 20),
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from public.home_rows) then
    insert into public.home_rows (title, source_type, source_value, position, visible, max_items) values
      ('Neu hinzugefügt', 'latest', '', 0, true, 5),
      ('Vlogs', 'group', 'vlogs', 1, true, 5),
      ('Gaming', 'group', 'gaming', 2, true, 5),
      ('Sammlungen', 'collections', '', 3, true, 5),
      ('News', 'news', '', 4, true, 3);
  end if;
end;
$$;

-- „Im Fokus“-Auswahl, Reihenfolge, Schrift-Presets und separates Fokus-Coverart.
alter table public.videos
  add column if not exists featured boolean not null default false,
  add column if not exists featured_order integer not null default 0,
  add column if not exists hero_cover_path text,
  add column if not exists hero_position text not null default '76% 24%',
  add column if not exists hero_style jsonb not null default '{}'::jsonb;

alter table public.videos drop constraint if exists videos_hero_cover_path_check;
alter table public.videos add constraint videos_hero_cover_path_check
  check (hero_cover_path is null or hero_cover_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.(webp|jpg)$'));

alter table public.videos drop constraint if exists videos_hero_position_check;
alter table public.videos add constraint videos_hero_position_check
  check (length(hero_position) between 1 and 40);

alter table public.videos drop constraint if exists videos_hero_style_check;
alter table public.videos add constraint videos_hero_style_check
  check (jsonb_typeof(hero_style) = 'object' and length(hero_style::text) <= 2000);

-- Rechte & Row Level Security.
alter table public.categories enable row level security;
alter table public.home_rows enable row level security;

revoke all on public.categories, public.home_rows from public, anon, authenticated;
grant select, insert, update, delete on public.categories, public.home_rows to authenticated;
grant insert (featured, featured_order, hero_position, hero_style),
  update (featured, featured_order, hero_cover_path, hero_position, hero_style)
  on public.videos to authenticated;

drop policy if exists approved_categories_read on public.categories;
create policy approved_categories_read on public.categories for select to authenticated
  using (exists (
    select 1 from public.members
    where id = (select auth.uid()) and status = 'approved'
  ));
drop policy if exists admin_categories on public.categories;
create policy admin_categories on public.categories for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));

-- Ausgeblendete Zeilen liefert die Datenbank nur an Admins (admin_home_rows).
drop policy if exists approved_home_rows_read on public.home_rows;
create policy approved_home_rows_read on public.home_rows for select to authenticated
  using (visible and exists (
    select 1 from public.members
    where id = (select auth.uid()) and status = 'approved'
  ));
drop policy if exists admin_home_rows on public.home_rows;
create policy admin_home_rows on public.home_rows for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));

-- Restriktive Leseregel für den privaten Bilder-Bucket so aktualisieren, dass
-- Thumbnails, Fokus-Coverarts, Roadmap-Bilder und Sammlungs-Coverarts lesbar bleiben.
do $$
declare
  has_collections boolean := to_regclass('public.collections') is not null;
  has_post_art boolean := exists (select from information_schema.columns where table_schema = 'public'
    and table_name = 'posts' and column_name = 'image_path');
  clause text := 'exists (select from public.videos v where v.thumbnail_path = objects.name or v.hero_cover_path = objects.name)';
begin
  if has_post_art then
    clause := clause || ' or exists (select from public.posts p where p.image_path = objects.name)';
  end if;
  if has_collections then
    clause := clause || ' or exists (select from public.collections c where c.cover_path = objects.name or c.backdrop_path = objects.name)';
  end if;
  execute 'drop policy if exists thumbnail_audience on storage.objects';
  execute format(
    'create policy thumbnail_audience on storage.objects as restrictive for select to authenticated
       using (bucket_id <> ''video-thumbnails'' or (select vibes_private.is_admin()) or %s)',
    clause
  );
end;
$$;

notify pgrst, 'reload schema';
commit;
