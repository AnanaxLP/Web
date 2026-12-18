# 🍍 VibesByAndrew

Starte im Projektordner `node server.mjs` und öffne [die lokale Website](http://localhost:4187/) in einem normalen Browser. Ohne Konfiguration ist lokal eine Designvorschau verfügbar. Ein öffentlicher Server ohne Konfiguration zeigt keine Vorschau an. Alle Bilder und Schriften liegen im Ordner [assets](assets). Es gibt keinen Build-Schritt.

- Die Startseite zeigt vier wechselbare Highlights und drei Video-Reihen.
- In der Suche lassen sich Titel, Serien, Jahr und Folgen kombinieren. „Meine Liste“ speichert die Auswahl im aktuellen Browser.
- [catalog.js](catalog.js) enthält den Beispielkatalog. Bilder, Laufzeiten und einige Beschreibungen und Jahreszahlen dienen zur Vorschau.
- Der Google-Login nutzt [supabase-js 2.120.0](vendor/supabase-LICENSE.txt) und PKCE. Supabase prüft den Zugriff auf die Datenbank mit Row Level Security.

**Wichtig** — Alle statischen Dateien sind beim Hosting öffentlich lesbar, einschließlich `catalog.js`, `config.js` und `assets/`. Die geschützte Tabelle `public.videos` enthält die YouTube-IDs. Wer einen nicht gelisteten Link kennt, kann ihn außerhalb der Mediathek abspielen und weitergeben.

## YouTube-Videos

Bei bestehenden Projekten zusätzlich `http://localhost:4187/` unter **Authentication → URL Configuration → Redirect URLs** zulassen. Einige Videos melden unter `127.0.0.1` Fehler 150. Die Anmeldung und „Meine Liste“ sind im Browser pro Adresse getrennt.

Nach der Ersteinrichtung einmal [supabase/videos.sql](supabase/videos.sql) im SQL Editor ausführen. Bei vorhandenen Projekten genügt dieses Update. Seite neu laden und über das Profil **+ Video hinzufügen** wählen. YouTube-Link einfügen, Titel prüfen und speichern. Bei Bedarf Kategorie und Beschreibung anpassen. YouTube muss das Einbetten erlauben. Die Titelabfrage per oEmbed kann fehlschlagen, dann den Titel selbst eingeben.

Mit dem ersten Video ersetzt der eigene Katalog die Beispiele. Nur Admins können hinzufügen. Freigeschaltete Mitglieder sehen neue Videos nach dem Neuladen. Für die Timeline zählt das Hinzufügedatum.

## Videos bearbeiten

Über **Profilbild → Videos verwalten** öffnen Admins die Übersicht mit Suche. **Bearbeiten** ändert Titel, Kategorie, Beschreibung und Vorschaubild. **YouTube-Bild verwenden** entfernt das eigene Bild wieder. Alles wird erst mit **Speichern** übernommen, danach aktualisieren sich alle Ansichten. Andere Mitglieder sehen die Änderungen nach dem Neuladen.

### Supabase einmalig vorbereiten

1. Bei neuen Projekten zuerst [setup.sql](supabase/setup.sql) und [videos.sql](supabase/videos.sql) ausführen. Im bestehenden Projekt ist das schon erledigt, `setup.sql` dort nicht noch einmal starten.
2. Unter **SQL Editor → New query** den gesamten Inhalt von [supabase/edit-videos.sql](supabase/edit-videos.sql) einfügen und mit **Run** ausführen. Supabase kann vor „destructive operations“ warnen, weil das Skript seine eigenen Regeln ersetzt. Videos, Konten, Freigaben und Merklisten bleiben unverändert. Das Skript lässt sich gefahrlos wiederholen.
3. Unter **Storage** prüfen, ob der Bucket `video-thumbnails` vorhanden und nicht als **Public** markiert ist. Von Hand ist dort nichts anzulegen.
4. Die Seite neu laden und ein Video testweise bearbeiten.

Das Skript kann vor oder nach dem Veröffentlichen der neuen Dateien laufen. Vorher funktioniert die Mediathek normal weiter, nur das Speichern meldet die fehlende Freigabe.

### Rechte und Grenzen

- Postgres prüft die Adminrolle bei jeder Änderung und jedem Upload. Mitglieder können Bilder nur lesen. Ausstehende und gesperrte Konten haben keinen Zugriff.
- YouTube-Link und Hinzufügedatum lassen sich nicht ändern. Löschen geht weiterhin nur im Supabase-Dashboard. Ein eigenes Bild bleibt dabei im Bucket und muss dort separat gelöscht werden.
- Möglich sind JPG, PNG und WebP bis 20 MB. Der Browser verkleinert auf höchstens 1600 Pixel und entfernt Metadaten wie den Aufnahmeort. Der Bucket nimmt nur WebP und JPEG bis 2 MB an. Die Website schneidet Bilder auf 16:9 zu.
- Die Bilder werden über befristete Adressen geladen. Wer eine solche Adresse kennt, kann das Bild bis zu 6 Stunden lang öffnen, auch nach einer Sperre. Ist ein Bild nicht abrufbar, erscheint das YouTube-Bild.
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
9. Auf der Website **Status prüfen** anklicken. Über **Profilbild → Freigaben** lassen sich weitere Anfragen freigeben, ablehnen oder später sperren. Mit einem zweiten Google-Konto in einem separaten Browserprofil testen. Die geöffnete Seite aktualisiert den Status alle 30 Sekunden und beim Zurückkehren in den Tab.

| Feld beim Google-Webclient | Wert für den lokalen Test |
| --- | --- |
| Authorized JavaScript origins | `http://localhost:4187` |
| Authorized redirect URIs | Exakt die Callback URL aus Supabase, z. B. `https://PROJEKTREF.supabase.co/auth/v1/callback` |

Beim späteren Umzug auf GitHub Pages die tatsächlich veröffentlichte Adresse prüfen. Für das aktuelle Repository wäre der erwartete Supabase-Rücksprung `https://ananaxlp.github.io/Web/` und der Google-JavaScript-Ursprung `https://ananaxlp.github.io`. Die Google-Weiterleitungs-URI bleibt die Callback URL von Supabase. Für den Livebetrieb lokale Testadressen entfernen.

Anleitungen von Supabase zu [Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Rücksprungadressen](https://supabase.com/docs/guides/auth/redirect-urls), [API-Schlüsseln](https://supabase.com/docs/guides/getting-started/api-keys) und [Datenzugriff](https://supabase.com/docs/guides/database/secure-data).

## Lokaler Datenbanktest

[tests/access.cjs](tests/access.cjs) führt alle SQL-Skripte in einem isolierten PostgreSQL mit simulierten Supabase-Rollen und Storage-Tabellen aus. Geprüft werden Freigaben, Bearbeiten, Bildzugriff und die wiederholte Migration. Mit verfügbarem `@electric-sql/pglite` (getestet mit 0.6.3) über `node tests/access.cjs` starten. Der Test verwendet keine echten Konten.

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
