import { describe, expect, it } from 'vitest';
import { formatSliderRange, formatSliderValue } from '../sliderFormat';

describe('sliderFormat – intuitive Lightroom-Spannen-Formatierung', () => {
  it('formatiert rein negative Spannen von 0 weg (milder → stärker)', () => {
    expect(formatSliderRange({ min: -20, max: -10 })).toBe('-10 bis -20');
    expect(formatSliderRange({ min: -35, max: -15 })).toBe('-15 bis -35');
    expect(formatSliderRange({ min: -50, max: -5 }, { signed: false })).toBe(
      '-5 bis -50'
    );
  });

  it('formatiert rein positive Spannen unverändert mit oder ohne +-Vorzeichen', () => {
    expect(formatSliderRange({ min: 15, max: 25 })).toBe('+15 bis +25');
    expect(formatSliderRange({ min: 65, max: 80 }, { signed: false })).toBe(
      '65 bis 80'
    );
    expect(formatSliderRange({ min: 0, max: 15 })).toBe('0 bis +15');
    expect(formatSliderRange({ min: 0, max: 15 }, { signed: false })).toBe(
      '0 bis 15'
    );
  });

  it('formatiert gemischte negativ/positive Spannen unverändert min → max', () => {
    expect(formatSliderRange({ min: -20, max: 15 })).toBe('-20 bis +15');
    expect(formatSliderRange({ min: -10, max: 0 })).toBe('-10 bis 0');
    expect(formatSliderRange({ min: -20, max: 15 }, { signed: false })).toBe(
      '-20 bis 15'
    );
  });

  it('gibt bei identischen Werten (min === max) den Einzelwert aus', () => {
    expect(formatSliderRange({ min: -15, max: -15 })).toBe('-15');
    expect(formatSliderRange({ min: 10, max: 10 })).toBe('+10');
    expect(formatSliderRange({ min: 50, max: 50 }, { signed: false })).toBe(
      '50'
    );
    expect(formatSliderRange({ min: 0, max: 0 })).toBe('0');
  });

  it('unterstützt benutzerdefinierte Trennzeichen und Einzelwert-Formatierung', () => {
    expect(
      formatSliderRange({ min: -30, max: -10 }, { separator: '..' })
    ).toBe('-10..-30');
    expect(formatSliderValue(20, true)).toBe('+20');
    expect(formatSliderValue(20, false)).toBe('20');
    expect(formatSliderValue(-20, true)).toBe('-20');
    expect(formatSliderValue(0, true)).toBe('0');
  });
});
