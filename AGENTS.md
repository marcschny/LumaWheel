# AGENTS.md – LumaWheel Projekt-Verfassung

## 1. Single Source of Truth
`KONZEPT.md` im Projektstamm ist die verbindliche fachliche und architektonische **Single Source of Truth** für LumaWheel. Für die v2-Entwicklung («Smarte lokale Engine 2.0») gilt ergänzend **`KONZEPT_V2.md`** als verbindliche Erweiterung zu `KONZEPT.md`. Bei allen Entscheidungen zu Umfang, Farbtheorie, Terminologie, Layout und Architektur haben diese Dokumente Vorrang. Unklare Details werden mit dem Nutzer geklärt, statt eigenmächtig erfunden.

## 2. Verbindlicher Tech-Stack & Laufzeit-Prinzipien
- **Frontend:** React 19 + TypeScript (`strict: true`)
- **Build & Dev-Server:** Vite (`localhost`)
- **Styling:** Tailwind CSS mit strikt definierten neutralen Lightroom-Design-Tokens
- **Icons:** Lucide React
- **Visualisierungen:** Natives SVG (Color Wheel, Ghost Markers, RGB-Gradationskurven) und HTML5 `<canvas>` (Pixel-Analyse, Vektorskop)
- **100 % lokal:** Kein Backend, keine Datenbank, keine externen API-Aufrufe, keine Cloud-Abhängigkeiten.

## 3. Strikt phasenweise Umsetzung
Entwicklung erfolgt ausschliesslich gemäss der Roadmap in `KONZEPT.md` (Abschnitt 6):
- **Phase 1 – Fundament & Kern-Engine (MVP):** Zuerst vollständig umsetzen und abnehmen.
- **Phase 2 – Lokaler Foto-Analyzer:** Erst nach ausdrücklicher Freigabe von Phase 1 starten.
- **Phase 3 – Lern-Studio (RGB-Gradationskurven-Trainer):** Erst nach ausdrücklicher Freigabe von Phase 2 starten.

Für **LumaWheel v2** gilt gemäss `KONZEPT_V2.md` (Abschnitt 6) eine strikte 2-Phasen-Trennung auf dem Branch `v2`:
- **v2 · Phase 1 – Smarte lokale Engine 2.0 & Datenfundament:** Ausschliesslich Typen, isolierte Engine-Module (`src/engine/`) und Vitest-Unit-Tests – noch keine UI-Umbauten.
- **v2 · Phase 2 – Coach-UI, Stabile Pipeline & Interaktion:** Erst nach ausdrücklicher Freigabe von v2 · Phase 1 sowie vorgeschaltetem `ux-proposal` und abschliessendem `browser-ui-review`.

**Verboten:** Vorweggreifen auf Features, UI-Elemente oder Dependencies späterer Phasen (ausser den in `KONZEPT.md` vorgesehenen sauberen Schnittstellen wie dem `GradingRecipe`-Datenmodell und der erweiterbaren Top-Navigation).

## 4. Verbindliche UI/UX-Mitspracheregel
Vor dem Bau jeder neuen Ansicht, jeder neuen Layout-Struktur oder jeder grösseren interaktiven Komponente (z. B. Shell/Navigation, Color Wheel, Harmonie-Kompass, Lightroom-Rezept-Panel, Foto-Analyzer, Kurven-Trainer) **MUSS** der Agent:
1. Den Skill `ux-proposal` (`.agents/skills/ux-proposal/SKILL.md`) anwenden.
2. Mindestens **2 moderne, kreative und klar unterscheidbare Design- und UX-Vorschläge** unter strikter Einhaltung der farbneutralen Lightroom-Ergonomie präsentieren – inklusive kurzem Interaktionskonzept, Vor-/Nachteilen und eigener Empfehlung.
3. **Auf die ausdrückliche Freigabe des Nutzers warten**, bevor jeglicher UI-Code dafür geschrieben wird.

## 5. Visuelle Abnahme nach Meilensteinen
Nach Abschluss jedes visuellen oder funktionalen Meilensteins wird die Anwendung mithilfe des Skills `browser-ui-review` (`.agents/skills/browser-ui-review/SKILL.md`) lokal im Browser geprüft (Kompakt- und Desktop-Modus, Konsole, Simultankontrast-Konformität, Screenshots).

## 6. Sprache & Terminologie
- **Chat und gesamte UI:** Deutsch in **Schweizer Rechtschreibung** (konsequent `ss` statt `ß`, z. B. *Weissabgleich*, *grösser*, *ausschliesslich*, *gemäss*).
- **Fachbegriffe:** Exakte Terminologie von **Adobe Lightroom Classic (Deutsch)** gemäss `.agents/rules/lightroom-ergonomics.md`.
- **Detailregeln:** Ergänzend gelten stets die projektspezifischen Always-on Rules in `.agents/rules/lightroom-ergonomics.md` und `.agents/rules/architecture-and-engine.md`.
