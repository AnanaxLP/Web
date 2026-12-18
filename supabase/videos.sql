-- Nach setup.sql im Supabase SQL Editor ausführen.
begin;
alter table public.videos
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists description text not null default '' check (length(description) <= 1500),
  add column if not exists project text not null default 'vlogs'
    check (project in ('vlogs','huettenparty','gaming','classcraft-2','classcraft-3','manhunt','the-finals'));

grant insert (youtube_id, title, description, project) on public.videos to authenticated;
drop policy if exists admin_add_video on public.videos;
create policy admin_add_video on public.videos for insert to authenticated
  with check ((select vibes_private.is_admin()) and length(trim(title)) between 1 and 150);
notify pgrst, 'reload schema';
commit;
