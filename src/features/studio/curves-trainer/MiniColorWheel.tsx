import { useMemo } from 'react';
import { hslToHex, normalizeHue } from '../../../engine/colorSpaces';
import {
  WHEEL_ZONES,
  WHEEL_ZONE_SHORT,
  type WheelZone,
} from '../../../types/color';
import type { CurveZoneEffect } from '../../../types/studio';

interface MiniColorWheelProps {
  zones: Record<WheelZone, CurveZoneEffect>;
}

const SVG_SIZE = 164;
const CENTER = SVG_SIZE / 2; // 82
const WHEEL_RADIUS = 58;
const LABEL_RADIUS = 71;

/**
 * Lightroom-Classic-Koordinaten: 0° Rot bei 3 Uhr, gegen den Uhrzeigersinn
 * (1:1 konsistent mit ColorWheel.tsx im Begleiter).
 */
function degToPoint(deg: number, radius: number): { x: number; y: number } {
  const rad = (normalizeHue(deg) * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER - radius * Math.sin(rad),
  };
}

const CARDINAL_HUES = [0, 60, 120, 180, 240, 300] as const;

/**
 * Sanfter Ruhe-Versatz nahe des neutralen Zentrums, damit sich neutrale Marker
 * nicht vollständig verdecken.
 */
const NEUTRAL_OFFSET: Record<WheelZone, { dx: number; dy: number }> = {
  shadows: { dx: -7, dy: 4 },
  midtones: { dx: 0, dy: -7 },
  highlights: { dx: 7, dy: 4 },
};

export function MiniColorWheel({ zones }: MiniColorWheelProps) {
  const wheelSectors = useMemo(() => {
    const count = 90;
    const step = 360 / count;
    const overlap = 0.6;
    const sectors: Array<{ d: string; fill: string; key: number }> = [];

    for (let i = 0; i < count; i++) {
      const startDeg = i * step;
      const endDeg = startDeg + step + overlap;
      const midDeg = startDeg + step * 0.5;
      const p1 = degToPoint(startDeg, WHEEL_RADIUS);
      const p2 = degToPoint(endDeg, WHEEL_RADIUS);
      const d = `M ${CENTER} ${CENTER} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
      // Gedämpfte Spektralfarbe für entspanntes Arbeiten ohne Simultankontrast
      sectors.push({
        key: i,
        d,
        fill: hslToHex(midDeg, 62, 46),
      });
    }
    return sectors;
  }, []);

  return (
    <div className="flex shrink-0 flex-col items-center">
      <svg
        width={SVG_SIZE}
        height={SVG_SIZE}
        viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
        className="block select-none"
        role="img"
        aria-label="Gekoppeltes Mini-Color-Wheel für Tiefen, Mitteltöne und Lichter"
      >
        <defs>
          <radialGradient id="mini-wheel-core-fade" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1E1E1E" stopOpacity="0.96" />
            <stop offset="46%" stopColor="#1E1E1E" stopOpacity="0.72" />
            <stop offset="82%" stopColor="#1E1E1E" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#1E1E1E" stopOpacity="0.16" />
          </radialGradient>
        </defs>

        {/* Gedämpftes Spektralrad */}
        <g>
          {wheelSectors.map((sector) => (
            <path key={sector.key} d={sector.d} fill={sector.fill} />
          ))}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={WHEEL_RADIUS}
            fill="url(#mini-wheel-core-fade)"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={WHEEL_RADIUS}
            fill="none"
            stroke="#3A3A3A"
            strokeWidth={1.2}
          />
        </g>

        {/* Konzentrische Sättigungs-Hilfsringe & Fadenkreuz */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={WHEEL_RADIUS * 0.36}
          fill="none"
          stroke="#3A3A3A"
          strokeOpacity={0.65}
          strokeWidth={0.8}
          strokeDasharray="2 2"
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={WHEEL_RADIUS * 0.68}
          fill="none"
          stroke="#3A3A3A"
          strokeOpacity={0.65}
          strokeWidth={0.8}
          strokeDasharray="2 2"
        />
        <line
          x1={CENTER - WHEEL_RADIUS}
          y1={CENTER}
          x2={CENTER + WHEEL_RADIUS}
          y2={CENTER}
          stroke="#3A3A3A"
          strokeOpacity={0.5}
          strokeWidth={0.75}
        />
        <line
          x1={CENTER}
          y1={CENTER - WHEEL_RADIUS}
          x2={CENTER}
          y2={CENTER + WHEEL_RADIUS}
          stroke="#3A3A3A"
          strokeOpacity={0.5}
          strokeWidth={0.75}
        />

        {/* Lightroom-Gradskala aussen */}
        {CARDINAL_HUES.map((deg) => {
          const pt = degToPoint(deg, LABEL_RADIUS);
          return (
            <text
              key={deg}
              x={pt.x}
              y={pt.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#9A9A9A"
              fontSize="8.5"
            >
              {deg}°
            </text>
          );
        })}

        {/* Neutrales Zentrum */}
        <circle cx={CENTER} cy={CENTER} r={2.2} fill="#9A9A9A" fillOpacity={0.65} />

        {/* Zonen-Marker (Tiefen, Mitteltöne, Lichter) */}
        {WHEEL_ZONES.map((zone) => {
          const effect = zones[zone];
          const isTinted = effect.hue !== null && effect.strength > 0;
          const pos = isTinted
            ? degToPoint(
                effect.hue!,
                11 + Math.pow(effect.strength, 0.72) * (WHEEL_RADIUS - 17)
              )
            : {
                x: CENTER + NEUTRAL_OFFSET[zone].dx,
                y: CENTER + NEUTRAL_OFFSET[zone].dy,
              };

          return (
            <g key={zone}>
              {isTinted && (
                <line
                  x1={CENTER}
                  y1={CENTER}
                  x2={pos.x}
                  y2={pos.y}
                  stroke="#E0E0E0"
                  strokeOpacity={0.55}
                  strokeWidth={1.1}
                />
              )}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isTinted ? 9 : 7.5}
                fill="#1E1E1E"
                stroke={isTinted ? effect.swatchHex : '#3A3A3A'}
                strokeWidth={isTinted ? 2.2 : 1.2}
              />
              <text
                x={pos.x}
                y={pos.y + 0.4}
                textAnchor="middle"
                dominantBaseline="central"
                fill={isTinted ? '#E0E0E0' : '#9A9A9A'}
                fontSize={isTinted ? '8.5' : '7.5'}
                fontWeight={isTinted ? 700 : 500}
              >
                {WHEEL_ZONE_SHORT[zone]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-1 flex items-center gap-2.5 text-[10px] text-[#9A9A9A]">
        <span>T Tiefen</span>
        <span>·</span>
        <span>M Mitten</span>
        <span>·</span>
        <span>L Lichter</span>
      </div>
    </div>
  );
}
