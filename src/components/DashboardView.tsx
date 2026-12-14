/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useRestaurantStore } from '../data/store';
import { 
  TrendingUp, 
  FileText, 
  Users, 
  AlertTriangle, 
  ChevronRight, 
  Calendar, 
  Download, 
  BarChart3, 
  PieChart, 
  Check, 
  ShieldAlert, 
  ArrowRightLeft, 
  Plus, 
  Eye,
  Upload
} from 'lucide-react';

export default function DashboardView({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { orders, orderDetails, tables, materials, importReceipts, logs, dishes, categories, sessions, addToast, updateOrderInvoice } = useRestaurantStore();

  const [activeReportTab, setActiveReportTab] = useState<'revenue' | 'orders' | 'inventory' | 'materials' | 'materials_report' | 'staff_report' | 'logs'>('revenue');
  const [logSearch, setLogSearch] = useState('');

  // Ngày theo giờ địa phương (không dùng toISOString vì là giờ UTC: 00:00–07:00 sẽ lệch 1 ngày)
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const localDateOf = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? String(iso).split('T')[0] : toLocalDateStr(d);
  };
  const parseLocalDate = (str: string) => {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  const todayStr = toLocalDateStr(new Date());

  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toLocalDateStr(d);
  });
  const [toDate, setToDate] = useState(() => toLocalDateStr(new Date()));
  
  const [isExporting, setIsExporting] = useState(false);
  const [selectedInvoiceImage, setSelectedInvoiceImage] = useState<string | null>(null);
  const [selectedInvoiceNumber, setSelectedInvoiceNumber] = useState<string>('');
  const [selectedOrderDetailsForModal, setSelectedOrderDetailsForModal] = useState<any>(null);

  const [materialReportData, setMaterialReportData] = useState<any[]>([]);
  const [staffReportData, setStaffReportData] = useState<any[]>([]);
  const [isReportLoading, setIsReportLoading] = useState(false);

  React.useEffect(() => {
    setIsReportLoading(true);
    // Fetch Material Report
    fetch(`/api/reports/materials?from=${fromDate}&to=${toDate}`)
      .then(res => res.json())
      .then(data => setMaterialReportData(data))
      .catch(e => {});

    // Fetch Staff Report
    fetch(`/api/reports/staff?from=${fromDate}&to=${toDate}`)
      .then(res => res.json())
      .then(data => setStaffReportData(data))
      .catch(e => {})
      .finally(() => setIsReportLoading(false));
  }, [fromDate, toDate]);

  // Filter orders by date range
  const filteredOrders = orders.filter(o => {
    const orderDate = localDateOf(o.Thoi_gian);
    return orderDate >= fromDate && orderDate <= toDate;
  });

  // Stats calculate (so sánh với hôm qua bằng dữ liệu thật)
  const revenueOnDate = (dateStr: string) =>
    orders.filter(o => localDateOf(o.Thoi_gian) === dateStr).reduce((sum, o) => sum + o.Tong_tien, 0);
  const totalRevenueToday = revenueOnDate(todayStr);
  const yesterdayStr = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return toLocalDateStr(d); })();
  const totalRevenueYesterday = revenueOnDate(yesterdayStr);
  const revenueCompareText = (() => {
    if (totalRevenueYesterday === 0) {
      return totalRevenueToday > 0 ? 'Hôm qua chưa có doanh thu' : 'Hôm nay và hôm qua chưa có doanh thu';
    }
    const pct = ((totalRevenueToday - totalRevenueYesterday) / totalRevenueYesterday) * 100;
    const arrow = pct > 0 ? '↑' : pct < 0 ? '↓' : '=';
    return `${arrow} ${Math.abs(pct).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với hôm qua`;
  })();
  const sessionTableOf = (sessionId: string) => sessions.find(s => s.Ma_phien === sessionId)?.Ma_ban || '—';

  const activeTablesCount = tables.filter(t => t.Trang_thai === 'co_khach').length;
  const totalTables = tables.length;
  const isActiveMaterial = (material: typeof materials[number]) => material.Trang_thai !== 'Ngừng hoạt động';
  const activeMaterials = materials.filter(isActiveMaterial);
  
  // Cùng ngưỡng với nút cảnh báo đầu trang, màn Kho và Bếp: tồn <= tối thiểu
  const isBelowMin = (m: { Ton_kho_hien_tai: number; Ton_kho_toi_thieu: number }) => m.Ton_kho_hien_tai <= m.Ton_kho_toi_thieu;
  const depletedMaterials = activeMaterials.filter(isBelowMin);
  const depletedCount = depletedMaterials.length;

  const totalRevenue = filteredOrders.reduce((sum, o) => sum + o.Tong_tien, 0);
  const totalOrdersCount = filteredOrders.length;
  const avgOrderVal = totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0;
  const totalGuestsServed = totalOrdersCount * 3;

  // Xuất CSV của tab đang xem (tải bằng fetch để gửi kèm token đăng nhập)
  const exportTypeOfTab = (tab: typeof activeReportTab) =>
    tab === 'revenue' || tab === 'orders' ? 'revenue'
    : tab === 'staff_report' || tab === 'logs' ? 'staff'
    : 'materials';
  const handleExport = async () => {
    setIsExporting(true);
    const exportType = exportTypeOfTab(activeReportTab);
    try {
      const res = await fetch(`/api/reports/export?type=${exportType}&from=${fromDate}&to=${toDate}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bao_cao_${exportType}_${fromDate}_den_${toDate}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addToast(`Đã xuất báo cáo ${exportType === 'revenue' ? 'doanh thu' : exportType === 'materials' ? 'nguyên vật liệu' : 'nhân sự'} (CSV) thành công.`, 'success');
    } catch {
      addToast('Xuất báo cáo thất bại. Vui lòng thử lại.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Các ngày trong khoảng lọc; nếu dài hơn 31 ngày thì vẽ 31 ngày gần nhất (luôn có ngày "Đến ngày")
  const MAX_CHART_DAYS = 31;
  const getDatesInRange = (startStr: string, endStr: string) => {
    const dates: string[] = [];
    const start = parseLocalDate(startStr);
    const current = parseLocalDate(endStr);
    while (current >= start && dates.length < MAX_CHART_DAYS) {
      dates.unshift(toLocalDateStr(current));
      current.setDate(current.getDate() - 1);
    }
    return dates;
  };

  const datesList = getDatesInRange(fromDate, toDate);
  const totalDaysInRange = Math.round((parseLocalDate(toDate).getTime() - parseLocalDate(fromDate).getTime()) / 86400000) + 1;
  const fmtDM = (str: string) => str.split('-').reverse().slice(0, 2).join('/');
  const chartTitle = totalDaysInRange > datesList.length
    ? `Biểu Đồ Doanh Thu ${datesList.length} Ngày Gần Nhất (${fmtDM(datesList[0])} – ${fmtDM(toDate)})`
    : `Biểu Đồ Doanh Thu ${datesList.length} Ngày (${fmtDM(fromDate)} – ${fmtDM(toDate)})`;

  // Cơ cấu doanh thu theo danh mục, tính từ chi tiết đơn trong khoảng lọc (bỏ món đã hủy)
  const DONUT_COLORS = ['#EE3124', '#F97316', '#0EA5E9', '#10B981', '#8B5CF6', '#9CA3AF'];
  const revenueStructure = (() => {
    const orderIds = new Set(filteredOrders.map(o => o.Ma_hd_dat_mon));
    const byCat = new Map<string, number>();
    orderDetails
      .filter(od => orderIds.has(od.Ma_hd_dat_mon) && od.Trang_thai_mon !== 'Đã hủy')
      .forEach(od => {
        const dish = dishes.find(d => d.Ma_mon === od.Ma_mon);
        const catName = categories.find(c => c.Ma_danh_muc === dish?.Ma_danh_muc)?.Ten_danh_muc || 'Khác';
        byCat.set(catName, (byCat.get(catName) || 0) + (od.Don_gia_tai_thoi_diem || 0) * od.So_luong);
      });
    const total = Array.from(byCat.values()).reduce((a, b) => a + b, 0);
    const sorted = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
    // Hiện riêng từng danh mục (tối đa 5), phần còn lại gộp "Khác"
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((sum, [, v]) => sum + v, 0);
    const segments = [...top, ...(rest > 0 ? [['Khác', rest] as [string, number]] : [])].map(([name, value], i) => ({
      name,
      value,
      pct: total > 0 ? Math.round((value / total) * 1000) / 10 : 0,
      color: DONUT_COLORS[i % DONUT_COLORS.length]
    }));
    return { total, segments };
  })();

  // Group revenue by day
  const dailyRevenues = datesList.map(dateStr => {
    const dayOrders = orders.filter(o => localDateOf(o.Thoi_gian) === dateStr);
    const dayRev = dayOrders.reduce((sum, o) => sum + o.Tong_tien, 0) / 1000000; // in Millions VND
    
    // Format label as DD/MM
    const parts = dateStr.split('-');
    const label = `${parts[2]}/${parts[1]}`;
    return { day: label, rev: dayRev };
  });

  const chartData = dailyRevenues.length > 0 ? dailyRevenues : [{ day: 'N/A', rev: 0 }];

  const maxValY = Math.max(...chartData.map(d => d.rev), 5) * 1.2;
  const height = 280;
  const width = 800;
  const points = chartData
    .map((d, i) => {
      const divisor = chartData.length > 1 ? chartData.length - 1 : 1;
      const x = (i * (width - 60)) / divisor + 30;
      const y = height - (d.rev * (height - 40)) / (maxValY || 1) - 20;
      // Filter out any NaN values to prevent malformed SVG attribute error
      if (isNaN(x) || isNaN(y) || !isFinite(x) || !isFinite(y)) {
        return `30,${height - 20}`;
      }
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="space-y-8 text-sm" id="dashboard-view-root">
      
      {/* 1. Header Row */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white p-6 rounded-2xl border border-gray-150 gap-4 shadow-sm" id="dashboard-header">
        <div>
          <h2 className="text-2xl font-display font-bold text-gray-900 tracking-tight">Báo Cáo & Tổng Quan</h2>
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          {/* Date Picker inputs */}
          <div className="flex items-center space-x-2 bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-xl text-xs font-semibold">
            <span className="text-[11px] font-semibold text-gray-450 shrink-0">Từ ngày:</span>
            <input
              type="date"
              value={fromDate}
              max={toDate}
              onChange={(e) => {
                if (e.target.value > toDate) {
                  alert('Ngày bắt đầu không được lớn hơn ngày kết thúc!');
                  return;
                }
                setFromDate(e.target.value);
              }}
              className="bg-transparent border-none focus:outline-none focus:ring-0 text-xs font-semibold cursor-pointer py-0.5"
            />
            <span className="text-gray-300">|</span>
            <span className="text-[11px] font-semibold text-gray-450 shrink-0">Đến ngày:</span>
            <input
              type="date"
              value={toDate}
              min={fromDate}
              max={todayStr}
              onChange={(e) => {
                if (e.target.value < fromDate) {
                  alert('Ngày kết thúc không được nhỏ hơn ngày bắt đầu!');
                  return;
                }
                if (e.target.value > todayStr) {
                  alert('Ngày kết thúc không được ở tương lai!');
                  return;
                }
                setToDate(e.target.value);
              }}
              className="bg-transparent border-none focus:outline-none focus:ring-0 text-xs font-semibold cursor-pointer py-0.5"
            />
          </div>
        </div>
      </div>

      {/* 2. Grid of 4 Key KPI widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" id="dashboard-stats-grid">
        {/* Doanh thu hôm nay */}
        <div className="bg-white p-6 rounded-2xl border border-gray-150 shadow-xs flex items-start space-x-4 relative overflow-hidden group">
          <div className="p-3.5 bg-green-50 text-green-600 rounded-xl group-hover:scale-105 transition duration-300">
            <TrendingUp size={22} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Doanh thu hôm nay</span>
            <span className="text-2xl font-mono font-bold text-gray-900 tracking-tight block">
              {totalRevenueToday.toLocaleString()}đ
            </span>
            <span className={`text-[10px] font-semibold block mt-1 ${totalRevenueToday < totalRevenueYesterday ? 'text-red-600' : 'text-green-600'}`}>
              {revenueCompareText}
            </span>
          </div>
        </div>

        {/* Số đơn hàng */}
        <div className="bg-white p-6 rounded-2xl border border-gray-150 shadow-xs flex items-start space-x-4 relative overflow-hidden group">
          <div className="p-3.5 bg-blue-50 text-blue-600 rounded-xl group-hover:scale-105 transition duration-300">
            <FileText size={22} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Số lượng hóa đơn</span>
            <span className="text-2xl font-mono font-bold text-gray-900 tracking-tight block">
              {totalOrdersCount} đơn
            </span>
            <span className="text-[10px] text-blue-600 font-semibold block mt-1">
              {totalOrdersCount > 0 ? `Bình quân ${avgOrderVal.toLocaleString()}đ/đơn` : 'Bình quân 0đ/đơn'}
            </span>
          </div>
        </div>

        {/* Số bàn đang phục vụ */}
        <div className="bg-white p-6 rounded-2xl border border-gray-150 shadow-xs flex items-start space-x-4 relative overflow-hidden group">
          <div className="p-3.5 bg-orange-50 text-orange-600 rounded-xl group-hover:scale-105 transition duration-300">
            <Users size={22} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Công suất bàn hiện tại</span>
            <span className="text-2xl font-mono font-bold text-gray-900 tracking-tight block">
              {activeTablesCount}/{totalTables} bàn
            </span>
            <span className="text-[10px] text-orange-600 font-semibold block mt-1">
              Hiệu suất sử dụng bàn {Math.round((activeTablesCount / totalTables) * 100)}%
            </span>
          </div>
        </div>

        {/* Nguyên liệu dưới mức tối thiểu */}
        <div className="bg-red-50 border border-red-200 p-6 rounded-2xl shadow-xs flex items-start space-x-4 relative overflow-hidden group">
          <div className="p-3.5 bg-red-100 text-[#EE3124] rounded-xl group-hover:scale-110 transition animate-bounce">
            <AlertTriangle size={22} />
          </div>
          <div className="flex-1">
            <span className="text-[10px] font-bold text-red-800/80 uppercase tracking-widest block mb-1">Nguyên Liệu Cảnh Báo</span>
            <span className="text-2xl font-mono font-bold text-[#EE3124] tracking-tight block">
              {depletedCount} vật tư
            </span>
            {onNavigate ? (
              <button 
                onClick={() => onNavigate('warehouse')}
                className="flex items-center text-xs text-[#EE3124] mt-1.5 font-bold hover:underline cursor-pointer"
              >
                <span>Xem chi tiết các món gần hết</span>
                <ChevronRight size={14} />
              </button>
            ) : (
              <span className="text-[10px] text-red-700 font-semibold block mt-1">Nguy cơ thiếu nấm tươi chế biến</span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Graphical Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="dashboard-charts-layout">
        <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-gray-150 shadow-sm flex flex-col justify-between h-[400px]" id="dash-line-chart">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-widest flex items-center space-x-1.5">
              <BarChart3 size={15} className="text-[#EE3124]" />
              <span>{chartTitle}</span>
            </h3>
            <span className="text-[10px] text-gray-400 font-mono">Đơn vị: Triệu VNĐ</span>
          </div>
          
          <div className="flex-1 relative flex items-end">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full max-h-[320px]">
              {/* Grid Lines */}
              <line x1="30" y1="20" x2={width - 30} y2="20" stroke="#f3f4f6" strokeWidth="1" />
              <line x1="30" y1="70" x2={width - 30} y2="70" stroke="#f3f4f6" strokeWidth="1" />
              <line x1="30" y1="120" x2={width - 30} y2="120" stroke="#f3f4f6" strokeWidth="1" />
              <line x1="30" y1="170" x2={width - 30} y2="170" stroke="#f3f4f6" strokeWidth="1" />
              <line x1="30" y1="220" x2={width - 30} y2="220" stroke="#f3f4f6" strokeWidth="1" />

              {/* Bar Elements */}
              {chartData.map((d, i) => {
                const divisor = chartData.length > 1 ? chartData.length - 1 : 1;
                // Bar width
                const barWidth = Math.min(45, (width - 100) / chartData.length);
                const x = (i * (width - 100)) / divisor + 50 - barWidth / 2;
                
                const plotHeight = height - 60;
                const barHeight = (d.rev * plotHeight) / (maxValY || 1);
                const y = height - barHeight - 30;

                return (
                  <g key={i} className="group cursor-pointer">
                    {/* Shadow/Gradient Bar */}
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={Math.max(barHeight, 3)}
                      rx="6"
                      ry="6"
                      fill={d.rev > 0 ? "url(#barGrad)" : "#e5e7eb"}
                      className="transition-all duration-300 hover:opacity-90"
                    />
                    
                    {/* Revenue Text on top */}
                    <text
                      x={x + barWidth / 2}
                      y={y - 8}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="black"
                      fontFamily="monospace"
                      fill={d.rev > 0 ? "#EE3124" : "#9ca3af"}
                    >
                      {d.rev > 0 ? `${d.rev.toFixed(2)} Tr` : '0đ'}
                    </text>

                    {/* Date label at bottom */}
                    <text
                      x={x + barWidth / 2}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#6b7280"
                      fontWeight="bold"
                    >
                      {d.day}
                    </text>
                  </g>
                );
              })}

              <defs>
                <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#EE3124" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.7" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>

        {/* Segment percentages donut */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-gray-150 shadow-sm flex flex-col justify-between h-[400px]" id="dash-donut-chart">
          <div className="mb-2">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-widest flex items-center space-x-1.5">
              <PieChart size={15} className="text-[#EE3124]" />
              <span>Cơ Cấu Doanh Thu Theo Danh Mục</span>
            </h3>
            <p className="text-[10px] text-gray-400 mt-0.5">Theo món đã gọi từ {fmtDM(fromDate)} đến {fmtDM(toDate)}</p>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                <circle cx="18" cy="18" r="15.915" fill="none" stroke="#f3f4f6" strokeWidth="4.2" />
                {(() => {
                  let offset = 0;
                  return revenueStructure.segments.map(seg => {
                    const el = (
                      <circle key={seg.name} cx="18" cy="18" r="15.915" fill="none" stroke={seg.color} strokeWidth="4.2"
                              strokeDasharray={`${seg.pct} ${100 - seg.pct}`} strokeDashoffset={-offset} />
                    );
                    offset += seg.pct;
                    return el;
                  });
                })()}
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center px-3">
                {revenueStructure.segments.length > 0 ? (
                  <>
                    <span className="text-[9px] text-gray-400 font-bold uppercase">ƯU THẾ</span>
                    <span className="text-sm font-bold text-[#EE3124] leading-tight">{revenueStructure.segments[0].name} {revenueStructure.segments[0].pct}%</span>
                  </>
                ) : (
                  <span className="text-[10px] text-gray-400 font-semibold">Chưa có doanh thu</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] text-gray-600 border-t border-gray-100 pt-3" id="donut-legends">
            {revenueStructure.segments.map(seg => (
              <div key={seg.name} className="flex items-center space-x-1.5" title={`${seg.value.toLocaleString()}đ`}>
                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }}></div>
                <span className="truncate font-semibold text-gray-700">{seg.name} ({seg.pct}%)</span>
              </div>
            ))}
            {revenueStructure.segments.length === 0 && (
              <span className="col-span-2 text-center text-gray-400 italic">Không có đơn trong khoảng ngày đã chọn</span>
            )}
          </div>
        </div>
      </div>

      {/* 4. Live Detailed Reporting Tabs Section [MERGED VIEW] */}
      <div className="bg-white rounded-2xl border border-gray-150 shadow-sm overflow-hidden" id="dashboard-reporting-tabs-card">
        <div className="border-b border-gray-150 bg-gray-50/70 p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center space-x-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#EE3124]"></div>
            <h3 className="font-bold text-gray-800 tracking-wide text-xs uppercase">BÁO CÁO HOẠT ĐỘNG PHÂN TÍCH CHUYÊN SÂU</h3>
          </div>
          
          <div className="flex flex-wrap bg-white border border-gray-200 p-0.5 rounded-xl text-xs shadow-xs w-full sm:w-auto gap-0.5">
            <button
              onClick={() => setActiveReportTab('revenue')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                activeReportTab === 'revenue' ? 'bg-[#EE3124] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Doanh thu bàn
            </button>
            <button
              onClick={() => setActiveReportTab('inventory')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                activeReportTab === 'inventory' ? 'bg-[#EE3124] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Cảnh báo định mức
            </button>
            <button
              onClick={() => setActiveReportTab('materials')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                activeReportTab === 'materials' ? 'bg-[#EE3124] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Nhật ký nhập kho
            </button>
            <button
              onClick={() => setActiveReportTab('materials_report')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                activeReportTab === 'materials_report' ? 'bg-[#EE3124] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Báo cáo NVL
            </button>
            <button
              onClick={() => setActiveReportTab('staff_report')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                activeReportTab === 'staff_report' ? 'bg-[#EE3124] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Báo cáo nhân sự
            </button>
            <button
              onClick={() => setActiveReportTab('logs')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                activeReportTab === 'logs' ? 'bg-[#EE3124] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Nhật ký hệ thống
            </button>
          </div>
          <button
            id="btn-export-report"
            onClick={handleExport}
            disabled={isExporting}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 hover:border-[#EE3124] hover:text-[#EE3124] rounded-xl text-xs font-bold text-gray-700 shadow-xs transition cursor-pointer disabled:opacity-60"
            title="Tải file CSV của báo cáo đang xem (theo khoảng ngày lọc)"
          >
            <Download size={14} />
            <span>{isExporting ? 'Đang xuất...' : 'Xuất báo cáo (CSV)'}</span>
          </button>
        </div>

        <div className="p-6">
          {/* TAB 1: DOANH THU THEO PHIÊN BÀN */}
          {activeReportTab === 'revenue' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs text-gray-500 font-semibold mb-2">
                <span>Danh sách đơn từ {fmtDM(fromDate)} đến {fmtDM(toDate)} ({filteredOrders.length} đơn)</span>
                <span className="text-[#EE3124]">Cập nhật liên tục từ QR khách đặt</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-150 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                      <th className="pb-3 pt-1">Mã Phiên</th>
                      <th className="pb-3 pt-1">Bàn Số</th>
                      <th className="pb-3 pt-1">Thời gian bắt đầu</th>
                      <th className="pb-3 pt-1">Trạng thái</th>
                      <th className="pb-3 pt-1 text-center">Chi tiết</th>
                      <th className="pb-3 pt-1 text-right">Tổng thanh toán</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...filteredOrders].sort((a, b) => new Date(b.Thoi_gian).getTime() - new Date(a.Thoi_gian).getTime()).map((o, idx) => {
                      const status = o.Trang_thai_phuc_vu || 'Đang chuẩn bị';
                      const statusClass = status === 'Đã phục vụ'
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : status === 'Đã chế biến'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200';
                      return (
                        <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50/50 transition">
                          <td className="py-3.5 font-mono font-bold text-gray-700">{o.Ma_phien}</td>
                          <td className="py-3.5">
                            <span className="px-2.5 py-1 bg-red-50 text-[#EE3124] rounded-lg font-bold text-xs">
                              Bàn {sessionTableOf(o.Ma_phien)}
                            </span>
                          </td>
                          <td className="py-3.5 text-gray-500 text-xs">
                            {new Date(o.Thoi_gian).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
                          </td>
                          <td className="py-3.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusClass}`}>
                              {status}
                            </span>
                          </td>
                          <td className="py-3.5 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedOrderDetailsForModal(o)}
                                className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700 rounded-lg text-xs font-bold transition-colors border border-blue-200 shadow-sm cursor-pointer"
                              >
                                Xem
                              </button>
                              {o.Anh_hoa_don && (
                                <button
                                  onClick={() => {
                                    setSelectedInvoiceImage(o.Anh_hoa_don!);
                                    setSelectedInvoiceNumber(o.Ma_hd_dat_mon);
                                  }}
                                  className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-bold transition-colors border border-emerald-200 shadow-sm cursor-pointer inline-flex items-center gap-1"
                                  title="Xem ảnh hóa đơn"
                                >
                                  <Eye size={13} />
                                  <span>HĐ</span>
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 text-right font-mono font-bold text-gray-800">
                            {o.Tong_tien.toLocaleString()}đ
                          </td>
                        </tr>
                      );
                    })}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-gray-400 font-medium">
                          Không có đơn nào trong khoảng ngày đã chọn.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: ĐỊNH MỨC TỒN TỐI THIỂU */}
          {activeReportTab === 'inventory' && (
            <div className="space-y-4">
              <div className="bg-red-50 text-red-800 p-4 rounded-xl border border-red-150 flex items-center space-x-3 text-xs mb-4">
                <ShieldAlert size={18} className="text-[#EE3124] shrink-0" />
                <p className="font-semibold leading-relaxed">
                  CẢNH BÁO KHO: Dưới đây là các nguyên liệu nhúng lẩu có mức tồn kho hiện tại rơi xuống dưới NGƯỠNG TỒN TỐI THIỂU được quy định nghiêm ngặt của nhà hàng. Bộ phận Kho cần nhập thêm gấp!
                </p>
              </div>
              <div className="overflow-x-auto font-sans">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-150 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                      <th className="pb-3 pt-1">Tên Nguyên Liệu</th>
                      <th className="pb-3 pt-1">Đơn vị</th>
                      <th className="pb-3 pt-1 text-center">Tồn Hiện Tại</th>
                      <th className="pb-3 pt-1 text-center">Tồn Tối Thiểu</th>
                      <th className="pb-3 pt-1 text-center">Mức Tồn Tối Đa</th>
                      <th className="pb-3 pt-1 text-right">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeMaterials.map((m, idx) => {
                      const isCrisis = isBelowMin(m);
                      return (
                        <tr key={idx} className={`border-b border-gray-100 hover:bg-gray-50/5 transition ${isCrisis ? 'bg-red-50/20' : ''}`}>
                          <td className="py-3.5 font-bold text-gray-800">{m.Ten_nvl}</td>
                          <td className="py-3.5 text-gray-500 font-semibold">{m.Don_vi_tinh}</td>
                          <td className="py-3.5 text-center font-mono font-bold text-gray-800">
                            <span className={isCrisis ? 'text-[#EE3124] bg-red-100 px-2 py-0.5 rounded-lg font-extrabold' : ''}>
                              {m.Ton_kho_hien_tai.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-3.5 text-center font-mono text-gray-500 font-semibold">{m.Ton_kho_toi_thieu.toLocaleString()}</td>
                          <td className="py-3.5 text-center font-mono text-gray-500 font-semibold">{m.Ton_kho_toi_da.toLocaleString()}</td>
                          <td className="py-3.5 text-right">
                            {isCrisis ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-[#EE3124] border border-red-200 uppercase tracking-wider animate-pulse">
                                Cần nhập ngay
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200">
                                Đạt định mức
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: LỊCH SỬ BIÊN BẢN NHẬP KHO */}
          {activeReportTab === 'materials' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs text-gray-400 mb-2 font-semibold">
                <span>Danh sách biên nhận hóa đơn chứng chỉ từ nhà quản lý</span>
                <span className="text-[#EE3124] font-bold">Số phiếu nhập: {importReceipts.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-150 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                      <th className="pb-3 pt-1">Số Biên Bản</th>
                      <th className="pb-3 pt-1">Thời Gian Nhận</th>
                      <th className="pb-3 pt-1">Người Giao hàng</th>
                      <th className="pb-3 pt-1">Thủ Kho Nhận</th>
                      <th className="pb-3 pt-1 text-right">Tổng Giá Trị</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importReceipts.map((r, idx) => (
                      <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50/50 transition">
                        <td className="py-3.5 font-mono font-bold text-gray-700">{r.Ma_bb}</td>
                        <td className="py-3.5 text-xs text-gray-500">
                          {new Date(r.Ngay_nhan).toLocaleString('vi-VN')}
                        </td>
                        <td className="py-3.5 font-bold text-gray-850 text-xs">{r.Ten_nguoi_giao}</td>
                        <td className="py-3.5 text-gray-600 text-xs">{r.Ho_ten_nhan_vien}</td>
                        <td className="py-3.5 text-right font-mono font-bold text-gray-800">
                          {r.Tong_tien.toLocaleString()}đ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: BÁO CÁO NGUYÊN VẬT LIỆU */}
          {activeReportTab === 'materials_report' && (
            <div className="space-y-4">
              <div className="flex justify-between items-start text-xs text-gray-500 mb-2 font-semibold">
                <div>
                  <span>Báo cáo tổng hợp xuất nhập tồn nguyên vật liệu theo thời gian lọc</span>
                  <span className="block text-[10px] text-[#EE3124] italic mt-0.5">(*kỳ mặc định là 1 tuần)</span>
                </div>
                <span className="text-[#EE3124] font-bold mt-1">Tổng số: {materialReportData.length} loại</span>
              </div>
              
              {isReportLoading ? (
                <div className="py-8 text-center text-gray-400">Đang tải báo cáo...</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-150 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                        <th className="pb-3 pt-1">Nguyên vật liệu</th>
                        <th className="pb-3 pt-1">Đơn vị</th>
                        <th className="pb-3 pt-1 text-center">Tồn đầu kỳ</th>
                        <th className="pb-3 pt-1 text-center">Nhập trong kỳ</th>
                        <th className="pb-3 pt-1 text-center">Xuất tiêu thụ</th>
                        <th className="pb-3 pt-1 text-right">Tồn hiện tại</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium">
                      {materialReportData.map((item, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 transition">
                          <td className="py-3 font-bold text-gray-800">{item.name}</td>
                          <td className="py-3 text-gray-500 text-xs font-semibold">{item.unit}</td>
                          <td className="py-3 text-center font-mono font-bold text-gray-700">{item.starting.toLocaleString()}</td>
                          <td className="py-3 text-center font-mono font-bold text-green-600">+{item.imported.toLocaleString()}</td>
                          <td className="py-3 text-center font-mono font-bold text-red-600">-{item.consumed.toLocaleString()}</td>
                          <td className="py-3 text-right font-mono font-bold text-gray-900">
                            <span className={item.current <= item.min ? 'text-[#EE3124] bg-red-100 px-2 py-0.5 rounded-lg' : ''}>
                              {item.current.toLocaleString()}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {materialReportData.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-16 text-center text-gray-400 italic">
                            Không có dữ liệu báo cáo nguyên vật liệu.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: BÁO CÁO NHÂN SỰ */}
          {activeReportTab === 'staff_report' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs text-gray-500 mb-2 font-semibold">
                <span>Báo cáo tần suất tác nghiệp của nhân viên trực ca</span>
                <span className="text-[#EE3124] font-bold">Số nhân sự: {staffReportData.length}</span>
              </div>
              
              {isReportLoading ? (
                <div className="py-8 text-center text-gray-400">Đang tải báo cáo...</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-150 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                        <th className="pb-3 pt-1">Nhân viên</th>
                        <th className="pb-3 pt-1">Tên đăng nhập</th>
                        <th className="pb-3 pt-1 text-center">Vai trò</th>
                        <th className="pb-3 pt-1 text-right">Hoạt động cuối</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium">
                      {staffReportData.map((item, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 transition">
                          <td className="py-3 font-bold text-gray-800">{item.name}</td>
                          <td className="py-3 font-mono text-gray-500 text-xs">{item.username}</td>
                          <td className="py-3 text-center">
                            <span className="px-2 py-0.5 bg-gray-100 border border-gray-200 text-gray-600 rounded text-[10px] font-bold">
                              {item.role}
                            </span>
                          </td>
                          <td className="py-3 text-right font-mono text-[10px] text-gray-500">
                            {item.lastActive === 'Không hoạt động' 
                              ? 'Không hoạt động' 
                              : new Date(item.lastActive).toLocaleString('vi-VN')}
                          </td>
                        </tr>
                      ))}
                      {staffReportData.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-16 text-center text-gray-400 italic">
                            Không có dữ liệu báo cáo nhân viên trực.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 7: NHẬT KÝ HỆ THỐNG */}
          {activeReportTab === 'logs' && (() => {
            const fold = (str: string) => (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
            const q = fold(logSearch.trim());
            const visibleLogs = logs.filter(l => {
              const d = localDateOf(l.Thoi_gian);
              if (d < fromDate || d > toDate) return false;
              if (!q) return true;
              return fold(`${l.Ten_nhan_vien} ${l.Ma_nhan_vien} ${l.Hanh_dong} ${l.Du_lieu_thay_doi}`).includes(q);
            });
            return (
              <div className="space-y-4" id="system-logs-tab">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-xs text-gray-500 font-semibold">
                  <span>Nhật ký thao tác từ {fmtDM(fromDate)} đến {fmtDM(toDate)} ({visibleLogs.length} bản ghi)</span>
                  <input
                    type="text"
                    value={logSearch}
                    onChange={e => setLogSearch(e.target.value)}
                    placeholder="Tìm theo nhân viên, hành động, nội dung..."
                    className="w-full sm:w-72 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50/50 text-xs"
                  />
                </div>
                <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-gray-150 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                        <th className="pb-3 pt-1 w-36">Thời gian</th>
                        <th className="pb-3 pt-1 w-40">Nhân viên</th>
                        <th className="pb-3 pt-1 w-48">Hành động</th>
                        <th className="pb-3 pt-1">Nội dung</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {visibleLogs.slice(0, 500).map(l => (
                        <tr key={l.Ma_log} className="hover:bg-gray-50/50 align-top">
                          <td className="py-2.5 font-mono text-[11px] text-gray-500 whitespace-nowrap">{new Date(l.Thoi_gian).toLocaleString('vi-VN')}</td>
                          <td className="py-2.5 text-xs font-semibold text-gray-800">
                            {l.Ten_nhan_vien}
                            <span className="block text-[10px] font-mono text-gray-400">{l.Ma_nhan_vien}</span>
                          </td>
                          <td className={`py-2.5 text-xs font-bold ${l.Hanh_dong === 'YÊU CẦU CẢNH BÁO KHẨN CẤP' ? 'text-[#EE3124]' : 'text-gray-700'}`}>{l.Hanh_dong}</td>
                          <td className="py-2.5 text-xs text-gray-600">{l.Du_lieu_thay_doi}</td>
                        </tr>
                      ))}
                      {visibleLogs.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-12 text-center text-gray-400 italic text-xs">Không có nhật ký phù hợp.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {visibleLogs.length > 500 && <p className="text-[11px] text-gray-400 text-center py-2">Hiển thị 500 bản ghi mới nhất. Thu hẹp khoảng ngày hoặc tìm kiếm để xem thêm.</p>}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Lightbox Modal for invoice image */}
      {selectedInvoiceImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-250">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full relative space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <span className="font-extrabold text-gray-800 text-sm uppercase tracking-wide">
                Ảnh biên lai hóa đơn: <span className="font-mono text-[#EE3124] font-black">{selectedInvoiceNumber}</span>
              </span>
              <button
                onClick={() => {
                  setSelectedInvoiceImage(null);
                  setSelectedInvoiceNumber('');
                }}
                className="text-gray-400 hover:text-gray-600 font-bold text-lg select-none cursor-pointer p-1"
              >
                ✕
              </button>
            </div>
            <div className="relative aspect-[3/4] max-h-[50vh] overflow-hidden rounded-xl bg-gray-50 border border-gray-150 flex items-center justify-center">
              <img
                src={selectedInvoiceImage}
                alt={`Biên lai ${selectedInvoiceNumber}`}
                className="max-h-full max-w-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <p className="text-[10px] text-gray-400 text-center italic">
              Nếu thông tin ảnh mờ hoặc không chính xác, vui lòng tải ảnh chụp thay thế khác từ máy tính.
            </p>
            <div className="text-center pt-2">
              <button
                onClick={() => {
                  setSelectedInvoiceImage(null);
                  setSelectedInvoiceNumber('');
                }}
                className="px-6 py-2 bg-[#EE3124] text-white hover:bg-[#EE3124]/90 font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer uppercase"
              >
                Đóng ảnh xem
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrderDetailsForModal && (() => {
        const latestOrder = orders.find(o => o.Ma_hd_dat_mon === selectedOrderDetailsForModal.Ma_hd_dat_mon) || selectedOrderDetailsForModal;
        const handleInvoiceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          if (file.size > 5 * 1024 * 1024) {
            addToast('Ảnh hóa đơn không được vượt quá 5MB.', 'error');
            return;
          }
          const reader = new FileReader();
          reader.onload = async () => {
            if (typeof reader.result === 'string') {
              await updateOrderInvoice(latestOrder.Ma_hd_dat_mon, reader.result);
            }
          };
          reader.readAsDataURL(file);
        };

        return (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-gray-150 bg-gray-50 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-gray-900 text-lg">Chi tiết phiên đặt món</h3>
                <p className="text-xs text-gray-500 font-mono mt-0.5">Mã phiên: {latestOrder.Ma_phien}</p>
              </div>
              <button 
                onClick={() => setSelectedOrderDetailsForModal(null)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-200 hover:bg-gray-300 text-gray-700 transition cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <div className="space-y-3">
                {orderDetails.filter(od => od.Ma_hd_dat_mon === latestOrder.Ma_hd_dat_mon).length > 0 ? (
                  orderDetails.filter(od => od.Ma_hd_dat_mon === latestOrder.Ma_hd_dat_mon).map((od, idx) => {
                    const dish = dishes.find(d => d.Ma_mon === od.Ma_mon);
                    return (
                      <div key={idx} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                        <div className="flex-1">
                          <p className="font-bold text-sm text-gray-800">{dish ? dish.Ten_mon : od.Ma_mon}</p>
                          {od.Ghi_chu && <p className="text-[10px] text-orange-600 italic mt-0.5">Lưu ý: {od.Ghi_chu}</p>}
                        </div>
                        <div className="flex items-center space-x-4">
                          <span className="text-xs font-semibold text-gray-500">SL: {od.So_luong}</span>
                          <span className="text-sm font-mono font-bold text-[#EE3124]">
                            {od.Trang_thai_mon === 'Đã hủy'
                              ? <span className="text-gray-400 line-through">{((od.Don_gia_tai_thoi_diem || 0) * od.So_luong).toLocaleString()}đ</span>
                              : `${((od.Don_gia_tai_thoi_diem || 0) * od.So_luong).toLocaleString()}đ`}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-center text-sm text-gray-500 py-4 italic">Không có thông tin chi tiết món ăn cho hóa đơn này.</p>
                )}
              </div>
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-150 flex flex-wrap justify-between items-center gap-2">
              <div>
                <span className="font-bold text-gray-600 uppercase text-xs block">Tổng Thanh Toán:</span>
                <span className="text-xl font-mono font-extrabold text-[#EE3124]">
                  {latestOrder.Tong_tien.toLocaleString()}đ
                </span>
              </div>
              <div className="flex items-center gap-2">
                {latestOrder.Anh_hoa_don && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInvoiceImage(latestOrder.Anh_hoa_don!);
                      setSelectedInvoiceNumber(latestOrder.Ma_hd_dat_mon);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer transition"
                  >
                    <Eye size={14} />
                    <span>Xem hóa đơn</span>
                  </button>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-bold cursor-pointer transition">
                  <Upload size={14} />
                  <span>{latestOrder.Anh_hoa_don ? 'Đổi ảnh HĐ' : 'Tải ảnh HĐ'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleInvoiceUpload} />
                </label>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
