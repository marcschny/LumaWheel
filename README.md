# LumaWheel

**Lokales Color-Theory-Analyse-, Planungs- und Lern-Tool für Adobe Lightroom Classic**

LumaWheel läuft **100 % lokal auf `localhost`** – ohne Backend, ohne Datenbank, ohne Cloud und ohne externe API-Aufrufe. Die strikt farbneutrale Oberfläche (`#1E1E1E` bis `#E0E0E0`) schützt vor Simultankontrast, damit LumaWheel dauerhaft neben Adobe Lightroom Classic (Deutsch) genutzt werden kann.

---

## Funktionsübersicht (v1.0)

### 1. Begleiter (Manueller Modus)
- **Interaktives RYB-/RGB-Color-Wheel:** Exakte Lightroom-HSL-Winkel (`0°–360°`), umschaltbar zwischen *Künstlerisch (RYB)* und *Technisch (RGB)*.
- **7 Farbharmonien:** *Monochromatisch*, *Analog*, *Komplementär*, *Split-Complementary*, *Triadisch*, *Tetradisch* und *Dual-Tone / Split-Toning*.
- **Fine-Tuning & Ghost Markers:** Gekoppeltes Drehen oder freies Einzel-Feintuning (`±1°`), sichtbare Geister-Markierungen an den theoretischen Harmonie-Winkeln, stufenloser Spread-Regler und Rollen-Tausch (*Tiefen / Mitteltöne / Lichter*).
- **Harmonie-Kompass:** Geführte Auswahl nach Motiv-Kontext und gewünschter Bildstimmung inkl. fachlicher Begründung.
- **Lightroom-Pipeline:** Direkt ablesbares Rezept für **Color Grading (3 Color Wheels)** (inkl. optionalem 60–30–10-Toggle sowie *Abgleich* & *Überblendung*), **Farbmischer (HSL)**, **Gradationskurve (RGB)** und optionale **Kalibrierung**.

### 2. Lokaler Foto-Analyzer
- **Schneller Import:** Drag & Drop (JPG/PNG/WebP), Dateiauswahl oder globales **`Cmd + V`** direkt aus der Zwischenablage – ideal für macOS-Screenshots direkt aus Lightroom via **`Cmd + Ctrl + Shift + 4`**. Automatische Skalierung auf maximal `500 px` lange Kante für flüssige Performance.
- **Automatischer Weissabgleich-Check:** Erkennt globale Farbstiche über ehrliche *Temperatur*- (Blau ↔ Gelb) und *Tonungs*-Achsen (Grün ↔ Magenta) inkl. **«Korrektur virtuell anwenden»** (berechnet Analyse & Empfehlungen sofort neu) oder **«So belassen (Stimmung gewollt)»**.
- **Vektorskop, Zonen-Vorschau & Lightbox:** Live-Vektorskop-Overlay direkt auf dem Color Wheel (filterbar nach *Tiefen*, *Mitteltönen* und *Lichter*), Falschfarben-Zonen-Vorschau und vergrösserbare Lightbox-Ansicht.
- **Zwei Modi:** *«Eigenes Foto analysieren»* und *«Referenzfoto entschlüsseln»*.

### 3. Lern-Studio (RGB-Gradationskurven-Trainer)
- **Interaktiver 5-Punkt-Kurven-Editor:** Ziehen der Ankerpunkte (*Schwarzpunkt 0 %*, *Tiefen 25 %*, *Mitteltöne 50 %*, *Lichter 75 %*, *Weisspunkt 100 %*) für *Rot*, *Grün* und *Blau* mit anklickbaren Hintergrund-Kanälen, Delta-Indikatoren und Gegenfarben-Orientierung (Rot ↔ Cyan, Grün ↔ Magenta, Blau ↔ Gelb).
- **Echtzeit-Wirkungs-Triade:** X-achsbündiger Grauverlauf (`0 % → 100 %`) inkl. 6-px-Neutralgrau-Referenzstreifen, gekoppeltes Mini-Color-Wheel und deutsche Lightroom-Klartext-Übersetzung.
- **6 kuratierte Foto-Kurven:** *Teal & Orange Split*, *Faded Film / Matte Tiefen*, *Kühle Astro- & Nachtschatten*, *Goldene Lichter / Warmes Gegenlicht*, *Ruhiges Wald- & Landschafts-Analog* sowie *Urban Neon & Kunstlicht* – jeweils mit sanfter Kurven-Animation, *«Warum wirkt das?»*-Erklärung und nahtlosem Weiterbearbeiten in der Sandbox.
- **Kontext-Brücke:** Direktes Laden jeder Rezept-Kurve aus dem Begleiter per **«In Kurven-Trainer öffnen»** inkl. 1-Klick-Wiederherstellung für A/B-Vergleiche und Rücksprung zum Begleiter.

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
| :--- | :--- |
| `npm run dev` | Startet den lokalen Vite-Dev-Server (`http://localhost:5173`) |
| `npm test` | Führt alle Vitest-Unit-Tests der Farblogik- & Kurven-Engine aus |
| `npm run typecheck` | Prüft TypeScript im Strict Mode (`tsc --noEmit`) |
| `npm run build` | Erstellt den optimierten Produktions-Build in `dist/` |

---

## Architektur-Überblick (vorbereitet für v2)

```text
src/
├── engine/     # Reine TypeScript-Fachlogik ohne React-/DOM-Imports (Farbräume, Harmonien, Analyse, WB, PCHIP-Kurven)
├── data/       # Deklarative Registries (Harmonien, Szenarien, 6 Kurven-Presets, ?-Hilfetexte)
├── types/      # Zentrale Datenmodelle inkl. serialisierbarem GradingRecipe-Schema für künftige v2-Persistenz
├── features/   # Fachlich isolierte UI-Module (companion/, analyzer/, studio/curves-trainer/)
├── components/ # Wiederverwendbare farbneutrale Basis-Komponenten
└── App.tsx     # Schlanke App-Shell mit erweiterbarer Top-Navigation
```
