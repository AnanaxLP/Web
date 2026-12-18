-- Videos nachträglich bearbeiten und eigene Vorschaubilder speichern.
-- Nach setup.sql und videos.sql im Supabase SQL Editor ausführen. Wiederholbar.
-- Bestehende Videos, Konten und Freigaben bleiben unverändert.
begin;

do $$
begin
  if to_regprocedure('vibes_private.is_admin()') is null or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'videos' and column_name = 'project'
  ) then
    raise exception 'Bitte zuerst supabase/setup.sql und supabase/videos.sql ausführen.';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass) then
    raise exception 'Row Level Security für storage.objects ist nicht aktiv.';
  end if;
end;
$$;

-- Pfad im privaten Bucket. Ohne Pfad zeigt die Website das YouTube-Bild.
alter table public.videos add column if not exists thumbnail_path text;
alter table public.videos drop constraint if exists videos_thumbnail_path_check;
alter table public.videos add constraint videos_thumbnail_path_check
  check (thumbnail_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.(webp|jpg)$'));

-- YouTube-ID, Hinzufügedatum und id sind bewusst nicht änderbar.
grant update (title, description, project, thumbnail_path) on public.videos to authenticated;
drop policy if exists admin_edit_video on public.videos;
create policy admin_edit_video on public.videos for update to authenticated
  using ((select vibes_private.is_admin()))
  with check ((select vibes_private.is_admin()) and length(trim(title)) between 1 and 150);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video-thumbnails', 'video-thumbnails', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists vibes_thumbnail_read on storage.objects;
create policy vibes_thumbnail_read on storage.objects for select to authenticated
  using (bucket_id = 'video-thumbnails' and exists (
    select 1 from public.members
    where id = (select auth.uid()) and status = 'approved'
  ));

-- Jedes Bild bekommt einen neuen Namen. Ein Überschreiben ist nicht vorgesehen.
drop policy if exists vibes_thumbnail_add on storage.objects;
create policy vibes_thumbnail_add on storage.objects for insert to authenticated
  with check (bucket_id = 'video-thumbnails' and (select vibes_private.is_admin()) and exists (
    select 1 from public.videos v
    where objects.name ~ ('^' || v.id::text || '/[0-9a-f-]{36}\.(webp|jpg)$')
  ));

drop policy if exists vibes_thumbnail_remove on storage.objects;
create policy vibes_thumbnail_remove on storage.objects for delete to authenticated
  using (bucket_id = 'video-thumbnails' and (select vibes_private.is_admin()));

notify pgrst, 'reload schema';
commit;
