---
trigger: always_on
---

# Architektur-, Schichten- & Engine-Regeln

## 1. Strikte Schichten-Trennung
Die Projektstruktur unter `src/` folgt verbindlich der modularen Aufteilung aus `KONZEPT.md` (Abschnitt 5.2):

- **`src/engine/`** *(Reine TypeScript-Fachlogik)*
  - **Striktes Import-Verbot:** Absolut **keine** Imports aus `react`, `react-dom`, UI-Bibliotheken (`lucide-react`) oder DOM-UI-Komponenten.
  - Muss vollständig isoliert und deterministisch testbar bleiben (Ausnahme: reine Pixel-Puffer wie `ImageData` / `Uint8ClampedArray` für Bildanalyse-Funktionen; Canvas-DOM-Erzeugung bleibt in klaren Adapter-/Feature-Schichten oder sauber gekapselt).
  - Module: `colorSpaces.ts`, `harmonies.ts`, `imageAnalyzer.ts`, `whiteBalance.ts`, `rgbCurves.ts`, `recipeGenerator.ts` (jeweils erst in der zuständigen Phase anlegen).
- **`src/data/`** *(Deklarative Registries)*
  - Alle fachlichen Kataloge datengetrieben ablegen, damit neue Harmonien, Szenarien, Presets oder Hilfetexte ohne Logik-Umbau ergänzt werden können:
    `harmonyDefinitions.ts`, `scenarios.ts`, `curvePresets.ts`, `helpContent.ts`.
- **`src/types/`** *(Zentrale Datenmodelle)*
  - Zentrale TypeScript-Interfaces (`color.ts`, `recipe.ts`, `studio.ts`).
  - Jedes erzeugte Rezept muss intern dem kanonischen, serialisierbaren **`GradingRecipe`**-Schema (inkl. `id`, `version`, `source`, `colorModel`, `harmonyId`, `wheels`, `hslGuidance`, `rgbCurves`, optional `refinement` & `calibrationHint`) entsprechen, um spätere v2-Persistenz (`localStorage` / JSON-Export) ohne Refactoring zu ermöglichen.
- **`src/features/`** *(Fachlich isolierte UI-Module)*
  - Strikt getrennt in:
    - `src/features/companion/` (Color Wheel, Harmonie-Kompass, Fine-Tuning, Lightroom-Rezept-Panel)
    - `src/features/analyzer/` (Drag & Drop / `Cmd + V`, WB-Check, Vektorskop, Zonen-Vorschau)
    - `src/features/studio/curves-trainer/` (Lern-Studio Container + RGB-Kurven-Trainer)
  - Keine zirkulären Abhängigkeiten zwischen Feature-Modulen.
- **`src/components/`** *(Wiederverwendbare neutrale UI-Bausteine)*
  - Schlanke, farbneutrale Basis-Komponenten (`InfoPopover`, `Toggle`, `Slider`, `SegmentedControl`, Layout-Bausteine).
- **`src/App.tsx`**
  - Schlanke App-Shell mit erweiterbarer Top-Navigation.

## 2. UI-Trennung der Hauptbereiche
- **`Begleiter`** (Standard-Startseite) und **`Lern-Studio`** sind über eine modulare Top-Navigation **strikt voneinander getrennt**, damit der Live-Workflow neben Lightroom ruhig und ablenkungsfrei bleibt.
- Die Navigation muss so strukturiert sein, dass zukünftige Reiter (z. B. *Look-Bibliothek*, *Genre-Playbooks*) deklarativ ergänzt werden können.
- Einzige direkte Verbindung zwischen den Bereichen ist die Kontext-Brücke **«In Kurven-Trainer öffnen»** im RGB-Kurven-Abschnitt eines Rezepts, welche die aktuelle Kurvenform ins `Lern-Studio` übergibt.

## 3. Fachliche & Mathematische Engine-Anforderungen
- **Exakte Lightroom-HSL-Winkelausgabe (`0°–360°`):**
  - Alle angezeigten und ausgegebenen Farbton-Werte entsprechen 1:1 der Lightroom-HSL-Skala (`0°` Rot, `60°` Gelb, `120°` Grün, `180°` Cyan, `240°` Blau, `300°` Magenta).
- **Glattes RYB↔RGB-Mapping:**
  - Harmonien im Standardmodus `Künstlerisch (RYB)` werden über eine glatte, sprungfreie (z. B. stückweise kubische / monoton interpolierte) Winkelabbildung zwischen RYB und RGB berechnet und exakt in Lightroom-HSL-Gradzahlen (`0°–360°`) übersetzt (z. B. Blau `220°–240°` ↔ cinematisches Orange `25°–40°`).
  - Der Modus `Technisch (RGB)` rechnet direkt mit geometrischen Winkeln auf dem RGB/HSL-Farbkreis.
- **Wahrnehmungsgerechte Helligkeitszonen (Rec. 709):**
  - Trennung in *Tiefen*, *Mitteltöne* und *Lichter* über gewichtete relative Luminanz:
    `Y = 0.2126 * R + 0.7152 * G + 0.0722 * B` mit weichen Übergängen (keine harten Stufen).
- **Canvas-Performance-Schutz:**
  - Eingefügte Bilder (Drag & Drop oder `Cmd + V`) werden client-seitig sofort auf maximal **`500 px` lange Kante** herunterskaliert, bevor Pixel-Analysen laufen.
- **Virtuelle Weissabgleich-Neutralisierung:**
  - Korrekturfaktoren werden auf **linearisierten RGB-Kanälen** (Gray-World / chromatische Adaption mit Ausreisser-Dämpfung für hochgesättigte Bereiche) berechnet.
  - Anzeige ausschliesslich über ehrliche Richtungs-/Intensitäts-Achsen (*Temperatur*: Blau↔Gelb, *Tonung*: Grün↔Magenta) – **niemals** erfundene Kelvin-Zahlen schätzen.
