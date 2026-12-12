import { useId } from 'react';
import { CURVE_ANCHOR_XS } from '../../../engine/rgbCurves';
import type { CurveAnchorIndex, CurveGradientSample } from '../../../types/studio';

interface GrayscaleGradientStripProps {
  gradientSamples: readonly CurveGradientSample[];
  activeAnchorIndex: CurveAnchorIndex | null;
  /** Exakt identische SVG-Breite & horizontales Padding wie CurveEditorCard */
  svgWidth: number;
  padX: number;
}

const STRIP_SVG_HEIGHT = 56;
const REF_Y = 2;
const REF_H = 6;
const LIVE_Y = 9;
const LIVE_H = 30;
const LABEL_Y = 52;

const ZONE_TICKS: ReadonlyArray<{ x: number; label: string; anchor: 'start' | 'middle' | 'end' }> = [
  { x: 0, label: '0 % Schwarz', anchor: 'start' },
  { x: 0.25, label: 'Tiefen', anchor: 'middle' },
  { x: 0.5, label: 'Mitteltöne', anchor: 'middle' },
  { x: 0.75, label: 'Lichter', anchor: 'middle' },
  { x: 1, label: '100 % Weiss', anchor: 'end' },
];

export function GrayscaleGradientStrip({
  gradientSamples,
  activeAnchorIndex,
  svgWidth,
  padX,
}: GrayscaleGradientStripProps) {
  const uid = useId().replace(/:/g, '');
  const neutralGradId = `neutral-grad-${uid}`;
  const liveGradId = `live-grad-${uid}`;
  const clipId = `strip-clip-${uid}`;

  const innerW = svgWidth - padX * 2;
  const activeGuideX =
    activeAnchorIndex !== null
      ? padX + CURVE_ANCHOR_XS[activeAnchorIndex] * innerW
      : null;

  return (
    <div className="mt-1">
      <div className="mb-1 flex items-center justify-between px-1 text-[10px] text-[#9A9A9A]">
        <span>Grauverlauf · Oben Neutral-Referenz, unten Live-Wirkung</span>
        <span>0 % → 100 %</span>
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${STRIP_SVG_HEIGHT}`}
        className="block w-full select-none"
        role="img"
        aria-label="Live-Grauverlauf von 0 Prozent Schwarz bis 100 Prozent Weiss mit Neutralgrau-Referenzstreifen"
      >
        <defs>
          <linearGradient id={neutralGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#000000" />
            <stop offset="50%" stopColor="#808080" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>

          <linearGradient id={liveGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            {gradientSamples.map((sample, idx) => (
              <stop
                key={idx}
                offset={`${(sample.t * 100).toFixed(2)}%`}
                stopColor={sample.gradedHex}
              />
            ))}
          </linearGradient>

          <clipPath id={clipId}>
            <rect
              x={padX}
              y={REF_Y}
              width={innerW}
              height={REF_H + 1 + LIVE_H}
              rx={4}
            />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {/* 6-px-Neutralgrau-Referenzstreifen direkt über dem Live-Verlauf */}
          <rect
            x={padX}
            y={REF_Y}
            width={innerW}
            height={REF_H}
            fill={`url(#${neutralGradId})`}
          />
          {/* 1-px-Trennlinie */}
          <rect
            x={padX}
            y={REF_Y + REF_H}
            width={innerW}
            height={1}
            fill="#1E1E1E"
          />
          {/* Live eingefärbter Grauverlauf */}
          <rect
            x={padX}
            y={LIVE_Y}
            width={innerW}
            height={LIVE_H}
            fill={`url(#${liveGradId})`}
          />
        </g>

        {/* Feiner Aussenrahmen */}
        <rect
          x={padX}
          y={REF_Y}
          width={innerW}
          height={REF_H + 1 + LIVE_H}
          rx={4}
          fill="none"
          stroke="#3A3A3A"
          strokeWidth={1}
        />

        {/* Dezente Zonen-Markierungen bei 25 %, 50 %, 75 % */}
        {[0.25, 0.5, 0.75].map((pos) => {
          const x = padX + pos * innerW;
          return (
            <line
              key={pos}
              x1={x}
              y1={LIVE_Y + LIVE_H - 4}
              x2={x}
              y2={LIVE_Y + LIVE_H}
              stroke="#1E1E1E"
              strokeOpacity={0.7}
              strokeWidth={1}
            />
          );
        })}

        {/* Synchrone vertikale Zonen-Hilfslinie beim Ziehen / Fokussieren */}
        {activeGuideX !== null && (
          <line
            x1={activeGuideX}
            y1={0}
            x2={activeGuideX}
            y2={LIVE_Y + LIVE_H + 2}
            stroke="#E0E0E0"
            strokeOpacity={0.85}
            strokeWidth={1.2}
            strokeDasharray="2 2"
          />
        )}

        {/* X-Achsen-Beschriftung */}
        {ZONE_TICKS.map((tick) => (
          <text
            key={tick.x}
            x={padX + tick.x * innerW}
            y={LABEL_Y}
            textAnchor={tick.anchor}
            fill="#9A9A9A"
            fontSize="9.5"
          >
            {tick.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
