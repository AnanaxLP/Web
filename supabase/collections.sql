-- Sammlungen: Serien und Projekte mit Coverart, Banner und Folgenliste.
-- Einmal nach studio.sql im Supabase SQL Editor ausführen, vor oder nach editor.sql. Wiederholbar.
begin;

do $$
begin
  if to_regprocedure('vibes_private.can_view(uuid[])') is null then
    raise exception 'Bitte zuerst supabase/studio.sql ausführen.';
  end if;
end;
$$;

-- Ohne cover_path zeigt die Website das Bild der ersten Folge, ohne backdrop_path die Coverart.
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 150),
  subtitle text not null default '' check (length(subtitle) <= 200),
  badge text not null default 'Sammlung' check (length(btrim(badge)) between 1 and 40),
  description text not null default '' check (length(description) <= 3000),
  category_slug text not null default '' check (length(category_slug) <= 60),
  cover_path text check (cover_path is null
    or cover_path ~ ('^collections/' || id::text || '/[0-9a-f-]{36}\.(webp|jpg)$')),
  backdrop_path text check (backdrop_path is null
    or backdrop_path ~ ('^collections/' || id::text || '/[0-9a-f-]{36}\.(webp|jpg)$')),
  sort_order integer not null default 0,
  tag_ids uuid[] not null default '{}',
  preview_mode text not null default 'first' check (preview_mode in ('first', 'video', 'youtube', 'off')),
  preview_video_id uuid references public.videos(id) on delete set null,
  preview_youtube_id text check (preview_youtube_id is null or preview_youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  preview_start integer not null default 0 check (preview_start between 0 and 43200),
  preview_duration integer not null default 45 check (preview_duration between 0 and 600),
  created_at timestamptz not null default now()
);

-- Bestehende Sammlungen um optionale Vorschau-Einstellungen erweitern (wiederholbar).
alter table public.collections
  add column if not exists preview_mode text not null default 'first',
  add column if not exists preview_video_id uuid references public.videos(id) on delete set null,
  add column if not exists preview_youtube_id text,
  add column if not exists preview_start integer not null default 0,
  add column if not exists preview_duration integer not null default 45;
alter table public.collections drop constraint if exists collections_preview_mode_check;
alter table public.collections add constraint collections_preview_mode_check
  check (preview_mode in ('first', 'video', 'youtube', 'off'));
alter table public.collections drop constraint if exists collections_preview_youtube_id_check;
alter table public.collections add constraint collections_preview_youtube_id_check
  check (preview_youtube_id is null or preview_youtube_id ~ '^[A-Za-z0-9_-]{11}$');
alter table public.collections drop constraint if exists collections_preview_start_check;
alter table public.collections add constraint collections_preview_start_check
  check (preview_start between 0 and 43200);
alter table public.collections drop constraint if exists collections_preview_duration_check;
alter table public.collections add constraint collections_preview_duration_check
  check (preview_duration between 0 and 600);

create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  position integer not null default 0,
  episode_label text not null default '' check (length(episode_label) <= 60),
  created_at timestamptz not null default now(),
  unique (collection_id, video_id)
);

alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
revoke all on public.collections, public.collection_items from public, anon, authenticated;
grant select, insert, update, delete on public.collections, public.collection_items to authenticated;

-- Eine Sammlung ist erst lesbar, wenn das Konto mindestens eine veröffentlichte Folge sehen darf.
-- security definer, weil collection_items und collections sich sonst gegenseitig prüfen würden.
create or replace function vibes_private.can_view_collection(cid uuid, tags uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select vibes_private.can_view(tags) and exists (
    select 1 from public.collection_items i join public.videos v on v.id = i.video_id
    where i.collection_id = cid and v.youtube_id is not null and vibes_private.can_view(v.tag_ids)
  );
$$;
revoke all on function vibes_private.can_view_collection(uuid, uuid[]) from public, anon, authenticated;
grant execute on function vibes_private.can_view_collection(uuid, uuid[]) to authenticated;

-- Admins sehen über admin_collections auch leere Sammlungen.
drop policy if exists admin_collections on public.collections;
create policy admin_collections on public.collections for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));
drop policy if exists collection_access on public.collections;
create policy collection_access on public.collections for select to authenticated
  using (vibes_private.can_view_collection(id, tag_ids));

-- Beide Unterabfragen laufen mit den Rechten des Kontos. Eine Folge ist deshalb nur
-- sichtbar, wenn sowohl die Sammlung als auch das Video freigegeben ist.
drop policy if exists admin_collection_items on public.collection_items;
create policy admin_collection_items on public.collection_items for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));
drop policy if exists collection_item_access on public.collection_items;
create policy collection_item_access on public.collection_items for select to authenticated
  using (
    exists (select 1 from public.collections c where c.id = collection_items.collection_id)
    and exists (select 1 from public.videos v where v.id = collection_items.video_id)
  );

-- Bilder liegen im bestehenden privaten Bucket. Löschen regelt vibes_thumbnail_remove aus edit-videos.sql.
drop policy if exists vibes_collection_art_add on storage.objects;
create policy vibes_collection_art_add on storage.objects for insert to authenticated
  with check (bucket_id = 'video-thumbnails' and (select vibes_private.is_admin()) and exists (
    select 1 from public.collections c
    where objects.name ~ ('^collections/' || c.id::text || '/[0-9a-f-]{36}\.(webp|jpg)$')
  ));

-- Restriktive Leseregel neu aufbauen. hero_cover_path und posts.image_path hängen vom
-- Migrationsstand ab, deshalb entscheidet der tatsächliche Stand der Tabellen über die Bedingung.
do $$
declare
  hero text := '';
  post_art text := '';
begin
  if exists (select from information_schema.columns where table_schema = 'public'
             and table_name = 'videos' and column_name = 'hero_cover_path') then
    hero := ' or v.hero_cover_path = objects.name';
  end if;
  if exists (select from information_schema.columns where table_schema = 'public'
             and table_name = 'posts' and column_name = 'image_path') then
    post_art := ' or exists (select from public.posts p where p.image_path = objects.name)';
  end if;
  execute 'drop policy if exists thumbnail_audience on storage.objects';
  execute format($policy$
    create policy thumbnail_audience on storage.objects as restrictive for select to authenticated
      using (bucket_id <> 'video-thumbnails' or (select vibes_private.is_admin())
        or exists (select from public.videos v where v.thumbnail_path = objects.name%s)%s
        or exists (select from public.collections c
          where c.cover_path = objects.name or c.backdrop_path = objects.name))
  $policy$, hero, post_art);
end;
$$;

notify pgrst, 'reload schema';
commit;
