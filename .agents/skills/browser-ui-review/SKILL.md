---
name: browser-ui-review
description: >-
  Visuelle Abnahme und UI-Prüfung für LumaWheel nach jedem Entwicklungs-Meilenstein
  mithilfe des integrierten Browser Subagents. Prüft localhost-Rendering, Konsole,
  Kompakt- (< 900 px) und Desktop-Ansicht (>= 900 px), Simultankontrast-Regeln
  sowie Screenshots zur Nutzer-Abnahme.
---

# Visuelle Browser-Abnahme (`browser-ui-review`)

Nutze diesen Skill nach Abschluss jedes Entwicklungs-Meilensteins oder grösseren UI-Umbaus, um das Ergebnis realistisch im Browser zu verifizieren und dem Nutzer visuell zur Abnahme vorzulegen.

## Prüfschritte

1. **Lokalen Dev-Server sicherstellen**
   - Prüfe, ob der lokale Vite-Dev-Server bereits läuft; falls nicht, starte ihn im Hintergrund (`npm run dev`, `IsDaemon: true`) und notiere die exakte `localhost`-URL inkl. Port.

2. **Browser Subagent für die Prüfung beauftragen**
   - Starte den integrierten `browser`-Subagent (`invoke_subagent`, `TypeName: "browser"`) mit der `localhost`-URL und einem klaren Prüfauftrag über folgende Punkte:
     1. **Konsole & Laufzeitfehler:** Prüfen, ob Console Errors, Uncaught Exceptions oder fehlgeschlagene Asset-Requests auftreten.
     2. **Vollbild-/Zweitmonitor-Modus (`≥ 900 px`, Referenzbreite `1440 × 900 px`):**
        - Layout-Aufbau (2-Spalten-Dashboard ohne unerwünschtes horizontales Scrollen oder Überlappungen) verifizieren.
        - Screenshot erstellen.
     3. **Kompakt-Modus (`< 900 px`, Referenzbreite `480 × 900 px`):**
        - Einspaltigen Umbruch (Color Wheel oben, Rezept direkt darunter), Lesbarkeit und Erreichbarkeit aller Controls ohne Abschneiden oder horizontales Scrollen prüfen.
        - Screenshot erstellen.
     4. **Simultankontrast- & Terminologie-Check:**
        - Computed Styles / visuelle Sichtprüfung auf konsequente neutrale Grautöne (`#1E1E1E`, `#252525`, `#2F2F2F`, `#3A3A3A`, `#E0E0E0`, `#9A9A9A`).
        - Prüfen, dass **kein reines Weiss (`#FFFFFF`)** und keine unerlaubten gesättigten UI-Akzentfarben ausserhalb fachlicher Visualisierungen vorkommen.
        - Stichprobenprüfung auf exakte deutsche Lightroom-Begriffe und Schweizer Rechtschreibung (`ss`).
     5. **Interaktive Kernfunktionen des aktuellen Meilensteins:**
        - Zentrale Interaktionen kurz durchklicken (z. B. Harmonie-Wechsel, Wheel-Drag/Feintuning, Popover öffnen/schliessen, Navigation `Begleiter` ↔ `Lern-Studio`) und sicherstellen, dass dabei keine Konsolenfehler entstehen.

3. **Befunde auswerten & bei Mängeln direkt nachbessern**
   - Prüfe die Rückmeldung des Browser Subagents anhand der Host-Fakten (`BROWSER_HOST_FACTS`).
   - Behebe gefundene Layout-, Konsolen- oder Farbneutralitäts-Mängel vor der Übergabe und wiederhole den Check bei Bedarf.

4. **Abnahme-Bericht an den Nutzer**
   - Fasse die Prüfergebnisse kompakt zusammen (Konsole, Desktop `1440 px`, Kompakt `480 px`, Simultankontrast-Check, getestete Interaktionen) und stelle die erstellten Screenshots zur Abnahme durch den Nutzer bereit.
