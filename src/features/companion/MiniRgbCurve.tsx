import type { CurvePoint, RgbCurveGuidance } from '../../types/recipe';

interface MiniRgbCurveProps {
  curves: RgbCurveGuidance;
  width?: number;
  height?: number;
}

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

export function MiniRgbCurve({
  curves,
  width = 148,
  height = 104,
}: MiniRgbCurveProps) {
  const pad = 8;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const rPath = buildSmoothCurvePath(curves.r, width, height, pad);
  const gPath = buildSmoothCurvePath(curves.g, width, height, pad);
  const bPath = buildSmoothCurvePath(curves.b, width, height, pad);

  return (
    <div className="shrink-0">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block rounded-md border border-[#3A3A3A] bg-[#1E1E1E]"
        role="img"
        aria-label="Vorschau der RGB-Gradationskurven für Rot, Grün und Blau"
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

        {/* R, G, B Kanalkurven (fachliche Visualisierung) */}
        <path
          d={rPath}
          fill="none"
          stroke="#D66B6B"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <path
          d={gPath}
          fill="none"
          stroke="#6DB87C"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <path
          d={bPath}
          fill="none"
          stroke="#6E9ED8"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </svg>

      <div className="mt-1.5 flex items-center justify-center gap-3 text-[10px] text-[#9A9A9A]">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D66B6B]" />
          Rot
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#6DB87C]" />
          Grün
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#6E9ED8]" />
          Blau
        </span>
      </div>
    </div>
  );
}
