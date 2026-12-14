/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useRestaurantStore, playNotificationSound } from '../data/store';
import { TableStatus, TableStatusLabel, OrderItemStatus } from '../types';
import GiaKhanhLogo from './GiaKhanhLogo';
import { TableCard } from './SharedUI';
import Building3D, { BuildingFloor } from './Building3D';
import FloorPlanRoom, { getTableZone } from './FloorPlanRoom';
import Floor3DView from './Floor3DView';
import {
  Search,
  Calendar,
  Clock,
  User,
  Phone,
  CheckCircle,
  AlertCircle,
  Plus,
  Compass,
  Play,
  BookmarkCheck,
  Printer,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  Flame,
  Sparkles,
  MapPin,
  Check,
  X,
  PlusCircle,
  HelpCircle,
  BookOpen,
  FileText,
  Trash2,
  Ban,
  RotateCcw,
  History
} from 'lucide-react';

export default function ReceptionLayout() {
  const {
    tables,
    sessions,
    orders,
    orderDetails,
    dishes,
    reservations,
    customers,
    refreshData,
    updateReservationStatus,
    setTableStatusManual,
    startTableSession,
    addToast,
    closeSessionAndPay,
    selectedTableId,
    setSelectedTableId,
  } = useRestaurantStore();

  const [activeFloor, setActiveFloor] = useState<number>(1);
  const [floorView, setFloorView] = useState<'3d' | '2d'>(() => {
    try { return localStorage.getItem('giakhanh_floorView') === '2d' ? '2d' : '3d'; } catch { return '3d'; }
  });
  const [searchQuery, setSearchQuery] = useState('');

  const BOOKING_OPEN_HOUR = 10;
  const LAST_BOOKING_HOUR = 21;
  const LAYOUT_VIEW_CLOSE_HOUR = 22;
  const CLOSING_TIME_LABEL = '22:00';
  const BOOKING_PREP_BUFFER_MINUTES = 30;
  const TEMP_SESSION_MINUTES = 60;
  const CHECKIN_EARLY_MINUTES = 15;
  const HOLD_GRACE_MINUTES = 30;
  const BOOKING_LEAD_TIME_MINUTES = 30;

  const clampTimeToBookingWindow = (hours: number, minutes: number) => {
    if (hours < BOOKING_OPEN_HOUR) {
      return { hours: BOOKING_OPEN_HOUR, minutes: 0 };
    }
    if (hours > LAYOUT_VIEW_CLOSE_HOUR) {
      return { hours: LAYOUT_VIEW_CLOSE_HOUR, minutes: 0 };
    }
    if (hours === LAYOUT_VIEW_CLOSE_HOUR && minutes > 0) {
      return { hours: LAYOUT_VIEW_CLOSE_HOUR, minutes: 0 };
    }
    return { hours, minutes };
  };

  const getLocalDateValue = (date = new Date()) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const getCurrentWorkingTimeValue = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() => {
    return getLocalDateValue();
  });
  const [selectedCalendarTime, setSelectedCalendarTime] = useState<string>(() => {
    return getCurrentWorkingTimeValue();
  });
  const [isViewingCurrent, setIsViewingCurrent] = useState(true);

  const bookingTimeOptions = React.useMemo(() => {
    const options: string[] = [];
    for (let hour = BOOKING_OPEN_HOUR; hour <= LAST_BOOKING_HOUR; hour += 1) {
      for (let minute of [0, 15, 30, 45]) {
        if (hour === LAST_BOOKING_HOUR && minute > 0) break;
        const hh = String(hour).padStart(2, '0');
        const mm = String(minute).padStart(2, '0');
        options.push(`${hh}:${mm}`);
      }
    }
    return options;
  }, []);

  const [showLateBookingConfirm, setShowLateBookingConfirm] = useState(false);
  const [pendingBookingTableId, setPendingBookingTableId] = useState<string | null>(null);

  const viewMode = React.useMemo(() => {
    try {
      if (isViewingCurrent) return 'REAL';
      const timePart = selectedCalendarTime && selectedCalendarTime.length >= 4 ? selectedCalendarTime : '00:00';
      const sel = new Date(`${selectedCalendarDate}T${timePart}:00`);
      const now = new Date();
      if (isNaN(sel.getTime())) return 'PAST';
      const diffMin = Math.round((sel.getTime() - now.getTime()) / 60000);
      return diffMin > 0 ? 'FUTURE' : 'PAST';
    } catch (e) {
      return 'PAST';
    }
  }, [isViewingCurrent, selectedCalendarDate, selectedCalendarTime]);

  // Center Modal states for booking & session setup
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [freeTab, setFreeTab] = useState<'now' | 'book'>('now');
  useEffect(() => { if (isModalOpen) setFreeTab('now'); }, [isModalOpen, selectedTableId]);
  const [showClosingConfirm, setShowClosingConfirm] = useState(false);
  const [bookName, setBookName] = useState('');
  const [bookPhone, setBookPhone] = useState('');
  const [bookingDateError, setBookingDateError] = useState('');
  const [bookingTimeError, setBookingTimeError] = useState('');
  const [manualPhoneInp, setManualPhoneInp] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [showManualBookingSuccess, setShowManualBookingSuccess] = useState(false);
  const [showFormSampleId, setShowFormSampleId] = useState<string | null>(null);

  const [instantPhone, setInstantPhone] = useState('');
  const [instantCustomerName, setInstantCustomerName] = useState('');
  const [instantGuests, setInstantGuests] = useState<number>(2);
  const [showCallConfirm, setShowCallConfirm] = useState(false);
  const [showFullPhone, setShowFullPhone] = useState(false);
  const [autoCancelInfo, setAutoCancelInfo] = useState<string | null>(null);
  const [tablesBeingCleaned, setTablesBeingCleaned] = useState<string[]>([]);
  const [selectedHistorySession, setSelectedHistorySession] = useState<string | null>(null);
  // One toolbar drives the whole page: the page tab decides whether we show the map or the history
  const [pageTab, setPageTab] = useState<'map' | 'history'>('map');
  const [histTab, setHistTab] = useState<'active' | 'completed' | 'cancelled'>('completed');
  // Cancel reservation confirmation state
  const [showCancelBookingConfirm, setShowCancelBookingConfirm] = useState(false);
  const [cancelTargetBookingId, setCancelTargetBookingId] = useState<string | null>(null);
  // Booking conflict error message
  const [bookingConflictError, setBookingConflictError] = useState<string>('');

  // Today string for live session fallback (local date)
  const todayString = (() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  })();

  // Active bookings on the currently viewed calendar date
  const bookingsOnDate = reservations.filter(
    r => r.Ngay_dat === selectedCalendarDate && r.Trang_thai === 'Chờ đến'
  );

  // ── NEW: Get ALL bookings for a specific table on a given date (active only) ──
  const getTableBookingsForDate = (tableId: string, date: string) => {
    return reservations.filter(
      r => r.Ma_ban === tableId && r.Ngay_dat === date && r.Trang_thai === 'Chờ đến'
    );
  };

  // ── NEW: Return set of locked time slots (in total minutes) for a table ──
  const BOOKING_LOCK_MINUTES = 150; // 2.5 hours
  const getLockedMinutesForTable = (tableId: string, date: string): Array<{ start: number; end: number; label: string; name: string }> => {
    return getTableBookingsForDate(tableId, date).map(b => {
      const [h, m] = b.Gio_dat.split(':').map(Number);
      const start = h * 60 + m;
      return {
        start,
        end: start + BOOKING_LOCK_MINUTES,
        label: b.Gio_dat,
        name: b.Ten_khach_hang
      };
    });
  };

  // Helper checking if a specific table is pre-booked on the viewed calendar date
  const findTableBookingAtSelectedTime = (tableId: string) => {
    return bookingsOnDate.find(r => {
      if (r.Ma_ban !== tableId) return false;
      
      // Parse booking time (e.g. "18:00")
      const [bookHour, bookMin] = r.Gio_dat.split(':').map(Number);
      if (Number.isNaN(bookHour) || Number.isNaN(bookMin)) return false;
      const bookTotalMin = bookHour * 60 + bookMin;
      
      // Parse currently viewed calendar time (e.g. "18:15")
      const [selHour, selMin] = selectedCalendarTime.split(':').map(Number);
      if (Number.isNaN(selHour) || Number.isNaN(selMin)) return false;
      const selTotalMin = selHour * 60 + selMin;
      
      // The booking is active/displayed if the selected calendar time falls within the booking slot (2.5 hours)
      return selTotalMin >= bookTotalMin && selTotalMin < bookTotalMin + BOOKING_LOCK_MINUTES;
    });
  };

  // Search filter for tables or reservations matching name, phone, or table ID
  const isSearchMatchedTable = (tableId: string) => {
    if (!searchQuery.trim()) return true;

    // Check table name
    if (tableId.toLowerCase().includes(searchQuery.toLowerCase())) return true;

    // Check booked client name or phone
    const booking = findTableBookingAtSelectedTime(tableId);
    if (booking) {
      if (booking.Ten_khach_hang.toLowerCase().includes(searchQuery.toLowerCase())) return true;
      if (booking.So_dien_thoai.includes(searchQuery)) return true;
    }

    // Khách đang ngồi: tìm theo mã phiên, SĐT hoặc tên khách (không phân biệt dấu)
    const fold = (str: string) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
    const q = fold(searchQuery);
    const qDigits = searchQuery.replace(/\D/g, '');
    const sess: any = sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');
    if (sess) {
      if (sess.Ma_phien_code && fold(sess.Ma_phien_code).includes(q)) return true;
      const cust = sess.Ma_khach_hang ? customers?.find(c => c.Ma_khach_hang === sess.Ma_khach_hang) : undefined;
      const phone = String(sess.customer_phone || cust?.So_dien_thoai || '');
      if (qDigits.length >= 3 && phone.includes(qDigits)) return true;
      if (sess.customer_name && fold(String(sess.customer_name)).includes(q)) return true;
    }

    return false;
  };

  // Session occupying a table at the viewed moment (past: from real start/end times; otherwise the live session)
  const getSessionAtView = (tableId: string) => {
    if (viewMode !== 'PAST') return sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');
    const at = new Date(`${selectedCalendarDate}T${selectedCalendarTime || '00:00'}:00`).getTime();
    if (isNaN(at)) return undefined;
    // compare at minute precision; a session always occupies at least the minute it started in
    const atMin = Math.floor(at / 60000);
    return sessions.find(s => {
      if (s.Ma_ban !== tableId) return false;
      const startMin = Math.floor(new Date(s.Thoi_gian_bat_dau).getTime() / 60000);
      const endRaw = s.Thoi_gian_ket_thuc ? new Date(s.Thoi_gian_ket_thuc).getTime() : Date.now();
      const endMin = Math.max(Math.ceil(endRaw / 60000), startMin + 1);
      return startMin <= atMin && atMin < endMin;
    });
  };

  const sessionBillTotal = (maPhien: string) => {
    let cost = 0;
    orders.filter(o => o.Ma_phien === maPhien).forEach(ord => {
      orderDetails
        .filter(od => od.Ma_hd_dat_mon === ord.Ma_hd_dat_mon && od.Trang_thai_mon !== OrderItemStatus.DA_HUY)
        .forEach(det => { cost += det.Don_gia_tai_thoi_diem * det.So_luong; });
    });
    return cost;
  };

  // Determine a table's temporary simulation status at the selected date & time
  const getTableSimulatedStatus = (tableId: string, baseStatus: TableStatus) => {
    if (viewMode === 'PAST') {
      return getSessionAtView(tableId) ? TableStatus.CO_KHACH : TableStatus.TRONG;
    }
    const booking = findTableBookingAtSelectedTime(tableId);
    if (booking) {
      return 'BOOKED'; // Custom state indicating active pre-booked
    }

    // Check if table is locked for preparation because of a near future booking (within 90 minutes)
    try {
      const [selH, selM] = selectedCalendarTime.split(':').map(Number);
      const selTotalMin = selH * 60 + selM;
      const allDayBookings = reservations.filter(
        r => r.Ma_ban === tableId && r.Ngay_dat === selectedCalendarDate && r.Trang_thai === 'Chờ đến'
      );
      const nextBooking = allDayBookings
        .map(b => {
          const [bookH, bookM] = b.Gio_dat.split(':').map(Number);
          return { time: bookH * 60 + bookM };
        })
        .filter(x => x.time > selTotalMin)
        .sort((a, b) => a.time - b.time)[0];

      if (nextBooking) {
        const minutesUntilNext = nextBooking.time - selTotalMin;
        if (minutesUntilNext > 0 && minutesUntilNext < TEMP_SESSION_MINUTES + BOOKING_PREP_BUFFER_MINUTES) {
          return 'LOCKED_PREP';
        }
      }
    } catch (e) {
      // ignore
    }

    if (isViewingCurrent) {
      return baseStatus;
    }

    // In calendar view mode (isViewingCurrent === false), check if the active session
    // is expected to have ended (assuming average dining duration of 2 hours / 120 minutes)
    try {
      const timePart = selectedCalendarTime && selectedCalendarTime.length >= 4 ? selectedCalendarTime : '00:00';
      const selectedDateTime = new Date(`${selectedCalendarDate}T${timePart}:00`);
      
      if (!isNaN(selectedDateTime.getTime())) {
        const activeSess = sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');
        if (activeSess) {
          const startTime = new Date(activeSess.Thoi_gian_bat_dau);
          if (!isNaN(startTime.getTime())) {
            const diffMinutes = (selectedDateTime.getTime() - startTime.getTime()) / 60000;
            // The table is considered occupied if the viewed calendar time falls within 2 hours from startTime
            if (diffMinutes >= 0 && diffMinutes <= 120) {
              return TableStatus.CO_KHACH;
            }
          }
        }
      }
    } catch (e) {
      // fallback to TRONG
    }

    return TableStatus.TRONG;
  };

  const bookingTimeIsLate = (time: string) => {
    const [hour, minute = 0] = time.split(':').map(Number);
    const totalMinutes = hour * 60 + minute;
    return totalMinutes >= 20 * 60 && totalMinutes <= LAST_BOOKING_HOUR * 60;
  };

  const bookingTimeIsInAllowedWindow = (time: string) => {
    const [hour, minute = 0] = time.split(':').map(Number);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return false;
    const totalMinutes = hour * 60 + minute;
    return totalMinutes >= BOOKING_OPEN_HOUR * 60 && totalMinutes <= LAST_BOOKING_HOUR * 60;
  };

  const bookingDateIsTodayOrAfter = (date: string) => {
    return date >= getLocalDateValue();
  };

  const bookingDateTimeHasLeadTime = (date: string, time: string) => {
    const selected = new Date(`${date}T${time}:00`);
    if (isNaN(selected.getTime())) return false;
    return selected.getTime() >= Date.now() + BOOKING_LEAD_TIME_MINUTES * 60000;
  };

  const createReservation = async (tableId: string) => {
    // ── Frontend pre-check: 2.5h conflict ──
    const lockedSlots = getLockedMinutesForTable(tableId, selectedCalendarDate);
    const [newH, newM] = selectedCalendarTime.split(':').map(Number);
    const newTotalMin = newH * 60 + newM;
    const frontendConflict = lockedSlots.find(s => Math.abs(newTotalMin - s.start) < BOOKING_LOCK_MINUTES);
    if (frontendConflict) {
      const unlockMin = frontendConflict.start + BOOKING_LOCK_MINUTES;
      const unlockStr = `${String(Math.floor(unlockMin / 60)).padStart(2, '0')}:${String(unlockMin % 60).padStart(2, '0')}`;
      const beforeMin = frontendConflict.start - BOOKING_LOCK_MINUTES;
      const beforeStr = beforeMin >= 0 ? `${String(Math.floor(beforeMin / 60)).padStart(2, '0')}:${String(beforeMin % 60).padStart(2, '0')}` : '';
      setBookingConflictError(
        `Giờ ${selectedCalendarTime} trùng lịch đặt lúc ${frontendConflict.label} (mỗi lượt cách nhau ít nhất 2 giờ 30 phút). ` +
        (beforeStr ? `Chỉ đặt được từ ${beforeStr} trở về trước hoặc từ ${unlockStr}.` : `Chỉ đặt được từ ${unlockStr}.`)
      );
      return;
    }
    setBookingConflictError('');

    try {
      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableId,
          customerName: bookName.trim(),
          phone: bookPhone.trim(),
          date: selectedCalendarDate,
          time: selectedCalendarTime
        })
      });
      const data = await response.json();
      if (response.status === 409 || !data.success) {
        // Server-side conflict: show error inline
        setBookingConflictError(data.error || 'Khung giờ này đã bị đặt. Vui lòng chọn giờ khác.');
        return;
      }
      // Success
      setBookName('');
      setBookPhone('');
      setBookingConflictError('');
      setShowManualBookingSuccess(true);
      playNotificationSound('new_order');
      // Lịch đã lưu ở lần POST trên; chỉ tải lại dữ liệu (không gửi lần 2)
      addToast('Lịch đặt bàn trước đã lưu thành công.', 'success');
      refreshData();
      setTimeout(() => {
        setShowManualBookingSuccess(false);
        setIsModalOpen(false);
      }, 2000);
    } catch (err) {
      alert('Lỗi kết nối. Vui lòng thử lại.');
    }
  };

  // Cancel reservation handler
  const handleCancelReservation = () => {
    if (!cancelTargetBookingId) return;
    updateReservationStatus(cancelTargetBookingId, 'Đã hủy');
    setShowCancelBookingConfirm(false);
    setCancelTargetBookingId(null);
    setIsModalOpen(false);
    setSelectedTableId(null);
  };

  // Handle direct booking registration for selected table
  const handleBookTableDirect = (e: React.FormEvent, tableId: string) => {
    e.preventDefault();
    if (!bookName.trim() || !bookPhone.trim()) {
      alert('Vui lòng nhập đầy đủ Họ tên và Số điện thoại khách!');
      return;
    }
    if (!/^\d{10}$/.test(bookPhone.trim())) {
      alert('Số điện thoại phải gồm đúng 10 chữ số.');
      return;
    }
    if (!bookingDateIsTodayOrAfter(selectedCalendarDate)) {
      setBookingDateError('Ngày đặt không được trước ngày hiện tại.');
      setBookingTimeError('');
      return;
    }
    setBookingDateError('');
    if (!bookingTimeIsInAllowedWindow(selectedCalendarTime)) {
      setBookingTimeError('');
      alert(`Thời gian đặt bàn chỉ được chọn trong khung ${String(BOOKING_OPEN_HOUR).padStart(2, '0')}:00 - ${String(LAST_BOOKING_HOUR).padStart(2,'0')}:00.`);
      return;
    }

    // Check if selected time is in the past for today
    const now = new Date();
    const isToday = selectedCalendarDate === getLocalDateValue(now);
    const [selH, selM] = selectedCalendarTime.split(':').map(Number);
    const selTotalMin = selH * 60 + selM;
    const currentTotalMin = now.getHours() * 60 + now.getMinutes();
    if (isToday && selTotalMin <= currentTotalMin) {
      alert('Giờ đặt bàn không được nhỏ hơn hoặc bằng giờ hiện tại!');
      return;
    }

    if (!bookingDateTimeHasLeadTime(selectedCalendarDate, selectedCalendarTime)) {
      setBookingTimeError(`Giờ đặt phải cách thời điểm hiện tại ít nhất ${BOOKING_LEAD_TIME_MINUTES} phút.`);
      return;
    }
    setBookingTimeError('');

    if (bookingTimeIsLate(selectedCalendarTime)) {
      setPendingBookingTableId(tableId);
      setShowLateBookingConfirm(true);
      return;
    }

    createReservation(tableId);
  };

  // Begin session for reservation with pre-filled guest information
  const handleStartBookingSession = async (bookingId: string, tableId: string, phone: string) => {
    // Validate phone number: must be exactly 10 digits
    const trimmed = phone.trim();
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(trimmed)) {
      alert('Số điện thoại phải gồm 10 chữ số.');
      return;
    }
    try {
      const booking = reservations.find(r => r.Ma_dat_ban === bookingId);
      await startTableSession(tableId, trimmed, getReservationGuestCount(booking, 4), undefined, booking?.Ten_khach_hang || 'Khách đặt trước');
      updateReservationStatus(bookingId, 'Đã nhận phiên');
      playNotificationSound('ready_dish');
      setIsModalOpen(false);
      setSelectedTableId(null);
      alert(`Đã nhận khách đặt trước! Phiên bàn lẩu ${tableId} đã hoạt động.`);
    } catch (err: any) {
      alert(err.message || 'Hành động thất bại.');
    }
  };

  const handleStartManualSession = async (e: React.FormEvent, tableId: string) => {
    e.preventDefault();
    // Validate phone number: must be 10 digits
    const trimmed = manualPhoneInp.trim();
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(trimmed)) {
      setPhoneError('Số điện thoại phải gồm 10 chữ số.');
      return;
    }
    setPhoneError('');
    try {
      await startTableSession(tableId, trimmed);
      playNotificationSound('ready_dish');
      setIsModalOpen(false);
      setSelectedTableId(null);
      setManualPhoneInp('');
      alert(`Kích hoạt thành công phiên phục vụ cho bàn ${tableId}!`);
    } catch (err: any) {
      alert(err.message || 'Mở bàn không thành công.');
    }
  };

  // Table click event opens the centered modal
  const handleTableClick = (tableId: string) => {
    if (viewMode === 'PAST') {
      const sess = getSessionAtView(tableId);
      setPageTab('history');
      setHistTab('completed');
      setSearchQuery(tableId);
      setSelectedHistorySession(sess ? sess.Ma_phien : null);
      return;
    }
    setSelectedTableId(tableId);
    // Số khách mặc định không được vượt sức chứa của bàn vừa chọn
    const cap = tables.find(t => t.Ma_ban === tableId)?.Suc_chua ?? 4;
    setInstantGuests(Math.min(2, cap));
    setShowClosingConfirm(false);
    setShowCallConfirm(false);
    setShowFullPhone(false);
    setAutoCancelInfo(null);
    setIsModalOpen(true);
  };

  // Filter current floor tables
  const currentFloorTables = tables.filter(t => t.Tang === activeFloor);

  // Dynamic dashboard counters at the current simulated time
  const getSimulatedStats = () => {
    let trong = 0, dat_truoc = 0, phục_vụ = 0;
    currentFloorTables.forEach(t => {
      const status = getTableSimulatedStatus(t.Ma_ban, t.Trang_thai);
      if (status === 'BOOKED') dat_truoc++;
      else if (status === TableStatus.TRONG) trong++;
      else if (status === TableStatus.CO_KHACH) phục_vụ++;
    });
    return { trong, dat_truoc, phục_vụ };
  };

  const simStats = getSimulatedStats();

  // Per-floor summaries for the 3D building overview
  const floorSummaries: BuildingFloor[] = [1, 2, 3, 4].map(floor => ({
    floor,
    tables: tables
      .filter(t => t.Tang === floor)
      .map(t => ({
        id: t.Ma_ban,
        status: getTableSimulatedStatus(t.Ma_ban, t.Trang_thai),
        matched: !!searchQuery.trim() && isSearchMatchedTable(t.Ma_ban),
      })),
  }));

  const getTableActiveSessionCost = (tableId: string) => {
    const session = sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');
    if (!session) return 0;

    const sessionOrders = orders.filter(o => o.Ma_phien === session.Ma_phien);
    let cost = 0;
    sessionOrders.forEach(ord => {
      const details = orderDetails.filter(od => od.Ma_hd_dat_mon === ord.Ma_hd_dat_mon && od.Trang_thai_mon !== OrderItemStatus.DA_HUY);
      details.forEach(det => {
        cost += det.Don_gia_tai_thoi_diem * det.So_luong;
      });
    });
    return cost;
  };

  const getTableSessionData = (tableId: string) => {
    const session = sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');
    if (!session) return undefined;
    return {
      ...session,
      orderTotal: getTableActiveSessionCost(tableId)
    };
  };

  const maskPhoneNumber = (phone: string) => {
    if (!phone) return '****';
    return phone.replace(/\d(?=\d{4})/g, '*');
  };

  const formatDisplayDate = (date: string) => {
    const parsed = new Date(`${date}T00:00:00`);
    if (isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const formatTime = (date: Date) => date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

  const getReservationGuestCount = (booking: any, tableCapacity: number) => {
    return booking?.So_khach || booking?.So_luong_khach || booking?.guests_count || tableCapacity;
  };

  const getBookingTimeState = (booking: any) => {
    const bookingAt = new Date(`${booking.Ngay_dat}T${booking.Gio_dat}:00`);
    if (isNaN(bookingAt.getTime())) {
      return {
        key: 'waiting' as const,
        label: 'ĐẶT TRƯỚC - CHỜ KHÁCH',
        diffMin: 0,
        returnBy: booking.Gio_dat,
        tone: 'purple'
      };
    }

    const now = new Date();
    const diffMin = Math.round((bookingAt.getTime() - now.getTime()) / 60000);
    const returnByDate = new Date(bookingAt.getTime() - BOOKING_PREP_BUFFER_MINUTES * 60000);
    const returnBy = formatTime(returnByDate);
    const canTemp = diffMin > TEMP_SESSION_MINUTES + BOOKING_PREP_BUFFER_MINUTES;
    const canCheckIn = diffMin <= CHECKIN_EARLY_MINUTES && diffMin >= -HOLD_GRACE_MINUTES;
    const isExpired = diffMin < -HOLD_GRACE_MINUTES;
    const cancelled = booking.Trang_thai === 'Đã hủy do quá giờ giữ bàn' || booking.Trang_thai === 'Đã hủy do quá giờ' || booking.Trang_thai === 'Đã hủy';

    if (cancelled) {
      return { key: 'cancelled' as const, label: 'ĐÃ HỦY DO QUÁ GIỜ', diffMin, returnBy, tone: 'green' };
    }
    if (isExpired) {
      return { key: 'expired' as const, label: 'QUÁ GIỜ GIỮ BÀN', diffMin, returnBy, tone: 'red' };
    }
    if (canCheckIn) {
      return { key: 'checkin' as const, label: 'ĐẶT TRƯỚC - CHỜ KHÁCH', diffMin, returnBy, tone: 'purple' };
    }
    if (canTemp) {
      return { key: 'temporary' as const, label: 'CÒN CÓ THỂ TẠO PHIÊN TẠM', diffMin, returnBy, tone: 'green' };
    }
    return { key: 'near' as const, label: 'SẮP ĐẾN GIỜ GIỮ BÀN', diffMin, returnBy, tone: 'red' };
  };

  const getBookingStateClasses = (tone: string) => {
    if (tone === 'green') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (tone === 'red') {
      return 'bg-red-50 text-[#B91C1C] border-red-200';
    }
    return 'bg-purple-50 text-purple-700 border-purple-200';
  };

  const formatSessionCode = (session: any) => {
    if (!session) return '---';
    const start = session.Thoi_gian_bat_dau
      ? new Date(session.Thoi_gian_bat_dau).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : '??:??';
    const suffix = session.Ma_phien_code ? session.Ma_phien_code.slice(-4).toUpperCase() : '----';
    return `${currentModalTable?.Ma_ban || 'B?'}-${start}-${suffix}`;
  };

  // Active table context data inside Modal
  const currentModalTable = tables.find(t => t.Ma_ban === selectedTableId);
  const simulatedStatusOfCurrentModal = currentModalTable ? getTableSimulatedStatus(currentModalTable.Ma_ban, currentModalTable.Trang_thai) : null;
  const activeSessionOfModalTable = sessions.find(s => s.Ma_ban === selectedTableId && s.Trang_thai === 'active');
  const bookedOfModalTable = currentModalTable ? findTableBookingAtSelectedTime(currentModalTable.Ma_ban) : null;

  React.useEffect(() => {
    if (!bookedOfModalTable || !currentModalTable) return;
    try {
      const bookingDT = new Date(`${bookedOfModalTable.Ngay_dat}T${bookedOfModalTable.Gio_dat}:00`);
      const diffMin = (bookingDT.getTime() - Date.now()) / 60000;
      if (diffMin < -HOLD_GRACE_MINUTES && bookedOfModalTable.Trang_thai !== 'Đã hủy do quá giờ giữ bàn') {
        // auto cancel booking and free the table
        updateReservationStatus(bookedOfModalTable.Ma_dat_ban, 'Đã hủy do quá giờ giữ bàn' as any);
        if (currentModalTable?.Ma_ban) setTableStatusManual(currentModalTable.Ma_ban, TableStatus.TRONG);
        setAutoCancelInfo('Lịch đặt đã quá thời gian giữ bàn 30 phút. Hệ thống đã tự động hủy lịch đặt và chuyển bàn về trạng thái trống.');
      }
    } catch (e) {
      // ignore
    }
  }, [bookedOfModalTable, currentModalTable, updateReservationStatus, setTableStatusManual]);

  const renderBookedActions = (booking: any) => {
    if (!currentModalTable) return null;
    const state = getBookingTimeState(booking);

    if (state.key === 'temporary') {
      return (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle className="mt-0.5 text-emerald-600 shrink-0" size={20} />
            <p className="text-sm leading-relaxed text-emerald-950 font-semibold">
              Bàn này đã có lịch đặt lúc <strong>{booking.Gio_dat}</strong>. Bạn có thể tạo phiên tạm thời nhưng cần kết thúc trước <strong>{state.returnBy}</strong> để chuẩn bị bàn cho khách đặt trước.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={async () => {
                const phone = window.prompt('Nhập SĐT khách đại diện cho phiên tạm thời (10 chữ số):');
                const cleanPhone = phone?.replace(/\D/g, '') || '';
                if (cleanPhone.length !== 10) return alert('Số điện thoại không hợp lệ.');
                await startTableSession(currentModalTable.Ma_ban, cleanPhone, currentModalTable.Suc_chua, undefined, 'Khách vãng lai');
                setIsModalOpen(false);
                setSelectedTableId(null);
                alert(`Đã tạo phiên tạm thời. Vui lòng kết thúc trước ${state.returnBy} để chuẩn bị bàn.`);
              }}
              className="py-3 rounded-xl bg-emerald-600 text-white text-xs font-black uppercase tracking-wide hover:bg-emerald-700 shadow-sm"
            >
              TẠO PHIÊN TẠM THỜI
            </button>
            <button
              onClick={() => { setIsModalOpen(false); setSelectedTableId(null); }}
              className="py-3 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-black uppercase tracking-wide hover:bg-gray-50"
            >
              CHỌN BÀN KHÁC
            </button>
          </div>
        </div>
      );
    }

    if (state.key === 'near') {
      return (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 text-[#EE3124] shrink-0" size={20} />
            <p className="text-sm leading-relaxed text-red-950 font-semibold">
              Bàn này sắp đến giờ giữ bàn. Vui lòng không tạo phiên mới để đảm bảo phục vụ khách đã đặt trước.
            </p>
          </div>
          <button
            onClick={() => { setIsModalOpen(false); setSelectedTableId(null); }}
            className="w-full py-3 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-black uppercase tracking-wide hover:bg-gray-50"
          >
            CHỌN BÀN KHÁC
          </button>
        </div>
      );
    }

    if (state.key === 'checkin') {
      return (
        <div className="space-y-3">
          <button
            onClick={() => handleStartBookingSession(booking.Ma_dat_ban, currentModalTable.Ma_ban, booking.So_dien_thoai)}
            className="w-full py-4 rounded-2xl bg-[#EE3124] text-white text-sm font-black uppercase tracking-wide hover:bg-[#D42A1E] shadow-lg"
          >
            BẮT ĐẦU PHIÊN PHỤC VỤ (CHECK-IN)
          </button>
          <p className="text-[11px] text-gray-500 text-center font-medium">
            Khi bấm, hệ thống kích hoạt bàn, tạo mã phiên tự động, gắn SĐT khách đại diện và chuyển bàn sang trạng thái “Có khách”.
          </p>
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 text-[#EE3124] shrink-0" size={20} />
          <p className="text-sm leading-relaxed text-red-950 font-semibold">
            Lịch đặt đã quá thời gian giữ bàn 30 phút. Hệ thống đã tự động hủy lịch đặt và chuyển bàn về trạng thái trống.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() => setIsModalOpen(false)}
            className="py-3 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-black uppercase tracking-wide hover:bg-gray-50"
          >
            ĐÓNG
          </button>
          <button
            onClick={() => {
              setSelectedHistorySession(null);
              setIsModalOpen(false);
            }}
            className="py-3 rounded-xl bg-[#EE3124] text-white text-xs font-black uppercase tracking-wide hover:bg-[#D42A1E]"
          >
            XEM LỊCH SỬ ĐẶT BÀN
          </button>
        </div>
      </div>
    );
  };

  // Table capacity for validation (use when creating immediate session)
  const tableCapacity = currentModalTable?.Suc_chua ?? 12;

  // Compute receipt cost
  let sessionCost = 0;
  let dishesSpentList: { name: string; qty: number; total: number }[] = [];

  if (activeSessionOfModalTable) {
    const sessionOrders = orders.filter(o => o.Ma_phien === activeSessionOfModalTable.Ma_phien);
    sessionOrders.forEach(ord => {
      const details = orderDetails.filter(od => od.Ma_hd_dat_mon === ord.Ma_hd_dat_mon && od.Trang_thai_mon !== OrderItemStatus.DA_HUY);
      details.forEach(det => {
        const dName = dishes.find(d => d.Ma_mon === det.Ma_mon)?.Ten_mon || 'Đặc Sản Nấu Lẩu';
        const cost = det.Don_gia_tai_thoi_diem * det.So_luong;
        sessionCost += cost;

        const exist = dishesSpentList.find(dl => dl.name === dName);
        if (exist) {
          exist.qty += det.So_luong;
          exist.total += cost;
        } else {
          dishesSpentList.push({ name: dName, qty: det.So_luong, total: cost });
        }
      });
    });
  }

  // Generate dynamic active timer
  const getActiveTimer = (startTime: string) => {
    const elapsedMs = Date.now() - new Date(startTime).getTime();
    const elapsedMins = Math.floor(elapsedMs / 60000);
    const hrs = Math.floor(elapsedMins / 60);
    const mins = elapsedMins % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6 text-sm" id="receptionist-canvas">

      {/* 1. ONE TOOLBAR for the whole page: page tabs · time (date [+ time on the map]) · search */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-3 py-2.5 flex flex-wrap xl:flex-nowrap items-center gap-2.5" id="reception-header-wrap">
        {/* page tabs */}
        <div className="flex items-center rounded-full bg-gray-100 p-1 gap-1 shrink-0" role="tablist">
          {([
            ['map', 'Sơ đồ bàn'],
            ['history', 'Lịch sử & hoá đơn'],
          ] as const).map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={pageTab === k}
              onClick={() => { setPageTab(k); setSelectedHistorySession(null); }}
              className={`h-9 px-4 rounded-full text-[13px] cursor-pointer whitespace-nowrap transition ${
                pageTab === k ? 'bg-white text-gray-900 font-semibold shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="hidden xl:block flex-1" />

        {/* time: live / back-to-now · date · (time, map only) */}
        <div className="flex items-center rounded-full border border-gray-200 bg-gray-50 p-1 gap-1 shrink-0" id="reception-time-control">
          <button
            onClick={() => {
              setSelectedCalendarDate(getLocalDateValue(new Date()));
              setSelectedCalendarTime(getCurrentWorkingTimeValue());
              setIsViewingCurrent(true);
              setSelectedTableId(null);
            }}
            className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap ${
              viewMode === 'REAL' ? 'bg-white text-[#EE3124] border border-red-100' : 'bg-[#EE3124] text-white shadow-sm hover:bg-[#C0271E]'
            }`}
            title={viewMode === 'REAL' ? 'Đang xem thời điểm hiện tại' : 'Quay về thời điểm hiện tại'}
          >
            {viewMode === 'REAL'
              ? <><span className="w-1.5 h-1.5 rounded-full bg-[#EE3124] animate-pulse" /> Trực tiếp</>
              : <><RotateCcw size={13} /> Về hiện tại</>}
          </button>
          {viewMode !== 'REAL' && (
            <span className={`shrink-0 inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11.5px] font-medium whitespace-nowrap ${
              viewMode === 'FUTURE' ? 'bg-[#F1EAFE] text-[#5B33B5]' : 'bg-gray-200 text-gray-700'
            }`}>
              {viewMode === 'FUTURE' ? <><BookmarkCheck size={12} /> Tương lai</> : 'Quá khứ'}
            </span>
          )}
          <label className="flex items-center gap-1.5 h-8 px-3 rounded-full bg-white border border-gray-200 cursor-pointer">
            <Calendar size={14} className="text-brand-gold shrink-0" />
            <input
              type="date"
              className="bg-transparent border-none text-[13px] font-medium text-gray-800 focus:outline-none focus:shadow-none cursor-pointer"
              value={selectedCalendarDate}
              onChange={e => {
                if (!e.target.value) return;
                setSelectedCalendarDate(e.target.value);
                setIsViewingCurrent(false);
                setSelectedTableId(null);
              }}
            />
          </label>
          {pageTab === 'map' && (
            <label className="flex items-center gap-1.5 h-8 px-3 rounded-full bg-white border border-gray-200 cursor-pointer">
              <Clock size={14} className="text-brand-gold shrink-0" />
              <input
                type="time"
                className="bg-transparent border-none text-[13px] font-medium text-gray-800 focus:outline-none focus:shadow-none cursor-pointer"
                value={selectedCalendarTime}
                onChange={e => {
                  setSelectedCalendarTime(e.target.value);
                  setIsViewingCurrent(false);
                  setSelectedTableId(null);
                }}
              />
            </label>
          )}
        </div>

        {/* one search box: filters the map AND the history */}
        <div className="relative flex-1 xl:flex-none xl:w-72 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
          <input
            type="text"
            placeholder={pageTab === 'map' ? 'Tìm bàn, tên khách, SĐT…' : 'Tìm SĐT, tên khách, mã phiên, bàn…'}
            className="w-full h-10 pl-10 pr-9 rounded-full border border-gray-200 text-[13px] bg-white text-gray-800 placeholder-gray-400 transition"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center cursor-pointer"
              title="Xoá tìm kiếm"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {viewMode === 'PAST' && pageTab === 'map' && (
        <div className="rounded-xl bg-gray-50 border border-gray-200 px-4 py-2 text-[12.5px] text-gray-600 flex items-center gap-2">
          <History size={14} className="text-gray-500" />
          Đang xem sơ đồ lúc <b className="text-gray-900">{selectedCalendarTime} ngày {selectedCalendarDate.split('-').reverse().join('/')}</b> — chỉ để xem. Bấm vào bàn để mở hoá đơn của bàn đó.
        </div>
      )}

      {pageTab === 'map' && (<>
      {/* 2. BUILDING (pick a floor) + FLOOR PLAN (pick a table) */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-4 items-start">
        <aside className="hidden lg:block bg-white rounded-2xl border border-gray-200 shadow-sm p-4 lg:sticky lg:top-0" id="building-3d-panel">
          <div className="flex items-baseline justify-between mb-1">
            <h3 className="font-display text-base font-semibold text-gray-900">Toà nhà</h3>
            <span className="text-[11px] text-gray-500">{tables.length} bàn · 4 tầng</span>
          </div>
          <Building3D
            floors={floorSummaries}
            activeFloor={activeFloor}
            onSelect={floor => {
              setActiveFloor(floor);
              setSelectedTableId(null);
            }}
          />
          <div className="mt-2 pt-3 border-t border-gray-150 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px] text-gray-600">
            {[
              { c: '#4CC287', l: 'Trống' },
              { c: '#F04A38', l: 'Có khách' },
              { c: '#9B6CF6', l: 'Đặt trước' },
              { c: '#F8A93B', l: 'Đang dọn' },
            ].map(x => (
              <span key={x.l} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: x.c }} />
                {x.l}
              </span>
            ))}
          </div>
        </aside>

      {/* 3. Floor plan of the selected floor */}
      <div className="bg-white p-4 md:p-5 rounded-2xl border border-gray-200 shadow-sm relative overflow-hidden min-w-0" id="architectural-blueprint-desk">

        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex items-center gap-3">
              <h3 className="font-display text-xl font-semibold text-gray-900">Tầng {activeFloor}</h3>
              <div className="flex items-center gap-1.5 text-[12px]">
                <span className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">{simStats.trong} trống</span>
                <span className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-red-50 text-[#C0271E] border border-red-100">{simStats.phục_vụ} có khách</span>
                {simStats.dat_truoc > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-[#F1EAFE] text-[#5B33B5] border border-[#E2D6FB]">{simStats.dat_truoc} đặt trước</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
            {/* 3D / flat plan toggle */}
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
            {/* Floor switcher (compact; the only switcher on small screens) */}
            <div className="flex items-center rounded-full border border-gray-200 bg-gray-50 p-1 gap-1">
              {[1, 2, 3, 4].map(floor => (
                <button
                  key={floor}
                  onClick={() => {
                    setActiveFloor(floor);
                    setSelectedTableId(null);
                  }}
                  className={`h-8 min-w-[64px] px-3 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap ${
                    activeFloor === floor ? 'bg-[#EE3124] text-white shadow-sm' : 'text-gray-600 hover:bg-white'
                  }`}
                >
                  Tầng {floor}
                </button>
              ))}
            </div>
            </div>
          </div>

          {(() => {
            const roomItems = currentFloorTables.map(table => ({
              table,
              simStatus: getTableSimulatedStatus(table.Ma_ban, table.Trang_thai),
              booking: findTableBookingAtSelectedTime(table.Ma_ban),
              session: (() => {
                const sess = getSessionAtView(table.Ma_ban);
                return sess ? { ...sess, orderTotal: sessionBillTotal(sess.Ma_phien) } : undefined;
              })(),
              matched: !!searchQuery.trim() && isSearchMatchedTable(table.Ma_ban),
            }));
            return floorView === '3d' ? (
              <Floor3DView floor={activeFloor} items={roomItems} onTableClick={handleTableClick} />
            ) : (
              <FloorPlanRoom floor={activeFloor} items={roomItems} onTableClick={handleTableClick} />
            );
          })()}
        </div>
      </div>

      </div>

      </>)}

      {/* 4. SESSION HISTORY — tabs (serving / completed / cancelled), driven by the shared toolbar (date + search) */}
      {pageTab === 'history' && (() => {
        const dayKey = (d: Date) => getLocalDateValue(d);
        const inRange = (day: string) => day === selectedCalendarDate;
        const q = searchQuery.trim().toLowerCase();
        const sessionBill = (maPhien: string) => {
          let cost = 0;
          orders.filter(o => o.Ma_phien === maPhien).forEach(ord => {
            orderDetails
              .filter(od => od.Ma_hd_dat_mon === ord.Ma_hd_dat_mon && od.Trang_thai_mon !== OrderItemStatus.DA_HUY)
              .forEach(det => { cost += det.Don_gia_tai_thoi_diem * det.So_luong; });
          });
          return cost;
        };
        const guestOf = (s: any) => s.customer_name || (s.Ma_khach_hang && customers?.find((c: any) => c.Ma_khach_hang === s.Ma_khach_hang)?.Ten_khach_hang) || '';
        const phoneOf = (s: any) => s.customer_phone || (s.Ma_khach_hang && customers?.find((c: any) => c.Ma_khach_hang === s.Ma_khach_hang)?.So_dien_thoai) || '';
        const matchSession = (s: any) => !q || [s.Ma_ban, s.Ma_phien, s.Ma_phien_code, guestOf(s), phoneOf(s)].some(v => String(v || '').toLowerCase().includes(q));
        const matchBooking = (r: any) => !q || [r.Ma_ban, r.Ten_khach_hang, r.So_dien_thoai, r.Ma_dat_ban].some(v => String(v || '').toLowerCase().includes(q));

        const byNewest = (a: any, b: any) => new Date(b.Thoi_gian_bat_dau).getTime() - new Date(a.Thoi_gian_bat_dau).getTime();
        const activeList = sessions.filter(s => s.Trang_thai === 'active' && matchSession(s)).sort(byNewest);
        const doneList = sessions
          .filter(s => s.Trang_thai !== 'active' && inRange(dayKey(new Date(s.Thoi_gian_bat_dau))) && matchSession(s))
          .sort(byNewest);
        const cancelledList = reservations
          .filter(r => String(r.Trang_thai).startsWith('Đã hủy') && inRange(r.Ngay_dat) && matchBooking(r))
          .sort((a, b) => `${b.Ngay_dat} ${b.Gio_dat}`.localeCompare(`${a.Ngay_dat} ${a.Gio_dat}`));

        const tabs = [
          { k: 'active' as const, l: 'Đang phục vụ', n: activeList.length },
          { k: 'completed' as const, l: 'Đã hoàn thành', n: doneList.length },
          { k: 'cancelled' as const, l: 'Đã hủy', n: cancelledList.length },
        ];
        const fmtTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--');
        const fmtDate = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
        const fmtDay = (day: string) => day.split('-').reverse().slice(0, 2).join('/');

        const selected = sessions.find(s => s.Ma_phien === selectedHistorySession);
        const selectedBooking = reservations.find(r => r.Ma_dat_ban === selectedHistorySession);

        return (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5 space-y-4" id="receptionist-history-panel">
            {/* header + tabs */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-gray-900">Lịch sử phiên</h3>
                <p className="text-[12px] text-gray-500">
                  Ngày <b className="text-gray-800">{selectedCalendarDate.split('-').reverse().join('/')}</b>
                  {q && <> · lọc theo “<b className="text-gray-800">{searchQuery}</b>”</>}
                  {' '}— đổi ngày và tìm kiếm ở thanh phía trên.
                </p>
              </div>
              <div className="flex items-center rounded-full border border-gray-200 bg-gray-50 p-1 gap-1">
                {tabs.map(t => (
                  <button
                    key={t.k}
                    onClick={() => { setHistTab(t.k); setSelectedHistorySession(null); }}
                    className={`h-8 px-3.5 rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                      histTab === t.k ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-600 hover:bg-white'
                    }`}
                  >
                    {t.k === 'active' && <span className="w-1.5 h-1.5 rounded-full bg-[#EE3124] animate-pulse" />}
                    {t.l}
                    <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] flex items-center justify-center ${histTab === t.k ? 'bg-white/20' : 'bg-gray-200 text-gray-700'}`}>{t.n}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* list */}
              <div className="lg:col-span-7">
                <div className="max-h-[420px] overflow-y-auto pr-1 space-y-2">
                  {histTab !== 'cancelled' && (histTab === 'active' ? activeList : doneList).map(sess => {
                    const isActive = sess.Trang_thai === 'active';
                    const isSel = selectedHistorySession === sess.Ma_phien;
                    const guest = guestOf(sess);
                    const phone = phoneOf(sess);
                    return (
                      <button
                        key={sess.Ma_phien}
                        onClick={() => setSelectedHistorySession(sess.Ma_phien)}
                        className={`w-full text-left px-4 py-3 rounded-xl border flex items-center gap-4 cursor-pointer transition ${
                          isSel ? 'border-[#EE3124] bg-red-50/40 shadow-sm' : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <div className={`shrink-0 w-14 h-14 rounded-xl flex flex-col items-center justify-center ${isActive ? 'bg-[#EE3124] text-white' : 'bg-gray-100 text-gray-800'}`}>
                          <span className="text-[10px] opacity-80 leading-none">Bàn</span>
                          <span className="font-display text-[17px] font-semibold leading-tight">{sess.Ma_ban.replace(' (cũ)', '')}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13.5px] font-medium text-gray-900 truncate">
                            {guest || phone || 'Khách vãng lai'}
                            {sess.Ma_ban.endsWith('(cũ)') && <span className="ml-2 text-[10.5px] text-gray-400">(bàn cũ)</span>}
                          </p>
                          <p className="text-[12px] text-gray-500 truncate">
                            {phone && guest ? `${phone} · ` : ''}Mã {sess.Ma_phien_code || sess.Ma_phien.slice(-6)}
                          </p>
                          <p className="text-[11.5px] text-gray-400 mt-0.5">
                            {fmtDate(sess.Thoi_gian_bat_dau)} · {fmtTime(sess.Thoi_gian_bat_dau)} → {isActive ? 'đang ngồi' : fmtTime(sess.Thoi_gian_ket_thuc)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[15px] font-semibold text-gray-900 tabular-nums">{sessionBill(sess.Ma_phien).toLocaleString()}đ</p>
                          <p className={`text-[11px] ${isActive ? 'text-[#EE3124]' : 'text-emerald-600'}`}>{isActive ? 'Đang phục vụ' : 'Đã thanh toán'}</p>
                        </div>
                      </button>
                    );
                  })}

                  {histTab === 'cancelled' && cancelledList.map(r => {
                    const isSel = selectedHistorySession === r.Ma_dat_ban;
                    return (
                      <button
                        key={r.Ma_dat_ban}
                        onClick={() => setSelectedHistorySession(r.Ma_dat_ban)}
                        className={`w-full text-left px-4 py-3 rounded-xl border flex items-center gap-4 cursor-pointer transition ${
                          isSel ? 'border-[#EE3124] bg-red-50/40 shadow-sm' : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <div className="shrink-0 w-14 h-14 rounded-xl bg-gray-100 text-gray-500 flex flex-col items-center justify-center">
                          <span className="text-[10px] leading-none">Bàn</span>
                          <span className="font-display text-[17px] font-semibold leading-tight line-through decoration-gray-400">{r.Ma_ban.replace(' (cũ)', '')}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13.5px] font-medium text-gray-900 truncate">{r.Ten_khach_hang}</p>
                          <p className="text-[12px] text-gray-500">{r.So_dien_thoai}</p>
                          <p className="text-[11.5px] text-gray-400 mt-0.5">Lịch đặt {fmtDay(r.Ngay_dat)} · {r.Gio_dat}</p>
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-gray-600 bg-gray-100 rounded-full px-2.5 py-1">{r.Trang_thai}</span>
                      </button>
                    );
                  })}

                  {((histTab === 'active' && !activeList.length) || (histTab === 'completed' && !doneList.length) || (histTab === 'cancelled' && !cancelledList.length)) && (
                    <div className="text-center py-12 text-[13px] text-gray-400">
                      {q ? 'Không tìm thấy kết quả phù hợp.' : histTab === 'active' ? 'Hiện không có bàn nào đang phục vụ.' : histTab === 'completed' ? 'Không có phiên nào trong khoảng thời gian này.' : 'Không có lịch đặt nào bị huỷ trong khoảng thời gian này.'}
                    </div>
                  )}
                </div>
              </div>

              {/* detail */}
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 min-h-[300px] h-full flex flex-col">
                  {selected ? (() => {
                    const list: { name: string; qty: number; total: number }[] = [];
                    let total = 0;
                    orders.filter(o => o.Ma_phien === selected.Ma_phien).forEach(ord => {
                      orderDetails
                        .filter(od => od.Ma_hd_dat_mon === ord.Ma_hd_dat_mon && od.Trang_thai_mon !== OrderItemStatus.DA_HUY)
                        .forEach(det => {
                          const name = dishes.find(d => d.Ma_mon === det.Ma_mon)?.Ten_mon || 'Món lẩu';
                          const c = det.Don_gia_tai_thoi_diem * det.So_luong;
                          total += c;
                          const ex = list.find(x => x.name === name);
                          if (ex) { ex.qty += det.So_luong; ex.total += c; } else list.push({ name, qty: det.So_luong, total: c });
                        });
                    });
                    return (
                      <div className="flex-1 flex flex-col">
                        <div className="pb-3 border-b border-gray-200">
                          <p className="text-[11px] uppercase tracking-wider text-gray-500">Hoá đơn phiên</p>
                          <h4 className="font-display text-lg font-semibold text-gray-900">Bàn {selected.Ma_ban} · {guestOf(selected) || phoneOf(selected) || 'Khách vãng lai'}</h4>
                          <p className="text-[12px] text-gray-500">
                            {fmtDate(selected.Thoi_gian_bat_dau)} · {fmtTime(selected.Thoi_gian_bat_dau)} → {selected.Trang_thai === 'active' ? 'đang ngồi' : fmtTime(selected.Thoi_gian_ket_thuc)} · Mã {selected.Ma_phien_code || selected.Ma_phien}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            const t = tables.find(x => x.Ma_ban === selected.Ma_ban);
                            if (t) setActiveFloor(t.Tang);
                            if (selected.Trang_thai === 'active') {
                              setSelectedCalendarDate(getLocalDateValue(new Date()));
                              setSelectedCalendarTime(getCurrentWorkingTimeValue());
                              setIsViewingCurrent(true);
                            } else {
                              const st = new Date(selected.Thoi_gian_bat_dau);
                              setSelectedCalendarDate(getLocalDateValue(st));
                              setSelectedCalendarTime(`${String(st.getHours()).padStart(2, '0')}:${String(st.getMinutes()).padStart(2, '0')}`);
                              setIsViewingCurrent(false);
                            }
                            setSearchQuery(selected.Ma_ban);
                            setPageTab('map');
                          }}
                          className="mt-3 self-start inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-gray-200 bg-white text-[12px] text-gray-700 hover:border-[#EE3124] hover:text-[#EE3124] cursor-pointer"
                        >
                          <MapPin size={13} /> Xem bàn {selected.Ma_ban} trên sơ đồ
                        </button>
                        <div className="flex-1 py-3 space-y-1.5 overflow-y-auto max-h-64">
                          {list.map((it, i) => (
                            <div key={i} className="flex items-center gap-3 text-[13px]">
                              <span className="w-8 text-gray-400 tabular-nums">×{it.qty}</span>
                              <span className="flex-1 text-gray-800 truncate">{it.name}</span>
                              <span className="text-gray-900 tabular-nums">{it.total.toLocaleString()}đ</span>
                            </div>
                          ))}
                          {!list.length && <p className="text-center text-[13px] text-gray-400 py-8">Phiên này chưa gọi món nào.</p>}
                        </div>
                        <div className="pt-3 border-t border-gray-200 flex items-center justify-between">
                          <span className="text-[12px] uppercase tracking-wider text-gray-500">Tổng cộng</span>
                          <span className="text-xl font-semibold text-[#EE3124] tabular-nums">{total.toLocaleString()}đ</span>
                        </div>
                      </div>
                    );
                  })() : selectedBooking ? (
                    <div className="space-y-3">
                      <p className="text-[11px] uppercase tracking-wider text-gray-500">Lịch đặt đã huỷ</p>
                      <h4 className="font-display text-lg font-semibold text-gray-900">{selectedBooking.Ten_khach_hang}</h4>
                      <div className="grid grid-cols-2 gap-2 text-[13px]">
                        <div className="rounded-lg bg-white border border-gray-200 p-2.5"><p className="text-[11px] text-gray-500">SĐT</p><p className="text-gray-900">{selectedBooking.So_dien_thoai}</p></div>
                        <div className="rounded-lg bg-white border border-gray-200 p-2.5"><p className="text-[11px] text-gray-500">Bàn</p><p className="text-gray-900">{selectedBooking.Ma_ban}</p></div>
                        <div className="rounded-lg bg-white border border-gray-200 p-2.5"><p className="text-[11px] text-gray-500">Ngày</p><p className="text-gray-900">{fmtDay(selectedBooking.Ngay_dat)}</p></div>
                        <div className="rounded-lg bg-white border border-gray-200 p-2.5"><p className="text-[11px] text-gray-500">Giờ</p><p className="text-gray-900">{selectedBooking.Gio_dat}</p></div>
                      </div>
                      <p className="text-[12px] text-gray-600 bg-white border border-gray-200 rounded-lg p-2.5">Trạng thái: <b>{selectedBooking.Trang_thai}</b></p>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
                      <FileText size={26} className="text-gray-300 mb-2" />
                      <p className="text-[13px] font-medium text-gray-700">Chọn một phiên để xem hoá đơn</p>
                      <p className="text-[12px] text-gray-500 mt-1">Dùng bộ lọc ngày và ô tìm kiếm phía trên để tra nhanh theo SĐT hoặc mã phiên.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 5. TABLE MODAL — open the table now, book it, or manage its live session */}
      {isModalOpen && currentModalTable && (() => {
        const st = simulatedStatusOfCurrentModal;
        const chip =
          st === TableStatus.CO_KHACH ? { l: 'Có khách', c: 'bg-red-50 text-[#C0271E] border-red-100' }
          : st === 'BOOKED' ? { l: 'Đã đặt trước', c: 'bg-[#F1EAFE] text-[#5B33B5] border-[#E2D6FB]' }
          : st === 'LOCKED_PREP' ? { l: 'Sắp có khách đặt', c: 'bg-amber-50 text-amber-700 border-amber-100' }
          : st === TableStatus.CHUAN_BI ? { l: 'Chuẩn bị đón khách', c: 'bg-sky-50 text-sky-700 border-sky-100' }
          : st === TableStatus.DANG_DON ? { l: 'Đang dọn', c: 'bg-orange-50 text-orange-700 border-orange-100' }
          : { l: 'Đang trống', c: 'bg-emerald-50 text-emerald-700 border-emerald-100' };
        const closeModal = () => { setIsModalOpen(false); setSelectedTableId(null); };
        const field = 'w-full h-11 pl-10 pr-3 rounded-xl border border-gray-200 bg-white text-[14px] text-gray-900 placeholder-gray-400 focus:border-[#EE3124] focus:outline-none focus:ring-2 focus:ring-red-100 transition';
        const label = 'block text-[12.5px] font-medium text-gray-700 mb-1.5';
        const dayBookings = getTableBookingsForDate(currentModalTable.Ma_ban, selectedCalendarDate);
        return (
        <div className="fixed inset-0 bg-[#2B1D14]/45 backdrop-blur-[3px] z-50 flex items-end sm:items-center justify-center sm:p-4" onClick={closeModal}>
          <div
            className="table-modal bg-[#FBF8F3] w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-[0_30px_80px_-20px_rgb(43_29_20/0.45)] relative animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]"
            onClick={e => e.stopPropagation()}
          >
            {/* Header — light, the table code is the hero */}
            <div className="bg-white px-5 pt-5 pb-4 flex items-center gap-3.5 border-b border-[#F0E8DC]">
              <div className="w-14 h-14 rounded-2xl bg-[#FFF1EF] border border-red-100 flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] text-[#C0271E] leading-none">Bàn</span>
                <span className="font-display text-[19px] font-semibold text-[#EE3124] leading-tight">{currentModalTable.Ma_ban}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-[20px] font-semibold text-gray-900 leading-tight">Bàn {currentModalTable.Ma_ban}</h3>
                  <span className={`inline-flex items-center h-6 px-2.5 rounded-full border text-[11.5px] font-medium ${chip.c}`}>{chip.l}</span>
                </div>
                <p className="text-[12.5px] text-gray-500 mt-0.5">
                  Tầng {currentModalTable.Tang} · {currentModalTable.Suc_chua} chỗ · {getTableZone(tables.filter(t => t.Tang === currentModalTable.Tang).findIndex(t => t.Ma_ban === currentModalTable.Ma_ban), currentModalTable.Tang).label}
                </p>
              </div>
              <button
                onClick={closeModal}
                className="w-9 h-9 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 overflow-y-auto">

              {showManualBookingSuccess && (
                <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-100 rounded-xl text-[13px] text-emerald-800 flex items-center gap-2">
                  <CheckCircle size={16} className="text-emerald-600 shrink-0" />
                  <span><b className="font-semibold">Đã đặt bàn.</b> Sơ đồ đã cập nhật theo giờ đã chọn.</span>
                </div>
              )}

              {/* Case 1: FREE (or locked for an upcoming booking) — two tabs: open now / book */}
              {(st === TableStatus.TRONG || st === 'LOCKED_PREP' || st === TableStatus.CHUAN_BI) && (
                <div className="space-y-4">
                  {st === TableStatus.CHUAN_BI && (
                    <div className="rounded-2xl border border-sky-100 bg-sky-50 p-3.5 flex items-center gap-3">
                      <AlertCircle className="text-sky-600 shrink-0" size={18} />
                      <p className="flex-1 text-[13px] text-sky-900">Bàn đang <b>chuẩn bị đón khách</b>. Có thể mở bàn / đặt trước bên dưới, hoặc trả bàn về Trống.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setTableStatusManual(currentModalTable.Ma_ban, TableStatus.TRONG);
                          closeModal();
                          alert(`Đã chuyển trạng thái bàn ${currentModalTable.Ma_ban} về Trống thành công.`);
                        }}
                        className="shrink-0 h-9 px-3 rounded-xl border border-sky-200 bg-white text-[12.5px] font-medium text-sky-800 hover:bg-sky-100 cursor-pointer"
                      >
                        Trả về Trống
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 rounded-full bg-[#F1EBE2] p-1" role="tablist">
                    {([
                      ['now', 'Mở bàn ngay', Play],
                      ['book', 'Đặt trước', BookmarkCheck],
                    ] as const).map(([k, l, Icon]) => (
                      <button
                        key={k}
                        role="tab"
                        aria-selected={freeTab === k}
                        onClick={() => setFreeTab(k)}
                        className={`h-10 rounded-full text-[13.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                          freeTab === k ? 'bg-white text-gray-900 font-semibold shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        <Icon size={14} className={freeTab === k ? (k === 'now' ? 'text-[#EE3124]' : 'text-[#7C4DDB]') : ''} />
                        {l}
                        {k === 'book' && dayBookings.length > 0 && (
                          <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#F1EAFE] text-[#5B33B5] text-[11px] inline-flex items-center justify-center">{dayBookings.length}</span>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* ---- TAB: open the table now ---- */}
                  {freeTab === 'now' && (() => {
                    const [selH, selM] = selectedCalendarTime.split(':').map(Number);
                    const selTotalMin = selH * 60 + selM;
                    const futureBookings = dayBookings
                      .map(b => {
                        const [bookH, bookM] = b.Gio_dat.split(':').map(Number);
                        return { booking: b, time: bookH * 60 + bookM };
                      })
                      .filter(x => x.time > selTotalMin)
                      .sort((a, b) => a.time - b.time);
                    const nextBooking = futureBookings[0];
                    const minutesUntilNextBooking = nextBooking ? nextBooking.time - selTotalMin : null;
                    const cannotCreate = minutesUntilNextBooking !== null && minutesUntilNextBooking < TEMP_SESSION_MINUTES + BOOKING_PREP_BUFFER_MINUTES;

                    // Đang xem thời điểm tương lai: phiên luôn tạo ở hiện tại nên không cho "Mở bàn ngay"
                    if (viewMode === 'FUTURE') {
                      return (
                        <div className="rounded-2xl border border-[#E2D6FB] bg-[#F7F3FE] p-4 flex items-start gap-3">
                          <AlertCircle className="mt-0.5 text-[#7C4DDB] shrink-0" size={20} />
                          <div className="text-[13px] text-[#3E2380] leading-relaxed">
                            <p className="font-semibold">Đang xem thời điểm tương lai</p>
                            <p className="mt-0.5">
                              Phiên bàn luôn được mở tại thời điểm hiện tại, nên không thể "Mở bàn ngay" khi đang xem {selectedCalendarTime} ngày {selectedCalendarDate.split('-').reverse().join('/')}.
                              Hãy dùng <b>Đặt trước</b> cho giờ này, hoặc quay về thời điểm hiện tại để mở bàn.
                            </p>
                            <button onClick={() => setFreeTab('book')} className="mt-2 text-[12.5px] font-medium text-[#7C4DDB] hover:underline cursor-pointer">Đặt trước cho giờ này →</button>
                          </div>
                        </div>
                      );
                    }

                    if (cannotCreate) {
                      return (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
                          <AlertCircle className="mt-0.5 text-amber-600 shrink-0" size={20} />
                          <div className="text-[13px] text-amber-900 leading-relaxed">
                            <p className="font-semibold">Chưa mở bàn được</p>
                            <p className="mt-0.5">
                              Bàn có khách đặt lúc <b>{nextBooking.booking.Gio_dat}</b>, chỉ còn {minutesUntilNextBooking} phút — cần tối thiểu {TEMP_SESSION_MINUTES + BOOKING_PREP_BUFFER_MINUTES} phút ({TEMP_SESSION_MINUTES} phút ăn + {BOOKING_PREP_BUFFER_MINUTES} phút dọn).
                            </p>
                            <button onClick={() => setFreeTab('book')} className="mt-2 text-[12.5px] font-medium text-[#7C4DDB] hover:underline cursor-pointer">Xem lịch đặt của bàn →</button>
                          </div>
                        </div>
                      );
                    }

                    const ready = instantPhone.length === 10 && instantGuests >= 1 && instantGuests <= tableCapacity && viewMode === 'REAL';
                    return (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (instantPhone.trim().length !== 10) {
                            alert('Số điện thoại phải gồm 10 chữ số.');
                            return;
                          }
                          if (viewMode !== 'REAL') {
                            alert('Chỉ mở bàn được khi đang xem thời điểm hiện tại.');
                            return;
                          }
                          try {
                            if (instantGuests < 1 || instantGuests > tableCapacity) return;
                            await startTableSession(currentModalTable.Ma_ban, instantPhone.trim(), instantGuests, undefined, instantCustomerName);
                            setInstantPhone('');
                            setInstantCustomerName('');
                            setInstantGuests(Math.min(2, currentModalTable?.Suc_chua ?? 4));
                            setIsModalOpen(false);
                            setSelectedTableId(null);
                            addToast(`Đã mở bàn ${currentModalTable.Ma_ban}`, 'success');
                          } catch (err: any) {
                            alert(err.message || 'Mở bàn không thành công.');
                          }
                        }}
                        className="space-y-3.5"
                      >
                        <div>
                          <label className={label}>Số điện thoại <span className="text-[#EE3124]">*</span></label>
                          <div className="relative">
                            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input
                              type="tel"
                              inputMode="numeric"
                              required
                              autoFocus
                              placeholder="10 chữ số"
                              className={field}
                              value={instantPhone}
                              onChange={e => setInstantPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            />
                          </div>
                          {instantPhone.length > 0 && instantPhone.length < 10 && (
                            <p className="text-[12px] text-[#C0271E] mt-1">Còn thiếu {10 - instantPhone.length} số.</p>
                          )}
                        </div>

                        <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
                          <div>
                            <label className={label}>Tên khách <span className="text-gray-400 font-normal">(không bắt buộc)</span></label>
                            <div className="relative">
                              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                              <input
                                type="text"
                                placeholder="Anh/chị…"
                                className={field}
                                value={instantCustomerName}
                                onChange={e => setInstantCustomerName(e.target.value)}
                              />
                            </div>
                          </div>
                          <div>
                            <label className={label}>Số khách</label>
                            <div className="h-11 flex items-center rounded-xl border border-gray-200 bg-white">
                              <button type="button" onClick={() => setInstantGuests(Math.max(1, instantGuests - 1))} className="w-10 h-full text-gray-600 hover:text-gray-900 text-lg cursor-pointer" aria-label="Bớt khách">−</button>
                              <span className={`w-8 text-center text-[15px] font-semibold ${instantGuests > tableCapacity ? 'text-[#C0271E]' : 'text-gray-900'}`}>{instantGuests}</span>
                              <button type="button" onClick={() => setInstantGuests(Math.min(tableCapacity, instantGuests + 1))} className="w-10 h-full text-gray-600 hover:text-gray-900 text-lg cursor-pointer" aria-label="Thêm khách">+</button>
                            </div>
                          </div>
                        </div>
                        <p className={`text-[12px] -mt-1.5 text-right ${instantGuests > tableCapacity ? 'text-[#C0271E]' : 'text-gray-500'}`}>
                          {instantGuests > tableCapacity ? 'Vượt quá sức chứa bàn' : `Tối đa ${tableCapacity} khách`}
                        </p>

                        {minutesUntilNextBooking !== null && minutesUntilNextBooking < 150 && (() => {
                          const bufferDate = new Date(new Date(`${selectedCalendarDate}T${nextBooking.booking.Gio_dat}:00`).getTime() - BOOKING_PREP_BUFFER_MINUTES * 60000);
                          const bufferStr = bufferDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                          return (
                            <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-100 rounded-xl text-[12.5px] text-amber-900">
                              Bàn có khách đặt lúc <b>{nextBooking.booking.Gio_dat}</b> — nhắc khách trả bàn trước <b>{bufferStr}</b>.
                            </div>
                          );
                        })()}

                        <button
                          type="submit"
                          disabled={!ready}
                          className={`w-full h-12 rounded-full text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition ${
                            ready ? 'bg-[#EE3124] hover:bg-[#C0271E] text-white shadow-[0_10px_24px_-10px_rgb(238_49_36/0.7)] cursor-pointer' : 'bg-[#EDE6DB] text-gray-400 cursor-not-allowed'
                          }`}
                        >
                          <Play size={15} className="fill-current" /> Mở bàn {currentModalTable.Ma_ban}
                        </button>
                      </form>
                    );
                  })()}

                  {/* ---- TAB: book ahead ---- */}
                  {freeTab === 'book' && (
                    <div className="space-y-4">
                      {/* the table's bookings on the chosen day */}
                      <div className="rounded-2xl bg-white border border-[#F0E8DC] p-4">
                        <div className="flex items-center justify-between mb-2.5">
                          <p className="text-[13px] font-semibold text-gray-900">Lịch ngày {selectedCalendarDate.split('-').reverse().join('/')}</p>
                          <span className="text-[12px] text-gray-500">{dayBookings.length ? `${dayBookings.length} lịch đặt` : 'Chưa có lịch'}</span>
                        </div>
                        {(() => {
                          const timelineStart = 10 * 60;
                          const timelineRange = 22 * 60 - timelineStart;
                          return (
                            <>
                              <div className="relative h-7 bg-emerald-50 border border-emerald-100 rounded-lg overflow-hidden">
                                {dayBookings.map((b, i) => {
                                  const [bH, bM] = b.Gio_dat.split(':').map(Number);
                                  const startMin = bH * 60 + bM;
                                  const leftPct = ((startMin - timelineStart) / timelineRange) * 100;
                                  const widthPct = (BOOKING_LOCK_MINUTES / timelineRange) * 100;
                                  return (
                                    <div
                                      key={i}
                                      className="absolute top-0 h-full bg-[#8B5CF6] flex items-center px-2 overflow-hidden"
                                      style={{ left: `${Math.max(0, leftPct)}%`, width: `${Math.min(widthPct, 100 - leftPct)}%` }}
                                      title={`${b.Ten_khach_hang} · ${b.Gio_dat}`}
                                    >
                                      <span className="text-white text-[11px] truncate">{b.Gio_dat} {b.Ten_khach_hang}</span>
                                    </div>
                                  );
                                })}
                              </div>
                              <div className="flex justify-between text-[10.5px] text-gray-400 mt-1">
                                {[10, 12, 14, 16, 18, 20, 22].map(h => <span key={h}>{h}h</span>)}
                              </div>
                            </>
                          );
                        })()}
                        {dayBookings.length > 0 && (
                          <ul className="mt-2.5 divide-y divide-gray-100">
                            {dayBookings.map((b, i) => {
                              const [bH, bM] = b.Gio_dat.split(':').map(Number);
                              const unlockMin = bH * 60 + bM + BOOKING_LOCK_MINUTES;
                              const unlockStr = `${String(Math.floor(unlockMin / 60)).padStart(2, '0')}:${String(unlockMin % 60).padStart(2, '0')}`;
                              return (
                                <li key={i} className="flex items-center justify-between py-2 text-[13px]">
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span className="w-2 h-2 rounded-full bg-[#8B5CF6] shrink-0" />
                                    <span className="font-medium text-gray-900 truncate">{b.Ten_khach_hang}</span>
                                    <span className="text-gray-500">{maskPhoneNumber(b.So_dien_thoai)}</span>
                                  </span>
                                  <span className="text-[#5B33B5] font-medium shrink-0">{b.Gio_dat}–{unlockStr}</span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      {bookingConflictError && (
                        <div className="flex items-start gap-2 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5">
                          <Ban size={15} className="text-[#EE3124] shrink-0 mt-0.5" />
                          <p className="text-[13px] text-red-800">{bookingConflictError}</p>
                        </div>
                      )}

                      <form onSubmit={e => handleBookTableDirect(e, currentModalTable.Ma_ban)} className="space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className={label}>Tên khách <span className="text-[#EE3124]">*</span></label>
                            <div className="relative">
                              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                              <input
                                type="text"
                                placeholder="Anh/chị…"
                                className={field}
                                value={bookName}
                                onChange={e => { setBookName(e.target.value); setBookingConflictError(''); }}
                              />
                            </div>
                          </div>
                          <div>
                            <label className={label}>Số điện thoại <span className="text-[#EE3124]">*</span></label>
                            <div className="relative">
                              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                              <input
                                type="tel"
                                inputMode="numeric"
                                placeholder="10 chữ số"
                                className={field}
                                value={bookPhone}
                                onChange={e => {
                                  const v = e.target.value.replace(/\D/g, '').slice(0, 10);
                                  setBookPhone(v);
                                  setBookingConflictError('');
                                  setPhoneError(v && !/^\d{10}$/.test(v) ? 'Số điện thoại phải gồm 10 chữ số' : '');
                                }}
                              />
                            </div>
                            {phoneError && <p className="text-[12px] text-[#C0271E] mt-1">{phoneError}</p>}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className={label}>Ngày</label>
                            <div className="relative">
                              <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                              <input
                                type="date"
                                title="Chọn ngày đặt"
                                min={getLocalDateValue()}
                                className={field}
                                value={selectedCalendarDate}
                                onChange={e => {
                                  const val = e.target.value;
                                  if (!bookingDateIsTodayOrAfter(val)) { setBookingDateError('Ngày đặt không được ở quá khứ'); return; }
                                  setSelectedCalendarDate(val);
                                  setBookingDateError('');
                                  setBookingTimeError('');
                                  setBookingConflictError('');
                                  setIsViewingCurrent(false);
                                }}
                              />
                            </div>
                            {bookingDateError && <p className="mt-1 text-[12px] text-[#C0271E]">{bookingDateError}</p>}
                          </div>
                          <div>
                            <label className={label}>Giờ đến</label>
                            <div className="relative">
                              <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                              {(() => {
                                const lockedSlots = getLockedMinutesForTable(currentModalTable.Ma_ban, selectedCalendarDate);
                                return (
                                  <select
                                    title="Chọn giờ đặt"
                                    className={`${field} appearance-none cursor-pointer`}
                                    value={bookingTimeOptions.includes(selectedCalendarTime) ? selectedCalendarTime : ''}
                                    onChange={e => { setSelectedCalendarTime(e.target.value); setBookingTimeError(''); setBookingConflictError(''); setIsViewingCurrent(false); }}
                                  >
                                    <option value="" disabled>Chọn giờ</option>
                                    {bookingTimeOptions.map(option => {
                                      const [oH, oM] = option.split(':').map(Number);
                                      const oMin = oH * 60 + oM;
                                      // Khóa cả các mốc trước lẫn sau lịch có sẵn chưa đủ 2,5 giờ
                                      const conflict = lockedSlots.find(s => Math.abs(oMin - s.start) < BOOKING_LOCK_MINUTES);
                                      const isToday = selectedCalendarDate === getLocalDateValue();
                                      const now = new Date();
                                      const isPastTime = isToday && oMin <= now.getHours() * 60 + now.getMinutes();
                                      return (
                                        <option
                                          key={option}
                                          value={option}
                                          disabled={!!conflict || isPastTime}
                                          style={conflict || isPastTime ? { color: '#bbb' } : {}}
                                        >
                                          {option}
                                          {conflict ? ` — trùng lịch ${conflict.label}` : ''}
                                          {isPastTime ? ' — đã qua' : ''}
                                        </option>
                                      );
                                    })}
                                  </select>
                                );
                              })()}
                            </div>
                            {bookingTimeError && <p className="mt-1 text-[12px] text-[#C0271E]">{bookingTimeError}</p>}
                          </div>
                        </div>

                        {(() => {
                          const ok = bookName.trim() && /^\d{10}$/.test(bookPhone) && bookingTimeOptions.includes(selectedCalendarTime);
                          return (
                            <button
                              type="submit"
                              disabled={!ok}
                              className={`w-full h-12 rounded-full text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition ${
                                ok ? 'bg-[#7C4DDB] hover:bg-[#6A3CC9] text-white shadow-[0_10px_24px_-10px_rgb(124_77_219/0.7)] cursor-pointer' : 'bg-[#EDE6DB] text-gray-400 cursor-not-allowed'
                              }`}
                            >
                              <BookmarkCheck size={16} /> Đặt bàn {bookingTimeOptions.includes(selectedCalendarTime) ? `lúc ${selectedCalendarTime}` : ''}
                            </button>
                          );
                        })()}
                      </form>
                    </div>
                  )}
                </div>
              )}

              {/* Case 2: BOOKED -> reservation management */}
              {simulatedStatusOfCurrentModal === 'BOOKED' && bookedOfModalTable && (() => {
                const bookingState = getBookingTimeState(bookedOfModalTable);
                const guestCount = getReservationGuestCount(bookedOfModalTable, currentModalTable.Suc_chua);
                const phoneText = showFullPhone ? bookedOfModalTable.So_dien_thoai : maskPhoneNumber(bookedOfModalTable.So_dien_thoai);
                const stateClasses = getBookingStateClasses(bookingState.tone);

                return (
                  <div className="space-y-5">
                    <div className="rounded-3xl border border-purple-200 bg-white shadow-sm overflow-hidden">
                      <div className="bg-purple-50/80 border-b border-purple-100 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="space-y-2">
                          <span className="inline-flex w-fit items-center rounded-full bg-purple-600 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-white">
                            Khách đã đặt lịch
                          </span>
                          <div>
                            <h4 className="text-xl font-black text-gray-950 tracking-tight">{bookedOfModalTable.Ten_khach_hang}</h4>
                            <p className="text-xs font-semibold text-gray-500 mt-1">Trạng thái: Đang chờ khách đến</p>
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                          <span className={`inline-flex items-center justify-center rounded-full border px-3 py-2 text-[10px] font-black uppercase tracking-wide ${stateClasses}`}>
                            {bookingState.label}
                          </span>
                          {/* HUỤ ĐẶT BÀN button */}
                          <button
                            onClick={() => {
                              setCancelTargetBookingId(bookedOfModalTable.Ma_dat_ban);
                              setShowCancelBookingConfirm(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-3 py-2 text-[10px] font-black uppercase text-red-700 hover:bg-red-100 hover:border-red-400 transition"
                          >
                            <Trash2 size={12} />
                            Huỷ đặt bàn
                          </button>
                        </div>
                      </div>

                      <div className="p-5 space-y-5">
                        {autoCancelInfo && (
                          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
                            {autoCancelInfo}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-gray-500">Số điện thoại</p>
                            <div className="mt-2 flex items-center justify-between gap-3">
                              <span className="font-mono text-lg font-black text-gray-950">{phoneText}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (showFullPhone) {
                                    window.open(`tel:${bookedOfModalTable.So_dien_thoai}`);
                                    return;
                                  }
                                  setShowCallConfirm(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-[11px] font-black uppercase text-gray-700 hover:border-[#EE3124] hover:text-[#EE3124]"
                              >
                                <Phone size={14} />
                                Gọi khách
                              </button>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-gray-500">Số khách</p>
                            <p className="mt-2 text-lg font-black text-gray-950">{guestCount} người</p>
                          </div>

                          <div className="rounded-2xl border border-gray-200 bg-white p-4">
                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-gray-500">Ngày giữ bàn</p>
                            <p className="mt-2 text-base font-black text-gray-950">{formatDisplayDate(bookedOfModalTable.Ngay_dat)}</p>
                          </div>

                          <div className="rounded-2xl border border-gray-200 bg-white p-4">
                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-gray-500">Giờ giữ bàn</p>
                            <p className="mt-2 text-base font-black text-gray-950">{bookedOfModalTable.Gio_dat}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                          {[
                            'ĐẶT TRƯỚC - CHỜ KHÁCH',
                            'CÒN CÓ THỂ TẠO PHIÊN TẠM',
                            'SẮP ĐẾN GIỜ GIỮ BÀN',
                            'QUÁ GIỜ GIỮ BÀN',
                            'ĐÃ HỦY DO QUÁ GIỜ'
                          ].map(label => {
                            const active = bookingState.label === label;
                            const isGreen = label === 'CÒN CÓ THỂ TẠO PHIÊN TẠM' || label === 'ĐÃ HỦY DO QUÁ GIỜ';
                            const isRed = label === 'SẮP ĐẾN GIỜ GIỮ BÀN' || label === 'QUÁ GIỜ GIỮ BÀN';
                            return (
                              <span
                                key={label}
                                className={`min-h-12 rounded-xl border px-2 py-2 text-center text-[9px] font-black uppercase leading-tight flex items-center justify-center ${
                                  active
                                    ? isGreen
                                      ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                                      : isRed
                                        ? 'border-red-300 bg-red-100 text-red-800'
                                        : 'border-purple-300 bg-purple-100 text-purple-800'
                                    : 'border-gray-200 bg-gray-50 text-gray-400'
                                }`}
                              >
                                {label}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {renderBookedActions(bookedOfModalTable)}
                  </div>
                );
              })()}

              {showCallConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                  <div className="absolute inset-0 bg-black/40" onClick={() => setShowCallConfirm(false)} />
                  <div className="relative w-full max-w-sm bg-white rounded-3xl border border-gray-200 p-5 z-10 shadow-2xl">
                    <div className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-2xl bg-red-50 text-[#EE3124] flex items-center justify-center shrink-0">
                        <Phone size={18} />
                      </div>
                      <div>
                        <p className="font-black text-gray-950 leading-snug">Bạn muốn hiển thị số điện thoại đầy đủ để liên hệ khách?</p>
                        <p className="text-sm text-gray-500 mt-2">Số điện thoại sẽ được mở đầy đủ trong popup quản lý bàn sau khi xác nhận.</p>
                      </div>
                    </div>
                    <div className="flex gap-3 mt-5">
                      <button
                        onClick={() => setShowCallConfirm(false)}
                        className="flex-1 py-3 border border-gray-300 rounded-xl text-xs font-black uppercase text-gray-700 hover:bg-gray-50"
                      >
                        HỦY
                      </button>
                      <button
                        onClick={() => { setShowFullPhone(true); setShowCallConfirm(false); }}
                        className="flex-1 py-3 bg-[#EE3124] text-white rounded-xl text-xs font-black uppercase hover:bg-[#D42A1E]"
                      >
                        HIỂN THỊ
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {showLateBookingConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                  <div className="absolute inset-0 bg-black/40" onClick={() => setShowLateBookingConfirm(false)} />
                  <div className="relative w-full max-w-md bg-white rounded-3xl border border-yellow-200 p-6 z-10 shadow-2xl">
                    <div className="flex items-center gap-3 mb-4">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-yellow-100 text-yellow-700 text-lg">⚠️</span>
                      <h3 className="text-base font-black text-gray-900">Lưu ý giờ đóng cửa</h3>
                    </div>
                    <p className="text-sm text-gray-700 leading-relaxed">⚠️ Lưu ý: Nhà hàng sẽ đóng cửa vào lúc {CLOSING_TIME_LABEL}. Bạn có chắc chắn vẫn muốn giữ khung giờ đặt bàn này không?</p>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                      <button
                        onClick={() => {
                          if (pendingBookingTableId) {
                            createReservation(pendingBookingTableId);
                          }
                          setShowLateBookingConfirm(false);
                          setPendingBookingTableId(null);
                        }}
                        className="flex-1 py-3 bg-[#EE3124] text-white rounded-lg font-black uppercase hover:bg-[#d6281e]"
                      >
                        Tiếp tục đặt
                      </button>
                      <button
                        onClick={() => setShowLateBookingConfirm(false)}
                        className="flex-1 py-3 border border-gray-300 bg-white text-gray-700 rounded-lg font-black uppercase hover:bg-gray-50"
                      >
                        Thay đổi giờ
                      </button>
                    </div>
                  </div>
                </div>
              )}


              {/* ─── CANCEL RESERVATION CONFIRMATION DIALOG ─── */}
              {showCancelBookingConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                  <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowCancelBookingConfirm(false)} />
                  <div className="relative w-full max-w-sm bg-white rounded-3xl border border-red-200 p-6 z-10 shadow-2xl">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="h-12 w-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                        <Trash2 size={22} />
                      </div>
                      <div>
                        <h3 className="text-base font-black text-gray-900">Xác nhận hủy đặt bàn?</h3>
                        <p className="text-xs text-gray-500 mt-0.5">Hành động này không thể hoàn tác.</p>
                      </div>
                    </div>
                    <p className="text-sm text-gray-700 leading-relaxed bg-red-50 border border-red-100 rounded-xl px-4 py-3">
                      Lịch đặt bàn sẽ bị <strong>hủy bỏ hoàn toàn</strong>. Bàn sẽ được trả về trạng thái <strong>trống</strong> và có thể đặt lại.
                    </p>
                    <div className="mt-5 flex gap-3">
                      <button
                        onClick={() => { setShowCancelBookingConfirm(false); setCancelTargetBookingId(null); }}
                        className="flex-1 py-3 border border-gray-300 bg-white rounded-xl text-xs font-black uppercase text-gray-700 hover:bg-gray-50 transition"
                      >
                        GIỮ LẠI
                      </button>
                      <button
                        onClick={handleCancelReservation}
                        className="flex-1 py-3 bg-[#EE3124] hover:bg-[#D42A1E] text-white rounded-xl text-xs font-black uppercase shadow-lg transition flex items-center justify-center gap-1.5"
                      >
                        <Trash2 size={13} />
                        XÁC NHẬN HỦY
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Case 4: ACTIVE / CO_KHACH -> Consumption session monitoring and billing */}
              {simulatedStatusOfCurrentModal === TableStatus.CO_KHACH && activeSessionOfModalTable && (
                <div className="space-y-6">
                  <div className="rounded-3xl border border-red-200 bg-red-50 p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-[9px] uppercase tracking-[0.35em] text-[#B91C1C] font-black">Đang phục vụ</p>
                        <h3 className="text-lg font-black uppercase tracking-[0.05em] text-gray-900">Mã phiên: {formatSessionCode(activeSessionOfModalTable)}</h3>
                      </div>
                      <span className="rounded-full border border-red-200 bg-white px-4 py-2 text-[10px] font-black uppercase text-[#991B1B]">LIVE</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 mt-5 sm:grid-cols-2">
                      <div className="rounded-2xl bg-white p-4 border border-gray-200 shadow-sm">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-black">Mã phiên</p>
                        <p className="mt-2 text-sm font-black text-gray-900">{formatSessionCode(activeSessionOfModalTable)}</p>
                      </div>
                      <div className="rounded-2xl bg-white p-4 border border-gray-200 shadow-sm">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-black">SĐT khách đại diện</p>
                        <p className="mt-2 text-sm font-black text-gray-900">{maskPhoneNumber(activeSessionOfModalTable.customer_phone || activeSessionOfModalTable.So_dien_thoai || '')}</p>
                      </div>
                    </div>

                    <a
                      href={`/customer?table=${encodeURIComponent(currentModalTable?.Ma_ban || '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white px-4 py-2.5 text-xs font-bold text-[#EE3124] hover:bg-red-100/60 transition"
                    >
                      <ArrowUpRight size={15} />
                      Mở trang gọi món khách (Bàn {currentModalTable?.Ma_ban})
                    </a>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-3xl bg-white p-4 border border-gray-200 shadow-sm">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-black">Giờ vào bàn</p>
                      <p className="mt-2 text-base font-black text-gray-900">{new Date(activeSessionOfModalTable.Thoi_gian_bat_dau).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                    <div className="rounded-3xl bg-white p-4 border border-gray-200 shadow-sm">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-black">Đã ngồi</p>
                      <p className="mt-2 flex items-center gap-2 text-base font-black text-[#B91C1C]"><Clock size={18} className="text-[#B91C1C]" />{getActiveTimer(activeSessionOfModalTable.Thoi_gian_bat_dau)}</p>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-black">Món đã gọi</p>
                    </div>
                    <div className="space-y-3 max-h-48 overflow-y-auto">
                      {dishesSpentList.length > 0 ? dishesSpentList.map((dl, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-gray-50 p-3 text-sm font-semibold text-gray-700">
                          <span className="text-gray-500">x{dl.qty}</span>
                          <span className="flex-1 text-left truncate">{dl.name}</span>
                          <span className="font-black text-gray-900">{dl.total.toLocaleString()}đ</span>
                        </div>
                      )) : (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-5 text-center text-sm text-gray-500">
                          Chưa có món nào được gọi.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-black">Tạm tính</p>
                        <p className="mt-2 text-2xl font-black text-gray-900">{sessionCost.toLocaleString()}đ</p>
                      </div>
                      <button
                        onClick={() => setShowClosingConfirm(true)}
                        className="rounded-2xl bg-[#EE3124] px-6 py-3 text-sm font-black uppercase tracking-[0.14em] text-white shadow-xl hover:bg-[#d6281e] transition">
                        Kết thúc & trả bàn
                      </button>
                    </div>

                    {showClosingConfirm && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center">
                        <div className="absolute inset-0 bg-black/40" onClick={() => setShowClosingConfirm(false)} />
                        <div className="relative w-full max-w-md bg-white rounded-2xl border border-red-200 p-6 z-10 shadow-lg">
                          <p className="text-center text-sm font-black uppercase tracking-[0.18em] text-red-900 mb-3">Xác nhận kết thúc phiên?</p>
                          <p className="text-center text-sm text-gray-700 mb-4">⚠️ KẾT THÚC PHIÊN PHỤC VỤ & chuyển bàn {currentModalTable?.Ma_ban} sang "Đang dọn"?</p>
                          {(() => {
                            // Món chưa xong của phiên: cảnh báo trước khi kết thúc
                            const sessionOrderIds = orders.filter(o => o.Ma_phien === activeSessionOfModalTable.Ma_phien).map(o => o.Ma_hd_dat_mon);
                            const items = orderDetails.filter(od => sessionOrderIds.includes(od.Ma_hd_dat_mon));
                            const waiting = items.filter(od => od.Trang_thai_mon === OrderItemStatus.DANG_CHO);
                            const inKitchen = items.filter(od => od.Trang_thai_mon === OrderItemStatus.DANG_CHE_BIEN || od.Trang_thai_mon === OrderItemStatus.DA_HOAN_THANH);
                            if (waiting.length === 0 && inKitchen.length === 0) return null;
                            const qty = (list: typeof items) => list.reduce((sum, od) => sum + od.So_luong, 0);
                            return (
                              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-900 space-y-1" id="closing-unfinished-warning">
                                <p className="font-bold">Bàn còn món chưa phục vụ xong:</p>
                                {waiting.length > 0 && <p>• {qty(waiting)} phần chưa được bếp nhận — sẽ bị <b>hủy</b> và không tính tiền.</p>}
                                {inKitchen.length > 0 && <p>• {qty(inKitchen)} phần đang nấu / chờ lên món — sẽ được <b>chốt là đã phục vụ</b> (đã trừ kho, vẫn tính tiền).</p>}
                              </div>
                            );
                          })()}
                          <div className="flex gap-3">
                            <button
                              onClick={() => setShowClosingConfirm(false)}
                              className="flex-1 py-3 border border-gray-300 bg-white text-gray-700 rounded-lg font-bold uppercase hover:bg-gray-50">
                              Hủy bỏ
                            </button>
                            <button
                              onClick={() => {
                                closeSessionAndPay(activeSessionOfModalTable.Ma_phien);
                                setIsModalOpen(false);
                                setShowClosingConfirm(false);
                              }}
                              className="flex-1 py-3 bg-[#EE3124] text-white rounded-lg font-black uppercase hover:bg-[#d6281e]">
                              ĐỒNG Ý KẾT THÚC
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mismatch exception case: Table is occupied but no active session is found in database */}
              {simulatedStatusOfCurrentModal === TableStatus.CO_KHACH && !activeSessionOfModalTable && (
                <div className="space-y-6">
                  <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="text-amber-600 mt-0.5 shrink-0" size={20} />
                      <div className="space-y-1">
                        <p className="text-xs font-black uppercase text-amber-950">Không tìm thấy phiên hoạt động!</p>
                        <p className="text-xs text-amber-800 leading-relaxed">
                          Bàn này đang ghi nhận trạng thái <strong className="font-bold">Có khách</strong> nhưng hệ thống không tìm thấy phiên ăn uống nào đang hoạt động.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                    <p className="text-xs font-semibold text-gray-700">
                      Bạn có thể chọn một trong các hành động dưới đây để đồng bộ lại trạng thái bàn:
                    </p>
                    <div className="flex flex-col gap-3">
                      <button
                        onClick={() => {
                          setTableStatusManual(currentModalTable.Ma_ban, TableStatus.TRONG);
                          setIsModalOpen(false);
                          alert(`Đã chuyển trạng thái bàn ${currentModalTable.Ma_ban} về Trống thành công.`);
                        }}
                        className="w-full py-3 bg-[#EE3124] hover:bg-[#d6281e] text-white rounded-2xl text-xs font-black uppercase shadow-md transition"
                      >
                        Giải phóng bàn về Trống
                      </button>
                      <button
                        onClick={() => {
                          setTableStatusManual(currentModalTable.Ma_ban, TableStatus.CHUAN_BI);
                          setIsModalOpen(false);
                          alert(`Đã chuyển trạng thái bàn ${currentModalTable.Ma_ban} về Chuẩn bị đón khách.`);
                        }}
                        className="w-full py-3 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-2xl text-xs font-black uppercase transition"
                      >
                        Chuyển về Chuẩn bị đón khách
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Case 5: CLEANUP / DANG_DON -> clearance */}
              {simulatedStatusOfCurrentModal === TableStatus.DANG_DON && (
                <div className="space-y-4 text-center py-4">
                  <AlertCircle size={32} className="mx-auto text-orange-500 animate-pulse animate-spin-slow" />
                  <div>
                    <h4 className="font-black text-orange-950 text-xs uppercase tracking-wider block">Dọn bàn {currentModalTable.Ma_ban}</h4>
                    <p className="text-[11px] text-gray-500 px-6 mt-1.5">Chọn trạng thái tương ứng để cập nhật thời gian làm sạch bàn lẩu nấm.</p>
                  </div>

                  {!tablesBeingCleaned.includes(currentModalTable.Ma_ban) ? (
                    <button
                      onClick={() => {
                        setTablesBeingCleaned(prev => [...prev, currentModalTable.Ma_ban]);
                        alert(`Đã bắt đầu quy trình dọn dẹp tại bàn ${currentModalTable.Ma_ban}! Nhân viên dọn dẹp đang dọn vệ sinh lò lẩu.`);
                      }}
                      className="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white font-extrabold rounded-lg text-xs cursor-pointer shadow-xs transition uppercase flex items-center justify-center space-x-1.5"
                    >
                      <span>Bắt đầu dọn bàn</span>
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <div className="bg-orange-50 p-3 rounded-lg border border-orange-200 text-xs text-orange-850 flex items-center justify-center space-x-2 animate-pulse">
                        <span className="w-2 h-2 rounded-full bg-orange-600 block animate-ping"></span>
                        <span className="font-bold">Đang dọn bàn…</span>
                      </div>

                      <button
                        onClick={() => {
                          setTableStatusManual(currentModalTable.Ma_ban, TableStatus.TRONG);
                          setTablesBeingCleaned(prev => prev.filter(id => id !== currentModalTable.Ma_ban));
                          setIsModalOpen(false);
                          alert(`Bàn ${currentModalTable.Ma_ban} đã dọn dẹp sạch sẽ. Sẵn sàng đón lượt khách tiếp theo!`);
                        }}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-lg text-xs cursor-pointer shadow-md transition uppercase"
                      >
                        Dọn xong · trả bàn trống
                      </button>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        </div>
        );
      })()}

      {/* 5. POPUP MODAL: PRINT MACHINE PIECE PREVIEW (ERP DRAFT PRINT TEMPLATE) */}
      {showFormSampleId && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] border-2 border-dashed border-gray-400 rounded-xl p-6 w-full max-w-sm space-y-4 animate-in fade-in zoom-in text-gray-800 shadow-2xl relative">
            <button
              onClick={() => setShowFormSampleId(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-650 cursor-pointer font-bold text-lg"
            >
              ✕
            </button>

            {/* Template Header block */}
            <div className="text-center font-sans space-y-1">
              <h1 className="text-sm font-black tracking-widest text-[#EE3124]">LẨU NẤM GIA KHÁNH</h1>
              <p className="text-[9px] text-gray-500 uppercase tracking-widest">--- MẪU IN PHIẾU BÀN ĐỒNG BỘ ---</p>
              <p className="text-[10px] text-gray-400 font-mono">Bản nháp trực quầy Lễ Tân</p>
            </div>

            <div className="border-t border-b border-dashed border-gray-300 py-3 space-y-2 text-xs">
              <div className="flex justify-between font-mono">
                <span>Số Bàn Ăn:</span>
                <span className="font-bold text-gray-900">Bàn {showFormSampleId}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span>Mã Phiên Trình Bày:</span>
                <span className="font-bold text-blue-600">s_{showFormSampleId}_DEMO</span>
              </div>
              <div className="flex justify-between font-mono">
                <span>Code đối soát:</span>
                <span className="font-bold text-[#EE3124]">9X42A</span>
              </div>
              <div className="flex justify-between">
                <span>Đại diện đặt:</span>
                <span className="font-semibold text-gray-800">Hoàng Khánh Vy (Phòng VIP)</span>
              </div>
              <div className="flex justify-between">
                <span>Điện thoại:</span>
                <span className="font-mono font-bold text-gray-800">0938.888.999</span>
              </div>
            </div>

            <div className="bg-white p-3 rounded-xl border text-center space-y-1">
              <span className="text-[10px] text-indigo-700 font-bold block bg-indigo-50 py-0.5 rounded uppercase tracking-wider">
                PHIỀU BIÊN NHẬN GIỮ BÀN
              </span>
              <p className="text-[10px] text-gray-500 leading-relaxed pt-1">
                Lưu hành nội bộ bộ phận lễ tân & quản lý bàn lẩu. Đơn hàng tự động lưu trữ trên máy chủ an toàn.
              </p>
            </div>

            <button
              onClick={() => {
                alert('Phiếu đang được in thử ra máy quầy lễ tân chi nhánh...');
                setShowFormSampleId(null);
              }}
              className="w-full py-2 bg-[#EE3124] hover:bg-brand-red-dark text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center justify-center space-x-1"
            >
              <Printer size={13} />
              <span>XÁC NHẬN IN THỬ TẠI QUẦY</span>
            </button>
          </div>
        </div>
      )}

    </div>
  );

  // Helper Sub-Component to render table cards inside blueprint map
  function renderTableCard(
    table: typeof tables[0], 
    simStatus: string | TableStatus, 
    booking: typeof reservations[0] | undefined, 
    session: typeof sessions[0] | undefined
  ) {
    let cardStyle = '';
    let textStyle = '';
    let badgeText = '';
    let indicatorBulb = '';

    if (simStatus === 'BOOKED' && booking) {
      cardStyle = 'bg-stone-50 border-2 border-indigo-600 hover:bg-indigo-50/55';
      textStyle = 'text-indigo-950';
      badgeText = `Lịch: ${booking.Gio_dat}`;
      indicatorBulb = 'bg-[#7B2CBF] scale-[1.1] animate-pulse';
    } else if (simStatus === TableStatus.CO_KHACH) {
      cardStyle = 'bg-[#EE3124] text-white hover:bg-[#d6281e] border-2 border-[#EE3124]';
      textStyle = 'text-white';
      // Dynamically calculate timer text
      const timerText = session ? getActiveTimer(session.Thoi_gian_bat_dau) : '';
      badgeText = timerText || 'Đang ăn';
      indicatorBulb = 'bg-white block animate-pulse';
    } else if (simStatus === TableStatus.DANG_DON) {
      cardStyle = 'bg-gray-100 text-gray-500 hover:bg-gray-200 border-2 border-gray-300';
      textStyle = 'text-gray-700';
      badgeText = 'Lau dọn';
      indicatorBulb = 'bg-orange-500';
    } else {
      // Normal Available state
      cardStyle = 'bg-[#E8F5E9] hover:bg-[#C8E6C9] border-2 border-emerald-300 text-emerald-900';
      textStyle = 'text-emerald-950';
      badgeText = 'Trống';
      indicatorBulb = 'bg-emerald-500';
    }

    return (
      <button
        onClick={() => handleTableClick(table.Ma_ban)}
        className={`w-full p-3.5 rounded-lg text-left h-32 flex flex-col justify-between transition-all duration-200 hover:shadow-md cursor-pointer select-none relative ${cardStyle}`}
        id={`table-trigger-${table.Ma_ban}`}
      >
        {/* Table information display */}
        <div className="flex justify-between items-start w-full">
          <div>
            <h4 className="font-sans font-black text-base tracking-tight leading-none block">{table.Ma_ban}</h4>
            <span className={`text-[8px] font-bold block mt-1 px-1 py-0.5 rounded uppercase font-mono tracking-wider border align-middle max-w-fit ${
              simStatus === TableStatus.CO_KHACH
                ? 'bg-white/20 border-white/40 text-white'
                : 'bg-black/5 border-black/10 text-gray-500'
            }`}>
              Bàn {table.Suc_chua} Ghế
            </span>
          </div>

          {/* Connected Bulb status element WITHOUT P_STATUS label */}
          <div className="flex items-center shrink-0">
            <span className={`w-2.5 h-2.5 rounded-full ring-2 ring-white/10 ${indicatorBulb}`}></span>
          </div>
        </div>

        {/* Dynamic description of booking or active phone detail */}
        <div className="my-1.5 truncate">
          {booking ? (
            <div className="truncate text-[10px] leading-relaxed">
              <p className="font-black truncate">Khách: {booking.Ten_khach_hang}</p>
              <p className="font-mono text-[9px] opacity-80">{maskPhoneNumber(booking.So_dien_thoai)}</p>
            </div>
          ) : session ? (
            <div className="text-[10px] leading-relaxed truncate">
              <p className="font-black block truncate">SĐT quầy:</p>
              <p className="font-mono text-[9px] opacity-80">{session.Ma_phien_code}</p>
            </div>
          ) : (
            <div className="min-h-5" aria-hidden="true"></div>
          )}
        </div>

        {/* Dynamic status labels at bottom */}
        <div className="border-t border-black/5 pt-1.5 flex justify-between items-center text-[9px] font-black uppercase font-mono tracking-wider">
          <span className="opacity-90">{badgeText}</span>
          <span className="opacity-60 text-[8px]">T.{table.Tang}</span>
        </div>
      </button>
    );
  }
}
