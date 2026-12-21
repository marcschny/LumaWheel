import type { SliderRange } from '../types/color';

export interface FormatSliderRangeOptions {
  /** Ob positive Werte ein führendes '+' erhalten (Standard: true; z. B. false für Überblendung) */
  signed?: boolean;
  /** Trennzeichen zwischen Start- und Endwert (Standard: ' bis ') */
  separator?: string;
}

/**
 * Formatiert einen einzelnen Lightroom-Reglerwert optional mit '+'-Vorzeichen für positive Werte.
 */
export function formatSliderValue(value: number, signed = true): string {
  if (signed && value > 0) {
    return `+${value}`;
  }
  return String(value);
}

/**
 * Formatiert eine kalibrierte Lightroom-Reglerspanne (SliderRange mit min <= max)
 * in intuitiver Lightroom-Reglerrichtung:
 * - Rein negativ (min < 0 && max < 0): von 0 weg, also milder → stärker (z. B. "-10 bis -20")
 * - Rein positiv (min > 0 && max > 0): von 0 weg, also milder → stärker (z. B. "+15 bis +25" bzw. "65 bis 80")
 * - Gemischt (min < 0 && max >= 0): unverändert min → max (z. B. "-20 bis +15")
 * - Identische Werte (min === max): Einzelwert (z. B. "-15" / "+10")
 */
export function formatSliderRange(
  range: SliderRange,
  options?: FormatSliderRangeOptions
): string {
  const signed = options?.signed ?? true;
  const separator = options?.separator ?? ' bis ';
  const { min, max } = range;

  if (min === max) {
    return formatSliderValue(min, signed);
  }

  if (min < 0 && max < 0) {
    return `${formatSliderValue(max, signed)}${separator}${formatSliderValue(min, signed)}`;
  }

  return `${formatSliderValue(min, signed)}${separator}${formatSliderValue(max, signed)}`;
}
