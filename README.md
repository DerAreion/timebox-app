# TimeBox & ToDo – Mobile PWA (v3)

Installierbare Web-App (PWA) für Aufgabenverwaltung mit Unterlisten & Timeboxing im Kalender – bereit für GitHub Pages.

## Neuerungen in v3
- **Farbcodierte Listenauswahl im Kalender (ohne Indexnummern):** Eigenes Dropdown mit Farbpunkten für Haupt- und Unterlisten direkt in der Kalender-Aufgabenleiste.
- **Übersichtlichere Listenauswahl & Unterlisten auf der Aufgabenseite:** Aktive-Listen-Leiste mit Breadcrumb, Hauptlisten-Schnellwechsel, eigene Unterlisten-Zeile sowie eine vollständige Baum-Übersicht („Listen“).
- **Überlappende Termine nebeneinander:** Zeitgleiche Blöcke im Kalender (Wochen- & Tagesansicht) werden automatisch in Spalten nebeneinander angeordnet und verdecken sich nicht mehr.
- **Lokaler Speicherort statt Backup-Menü:** Backup-Export/-Import entfernt; stattdessen zeigt **„Im Speicher anzeigen“** direkt den lokalen Speicher-Container, den `localStorage`-Schlüssel, einen Geräte-Wegweiser sowie die live gespeicherten Daten (Übersicht & Rohdaten).
- **Live-Uhrzeit-Linie & Heute-Hervorhebung:** Aktuelle Uhrzeit-Linie sowie farbig hinterlegte Heute-Spalte bleiben erhalten.

## Deployment auf GitHub Pages
1. Neues Repository auf GitHub erstellen (oder bestehendes öffnen).
2. Alle Dateien aus diesem Paket (`index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `icon.svg`, `.nojekyll`, `README.md`) direkt ins Hauptverzeichnis hochladen.
3. Unter **Settings → Pages** als Source **Deploy from a branch** (`main` / `root`) wählen.
4. Die GitHub-Pages-URL am Handy öffnen und über das Browser-Menü **„Zum Startbildschirm hinzufügen“** bzw. **„App installieren“** auswählen (keine besonderen Berechtigungen erforderlich).
