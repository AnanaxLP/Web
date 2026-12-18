-- Nach deinem ersten Google-Login im SQL Editor ausführen.
-- Ersetze den Platzhalter durch DEINE User UID aus Authentication → Users.
-- Prüfe zuerst die Google-Adresse zu dieser UID.
update public.members
set status = 'approved', is_admin = true
where id = 'DEINE-USER-UID'::uuid
returning email, status, is_admin;
