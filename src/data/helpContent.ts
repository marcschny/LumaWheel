export type HelpTopicId =
  | 'colorModel'
  | 'refinement'
  | 'ratio603010'
  | 'rgbCurves'
  | 'calibration';

export interface HelpContentEntry {
  id: HelpTopicId;
  title: string;
  body: string;
  practiceNote: string;
}

/**
 * Zentrale Inhalte ausschliesslich für die anspruchsvollen Fachkonzepte aus KONZEPT.md (Abschnitt 2.4).
 * Phase 1 deckt die 5 hier relevanten Konzepte ab (Vektorskop & Weissabgleich folgen in Phase 2).
 */
export const HELP_CONTENT: Record<HelpTopicId, HelpContentEntry> = {
  colorModel: {
    id: 'colorModel',
    title: 'Künstlerisch (RYB) vs. Technisch (RGB)',
    body: 'Im Modus «Künstlerisch (RYB)» werden Harmonien nach klassischer Mal- und Wahrnehmungstheorie berechnet – gegenüber von Blau (ca. 225°–240°) liegt daher warmes, cinematisches Orange (ca. 28°–38°) statt reinem Gelb (60°). «Technisch (RGB)» rechnet direkt mit geometrischen Winkeln auf dem RGB/HSL-Rad.',
    practiceNote:
      'In beiden Modi gibt LumaWheel immer exakte Lightroom-HSL-Gradzahlen (0°–360°) zur direkten 1:1-Eingabe aus.',
  },
  refinement: {
    id: 'refinement',
    title: 'Abgleich (Balance) vs. Überblendung (Blending)',
    body: '«Abgleich» verschiebt das Gewicht zwischen Tiefen und Lichtern: Negative Werte dehnen die Tiefen-Tönung weiter in die Mitteltöne aus, positive Werte geben den Lichtern mehr Raum. «Überblendung» steuert, wie weich die drei Zonen ineinanderfliessen.',
    practiceNote:
      'Hohe Überblendung (65–85) wirkt organisch und subtil; niedrige Werte (25–45) trennen Tiefen und Lichter klarer voneinander.',
  },
  ratio603010: {
    id: 'ratio603010',
    title: 'Optionale 60–30–10-Rollenverteilung',
    body: 'Eine bewährte Gestaltungsregel gegen überladene Farben: ca. 60 % dominante Grundstimmung, 30 % tragende Gegen- oder Nachbarfarbe und 10 % gezielter Akzent (oder neutral gehalten).',
    practiceNote:
      'Nur eine optionale Orientierungshilfe – LumaWheel setzt bewusst keine starren Sättigungsgrenzen.',
  },
  rgbCurves: {
    id: 'rgbCurves',
    title: 'Gegenfarben-Prinzip der RGB-Gradationskurven',
    body: 'Jeder Farbkanal besitzt auf der Gradationskurve eine direkte Gegenfarbe: Anheben verstärkt den Kanal, Absenken erzeugt die Komplementärfarbe (Rot ↔ Cyan, Grün ↔ Magenta, Blau ↔ Gelb).',
    practiceNote:
      'Sanfte S- oder Endpunkt-Bewegungen in den Tiefen und Lichtern veredeln das Color Grading besonders fein.',
  },
  calibration: {
    id: 'calibration',
    title: 'Kalibrierung vs. Farbmischer (HSL)',
    body: 'Der Farbmischer (HSL) verändert nur einzelne ausgewählte Farbbereiche. Die Kalibrierung (Primärwerte Rot, Grün, Blau) verschiebt hingegen die zugrundeliegende RGB-Mischung im gesamten Bild global und sehr organisch.',
    practiceNote:
      'Die Kalibrierung eignet sich als sanftes Fundament vor dem Color Grading – nicht jedes Motiv profitiert davon.',
  },
};
