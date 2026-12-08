/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useRestaurantStore } from '../data/store';
import { TableStatus, OrderItemStatus } from '../types';
import Building3D, { BuildingFloor } from './Building3D';
import FloorPlanRoom from './FloorPlanRoom';
import Floor3DView from './Floor3DView';
import { niceDishName, fmtElapsed, ITEM_STATUS, tableOfOrderLine } from './SharedUI';
import { Bell, Check, CheckCheck, Flame, Clock, X, UtensilsCrossed } from 'lucide-react';

const niceName = niceDishName;
const ago = (iso: string) => (fmtElapsed(iso) === "vừa xong" ? "Vừa gọi" : `Gọi ${fmtElapsed(iso)} trước`);
const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));

export default function WaiterDashboard() {
  const { tables, sessions, orders, orderDetails, dishes, reservations, updateOrderItemStatus, addToast } = useRestaurantStore();

  const [activeFloor, setActiveFloor] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'ready' | 'cooking' | 'served'>('ready');
  const [tableFilter, setTableFilter] = useState<string | null>(null);
  const [floorView, setFloorView] = useState<'3d' | '2d'>(() => {
    try { return localStorage.getItem('giakhanh_floorView') === '2d' ? '2d' : '3d'; } catch { return '3d'; }
  });

  // Which table an order line belongs to: order → session → table
  const tableOf = (od: typeof orderDetails[0]) => tableOfOrderLine(od, orders, sessions);

  const readyItems = orderDetails.filter(od => od.Trang_thai_mon === OrderItemStatus.DA_HOAN_THANH);
  const cookingItems = orderDetails.filter(
    od => od.Trang_thai_mon === OrderItemStatus.DANG_CHE_BIEN || od.Trang_thai_mon === OrderItemStatus.DANG_CHO
  );

  // Dishes already brought to the table today (kept visible so the waiter can look back)
  const todayKey = new Date().toDateString();
  const servedItems = orderDetails.filter(
    od => od.Trang_thai_mon === OrderItemStatus.DA_PHUC_VU && new Date(od.Thoi_gian_dat).toDateString() === todayKey
  );

  // Group lines by table, oldest first (the table that has waited longest is served first)
  const groupByTable = (items: typeof orderDetails) => {
    const map = new Map<string, typeof orderDetails>();
    items.forEach(it => {
      const t = tableOf(it);
      map.set(t, [...(map.get(t) || []), it]);
    });
    return [...map.entries()]
      .map(([table, lines]) => ({
        table,
        lines: [...lines].sort((a, b) => a.Thoi_gian_dat.localeCompare(b.Thoi_gian_dat)),
        oldest: lines.reduce((m, l) => (l.Thoi_gian_dat < m ? l.Thoi_gian_dat : m), lines[0].Thoi_gian_dat),
      }))
      .sort((a, b) => a.oldest.localeCompare(b.oldest));
  };

  const readyByTable = groupByTable(readyItems);
  const readyTables = new Set(readyByTable.map(g => g.table));
  const tabItems = activeTab === 'ready' ? readyItems : activeTab === 'cooking' ? cookingItems : servedItems;
  const shownGroups = groupByTable(tabItems)
    .filter(g => !tableFilter || g.table === tableFilter)
    .sort((a, b) => (activeTab === 'served' ? b.oldest.localeCompare(a.oldest) : 0)); // served: newest first

  const serve = async (lines: typeof orderDetails, table: string) => {
    const results = await Promise.all(
      lines.map(l => updateOrderItemStatus(l.Ma_detail_id, OrderItemStatus.DA_PHUC_VU, { silent: true }))
    );
    const failed = results.find(r => !r.success);
    if (failed) {
      addToast(failed.error || 'Không cập nhật được món.', 'error');
      return;
    }
    const first = dishes.find(d => d.Ma_mon === lines[0].Ma_mon);
    addToast(
      lines.length === 1
        ? `Đã lên món “${niceName(first?.Ten_mon || 'món')}” cho bàn ${table}`
        : `Đã lên ${lines.length} món cho bàn ${table}`,
      'success'
    );
  };

  // ---- floor map (same building / 3D / flat plan as the reception page, read-only) ----
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const upcomingBooking = (tableId: string) =>
    reservations.find(r => {
      if (r.Ma_ban !== tableId || r.Ngay_dat !== todayStr || r.Trang_thai !== 'Chờ đến') return false;
      const [h, m] = r.Gio_dat.split(':').map(Number);
      const diff = h * 60 + m - nowMin;
      return diff >= -30 && diff <= 120;
    });
  const statusOf = (t: typeof tables[0]) => {
    if (t.Trang_thai === TableStatus.CO_KHACH) return TableStatus.CO_KHACH;
    return upcomingBooking(t.Ma_ban) ? 'BOOKED' : t.Trang_thai;
  };
  const activeSession = (tableId: string) => sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');

  const floorSummaries: BuildingFloor[] = [1, 2, 3, 4].map(floor => ({
    floor,
    tables: tables
      .filter(t => t.Tang === floor)
      .map(t => ({ id: t.Ma_ban, status: statusOf(t), matched: readyTables.has(t.Ma_ban) })),
  }));

  const roomItems = tables
    .filter(t => t.Tang === activeFloor)
    .map(table => ({
      table,
      simStatus: statusOf(table),
      booking: upcomingBooking(table.Ma_ban),
      session: activeSession(table.Ma_ban),
      matched: readyTables.has(table.Ma_ban),
    }));

  const floorStats = roomItems.reduce(
    (acc, it) => {
      if (it.simStatus === TableStatus.CO_KHACH) acc.busy++;
      else if (it.simStatus === TableStatus.TRONG) acc.free++;
      return acc;
    },
    { busy: 0, free: 0 }
  );

  const pickTable = (tableId: string) => {
    setTableFilter(prev => (prev === tableId ? null : tableId));
    if (!readyTables.has(tableId) && activeTab === 'ready') {
      const cooking = cookingItems.some(it => tableOf(it) === tableId);
      if (cooking) setActiveTab('cooking');
    }
  };

  const jumpToTable = (tableId: string) => {
    const t = tables.find(x => x.Ma_ban === tableId);
    if (t) setActiveFloor(t.Tang);
  };

  // ---- render helpers ----
  const renderLine = (line: typeof orderDetails[0], ready: boolean, table: string) => {
    const dish = dishes.find(d => d.Ma_mon === line.Ma_mon);
    const cooking = line.Trang_thai_mon === OrderItemStatus.DANG_CHE_BIEN;
    return (
      <li key={line.Ma_detail_id} className="flex items-center gap-3 py-2.5">
        <div className="w-11 h-11 rounded-lg overflow-hidden bg-gray-100 shrink-0">
          {dish?.Anh_mon && <img src={dish.Anh_mon} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-gray-900 truncate">
            <span className="text-[#EE3124] mr-1">{line.So_luong}×</span>
            {niceName(dish?.Ten_mon || 'Món ăn')}
          </p>
          <p className="text-[11.5px] text-gray-500 truncate">
            {line.Ghi_chu ? <>Ghi chú: <span className="text-amber-700">{line.Ghi_chu}</span></> : ago(line.Thoi_gian_dat)}
          </p>
        </div>
        {ready ? (
          <button
            onClick={() => serve([line], table)}
            className="shrink-0 h-9 px-3 rounded-full border border-gray-200 bg-white text-[12px] font-medium text-gray-700 hover:border-emerald-300 hover:text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1 cursor-pointer transition"
          >
            <Check size={14} /> Lên món
          </button>
        ) : (
          <span className={`shrink-0 h-7 px-2.5 rounded-full border text-[11.5px] font-medium inline-flex items-center gap-1 ${ITEM_STATUS[line.Trang_thai_mon].chip}`}>
            {cooking ? <Flame size={12} /> : line.Trang_thai_mon === OrderItemStatus.DA_PHUC_VU ? <Check size={12} /> : <Clock size={12} />} {ITEM_STATUS[line.Trang_thai_mon].label}
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4 text-sm" id="waiter-dashboard">
      {/* 1. HEADER — same language as the reception toolbar */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-4 py-3 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="font-display text-xl font-semibold text-gray-900 leading-tight">Lên món</h2>
          <p className="text-[12.5px] text-gray-500">Bếp nấu xong món nào, món đó hiện ở đây kèm số bàn để lên món.</p>
        </div>
        <div className="flex items-center gap-1.5 text-[12px]">
          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-red-50 text-[#C0271E] border border-red-100">
            <span className={`w-1.5 h-1.5 rounded-full bg-[#EE3124] ${readyItems.length ? 'animate-pulse' : ''}`} />
            {readyItems.length} món chờ lên
          </span>
          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
            <Flame size={12} /> {cookingItems.length} trong bếp
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-4 items-start">
        {/* 2. QUEUE — grouped by table */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 xl:sticky xl:top-0" id="waiter-queue">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center rounded-full bg-gray-100 p-1 gap-1" role="tablist">
              {([
                ['ready', 'Chờ lên món', readyItems.length],
                ['cooking', 'Trong bếp', cookingItems.length],
                ['served', 'Đã lên món', servedItems.length],
              ] as const).map(([k, l, n]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={activeTab === k}
                  onClick={() => setActiveTab(k)}
                  className={`h-9 px-3 rounded-full text-[13px] cursor-pointer whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                    activeTab === k ? 'bg-white text-gray-900 font-semibold shadow-sm' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {l}
                  <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] inline-flex items-center justify-center ${
                    activeTab === k && k === 'ready' && n > 0 ? 'bg-[#EE3124] text-white' : 'bg-gray-200 text-gray-700'
                  }`}>{n}</span>
                </button>
              ))}
            </div>
            {tableFilter && (
              <button
                onClick={() => setTableFilter(null)}
                className="h-8 pl-3 pr-2 rounded-full bg-gray-900 text-white text-[12px] inline-flex items-center gap-1 cursor-pointer"
                title="Bỏ lọc bàn"
              >
                Bàn {tableFilter} <X size={13} />
              </button>
            )}
          </div>

          {shownGroups.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-gray-50 border border-gray-150 flex items-center justify-center mb-3">
                {activeTab === 'ready' ? <Bell size={20} className="text-gray-400" /> : <UtensilsCrossed size={20} className="text-gray-400" />}
              </div>
              <p className="font-display text-[15px] font-semibold text-gray-800">
                {activeTab === 'ready' ? 'Chưa có món nào chờ lên' : activeTab === 'served' ? 'Hôm nay chưa lên món nào' : 'Bếp đang rảnh'}
              </p>
              <p className="text-[12px] text-gray-500 mt-0.5">
                {tableFilter ? `Bàn ${tableFilter} không có món ở mục này.` : activeTab === 'ready' ? 'Món bếp làm xong sẽ hiện ở đây.' : activeTab === 'served' ? 'Món đã lên cho khách trong ngày sẽ hiện ở đây.' : 'Chưa có món nào đang chờ hoặc đang nấu.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-none xl:max-h-[calc(100vh-220px)] overflow-y-auto hide-scrollbar">
              {shownGroups.map(g => {
                const ready = activeTab === 'ready';
                const t = tables.find(x => x.Ma_ban === g.table);
                const wait = minutesSince(g.oldest);
                return (
                  <article
                    key={g.table}
                    className={`rounded-xl border ${ready ? 'border-red-100 bg-[#FFFBFA]' : 'border-gray-200 bg-white'} px-3.5 pt-3 pb-1`}
                  >
                    <header className="flex items-center gap-2.5">
                      <button
                        onClick={() => jumpToTable(g.table)}
                        className={`h-9 min-w-[52px] px-2.5 rounded-lg font-display text-[16px] font-semibold cursor-pointer ${
                          ready ? 'bg-[#EE3124] text-white' : 'bg-gray-100 text-gray-900'
                        }`}
                        title="Xem trên sơ đồ"
                      >
                        {g.table}
                      </button>
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="text-[12.5px] text-gray-800 font-medium">
                          {t ? `Tầng ${t.Tang}` : 'Bàn'} · {g.lines.length} món
                        </p>
                        <p className={`text-[11.5px] ${ready && wait >= 5 ? 'text-[#C0271E]' : 'text-gray-500'}`}>
                          {ready ? (fmtElapsed(g.oldest) === "vừa xong" ? "Vừa nấu xong" : `Đã chờ ${fmtElapsed(g.oldest)}`) : ago(g.oldest)}
                        </p>
                      </div>
                      {ready && g.lines.length > 1 && (
                        <button
                          onClick={() => serve(g.lines, g.table)}
                          className="h-9 px-3.5 rounded-full bg-[#EE3124] hover:bg-[#C0271E] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition"
                        >
                          <CheckCheck size={15} /> Lên hết
                        </button>
                      )}
                    </header>
                    <ul className="divide-y divide-gray-100 mt-1.5">{g.lines.map(l => renderLine(l, ready, g.table))}</ul>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. FLOOR MAP — same components as the reception page (view only) */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5 min-w-0 space-y-4" id="architectural-blueprint-desk">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex items-center gap-3">
              <h3 className="font-display text-xl font-semibold text-gray-900">Tầng {activeFloor}</h3>
              <div className="flex items-center gap-1.5 text-[12px]">
                <span className="inline-flex items-center px-2.5 h-7 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">{floorStats.free} trống</span>
                <span className="inline-flex items-center px-2.5 h-7 rounded-full bg-red-50 text-[#C0271E] border border-red-100">{floorStats.busy} có khách</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-gray-200 bg-gray-50 p-1 gap-1">
                {([['3d', '3D'], ['2d', 'Sơ đồ phẳng']] as const).map(([k, l]) => (
                  <button
                    key={k}
                    onClick={() => { setFloorView(k); try { localStorage.setItem('giakhanh_floorView', k); } catch {} }}
                    className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap ${floorView === k ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-600 hover:bg-white'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="flex items-center rounded-full border border-gray-200 bg-gray-50 p-1 gap-1">
                {[1, 2, 3, 4].map(floor => {
                  const pending = floorSummaries[floor - 1].tables.filter(t => t.matched).length;
                  return (
                    <button
                      key={floor}
                      onClick={() => setActiveFloor(floor)}
                      className={`relative h-8 min-w-[64px] px-3 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap ${
                        activeFloor === floor ? 'bg-[#EE3124] text-white shadow-sm' : 'text-gray-600 hover:bg-white'
                      }`}
                    >
                      Tầng {floor}
                      {pending > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#E0B24F] text-white text-[10px] leading-4 text-center">{pending}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-4 items-start">
            <div className="hidden lg:block">
              <Building3D floors={floorSummaries} activeFloor={activeFloor} onSelect={setActiveFloor} />
              <p className="mt-2 text-[11.5px] text-gray-500 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F3C969] border border-[#B98A2E]" /> Bàn có món chờ lên
              </p>
            </div>
            <div className="min-w-0">
              {floorView === '3d' ? (
                <Floor3DView floor={activeFloor} items={roomItems} onTableClick={pickTable} />
              ) : (
                <FloorPlanRoom floor={activeFloor} items={roomItems} onTableClick={pickTable} />
              )}
            </div>
          </div>
          <p className="text-[12px] text-gray-500">
            Viền vàng = bàn có món chờ lên. Bấm vào bàn để chỉ xem món của bàn đó.
          </p>
        </section>
      </div>
    </div>
  );
}
