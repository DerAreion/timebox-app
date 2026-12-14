# Timebox Planer (Offline-fähige PWA für GitHub Pages)

Vollständiges Update-Paket für dein GitHub-Pages-Repository. Alle Pfade in `index.html`, `manifest.webmanifest` und `sw.js` sind konsequent relativ (`./`), damit die App unter `https://<dein-name>.github.io/<repo>/` direkt in **Brave (Android & Desktop)**, **Chrome** und **Safari (iOS)** als eigenständige Offline-App installiert werden kann.

## Neue & enthaltene Funktionen

1. **Touch-verschiebbares Aufgabenfenster im Kalender**
   - Das Aufgabenfenster unten im Kalender lässt sich sowohl über den **Ein-/Ausklappen-Button (`▾`/`▴`)** umschalten als auch an der **Griffleiste per Finger (Touch) oder Maus** stufenlos nach oben und unten ziehen.
2. **Hauptlisten & Unterlisten**
   - Ist eine **Hauptliste** ausgewählt, werden automatisch alle Aufgaben der Hauptliste **und aller zugehörigen Unterlisten** angezeigt — jede Unterlisten-Aufgabe trägt dabei einen kleinen Schriftzug (`↳ Unterliste`), zu welcher Unterliste sie gehört.
3. **Fälligkeitsdatum beim Anklicken**
   - Beim Erstellen einer neuen Aufgabe wird bewusst kein Datum abgefragt (schnelle Eingabe).
   - Durch **Anklicken einer Aufgabe** lässt sich ein **Fälligkeitsdatum** festlegen. An diesem Tag erscheint die Aufgabe automatisch in **„Mein Tag“** und im **Kalender**.
4. **Herunterklappbare Monatsansicht mit Drag & Drop**
   - In der Kalenderansicht lässt sich oben über das Datum (**`Monat ▾`**) eine kompakte Monatsansicht (nur Tagesnummern + Aktivitätspunkte) herunterklappen.
   - Ziehe eine Aufgabe am Griff (`⋮⋮`) oder per langem Drücken auf eine beliebige **Tagesnummer** (oder direkt in den Stundenplan): Die Aufgabe erhält dieses Datum und erscheint an dem Tag automatisch in **„Mein Tag“** und im **Kalender**.
5. **100 % Offline & PWA-Installierbar**
   - Enthält vollständige PNG-Icons (`192x192`, `512x512`, `maskable`, `apple-touch-icon`), `manifest.webmanifest`, `.nojekyll` und Service Worker (`sw.js`).
   - Alle Daten werden lokal im Browser (`localStorage`) gespeichert und lassen sich in den Einstellungen als JSON-Backup exportieren/importieren.

## So aktualisierst du dein GitHub-Repository

1. Entpacke die Datei `timebox-app-github-update.zip`.
2. Ersetze im Hauptordner deines GitHub-Repositories die bestehenden Dateien durch alle entpackten Dateien und den Ordner `icons/` (inklusive `.nojekyll`).
3. Committe und pushe die Änderungen (oder lade sie direkt über **Add file → Upload files** auf GitHub hoch).
4. Warte ca. 1–2 Minuten, bis GitHub Pages neu gebaut hat.
5. Öffne deine GitHub-Pages-URL in **Brave** (lade die Seite einmal hart neu). Danach erscheint der **Installieren**-Button direkt oben in der App oder im Brave-Menü unter **App installieren**.
