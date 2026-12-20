-- Einmal im SQL Editor eines neuen Supabase-Projekts ausführen.
-- Keine automatischen Adminrechte, auch nicht für den ersten Login.
begin;

create schema if not exists vibes_private;
revoke all on schema vibes_private from public, anon, authenticated;
grant usage on schema vibes_private to authenticated;

create table public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'blocked')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  check (not is_admin or status = 'approved')
);

-- Reserviert für Phase 3. Im Browser bleibt der Beispielkatalog öffentlich.
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  youtube_id text unique not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$')
);

alter table public.members enable row level security;
alter table public.videos enable row level security;
revoke all on public.members, public.videos from public, anon, authenticated;
grant select on public.members, public.videos to authenticated;
grant update (status) on public.members to authenticated;

-- Nur bestätigte Google-Konten aus den von Auth verwalteten Feldern übernehmen.
create function vibes_private.sync_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data ->> 'provider' = 'google'
     and new.email_confirmed_at is not null and new.email is not null then
    -- Die freigegebene Adresse bleibt stehen, auch wenn sich die E-Mail im Auth-Konto später ändert.
    insert into public.members (id, email) values (new.id, new.email)
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function vibes_private.sync_member() from public, anon, authenticated;
create trigger vibes_google_member
  after insert or update of email, email_confirmed_at, raw_app_meta_data on auth.users
  for each row execute function vibes_private.sync_member();

insert into public.members (id, email)
select id, email from auth.users
where raw_app_meta_data ->> 'provider' = 'google'
  and email_confirmed_at is not null and email is not null;

-- Eigene Rolle separat lesen, damit die members-Policy sich nicht selbst aufruft.
create function vibes_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where id = (select auth.uid()) and is_admin and status = 'approved'
  );
$$;
revoke all on function vibes_private.is_admin() from public, anon, authenticated;
grant execute on function vibes_private.is_admin() to authenticated;

create policy members_read on public.members for select to authenticated
  using (id = (select auth.uid()) or (select vibes_private.is_admin()));

create policy admin_review on public.members for update to authenticated
  using ((select vibes_private.is_admin()) and not is_admin)
  with check ((select vibes_private.is_admin()) and not is_admin);

create policy approved_video_access on public.videos for select to authenticated
  using (exists (
    select 1 from public.members
    where id = (select auth.uid()) and status = 'approved'
  ));

commit;
