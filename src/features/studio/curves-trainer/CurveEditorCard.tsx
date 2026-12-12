import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { InfoPopover } from '../../../components/InfoPopover';
import {
  CURVE_ANCHOR_LABELS,
  CURVE_ANCHOR_SHORT_LABELS,
  CURVE_ANCHOR_XS,
  RGB_CHANNELS,
  RGB_CHANNEL_META,
  samplePchipCurve,
} from '../../../engine/rgbCurves';
import type { CurvePoint } from '../../../types/recipe';
import type {
  ChannelDeltaStats,
  CurveAnchorIndex,
  CurveGradientSample,
  RgbChannel,
  RgbCurveSet,
} from '../../../types/studio';
import { GrayscaleGradientStrip } from './GrayscaleGradientStrip';

interface CurveEditorCardProps {
  curves: RgbCurveSet;
  activeChannel: RgbChannel;
  channelStats: Record<RgbChannel, ChannelDeltaStats>;
  gradientSamples: readonly CurveGradientSample[];
  isIdentity: boolean;
  onSelectChannel: (channel: RgbChannel) => void;
  onChangeAnchor: (
    channel: RgbChannel,
    index: CurveAnchorIndex,
    nextY: number
  ) => void;
  onResetAnchor: (channel: RgbChannel, index: CurveAnchorIndex) => void;
  onResetChannel: (channel: RgbChannel) => void;
  onResetAll: () => void;
  onUserInteractionStart: () => void;
}

const SVG_WIDTH = 360;
const SVG_HEIGHT = 272;
const PAD_X = 16;
const PAD_TOP = 14;
const PAD_BOTTOM = 14;
const INNER_W = SVG_WIDTH - PAD_X * 2; // 328
const INNER_H = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM; // 244

function toSvgX(x01: number): number {
  return PAD_X + x01 * INNER_W;
}

function toSvgY(y01: number): number {
  return PAD_TOP + (1 - y01) * INNER_H;
}

function buildPchipSvgPath(points: readonly CurvePoint[]): string {
  const sampled = samplePchipCurve(points, 64);
  if (sampled.length === 0) return '';
  return sampled
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${toSvgX(pt.x).toFixed(2)} ${toSvgY(pt.y).toFixed(2)}`
    )
    .join(' ');
}

function formatSignedDeltaPct(y: number, x: number): string {
  const delta = Math.round((y - x) * 100);
  if (delta === 0) return '±0 %';
  return delta > 0 ? `+${delta} %` : `−${Math.abs(delta)} %`;
}

export function CurveEditorCard({
  curves,
  activeChannel,
  channelStats,
  gradientSamples,
  isIdentity,
  onSelectChannel,
  onChangeAnchor,
  onResetAnchor,
  onResetChannel,
  onResetAll,
  onUserInteractionStart,
}: CurveEditorCardProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingAnchor, setDraggingAnchor] = useState<CurveAnchorIndex | null>(
    null
  );
  const [hoveredAnchor, setHoveredAnchor] = useState<CurveAnchorIndex | null>(
    null
  );
  const [focusedAnchor, setFocusedAnchor] = useState<CurveAnchorIndex | null>(
    null
  );

  const activeAnchor: CurveAnchorIndex | null =
    draggingAnchor ?? hoveredAnchor ?? focusedAnchor;

  const activeMeta = RGB_CHANNEL_META[activeChannel];
  const activeChannelPoints = curves[activeChannel];
  const activeStats = channelStats[activeChannel];

  const channelPaths = useMemo(
    () => ({
      r: buildPchipSvgPath(curves.r),
      g: buildPchipSvgPath(curves.g),
      b: buildPchipSvgPath(curves.b),
    }),
    [curves]
  );

  const clientYToNormalizedY = useCallback((clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0.5;
    const rect = svg.getBoundingClientRect();
    if (rect.height <= 0) return 0.5;
    const svgY = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const normalized = 1 - (svgY - PAD_TOP) / INNER_H;
    return Math.max(0, Math.min(1, normalized));
  }, []);

  // Feinjustage per Mausrad (±1 %) direkt über einem gehoverten/fokussierten Ankerpunkt
  // Non-passive Listener vermeidet Browser-Warnungen und blockiert Scrollen ausserhalb des Punkts nicht.
  const activeAnchorRef = useRef<CurveAnchorIndex | null>(activeAnchor);
  activeAnchorRef.current = activeAnchor;
  const curvesRef = useRef(curves);
  curvesRef.current = curves;
  const activeChannelRef = useRef(activeChannel);
  activeChannelRef.current = activeChannel;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleWheel = (event: WheelEvent) => {
      const idx = activeAnchorRef.current;
      if (idx === null) return;
      event.preventDefault();
      onUserInteractionStart();
      const ch = activeChannelRef.current;
      const currentY = curvesRef.current[ch][idx]?.y ?? CURVE_ANCHOR_XS[idx];
      const step = event.shiftKey ? 0.05 : 0.01;
      const dir = event.deltaY < 0 ? 1 : -1;
      onChangeAnchor(ch, idx, currentY + dir * step);
    };

    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      svg.removeEventListener('wheel', handleWheel);
    };
  }, [onChangeAnchor, onUserInteractionStart]);

  const handleAnchorPointerDown = (
    index: CurveAnchorIndex,
    event: React.PointerEvent<SVGGElement>
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onUserInteractionStart();
    setDraggingAnchor(index);
    event.currentTarget.setPointerCapture(event.pointerId);
    const nextY = clientYToNormalizedY(event.clientY);
    onChangeAnchor(activeChannel, index, nextY);
  };

  const handleAnchorPointerMove = (
    index: CurveAnchorIndex,
    event: React.PointerEvent<SVGGElement>
  ) => {
    if (draggingAnchor !== index) return;
    event.preventDefault();
    const nextY = clientYToNormalizedY(event.clientY);
    onChangeAnchor(activeChannel, index, nextY);
  };

  const handleAnchorPointerUp = (
    index: CurveAnchorIndex,
    event: React.PointerEvent<SVGGElement>
  ) => {
    if (draggingAnchor !== index) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingAnchor(null);
  };

  const handleAnchorDoubleClick = (
    index: CurveAnchorIndex,
    event: React.MouseEvent<SVGGElement>
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onUserInteractionStart();
    onResetAnchor(activeChannel, index);
  };

  const handleAnchorKeyDown = (
    index: CurveAnchorIndex,
    event: React.KeyboardEvent<SVGGElement>
  ) => {
    const currentY = activeChannelPoints[index]?.y ?? CURVE_ANCHOR_XS[index];
    const step = event.shiftKey ? 0.05 : 0.01;

    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      onUserInteractionStart();
      onChangeAnchor(activeChannel, index, currentY + step);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onUserInteractionStart();
      onChangeAnchor(activeChannel, index, currentY - step);
    } else if (
      event.key === 'Home' ||
      event.key === 'Backspace' ||
      event.key === 'Delete' ||
      event.key === '0'
    ) {
      event.preventDefault();
      onUserInteractionStart();
      onResetAnchor(activeChannel, index);
    }
  };

  const inactiveChannels = RGB_CHANNELS.filter((ch) => ch !== activeChannel);

  const readoutPoint =
    activeAnchor !== null ? activeChannelPoints[activeAnchor] : null;

  return (
    <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5 sm:p-4">
      {/* Kopfzeile mit Titel, ?-Popover und Reset-Buttons */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
            Gradationskurve (RGB)
          </h2>
          <InfoPopover topicId="rgbCurves" align="left" />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!activeStats.isModified}
            onClick={() => {
              onUserInteractionStart();
              onResetChannel(activeChannel);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-1 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A]/70 hover:bg-[#2F2F2F] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#3A3A3A] disabled:hover:bg-[#1E1E1E]"
          >
            <RotateCcw className="h-3 w-3 text-[#9A9A9A]" strokeWidth={1.8} />
            <span>{activeMeta.label} zurück</span>
          </button>

          <button
            type="button"
            disabled={isIdentity}
            onClick={() => {
              onUserInteractionStart();
              onResetAll();
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-1 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A]/70 hover:bg-[#2F2F2F] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#3A3A3A] disabled:hover:bg-[#1E1E1E]"
          >
            <span>Alle zurücksetzen</span>
          </button>
        </div>
      </div>

      {/* Einzelkanal-Tabs (Rot, Grün, Blau) mit Aktivitäts-/Delta-Indikatoren */}
      <div
        role="tablist"
        aria-label="RGB-Farbkanal auswählen"
        className="mb-3 grid grid-cols-3 gap-1.5"
      >
        {RGB_CHANNELS.map((channel) => {
          const meta = RGB_CHANNEL_META[channel];
          const stats = channelStats[channel];
          const isSelected = channel === activeChannel;

          return (
            <button
              key={channel}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectChannel(channel)}
              className={`flex items-center justify-between gap-1.5 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                isSelected
                  ? 'border-[#9A9A9A]/80 bg-[#2F2F2F] text-[#E0E0E0]'
                  : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] hover:border-[#3A3A3A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0]'
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.strokeHex }}
                  aria-hidden="true"
                />
                <span className="truncate text-xs font-medium">
                  {meta.label}
                </span>
              </span>
              <span
                className={`shrink-0 text-[10px] font-medium tabular-nums ${
                  stats.isModified ? 'text-[#E0E0E0]' : 'text-[#9A9A9A]/75'
                }`}
              >
                {stats.badgeLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interaktive SVG-Kurvenfläche */}
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="block w-full touch-none select-none rounded-md border border-[#3A3A3A] bg-[#1E1E1E]"
          role="group"
          aria-label={`Interaktive ${activeMeta.label}-Gradationskurve mit 5 Ankerpunkten`}
        >
          {/* 4x4-Hilfsgitter */}
          {[0.25, 0.5, 0.75].map((step) => (
            <g key={step}>
              <line
                x1={toSvgX(step)}
                y1={PAD_TOP}
                x2={toSvgX(step)}
                y2={PAD_TOP + INNER_H}
                stroke="#3A3A3A"
                strokeWidth={0.8}
                strokeOpacity={0.65}
              />
              <line
                x1={PAD_X}
                y1={toSvgY(step)}
                x2={PAD_X + INNER_W}
                y2={toSvgY(step)}
                stroke="#3A3A3A"
                strokeWidth={0.8}
                strokeOpacity={0.65}
              />
            </g>
          ))}

          {/* Innenrahmen des Plotbereichs */}
          <rect
            x={PAD_X}
            y={PAD_TOP}
            width={INNER_W}
            height={INNER_H}
            fill="none"
            stroke="#3A3A3A"
            strokeWidth={0.8}
            strokeOpacity={0.85}
          />

          {/* Neutrale Diagonale */}
          <line
            x1={toSvgX(0)}
            y1={toSvgY(0)}
            x2={toSvgX(1)}
            y2={toSvgY(1)}
            stroke="#9A9A9A"
            strokeOpacity={0.35}
            strokeWidth={1}
            strokeDasharray="4 4"
          />

          {/* Dezente Gegenfarben-Ecklabels im Raster */}
          <g className="pointer-events-none">
            <circle
              cx={PAD_X + 10}
              cy={PAD_TOP + 12}
              r={2.8}
              fill={activeMeta.strokeHex}
              fillOpacity={0.85}
            />
            <text
              x={PAD_X + 17}
              y={PAD_TOP + 15.5}
              fill="#9A9A9A"
              fontSize="10"
              fontWeight={500}
            >
              + {activeMeta.label}
            </text>

            <text
              x={PAD_X + INNER_W - 17}
              y={PAD_TOP + INNER_H - 9}
              textAnchor="end"
              fill="#9A9A9A"
              fontSize="10"
              fontWeight={500}
            >
              − {activeMeta.oppositeLabel}
            </text>
            <circle
              cx={PAD_X + INNER_W - 10}
              cy={PAD_TOP + INNER_H - 12.5}
              r={2.8}
              fill={activeMeta.oppositeHex}
              fillOpacity={0.85}
            />
          </g>

          {/* Synchrone vertikale Zonen-Hilfslinie bis zur Unterkante */}
          {activeAnchor !== null && (
            <line
              x1={toSvgX(CURVE_ANCHOR_XS[activeAnchor])}
              y1={PAD_TOP}
              x2={toSvgX(CURVE_ANCHOR_XS[activeAnchor])}
              y2={SVG_HEIGHT}
              stroke="#E0E0E0"
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          )}

          {/* Inaktive Kanäle als feine, anklickbare Hintergrundlinien */}
          {inactiveChannels.map((ch) => {
            const meta = RGB_CHANNEL_META[ch];
            return (
              <g key={ch}>
                <path
                  d={channelPaths[ch]}
                  fill="none"
                  stroke={meta.strokeHex}
                  strokeWidth={1.5}
                  strokeOpacity={0.32}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={channelPaths[ch]}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  className="cursor-pointer"
                  onClick={() => onSelectChannel(ch)}
                >
                  <title>{`${meta.label}-Kanal bearbeiten`}</title>
                </path>
              </g>
            );
          })}

          {/* Aktive PCHIP-Kanalkurve */}
          <path
            d={channelPaths[activeChannel]}
            fill="none"
            stroke={activeMeta.strokeHex}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* 5 vertikal geführte Ankerpunkte */}
          {([0, 1, 2, 3, 4] as const).map((index) => {
            const pt = activeChannelPoints[index] ?? {
              x: CURVE_ANCHOR_XS[index],
              y: CURVE_ANCHOR_XS[index],
            };
            const cx = toSvgX(pt.x);
            const cy = toSvgY(pt.y);
            const isDragging = draggingAnchor === index;
            const isHighlighted = activeAnchor === index;
            const isOffset = Math.abs(pt.y - pt.x) >= 0.005;
            const pctValue = Math.round(pt.y * 100);

            return (
              <g
                key={index}
                role="slider"
                tabIndex={0}
                aria-label={`${activeMeta.label} ${CURVE_ANCHOR_LABELS[index]} (${CURVE_ANCHOR_SHORT_LABELS[index]})`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pctValue}
                aria-valuetext={`${pctValue} Prozent (${formatSignedDeltaPct(pt.y, pt.x)})`}
                onPointerDown={(e) => handleAnchorPointerDown(index, e)}
                onPointerMove={(e) => handleAnchorPointerMove(index, e)}
                onPointerUp={(e) => handleAnchorPointerUp(index, e)}
                onPointerCancel={(e) => handleAnchorPointerUp(index, e)}
                onDoubleClick={(e) => handleAnchorDoubleClick(index, e)}
                onKeyDown={(e) => handleAnchorKeyDown(index, e)}
                onMouseEnter={() => setHoveredAnchor(index)}
                onMouseLeave={() =>
                  setHoveredAnchor((prev) => (prev === index ? null : prev))
                }
                onFocus={() => setFocusedAnchor(index)}
                onBlur={() =>
                  setFocusedAnchor((prev) => (prev === index ? null : prev))
                }
                className="cursor-ns-resize outline-none"
              >
                {/* Grosszügige Hit-Area für präzises Greifen */}
                <circle cx={cx} cy={cy} r={14} fill="transparent" />

                {/* Neutraler Fokus-/Hover-Halo */}
                {isHighlighted && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={10}
                    fill="#E0E0E0"
                    fillOpacity={isDragging ? 0.16 : 0.1}
                    stroke="#E0E0E0"
                    strokeOpacity={0.45}
                    strokeWidth={1}
                  />
                )}

                {/* Sichtbarer Kontrollpunkt */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isDragging ? 6.5 : 5.5}
                  fill="#1E1E1E"
                  stroke={activeMeta.strokeHex}
                  strokeWidth={2.2}
                />

                {/* Dezenter Mittelpunkt bei aktiver Abweichung von der Diagonalen */}
                {isOffset && (
                  <circle cx={cx} cy={cy} r={2} fill="#E0E0E0" />
                )}
              </g>
            );
          })}
        </svg>

        {/* Ruhige Live-Statuszeile direkt zwischen Kurve und Grauverlauf */}
        <div className="mt-2 flex min-h-[18px] items-center justify-between gap-2 px-1 text-[11px]">
          {activeAnchor !== null && readoutPoint ? (
            <>
              <span className="font-medium text-[#E0E0E0] tabular-nums">
                {CURVE_ANCHOR_LABELS[activeAnchor]} (
                {CURVE_ANCHOR_SHORT_LABELS[activeAnchor]}) · {activeMeta.label}{' '}
                {Math.round(readoutPoint.y * 100)} % (
                {formatSignedDeltaPct(readoutPoint.y, readoutPoint.x)})
              </span>
              <span className="hidden text-[#9A9A9A] sm:inline">
                Doppelklick setzt Punkt zurück
              </span>
            </>
          ) : (
            <span className="text-[#9A9A9A]">
              Ankerpunkte vertikal ziehen · Mausrad/Pfeiltasten ±1 % ·
              Doppelklick resettet Punkt
            </span>
          )}
        </div>

        {/* X-achsbündiger Grauverlauf mit 6-px-Neutralreferenz */}
        <GrayscaleGradientStrip
          gradientSamples={gradientSamples}
          activeAnchorIndex={activeAnchor}
          svgWidth={SVG_WIDTH}
          padX={PAD_X}
        />
      </div>
    </section>
  );
}
