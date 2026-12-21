# 🍍 VibesByAndrew

Starte im Projektordner `node server.mjs` und öffne [die lokale Website](http://localhost:4187/) in einem normalen Browser. Ohne Konfiguration ist lokal eine Designvorschau verfügbar. Ein öffentlicher Server ohne Konfiguration zeigt keine Vorschau an. Alle Bilder und Schriften liegen im Ordner [assets](assets). Es gibt keinen Build-Schritt.

- Die Startseite zeigt bis zu vier Highlights, drei Videoreihen und darunter die drei neuesten sichtbaren News.
- In der Suche lassen sich Titel, Serien, Jahr und Folgen kombinieren. „Meine Liste“ speichert die Auswahl im aktuellen Browser.
- [catalog.js](catalog.js) enthält den Beispielkatalog. Bilder, Laufzeiten und einige Beschreibungen und Jahreszahlen dienen zur Vorschau.
- Der Google-Login nutzt [supabase-js 2.120.0](vendor/supabase-LICENSE.txt) und PKCE. Supabase prüft den Zugriff auf die Datenbank mit Row Level Security.

**Wichtig** — Alle statischen Dateien sind beim Hosting öffentlich lesbar, einschließlich `catalog.js`, `config.js` und `assets/`. Die geschützte Tabelle `public.videos` enthält die YouTube-IDs. Wer einen nicht gelisteten Link kennt, kann ihn außerhalb der Mediathek abspielen und weitergeben.

## YouTube-Videos

Bei bestehenden Projekten zusätzlich `http://localhost:4187/` unter **Authentication → URL Configuration → Redirect URLs** zulassen. Einige Videos melden unter `127.0.0.1` Fehler 150. Die Anmeldung und „Meine Liste“ sind im Browser pro Adresse getrennt.

Nach der Einrichtung über das Profil **+ Video hinzufügen** wählen. YouTube-Link einfügen, Titel prüfen und speichern. Bei Bedarf Kategorie, Beschreibung, Tags und Daten anpassen. YouTube muss das Einbetten erlauben. Die Titelabfrage per oEmbed kann fehlschlagen, dann den Titel selbst eingeben.

## Verwaltung, Gruppen und Planung

**Update für bestehende Projekte** · Wenn Bearbeiten und eigene Thumbnails eingerichtet sind, genügt [supabase/studio.sql](supabase/studio.sql). Den gesamten Inhalt als neue Abfrage im Supabase SQL Editor ausführen und die Seite neu laden. Das Skript ist wiederholbar. Es übernimmt bestehende Videos ohne Tags und ohne Ereignisdatum. Konten und Freigaben bleiben erhalten. Die Verwaltung ist unter **Profilbild → Verwaltung** oder [#verwalten](http://localhost:4187/#verwalten) erreichbar.

**Sicherheitsupdate für bestehende Projekte** · [studio.sql](supabase/studio.sql), [editor.sql](supabase/editor.sql) und [collections.sql](supabase/collections.sql) nacheinander noch einmal im SQL Editor ausführen. Leere oder vollständig gesperrte Sammlungen und ausgeblendete Startseiten-Zeilen liefert die Datenbank danach nur noch an Admins. `setup.sql` ist nicht wiederholbar. Damit eine spätere E-Mail-Änderung im Auth-Konto die freigegebene Adresse nicht überschreibt, zusätzlich einmal ausführen:

```sql
create or replace function vibes_private.sync_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data ->> 'provider' = 'google'
     and new.email_confirmed_at is not null and new.email is not null then
    insert into public.members (id, email) values (new.id, new.email)
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;
```

### Wer kann welche Inhalte sehen?

1. Unter **Tags & Gruppen** Tags erstellen, z. B. „Vlogs“ und „Familienvlog“. Der Name der Videokategorie vergibt keinen Tag. Über das Stiftsymbol lassen sich Tags umbenennen.
2. Unter **Videos → Bearbeiten** einen oder mehrere Tags setzen und speichern. Die gleiche Auswahl gibt es beim Anlegen, bei geplanten Videos, Roadmap und News. Bestehende Inhalte ohne Tags sind für alle freigeschalteten Konten ohne Gruppe sichtbar.
3. Unter **Tags & Gruppen → Gruppe erstellen** Konten auswählen. Das geht auch vor der Freigabe. Unter **Freigaben** muss das Konto zusätzlich freigeschaltet werden.
4. Für „Kollegen“ **Nur ausgewählte Tags** wählen, „Vlogs“ erlauben und „Familienvlog“ immer sperren. So bleiben auch Vlogs mit beiden Tags verborgen. Für „Familie“ beide Tags erlauben. Die Mitgliedschaft in beiden Gruppen lässt die ausdrückliche Sperre bestehen.

| Einstellung | Sichtbare Inhalte |
| --- | --- |
| Ausstehend oder gesperrt | Keine |
| Freigeschaltet ohne Gruppe | Nur ohne Tags |
| Nur ausgewählte Tags | Mindestens ein Tag ist erforderlich. Alle Tags müssen durch die Freigaben der Gruppen abgedeckt sein. |
| Alle außer gesperrten Tags | Auch unmarkierte Inhalte und neue Tags, solange kein gesperrter Tag vorkommt |
| Mehrere Gruppen | Freigaben ergänzen sich. Jede ausdrückliche Sperre hat Vorrang. |
| Admin | Alle |

Nach Entfernen der letzten Gruppe gilt wieder „ohne Gruppe“. Die Datenbank prüft die Sichtbarkeit beim Abruf. Die Website prüft den Katalog bei der Rückkehr in den Tab und bei sichtbarer Seite alle 90 Sekunden. Bereits bekannte YouTube-Links bleiben nutzbar. Die Website fordert Bildadressen mit zwei Stunden Laufzeit an, siehe [Rechte und Grenzen](#rechte-und-grenzen). Die lokale Designvorschau enthält ausschließlich Beispiele. Ein leeres angemeldetes Konto bekommt keine Beispielvideos.

### Website-Editor: Im Fokus, Kategorien & Startseiten-Zeilen

Nach [supabase/studio.sql](supabase/studio.sql) zusätzlich [supabase/editor.sql](supabase/editor.sql) im Supabase SQL Editor ausführen (wiederholbar). Admins erreichen den Editor jederzeit über den Button **Editor** oben rechts oder über **Fokus bearbeiten** direkt am Startbild.

- **Im Fokus**: Wähle aus, welche Videos im großen Startbild erscheinen, ändere ihre Reihenfolge, passe Schriftart, Größe, Akzentfarbe und einzelne Wörter (z. B. „Vlog“ im Schweden-Vlog-Stil oder weitere Presets) mit Live-Vorschau an und hinterlege ein eigenes **Fokus-Coverart**, ohne das normale Video-Thumbnail zu verändern.
- **Kategorien & Zeilen**: Bestimme per Hoch/Runter-Pfeilen, in welcher Zeile *Gaming*, *Vlogs*, *Neu hinzugefügt*, *Sammlungen*, einzelne Kategorien oder *News* stehen, blende Zeilen ein/aus und erstelle, benenne um oder lösche eigene Kategorien.
- **Sammlungen** ([supabase/collections.sql](supabase/collections.sql)): Fasse Serien und Projekte (z. B. *ClassCraft 2*) mit eigenem Coverart, Banner, Beschreibung, Badge, Folgen-Reihenfolge und Tags zusammen. Ein Klick öffnet eine Netflix-artige Serien-Vorschau mit direktem Start der einzelnen Folgen. Freunde erhalten eine Sammlung erst, wenn mindestens eine veröffentlichte Folge für sie sichtbar ist. Das prüft die Datenbank.
- **FAQs & Bugreports** ([supabase/support.sql](supabase/support.sql)): Nach `studio.sql` im SQL Editor ausführen (wiederholbar). Nutzer erreichen häufige Fragen über `#faq`, die Support-Leiste am Ende der Startseite, den Footer oder das Profil-Menü und können über **Bug melden** Fehler einreichen sowie unter **Meine Meldungen** den Bearbeitungsstand und Admin-Rückmeldungen einsehen. Admins pflegen Fragen (Text, Kategorie, Reihenfolge, Sichtbarkeit) und das Bugreport-Postfach (Status `Offen` / `In Arbeit` / `Erledigt`, Rückmeldung, Löschen) direkt unter **Verwaltung → FAQ / Bugreports**.

### Timeline, Roadmap und News

- **Timeline → Datum fehlt** zeigt vorhandene Videos ohne Ereignisdatum. Beim Bearbeiten stehen die Daten direkt oben. Chronologisch beginnt die Timeline mit dem ältesten Ereignis. Undatierte Videos stehen darunter. Die Release-Ansicht beginnt mit dem neuesten Release und verwendet ersatzweise das gekennzeichnete Hinzufügedatum.
- **Video planen** erstellt einen grauen Platzhalter mit Titel und Ereignisdatum. Unter **In Planung** lassen sich Einträge ändern, löschen oder durch Ergänzen des YouTube-Links veröffentlichen. Das Video ist mit dem Speichern sofort abspielbar. Ein Release-Datum steuert die Sortierung und löst keine zeitgesteuerte Veröffentlichung aus.
- **Roadmap** ist unabhängig von der Timeline. Ein Symbol, ein Startmonat und optional ein Endmonat sowie eine Beschreibung bilden einen Eintrag. Januar bis Dezember desselben Jahres wird als Jahresangabe dargestellt.
- **News** speichert Beiträge mit Datum und Text. Über die Glocke öffnet sich die vollständige Newsseite. News und Roadmap sind sofort für die jeweils berechtigten Konten sichtbar. Beide lassen sich nachträglich bearbeiten und löschen.

## Videos bearbeiten

Über **Profilbild → Verwaltung → Videos** öffnen Admins die Übersicht mit Suche. **Bearbeiten** ändert Titel, Kategorie, Beschreibung, Daten, Tags und Vorschaubild. **YouTube-Bild verwenden** entfernt das eigene Bild wieder. Alles wird erst mit **Speichern** übernommen.

### Supabase einmalig vorbereiten

1. Bei neuen Projekten zuerst [setup.sql](supabase/setup.sql) und [videos.sql](supabase/videos.sql) ausführen. Im bestehenden Projekt ist das schon erledigt, `setup.sql` dort nicht noch einmal starten.
2. Unter **SQL Editor → New query** den gesamten Inhalt von [supabase/edit-videos.sql](supabase/edit-videos.sql) einfügen und mit **Run** ausführen. Supabase kann vor „destructive operations“ warnen, weil das Skript seine eigenen Regeln ersetzt. Videos, Konten, Freigaben und Merklisten bleiben unverändert. Das Skript lässt sich gefahrlos wiederholen.
3. Unter **Storage** prüfen, ob der Bucket `video-thumbnails` vorhanden und nicht als **Public** markiert ist. Von Hand ist dort nichts anzulegen.
4. [supabase/studio.sql](supabase/studio.sql) im SQL Editor ausführen.
5. Für den erweiterten Website-Editor zusätzlich [supabase/editor.sql](supabase/editor.sql), für Sammlungen [supabase/collections.sql](supabase/collections.sql) und für FAQs sowie das interne Bugreport-System [supabase/support.sql](supabase/support.sql) ausführen. Die Seite neu laden.

### Rechte und Grenzen

- Postgres prüft die Adminrolle bei jeder Änderung und jedem Upload. Mitglieder können Bilder nur lesen. Ausstehende und gesperrte Konten haben keinen Zugriff.
- Bei veröffentlichten Videos bleiben YouTube-Link und Hinzufügedatum unveränderlich. Das Löschen veröffentlichter Videos geht nur im Supabase-Dashboard. Ein eigenes Bild bleibt dabei im Bucket und muss dort separat gelöscht werden.
- Möglich sind JPG, PNG und WebP bis 50 MB. Der Browser verkleinert auf höchstens 2560 Pixel und entfernt Metadaten wie den Aufnahmeort. Der Bucket nimmt nur WebP und JPEG bis 2 MB an. Die Website schneidet Bilder auf 16:9 zu.
- Die Bilder werden über signierte Adressen geladen. Die Website fordert dafür zwei Stunden Laufzeit an und erneuert sie nach einer Stunde. Wer eine solche Adresse kennt, kann das Bild bis zum Ablauf öffnen, auch nach einer Sperre. Der Browser darf Bilder bis zu eine Stunde zwischenspeichern.
- Die zwei Stunden sind eine Vorgabe der Website, keine Grenze des Servers. Ein freigeschaltetes Konto könnte über die Storage-API für jedes Bild, das es sehen darf, eine Adresse mit längerer Laufzeit erzeugen. Eine Sperre verhindert nur neue Adressen. Sensible Bilder deshalb bei einer Sperre im Zweifel neu hochladen. Das neue Bild bekommt einen neuen Pfad, das alte wird gelöscht und seine Adressen laden nichts mehr. Kopien in Zwischenspeichern können noch kurz abrufbar sein.
- Ist ein Bild nicht abrufbar, erscheint das YouTube-Bild.
- YouTube-Bilder werden in HD geladen (1280 × 720). Hat YouTube kein HD-Bild, erscheint die kleine Fassung mit 480 Pixeln Breite. Eigene Bilder bleiben bis 2560 Pixel Breite erhalten.
- Bricht die Verbindung beim Speichern ab, kann ein ungenutztes Bild im Bucket liegen bleiben. Es ist auf der Website nicht sichtbar.
- Bearbeiten zwei Admins gleichzeitig dasselbe Feld, gilt die letzte Speicherung.

## Einmalige Einrichtung

1. Im [Supabase-Dashboard](https://supabase.com/dashboard) ein neues Projekt in einer EU-Region anlegen. Datenbankpasswort im Passwortmanager speichern. Unter **SQL Editor → New query** den gesamten Inhalt von [supabase/setup.sql](supabase/setup.sql) einfügen und einmal mit **Run** ausführen. Die Data API für das Schema `public` muss aktiviert sein.
2. Unter **Authentication → URL Configuration** die lokale Adresse `http://localhost:4187/` sowohl als **Site URL** als auch unter **Redirect URLs** eintragen. Das abschließende `/` gehört dazu. Bei der Anmeldung denselben Browser und Host verwenden.
3. Unter **Authentication → Sign In / Providers** neue Anmeldungen erlauben. Für dieses Projekt nur Google verwenden, E-Mail- und anonyme Anmeldung deaktivieren. Bei **Google** die angezeigte **Callback URL** kopieren. Sie endet auf `/auth/v1/callback`.
4. In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt erstellen oder auswählen. Unter [Google Auth Platform → Branding](https://console.cloud.google.com/auth/branding) gegebenenfalls **Get started** anklicken. Als App-Namen **VibesByAndrew** verwenden, eigene Support- und Kontaktadresse eintragen und unter **Audience** die Option **External** wählen. Für den ersten Test genügt der Testmodus.
5. Unter **Data Access** nur die Basisbereiche `openid`, `.../auth/userinfo.email` und `.../auth/userinfo.profile` verwenden. Der Login braucht keinen Zugriff auf YouTube. Diese Basisbereiche fallen unter die [Ausnahme für Google Sign-in im Testmodus](https://support.google.com/cloud/answer/15549945?hl=en).
6. Unter [Clients](https://console.cloud.google.com/auth/clients) mit **Create client → Web application** einen Client erstellen. Die beiden Felder in der Tabelle unten ausfüllen. Die **Client ID** und das **Client Secret** direkt in Supabase beim Anbieter Google eintragen, Google aktivieren und speichern. Die Standardprüfungen für E-Mail und Nonce eingeschaltet lassen. Das Secret bleibt außerhalb von Git, Code und Chat.
7. Unter **Connect** im Supabase-Projekt die **Project URL** und den **Publishable Key** (`sb_publishable_…`) abrufen. In [config.js](config.js) zwischen die Anführungszeichen von `url` und `publishableKey` eintragen. Dafür niemals einen `sb_secret_`- oder `service_role`-Schlüssel verwenden.
8. Die lokale Seite neu laden und mit dem eigenen Google-Konto anmelden. Die Meldung **Anfrage gesendet** ist auch beim ersten Konto gewollt. Unter **Authentication → Users** die eigene Google-Adresse prüfen und die zugehörige **User UID** kopieren. Im **SQL Editor** den Inhalt von [supabase/admin.sql](supabase/admin.sql) einfügen, dort `DEINE-USER-UID` ersetzen und ausführen. Die Rückgabe sollte genau deine Adresse mit `approved` und `true` zeigen.
9. Auf der Website **Status prüfen** anklicken. Über **Profilbild → Freigaben** lassen sich weitere Anfragen freigeben, ablehnen oder später sperren. Mit einem zweiten Google-Konto in einem separaten Browserprofil testen. Die geöffnete Seite aktualisiert den Status alle 90 Sekunden und beim Zurückkehren in den Tab.

| Feld beim Google-Webclient | Wert für den lokalen Test |
| --- | --- |
| Authorized JavaScript origins | `http://localhost:4187` |
| Authorized redirect URIs | Exakt die Callback URL aus Supabase, z. B. `https://PROJEKTREF.supabase.co/auth/v1/callback` |

Beim späteren Umzug auf GitHub Pages die tatsächlich veröffentlichte Adresse prüfen. Für das aktuelle Repository wäre der erwartete Supabase-Rücksprung `https://ananaxlp.github.io/Web/` und der Google-JavaScript-Ursprung `https://ananaxlp.github.io`. Die Google-Weiterleitungs-URI bleibt die Callback URL von Supabase. Für den Livebetrieb lokale Testadressen entfernen.

Die Content Security Policy in [index.html](index.html) erlaubt nur eigene Dateien, Supabase und YouTube. Neue externe Quellen müssen dort ergänzt werden. `X-Frame-Options` und `X-Content-Type-Options` setzt nur der lokale Server, GitHub Pages erlaubt keine eigenen Header.

Anleitungen von Supabase zu [Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Rücksprungadressen](https://supabase.com/docs/guides/auth/redirect-urls), [API-Schlüsseln](https://supabase.com/docs/guides/getting-started/api-keys) und [Datenzugriff](https://supabase.com/docs/guides/database/secure-data).

## Lokale Tests

- [tests/access.cjs](tests/access.cjs) führt die SQL-Skripte in isoliertem PostgreSQL mit simulierten Supabase-Rollen und Storage-Tabellen aus. Mit verfügbarem `@electric-sql/pglite` über `node tests/access.cjs` starten. Abgedeckt sind Freigaben, Tag-Kombinationen, Gruppen, Bildzugriff, geplante Videos, Beiträge und wiederholte Migrationen.
- [tests/studio.cjs](tests/studio.cjs) prüft die Formulare und Ansichten mit Playwright und installiertem Chrome. Bei laufendem lokalem Server und verfügbarem `playwright` über `node tests/studio.cjs` starten. Der Test ersetzt die API-Antworten durch lokale Testdaten. Die Umgebungsvariable `STUDIO_SHOTS` kann auf einen Ausgabeordner für Screenshots zeigen.

## Gestaltung

[Inter](assets/inter-LICENSE.txt) und [Caveat](assets/caveat-LICENSE.txt) stehen unter der SIL Open Font License. Das Ananas-Symbol ist eine eigene SVG-Datei.

<details>
<summary>Bildquellen und Prompts</summary>

Die integrierte Bildgenerierung hat die folgenden Beispielmotive erstellt. Die beiden Bildraster sind als einzelne WebP-Dateien für die Website abgelegt.

### Titelbild · schweden.webp

Create a single stunning ultra-wide cinematic photograph, aspect ratio 2.6:1, edge-to-edge, no type or graphics. A Swedish summer holiday captured on a high-end cinematic handheld camera, memories of friendship. Wide lakeside scene at sunset. Seen from behind, four close young adult male friends with tousled brown and blond hair and one in a backwards slightly faded baseball cap, wearing varied casual off-white, faded charcoal, and tan t-shirts, sitting side by side casually on the edge of a weathered wooden pier facing out over a beautiful Swedish forest lake. One leaning back on hands, one turning toward a friend, natural and candid. They are the focus, on the RIGHT of the image (heads centered across x=58% to x=85% of the frame, heads near vertical middle, people occupy ~40% of frame height). A gentle breeze catches a small but very distinct blue Swedish flag with a golden yellow cross on a slim wooden upright flagpole at right edge of pier on the far right. Tiny traditional red Swedish boathouses among the trees on far shore. Magnificent warm golden sun at x=60% near the horizon glowing between the trees, bright orange glowing reflections across rippled dark water, painterly apricot pink clouds fading into dusty blue sky, forested pines, rich dark greens. Left 40 percent of photo is empty dark shaded forested shore, shadowed water and trees framing scene. Very evocative, nostalgic and aspirational yet realistic European travel vlog film still. Warm rim light on hair, deep filmic blacks, natural skin, lovely dimensional lighting, fine grain. Cinemascope wide establishing shot. No text, no letters, no watermark, no border, no UI elements.

### Cover · weihnachten, classcraft, eichstaett, finals, seefeld, leipzig, chor, gold, party

Generate one wide 16:9 full-bleed photographic sprite sheet for a video catalog. Exactly 3 equal columns and 3 equal rows, a perfect regular 3x3 mosaic of NINE distinct cinematic landscape stills. Each cell has the same size, 16:9. Hard straight cuts exactly at thirds of image both vertically and horizontally. ZERO margins, ZERO gutters, ZERO borders. No lettering, no typography, no watermark, no overlay, no logos or interface anywhere. Vivid crisp premium film stills composed for small thumbnail sizes, varied color palettes, in this precise reading order:
TOP LEFT: candid wide angle action camera selfie of three excited 21-year-old German male friends in knitted winter beanies, black jackets, one wearing red santa hat, laughing together in front of a bright Christmas market at dusk, Christmas tree glowing with beautiful warm golden fairy lights. Close to camera, candid energy.
TOP CENTER: iconic dramatic 3D blocky voxel video game scene of a Minecraft-inspired brown haired blocky man in bright teal shirt running holding a pickaxe on a green grass hill in a vivid sunlit blocky mountainous landscape with cottages, cuboid trees, blue sky and clouds. No text.
TOP RIGHT: authentic dramatic European summer travel photo. Bright scenic Eichstätt Bavaria, pastel red tile roofs, prominent white baroque church and bell tower among red roofs, warmly lit buildings, green hills, blue sky with puffy clouds, late afternoon sun.
MIDDLE LEFT: vivid action game cinematic still like a high-end competitive arena game, stylish player in a black hood, dark tactical streetwear and a striking red and black full face mask jumping across rooftops amidst a flying debris explosion, rich red banners, giant modern stadium behind, intense red and amber color, no text.
MIDDLE CENTER: golden evening light in the Austrian Alps in summer, two young men road tripping, one with backpack, on a mountain viewpoint looking away at towering rocky mountains, meadows and pine valleys at Seefeld.
MIDDLE RIGHT: dusk blue and pink sky and moody night urban skyline of Leipzig Germany with tall tower from rooftop with distant city lights, solitary silhouette of a man in a beanie with back to camera in foreground.
BOTTOM LEFT: group of happy college age European choir friends in crisp white shirts and black ties sharing a microphone laughing on stage, warm stage lights and purple background. Lively, candid, color.
BOTTOM CENTER: cinematic 3D Minecraft style voxel underground treasure storage room shiny gold blocks, lanterns and chests lit by torches, dramatic deep amber light and dark shadows, striking perspective.
BOTTOM RIGHT: inviting atmospheric summer night outdoors at a cosy wooden cabin with a small group of young adult friends socializing around a glowing bonfire under strings of lights, dark blue night sky and warm orange light.
Keep the grid perfectly even. The ONLY thing in the image is nine beautiful cinematic images that touch seamlessly without any gaps, filling every pixel.

### Weitere Cover · fahrt, haus, see, dorf, diamanten, manhunt, nether, arena, nacht

Create a single 16:9 horizontal full bleed photo contact sheet, a precisely REGULAR GRID of 3 columns by 3 rows. 9 wide landscape images same size, aspect ratio 16:9 each. No white or black spaces or borders, no gutters, no text, no numbers, no logos or UI of any kind. Edges where the nine pictures touch are exactly at 33.33 and 66.67 percent of width and height. Bold sharp color, beautifully cinematic and real.
Top row is a Swedish summer holiday vlog strip: LEFT: a candid photo from inside the back of a moving car over the shoulders of two twenty-year-old young men driving through Swedish pine woods on a beautiful sunny summer afternoon, denims, sunglasses, hanging air freshener, windshield, sun flare. CENTER: traditional red cottage with white trims in the Swedish woods beside a bright blue lake, sun dappling, chairs by a wooden table, birch trees, summer holiday. RIGHT: friends jumping from a wooden pier into a large forest lake in the golden afternoon, wearing swim shorts, backs turned, seen from afar, splashes of water.
Middle row is 3D blocky voxel video game action from a Minecraft inspired project with sharp cinematic lighting: LEFT: a closeup of a blocky brown robed villager in a happy sunny village with blue sky. CENTER: a cyan and green diamond-armored blocky male character with dark brown hair in a cave with glittering blue diamond ore deposits. RIGHT: leading man in a white hoodie with a bright green cape, sprinting across an epic forest landscape as a group of opponents chase him, blocky voxel trees and hills, dramatic light.
Bottom row: LEFT: stunning 3D blocky voxel game landscape of lava pouring from tall red rock cliffs deep in the nether, purple portal. CENTER: competitive game cinematic still of a black clad professional tactical e-sports player in a big yellow futuristic game show arena running away from an exploding wall, bright yellow and blue contrast, rendered with AAA videogame graphics. RIGHT: photo of a 22-year old man in a backwards cap with a headlamp holding a flashlight walking in moonlit woods at midnight, camping adventure, dark blue misty trees.
Make sure grid is 3 by 3 and all 9 cells equal size edge-to-edge.

</details>
