import { useCallback, useMemo, useRef, useState } from 'react';
import { Lock, RefreshCw, RotateCcw, Unlock } from 'lucide-react';
import { InfoPopover } from '../../components/InfoPopover';
import { SegmentedControl } from '../../components/SegmentedControl';
import {
  hslToHex,
  normalizeHue,
  shortestAngleDelta,
} from '../../engine/colorSpaces';
import { getWheelDeviation, hasAnyDeviation } from '../../engine/harmonies';
import type {
  VectorscopeBin,
  VectorscopeFilter,
  VectorscopeIntensity,
  ZoneStats,
} from '../../types/analyzer';
import {
  WHEEL_ZONES,
  WHEEL_ZONE_LABELS,
  WHEEL_ZONE_SHORT,
  type ColorModel,
  type WheelSet,
  type WheelZone,
} from '../../types/color';
import { VectorscopeOverlay } from '../analyzer/VectorscopeOverlay';

interface ColorWheelProps {
  wheels: WheelSet;
  colorModel: ColorModel;
  locked: boolean;
  hoveredZone: WheelZone | null;
  onHoverZone: (zone: WheelZone | null) => void;
  onColorModelChange: (model: ColorModel) => void;
  onLockedChange: (locked: boolean) => void;
  onRotateAll: (deltaDeg: number) => void;
  onAdjustSingle: (zone: WheelZone, nextHue: number) => void;
  onRotateRoles: () => void;
  onResetHarmony: () => void;
  /** Optionale Phase-2-Props für das Vektorskop-Overlay */
  vectorscopeBins?: readonly VectorscopeBin[];
  zoneStats?: Record<WheelZone, ZoneStats>;
  vectorscopeIntensity?: VectorscopeIntensity;
  vectorscopeFilter?: VectorscopeFilter;
  onVectorscopeIntensityChange?: (intensity: VectorscopeIntensity) => void;
  onVectorscopeFilterChange?: (filter: VectorscopeFilter) => void;
}

const SVG_SIZE = 360;
const CENTER = SVG_SIZE / 2; // 180
const WHEEL_RADIUS = 134;
const VECTORSCOPE_PLOT_RADIUS = WHEEL_RADIUS - 4;
const TICK_INNER = 138;
const LABEL_RADIUS = 160;

/**
 * Leicht gestaffelte Radien pro Zone verhindern vollständige Überlagerung
 * (z. B. bei Monochromatisch oder Komplementär) und spiegeln die typische
 * Sättigungs-Hierarchie (Tiefen > Lichter > Mitteltöne) wider.
 */
const ZONE_RADIUS: Record<WheelZone, number> = {
  shadows: 112,
  highlights: 94,
  midtones: 74,
};

/**
 * Lightroom-Classic-Koordinaten: 0° Rot bei 3 Uhr, gegen den Uhrzeigersinn.
 */
function degToPoint(deg: number, radius: number): { x: number; y: number } {
  const rad = (normalizeHue(deg) * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER - radius * Math.sin(rad),
  };
}

/**
 * Erzeugt einen SVG-Kreisbogenpfad vom Start- zum Zielwinkel entlang des kürzesten Wegs
 * im Lightroom-Koordinatensystem (CCW positiv).
 */
function buildArcPath(fromDeg: number, toDeg: number, radius: number): string {
  const delta = shortestAngleDelta(fromDeg, toDeg);
  if (Math.abs(delta) < 0.5) return '';
  const start = degToPoint(fromDeg, radius);
  const end = degToPoint(toDeg, radius);
  const largeArc = Math.abs(delta) > 180 ? 1 : 0;
  // In SVG (y nach unten) ist CCW sweepFlag = 0, CW sweepFlag = 1
  const sweepFlag = delta > 0 ? 0 : 1;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const COLOR_MODEL_OPTIONS = [
  { value: 'ryb' as const, label: 'RYB' },
  { value: 'rgb' as const, label: 'RGB' },
];

const VECTORSCOPE_INTENSITY_OPTIONS = [
  { value: 'off' as const, label: 'Aus' },
  { value: 'subtle' as const, label: 'Dezent' },
  { value: 'focus' as const, label: 'Fokus' },
];

const VECTORSCOPE_FILTER_OPTIONS = [
  { value: 'all' as const, label: 'Alle' },
  { value: 'shadows' as const, label: 'T' },
  { value: 'midtones' as const, label: 'M' },
  { value: 'highlights' as const, label: 'L' },
];

const DEGREE_LABELS = [0, 60, 120, 180, 240, 300] as const;

export function ColorWheel({
  wheels,
  colorModel,
  locked,
  hoveredZone,
  onHoverZone,
  onColorModelChange,
  onLockedChange,
  onRotateAll,
  onAdjustSingle,
  onRotateRoles,
  onResetHarmony,
  vectorscopeBins,
  zoneStats,
  vectorscopeIntensity = 'off',
  vectorscopeFilter = 'all',
  onVectorscopeIntensityChange,
  onVectorscopeFilterChange,
}: ColorWheelProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingZone, setDraggingZone] = useState<WheelZone | null>(null);
  const lastPointerAngleRef = useRef<number | null>(null);

  const anyDeviation = hasAnyDeviation(wheels);
  const hasAnalyzerData = Boolean(
    vectorscopeBins &&
      zoneStats &&
      onVectorscopeIntensityChange &&
      onVectorscopeFilterChange
  );
  const isVectorscopeVisible = hasAnalyzerData && vectorscopeIntensity !== 'off';

  /**
   * 180 leicht überlappende SVG-Sektoren garantieren gestochen scharfe Retina-Darstellung
   * und exakte 1:1-Übereinstimmung mit 0° bei 3 Uhr gegen den Uhrzeigersinn.
   */
  const wheelSectors = useMemo(() => {
    const count = 180;
    const step = 360 / count;
    const overlap = 0.45;
    const sectors: Array<{ d: string; fill: string; key: number }> = [];

    for (let i = 0; i < count; i++) {
      const startDeg = i * step;
      const endDeg = startDeg + step + overlap;
      const midDeg = startDeg + step * 0.5;
      const p1 = degToPoint(startDeg, WHEEL_RADIUS);
      const p2 = degToPoint(endDeg, WHEEL_RADIUS);
      const d = `M ${CENTER} ${CENTER} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
      sectors.push({
        key: i,
        d,
        fill: hslToHex(midDeg, 78, 52),
      });
    }
    return sectors;
  }, []);

  const degreeTicks = useMemo(() => {
    const ticks: Array<{
      deg: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      major: boolean;
    }> = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const major = deg % 60 === 0;
      const medium = deg % 30 === 0;
      const outer = major
        ? TICK_INNER + 7
        : medium
          ? TICK_INNER + 5
          : TICK_INNER + 3;
      const p1 = degToPoint(deg, TICK_INNER);
      const p2 = degToPoint(deg, outer);
      ticks.push({ deg, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major });
    }
    return ticks;
  }, []);

  const clientToAngle = useCallback((clientX: number, clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const scaleX = SVG_SIZE / rect.width;
    const scaleY = SVG_SIZE / rect.height;
    const svgX = (clientX - rect.left) * scaleX;
    const svgY = (clientY - rect.top) * scaleY;
    const dx = svgX - CENTER;
    const dy = CENTER - svgY; // Invertierte Y-Achse für CCW-Winkel
    return normalizeHue((Math.atan2(dy, dx) * 180) / Math.PI);
  }, []);

  const handleZonePointerDown = (
    zone: WheelZone,
    event: React.PointerEvent<SVGGElement>
  ) => {
    if (wheels[zone].isNeutral) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingZone(zone);
    onHoverZone(zone);
    lastPointerAngleRef.current = clientToAngle(event.clientX, event.clientY);
  };

  const handleZonePointerMove = (
    zone: WheelZone,
    event: React.PointerEvent<SVGGElement>
  ) => {
    if (draggingZone !== zone) return;
    const angle = clientToAngle(event.clientX, event.clientY);

    if (locked) {
      const prevAngle = lastPointerAngleRef.current;
      if (prevAngle !== null) {
        const delta = shortestAngleDelta(prevAngle, angle);
        if (Math.abs(delta) >= 0.5) {
          onRotateAll(delta);
          lastPointerAngleRef.current = angle;
        }
      }
    } else {
      onAdjustSingle(zone, angle);
      lastPointerAngleRef.current = angle;
    }
  };

  const handleZonePointerUp = (
    zone: WheelZone,
    event: React.PointerEvent<SVGGElement>
  ) => {
    if (draggingZone !== zone) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingZone(null);
    lastPointerAngleRef.current = null;
  };

  // Direktklick auf das Rad dreht im gekoppelten Modus das Haupt-Wheel dorthin
  const handleWheelSurfaceClick = (event: React.MouseEvent<SVGCircleElement>) => {
    const clickedAngle = clientToAngle(event.clientX, event.clientY);
    const activeZone =
      WHEEL_ZONES.find((z) => !wheels[z].isNeutral) ?? 'shadows';
    if (locked) {
      const delta = shortestAngleDelta(wheels[activeZone].hue, clickedAngle);
      onRotateAll(delta);
    } else {
      // Im entkoppelten Modus den nächstgelegenen aktiven Handle bewegen
      let nearestZone: WheelZone = activeZone;
      let minDist = Infinity;
      for (const z of WHEEL_ZONES) {
        if (wheels[z].isNeutral) continue;
        const dist = Math.abs(shortestAngleDelta(wheels[z].hue, clickedAngle));
        if (dist < minDist) {
          minDist = dist;
          nearestZone = z;
        }
      }
      onAdjustSingle(nearestZone, clickedAngle);
    }
  };

  // Verbindungslinien zwischen aktiven Handles
  const activeHandlePoints = WHEEL_ZONES.filter((z) => !wheels[z].isNeutral).map(
    (z) => degToPoint(wheels[z].hue, ZONE_RADIUS[z])
  );

  const polygonPoints =
    activeHandlePoints.length >= 2
      ? activeHandlePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
      : null;

  const dimOpacity =
    vectorscopeIntensity === 'focus'
      ? 0.62
      : vectorscopeIntensity === 'subtle'
        ? 0.3
        : 0;

  return (
    <div className="relative rounded-lg border border-[#3A3A3A] bg-[#252525] p-3">
      {/* Obere On-Canvas-Ecken-Steuerung */}
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <SegmentedControl
            value={colorModel}
            options={COLOR_MODEL_OPTIONS}
            onChange={onColorModelChange}
            ariaLabel="Farbmodell wählen"
          />
          <InfoPopover topicId="colorModel" align="left" />
        </div>

        <button
          type="button"
          onClick={() => onLockedChange(!locked)}
          aria-pressed={locked}
          title={
            locked
              ? 'Gekoppelt: Ziehen dreht alle Harmonie-Handles synchron'
              : 'Entkoppelt: Jeder Handle lässt sich frei justieren (Ghost Markers aktiv)'
          }
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
            locked
              ? 'border-[#3A3A3A] bg-[#2F2F2F] text-[#E0E0E0]'
              : 'border-[#9A9A9A] bg-[#1E1E1E] text-[#E0E0E0]'
          }`}
        >
          {locked ? (
            <Lock className="h-3.5 w-3.5 text-[#E0E0E0]" strokeWidth={1.8} />
          ) : (
            <Unlock className="h-3.5 w-3.5 text-[#E0E0E0]" strokeWidth={1.8} />
          )}
          <span>{locked ? 'Gekoppelt' : 'Entkoppelt'}</span>
        </button>
      </div>

      {/* 3-Schicht-Stack mit exakt identischem 360x360 Koordinatensystem (0° Rot = 3 Uhr, CCW) */}
      <div className="mx-auto py-1">
        <div className="relative mx-auto aspect-square w-full max-w-[332px]">
          {/* Schicht 1: Farbkreis-Hintergrund, Dimming-Schleier & Grad-Skala */}
          <svg
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            className="pointer-events-none block h-full w-full select-none overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="lr-wheel-core-fade" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#252525" stopOpacity="1" />
                <stop offset="22%" stopColor="#252525" stopOpacity="0.92" />
                <stop offset="58%" stopColor="#252525" stopOpacity="0.34" />
                <stop offset="86%" stopColor="#252525" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#252525" stopOpacity="0" />
              </radialGradient>
              <clipPath id="lr-wheel-clip">
                <circle cx={CENTER} cy={CENTER} r={WHEEL_RADIUS} />
              </clipPath>
            </defs>

            {/* Äussere Grad-Skala */}
            <g>
              {degreeTicks.map((t) => (
                <line
                  key={t.deg}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={t.major ? '#9A9A9A' : '#3A3A3A'}
                  strokeWidth={t.major ? 1.3 : 1}
                />
              ))}
              {DEGREE_LABELS.map((deg) => {
                const p = degToPoint(deg, LABEL_RADIUS);
                return (
                  <text
                    key={deg}
                    x={p.x}
                    y={p.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#9A9A9A"
                    fontSize="10"
                    className="tabular-nums font-medium"
                  >
                    {deg}°
                  </text>
                );
              })}
            </g>

            {/* Farbkreis-Sektoren */}
            <g clipPath="url(#lr-wheel-clip)">
              {wheelSectors.map((sector) => (
                <path key={sector.key} d={sector.d} fill={sector.fill} />
              ))}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={WHEEL_RADIUS}
                fill="url(#lr-wheel-core-fade)"
              />
              {dimOpacity > 0 && (
                <circle
                  cx={CENTER}
                  cy={CENTER}
                  r={WHEEL_RADIUS}
                  fill="#1E1E1E"
                  fillOpacity={dimOpacity}
                />
              )}
            </g>

            {/* Feine Orientierungsringe & Achsenkreuz */}
            <g>
              <circle
                cx={CENTER}
                cy={CENTER}
                r={WHEEL_RADIUS}
                fill="none"
                stroke="#3A3A3A"
                strokeWidth="1.2"
              />
              <circle
                cx={CENTER}
                cy={CENTER}
                r={94}
                fill="none"
                stroke="#E0E0E0"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
              <circle
                cx={CENTER}
                cy={CENTER}
                r={52}
                fill="none"
                stroke="#E0E0E0"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
              <line
                x1={CENTER - WHEEL_RADIUS}
                y1={CENTER}
                x2={CENTER + WHEEL_RADIUS}
                y2={CENTER}
                stroke="#E0E0E0"
                strokeOpacity="0.08"
                strokeWidth="1"
              />
              <line
                x1={CENTER}
                y1={CENTER - WHEEL_RADIUS}
                x2={CENTER}
                y2={CENTER + WHEEL_RADIUS}
                stroke="#E0E0E0"
                strokeOpacity="0.08"
                strokeWidth="1"
              />
            </g>
          </svg>

          {/* Schicht 2: Retina-<canvas> Vektorskop-Overlay (exakt zwischen Rad und Handles) */}
          {hasAnalyzerData && vectorscopeBins && (
            <VectorscopeOverlay
              bins={vectorscopeBins}
              intensity={vectorscopeIntensity}
              filter={vectorscopeFilter}
              svgSize={SVG_SIZE}
              center={CENTER}
              wheelRadius={WHEEL_RADIUS}
            />
          )}

          {/* Schicht 3: Interaktives SVG mit Centroids, Ghost Markers & ziehbaren Handles */}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            className="absolute inset-0 h-full w-full select-none touch-none overflow-visible"
            role="img"
            aria-label="Interaktives Lightroom Color Wheel mit 0° Rot bei 3 Uhr gegen den Uhrzeigersinn"
          >
            {/* Unsichtbare Klick-Fläche für Direktklick auf das Rad */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={WHEEL_RADIUS}
              fill="transparent"
              onClick={handleWheelSurfaceClick}
              className="cursor-crosshair"
            />

            {/* Harmonie-Verbindungsfigur */}
            {polygonPoints && (
              <polygon
                points={polygonPoints}
                fill="none"
                stroke="#E0E0E0"
                strokeOpacity="0.26"
                strokeWidth="1"
                strokeLinejoin="round"
                className="pointer-events-none"
              />
            )}

            {/* Zonen-Centroids (feine Fadenkreuze '+', unterhalb der Handles) */}
            {isVectorscopeVisible &&
              zoneStats &&
              WHEEL_ZONES.map((zone) => {
                if (vectorscopeFilter !== 'all' && vectorscopeFilter !== zone) {
                  return null;
                }
                const stat = zoneStats[zone];
                if (stat.isNeutral) return null;

                // Exakt identische Konvention zu VectorscopeOverlay & degToPoint:
                // 0° = +X (3 Uhr), CCW (+Y nach oben -> SVG -Y)
                const cx = CENTER + stat.centroidX * VECTORSCOPE_PLOT_RADIUS;
                const cy = CENTER - stat.centroidY * VECTORSCOPE_PLOT_RADIUS;
                const isZoneEmphasized =
                  hoveredZone === zone || vectorscopeFilter === zone;
                const handlePos = !wheels[zone].isNeutral
                  ? degToPoint(wheels[zone].hue, ZONE_RADIUS[zone])
                  : null;

                return (
                  <g key={`centroid-${zone}`} className="pointer-events-none">
                    {/* Dezente Verbindungslinie vom Ist-Centroid zum Ziel-Handle bei Hover/Filter */}
                    {isZoneEmphasized && handlePos && (
                      <line
                        x1={cx}
                        y1={cy}
                        x2={handlePos.x}
                        y2={handlePos.y}
                        stroke="#E0E0E0"
                        strokeOpacity="0.48"
                        strokeWidth="1"
                        strokeDasharray="2.5 2.5"
                      />
                    )}

                    {/* Feines Fadenkreuz '+' mit offenem Ring */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isZoneEmphasized ? 7.5 : 5.5}
                      fill="#1E1E1E"
                      fillOpacity="0.58"
                      stroke="#E0E0E0"
                      strokeOpacity={isZoneEmphasized ? 0.92 : 0.72}
                      strokeWidth={isZoneEmphasized ? 1.4 : 1.1}
                    />
                    <line
                      x1={cx - 4}
                      y1={cy}
                      x2={cx + 4}
                      y2={cy}
                      stroke="#E0E0E0"
                      strokeOpacity={isZoneEmphasized ? 0.95 : 0.78}
                      strokeWidth="1.1"
                    />
                    <line
                      x1={cx}
                      y1={cy - 4}
                      x2={cx}
                      y2={cy + 4}
                      stroke="#E0E0E0"
                      strokeOpacity={isZoneEmphasized ? 0.95 : 0.78}
                      strokeWidth="1.1"
                    />
                    <text
                      x={cx + 8.5}
                      y={cy - 6}
                      fill="#E0E0E0"
                      fillOpacity={isZoneEmphasized ? 0.95 : 0.75}
                      fontSize="8.5"
                      fontWeight="600"
                    >
                      {WHEEL_ZONE_SHORT[zone]}
                    </text>
                  </g>
                );
              })}

            {/* Speichen + Ghost Markers */}
            {WHEEL_ZONES.map((zone) => {
              const w = wheels[zone];
              if (w.isNeutral) return null;
              const r = ZONE_RADIUS[zone];
              const pos = degToPoint(w.hue, r);
              const deviation = getWheelDeviation(w);
              const ghostPos = degToPoint(w.idealHue, r);
              const isHighlighted = hoveredZone === zone || draggingZone === zone;
              const arcPath =
                deviation !== 0 ? buildArcPath(w.idealHue, w.hue, r) : '';

              return (
                <g key={`guide-${zone}`} className="pointer-events-none">
                  <line
                    x1={CENTER}
                    y1={CENTER}
                    x2={pos.x}
                    y2={pos.y}
                    stroke="#E0E0E0"
                    strokeOpacity={isHighlighted ? 0.85 : 0.35}
                    strokeWidth={isHighlighted ? 1.5 : 1}
                  />

                  {deviation !== 0 && (
                    <>
                      {arcPath && (
                        <path
                          d={arcPath}
                          fill="none"
                          stroke="#E0E0E0"
                          strokeOpacity="0.68"
                          strokeWidth="1.4"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={ghostPos.x}
                        cy={ghostPos.y}
                        r={9}
                        fill="#1E1E1E"
                        fillOpacity="0.72"
                        stroke="#E0E0E0"
                        strokeOpacity="0.82"
                        strokeWidth="1.2"
                        strokeDasharray="2.5 2"
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* Neutraler Zentrumspunkt (bei Dual-Tone zeigt das neutrale Wheel hier) */}
            {WHEEL_ZONES.map((zone) => {
              const w = wheels[zone];
              if (!w.isNeutral) return null;
              const isHighlighted = hoveredZone === zone;
              return (
                <g
                  key={`neutral-${zone}`}
                  className="pointer-events-none"
                  aria-label={`${WHEEL_ZONE_LABELS[zone]} neutral`}
                >
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={11}
                    fill="#1E1E1E"
                    stroke={isHighlighted ? '#E0E0E0' : '#9A9A9A'}
                    strokeWidth="1.3"
                    strokeDasharray="2.5 2"
                  />
                  <text
                    x={CENTER}
                    y={CENTER}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isHighlighted ? '#E0E0E0' : '#9A9A9A'}
                    fontSize="9"
                    fontWeight="600"
                  >
                    {WHEEL_ZONE_SHORT[zone]}
                  </text>
                </g>
              );
            })}

            {/* Aktive Handles (Tiefen, Mitteltöne, Lichter) – monochrome unterscheidbare Formen */}
            {(['midtones', 'highlights', 'shadows'] as const).map((zone) => {
              const w = wheels[zone];
              if (w.isNeutral) return null;
              const pos = degToPoint(w.hue, ZONE_RADIUS[zone]);
              const isHighlighted = hoveredZone === zone || draggingZone === zone;

              return (
                <g
                  key={`handle-${zone}`}
                  transform={`translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`}
                  onPointerDown={(e) => handleZonePointerDown(zone, e)}
                  onPointerMove={(e) => handleZonePointerMove(zone, e)}
                  onPointerUp={(e) => handleZonePointerUp(zone, e)}
                  onPointerCancel={(e) => handleZonePointerUp(zone, e)}
                  onMouseEnter={() => onHoverZone(zone)}
                  onMouseLeave={() => {
                    if (draggingZone === null) onHoverZone(null);
                  }}
                  role="slider"
                  aria-label={`${WHEEL_ZONE_LABELS[zone]} Farbton`}
                  aria-valuemin={0}
                  aria-valuemax={359}
                  aria-valuenow={Math.round(w.hue)}
                  className="cursor-grab active:cursor-grabbing"
                >
                  {/* Grosszügiger unsichtbarer Touch-/Click-Bereich */}
                  <circle r={18} fill="transparent" />

                  {/* Neutrales Hover-/Fokus-Halo */}
                  {isHighlighted && (
                    <circle
                      r={18.5}
                      fill="none"
                      stroke="#E0E0E0"
                      strokeOpacity="0.82"
                      strokeWidth="1.5"
                    />
                  )}

                  {zone === 'shadows' && (
                    <>
                      <circle
                        r={12.5}
                        fill="#1E1E1E"
                        stroke="#E0E0E0"
                        strokeWidth="2"
                      />
                      <circle
                        r={9.5}
                        fill="none"
                        stroke="#3A3A3A"
                        strokeWidth="1"
                      />
                    </>
                  )}

                  {zone === 'midtones' && (
                    <rect
                      x={-10.5}
                      y={-10.5}
                      width={21}
                      height={21}
                      rx={4.5}
                      transform="rotate(45)"
                      fill="#2F2F2F"
                      stroke="#E0E0E0"
                      strokeWidth="1.8"
                    />
                  )}

                  {zone === 'highlights' && (
                    <>
                      <circle
                        r={12}
                        fill="#252525"
                        stroke="#E0E0E0"
                        strokeWidth="2.4"
                      />
                      <circle
                        r={8.2}
                        fill="none"
                        stroke="#9A9A9A"
                        strokeWidth="1"
                      />
                    </>
                  )}

                  <text
                    x={0}
                    y={0.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#E0E0E0"
                    fontSize="10"
                    fontWeight="700"
                    className="pointer-events-none select-none"
                  >
                    {WHEEL_ZONE_SHORT[zone]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Vektorskop-Steuerleiste direkt am Rad (nur bei aktivem Foto sichtbar) */}
      {hasAnalyzerData &&
        onVectorscopeIntensityChange &&
        onVectorscopeFilterChange && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#3A3A3A] pt-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#9A9A9A]">
                Vektorskop
              </span>
              <SegmentedControl
                value={vectorscopeIntensity}
                options={VECTORSCOPE_INTENSITY_OPTIONS}
                onChange={onVectorscopeIntensityChange}
                ariaLabel="Vektorskop-Darstellung wählen"
                size="sm"
              />
            </div>

            <div className="flex items-center gap-1">
              <SegmentedControl
                value={vectorscopeFilter}
                options={VECTORSCOPE_FILTER_OPTIONS}
                onChange={onVectorscopeFilterChange}
                ariaLabel="Vektorskop nach Helligkeitszone filtern"
                size="sm"
              />
              <InfoPopover topicId="vectorscope" align="right" />
            </div>
          </div>
        )}

      {/* Untere On-Canvas-Ecken-Steuerung */}
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onRotateRoles}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1 text-xs font-medium text-[#E0E0E0] transition-colors hover:bg-[#2F2F2F]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#9A9A9A]" strokeWidth={1.8} />
          <span>Rollen tauschen</span>
        </button>

        <div className="flex min-h-[28px] items-center">
          {anyDeviation ? (
            <button
              type="button"
              onClick={onResetHarmony}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#9A9A9A] bg-[#2F2F2F] px-2.5 py-1 text-xs font-medium text-[#E0E0E0] transition-colors hover:bg-[#3A3A3A]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#E0E0E0]" strokeWidth={1.8} />
              <span>Harmonie wiederherstellen</span>
            </button>
          ) : (
            <span className="text-[11px] text-[#9A9A9A]">
              0° Rot = 3 Uhr (CCW)
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
