# KONZEPT_V2.md – LumaWheel v2 («Smarte lokale Engine 2.0»)
**Präziser, foto-basierter Color-Theory-Coach für Adobe Lightroom Classic**

---

## 1. Ausgangslage, Zielbild & Scope-Grenzen

### 1.1 Praxis-Erkenntnis aus LumaWheel v1.0
LumaWheel v1.0 liefert bereits ein solides Fundament aus interaktivem RYB/RGB-Color-Wheel, lokalem Foto-Analyzer (Weissabgleich-Check, Vektorskop-Binning, Rec. 709 Zonen-Segmentierung) und Lern-Studio (RGB-Gradationskurven-Trainer).  
Im realen Einsatz neben Adobe Lightroom Classic zeigte sich jedoch ein zentraler Engpass: `recipeGenerator.ts` wertet die vorhandenen Pixel- und Zonen-Messdaten bisher kaum aus und generiert primär allgemeine, harmonie-basierte Textbausteine.

### 1.2 Ziel von LumaWheel v2
**LumaWheel v2** baut das bestehende Fundament zur **Smarten lokalen Engine 2.0** aus (100 % lokal im Browser, kostenlos, Echtzeit in Millisekunden, kein Backend, keine externen APIs).  
Die App leitet aus der realen Pixel-, Zonen- und Luminanz-Analyse eines eigenen Fotos **konkrete, direkt in Adobe Lightroom Classic umsetzbare Handlungsempfehlungen** ab – von gezielten 8-Kanal-HSL-Reglern über optimal aufs Foto eingestellte Harmonie-Vorschläge bis hin zu foto-abhängiger Grading-Dosierung und Tonwert-Kurven-Tipps.

### 1.3 Strikte Scope-Abgrenzung für v2
**In Scope (LumaWheel v2):**
1. **Foto-basierte 8-Kanal-HSL-Analyse (`Farbmischer (HSL)`)** inklusive automatischer Empfindlichkeits-Erkennung.
2. **Intelligentes Harmonie-Setup aufs Foto** (Anker, Winkel-Spreizung und alle 6 `T/M/L`-Permutationen) plus **gezielter manueller Einzel-Zonen-Tausch** (`T ↔ M`, `M ↔ L`, `T ↔ L`).
3. **Dynamische Grading-Dosierung** (foto-abhängige Sättigungs-Korridore pro Zone, dynamischer *Abgleich* & *Überblendung*).
4. **Luminanz-Histogramm & Tonwert-Basis (`Gradationskurve`)** (RGB-Masterkurve + bestehender RGB-Farb-Split).
5. **Interaktive Rad-Verknüpfung & stabile Lightroom-Pipeline** (neutrale Harmonie-Korridore, HSL-Sektor-Hover, Live-Neuberechnung beim Drehen, einheitliche Panel-Reihenfolge mit und ohne Foto).

**Bewusst ausserhalb von v2 (unverändert lassen):**
- Modus **«Referenzfoto entschlüsseln»** bleibt auf dem stabilen v1.0-Stand (Fokus von v2 liegt klar auf *«Eigenes Foto analysieren»*).
- **Lern-Studio** (`RGB-Gradationskurven-Trainer`) und die bestehende Übergabe-Brücke *«In Kurven-Trainer öffnen»* bleiben unverändert.
- **Kein Vorher/Nachher-A/B-Vergleichsmodus:** Ein erneutes `Cmd + V` ersetzt das Foto wie in v1.0 unmittelbar, um das Ergebnis aus Lightroom direkt und nüchtern im Vektorskop und in den verbleibenden HSL-Karten gegenzuprüfen.
- **Parkplatz-Ideen** (Look-Bibliothek / LocalStorage-Speicherung, weitere Lern-Studio-Module, optionale Vision-KI-Anbindung) werden in v2 nicht implementiert, bleiben aber über saubere Datenmodelle architektonisch vorbereitet.

---

## 2. Verbindliche Leitplanken (unverändert aus v1.0)

Alle bestehenden Regeln aus `KONZEPT.md`, `AGENTS.md`, `.agents/rules/lightroom-ergonomics.md` und `.agents/rules/architecture-and-engine.md` gelten uneingeschränkt weiter:

- **Farbneutrale Lightroom-Ergonomie:** Strikte Graustufen-Palette (`#1E1E1E` Hintergrund, `#252525` Karten, `#2F2F2F` aktive Flächen, `#3A3A3A` Trennlinien, `#E0E0E0` Primärtext, `#9A9A9A` Labels). Absolutes Verbot von reinem Weiss (`#FFFFFF`), grellen UI-Akzenten und System-Emojis (ausschliesslich monochrome `lucide-react`-Icons). Farbe erscheint nur in fachlichen Visualisierungen (Color Wheel, Vektorskop, Swatches, WB-Achsen, RGB-Kurven, dezente HSL-Kanal-Farbpunkte).
- **Sprache & Terminologie:** 100 % Deutsch (Schweizer Rechtschreibung mit `ss`), exakt nach **Adobe Lightroom Classic (Deutsch)**: *Weissabgleich (Temperatur, Tonung)*, *Farbmischer (HSL)* (*Rot, Orange, Gelb, Grün, Aquamarin, Blau, Lila, Magenta* mit *Farbton, Sättigung, Luminanz*), *Color Grading (Tiefen, Mitteltöne, Lichter, Farbton, Sättigung, Luminanz, Überblendung, Abgleich)*, *Gradationskurve (RGB, Rot, Grün, Blau)*, *Kalibrierung (Primärwerte Rot, Grün, Blau)*.
- **Keine künstlichen Obergrenzen oder Intensitäts-Schalter:** Alle Zahlen sind ehrliche, datenbasierte Orientierungsspannen – ohne starre Sättigungs-Deckel oder globale Intensitäts-Regler.
- **Strikte Schichten-Trennung:** `src/engine/` bleibt 100 % reines, deterministisches TypeScript ohne React-, UI- oder DOM-Imports und wird vollständig durch Vitest-Unit-Tests abgesichert.
- **Responsive Design:** Ruhige 2-Spalten-Ansicht ab `≥ 900 px` und sauber gestapelter Kompakt-Modus `< 900 px` ohne horizontales Scrollen.

---

## 3. Fachliche Spezifikation – Smarte lokale Engine 2.0 (`src/engine/`)

### 3.1 Erweiterte Pixel-Telemetrie (`src/engine/imageAnalyzer.ts`)
Die bestehende Analyse (`analyzeImagePixels`) wird um zwei saubere, im selben Pixel-Durchlauf berechnete Datenblöcke ergänzt (weiterhin `< 15 ms` auf max. 500 px Kantenlänge):

1. **8-Kanal-Farbspektrum (`channelStats: HslChannelStats[]`):**
   - Ordnet gesättigte Pixel (über einer definierten Chroma-Schwelle, damit neutrales Grau keinen Kanal verfälscht) den **8 Adobe-Lightroom-HSL-Kanälen** zu:
     - *Rot* (~345°–15°, Zentrum 0°)
     - *Orange* (~15°–42°, Zentrum 28°)
     - *Gelb* (~42°–72°, Zentrum 56°)
     - *Grün* (~72°–152°, Zentrum 112°)
     - *Aquamarin* (~152°–195°, Zentrum 174°)
     - *Blau* (~195°–252°, Zentrum 224°)
     - *Lila* (~252°–288°, Zentrum 270°)
     - *Magenta* (~288°–345°, Zentrum 316°)
   - Speichert pro Kanal:
     - `pixelShare`: Anteil an der gesamten Bildfläche (`0..1`)
     - `chromaticShare`: Anteil an den farbigen Pixeln (`0..1`)
     - `meanHue`: realer gewichteter Schwerpunkt-Winkel im Kanal (`0..360`)
     - `meanSaturation`: mittlere Sättigung (`0..100`)
     - `meanLuminance`: mittlere Rec. 709 Luminanz (`0..100`)
     - `zoneShares`: Verteilung dieses Kanals über `{ shadows, midtones, highlights }` (Summe = 1)
2. **Luminanz-Histogramm (`luminanceHistogram: LuminanceHistogram`):**
   - 32 oder 64 normierte Rec. 709 Helligkeits-Bins (`0..1`).
   - Kennzahlen: `blackClippingShare` (Anteil `< 3 %` Luminanz), `whiteClippingShare` (Anteil `> 97 %` Luminanz), `p05` / `p50` / `p95` Perzentile, effektiver Tonwertumfang (`dynamicSpread = p95 - p05`), sowie exakte Flächenanteile `zoneAreaShares` (`shadows`, `midtones`, `highlights`).

---

### 3.2 Foto-basierte 8-Kanal-HSL-Analyse (`src/engine/hslAnalyzer.ts`)
Ein neues, reines Engine-Modul berechnet aus `channelStats` und den aktuellen Ziel-Handles (`WheelSet` + `harmonyId` + `spreadAngle`) konkrete Lightroom-Regler-Empfehlungen:

1. **Harmonie-Korridor-Abgleich:**
   - Aus den aktiven (nicht-neutralen) Color-Wheel-Handles werden die **Ziel-Korridore** auf dem 360°-Kreis bestimmt (z. B. ±18° bis ±25° um jeden aktiven Zielwinkel, abgestimmt auf Harmonie und Spreizung).
   - Für jeden der 8 HSL-Kanäle wird der kürzeste vorzeichenbehaftete Winkelabstand (`shortestAngleDelta`) zum nächstgelegenen aktiven Ziel-Korridor berechnet.
2. **Filter auf wirklich betroffene Kanäle:**
   - Ein Kanal wird **nur dann** als Handlungs-Karte ausgegeben, wenn er sowohl visuell relevant im Foto vorkommt (Mindest-Flächen-/Chroma-Anteil) als auch einen spürbaren Korrekturbedarf aufweist (Ausreisser ausserhalb des Korridors, starke Übersättigung oder deutliches Luminanz-Ungleichgewicht).
   - Sortierung nach visuellem Einfluss (Flächenanteil × Abweichung), typischerweise 1 bis 4 betroffene Kanäle.
   - Falls kein Kanal ausbricht, liefert die Engine explizit eine ruhige Bestätigung (*«Keine störenden Ausreisser – alle vorhandenen Farbbereiche liegen sauber in der gewählten Harmonie»*).
3. **Kalibrierte Spannen für alle 3 HSL-Dimensionen (keine Schein-Präzision):**
   - Alle Empfehlungen werden als realistische Lightroom-Spannen ausgegeben (z. B. `+15 bis +25`, `-20 bis -30`), gerundet auf saubere 5er-Schritte (`SliderRange: { min: number; max: number }`):
     - **Farbton:** Zieht ausbrechende Kanäle in Richtung des nächstgelegenen Ziel-Winkels, sofern dieser im realistischen Wirkbereich des Lightroom-Reglers liegt (nicht bei weit entfernten Störfarben, die besser entsättigt werden).
     - **Sättigung:** Beruhigt ausbrechende Nebenfarben (negativer Bereich) proportional zu Abstand und Ausgangssättigung; vermeidet künstliche Übersättigung bereits kräftiger Zielkanäle.
     - **Luminanz:** Leitet fotografisch nachvollziehbare Helligkeits-Hinweise ab – z. B. Abdunkeln tiefenlastiger/dominanter Nebenfarben (`-10 bis -20` für mehr Dichte und Tiefe), leichtes Dämpfen zu greller Störfarben oder dezentes Anheben unterrepräsentierter Lichter-Akzente (`+5 bis +15`).
   - Jeder betroffene Kanal enthält eine prägnante, foto-bezogene **1-Satz-Begründung («Warum?»)** (z. B. *«Zieht den Gelb-Oliv-Ausläufer (~68°) ins Ziel-Grün und beruhigt die Farbstreuung»*).
4. **Automatische Empfindlichkeits-Erkennung (ohne Vision-KI):**
   - **Standardverhalten:** Natürliche, nicht künstlich gedrosselte Empfehlungen ohne pauschale Handbremse.
   - **Signal 1 – Warme Mitteltöne (Rot / Orange, ~15°–38°):** Überschreitet der Orange-/Rot-Kanal in den *Mitteltönen* bei moderater Sättigung eine definierte Präsenz-Schwelle (typische Signatur für Hauttöne, warmes Licht oder Holz), dämpft die Engine automatisch die maximal empfohlenen Farbton-, Sättigungs- und Luminanz-Spannen *ausschliesslich für diesen Kanal* und setzt ein transparentes Hinweis-Flag (`sensitivityNote`: z. B. *«Hoher Anteil in warmen Mitteltönen – behutsam dosiert»*).
   - **Signal 2 – Empfindliche Lichter-Verläufe (Blau / Aquamarin):** Konzentriert sich ein Blau-/Aquamarin-Kanal stark in hellen Mitteltönen und Lichtern (typische Signatur für Himmelsverläufe), begrenzt die Engine starke negative Luminanz-Empfehlungen (Vermeidung von Kanten/Banding in Lightroom) mit transparentem Hinweis (`sensitivityNote`: *«Stark in hellen Bereichen vertreten – Luminanz behutsam gegen Tonwertabrisse dosiert»*).

---

### 3.3 Intelligentes Harmonie-Setup & Gezielter Einzel-Zonen-Tausch (`src/engine/harmonyOptimizer.ts` & `src/engine/harmonies.ts`)

1. **6-Permutationen-Optimierung für Harmonie-Vorschläge (`Modus 1: Eigenes Foto analysieren`):**
   - Für jede betrachtete Harmonie-Familie (insbesondere *Analog*, *Dual-Tone*, *Split-Complementary*, *Komplementär*, *Monochromatisch*, *Triadisch*) sucht der Optimierer auf Basis der realen Pixel-Verteilung und gewichteten Zonen-Centroids (`T`, `M`, `L`):
     - den optimalen **Ankerwinkel**,
     - bei variablen Harmonien (*Analog*, *Split-Complementary*, *Tetradisch*) die am besten passende **Winkel-Spreizung**,
     - die optimale aus allen **6 möglichen `T / M / L`-Permutationen** (inkl. sinnvoller Wahl der Neutral-Zone im *Dual-Tone*-Modus, typischerweise die Zone mit geringster Chroma oder neutralstem Centroid).
   - **Bewertung & Sortierung:** Die **3 angezeigten Vorschläge** werden primär nach **mathematischer Nähe** (geringster gewichteter Winkelabstand zu den realen Zonen-Centroids und Haupt-Farbclustern) sortiert, wobei doppelte Harmonie-Familien vermieden werden.
   - Jeder Vorschlag trägt einen knappen, ehrlichen **Einordnungs-Hinweis** zu Charakter und Eingriffsstärke (z. B. *«Sehr nah am Original · minimaler HSL-Eingriff»*, *«Ausgewogener Kontrast · gezielte Tiefe in den Schatten»*, *«Bewussterer Look · beruhigt Nebenfarben»*).
   - Ein Klick auf einen Vorschlag übernimmt direkt **Harmonie, Anker, optimale Spreizung und optimale `T / M / L`-Zuordnung** aufs Rad und löst sofort die Live-Berechnung der 8-Kanal-HSL-, Grading- und Kurven-Empfehlungen aus.
2. **Manueller Einzel-Zonen-Tausch (`src/engine/harmonies.ts`):**
   - Ergänzt das bisherige zyklische `rotateWheelRoles(wheels)` um `swapWheelRoles(wheels, zoneA, zoneB)` für gezieltes Vertauschen zweier beliebiger Zonen (`T ↔ M`, `M ↔ L`, `T ↔ L`).
   - Überträgt dabei sauber `hue`, `idealHue`, `saturationHint`, `isNeutral` und `role603010` zwischen beiden Zonen, sodass alle 6 Permutationen auch manuell in 1–2 Klicks erreichbar sind.

---

### 3.4 Dynamische Grading-Dosierung (`src/engine/recipeGenerator.ts`)
Sobald eine aktive `PhotoAnalysisResult` vorliegt (Modus *Eigenes Foto analysieren*), ersetzt Engine 2.0 die statischen Standardwerte durch foto-abhängige Berechnungen:

1. **Realistische Sättigungs-Korridore pro Zone (`Tiefen`, `Mitteltöne`, `Lichter`):**
   - Berechnet pro Zone eine ehrliche Orientierungs-Spanne (`saturationRange: { min, max }`, z. B. `10–15`, `0–6`, `6–10`) basierend auf:
     - dem realen Flächenanteil der Zone (`zoneAreaShares`),
     - der bereits vorhandenen Grundsättigung der Zone (`meanSaturation`) – Zonen mit bereits hoher Grundsättigung (insbesondere Mitteltöne) erhalten bewusst niedrigere Empfehlungen (z. B. `0–6`), damit das Bild nicht matschig oder übersättigt wirkt,
     - und ob die Zone im Dual-Tone-Modus bewusst neutral (`0`) bleibt.
   - Kurze, foto-abhängige Dosier-Begründung pro Zone, wenn ein besonderer Befund vorliegt (z. B. *«Mitteltöne bereits farbstark – sehr sparsam dosieren»*).
2. **Dynamischer `Abgleich` & `Überblendung`:**
   - **Abgleich (`-100` bis `+100` als Spanne, z. B. `-25 bis -15`):** Abgeleitet aus dem realen Flächen- und Gewichtsverhältnis von Tiefen zu Lichtern (z. B. dominierende Tiefen mit kleinem Lichter-Anteil → negativer Abgleich; helle High-Key-Flächen → positiver Abgleich; ausgeglichene Verteilung → nahe `0`).
   - **Überblendung (`0` bis `100` als Spanne, z. B. `65 bis 75`):** Abgeleitet aus Harmonie-Typ und Zonen-Abstand (weiche, hohe Überblendung bei *Analog*/*Monochromatisch* oder weichen Helligkeitsübergängen; mittlere bis engere Überblendung bei klaren Warm-/Kalt-Splits).
   - Beide Werte enthalten eine knappe, auf die realen Zonenanteile gestützte Begründung (z. B. *«55 % Tiefen vs. 8 % Lichter – negativer Abgleich gibt den Schatten Raum»*).

---

### 3.5 Foto-spezifische `Gradationskurve` – Tonwert-Basis & Farb-Split (`src/engine/recipeGenerator.ts`)
Der Abschnitt `Gradationskurve` unterscheidet im Foto-Modus klar zwischen zwei Ebenen:

1. **Tonwert-Basis (RGB-Masterkurve, neu in v2):**
   - Ausgewertet direkt aus `luminanceHistogram`:
     - **Harte/abgesoffene Tiefen** (hoher Anteil nahe 0 %): Empfehlung zum sanften Anheben des Schwarzpunkts (z. B. *«Schwarzpunkt bei 0 % um 3–5 % anheben für weichere, offenere Tiefen»*).
     - **Flaches Histogramm** (geringer `dynamicSpread`): Empfehlung für eine sanfte S-Kurve (Tiefen bei 25 % minimal absenken, Lichter bei 75 % minimal anheben).
     - **Harte/knappe Lichter** (hoher Anteil nahe 100 %): Empfehlung für sanften Lichter-Rolloff am Weisspunkt.
     - **Ausgewogene Tonwertverteilung:** Klare, ehrliche Rückmeldung (*«Tonwertverteilung ausgewogen – RGB-Masterkurve linear belassen»*).
   - Optional kompakte 5-Punkt-Datenstruktur `masterCurve: CurvePoint[]` (0 %, 25 %, 50 %, 75 %, 100 %) zur klaren Visualisierung neben oder über den RGB-Farbkurven.
2. **Farb-Split (R / G / B, bestehend):**
   - Bleibt vollständig kompatibel mit dem `Lern-Studio` und der unveränderten Übergabe-Brücke **«In Kurven-Trainer öffnen»**.

---

## 4. Datenmodell-Erweiterung (`src/types/`)

Alle v2-Erweiterungen sind **abwärtskompatibel** (additive, optionale Felder auf `GradingRecipe` und `PhotoAnalysisResult`), sodass bestehender Code, der Referenzfoto-Modus und künftige Persistenz-Features (Look-Bibliothek) nahtlos weiterlaufen:

```typescript
// src/types/analyzer.ts (Erweiterungen)
export type HslChannelId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface SliderRange {
  min: number;
  max: number;
}

export interface HslChannelStats {
  id: HslChannelId;
  label: string;              // Exakter Lightroom-Name: Rot, Orange, Gelb, ...
  centerHue: number;          // Kanal-Zentrum in Grad (0..360)
  sectorStart: number;        // Sektor-Beginn in Grad (für Hover-Highlight auf dem Rad)
  sectorEnd: number;          // Sektor-Ende in Grad
  pixelShare: number;         // Anteil an Gesamtfläche (0..1)
  chromaticShare: number;     // Anteil an gesättigten Pixeln (0..1)
  meanHue: number;            // Gewichteter realer Schwerpunkt im Kanal
  meanSaturation: number;     // 0..100
  meanLuminance: number;      // 0..100
  zoneShares: {
    shadows: number;
    midtones: number;
    highlights: number;
  };
}

export interface LuminanceHistogram {
  bins: number[];             // 32 normierte Helligkeits-Bins (Summe = 1)
  blackClippingShare: number; // Anteil < 3 % Luminanz
  whiteClippingShare: number; // Anteil > 97 % Luminanz
  p05: number;                // 5.-Perzentil (0..100)
  p50: number;                // Median (0..100)
  p95: number;                // 95.-Perzentil (0..100)
  dynamicSpread: number;      // p95 - p05
  zoneAreaShares: {
    shadows: number;
    midtones: number;
    highlights: number;
  };
}

export interface HslChannelRecommendation {
  channelId: HslChannelId;
  label: string;
  sectorStart: number;
  sectorEnd: number;
  hueRange?: SliderRange;         // z. B. { min: 15, max: 25 }
  saturationRange?: SliderRange;  // z. B. { min: -30, max: -20 }
  luminanceRange?: SliderRange;   // z. B. { min: -15, max: -10 }
  impactScore: number;            // Sortier-Priorität
  reason: string;                 // 1-Satz-Begründung («Warum?»)
  sensitivityNote?: string;       // Nur bei aktiver Empfindlichkeits-Erkennung
}

export interface HarmonyCorridor {
  centerHue: number;
  halfWidthDeg: number;           // z. B. 20°
  zone: 'shadows' | 'midtones' | 'highlights';
}

export interface MasterCurveGuidance {
  points: CurvePoint[];           // 5 Punkte (0 %, 25 %, 50 %, 75 %, 100 %)
  status: 'balanced' | 'lift-blacks' | 'gentle-contrast' | 'soften-highlights';
  summary: string;                // Konkreter deutscher Lightroom-Hinweis
}
```

**Erweiterungen an `GradingRecipe` (`src/types/recipe.ts`):**
- `version`: bleibt sauber versioniert (`2`, mit vollständiger Rückwärtskompatibilität für Felder aus `1`).
- `hslRecommendations?: HslChannelRecommendation[]` (leer/nicht gesetzt in Ansatz A oder Referenz-Modus; im Foto-Modus nur die wirklich betroffenen Kanäle).
- `hslSummary?: string` (z. B. Bestätigung, wenn alle Kanäle bereits harmonisch liegen).
- `harmonyCorridors?: HarmonyCorridor[]` (für die neutrale Korridor-Darstellung auf dem Color Wheel).
- `wheels[zone].saturationRange?: SliderRange` & `wheels[zone].dosageNote?: string`.
- `refinement`: ergänzt um optionale Spannen `balanceRange?: SliderRange`, `blendingRange?: SliderRange` sowie foto-bezogene Begründungen.
- `masterCurveGuidance?: MasterCurveGuidance` (Tonwert-Basis neben `rgbCurves`).

---

## 5. UX, Interaktion & Visuelle Integration (`src/features/`)

### 5.1 Ruhige, einheitliche Lightroom-Pipeline (kein Layout-Springen)
Die Grundreihenfolge der Rezept-Pipeline in der rechten Spalte bleibt **über alle Modi hinweg (mit wie ohne Foto) konstant**, damit die Anwendung stabil und ruhig wirkt und beim Einfügen eines Fotos per `Cmd + V` kein Layout-Sprung entsteht:

1. *(Nur bei aktivem Foto)* **`1 · Weissabgleich`** – wie in v1.0, klappt nach Entscheidung kompakt auf 1 Zeile ein.
2. *(Nur bei aktivem Foto)* **`2 · Farbanalyse & Vorschläge`** – zeigt Farbstreuung und die 3 mathematisch optimierten Harmonie-Vorschläge (inkl. optimierter Spreizung, Anker, `T/M/L`-Zuordnung und ehrlichem Kurz-Hinweis).
3. **`Farbmischer (HSL)`** *(im Foto-Modus: `3 · Farbmischer (HSL)`)*:
   - **Ohne Foto (Ansatz A):** Kompakter, ruhiger Block (1–2 kurze Harmonie-Tipps + dezenter Hinweis *«Foto per ⌘V einfügen für konkrete 8-Kanal-Regler»*), sodass die 3 Color Wheels direkt darunter sofort prominent im Blickfeld bleiben.
   - **Mit Foto (Modus 1):** Übersichtlich gestapelte Regler-Karten **ausschliesslich für die wirklich betroffenen Kanäle** – jede Karte zeigt den deutschen Kanalnamen (mit kleinem, entsättigtem Farb-Indikatorpunkt), die konkreten Spannen für **Farbton**, **Sättigung** und **Luminanz** (nur die tatsächlich benötigten Regler hervorgehoben), die 1-Satz-Begründung und – falls aktiv – den dezenten neutralen Empfindlichkeits-Hinweis.
4. **`Color Grading (3 Color Wheels)`** *(im Foto-Modus: `4 · Color Grading`)*:
   - Zeigt wie gewohnt die 3 Karten (`Tiefen`, `Mitteltöne`, `Lichter`) inkl. direkter `±1°`- & Mausrad-Feinjustierung und optionalem `60–30–10`-Toggle.
   - Im Foto-Modus zeigen die Karten die dynamisch berechneten Sättigungs-Korridore (z. B. `10–15` oder `0–6`) plus ggf. den kurzen Dosier-Hinweis.
   - Direkt darunter liegt **Verfeinerung (Abgleich & Überblendung)** – im Foto-Modus mit den dynamisch berechneten Spannen und realen Zonen-Begründungen.
5. **`Gradationskurve (RGB)`** *(im Foto-Modus: `5 · Gradationskurve`)*:
   - Zeigt im Foto-Modus klar getrennt die **Tonwert-Basis (RGB-Masterkurve)** und den **Farb-Split (R / G / B)** inklusive der unveränderten Brücke **«In Kurven-Trainer öffnen»**.
6. **`Kalibrierung`** *(standardmässig zugeklappt, unverändert)* + **`Harmonie-Kompass`** *(eingeklappt)*.

### 5.2 Interaktive Verknüpfung mit dem Color Wheel & Vektorskop
- **Live-Echtzeit-Neuberechnung:** Jede Änderung am Color Wheel (Ziehen eines Handles, Entkoppeln, `±1°`, Spreizung, Zonen-Tausch, Wechsel der Harmonie, virtuelle Weissabgleich-Korrektur) berechnet in Echtzeit alle HSL-Karten, Grading-Korridore, Abgleich/Überblendung und Korridore neu.
- **Dezente Harmonie-Korridore auf dem Rad:** Sobald ein Foto im Modus 1 aktiv ist, markiert das Color Wheel die aktiven Ziel-Korridore über hauchfeine, rein farbneutrale Sektor-Markierungen (`#E0E0E0` / `#9A9A9A` mit sehr niedriger Deckkraft, kein visuelles Rauschen), damit sofort ablesbar ist, welche Vektorskop-Wolken im Ziel liegen und welche ausbrechen.
- **Hover-Sektor-Highlight (HSL ↔ Vektorskop):** Fährt der Nutzer in der rechten Spalte über eine HSL-Kanal-Karte (z. B. *Gelb*), leuchtet auf dem Color Wheel/Vektorskop exakt dieser Farbsektor (`sectorStart`–`sectorEnd`) neutral auf – der Zusammenhang zwischen Pixelwolke und Lightroom-Regler wird unmittelbar sichtbar.
- **Gezielter Einzel-Zonen-Tausch:** Ergonomische, farbneutrale Steuerung am Rad/an den Karten, um gezielt **`T ↔ M`**, **`M ↔ L`** oder **`T ↔ L`** zu tauschen (konkrete Platzierung & Bedienvariante werden vor dem Bau über den Skill `ux-proposal` abgestimmt).

### 5.3 ?-Info-Popovers (sparsam & fachlich)
Nur bei echtem fachlichem Bedarf wird maximal 1 neues `?`-Popover ergänzt (z. B. im `Farbmischer (HSL)` zur kurzen Erklärung, wie die 8-Kanal-Ausreisser-Analyse und die automatische Empfindlichkeits-Erkennung arbeiten). Keine Popovers an trivialen Bedienelementen.

---

## 6. Umsetzungs-Roadmap (2 klar abgegrenzte Phasen mit Google Antigravity)

Die Umsetzung erfolgt strikt nach dem bewährten LumaWheel-Prozess (zuerst Engine-Fundament + Tests, dann UI/UX-Konzept via `ux-proposal` → `/plan` → Bau → `browser-ui-review` → Lightroom-Praxis-Check).

### v2 · Phase 1 – Smarte lokale Engine 2.0 & Datenfundament
**Ziel:** Vollständige, 100 % isolierte und per Vitest bewiesene Implementierung aller neuen Rechenmodule – noch ohne grössere UI-Umbauten.
1. Erweiterung der Typen in `src/types/analyzer.ts` und `src/types/recipe.ts` (vollständig rückwärtskompatibel).
2. Erweiterung von `src/engine/imageAnalyzer.ts`: 8-Kanal-Spektrum (`channelStats`) + Rec. 709 `luminanceHistogram` im selben Durchlauf.
3. Neues Modul `src/engine/hslAnalyzer.ts`: 8-Kanal-Ausreisser-Messung, kalibrierte Spannen für Farbton/Sättigung/Luminanz, 1-Satz-Begründungen, automatische Empfindlichkeits-Erkennung (warme Mitteltöne & helle Blau-/Aquamarin-Verläufe).
4. Neues Modul `src/engine/harmonyOptimizer.ts` + Erweiterung `src/engine/harmonies.ts`: 6-Permutationen-Optimierung (Anker, Spreizung, `T/M/L`-Zuordnung) nach mathematischer Nähe inkl. ehrlichem Einordnungs-Hinweis; neue Funktion `swapWheelRoles(wheels, zoneA, zoneB)`.
5. Erweiterung von `src/engine/recipeGenerator.ts`: Dynamische Grading-Dosierung (Zonen-Sättigungs-Korridore, `Abgleich`, `Überblendung`), `masterCurveGuidance` aus dem Luminanz-Histogramm, Einbindung von `hslRecommendations` und `harmonyCorridors`.
6. Umfassende **Vitest-Unit-Tests** für alle neuen Engine-Module (inkl. realistischer Szenarien wie *Sturmfoto mit Gelb-Oliv-Ausläufer*, *Portrait-/Warmton-Mitteltöne mit automatischem Dämpfer*, *Himmels-Lichter-Schutz*, *6-Permutationen-Optimierung*, *abgesoffene Tiefen vs. flaches Histogramm*, *Einzel-Zonen-Tausch*). Bestehende v1-Tests, `npm run typecheck` und `npm run build` bleiben 100 % grün.

### v2 · Phase 2 – Coach-UI, Stabile Pipeline & Interaktion
**Ziel:** Ergonomische, ruhige Visualisierung und Bedienung der Engine 2.0 im `Begleiter`.
1. **Pflichtschritt vor Code (`ux-proposal`):** Antigravity erstellt 2–3 moderne, farbneutrale UI/UX-Konzepte für:
   - die neuen 8-Kanal-HSL-Regler-Karten (betroffene Kanäle + Spannen + Begründung + Empfindlichkeits-Badge),
   - die konstante Pipeline-Reihenfolge (kompakter Ansatz A vs. voller Foto-Modus ohne Layout-Sprung),
   - die Steuerung für den gezielten Einzel-Zonen-Tausch (`T↔M`, `M↔L`, `T↔L`),
   - die neutralen Harmonie-Korridore + das HSL-Sektor-Hover-Highlight auf dem Color Wheel,
   - die getrennte Darstellung von **Tonwert-Basis (RGB-Masterkurve)** und **Farb-Split (R/G/B)** bei `Gradationskurve`.
2. Nach Nutzer-Freigabe: `/plan` → Implementierung → `npm test`, `npm run typecheck`, `npm run build`.
3. Pflicht-Abnahme via **`browser-ui-review`** auf `localhost` in Desktop (`1440 × 900 px`) und Kompakt (`480 × 900 px`) inkl. Testfoto-Prüfung, Simultankontrast-Audit und Screenshots.
4. Echter **Lightroom-Praxis-Check** am eigenen Foto (inkl. Gegenprüfung nach Bearbeitung per `Cmd + V`) und finaler Git-Release-Tag `v2.0`.