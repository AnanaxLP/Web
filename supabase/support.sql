-- Bearbeitbare FAQs und internes Bugreport-System.
-- Nach setup.sql und studio.sql im Supabase SQL Editor ausführen. Wiederholbar.
begin;

do $$
begin
  if to_regprocedure('vibes_private.is_admin()') is null
     or to_regclass('public.members') is null
     or to_regprocedure('vibes_private.can_view(uuid[])') is null then
    raise exception 'Bitte zuerst supabase/setup.sql und supabase/studio.sql ausführen.';
  end if;
end;
$$;

-- Hilfsfunktion für freigeschaltete Mitglieder (analog zu vibes_private.is_admin()).
create or replace function vibes_private.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where id = (select auth.uid()) and status = 'approved'
  );
$$;
revoke all on function vibes_private.is_approved() from public, anon, authenticated;
grant execute on function vibes_private.is_approved() to authenticated;

-- Aktualisiert updated_at automatisch bei jeder Änderung.
create or replace function vibes_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function vibes_private.touch_updated_at() from public, anon, authenticated;

-- Tabelle für bearbeitbare FAQs.
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(btrim(question)) between 1 and 200),
  answer text not null check (char_length(btrim(answer)) between 1 and 4000),
  category text not null default '' check (char_length(category) <= 60),
  sort_order integer not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists faqs_sort_idx on public.faqs (sort_order, created_at);

drop trigger if exists faqs_touch_updated_at on public.faqs;
create trigger faqs_touch_updated_at
  before update on public.faqs
  for each row execute function vibes_private.touch_updated_at();

-- Tabelle für interne Bugreports.
create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  user_email text not null default '' check (char_length(user_email) <= 320),
  title text not null check (char_length(btrim(title)) between 1 and 150),
  category text not null default 'other' check (category in ('video', 'design', 'mobile', 'tv', 'other')),
  description text not null check (char_length(btrim(description)) between 1 and 3000),
  page_route text not null default '' check (char_length(page_route) <= 120),
  device_info text not null default '' check (char_length(device_info) <= 300),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done')),
  admin_note text not null default '' check (char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bug_reports_user_idx on public.bug_reports (user_id, created_at desc);
create index if not exists bug_reports_status_idx on public.bug_reports (status, created_at desc);

-- Setzt Absender und E-Mail serverseitig aus public.members und sperrt Status/Notiz für Nicht-Admins.
create or replace function vibes_private.prepare_bug_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  member_email text;
begin
  new.user_id := coalesce(auth.uid(), new.user_id);
  select m.email into member_email
  from public.members m
  where m.id = new.user_id;
  new.user_email := coalesce(member_email, '');
  if not vibes_private.is_admin() then
    new.status := 'open';
    new.admin_note := '';
  end if;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function vibes_private.prepare_bug_report() from public, anon, authenticated;

drop trigger if exists prepare_bug_report on public.bug_reports;
create trigger prepare_bug_report
  before insert on public.bug_reports
  for each row execute function vibes_private.prepare_bug_report();

drop trigger if exists bug_reports_touch_updated_at on public.bug_reports;
create trigger bug_reports_touch_updated_at
  before update on public.bug_reports
  for each row execute function vibes_private.touch_updated_at();

-- Rechte & Row Level Security.
alter table public.faqs enable row level security;
alter table public.bug_reports enable row level security;

revoke all on public.faqs, public.bug_reports from public, anon, authenticated;
grant select, insert, update, delete on public.faqs to authenticated;
grant select, insert, update (status, admin_note), delete on public.bug_reports to authenticated;

drop policy if exists approved_faqs_read on public.faqs;
create policy approved_faqs_read on public.faqs for select to authenticated
  using (visible and (select vibes_private.is_approved()));

drop policy if exists admin_faqs on public.faqs;
create policy admin_faqs on public.faqs for all to authenticated
  using ((select vibes_private.is_admin()))
  with check ((select vibes_private.is_admin()));

drop policy if exists bug_reports_insert on public.bug_reports;
create policy bug_reports_insert on public.bug_reports for insert to authenticated
  with check (
    (select vibes_private.is_approved())
    and user_id = (select auth.uid())
    and status = 'open'
    and admin_note = ''
  );

drop policy if exists bug_reports_read on public.bug_reports;
create policy bug_reports_read on public.bug_reports for select to authenticated
  using (
    (select vibes_private.is_admin())
    or ((select vibes_private.is_approved()) and user_id = (select auth.uid()))
  );

drop policy if exists admin_bug_reports_update on public.bug_reports;
create policy admin_bug_reports_update on public.bug_reports for update to authenticated
  using ((select vibes_private.is_admin()))
  with check ((select vibes_private.is_admin()));

drop policy if exists admin_bug_reports_delete on public.bug_reports;
create policy admin_bug_reports_delete on public.bug_reports for delete to authenticated
  using ((select vibes_private.is_admin()));

notify pgrst, 'reload schema';
commit;
