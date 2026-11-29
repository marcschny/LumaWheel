---
trigger: always_on
---

# Lightroom-Ergonomie & Simultankontrast-Schutz

LumaWheel läuft dauerhaft neben **Adobe Lightroom Classic** auf demselben oder einem zweiten Monitor. Die Benutzeroberfläche darf die Farbwahrnehmung des Fotografen zu keinem Zeitpunkt verfälschen.

## 1. Verbindliche farbneutrale Palette
Alle UI-Flächen, Rahmen, Texte und Bedienelemente nutzen ausschliesslich diese neutralen Graustufen aus `KONZEPT.md`:

| Rolle | Hex-Wert | Verwendung |
| :--- | :--- | :--- |
| Hintergrund (Canvas) | `#1E1E1E` | Seitenhintergrund, App-Shell |
| Panels & Karten | `#252525` | Module, Rezept-Karten, Popovers |
| Aktive Flächen / Hover | `#2F2F2F` | Aktive Tabs, Buttons, selektierte Zustände, Inputs |
| Trennlinien & Rahmen | `#3A3A3A` | Feine Borders, Divider, Achsenlinien |
| Primärtext | `#E0E0E0` | Überschriften, Werte, primärer Fliesstext |
| Sekundärtext / Labels | `#9A9A9A` | Beschriftungen, Hinweise, inaktive Tabs |

### Strikte Farb-Verbote (Simultankontrast-Schutz)
- **Kein reines Weiss (`#FFFFFF`):** Weder für Text noch für Icons, Rahmen oder Hintergründe verwenden (höchstens `#E0E0E0`).
- **Keine grellen oder gesättigten UI-Akzentfarben:** Keine farbigen Primär-Buttons, bunten Focus-Ringe, farbigen Active-Tabs oder dekorativen Gradients. Zustände (aktiv, hover, fokussiert, selektiert) werden über Helligkeitsabstufungen innerhalb der neutralen Grauskala und feine Rahmen (`#3A3A3A` bis `#E0E0E0`) kommuniziert.
- **Erlaubte Ausnahmen (fachliche Visualisierungen):** Farbe darf fast ausschliesslich dort vorkommen, wo sie fachlich zwingend ist:
  - Interaktives Color Wheel & Handles
  - Vektorskop-Overlay & Zonen-Falschfarben-Vorschau
  - Farbvorschau-Swatches im Rezept
  - R-, G- und B-Kanalkurven sowie Grauverlauf im Kurven-Trainer
  - Dezente Temperatur- (Blau↔Gelb) und Tonungs-Achsen (Grün↔Magenta) im Weissabgleich-Check

## 2. Verbindliche Adobe-Lightroom-Classic-Terminologie (Deutsch)
In der gesamten UI, in Rezepten, Tooltips und Erklärtexten ausschliesslich diese exakten deutschen Lightroom-Begriffe (mit Schweizer `ss`) verwenden:

| Lightroom-Panel | Exakte Begriffe / Regler |
| :--- | :--- |
| **Weissabgleich** | `Temperatur`, `Tonung` |
| **Farbmischer (HSL)** | `Farbmischer (HSL)`, `Farbton`, `Sättigung`, `Luminanz` |
| **Color Grading** | `Tiefen`, `Mitteltöne`, `Lichter`, `Farbton`, `Sättigung`, `Luminanz`, `Überblendung`, `Abgleich` |
| **Gradationskurve** | `Gradationskurve`, `RGB`, `Rot`, `Grün`, `Blau` |
| **Kalibrierung** | `Kalibrierung`, `Primärwerte Rot, Grün, Blau` |

*Hinweis:* Englische Begriffe nur dort ergänzend in Klammern führen, wo `KONZEPT.md` dies ausdrücklich vorsieht (z. B. `Abgleich (Balance)` oder `Überblendung (Blending)` im Info-Popover).

## 3. Kontextbezogene `?`-Info-Popovers
- Dezente `?`-Icons dürfen **ausschliesslich** für die 7 anspruchsvollen Fachkonzepte aus `KONZEPT.md` eingesetzt werden:
  1. Künstlerisches RYB-Mapping vs. Technisches RGB/HSL-Rad
  2. Abgleich (*Balance*) vs. Überblendung (*Blending*)
  3. Optionale 60–30–10-Rollenverteilung
  4. Vektorskop-Deutung (Winkel = Farbton, Radius = Sättigung)
  5. Virtuelle Weissabgleich-Neutralisierung (Funktionsweise & Grenzen bei 8-Bit-Bildern)
  6. Gegenfarben-Prinzip der RGB-Gradationskurven (Rot↔Cyan, Grün↔Magenta, Blau↔Gelb)
  7. Kalibrierung vs. Farbmischer (HSL)
- **Niemals** `?`-Icons an selbsterklärenden Standard-Buttons, Tabs oder trivialen Eingabefeldern anbringen.

## 4. Keine Bevormundung bei Sättigung & Intensität
- **Keine künstlichen Sättigungs-Obergrenzen** und **keine globalen Intensitäts-Schalter** (wie «Subtil / Mittel / Stark») einbauen.
- Die finale Sättigungsdosierung verbleibt bewusst beim Fotografen in Lightroom; LumaWheel liefert lediglich unverbindliche Orientierungswerte und optionale Rollen-Hinweise (60–30–10-Toggle standardmässig `AUS`).
