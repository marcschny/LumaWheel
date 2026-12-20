# KONZEPT_V2_1.md – LumaWheel v2.1 («Verlauf, Zurücksetzen & Protokoll»)

**Ergonomisches Undo/Redo, klares Zurücksetzen und schwebendes Anschauungs-Protokoll für den `Begleiter`**

---

## 1. Zielbild & Scope-Abgrenzung

### 1.1 Ziel von LumaWheel v2.1
**LumaWheel v2.1** erweitert das bestehende v2.0-Fundament um einen deterministischen, absolut ruhigen **Verlauf-Workflow** im `Begleiter` – inklusive Tastenkürzeln (`⌘Z` / `⇧⌘Z`), direkter Anzeige der nächsten Rückgängig-/Wiederherstellen-Aktion, klarem Zurücksetzen sowie einem leichtgewichtigen, schwebenden **Protokoll-Popover** nach Lightroom-Vorbild.

### 1.2 Strikte Scope-Abgrenzung
**In Scope (LumaWheel v2.1):**
1. **Deterministischer Verlauf-Stack (`src/engine/historyStack.ts`)** mit maximal **30 Schritten**, Pointer-Drag-Bündelung und Zeitbündelung (`~500 ms`) für rasche Mikro-Schritte.
2. **Rückgängig (`⌘Z` / `Ctrl + Z`), Wiederherstellen (`⇧⌘Z` / `Ctrl + Y`) & Zurücksetzen (`RotateCcw`)** im `Begleiter`.
3. **Schlanke, visuell sekundäre Verlaufs-Leiste** direkt unter dem unveränderten App-Header (nur im `Begleiter`, vorbereitet für künftige v2.2-Sekundäraktionen).
4. **Schwebendes Protokoll-Popover (Read-only)** zur ruhigen Veranschaulichung der letzten bis zu 30 Änderungen (neueste Aktion ganz oben).
5. **Nachgelagerter UI/UX-Feinschliff:** Allgemeine ergonomische Detail-Verbesserungen werden bewusst erst *nach* der Umsetzung und dem Praxis-Check des Verlaufs-Features gesammelt und gezielt umgesetzt.

**Bewusst ausserhalb von v2.1 (unverändert lassen):**
- **Persönliche Look-Bibliothek** (`localStorage`, JSON-Export/-Import → v2.2).
- **Modus 2 («Referenzfoto entschlüsseln») Engine 2.0** (→ v2.3).
- **`Lern-Studio`** (`RGB-Gradationskurven-Trainer`) und die Kontext-Brücke *«In Kurven-Trainer öffnen»* bleiben unverändert.
- **Kein Klick-Sprung im Protokoll:** Das Protokoll-Popover dient ausschliesslich der Veranschaulichung (read-only), nicht zum Zurückspringen auf beliebige Zwischenpunkte.

---

## 2. Verbindliche Leitplanken (unverändert aus v1.0 & v2.0)

Alle Regeln aus `KONZEPT.md`, `KONZEPT_V2.md`, `AGENTS.md`, `.agents/rules/lightroom-ergonomics.md` und `.agents/rules/architecture-and-engine.md` gelten uneingeschränkt weiter:

- **100 % lokal im Browser:** React 19, TypeScript (Strict Mode), Vite, Tailwind CSS, Lucide React – kein Backend, keine externen APIs.
- **Farbneutrale Lightroom-Ergonomie:** Strikte Graustufen-Palette (`#1E1E1E` bis `#E0E0E0`, absolutes Verbot von `#FFFFFF`, grellen UI-Akzenten und System-Emojis; ausschliesslich monochrome `lucide-react`-Icons).
- **Sprache & Terminologie:** 100 % Deutsch (Schweizer Rechtschreibung mit `ss`), exakt nach **Adobe Lightroom Classic (Deutsch)**.
- **Schichten-Trennung:** Die gesamte Verlaufs- und Snapshot-Logik liegt als reines, per Vitest getestetes TypeScript in `src/engine/` (ohne React- oder DOM-Imports).
- **100 % lautlos & ruhig:** Keine Toast-Benachrichtigungen, kein Aufblitzen, keine ablenkenden Animationen beim Rückgängigmachen oder Wiederherstellen.
- **Responsive Design:** Desktop (`≥ 900 px`) und Kompakt (`< 900 px`) jederzeit ohne horizontales Scrollen.

---

## 3. Fachliche Spezifikation – Verlaufs-Engine & Regeln

### 3.1 Erfasste Aktionen (im Verlauf-Stack)
Ausschliesslich echte Farb-, Setup- und Rezept-Änderungen im `Begleiter` erzeugen einen Verlaufseintrag mit kurzem, klarem deutschen Aktionsnamen:

| Aktion | Beispiel-Aktionsname im Button & Protokoll | Bündelung |
| :--- | :--- | :--- |
| Harmonie-Wechsel | `Harmonie: Analog` | Einzelschritt |
| Winkel-Spreizung (Slider) | `Spreizung: 24°` | 1 Schritt bei `Pointer-Up` (bzw. Zeitbündelung bei Tastatur) |
| Color-Wheel-Handle ziehen | `Color Wheel angepasst` / `Tiefen: 214°` | 1 Schritt bei `Pointer-Up` |
| `±1°`-Buttons oder Mausrad | `Tiefen: 214° → 219°` | Zeitbündelung (`~500 ms` für dieselbe Zone/Aktion) |
| Koppeln / Entkoppeln | `Handles entkoppelt` / `Handles gekoppelt` | Einzelschritt |
| Harmonie wiederherstellen | `Harmonie wiederhergestellt` | Einzelschritt |
| Einzel-Zonen-Tausch | `Zonen-Tausch (T ↔ M)` | Einzelschritt |
| Farbmodell-Wechsel | `Farbmodell: RGB` / `Farbmodell: RYB` | Einzelschritt |
| Weissabgleich-Entscheidung | `Weissabgleich: Virtuell anwenden` / `So belassen` | Einzelschritt |
| Foto-Vorschlag übernehmen | `Vorschlag: Split-Complementary` | Einzelschritt |
| Motiv-/Stimmungs-Gewichtung | `Motiv: Landschaft` / `Stimmung: Ruhig` | Einzelschritt |
| Modus-Wechsel am selben Foto | `Modus: Referenzfoto` / `Modus: Eigenes Foto` | Einzelschritt (per `⌘Z` rückgängig machbar) |

*(No-Op-Schutz: Wenn ein Drag oder Klick den effektiven Zustand nicht verändert – z. B. Startwert = Endwert –, wird kein redundanter Eintrag erzeugt.)*

### 3.2 Bewusst ausgeschlossene Aktionen (kein Verlaufseintrag)
Reine Ansichts- und UI-Steuerungen verändern weder Farben noch Rezept und landen **nicht** im Verlauf:
- Vektorskop-Modus (`Aus | Dezent | Fokus`) und Zonen-Filter (`Alle | T | M | L`)
- Falschfarben-Zonen-Vorschau & Lightbox öffnen/schliessen
- `60–30–10`-Rollen-Toggle
- Gradationskurven-Tab (`Tonwert-Basis | Farb-Split`)
- Auf- und Zuklappen von Panels (Weissabgleich-Karte, Motiv & Stimmung, Kalibrierung, Harmonie-Kompass)
- Öffnen/Schliessen von `?`-Info-Popovers oder des Protokoll-Popovers

### 3.3 Exakte Grenzfälle & Zustandsübergänge
1. **Zurücksetzen (`RotateCcw`):**
   - **Mit geladenem Foto:** Das Foto bleibt geladen; ausschliesslich alle manuellen Anpassungen werden auf den sauberen Ausgangszustand dieses Fotos zurückgesetzt.
   - **Ohne Foto (Ansatz A):** Alle manuellen Anpassungen werden auf den sauberen Standard-Ausgangszustand zurückgesetzt.
   - **Endgültig:** Beim Zurücksetzen wird der gesamte Verlauf-Stack geleert. Der Zustand vor dem Zurücksetzen kann bewusst **nicht** per `⌘Z` wiederhergestellt werden.
   - **Deaktiviert im Ausgangszustand:** Solange keine manuellen Änderungen gegenüber dem Ausgangszustand vorliegen, ist `RotateCcw` ausgegraut und nicht klickbar.
2. **Neues Foto laden (`Cmd + V`, Drag & Drop, Dateiauswahl) oder Foto schliessen (`×`):**
   - Setzt alle manuellen Anpassungen zurück und leert den gesamten Verlauf-Stack vollständig (neuer sauberer Startpunkt, z. B. `Foto geladen` bzw. `Ausgangszustand`).
3. **Wechsel `Eigenes Foto ↔ Referenzfoto`:**
   - Da es sich um dasselbe geladene Foto handelt, wird der Wechsel als normaler, per `⌘Z` rückgängig machbarer Schritt erfasst (schützt vor versehentlichem Verlust vorheriger Anpassungen).
4. **Tab-Wechsel (`Begleiter` ↔ `Lern-Studio`):**
   - Der Verlauf-Stack des `Begleiter` bleibt beim Wechsel ins `Lern-Studio` im Hintergrund vollständig erhalten.
   - Globale Tastenkürzel (`⌘Z` / `Ctrl + Z`, `⇧⌘Z` / `Ctrl + Y`) sind **nur im aktiven `Begleiter`-Tab** aktiv und werden ignoriert, wenn ein Eingabefeld (`input`, `textarea`, `select`, `contentEditable`) fokussiert ist.
5. **Leerzustand:**
   - Ist kein Undo- oder Redo-Schritt vorhanden, ist der jeweilige Button ausgegraut, nicht klickbar und zeigt keinen Aktionsnamen neben dem Icon; die zugehörige Tastenkombination löst lautlos nichts aus.

---

## 4. Architektur & Datenmodell (`src/types/` & `src/engine/`)

### 4.1 Reines Engine-Modul: `src/engine/historyStack.ts`
Vollständig isoliert von React und DOM, 100 % deterministisch und mit Vitest-Unit-Tests abgesichert:

- **Typen (`src/types/history.ts`):**
  - `CompanionSnapshot`: Leichtgewichtiger, serialisierbarer Snapshot aller verlaufspflichtigen `Begleiter`-Zustände (z. B. `harmonyId`, `colorModel`, `spreadAngle`, `coupled`, `wheels`, `wbDecision`, `analysisMode`, `selectedScenarioId`, `selectedMoodId`, `activeSuggestionId` – bewusst *ohne* Bild-Binärdaten/Canvas und *ohne* reine Ansichts-Flags).
  - `HistoryEntry<T>`: `{ id: number; snapshot: T; label: string; groupKey?: string; timestamp: number }`.
  - `HistoryStack<T>`: `{ past: HistoryEntry<T>[]; present: HistoryEntry<T>; future: HistoryEntry<T>[]; maxSize: number }`.
  - `ProtocolListItem`: `{ id: number; label: string; status: 'future' | 'current' | 'past'; stepNumber: number }`.
- **Reine Funktionen in `src/engine/historyStack.ts`:**
  - `createHistory<T>(initialSnapshot: T, initialLabel: string, maxSize = 30)`
  - `pushHistory<T>(stack, nextSnapshot, label, options?: { groupKey?: string; timestamp?: number; mergeWindowMs?: number; isEqual?: (a: T, b: T) => boolean })`
    - Ignoriert identische Snapshots (No-Op-Schutz).
    - Bündelt aufeinanderfolgende Einträge mit identischem `groupKey` innerhalb von `mergeWindowMs` (Standard `500 ms`), indem der aktuelle Eintrag aktualisiert wird, ohne `past` unnötig aufzublähen.
    - Leert `future` bei neuen Änderungen nach einem Undo.
    - Begrenzt die Gesamttiefe strikt auf `maxSize` (`30`) Einträge.
  - `undoHistory<T>(stack)` & `redoHistory<T>(stack)`
  - `resetHistory<T>(initialSnapshot: T, initialLabel: string, maxSize = 30)`
  - `canUndo(stack)`, `canRedo(stack)`, `getUndoLabel(stack)`, `getRedoLabel(stack)`
  - `getProtocolEntries(stack): ProtocolListItem[]` – liefert alle Einträge in der Anzeigereihenfolge **neueste oben** (`future` von entfernt → nah, dann `present` als `current`, dann `past` von neu → alt bis zum Ausgangszustand).

---

## 5. UI/UX-Spezifikation (Farbneutrale Lightroom-Hierarchie)

### 5.1 Haupt-Header vs. sekundäre Verlaufs-Leiste
- **Haupt-Header (`48 px`, unverändert primär):** Enthält ausschliesslich die globalen App-Funktionen (`LumaWheel`, `Foto · ⌘V`, Reiter `Begleiter | Lern-Studio`).
- **Sekundäre Verlaufs-Leiste direkt darunter (`~32–36 px`, nur im `Begleiter` sichtbar):**
  - **Visuell klar nachgeordnet:** Ruht direkt auf dem dunklen `#1E1E1E`-Hintergrund (keine erhabene `#252525`-Kartenfläche wie die Bearbeitungspanels), abgegrenzt durch eine feine `#3A3A3A`-Linie, ruhige `#9A9A9A`-Typografie/Icons (`hover:text-[#E0E0E0]`).
  - **Bedienelemente (ausschliesslich monochrome `lucide-react`-Icons):**
    1. **Rückgängig (`Undo2`):** Zeigt bei aktivem Verlauf den kurzen Aktionsnamen direkt neben dem Icon (z. B. `Zonen-Tausch (T ↔ M)`, sauber abgeschnitten via `truncate` bei schmalem Fenster); im Leerzustand nur ausgegrautes Icon (Tooltip nennt Tastenkürzel `⌘Z`).
    2. **Wiederherstellen (`Redo2`):** Zeigt bei verfügbarem Redo den kurzen Aktionsnamen direkt neben dem Icon; im Leerzustand nur ausgegrautes Icon (Tooltip `⇧⌘Z`).
    3. **Protokoll (`History`):** Öffnet/schliesst das schwebende Protokoll-Popover (optional mit dezentem Zähler oder schlichtem Label `Protokoll`).
    4. **Zurücksetzen (`RotateCcw`):** Rechtsbündig oder klar abgesetzt; ausgegraut, solange keine manuellen Änderungen vorliegen.
  - **Zukunftssicher:** Die schlanke Sub-Leiste lässt rechts/mittig bewusst ruhigen Raum, damit in v2.2 bei Bedarf sekundäre Look-Bibliothek-Aktionen harmonisch andocken können.

### 5.2 Schwebendes Protokoll-Popover (Read-only)
- **Auslösung:** Klick auf den `History`-Button in der Verlaufs-Leiste.
- **Optik:** Kompakt (`~280–320 px` breit, max. `340–360 px` hoch, sanft scrollbar), `#252525`-Fläche mit feinem `#3A3A3A`-Rahmen und dezentem Schatten, keine grellen Akzente.
- **Inhalt & Sortierung:**
  - **Neueste Aktion ganz oben**, Ausgangszustand ganz unten (max. 30 Schritte).
  - Zukünftige Redo-Einträge ganz oben dezent gedimmt (`text-[#9A9A9A]/60`).
  - Aktuell aktiver Zustand leicht hervorgehoben (`bg-[#2F2F2F] text-[#E0E0E0]` mit neutralem Punkt).
  - Vorherige Schritte ruhig darunter (`text-[#9A9A9A]`).
  - **Reines Anschauungs-Protokoll:** Einträge sind nicht klickbar (kein `cursor-pointer`), aktualisieren sich aber live, wenn bei geöffnetem Popover `⌘Z` oder `⇧⌘Z` gedrückt wird.
- **Schliessen:** Per `Esc`, Klick ausserhalb oder erneutem Klick auf den Protokoll-Button.

---

## 6. Umsetzungs-Ablauf mit Google Antigravity

1. **UI/UX-Entwurf (`ux-proposal`):** Antigravity erstellt 2–3 konkrete, farbneutrale Gestaltungsvarianten für die sekundäre Verlaufs-Leiste (Desktop `≥ 900 px` & Kompakt `< 900 px`) sowie das schwebende Protokoll-Popover.
2. **Planung (`/plan`) & Implementierung:** Nach Freigabe Bau von `src/types/history.ts`, `src/engine/historyStack.ts` (+ umfassender Vitest-Suite), Anbindung an `CompanionView` / `App.tsx`, Tastenkürzel, Zeit-/Drag-Bündelung sowie der UI-Komponenten.
3. **Verifikation & Browser-Review:** `npm test`, `npm run typecheck`, `npm run build` sowie `browser-ui-review` auf `localhost` (Desktop `1440 × 900 px` & Kompakt `480 × 900 px`) mit Screenshots aller Zustände.
4. **Lightroom-Praxis-Check & gezielter UI/UX-Feinschliff:** Erst danach sammeln und polieren wir auf Basis der echten v2.1-App eventuelle weitere UI/UX-Details und taggen den Release `v2.1`.
