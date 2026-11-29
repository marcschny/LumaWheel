---
name: ux-proposal
description: >-
  Kreativer UI/UX-Sparring-Workflow für LumaWheel. Vor dem Bau jeder neuen Ansicht,
  Layout-Struktur oder grösseren interaktiven Komponente aktivieren, um mindestens
  2–3 moderne, farbneutrale Design- und UX-Varianten auszuarbeiten und vor der
  Implementierung die Freigabe des Nutzers einzuholen.
---

# UI/UX-Sparring-Workflow (`ux-proposal`)

Nutze diesen Skill **zwingend vor jedem Code**, sobald eine neue Ansicht, eine Layout-Struktur oder eine grössere interaktive Komponente entworfen oder wesentlich umgebaut wird.

## Schritte

1. **Kontext & Lightroom-Zweitmonitor-Workflow analysieren**
   - Prüfe die Anforderungen für die betreffende Komponente in `KONZEPT.md`.
   - Berücksichtige beide Ziel-Ansichten für den Einsatz neben Adobe Lightroom Classic:
     - **Kompakt-Modus (`< 900 px`):** Schmales Hilfsfenster, vertikaler Lesefluss ohne horizontales Scrollen, minimaler Platzverlust.
     - **Vollbild-/Desktop-Modus (`≥ 900 px`):** Ruhiges 2-Spalten-Dashboard, alle Kernwerte auf einen Blick ablesbar.
   - Prüfe die strikte Einhaltung der Lightroom-Farbneutralität (`.agents/rules/lightroom-ergonomics.md`: `#1E1E1E` bis `#E0E0E0`, kein `#FFFFFF`, keine gesättigten UI-Akzente, exakte deutsche Lightroom-Begriffe).

2. **2 bis 3 klar unterscheidbare Design- & UX-Varianten ausarbeiten**
   - Erstelle mindestens **2** (bei grösseren Ansichten idealerweise **3**) eigenständige, moderne und ergonomische Varianten – keine rein kosmetischen Mikro-Abwandlungen, sondern echte konzeptionelle Alternativen (z. B. hinsichtlich Informationshierarchie, Bedienfluss, Bedienelement-Platzierung oder Kompakt-Verhalten).
   - Beschreibe jede Variante prägnant in Schweizer Rechtschreibung mit:
     - **Grundidee & visuelle Struktur** (kurze ASCII-Skizze oder klare Bereichs-Aufteilung für Desktop `≥ 900 px` und Kompakt `< 900 px`)
     - **Interaktionskonzept** (konkrete Bedienung: Klicks, Drag, Mausrad, Toggles, Einklappverhalten, visuelle Rückmeldung)
     - **Vorteile & Nachteile** (ehrlich und praxisbezogen für den Workflow neben Lightroom)

3. **Eigene Empfehlung aussprechen**
   - Benenne klar, welche Variante (oder gezielte Kombination) aus Ergonomie- und Wartbarkeitssicht empfohlen wird, und begründe kurz warum.

4. **Expliziter Stopp & Freigabe abwarten**
   - Beende den Zug nach der Präsentation der Vorschläge.
   - **Schreibe noch keinen Komponenten- oder Layout-Code**, bevor der Nutzer eine Variante gewählt oder kombiniert und explizit freigegeben hat.
