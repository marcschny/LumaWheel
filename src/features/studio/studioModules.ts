import type { StudioModuleDefinition } from '../../types/studio';

/**
 * Deklarative Modul-Registry für das Lern-Studio.
 * Weitere Lern-Module lassen sich hier künftig ohne Container-Umbau ergänzen.
 */
export const STUDIO_MODULES: readonly StudioModuleDefinition[] = [
  {
    id: 'curves-trainer',
    title: 'RGB-Gradationskurven-Trainer',
    shortTitle: 'RGB-Kurven',
    subtitle:
      'Gegenfarben, Helligkeitszonen und fotografische Kurvenformen interaktiv verstehen',
  },
] as const;
