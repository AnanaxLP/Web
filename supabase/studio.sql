-- Einmal nach setup.sql, videos.sql und edit-videos.sql ausführen. Wiederholbar.
begin;
do $$
begin
  if not exists (select from information_schema.columns where table_schema = 'public'
                 and table_name = 'videos' and column_name = 'thumbnail_path') then
    raise exception 'Bitte zuerst supabase/edit-videos.sql ausführen.';
  end if;
end;
$$;

create table if not exists public.video_tags (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 50)
);
create unique index if not exists video_tag_name on public.video_tags (lower(btrim(name)));

-- Ein Formular speichert Mitglieder und Regeln gemeinsam in einer Transaktion.
create table if not exists public.audience_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 50),
  member_ids uuid[] not null default '{}',
  all_except boolean not null default false,
  allowed uuid[] not null default '{}',
  denied uuid[] not null default '{}',
  check (not (allowed && denied) and (not all_except or cardinality(allowed) = 0))
);
create unique index if not exists audience_group_name on public.audience_groups (lower(btrim(name)));

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('news','roadmap')),
  title text not null check (length(btrim(title)) between 1 and 150),
  body text not null default '' check (length(body) <= 4000),
  starts_on date not null,
  ends_on date check (ends_on >= starts_on),
  symbol text not null default 'star' check (symbol in ('star','camera','plane','music','game','home')),
  tag_ids uuid[] not null default '{}',
  image_path text,
  created_at timestamptz not null default now()
);

alter table public.posts add column if not exists image_path text;
alter table public.posts drop constraint if exists posts_image_path_check;
alter table public.posts add constraint posts_image_path_check
  check (image_path is null or image_path ~ ('^posts/' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'));

alter table public.videos
  add column if not exists tag_ids uuid[] not null default '{}',
  add column if not exists event_date date,
  add column if not exists release_date date,
  alter column youtube_id drop not null;
alter table public.videos drop constraint if exists planned_video_date;
alter table public.videos add constraint planned_video_date
  check (youtube_id is not null or (event_date is not null and release_date is null));

-- Ein Platzhalter darf einmal einen Link erhalten. Fertige YouTube-IDs bleiben fest.
create or replace function vibes_private.keep_video_link() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.youtube_id is not null and new.youtube_id is distinct from old.youtube_id then
    raise exception 'YouTube-Link bereits gesetzt' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists keep_video_link on public.videos;
create trigger keep_video_link before update of youtube_id on public.videos
  for each row execute function vibes_private.keep_video_link();

alter table public.video_tags enable row level security;
alter table public.audience_groups enable row level security;
alter table public.posts enable row level security;
revoke all on public.video_tags, public.audience_groups, public.posts from public, anon, authenticated;
grant select, insert, update(name) on public.video_tags to authenticated;
grant select, insert, update, delete on public.audience_groups, public.posts to authenticated;
grant insert (tag_ids, event_date, release_date), update (tag_ids, event_date, release_date, youtube_id),
  delete on public.videos to authenticated;

drop policy if exists admin_tags on public.video_tags;
create policy admin_tags on public.video_tags for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));
drop policy if exists admin_groups on public.audience_groups;
create policy admin_groups on public.audience_groups for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));
drop policy if exists admin_posts on public.posts;
create policy admin_posts on public.posts for all to authenticated
  using ((select vibes_private.is_admin())) with check ((select vibes_private.is_admin()));
drop policy if exists admin_remove_plan on public.videos;
create policy admin_remove_plan on public.videos for delete to authenticated
  using ((select vibes_private.is_admin()) and youtube_id is null);

-- Ohne Gruppe bleiben bisherige, unmarkierte Inhalte sichtbar. Sobald ein Konto
-- nur Positivlisten hat, braucht jedes Video mindestens einen erlaubten Tag.
-- Alle Tags müssen abgedeckt sein. Jede explizite Sperre schlägt jede Freigabe.
create or replace function vibes_private.can_view(tags uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.* from public.audience_groups g where (select auth.uid()) = any(g.member_ids)
  )
  select exists (
    select from public.members m where m.id = (select auth.uid()) and m.status = 'approved'
    and (m.is_admin or (
      not exists (select from mine where denied && tags)
      and (
        exists (select from mine where all_except)
        or (cardinality(tags) = 0 and not exists (select from mine))
        or (cardinality(tags) > 0 and tags <@ array(select unnest(allowed) from mine))
      )
    ))
  );
$$;
revoke all on function vibes_private.can_view(uuid[]) from public, anon, authenticated;
grant execute on function vibes_private.can_view(uuid[]) to authenticated;

drop policy if exists approved_video_access on public.videos;
create policy approved_video_access on public.videos for select to authenticated
  using (vibes_private.can_view(tag_ids));
drop policy if exists post_access on public.posts;
create policy post_access on public.posts for select to authenticated
  using (vibes_private.can_view(tag_ids));

drop policy if exists vibes_post_art_add on storage.objects;
create policy vibes_post_art_add on storage.objects for insert to authenticated
  with check (bucket_id = 'video-thumbnails' and (select vibes_private.is_admin()) and exists (
    select 1 from public.posts p
    where objects.name ~ ('^posts/' || p.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$')
  ));

-- Ergänzt die bestehende Leseregel. Auch ein erneutes edit-videos.sql hebt
-- diese Einschränkung nicht auf. Admins können verwaiste Bilder aufräumen.
-- Fokus-, Sammlungs- und Roadmap-Bilder gibt es je nach Migrationsstand. Der tatsächliche
-- Stand der Tabellen entscheidet, damit ein erneutes studio.sql diese Bilder nicht aussperrt.
do $$
declare
  clause text := 'v.thumbnail_path = objects.name';
begin
  if exists (select from information_schema.columns where table_schema = 'public'
             and table_name = 'videos' and column_name = 'hero_cover_path') then
    clause := clause || ' or v.hero_cover_path = objects.name';
  end if;
  clause := 'exists (select from public.videos v where ' || clause || ')';
  if exists (select from information_schema.columns where table_schema = 'public'
             and table_name = 'posts' and column_name = 'image_path') then
    clause := clause || ' or exists (select from public.posts p where p.image_path = objects.name)';
  end if;
  if to_regclass('public.collections') is not null then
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
