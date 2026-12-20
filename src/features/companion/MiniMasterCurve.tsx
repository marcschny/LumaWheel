import type { LuminanceHistogram } from '../../types/analyzer';
import type {
  CurvePoint,
  MasterCurveGuidance,
  MasterCurveStatus,
} from '../../types/recipe';

interface MiniMasterCurveProps {
  guidance: MasterCurveGuidance;
  histogram?: LuminanceHistogram;
  width?: number;
  height?: number;
  showStatusBadge?: boolean;
}

export const MASTER_CURVE_STATUS_LABELS: Record<MasterCurveStatus, string> = {
  balanced: 'Ausgewogen',
  'lift-blacks': 'Tiefen anheben',
  'gentle-contrast': 'Sanfte S-Kurve',
  'lift-midtones': 'Mitten öffnen',
  'soften-highlights': 'Lichter abrunden',
  'anchor-shadows': 'Tiefen verankern',
};

/**
 * Konvertiert normierte Kontrollpunkte [0,1] in einen sanften Catmull-Rom-SVG-Pfad.
 */
function buildSmoothCurvePath(
  points: readonly CurvePoint[],
  w: number,
  h: number,
  pad: number
): string {
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const mapped = points.map((p) => ({
    x: pad + p.x * innerW,
    y: pad + (1 - p.y) * innerH,
  }));

  if (mapped.length < 2) return '';

  let d = `M ${mapped[0]!.x.toFixed(2)} ${mapped[0]!.y.toFixed(2)}`;
  for (let i = 0; i < mapped.length - 1; i++) {
    const p0 = mapped[Math.max(0, i - 1)]!;
    const p1 = mapped[i]!;
    const p2 = mapped[i + 1]!;
    const p3 = mapped[Math.min(mapped.length - 1, i + 2)]!;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.max(pad, Math.min(h - pad, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.max(pad, Math.min(h - pad, p2.y - (p3.y - p1.y) / 6));

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Baut eine ruhige SVG-Silhouette aus den 32 normierten Rec.-709-Luminanz-Bins.
 */
function buildHistogramPaths(
  bins: readonly number[],
  w: number,
  h: number,
  pad: number
): { areaPath: string; topPath: string } | null {
  if (bins.length < 2) return null;
  const maxVal = Math.max(...bins);
  if (maxVal <= 0) return null;

  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const maxBarH = innerH * 0.78;
  const baseY = h - pad;

  const coords = bins.map((val, idx) => {
    const t = idx / (bins.length - 1);
    const x = pad + t * innerW;
    // Sanfte Wurzel-Kompression verhindert, dass ein einzelner Peak den Rest flachdrückt
    const norm = Math.sqrt(Math.max(0, val) / maxVal);
    const y = baseY - norm * maxBarH;
    return { x, y };
  });

  const topSegments = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ');
  const areaPath = `${topSegments} L ${(pad + innerW).toFixed(2)} ${baseY.toFixed(2)} L ${pad.toFixed(2)} ${baseY.toFixed(2)} Z`;

  return { areaPath, topPath: topSegments };
}

export function MiniMasterCurve({
  guidance,
  histogram,
  width = 176,
  height = 176,
  showStatusBadge = true,
}: MiniMasterCurveProps) {
  const pad = 10;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const curvePath = buildSmoothCurvePath(guidance.points, width, height, pad);
  const histo = histogram ? buildHistogramPaths(histogram.bins, width, height, pad) : null;
  const shiftedPoints = guidance.points.filter((p) => Math.abs(p.y - p.x) > 0.004);
  const statusLabel = MASTER_CURVE_STATUS_LABELS[guidance.status];

  // Hauchfeine Differenz-Fläche zwischen gestrichelter Diagonale und Masterkurve
  const diffAreaPath =
    shiftedPoints.length > 0 && curvePath
      ? `${curvePath} L ${(width - pad).toFixed(2)} ${pad.toFixed(2)} L ${pad.toFixed(2)} ${(height - pad).toFixed(2)} Z`
      : null;

  return (
    <div className="w-fit shrink-0">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block rounded-md border border-[#3A3A3A] bg-[#1E1E1E]"
        role="img"
        aria-label={`RGB-Masterkurve: ${statusLabel}`}
      >
        {/* 4x4 Hilfsgitter */}
        {[0.25, 0.5, 0.75].map((step) => (
          <g key={step}>
            <line
              x1={pad + step * innerW}
              y1={pad}
              x2={pad + step * innerW}
              y2={height - pad}
              stroke="#3A3A3A"
              strokeWidth="0.7"
              strokeOpacity="0.65"
            />
            <line
              x1={pad}
              y1={pad + step * innerH}
              x2={width - pad}
              y2={pad + step * innerH}
              stroke="#3A3A3A"
              strokeWidth="0.7"
              strokeOpacity="0.65"
            />
          </g>
        ))}

        {/* Hauchfeine Rec.-709-Histogramm-Silhouette im Hintergrund */}
        {histo && (
          <g className="pointer-events-none">
            <path d={histo.areaPath} fill="#9A9A9A" fillOpacity="0.17" />
            <path
              d={histo.topPath}
              fill="none"
              stroke="#9A9A9A"
              strokeOpacity="0.32"
              strokeWidth="0.8"
            />
          </g>
        )}

        {/* Neutrale Diagonale */}
        <line
          x1={pad}
          y1={height - pad}
          x2={width - pad}
          y2={pad}
          stroke="#9A9A9A"
          strokeOpacity="0.35"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Hauchfeine neutrale Differenz-Fläche zwischen Diagonale und Masterkurve */}
        {diffAreaPath && (
          <path
            d={diffAreaPath}
            fill="#E0E0E0"
            fillOpacity="0.11"
            className="pointer-events-none"
          />
        )}

        {/* Monochrome RGB-Masterkurve */}
        <path
          d={curvePath}
          fill="none"
          stroke="#E0E0E0"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Kontrollpunkte an verschobenen Stützstellen klar hervorheben */}
        {shiftedPoints.map((pt, idx) => (
          <circle
            key={idx}
            cx={pad + pt.x * innerW}
            cy={pad + (1 - pt.y) * innerH}
            r={3}
            fill="#1E1E1E"
            stroke="#E0E0E0"
            strokeWidth="1.6"
          />
        ))}
      </svg>

      {showStatusBadge && (
        <div className="mt-1.5 text-center text-[11px] font-medium text-[#E0E0E0]">
          {statusLabel}
        </div>
      )}
    </div>
  );
}
