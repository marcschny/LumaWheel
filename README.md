# LumaWheel

**Lokales Color-Theory-Analyse-, Coaching- und Lern-Tool für Adobe Lightroom Classic**

LumaWheel läuft **100 % lokal auf `localhost`** – ohne Backend, ohne Datenbank, ohne Cloud und ohne externe API-Aufrufe. Die strikt farbneutrale Oberfläche (`#1E1E1E` bis `#E0E0E0`, kein `#FFFFFF`) schützt vor Simultankontrast, damit LumaWheel dauerhaft neben **Adobe Lightroom Classic (Deutsch)** genutzt werden kann.

---

## Funktionsübersicht (v2.0)

### 1. Begleiter & Smarte lokale Engine 2.0
- **Interaktives RYB-/RGB-Color-Wheel:** Exakte Lightroom-HSL-Winkel (`0°–360°`), umschaltbar zwischen *Künstlerisch (RYB)* und *Technisch (RGB)*, mit 7 Farbharmonien (*Monochromatisch, Analog, Komplementär, Split-Complementary, Triadisch, Tetradisch, Dual-Tone / Split-Toning*), gekoppeltem Drehen, `±1°`/Mausrad-Feintuning, Ghost Markers, Winkel-Spreizung und gezieltem **Einzel-Zonen-Tausch** (`T ↔ M`, `M ↔ L`, `T ↔ L` inkl. synchronem Paar-Hover).
- **Stabile Lightroom-Pipeline (ohne Layout-Springen):** Konstante Entwicklungsreihenfolge in allen Modi (`Farbmischer (HSL)` → `Color Grading` → `Gradationskurve` → `Kalibrierung`), im manuellen Modus ohne Foto ergänzt um den *Harmonie-Kompass*.
- **Foto-basierte 8-Kanal-HSL-Analyse (`3 · Farbmischer (HSL)`):** Misst alle 8 Lightroom-Farbkanäle (*Rot, Orange, Gelb, Grün, Aquamarin, Blau, Lila, Magenta*) gegen die aktiven Harmonie-Korridore und zeigt gezielt die betroffenen Kanäle mit kalibrierten Spannen für **Farbton**, **Sättigung** und **Luminanz**, kurzer Begründung und automatischer **Empfindlichkeits-Erkennung** (warme Mitteltöne & helle Blau-/Aquamarin-Verläufe). Hovern über eine Karte hebt den zugehörigen Sektor live auf dem Color Wheel hervor.
- **Dynamisches Color Grading (`4 · Color Grading`):** Foto-abhängige Sättigungs-Korridore pro Zone (`Tiefen`, `Mitteltöne`, `Lichter`) inkl. Doppel-Farbstich-Schutz, optionalem `60–30–10`-Toggle sowie dynamischem **Abgleich** (aus den realen Zonenanteilen) und spreizungsgekoppelter **Überblendung**.
- **Gradationskurve (`5 · Gradationskurve`):** Im Foto-Modus umschaltbar zwischen **Tonwert-Basis (RGB-Masterkurve)** mit Rec.-709-Histogramm-Silhouette und **Farb-Split (R / G / B)** als übersichtliche 3×3-Kanal-Matrix mit konkreten Lightroom-Prozentwerten (ohne Foto neutral linear).

### 2. Lokaler Foto-Analyzer
- **Schneller Import & Gegenprüfung:** Drag & Drop (JPG/PNG/WebP), Dateiauswahl oder globales **`Cmd + V`** direkt aus der Zwischenablage – ideal für macOS-Screenshots direkt aus Lightroom via **`Cmd + Ctrl + Shift + 4`**. Automatische Skalierung auf maximal 500 px lange Kante für Echtzeit-Performance.
- **`1 · Weissabgleich`:** Erkennt globale Farbstiche über *Temperatur*- und *Tonungs*-Achsen samt ungefähren Korrektur-Richtwerten (`ca.`) und lässt per Segmented-Control zwischen **«Korrektur virtuell anwenden»** und **«So belassen (Stimmung gewollt)»** wählen.
- **`2 · Farbanalyse & Vorschläge`:** Optimiert Anker, Winkel-Spreizung und alle 6 `T/M/L`-Permutationen anhand realer Pixel-Abdeckung und Geisterfarben-Schutz – mit optionaler sekundärer Gewichtung nach **Motiv & Stimmung**.
- **Vektorskop, Harmonie-Korridore, Zonen-Vorschau & Lightbox:** Live-Vektorskop-Overlay direkt auf dem Color Wheel (filterbar nach *Alle / T / M / L*) mit dezenten neutralen Harmonie-Korridoren am Aussenring, Falschfarben-Zonen-Vorschau und vergrösserbarer Lightbox-Ansicht.
- **Zwei Modi:** *«Eigenes Foto analysieren»* (volle Engine 2.0) und *«Referenzfoto entschlüsseln»*.

### 3. Lern-Studio (RGB-Gradationskurven-Trainer)
- **Interaktiver 5-Punkt-Kurven-Editor:** Ziehen der Ankerpunkte (*Schwarzpunkt 0 %*, *Tiefen 25 %*, *Mitteltöne 50 %*, *Lichter 75 %*, *Weisspunkt 100 %*) für *Rot*, *Grün* und *Blau* mit anklickbaren Hintergrund-Kanälen, Delta-Indikatoren und Gegenfarben-Orientierung (Rot ↔ Cyan, Grün ↔ Magenta, Blau ↔ Gelb).
- **Echtzeit-Wirkungs-Triade:** X-achsbündiger Grauverlauf (0 % → 100 %) inkl. 6-px-Neutralgrau-Referenzstreifen, gekoppeltes Mini-Color-Wheel und deutsche Lightroom-Klartext-Übersetzung.
- **6 kuratierte Foto-Kurven:** *Teal & Orange Split*, *Faded Film / Matte Tiefen*, *Kühle Astro- & Nachtschatten*, *Goldene Lichter / Warmes Gegenlicht*, *Ruhiges Wald- & Landschafts-Analog* sowie *Urban Neon & Kunstlicht* – jeweils mit weicher Kurven-Animation, *«Warum wirkt das?»*-Erklärung und nahtlosem Weiterbearbeiten in der Sandbox.
- **Kontext-Brücke:** Direktes Laden jeder Rezept-Kurve aus dem Begleiter per **«In Kurven-Trainer öffnen»** inkl. 1-Klick-Wiederherstellung und Rücksprung zum Begleiter.

---

## Voraussetzungen & Schnellstart

- **Voraussetzung:** [Node.js](https://nodejs.org/) (v20+ empfohlen)

### 1-Klick-Start unter macOS
Nach einmaliger Installation der Pakete (`npm install`) einfach per Doppelklick starten:
- **`LumaWheel-Starten.command`** – startet den lokalen Dev-Server und öffnet automatisch `http://localhost:5173` im Standardbrowser (oder öffnet die URL direkt, falls der Server bereits läuft).

### Manueller Start im Terminal
```bash
npm install
npm run dev
```
Anschliessend im Browser `http://localhost:5173` öffnen.

---

## Wichtige Befehle (`package.json`)

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Startet den lokalen Vite-Dev-Server (`http://localhost:5173`) |
| `npm test` | Führt alle Vitest-Unit-Tests der Farblogik-, Analyse- & Kurven-Engine aus |
| `npm run typecheck` | Prüft TypeScript im Strict Mode (`tsc --noEmit`) |
| `npm run build` | Erstellt den optimierten Produktions-Build in `dist/` |

---

## Architektur-Überblick

```text
src/
├── engine/     # Reine TypeScript-Fachlogik ohne React-/DOM-Imports
│               # (Farbräume, Harmonien, 6-Permutationen-Optimierer, 8-Kanal-HSL, Bildanalyse, WB, PCHIP-Kurven, Rezept-Engine)
├── data/       # Deklarative Registries (Harmonien, Szenarien, 6 Kurven-Presets, ?-Hilfetexte)
├── types/      # Zentrale Datenmodelle inkl. versioniertem GradingRecipe-Schema (v2)
├── features/   # Fachlich isolierte UI-Module (companion/, analyzer/, studio/curves-trainer/)
├── components/ # Wiederverwendbare farbneutrale Basis-Komponenten
└── App.tsx     # Schlanke App-Shell mit erweiterbarer Top-Navigation
```
