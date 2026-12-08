import React, { useEffect, useRef } from 'react';
import { 
  CheckCircle, 
  AlertCircle, 
  Info, 
  Search, 
  X, 
  Clock, 
  User, 
  Plus, 
  Minus, 
  Trash2, 
  HelpCircle, 
  Users, 
  DollarSign, 
  AlertTriangle,
  Ban
} from 'lucide-react';
import { TableStatus, DishStatus, OrderItemStatus } from '../types';

// 1. Toast Notification Container and Component
export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  duration?: number;
}

export function ToastContainer({ toasts = [], onRemove }: { toasts?: ToastMessage[]; onRemove: (id: string) => void }) {
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 w-[calc(100%-2.5rem)] max-w-xs pointer-events-none" id="toast-cabinet">
      {(toasts || []).map(toast => (
        <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onRemove }: { toast: ToastMessage; onRemove: (id: string) => void; key?: any }) {
  // Keep the latest onRemove in a ref so frequent parent re-renders don't reset the timer
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;

  useEffect(() => {
    const timer = setTimeout(() => onRemoveRef.current(toast.id), toast.duration ?? 3500);
    return () => clearTimeout(timer);
  }, [toast.id, toast.duration]);

  const styles = {
    success: { bar: 'bg-green-500', icon: <CheckCircle className="text-green-600 w-4 h-4 shrink-0 mt-px" /> },
    error: { bar: 'bg-[#EE3124]', icon: <AlertCircle className="text-[#EE3124] w-4 h-4 shrink-0 mt-px" /> },
    info: { bar: 'bg-blue-500', icon: <Info className="text-blue-600 w-4 h-4 shrink-0 mt-px" /> }
  }[toast.type];

  return (
    <div className="pointer-events-auto relative w-full overflow-hidden pl-4 pr-2.5 py-2.5 bg-white border border-gray-200 rounded-xl shadow-lg flex items-start gap-2.5">
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${styles.bar}`} />
      {styles.icon}
      <p className="flex-1 min-w-0 text-xs font-semibold leading-snug text-gray-800">{toast.message}</p>
      <button onClick={() => onRemove(toast.id)} className="text-gray-400 hover:text-gray-700 p-0.5 rounded-md cursor-pointer" aria-label="Đóng">
        <X size={13} />
      </button>
    </div>
  );
}

// 2. StatusBadge
export function StatusBadge({ status, variant }: { status: string; variant: 'table' | 'order' | 'material' }) {
  let badgeStyle = '';
  
  if (variant === 'table') {
    badgeStyle = {
      [TableStatus.TRONG]: 'bg-green-50 border-green-200 text-green-700',
      [TableStatus.CHUAN_BI]: 'bg-yellow-50 border-yellow-250 text-yellow-800',
      [TableStatus.CO_KHACH]: 'bg-red-50 border-red-200 text-[#EE3124]',
      [TableStatus.DANG_DON]: 'bg-orange-50 border-orange-200 text-orange-700',
      'BOOKED': 'bg-purple-50 border-purple-200 text-purple-700'
    }[status] || 'bg-gray-50 border-gray-200 text-gray-500';
  } else if (variant === 'order') {
    badgeStyle = {
      [OrderItemStatus.DANG_CHO]: 'bg-orange-50 border-orange-150 text-orange-700',
      [OrderItemStatus.DANG_CHE_BIEN]: 'bg-blue-50 border-blue-150 text-blue-700 animate-pulse',
      [OrderItemStatus.DA_HOAN_THANH]: 'bg-cyan-50 border-cyan-200 text-cyan-700',
      [OrderItemStatus.DA_PHUC_VU]: 'bg-green-50 border-green-200 text-green-700'
    }[status] || 'bg-gray-50 border-gray-200 text-gray-500';
  } else {
    // Material status
    badgeStyle = {
      'Đủ hàng': 'bg-green-50 border-green-200 text-green-700',
      'Sắp hết': 'bg-yellow-50 border-yellow-200 text-yellow-800 animate-pulse',
      'Hết hàng': 'bg-red-50 border-red-200 text-[#EE3124]',
      'Quá mức': 'bg-gray-100 border-gray-300 text-gray-600'
    }[status] || 'bg-gray-50 border-gray-200 text-gray-500';
  }

  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase font-mono tracking-wider border ${badgeStyle}`}>
      {status}
    </span>
  );
}

// 3. PriceDisplay
export function PriceDisplay({ amount, size = 'sm' }: { amount: number; size?: 'sm' | 'md' | 'lg' }) {
  const formatted = amount.toLocaleString('vi-VN') + 'đ';
  const sizeClasses = {
    sm: 'text-xs font-semibold',
    md: 'text-sm font-bold',
    lg: 'text-base font-black'
  }[size];

  return (
    <span className={`font-mono text-brand-red ${sizeClasses}`} id="price-board">
      {formatted}
    </span>
  );
}

// 4. ConfirmDialog
export function ConfirmDialog({ 
  isOpen, 
  title, 
  message, 
  onConfirm, 
  onCancel, 
  isDanger = false 
}: { 
  isOpen: boolean; 
  title: string; 
  message: string; 
  onConfirm: () => void; 
  onCancel: () => void; 
  isDanger?: boolean;
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-gray-100 space-y-4 animate-in zoom-in-95 duration-200">
        <div className="flex items-start space-x-3.5">
          {isDanger ? (
            <div className="p-2.5 bg-red-50 text-[#EE3124] rounded-2xl shrink-0">
              <AlertTriangle size={22} className="animate-bounce" />
            </div>
          ) : (
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl shrink-0">
              <HelpCircle size={22} />
            </div>
          )}
          <div>
            <h3 className="font-display font-bold text-gray-900 text-base uppercase tracking-wide">{title}</h3>
            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{message}</p>
          </div>
        </div>

        <div className="flex justify-end space-x-2 pt-2">
          <button 
            onClick={onCancel}
            className="px-4 py-2 border border-gray-250 hover:bg-gray-100 text-gray-600 rounded-xl text-xs font-bold cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button 
            onClick={onConfirm}
            className={`px-5 py-2 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer uppercase ${
              isDanger ? 'bg-[#EE3124] hover:bg-[#C0271E]' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            Xác nhận
          </button>
        </div>
      </div>
    </div>
  );
}

// 5. StatCard
export function StatCard({ 
  label, 
  value, 
  icon: Icon, 
  trend, 
  color = 'red' 
}: { 
  label: string; 
  value: string | number; 
  icon: React.ComponentType<any>; 
  trend?: { text: string; positive: boolean }; 
  color?: 'red' | 'blue' | 'green' | 'orange';
}) {
  const colorStyles = {
    red: 'bg-red-50 text-[#EE3124] border-red-100',
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    green: 'bg-green-50 text-green-600 border-green-100',
    orange: 'bg-orange-50 text-orange-600 border-orange-100'
  }[color];

  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-150 shadow-xs flex items-start space-x-4 relative overflow-hidden group">
      <div className={`p-3.5 rounded-xl border group-hover:scale-105 transition duration-300 ${colorStyles}`}>
        <Icon size={20} />
      </div>
      <div>
        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">{label}</span>
        <span className="text-xl font-mono font-bold text-gray-900 tracking-tight block">{value}</span>
        {trend && (
          <span className={`text-[10px] font-semibold block mt-1 ${trend.positive ? 'text-green-600' : 'text-[#EE3124]'}`}>
            {trend.positive ? '↑' : '↓'} {trend.text}
          </span>
        )}
      </div>
    </div>
  );
}

// 6. SearchInput
export function SearchInput({ 
  placeholder, 
  onSearch, 
  value = '' 
}: { 
  placeholder: string; 
  onSearch: (val: string) => void;
  value?: string;
}) {
  const [inpValue, setInpValue] = React.useState(value);

  useEffect(() => {
    setInpValue(value);
  }, [value]);

  useEffect(() => {
    const handler = setTimeout(() => {
      onSearch(inpValue);
    }, 350);
    return () => clearTimeout(handler);
  }, [inpValue]);

  return (
    <div className="relative w-full">
      <Search className="absolute left-3.5 top-3.5 text-gray-400" size={16} />
      <input
        type="text"
        placeholder={placeholder}
        className="w-full pl-10 pr-9 py-3 rounded-lg border border-gray-300 text-sm bg-white font-semibold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#EE3124] focus:ring-1 focus:ring-[#EE3124]/30 shadow-xs transition"
        value={inpValue}
        onChange={e => setInpValue(e.target.value)}
      />
      {inpValue && (
        <button
          onClick={() => setInpValue('')}
          className="absolute right-3 top-3.5 text-gray-400 hover:text-gray-600 p-0.5 rounded-full"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

// 7. LoadingSkeleton
export function LoadingSkeleton({ rows = 4, type = 'table' }: { rows?: number; type?: 'table' | 'card' | 'list' }) {
  return (
    <div className="space-y-4 animate-pulse w-full" id="loading-placeholder">
      {type === 'table' ? (
        <div className="border border-gray-200 rounded-2xl overflow-hidden bg-white">
          <div className="bg-gray-50 h-10 border-b border-gray-200"></div>
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex justify-between items-center p-4 border-b border-gray-100">
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              <div className="h-4 bg-gray-200 rounded w-1/5"></div>
              <div className="h-4 bg-gray-200 rounded w-1/6"></div>
              <div className="h-4 bg-gray-200 rounded w-12"></div>
            </div>
          ))}
        </div>
      ) : type === 'card' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="bg-white p-5 rounded-2xl border border-gray-150 h-32 flex flex-col justify-between">
              <div className="h-5 bg-gray-200 rounded w-2/3"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              <div className="h-3 bg-gray-100 rounded w-full"></div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="p-3 bg-white border border-gray-150 rounded-xl flex items-center justify-between">
              <div className="flex items-center space-x-3 w-2/3">
                <div className="w-10 h-10 bg-gray-200 rounded-lg shrink-0"></div>
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                  <div className="h-3 bg-gray-100 rounded w-2/3"></div>
                </div>
              </div>
              <div className="h-5 bg-gray-200 rounded w-16"></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 8. EmptyState
export function EmptyState({ 
  icon: Icon = Info, 
  message = 'Không tìm thấy dữ liệu phù hợp.', 
  actionLabel, 
  onAction 
}: { 
  icon?: React.ComponentType<any>; 
  message?: string; 
  actionLabel?: string; 
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 bg-white border border-gray-150 rounded-2xl text-center flex flex-col items-center justify-center space-y-3.5 shadow-xs max-w-lg mx-auto" id="empty-state-canvas">
      <div className="p-4 bg-gray-50 text-gray-400 rounded-full border border-gray-100">
        <Icon size={36} className="opacity-80" />
      </div>
      <p className="text-gray-500 font-semibold text-xs leading-relaxed max-w-xs">{message}</p>
      {actionLabel && onAction && (
        <button 
          onClick={onAction}
          className="px-4 py-2 bg-[#EE3124] hover:bg-[#C0271E] text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-xs transition"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

// 9. FormField
export function FormField({ 
  label, 
  error, 
  required = false, 
  children 
}: { 
  label: string; 
  error?: string; 
  required?: boolean; 
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col space-y-1 text-left w-full">
      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">
        {label} {required && <span className="text-[#EE3124] font-black">*</span>}
      </label>
      {children}
      {error && (
        <span className="text-[10px] font-bold text-[#EE3124] mt-0.5">{error}</span>
      )}
    </div>
  );
}

// 10. TableCard — 2.5D raised block
type TableTheme = {
  face: string;      // top surface gradient
  side: string;      // extruded side colour (gives thickness)
  ring: string;      // top border
  text: string;      // main text colour
  sub: string;       // secondary text colour
  chair: string;     // chair fill
  chairEmpty: string;
  dot: string;       // status light
  label: string;
};

function getTableTheme(simStatus: string, hasBooking: boolean): TableTheme {
  if (simStatus === 'BOOKED' && hasBooking) {
    return { face: 'linear-gradient(160deg,#FFFFFF 0%,#F1EAFE 100%)', side: '#B9A2E8', ring: '#D8C8F6', text: '#3B1F73', sub: '#6E55A8', chair: '#8B5CF6', chairEmpty: '#DDD0FA', dot: '#7B2CBF', label: 'Đã đặt lịch' };
  }
  if (simStatus === 'LOCKED_PREP') {
    return { face: 'linear-gradient(160deg,#FFFFFF 0%,#FDE8E5 100%)', side: '#EFA79F', ring: '#F7C9C3', text: '#8A1C14', sub: '#B54B40', chair: '#EE3124', chairEmpty: '#F8CFCA', dot: '#EE3124', label: 'Đã khóa đặt' };
  }
  if (simStatus === TableStatus.CO_KHACH) {
    return { face: 'linear-gradient(160deg,#FF5A45 0%,#E52A1C 100%)', side: '#A81E14', ring: '#FF7A69', text: '#FFFFFF', sub: '#FFE1DC', chair: '#FFE7A8', chairEmpty: '#FFB3A8', dot: '#FFFFFF', label: 'Có khách' };
  }
  if (simStatus === TableStatus.DANG_DON) {
    return { face: 'linear-gradient(160deg,#FFFFFF 0%,#FFEBD6 100%)', side: '#F0B27A', ring: '#F8D3AE', text: '#7C3410', sub: '#A65A26', chair: '#F59E0B', chairEmpty: '#FBD9B0', dot: '#F97316', label: 'Đang dọn' };
  }
  if (simStatus === TableStatus.CHUAN_BI) {
    return { face: 'linear-gradient(160deg,#FFFFFF 0%,#FFF4C7 100%)', side: '#E3C55A', ring: '#F3E19A', text: '#6B4E06', sub: '#8F6C14', chair: '#EAB308', chairEmpty: '#F6E6A6', dot: '#EAB308', label: 'Chuẩn bị' };
  }
  return { face: 'linear-gradient(160deg,#FFFFFF 0%,#E6F6EC 100%)', side: '#9CD3B1', ring: '#C6E9D3', text: '#14532D', sub: '#3F7A57', chair: '#34A06A', chairEmpty: '#CDEBD8', dot: '#10B981', label: 'Trống' };
}

export function TableCard({
  table,
  simStatus,
  booking,
  session,
  muted,
  onClick
}: {
  table: any;
  simStatus: string;
  booking?: any;
  session?: any;
  muted?: boolean;
  onClick: () => void;
}) {
  const theme = getTableTheme(simStatus, !!booking);
  const orderTotal = session && session.orderTotal ? session.orderTotal : 0;
  const isBusy = simStatus === TableStatus.CO_KHACH;
  const pulsing = isBusy || simStatus === 'BOOKED' || simStatus === 'LOCKED_PREP';

  let body: React.ReactNode = <p className="italic opacity-80">Bàn lẩu khả dụng</p>;
  if (simStatus === 'LOCKED_PREP') {
    body = <p className="font-semibold">🔒 Bàn đã được đặt</p>;
  } else if (booking) {
    body = (
      <>
        <p className="font-semibold truncate">{booking.Ten_khach_hang}</p>
        <p className="opacity-80">{booking.Gio_dat} · {booking.So_dien_thoai}</p>
      </>
    );
  } else if (session) {
    body = (
      <>
        <p className="font-semibold flex justify-between gap-2">
          <span>{session.So_khach || 0} khách</span>
          <span>Vào {new Date(session.Thoi_gian_bat_dau).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
        </p>
        <p className="opacity-90">Tạm tính: <span className="font-semibold">{orderTotal.toLocaleString()}đ</span></p>
      </>
    );
  }

  return (
    <button
      onClick={onClick}
      className={`table-3d group w-full text-left cursor-pointer select-none ${muted ? 'opacity-40 grayscale-[25%]' : ''}`}
      style={{ ['--side' as any]: theme.side }}
      id={`table-trigger-${table.Ma_ban}`}
      title={`Bàn ${table.Ma_ban} · ${table.Suc_chua} ghế · ${theme.label}`}
    >
      <div
        className="relative rounded-2xl px-3.5 pt-3 pb-2.5 h-[128px] flex flex-col"
        style={{ background: theme.face, boxShadow: `inset 0 0 0 1px ${theme.ring}, inset 0 1px 0 rgb(255 255 255 / 0.7)`, color: theme.text }}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <h4 className="font-display text-[22px] font-bold leading-none">{table.Ma_ban}</h4>
            <span
              className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-medium whitespace-nowrap"
              style={{ background: isBusy ? 'rgb(255 255 255 / 0.2)' : 'rgb(0 0 0 / 0.05)', color: theme.sub }}
            >
              {table.Suc_chua} ghế
            </span>
          </div>
          <span className="relative flex w-2.5 h-2.5 mt-1">
            {pulsing && <span className="absolute inset-0 rounded-full animate-ping opacity-60" style={{ background: theme.dot }} />}
            <span className="relative w-2.5 h-2.5 rounded-full" style={{ background: theme.dot, boxShadow: `0 0 0 2px ${isBusy ? 'rgb(255 255 255 / 0.25)' : 'white'}` }} />
          </span>
        </div>

        <div className="flex-1 min-h-0 flex flex-col justify-center text-[11.5px] leading-snug space-y-0.5" style={{ color: theme.sub }}>
          {body}
        </div>

        <div
          className="pt-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider border-t"
          style={{ borderColor: isBusy ? 'rgb(255 255 255 / 0.25)' : 'rgb(0 0 0 / 0.06)' }}
        >
          <span className="truncate">{theme.label}</span>
          <span className="shrink-0 opacity-60 font-medium">Tầng {table.Tang}</span>
        </div>
      </div>
    </button>
  );
}

// 11. DishCard
export function DishCard({ 
  dish, 
  mode, 
  onAdd, 
  onEdit 
}: { 
  dish: any; 
  mode: 'menu' | 'order'; 
  onAdd?: () => void; 
  onEdit?: () => void;
}) {
  const isOutOfStock = dish.Trang_thai === DishStatus.HET_MON || dish.Trang_thai === DishStatus.NGUNG_PHUC_VU;

  return (
    <div className={`bg-white rounded-2xl border border-gray-150 p-4 flex space-x-3.5 shadow-xs relative overflow-hidden transition hover:shadow-md ${
      isOutOfStock ? 'opacity-65' : 'group'
    }`}>
      <div className="w-20 h-20 rounded-xl overflow-hidden border border-gray-100 bg-gray-50 shrink-0 shadow-inner">
        <img
          src={dish.Anh_mon}
          alt={dish.Ten_mon}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-350"
          referrerPolicy="no-referrer"
        />
      </div>

      <div className="flex-1 flex flex-col justify-between min-w-0">
        <div>
          <h4 className="font-bold text-gray-850 text-xs truncate leading-snug">{dish.Ten_mon}</h4>
          <p className="text-[9px] text-gray-400 mt-1 truncate max-w-[200px] font-light">
            {dish.Mo_ta || 'Hương vị nấm lẩu rừng tự nhiên.'}
          </p>
        </div>

        <div className="flex justify-between items-end mt-2">
          <PriceDisplay amount={dish.Don_gia} size="sm" />
          
          {isOutOfStock ? (
            <span className="px-2 py-0.5 bg-yellow-50 text-yellow-700 text-[8px] font-bold uppercase rounded border border-yellow-250 animate-pulse">
              Hết món
            </span>
          ) : mode === 'order' && onAdd ? (
            <button
              onClick={onAdd}
              className="w-7 h-7 bg-brand-red group-hover:bg-brand-red-dark text-white rounded-full flex items-center justify-center shadow-md cursor-pointer hover:scale-110 active:scale-95"
            >
              <Plus size={14} />
            </button>
          ) : onEdit ? (
            <button
              onClick={onEdit}
              className="text-xs text-blue-600 font-bold hover:underline cursor-pointer"
            >
              Sửa thực đơn
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// 12. Order-line helpers shared by the kitchen, the waiter and the customer screens

/** All-caps dish names → sentence case ("KHOAI MÔN CHIÊN" → "Khoai môn chiên"). */
export const niceDishName = (name: string) => {
  if (!name) return '';
  const letters = name.replace(/[^A-Za-zÀ-ỹ]/g, '');
  if (letters && letters === letters.toUpperCase()) {
    const lower = name.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return name;
};

/** "vừa xong", "12 phút", "1 giờ 05", "08/12 19:30" */
export const fmtElapsed = (iso: string) => {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if (m < 1) return 'vừa xong';
  if (m < 60) return `${m} phút`;
  if (m < 12 * 60) return `${Math.floor(m / 60)} giờ ${String(m % 60).padStart(2, '0')}`;
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** One colour + wording per dish status, used everywhere the status is shown. */
export const ITEM_STATUS: Record<string, { label: string; chip: string; dot: string }> = {
  [OrderItemStatus.DANG_CHO]: { label: 'Chờ bếp', chip: 'bg-gray-100 text-gray-700 border-gray-200', dot: 'bg-gray-400' },
  [OrderItemStatus.DANG_CHE_BIEN]: { label: 'Đang nấu', chip: 'bg-amber-50 text-amber-700 border-amber-100', dot: 'bg-amber-500' },
  [OrderItemStatus.DA_HOAN_THANH]: { label: 'Chờ lên món', chip: 'bg-red-50 text-[#C0271E] border-red-100', dot: 'bg-[#EE3124]' },
  [OrderItemStatus.DA_PHUC_VU]: { label: 'Đã lên món', chip: 'bg-emerald-50 text-emerald-700 border-emerald-100', dot: 'bg-emerald-500' },
  [OrderItemStatus.DA_HUY]: { label: 'Đã huỷ', chip: 'bg-gray-100 text-gray-500 border-gray-200', dot: 'bg-gray-300' },
};

/** Table of an order line: order → session → table (falls back to the code inside the order id). */
export const tableOfOrderLine = (
  od: { Ma_hd_dat_mon: string },
  orders: { Ma_hd_dat_mon: string; Ma_phien: string }[],
  sessions: { Ma_phien: string; Ma_ban: string }[]
) => {
  const ord = orders.find(o => o.Ma_hd_dat_mon === od.Ma_hd_dat_mon);
  const sess = ord && sessions.find(s => s.Ma_phien === ord.Ma_phien);
  return sess?.Ma_ban || od.Ma_hd_dat_mon.split('_')[1] || '—';
};

// 13. OrderItemRow — a kitchen ticket
export function OrderItemRow({
  item,
  dishName,
  tableId,
  image,
  onStatusChange,
  onCancel,
  showActions = true,
}: {
  item: any;
  dishName: string;
  tableId?: string;
  image?: string;
  onStatusChange?: (nextStatus: OrderItemStatus) => void;
  /** Kitchen only: cancel a dish that has not been accepted yet (e.g. out of stock) */
  onCancel?: () => void;
  showActions?: boolean;
  key?: any;
}) {
  const elapsedMins = Math.floor((Date.now() - new Date(item.Thoi_gian_dat).getTime()) / 60000);
  const active = item.Trang_thai_mon === OrderItemStatus.DANG_CHO || item.Trang_thai_mon === OrderItemStatus.DANG_CHE_BIEN;
  const isDelayed = active && elapsedMins > 15;
  const next =
    item.Trang_thai_mon === OrderItemStatus.DANG_CHO
      ? { to: OrderItemStatus.DANG_CHE_BIEN, label: 'Nhận nấu · trừ kho', cls: 'bg-gray-900 hover:bg-black text-white' }
      : item.Trang_thai_mon === OrderItemStatus.DANG_CHE_BIEN
      ? { to: OrderItemStatus.DA_HOAN_THANH, label: 'Nấu xong', cls: 'bg-[#EE3124] hover:bg-[#C0271E] text-white' }
      : null;

  return (
    <div
      className={`rounded-xl border bg-white p-3 transition ${isDelayed ? 'border-red-300 shadow-[0_0_0_3px_rgb(238_49_36/0.08)]' : 'border-gray-200'}`}
      id={`order-item-${item.Ma_detail_id}`}
    >
      <div className="flex items-start gap-2.5">
        {image && (
          <img src={image} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0 bg-gray-100" referrerPolicy="no-referrer" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[15px] font-semibold text-gray-900 leading-none">{tableId || item.Ma_hd_dat_mon.split('_')[1]}</span>
            <span className={`inline-flex items-center gap-1 text-[11px] whitespace-nowrap ${isDelayed ? 'text-[#C0271E] font-semibold' : 'text-gray-500'}`}>
              <Clock size={11} /> {fmtElapsed(item.Thoi_gian_dat)}{isDelayed && ' · trễ'}
            </span>
          </div>
          <p className="mt-1 text-[13px] font-medium text-gray-900 leading-snug">
            <span className="text-[#EE3124] mr-1">{item.So_luong}×</span>
            {niceDishName(dishName)}
          </p>
        </div>
      </div>
      {item.Ghi_chu && (
        <p className="mt-2 text-[12px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1 break-words whitespace-pre-wrap">
          {item.Ghi_chu}
        </p>
      )}
      {showActions && onStatusChange && next && (
        <button
          onClick={() => onStatusChange(next.to)}
          className={`mt-2.5 w-full h-9 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition ${next.cls}`}
        >
          {next.to === OrderItemStatus.DA_HOAN_THANH ? <CheckCircle size={14} /> : <Plus size={14} />}
          {next.label}
        </button>
      )}
      {showActions && onCancel && item.Trang_thai_mon === OrderItemStatus.DANG_CHO && (
        <button
          onClick={onCancel}
          className="mt-1.5 w-full h-8 rounded-full text-[12px] text-[#C0271E] hover:bg-red-50 inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
        >
          <Ban size={13} />
          Báo hết · huỷ món
        </button>
      )}
    </div>
  );
}
