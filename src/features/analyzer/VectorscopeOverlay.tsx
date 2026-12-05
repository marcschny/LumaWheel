import { useEffect, useRef } from 'react';
import type {
  VectorscopeBin,
  VectorscopeFilter,
  VectorscopeIntensity,
} from '../../types/analyzer';

interface VectorscopeOverlayProps {
  bins: readonly VectorscopeBin[];
  intensity: VectorscopeIntensity;
  filter: VectorscopeFilter;
  /** Exakte SVG-Koordinaten aus ColorWheel.tsx für 1:1 Deckungsgleichheit */
  svgSize: number;
  center: number;
  wheelRadius: number;
}

/**
 * Rendert die polare Pixelwolke des Fotos als Retina-<canvas> exakt deckungsgleich
 * zum SVG Color Wheel:
 * - Koordinatensystem 1:1 zu ColorWheel: 0° Rot bei 3 Uhr, gegen den Uhrzeigersinn (CCW)
 * - x = center + (saturation * wheelRadius) * cos(rad)
 * - y = center - (saturation * wheelRadius) * sin(rad)
 */
export function VectorscopeOverlay({
  bins,
  intensity,
  filter,
  svgSize,
  center,
  wheelRadius,
}: VectorscopeOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.max(
      2,
      Math.min(3, typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2)
    );
    const backingSize = Math.round(svgSize * dpr);

    if (canvas.width !== backingSize || canvas.height !== backingSize) {
      canvas.width = backingSize;
      canvas.height = backingSize;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, svgSize, svgSize);

    if (intensity === 'off' || bins.length === 0) {
      return;
    }

    ctx.save();
    // Strikt auf die innere Radfläche begrenzen
    ctx.beginPath();
    ctx.arc(center, center, wheelRadius - 1, 0, Math.PI * 2);
    ctx.clip();

    const isFocus = intensity === 'focus';
    const baseAlpha = isFocus ? 0.88 : 0.56;
    const minRadius = isFocus ? 1.8 : 1.4;
    const maxRadius = isFocus ? 5.6 : 4.2;

    // Sortiert schwächere Bins zuerst, damit dichte Cluster sauber oben liegen
    const sorted = [...bins].sort((a, b) => {
      const wa =
        filter === 'all' ? a.normalizedWeight : a.zoneNormalized[filter];
      const wb =
        filter === 'all' ? b.normalizedWeight : b.zoneNormalized[filter];
      return wa - wb;
    });

    for (const bin of sorted) {
      const weight =
        filter === 'all' ? bin.normalizedWeight : bin.zoneNormalized[filter];

      if (weight <= 0.04) continue;

      const rad = (bin.hue * Math.PI) / 180;
      const dist = bin.saturation * (wheelRadius - 4);
      const x = center + dist * Math.cos(rad);
      const y = center - dist * Math.sin(rad);

      const dotRadius = minRadius + weight * (maxRadius - minRadius);
      const alpha = Math.min(0.95, (0.2 + weight * 0.8) * baseAlpha);

      // Sanfter äusserer Schein für dichte Pixel-Cluster
      if (weight > 0.35) {
        ctx.beginPath();
        ctx.arc(x, y, dotRadius * 1.55, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${bin.r}, ${bin.g}, ${bin.b}, ${(alpha * 0.24).toFixed(3)})`;
        ctx.fill();
      }

      // Kernpunkt in gemittelter Pixelfarbe
      ctx.beginPath();
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${bin.r}, ${bin.g}, ${bin.b}, ${alpha.toFixed(3)})`;
      ctx.fill();

      // Dezenter heller Kern bei sehr hoher Dichte (kein reines #FFFFFF, max. #E0E0E0)
      if (isFocus && weight > 0.72) {
        ctx.beginPath();
        ctx.arc(x, y, dotRadius * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 224, 224, ${(alpha * 0.45).toFixed(3)})`;
        ctx.fill();
      }
    }

    ctx.restore();
  }, [bins, intensity, filter, svgSize, center, wheelRadius]);

  if (intensity === 'off') {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
