import React from 'react';
import { TableStatus } from '../types';
import { ArrowUpRight } from 'lucide-react';

/**
 * Minimal flat floor plan: a thin-lined room outline (street window on the left wall,
 * entrance / balcony door on the front wall), simple tables with chair ticks, and the
 * fixed features of each floor (kitchen & reception, Christmas corner, stairs).
 * Layout is shared with the 3D view and the building overview via tableSlot().
 */

export type RoomTable = {
  table: any;
  simStatus: string;
  booking?: any;
  session?: any;
  matched: boolean; // highlighted by the current search (others are never dimmed)
};

export const FLOOR_COLS = 6;

/**
 * Per-floor layout on the 6×2 room grid (street windows run along the LEFT wall):
 *  - floor 1: 3 + 3 tables, kitchen & reception take the right half
 *  - floor 2: 4 + 5 tables, the Christmas check-in corner takes the back-left corner (row 1, cols 1–2)
 *  - floors 3–4: 6 + 5 tables, stairs in the last slot of row 2
 */
export const tablesPerRow = (floor: number) => (floor === 1 ? 3 : floor === 2 ? 4 : FLOOR_COLS);

/** Floor 2 keeps its two back-left slots for the Christmas check-in corner. */
export const rowOffset = (floor: number, row: number) => (floor === 2 && row === 0 ? 2 : 0);

/** Grid slot (col,row) of a table on the 6×2 room grid. */
export function tableSlot(index: number, floor: number): [number, number] {
  const per = tablesPerRow(floor);
  return index < per ? [index + rowOffset(floor, 0), 0] : [index - per, 1];
}

/** Where a table sits in the room → human description shown on the plan. */
export function getTableZone(index: number, floor: number): { label: string; icon: 'window' | 'door' | 'stairs' | 'leaf' | 'center' } {
  const [col, row] = tableSlot(index, floor);
  // street windows are on the left wall → first column
  if (col === 0) return row === 0 ? { label: 'Góc cửa sổ', icon: 'window' } : { label: 'Cạnh cửa sổ', icon: 'window' };
  if (floor === 1) {
    if (row === 0) return col === 2 ? { label: 'Gần quầy lễ tân', icon: 'center' } : { label: 'Góc yên tĩnh', icon: 'center' };
    return col === 2 ? { label: 'Gần lối vào', icon: 'door' } : { label: 'Giữa phòng', icon: 'center' };
  }
  if (floor === 2 && row === 0 && col === 2) return { label: 'Cạnh góc check-in', icon: 'leaf' };
  if (row === 0) return { label: 'Góc yên tĩnh', icon: 'center' };
  if (col === 4) return { label: 'Cạnh cầu thang', icon: 'stairs' };
  if (col === 2 || col === 3) return { label: 'Gần ban công', icon: 'leaf' };
  return { label: 'Giữa phòng', icon: 'center' };
}

// ---------- status styling (minimal: colour only) ----------
type Look = { label: string; table: string; text: string; chair: string; dot: string };
const lookOf = (simStatus: string, hasBooking: boolean): Look => {
  if (simStatus === 'BOOKED' && hasBooking) return { label: 'Đặt trước', table: 'bg-[#F4EFFE] border-[#C9B6F6]', text: 'text-[#5B33B5]', chair: 'bg-[#C9B6F6]', dot: 'bg-[#8B5CF6]' };
  if (simStatus === 'LOCKED_PREP') return { label: 'Đã khoá', table: 'bg-[#FDF0EE] border-[#F3B8B0]', text: 'text-[#C0271E]', chair: 'bg-[#F3B8B0]', dot: 'bg-[#EE3124]' };
  if (simStatus === TableStatus.CO_KHACH) return { label: 'Có khách', table: 'bg-[#EE3124] border-[#EE3124]', text: 'text-white', chair: 'bg-[#EE3124]', dot: 'bg-[#EE3124]' };
  if (simStatus === TableStatus.DANG_DON) return { label: 'Đang dọn', table: 'bg-[#FFF4E8] border-[#F5C69A]', text: 'text-[#B45309]', chair: 'bg-[#F5C69A]', dot: 'bg-[#F97316]' };
  if (simStatus === TableStatus.CHUAN_BI) return { label: 'Chuẩn bị', table: 'bg-[#FFFAE6] border-[#EBD37A]', text: 'text-[#854D0E]', chair: 'bg-[#EBD37A]', dot: 'bg-[#EAB308]' };
  return { label: 'Trống', table: 'bg-white border-[#DCCFBC]', text: 'text-gray-900', chair: 'bg-[#E7DDCC]', dot: 'bg-[#10B981]' };
};

function TableSpot({ item, index, floor, onClick }: { item: RoomTable; index: number; floor: number; onClick: () => void; key?: React.Key }) {
  const { table, simStatus, booking, session, matched } = item;
  const lk = lookOf(simStatus, !!booking);
  const zone = getTableZone(index, floor);
  const seats = Math.max(2, Math.min(table.Suc_chua || 4, 10));
  const ends = seats >= 8 ? 2 : 0;
  const perSide = Math.ceil((seats - ends) / 2);
  const bottom = seats - ends - perSide;
  const w = 30 + perSide * 18;
  const busy = simStatus === TableStatus.CO_KHACH;
  const guests = session ? session.So_khach || 0 : 0;
  const filledUpTo = busy ? guests : 0;
  const endChair = busy ? (filledUpTo > perSide + bottom ? lk.chair : 'bg-[#E7DDCC]') : lk.chair;

  let n = 0;
  const chairs = (count: number) => (
    <div className="flex justify-center gap-[7px]" style={{ width: w }}>
      {Array.from({ length: count }, () => {
        const i = n++;
        return <span key={i} className={`block w-[11px] h-[4px] rounded-full ${i < filledUpTo ? lk.chair : busy ? 'bg-[#E7DDCC]' : lk.chair}`} />;
      })}
    </div>
  );

  const line1 = session
    ? `${guests} khách · ${new Date(session.Thoi_gian_bat_dau).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
    : booking
      ? `Đặt ${booking.Gio_dat}`
      : `${table.Suc_chua} ghế`;
  const line2 = booking && !session ? booking.Ten_khach_hang : zone.label;

  const tip = [
    `Bàn ${table.Ma_ban} · ${table.Suc_chua} ghế · ${zone.label}`,
    lk.label,
    session ? `Tạm tính ${(session.orderTotal || 0).toLocaleString()}đ` : '',
  ].filter(Boolean).join('\n');

  return (
    <button
      onClick={onClick}
      title={tip}
      id={`table-trigger-${table.Ma_ban}`}
      className={`group flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl cursor-pointer transition hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-[#D4A85A] ${matched ? 'bg-[#FFF8E6] ring-2 ring-[#D4A85A]' : ''}`}
    >
      <div className="flex flex-col items-center gap-[4px]">
        {chairs(perSide)}
        <div className="flex items-center gap-[4px]">
          {ends > 0 && <span className={`block w-[4px] h-[11px] rounded-full ${endChair}`} />}
          <div
            className={`relative h-[38px] rounded-lg border flex items-center justify-center transition group-hover:-translate-y-0.5 group-hover:shadow-[0_6px_14px_-6px_rgb(60_42_12/0.35)] ${lk.table}`}
            style={{ width: w }}
          >
            <span className={`font-display text-[15px] font-semibold leading-none ${lk.text}`}>{table.Ma_ban}</span>
          </div>
          {ends > 0 && <span className={`block w-[4px] h-[11px] rounded-full ${endChair}`} />}
        </div>
        {chairs(bottom)}
      </div>
      <div className="flex flex-col items-center leading-tight max-w-full px-1">
        <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-gray-800 whitespace-nowrap">
          <span className={`shrink-0 w-1.5 h-1.5 rounded-full ${lk.dot}`} />
          {line1}
        </span>
        <span className="text-[10.5px] text-gray-500 truncate max-w-full">{line2}</span>
      </div>
    </button>
  );
}

/** Simple feature block (kitchen, stairs, check-in…) in the same visual language. */
const Feature = ({ className = '', children }: { className?: string; children: React.ReactNode }) => (
  <div className={`rounded-xl border border-[#E3D8C6] flex flex-col items-center justify-center text-center px-3 py-3 ${className}`}>
    {children}
  </div>
);

export default function FloorPlanRoom({
  floor,
  items,
  onTableClick,
}: {
  floor: number;
  items: RoomTable[];
  onTableClick: (tableId: string) => void;
}) {
  const per = tablesPerRow(floor);
  const row1 = items.slice(0, per);
  const row2 = items.slice(per);
  const grid = { gridTemplateColumns: `repeat(${FLOOR_COLS}, minmax(0, 1fr))` };

  const stairs = (
    <Feature className="bg-[repeating-linear-gradient(0deg,#FBF8F3_0_9px,#E9DFCF_9px_10px)]">
      <span className="font-display text-[13px] font-semibold text-gray-800 bg-[#FBF8F3]/90 px-2 rounded">Cầu thang</span>
      <span className="mt-0.5 text-[10.5px] text-gray-500 bg-[#FBF8F3]/90 px-1.5 rounded flex items-center gap-0.5">
        <ArrowUpRight size={11} className="text-[#EE3124]" />
        {floor < 4 ? `Lên tầng ${floor + 1}` : 'Tầng thượng'}
      </span>
    </Feature>
  );

  return (
    <div className="overflow-x-auto hide-scrollbar">
      <div className="floor-enter relative min-w-[760px] px-7 pt-6 pb-7" key={floor}>
        {/* wall captions */}
        <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[10px] uppercase tracking-[0.24em] text-gray-400">Tường trang trí</span>
        <span className="absolute left-1 top-1/2 -translate-y-1/2 -rotate-180 [writing-mode:vertical-rl] text-[10px] uppercase tracking-[0.24em] text-[#5E9BB5]">Cửa sổ hướng phố</span>
        <span className="absolute bottom-1 text-[10px] uppercase tracking-[0.24em] text-gray-400" style={{ left: floor === 1 ? '50%' : '45%', transform: 'translateX(-50%)' }}>
          {floor === 1 ? 'Lối vào' : 'Ban công'}
        </span>

        {/* ROOM OUTLINE */}
        <div className="relative rounded-2xl border-[1.5px] border-[#CDBFA8] bg-[#FBF8F3] bg-[radial-gradient(circle,rgb(150_125_90/0.10)_1px,transparent_1px)] bg-[size:18px_18px]">
          {/* street window: the whole left wall */}
          <span className="absolute -left-[3px] top-4 bottom-4 w-[5px] rounded-full bg-[#BFE0EE] shadow-[0_0_10px_rgb(150_205_230/0.8)]" />
          {/* door / balcony opening on the front wall */}
          <span
            className="absolute -bottom-[3px] h-[5px] rounded-full"
            style={{
              left: floor === 1 ? '42%' : '36%',
              width: floor === 1 ? '16%' : '18%',
              background: floor === 1 ? '#EE3124' : '#9ED3B1',
            }}
          />

          <div className="px-4 py-4 space-y-2">
            {/* ROW 1 — back wall */}
            <div className="grid gap-2" style={grid}>
              {floor === 2 && (
                <Feature className="col-span-2 bg-[#FBF1EF] border-[#EBC9C2]">
                  <span className="text-[26px] leading-none">🎄</span>
                  <span className="mt-1 font-display text-[14px] font-semibold text-[#8E2620]">Góc check-in Giáng sinh</span>
                  <span className="text-[10.5px] text-gray-500">Phông Merry Christmas · cây thông</span>
                </Feature>
              )}
              {row1.map((it, i) => (
                <TableSpot key={it.table.Ma_ban} item={it} index={i} floor={floor} onClick={() => onTableClick(it.table.Ma_ban)} />
              ))}
              {floor === 1 && (
                <Feature className="col-span-3 bg-[#F4F4F2] items-stretch">
                  <div className="flex items-baseline justify-between w-full">
                    <span className="font-display text-[14px] font-semibold text-gray-800">Bếp</span>
                    <span className="text-[10.5px] text-gray-500">Nấu · sơ chế · rửa</span>
                  </div>
                  <div className="mt-2 w-full h-8 rounded-lg bg-white border border-[#DCCFBC] flex items-center justify-center gap-2">
                    <span className="font-display text-[13px] font-semibold text-gray-900">Quầy lễ tân</span>
                    <span className="text-[10.5px] text-gray-500">đón khách · thanh toán</span>
                  </div>
                </Feature>
              )}
            </div>

            {/* aisle */}
            <div className="flex items-center gap-3 px-2">
              <span className="flex-1 border-t border-dashed border-[#DCCFBC]" />
              <span className="text-[10px] uppercase tracking-[0.3em] text-gray-400">Lối đi</span>
              <span className="flex-1 border-t border-dashed border-[#DCCFBC]" />
            </div>

            {/* ROW 2 — front */}
            <div className="grid gap-2" style={grid}>
              {row2.map((it, i) => (
                <TableSpot key={it.table.Ma_ban} item={it} index={per + i} floor={floor} onClick={() => onTableClick(it.table.Ma_ban)} />
              ))}
              {floor === 1 && (
                <Feature className="col-span-2 border-dashed bg-transparent">
                  <span className="font-display text-[13px] font-semibold text-gray-800">Sảnh đón khách</span>
                  <span className="text-[10.5px] text-gray-500">ghế chờ · lối vào</span>
                </Feature>
              )}
              {stairs}
            </div>
          </div>
        </div>

        {/* legend */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11px] text-gray-500">
          {[
            ['bg-[#10B981]', 'Trống'],
            ['bg-[#EE3124]', 'Có khách'],
            ['bg-[#8B5CF6]', 'Đặt trước'],
            ['bg-[#F97316]', 'Đang dọn'],
          ].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${c}`} />{l}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
