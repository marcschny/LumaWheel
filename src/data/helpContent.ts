export type HelpTopicId =
  | 'colorModel'
  | 'refinement'
  | 'ratio603010'
  | 'vectorscope'
  | 'whiteBalance'
  | 'rgbCurves'
  | 'calibration'
  | 'hslAnalysis';

export interface HelpContentEntry {
  id: HelpTopicId;
  title: string;
  body: string;
  practiceNote: string;
}

/**
 * Zentrale Inhalte ausschliesslich für die 7 anspruchsvollen Fachkonzepte aus KONZEPT.md (Abschnitt 2.4).
 */
export const HELP_CONTENT: Record<HelpTopicId, HelpContentEntry> = {
  colorModel: {
    id: 'colorModel',
    title: 'Künstlerisch (RYB) vs. Technisch (RGB)',
    body: 'Im Modus «Künstlerisch (RYB)» werden Harmonien nach klassischer Mal- und Wahrnehmungstheorie berechnet – gegenüber von Blau (ca. 225°–240°) liegt daher warmes, cinematisches Orange (ca. 28°–38°) statt reinem Gelb (60°). «Technisch (RGB)» rechnet direkt mit geometrischen Winkeln auf dem RGB/HSL-Rad.',
    practiceNote:
      'In beiden Modi gibt LumaWheel immer exakte Lightroom-HSL-Gradzahlen (0°–360°, 0° Rot bei 3 Uhr gegen den Uhrzeigersinn) zur direkten 1:1-Eingabe aus.',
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
  vectorscope: {
    id: 'vectorscope',
    title: 'Vektorskop-Deutung (Winkel & Radius)',
    body: 'Jeder Punkt im Vektorskop steht für Pixel deines Fotos: Der Winkel entspricht 1:1 dem Lightroom-Farbton (0°–360°), der Abstand vom Mittelpunkt zeigt die Sättigung. Die feinen Fadenkreuze markieren die Farbschwerpunkte von Tiefen, Mitteltönen und Lichtern.',
    practiceNote:
      'Mit dem Zonen-Filter (T / M / L) erkennst du sofort, ob Tiefen und Lichter sauber getrennt sind oder sich unerwünscht überlagern.',
  },
  whiteBalance: {
    id: 'whiteBalance',
    title: 'Virtuelle Weissabgleich-Neutralisierung',
    body: 'Die virtuelle Korrektur berechnet auf linearisierten RGB-Kanälen (mit Ausreisser-Dämpfung für bunte Einzelobjekte) eine rechnerische Neutralisierung im Arbeitsspeicher – so richten sich Vektorskop und Harmonie-Vorschläge sofort am korrigierten Bild aus.',
    practiceNote:
      'Grenzen bei 8-Bit-Bildern: Screenshots oder JPGs besitzen deutlich weniger Reserven als 14-Bit-RAWs. Führe den finalen Weissabgleich (Temperatur & Tonung) immer direkt an der RAW-Datei in Lightroom aus.',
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
  hslAnalysis: {
    id: 'hslAnalysis',
    title: '8-Kanal-HSL-Analyse & Empfindlichkeit',
    body: 'LumaWheel misst alle 8 Lightroom-Farbkanäle deines Fotos und prüft, welche relevanten Farbbereiche ausserhalb der aktiven Harmonie-Korridore liegen oder zu stark dominieren. Es werden ausschliesslich wirklich betroffene Kanäle mit kalibrierten Orientierungs-Spannen gezeigt.',
    practiceNote:
      'Automatischer Schutz: Stark vertretene warme Mitteltöne (Rot/Orange) sowie helle Blau-/Aquamarin-Verläufe werden automatisch behutsamer dosiert, um natürliche Übergänge ohne Tonwertabrisse zu bewahren.',
  },
};
