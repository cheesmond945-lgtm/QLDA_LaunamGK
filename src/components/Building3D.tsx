import React from 'react';
import { TableStatus } from '../types';
import { tableSlot } from './FloorPlanRoom';

/**
 * Isometric "exploded" building: 4 floor slabs stacked vertically, each showing
 * its tables as tiny coloured blocks in their real grid positions.
 * Clicking a floor selects it.
 */

/** matched = highlighted by the current search (never dims the others) */
export type BuildingTable = { id: string; status: string; matched: boolean };
export type BuildingFloor = { floor: number; tables: BuildingTable[] };

const COLS = 6;          // floor grid width (matches the floor-plan grid)
const ROWS = 2;          // floor grid depth
const S = 21;            // px per grid unit
const COS = 0.866, SIN = 0.5;
const SLAB_T = 7;        // slab thickness
const GAP = 88;         // vertical distance between floors
const PAD_TOP = 14;

const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * COS * S, (x + y) * SIN * S - z];
const pts = (list: [number, number][], ox: number, oy: number) => list.map(([x, y]) => `${(x + ox).toFixed(1)},${(y + oy).toFixed(1)}`).join(' ');


export const statusColor = (status: string): { top: string; side: string } => {
  switch (status) {
    case TableStatus.CO_KHACH: return { top: '#F04A38', side: '#A81E14' };
    case 'BOOKED': return { top: '#9B6CF6', side: '#5B33B5' };
    case 'LOCKED_PREP': return { top: '#F7A39A', side: '#C2483C' };
    case TableStatus.DANG_DON: return { top: '#F8A93B', side: '#B86A0E' };
    case TableStatus.CHUAN_BI: return { top: '#F2CC3D', side: '#A88710' };
    default: return { top: '#4CC287', side: '#22784C' };
  }
};

function Block({ x, y, w, d, h, top, side, ox, oy, opacity = 1 }: {
  x: number; y: number; w: number; d: number; h: number; top: string; side: string; ox: number; oy: number; opacity?: number; key?: React.Key;
}) {
  const a = iso(x, y, h), b = iso(x + w, y, h), c = iso(x + w, y + d, h), e = iso(x, y + d, h);
  const c0 = iso(x + w, y + d, 0), e0 = iso(x, y + d, 0), b0 = iso(x + w, y, 0);
  return (
    <g opacity={opacity}>
      <polygon points={pts([e, c, c0, e0], ox, oy)} fill={side} />
      <polygon points={pts([c, b, b0, c0], ox, oy)} fill={side} opacity={0.8} />
      <polygon points={pts([a, b, c, e], ox, oy)} fill={top} />
    </g>
  );
}

export default function Building3D({
  floors,
  activeFloor,
  onSelect,
}: {
  floors: BuildingFloor[];
  activeFloor: number;
  onSelect: (floor: number) => void;
}) {
  const ordered = [...floors].sort((a, b) => b.floor - a.floor); // top floor first (drawn highest)
  const leftX = ROWS * COS * S;            // how far the rhombus extends left of origin
  const ox = leftX + 10;
  const slabW = (COLS + ROWS) * COS * S;
  const slabH = (COLS + ROWS) * SIN * S;
  const width = ox + COLS * COS * S + 120;
  const height = PAD_TOP + (ordered.length - 1) * GAP + slabH + SLAB_T + 16;

  return (
    <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} className="w-full h-auto select-none overflow-visible" role="group" aria-label="Toà nhà 4 tầng">
      {/* architectural guide lines connecting the visible slab corners */}
      {ordered.length > 1 && (() => {
        const topOy = PAD_TOP;
        const botOy = PAD_TOP + (ordered.length - 1) * GAP;
        return [iso(0, ROWS), iso(COLS, ROWS), iso(COLS, 0)].map(([x, y], i) => (
          <line key={i} x1={x + ox} y1={y + topOy + SLAB_T} x2={x + ox} y2={y + botOy}
            stroke="#C9B89A" strokeWidth={1} strokeDasharray="3 4" />
        ));
      })()}

      {ordered.map((f, idx) => {
        const oy = PAD_TOP + idx * GAP;
        const isActive = f.floor === activeFloor;
        const corners = [iso(0, 0), iso(COLS, 0), iso(COLS, ROWS), iso(0, ROWS)];
        const [p0, p1, p2, p3] = corners;
        const down = (p: [number, number]): [number, number] => [p[0], p[1] + SLAB_T];

        const topFill = isActive ? '#FFF1EC' : '#FBF7F0';
        const stroke = isActive ? '#EE3124' : '#D9CBB2';
        const sideL = isActive ? '#E0432F' : '#DCCDB3';
        const sideR = isActive ? '#B92A1C' : '#C9B89A';

        const occupied = f.tables.filter(t => t.status === TableStatus.CO_KHACH).length;
        const free = f.tables.filter(t => t.status === TableStatus.TRONG).length;

        // label anchor: right of the slab, level with its right corner
        const [lx, ly] = iso(COLS, 0);

        return (
          <g
            key={f.floor}
            className={`iso-floor ${isActive ? 'is-active' : ''}`}
            onClick={() => onSelect(f.floor)}
            role="button"
            tabIndex={0}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(f.floor); } }}
            aria-label={`Tầng ${f.floor}: ${free} bàn trống, ${occupied} bàn có khách`}
            aria-pressed={isActive}
          >
            {/* ground shadow */}
            <polygon points={pts(corners.map(p => [p[0] + 4, p[1] + SLAB_T + 6] as [number, number]), ox, oy)} fill="rgb(60 42 12 / 0.10)" />
            {/* slab sides */}
            <polygon points={pts([p3, p2, down(p2), down(p3)], ox, oy)} fill={sideL} />
            <polygon points={pts([p2, p1, down(p1), down(p2)], ox, oy)} fill={sideR} />
            {/* slab top */}
            <polygon points={pts(corners, ox, oy)} fill={topFill} stroke={stroke} strokeWidth={isActive ? 1.6 : 1} />
            {/* floor tiles */}
            {Array.from({ length: COLS - 1 }, (_, i) => {
              const [ax, ay] = iso(i + 1, 0), [bx, by] = iso(i + 1, ROWS);
              return <line key={`c${i}`} x1={ax + ox} y1={ay + oy} x2={bx + ox} y2={by + oy} stroke={stroke} strokeOpacity={0.18} />;
            })}
            {Array.from({ length: ROWS - 1 }, (_, i) => {
              const [ax, ay] = iso(0, i + 1), [bx, by] = iso(COLS, i + 1);
              return <line key={`r${i}`} x1={ax + ox} y1={ay + oy} x2={bx + ox} y2={by + oy} stroke={stroke} strokeOpacity={0.18} />;
            })}

            {/* compact stairs: last cell of row 2 */}
            {[0, 1, 2, 3].map(k => (
              <Block key={`s${k}`} x={5.15} y={1.15 + k * 0.17} w={0.7} d={0.17} h={12 - k * 3}
                top="#EFE6D6" side="#BFAE8F" ox={ox} oy={oy} />
            ))}
            {/* street windows along the left wall */}
            <line x1={iso(0, 0.1)[0] + ox} y1={iso(0, 0.1)[1] + oy} x2={iso(0, 1.9)[0] + ox} y2={iso(0, 1.9)[1] + oy}
              stroke="#8FCBE3" strokeWidth={3} strokeLinecap="round" />
            {/* entrance (floor 1) / balcony door on the front wall */}
            <line x1={iso(2.3, ROWS)[0] + ox} y1={iso(2.3, ROWS)[1] + oy} x2={iso(3.5, ROWS)[0] + ox} y2={iso(3.5, ROWS)[1] + oy}
              stroke={f.floor === 1 ? '#EE3124' : '#7CC49A'} strokeWidth={3} strokeLinecap="round" />

            {/* floor 1: kitchen (steel counters) + reception counter in front of it */}
            {f.floor === 1 && (
              <>
                <polygon points={pts([iso(3.1, 0.1), iso(5.9, 0.1), iso(5.9, 0.85), iso(3.1, 0.85)], ox, oy)} fill="#E4E2DD" stroke="#B9BFC6" strokeWidth={0.6} />
                <Block x={3.2} y={0.12} w={2.6} d={0.28} h={8} top="#D9DDE2" side="#9EA6AF" ox={ox} oy={oy} />
                <Block x={3.6} y={0.95} w={1.6} d={0.22} h={7} top="#F4EFE6" side="#C9A47A" ox={ox} oy={oy} />
              </>
            )}

            {/* floor 2: Christmas check-in corner (back-left) */}
            {f.floor === 2 && (() => {
              const [tx, ty] = iso(1.0, 0.45);
              return (
                <>
                  <Block x={0.15} y={0.08} w={1.7} d={0.12} h={16} top="#7A1F1A" side="#4A0F0C" ox={ox} oy={oy} />
                  <polygon points={`${tx + ox},${ty + oy - 26} ${tx + ox - 8},${ty + oy - 2} ${tx + ox + 8},${ty + oy - 2}`} fill="#2F6B3C" />
                  <circle cx={tx + ox} cy={ty + oy - 27} r={2} fill="#F3C969" />
                  <circle cx={tx + ox - 3} cy={ty + oy - 12} r={1.2} fill="#EE3124" />
                  <circle cx={tx + ox + 3} cy={ty + oy - 7} r={1.2} fill="#F3C969" />
                </>
              );
            })()}

            {/* tables */}
            {f.tables.slice(0, COLS * ROWS - 1).map((t, i) => {
              const [cx, cy] = tableSlot(i, f.floor);
              const c = statusColor(t.status);
              return (
                <Block key={t.id} x={cx + 0.2} y={cy + 0.2} w={0.6} d={0.6} h={6}
                  top={t.matched ? '#F3C969' : c.top} side={t.matched ? '#B98A2E' : c.side} ox={ox} oy={oy} />
              );
            })}

            {/* floor label */}
            <g transform={`translate(${(lx + ox + 12).toFixed(1)} ${(ly + oy - 2).toFixed(1)})`}>
              <text textAnchor="start" className="iso-floor-label" fill={isActive ? '#EE3124' : '#3A3229'}>
                Tầng {f.floor}
              </text>
              <text y={14} textAnchor="start" className="iso-floor-meta" fill={isActive ? '#C0271E' : '#776B5A'}>
                {free} trống · {occupied} khách
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
