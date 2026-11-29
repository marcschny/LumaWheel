# KONZEPT.md – LumaWheel
**Lokales Color-Theory-Analyse-, Planungs- und Lern-Tool für Adobe Lightroom Classic**

---

## 1. Projektvision & Zielsetzung

**LumaWheel** ist eine schlanke, rein lokal im Browser laufende Web-Applikation (`localhost`, kein Backend, keine Cloud, keine laufenden Kosten), die als präzises Begleit- und Lernwerkzeug neben **Adobe Lightroom Classic (Deutsch)** eingesetzt wird.

Die App ist **kein** Echtzeit-Foto-Editor und simuliert keine vollständige RAW-Entwicklung. Ihr Kernzweck ist das **Color Theory Mastering** für die Fotografie:
1. **Ideenfindung & Entscheidungshilfe:** Welche Farbharmonie passt zu einem konkreten Motiv und einer gewünschten Bildstimmung?
2. **Präzise Übertragung in Lightroom:** Welche konkreten Farbton-Werte (0–360°) gehören in die **3 Color Wheels** (*Tiefen, Mitteltöne, Lichter*) – und wie greifen *Farbmischer (HSL)*, *Gradationskurve (RGB)* und optional *Kalibrierung* sauber ineinander?
3. **Objektive Bildanalyse:** Lokale Vektorskop- und Weissabgleich-Analyse eigener Fotos sowie das Entschlüsseln fertiger Referenzfotos.
4. **Aktives Verstehen:** Interaktives Lernen komplexer Farbmechaniken (insbesondere RGB-Gradationskurven) und kontextbezogenes Wissen direkt im Workflow.

### Primäre Fotografische Ziel-Genres
* Natur & Wald
* Landschaft & Gebirge
* Street & Urban / Kunstlicht
* Nacht & Astrophotographie
  *(Porträts sind sekundär; es sind keine starren Hautton-Schutzbeschränkungen erforderlich.)*

### Sprach- & Terminologie-Standard
Die gesamte UI nutzt exakt die Begriffe aus **Adobe Lightroom Classic (Deutsch)**:
* *Weissabgleich* (*Temperatur*, *Tonung*)
* *Farbmischer (HSL)*
* *Color Grading* (*Tiefen*, *Mitteltöne*, *Lichter*, *Farbton*, *Sättigung*, *Luminanz*, *Überblendung*, *Abgleich*)
* *Gradationskurve* (*RGB*, *Rot*, *Grün*, *Blau*)
* *Kalibrierung* (*Primärwerte Rot, Grün, Blau*)

---

## 2. Design-Philosophie, UI/UX & Layout

### 2.1 Farbneutrale Lightroom-Ergonomie (Simultankontrast-Schutz)
Da die App dauerhaft neben Lightroom Classic geöffnet ist, darf die Benutzeroberfläche die Farbwahrnehmung des Fotografen niemals verfälschen:
* **Oberflächen-Palette:** Strikt neutrales, dunkles Lightroom-Grau (`#1E1E1E` Hintergrund, `#252525` Karten/Panels, `#2F2F2F` aktive Flächen, `#3A3A3A` feine Trennlinien).
* **Typografie & Akzente:** Gedämpftes Hellgrau (`#E0E0E0`) für Primärtext, Mittelgrau (`#9A9A9A`) für Labels. Keine grellen, gesättigten UI-Akzentfarben oder reines Weiss (`#FFFFFF`). Farbe existiert in der Oberfläche fast ausschliesslich dort, wo sie fachlich hingehört (Color Wheel, Vektorskop, Kurvenkanäle).

### 2.2 Klare Navigation & Trennung der Hauptbereiche
Die beiden Kernmodi sind **UI-technisch strikt getrennt**, damit der Live-Workflow neben Lightroom maximal ruhig und ablenkungsfrei bleibt:
* **Top-Navigation (Segmented Control / dezente Reiter):**
    1. **`Begleiter`** *(Standard-Startseite – produktiver Workflow neben Lightroom)*
    2. **`Lern-Studio`** *(Dedizierter Bereich zum gezielten Üben und Verstehen)*
* **Erweiterbarkeit:** Die Top-Navigation ist modular ausgelegt, sodass zukünftige Hauptbereiche (z. B. *Look-Bibliothek*, *Genre-Playbooks*, *Augen-Training*) später nahtlos als weitere Reiter ergänzt werden können.
* **Kontext-Brücke:** Aus dem RGB-Kurven-Abschnitt eines Rezepts im *Begleiter* führt ein kompakter Button (**«In Kurven-Trainer öffnen»**) direkt in das *Lern-Studio* und lädt exakt diese Kurvenform zum interaktiven Erkunden.

### 2.3 Responsives 2-Stufen-Layout (Zweitmonitor-optimiert)
Die Anwendung läuft primär auf einem zweiten Monitor – sowohl als kompaktes Hilfsfenster als auch im Vollbild:
* **Kompakt-Modus (schmales Fenster, z. B. < 900 px):** Einspaltiges vertikales Layout. Oben das interaktive Color Wheel (mit Schnell-Controls), direkt darunter das kompakte Lightroom-Rezept zum Ablesen.
* **Vollbild-/Desktop-Modus (≥ 900 px):** Aufgeräumtes 2-Spalten-Dashboard ohne unnötiges Scrollen:
    * *Linke Spalte:* Visuelles Herzstück (Interaktives Color Wheel + Vektorskop-Overlay + Fine-Tuning-Controls + kompakte Bildvorschau im Analyzer-Modus).
    * *Rechte Spalte:* Harmonie-Kompass, Weissabgleich-Check (bei aktivem Bild) und die strukturierte Lightroom-Pipeline.

### 2.4 Kontextbezogene Info-Popovers (`?`-Icons)
Komplexe oder nicht sofort selbsterklärende Fachkonzepte erhalten ein dezentes `?`-Icon, das ohne Seitenwechsel ein prägnantes Popover mit kurzer Praxis-Erklärung öffnet. **Nur für anspruchsvolle Konzepte einsetzen** (nicht für triviale UI-Elemente), konkret für:
* Künstlerisches RYB-Mapping vs. Technisches RGB/HSL-Rad
* Abgleich (*Balance*) vs. Überblendung (*Blending*)
* Optionale 60–30–10-Rollenverteilung
* Vektorskop-Deutung (Winkel = Farbton, Radius = Sättigung)
* Virtuelle Weissabgleich-Neutralisierung (Funktionsweise & Grenzen bei 8-Bit-Bildern)
* Gegenfarben-Prinzip der RGB-Gradationskurven (Rot↔Cyan, Grün↔Magenta, Blau↔Gelb)
* Kalibrierung vs. Farbmischer (HSL)

---

## 3. Funktionsspezifikation – Ansicht 1: `Begleiter` (Main Page)

Der *Begleiter* vereint **Ansatz A (Schneller manueller Modus ohne Bild)** und **Ansatz B (Lokaler Foto-Analyzer mit Bild)** nahtlos auf demselben zentralen Color Wheel. Standardmässig startet die App im schnellen manuellen Modus; sobald ein Bild eingefügt wird, erweitert sich das Rad automatisch um die Bildanalyse.

### 3.1 Zentrales Interaktives Color Wheel (Herzstück)
* **Skala:** Zeigt und liefert durchgängig exakte **Lightroom-HSL-Winkel (0°–360°)** (0° Rot, 60° Gelb, 120° Grün, 180° Cyan, 240° Blau, 300° Magenta) zur 1:1-Übertragung.
* **RYB ↔ RGB Harmonie-Umschalter (`Künstlerisch (RYB)` / `Technisch (RGB)`):**
    * *Standard: Künstlerisch (RYB-Mapping).* Berechnet Harmonien nach wahrnehmungspsychologischer / künstlerischer Farbtheorie (z. B. liegt gegenüber von Blau das kinematografische Orange ~30–40° statt reinem Gelb 60°), übersetzt die berechneten Positionen aber präzise in **Lightroom-HSL-Gradzahlen (0–360°)**.
    * *Technisch (RGB):* Exakte geometrische Winkel direkt auf dem RGB/HSL-Farbkreis.
* **Unterstützte Farbharmonien (v1 – datengetrieben erweiterbar):**
    1. **Monochromatisch** (Nuancen eines Farbtons über Helligkeitszonen)
    2. **Analog** (benachbarte Farbtöne)
    3. **Komplementär** (2 entgegengesetzte Farbtöne)
    4. **Split-Complementary** (Hauptton + zwei Nachbarn der Gegenfarbe)
    5. **Triadisch** (3 gleichmässig verteilte Farbtöne)
    6. **Tetradisch** (2 Komplementärpaare)
    7. **Dual-Tone / Split-Toning** (Praxis-Spezialmodus: nur 2 Wheels aktiv, z. B. Tiefen & Lichter, das 3. Wheel bleibt bewusst neutral/leer)
* **Interaktives Fine-Tuning:**
    * **Gekoppelt vs. Freies Feintuning (Lock-Toggle):**
        * *Gekoppelt (Standard):* Ziehen am Ankerpunkt rotiert alle Harmonie-Handles synchron im exakten Winkel.
        * *Entkoppelt:* Jeder Handle (*Tiefen*, *Mitteltöne*, *Lichter*) lässt sich individuell auf dem Rad verschieben sowie per `+/- 1°`-Steuerung (oder Mausrad) millimetergenau feinjustieren.
    * **Geister-Markierungen («Ghost Markers»):** Sobald ein Punkt aus dem mathematischen Harmonie-Winkel bewegt wird, bleibt an der exakten theoretischen Ausgangsposition ein dezenter, gestrichelter Marker sichtbar (inkl. kleiner Abweichungsanzeige, z. B. `+7°`, und einem **«Harmonie wiederherstellen»**-Button).
    * **Winkel-Spreizung (Spread-Regler):** Bei variablen Harmonien (*Analog*, *Split-Complementary*, *Tetradisch*) kann der Öffnungswinkel stufenlos angepasst werden (z. B. enges Analog 15° für ruhige Landschaften vs. weites Analog 35° für höhere Dynamik).
    * **Rollen-Tausch:** Ein Klick erlaubt das Durchtauschen der Zuordnung zwischen *Tiefen*, *Mitteltönen* und *Lichter* (z. B. warm in Lichtern / kühl in Tiefen vs. umgekehrt).

### 3.2 Harmonie-Kompass (Geführte Ideenfindung)
Löst das Hauptproblem *«Welche Farbharmonie passt zu meinem Motiv?»*:
* Nutzer wählt optional:
    * **Motiv-Kontext:** *Natur / Wald*, *Landschaft / Gebirge*, *Street / Kunstlicht*, *Nacht / Astro*, *Goldene / Blaue Stunde*
    * **Gewünschte Stimmung:** *Ruhig & natürlich*, *Dramatisch & cinematisch*, *Mystisch & kühl*, *Kontrastreich & lebendig*
* Die App ordnet passende Harmonien nach **Eignung** (inkl. kurzer fachlicher Begründung, z. B. warum bei dichtem Wald Analog oder dezentes Split-Complementary oft harmonischer wirkt als hartes Komplementär-Magenta) und wendet per Klick direkt eine stimmige Startkonfiguration auf das Color Wheel an.

### 3.3 Lokaler Foto-Analyzer (Ansatz B – Nahtlose Erweiterung)
Wird aktiviert, sobald ein Bild in das App-Fenster gelangt (und lässt sich mit einem Klick wieder schliessen, um zu Ansatz A zurückzukehren).

#### Eingabe & Performance-Schutz
* **Input-Methoden:** **Drag & Drop** (JPG/PNG/WebP) oder **`Cmd + V` direkt aus der Zwischenablage** (optimal für macOS-Screenshots direkt aus Lightroom via `Cmd + Ctrl + Shift + 4`). Ein erneutes `Cmd + V` ersetzt das aktuelle Bild sofort ohne vorherigen Reset.
* **Lokale Verarbeitung & Performance:** 100 % client-seitig über HTML5-Canvas. Jedes eingefügte Bild wird sofort im Arbeitsspeicher auf maximal **500 px lange Kante** herunterskaliert, damit Analysen in wenigen Millisekunden laufen und Lightroom Classic auf dem MacBook nicht ausgebremst wird.

#### Zwei Analyse-Modi (Umschalter bei aktivem Bild)
1. **«Eigenes Foto analysieren»:** Untersucht den Ist-Zustand, erkennt Farbunruhe oder Streuung, und schlägt passende Harmonien vor, um das Bild gezielt zu bereinigen oder zu verstärken.
2. **«Referenzfoto entschlüsseln»:** Analysiert ein fremdes Vorbild-Foto als *Ziel-Look*. Extrahiert die finale Farbverteilung in Tiefen, Mitteltönen und Lichtern und übersetzt diese transparent in Ziel-Richtungen und ein nachbaubares Lightroom-Rezept (mit klarem Hinweis, dass Zielwerte des fertigen Looks und keine RAW-Differenzwerte angezeigt werden).

#### Schritt 1 im Analyzer: Automatischer Weissabgleich- & Farbstich-Check
Wird unmittelbar nach dem Einfügen eines Bildes ausgeführt *(primär im Modus «Eigenes Foto analysieren»)*:
* **Erkennung:** Prüft, ob alle drei Helligkeitszonen (*Tiefen*, *Mitteltöne*, *Lichter*) kollektiv in dieselbe Richtung des Farbkreises verschoben sind (globaler Farbstich).
* **Ehrliche Anzeige (keine geratenen Kelvin-Zahlen):** Zeigt die gemessene Verschiebung auf zwei kompakten Lightroom-ähnlichen Achsen an:
    * **Temperatur-Achse** (*Blau ↔ Gelb*) mit Richtung + Intensität (z. B. *«deutlich wärmer Richtung Gelb»*)
    * **Tonungs-Achse** (*Grün ↔ Magenta*) mit Richtung + Intensität (z. B. *«leicht Richtung Magenta»*)
* **Effiziente Synchronisations-Lösung (bei erkanntem Farbstich):**
    * **Button «Korrektur virtuell anwenden» (1-Klick-Toggle):** Neutralisiert den Farbstich rein rechnerisch im Arbeitsspeicher auf dem Analyse-Canvas (< 10 ms). Das Vektorskop, die Zonen-Schwerpunkte und **alle nachfolgenden Harmonie- und Color-Wheel-Empfehlungen berechnen sich sofort auf Basis des neutralisierten Bildes neu**. So kann der Nutzer den Weissabgleich in Lightroom korrigieren und direkt darunter die passenden Color-Wheel-Werte ablesen.
    * **Button «So belassen (Stimmung gewollt)»:** Essenziell für Goldene Stunde, Blaue Stunde, Astro oder Neon-Street – markiert den Farbstich als bewusste Bildstimmung und rechnet unverändert weiter.
    * Alternativ jederzeit präzises Nachladen per erneutem **`Cmd + V`** nach grösseren Anpassungen in Lightroom.

#### Schritt 2 im Analyzer: Vektorskop & Zonen-Vorschau
* **Vektorskop-Overlay:** Projiziert die reale Pixelverteilung des Fotos direkt über das zentrale Color Wheel – farblich oder über Filter nach *Tiefen*, *Mitteltönen* und *Lichter* unterscheidbar – inklusive sichtbarer **Zonen-Schwerpunkte (Centroids)**.
* **Optionale Zonen-Vorschau:** Über dem kompakten Mini-Vorschaubild des Fotos lässt sich per Toggle eine Falschfarben-Maske einblenden, die kurz markiert, welche konkreten Bildbereiche technisch als *Tiefen*, *Mitteltöne* und *Lichter* ausgewertet werden.

### 3.4 Ausgabe: Die Lightroom-Grading-Pipeline
Rechts (bzw. unter dem Rad im Kompakt-Modus) wird die aktuelle Auswahl als direkt ablesbares, übersichtliches Lightroom-Rezept dargestellt. **Keine künstlichen Sättigungs-Obergrenzen oder Intensitäts-Schalter** – die finale Sättigungsdosierung verbleibt bewusst beim Fotografen und im Lightroom-Farbmischer.

Aufbau der Rezept-Ausgabe (mit klarem Hauptfokus auf den 3 Color Wheels):

1. **Hauptfokus – Color Grading (3 Color Wheels):**
    * Übersichtliche Karten für **Tiefen**, **Mitteltöne** und **Lichter** mit exaktem **Farbton (0°–360°)**, Farbvorschau-Swatch und unverbindlichem Sättigungs-Orientierungswert (inkl. klarer Kennzeichnung, wenn ein Wheel im Dual-Tone-Modus bewusst auf `0` / neutral bleibt).
    * **Optionaler Toggle «60–30–10 Gewichtung anzeigen» (Standard: AUS):** Blendet auf Wunsch Rollen-Badges (*Dominant 60 %*, *Tragend 30 %*, *Akzent 10 % / Neutral halten*) und kurze Dosier-Hinweise pro Wheel ein, damit der Nutzer frei testen kann, ob dieses Modell seinen Workflow unterstützt.
    * **Optional aufklappbar – Verfeinerung (*Abgleich* & *Überblendung*):** Standardmässig kompakt zugeklappt; aufgeklappt liefert es konkrete Richtungs-Empfehlungen für Lightrooms Regler *Abgleich* (z. B. Richtung Tiefen vs. Lichter verschieben) und *Überblendung* (weicher vs. strikt getrennter Übergang).
2. **Stufe 1 – Farbmischer (HSL) – Farben aufräumen & bündeln:**
    * Kontextabhängige Empfehlungen, welche störenden Sekundärfarben im Farbmischer verschoben oder gezähmt werden sollten, damit die gewählte Harmonie sauber greift (z. B. Gelb/Grün im Wald angleichen, Natriumdampf-/Cyan-Mischlicht im Street-Bereich bündeln, Horizont-Lichtverschmutzung bei Astro reduzieren).
3. **Stufe 3 – Gradationskurve (RGB) – Feinschliff:**
    * Kompakte visuelle Vorschau der R-, G- und B-Kurven zur Unterstützung des gewählten Looks plus kurze Beschreibung (z. B. *«Blau in den Tiefen minimal anheben, in den Lichtern leicht absenken»*).
    * Enthält den Button **«In Kurven-Trainer öffnen»** als direkte Brücke ins Lern-Studio.
4. **Optional aufklappbar – Kalibrierung (Profi-Fundament):**
    * Standardmässig zugeklappt; zeigt nur dann gezielte Hinweise zu den Primärwerten (*Rot, Grün, Blau*), wenn diese für das gewählte Szenario/Harmonie-Konzept einen echten Mehrwert vor dem Color Grading bieten.

---

## 4. Funktionsspezifikation – Ansicht 2: `Lern-Studio`

Das *Lern-Studio* ist als modularer Container konzipiert, der in Version 1 mit dem wirkungsvollsten Lernmodul startet und später problemlos um weitere Module ergänzt werden kann.

### 4.1 Modul 1 (v1): Interaktiver RGB-Gradationskurven-Trainer
Besitzt zwei umschaltbare Modi innerhalb des Moduls:

#### Modus A: Sandbox-Modus (Freies Experimentieren)
* **Interaktive Kurven-Editor-Fläche:** Umschaltbar zwischen *Rot-*, *Grün-* und *Blau-Kanal* (oder kompakt alle drei sichtbar) mit ziehbaren Kontrollpunkten für **Tiefen (Schwarzpunkt/Schatten)**, **Mitteltöne** und **Lichter (Weisspunkt)** sowie Reset-Button.
* **Echtzeit-Visualisierung der Wirkung:**
    1. **Grauverlauf-Streifen (0 % Schwarz → 100 % Weiss):** Färbt sich live entsprechend der Kurvenverbiegung ein, sodass sofort sichtbar wird, wie sich Töne von Schatten bis Lichter verfärben – inklusive der Gegenfarben (*Rot absenken = Cyan*, *Grün absenken = Magenta*, *Blau absenken = Gelb*).
    2. **Gekoppeltes Mini-Color-Wheel:** Zeigt live an, welche Farbtöne durch die aktuellen Kurven in Tiefen, Mitteltönen und Lichtern entstehen.
    3. **Lightroom-Übersetzung:** Zeigt eine verständliche Übersetzung im Klartext an (z. B. *«Wirkung entspricht ungefähr: Tiefen ~215° (Blau-Cyan) | Lichter ~45° (Warm-Gelb)»*).

#### Modus B: Kuratierte Rezept-Beispiele
* Auswahl aus 5–6 praxisrelevanten Foto-Kurven (datengetrieben erweiterbar), u. a.:
    1. *Teal & Orange Split* (klassisches Kontrast-Grading)
    2. *Faded Film / Matte Tiefen* (angehobener Schwarzpunkt mit sanfter Schattenfärbung)
    3. *Kühle Astro- & Nachtschatten* (sauberes tiefes Blau ohne überfärbte Lichter)
    4. *Goldene Lichter / Warmes Gegenlicht* (sanftes Absenken von Blau in den Lichtern)
    5. *Ruhiges Wald- & Landschafts-Analog* (subtile Grün-Cyan-Tiefe ohne Grünstich)
* Ein Klick animiert die Kurven weich in die Zielform, aktualisiert Grauverlauf und Color Wheel und erklärt in 2–3 Sätzen, **warum** genau diese Kurvenbiegung diesen Bildlook erzeugt. Anschliessend kann der Nutzer direkt im Sandbox-Stil weiter daran ziehen.

---

## 5. Technische Architektur & Skalierbarkeit

Das zentrale technische Qualitätsziel ist **maximale Wartbarkeit, Modularität und Erweiterbarkeit**, ohne Over-Engineering.

### 5.1 Empfohlener Tech-Stack
* **Framework:** React 19 + TypeScript (Strict Mode)
* **Build-Tool / Dev-Server:** Vite (extrem schneller lokaler Start via `npm run dev` auf `localhost`)
* **Styling:** Tailwind CSS (mit strikt definierten neutralen Design-Tokens für das Lightroom-Theme)
* **Icons:** Lucide React (minimalistisch, scharf)
* **Visualisierungen:** Natives SVG für das interaktive Color Wheel, Ghost Markers & RGB-Kurven (gestochen scharf auf Retina-Displays); HTML5 `<canvas>` für schnelle Pixel-Analyse & Vektorskop-Rendering.
* **Keine unnötigen Abhängigkeiten:** Kein Backend, keine Datenbank, keine externen API-Aufrufe (100 % offline-fähig und datenschutzfreundlich).

### 5.2 Strikte Trennung der Schichten (Modulare Ordnerstruktur)
Die gesamte Farblogik und Bildmathematik muss **vollständig frei von UI-/React-Abhängigkeiten** sein, damit sie isoliert testbar und für künftige Module wiederverwendbar bleibt:

```text
src/
├── engine/                     # Reine TypeScript-Logik (keine React-Imports!)
│   ├── colorSpaces.ts          # sRGB <-> HSL <-> Linear RGB / Lab / OKLCH, RYB <-> RGB Mapping
│   ├── harmonies.ts            # Generierung & Abweichungsberechnung (Ghost Markers, Spread)
│   ├── imageAnalyzer.ts        # Downscaling (<500px), Zonen-Segmentierung, Vektorskop-Binning
│   ├── whiteBalance.ts         # Globaler Farbstich-Detektor (Temp/Tint) & virtuelle Neutralisierung
│   ├── rgbCurves.ts            # Spline-Interpolation, Grauverlauf-Simulation, Wheel-Übersetzung
│   └── recipeGenerator.ts      # Baut aus State/Analyse das strukturierte Lightroom-Rezept
│
├── data/                       # Deklarative Registries (leicht erweiterbar ohne Code-Umbau)
│   ├── harmonyDefinitions.ts   # Alle 7+ Farbharmonien als erweiterbare Definitionen
│   ├── scenarios.ts            # Motiv-Kontexte, Stimmungen, HSL- & Kalibrierungs-Regeln
│   ├── curvePresets.ts         # Kuratierte Beispiele für den RGB-Kurven-Trainer
│   └── helpContent.ts          # Zentrale Inhalte für alle ?-Info-Popovers
│
├── types/                      # Zentrale Datenmodelle (Vorbereitung für v2-Persistenz)
│   ├── color.ts                # Hue, WheelValue, VectorscopePoint, ZoneStats
│   ├── recipe.ts               # Kanonisches GradingRecipe-JSON-Schema
│   └── studio.ts               # Schnittstelle für plug-in-fähige Lern-Module
│
├── features/                   # Fachlich isolierte UI-Module
│   ├── companion/              # Hauptseite: Color Wheel, Kompass, Fine-Tuning, Rezept-Panel
│   ├── analyzer/               # Bild-Drop/Paste, WB-Check-Karte, Vektorskop, Zonen-Vorschau
│   └── studio/                 # Lern-Studio-Container + Modul-Registry
│       └── curves-trainer/     # Modul 1: RGB-Gradationskurven-Trainer (Sandbox + Presets)
│
├── components/                 # Wiederverwendbare UI-Bausteine (InfoPopover, Toggle, Slider, Layout)
└── App.tsx                     # Schlanker Shell-Router (Top-Nav: Begleiter | Lern-Studio)
```

### 5.3 Vorbereitetes Datenmodell (`GradingRecipe`) für künftige Erweiterungen
Auch wenn Version 1 noch keine Speicherfunktion enthält, repräsentiert die App jedes erzeugte Rezept intern bereits als serialisierbares JSON-Objekt (`GradingRecipe`):

```typescript
interface GradingRecipe {
  id: string;
  version: number; // Schema-Versionierung für künftige Migrationen
  createdAt?: string;
  source: 'manual' | 'photo-analysis' | 'reference-decode';
  colorModel: 'ryb' | 'rgb';
  harmonyId: string;
  scenarioId?: string;
  moodId?: string;
  spreadAngle?: number;
  wheels: {
    shadows: WheelConfig;     // { hue: number; saturationHint: number; idealHue: number; isNeutral: boolean; role603010?: '60' | '30' | '10' }
    midtones: WheelConfig;
    highlights: WheelConfig;
  };
  refinement?: {
    balance: number;          // -100 bis +100 (optional)
    blending: number;         // 0 bis 100 (optional)
  };
  hslGuidance: string[];
  rgbCurves: {
    r: CurvePoint[];
    g: CurvePoint[];
    b: CurvePoint[];
    summary: string;
  };
  calibrationHint?: string;
}
```
Dadurch lässt sich eine spätere **Look-Bibliothek** (via `localStorage` + JSON-Export/Import) in Version 2 anbinden, ohne die bestehende Engine oder die UI-Komponenten umbauen zu müssen.

### 5.4 Qualitäts- & Mathematik-Anforderungen an die Engine
* **Wahrnehmungsgerechte Helligkeitszonen:** Für die Trennung von *Tiefen*, *Mitteltönen* und *Lichter* im Foto-Analyzer wird die gewichtete relative Luminanz (Rec. 709: `0.2126 R + 0.7152 G + 0.0722 B`) mit weichen Übergängen genutzt.
* **Präzises RYB-zu-RGB-Mapping:** Stückweise kubische oder glatte Winkel-Interpolation zwischen RYB- und RGB-Farbkreis, damit Drehungen auf dem Rad ohne Sprünge erfolgen und Komplementärwinkel (z. B. Blau 220°–240° ↔ Orange 25°–40°) fotografisch stimmig bleiben.
* **Virtuelle Weissabgleich-Korrektur:** Berechnet Korrekturfaktoren auf linearisierten RGB-Kanälen (Gray-World / chromatische Adaption mit Ausreisser-Dämpfung für gesättigte Bildbereiche), sodass die Neutralisierung natürlich wirkt und keine unnatürlichen Farbsprünge erzeugt.

---

## 6. Umsetzungs-Roadmap

### Phase 1 – Fundament & Kern-Engine (MVP)
1. Projekt-Setup (Vite + React + TypeScript + Tailwind CSS) inkl. neutralem Lightroom-Dark-Theme und Top-Navigation (`Begleiter` | `Lern-Studio`).
2. Implementierung der reinen `engine/`-Module: `colorSpaces.ts` (inkl. RYB↔RGB), `harmonies.ts` (alle 7 Harmonien), `recipeGenerator.ts`.
3. Interaktives SVG Color Wheel inkl. Lock-Toggle, individuellem Fine-Tuning (`+/- 1°`), Ghost Markers, Spread-Regler und Rollen-Tausch.
4. Harmonie-Kompass + Lightroom-Rezept-Ausgabe (3 Color Wheels, optionales 60–30–10-Toggle, optionales Abgleich/Überblendung, HSL-Tipps, RGB-Kurven-Vorschau, optionale Kalibrierung) + `?`-Info-Popovers.

### Phase 2 – Lokaler Foto-Analyzer
1. Drag & Drop + globales `Cmd + V`-Clipboard-Handling + automatisches Canvas-Downscaling (max. 500 px).
2. Schritt 1: Weissabgleich-/Farbstich-Erkennung (Temperatur/Tonung-Indikatoren) inkl. **«Korrektur virtuell anwenden»** und **«So belassen (Stimmung gewollt)»**.
3. Schritt 2: Vektorskop-Overlay direkt auf dem Color Wheel, Zonen-Schwerpunkte und optionale Zonen-Vorschau über dem Thumbnail.
4. Logik für beide Modi (*«Eigenes Foto analysieren»* und *«Referenzfoto entschlüsseln»*).

### Phase 3 – Lern-Studio (RGB-Gradationskurven-Trainer)
1. Interaktiver Kurven-Editor (R, G, B) mit gekoppeltem Live-Grauverlauf, Mini-Color-Wheel und Lightroom-Klartext-Übersetzung (Sandbox-Modus).
2. Kuratierte Rezept-Beispiele mit sanfter Kurven-Animation und Erklärtexten.
3. Direkte Übergabe-Brücke (*«In Kurven-Trainer öffnen»*) vom *Begleiter* ins *Lern-Studio*.

### Perspektivische Erweiterungen (v2+ – architektonisch bereits vorbereitet)
* **Persönliche Look-Bibliothek:** Speichern, Taggen, Durchsuchen und JSON-Export/-Import eigener `GradingRecipe`-Objekte (`localStorage`).
* **Erweiterung der Registries:** Neue Farbkonzepte/Harmonien, zusätzliche Motiv-Szenarien und weitere Kurven-Presets rein über neue Einträge in `src/data/`.