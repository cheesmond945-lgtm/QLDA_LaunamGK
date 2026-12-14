import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  TableStatus,
  DishStatus,
  OrderItemStatus,
  UserRole,
  DiningTable,
  Customer,
  Session,
  Category,
  Dish,
  RecipeItem,
  Order,
  OrderDetail,
  RawMaterial,
  ImportReceipt,
  Employee,
  SystemLog,
  TableReservation,
} from '../types';
import {
  mapTableToFrontend,
  mapCustomerToFrontend,
  mapSessionToFrontend,
  mapCategoryToFrontend,
  mapDishToFrontend,
  mapRecipeToFrontend,
  mapOrderToFrontend,
  mapOrderDetailToFrontend,
  mapMaterialToFrontend,
  mapImportReceiptToFrontend,
  mapEmployeeToFrontend,
  mapLogToFrontend,
  mapReservationToFrontend
} from '../utils/mapper';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  duration?: number;
}

export interface InventoryTransaction {
  id: string;
  materialId: string;
  transactionType: 'NHAP' | 'XUAT';
  quantity: number;
  createdAt: string;
  referenceId: string;
  notes?: string;
}

// ================= AUTH TOKEN =================
// Token đăng nhập nhân viên. "Ghi nhớ đăng nhập" -> lưu localStorage; không ghi nhớ -> chỉ giữ trong bộ nhớ
// (tải lại trang là phải đăng nhập lại).
const AUTH_STORAGE_KEY = 'giakhanh_auth';
let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

try {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (raw) authToken = JSON.parse(raw).token || null;
  // Phiên cũ lưu cả object nhân viên (có thể bị sửa vai trò bằng DevTools) -> bỏ
  localStorage.removeItem('giakhanh_currentUser');
} catch {}

// Tự gắn token vào mọi request /api; server trả 401 thì đăng xuất ở trình duyệt
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const isApi = url.startsWith('/api/') || url.includes(`${window.location.host}/api/`);
  const tokenAtCall = authToken;
  if (isApi && tokenAtCall) {
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${tokenAtCall}`);
    init = { ...init, headers };
  }
  const res = await nativeFetch(input, init);
  if (isApi && res.status === 401 && tokenAtCall && tokenAtCall === authToken && !url.includes('/api/auth/login')) {
    onUnauthorized?.();
  }
  return res;
};

export function playWarningSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(220, ctx.currentTime, 0.35); // Low A3 sawtooth
    playTone(220, ctx.currentTime + 0.15, 0.45);
  } catch (e) {
    console.warn("Audio warning sound failed", e);
  }
}

export function playNotificationSound(type: 'new_order' | 'ready_dish') {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    
    if (type === 'new_order') {
      // Elegant musical chime (C5 -> E5 -> G5)
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.start(start);
        osc.stop(start + duration);
      };
      playTone(523.25, ctx.currentTime, 0.4); // C5
      playTone(659.25, ctx.currentTime + 0.12, 0.4); // E5
      playTone(783.99, ctx.currentTime + 0.24, 0.6); // G5
    } else {
      // Double sharp bell hit (A5 -> A5)
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.start(start);
        osc.stop(start + duration);
      };
      playTone(880.00, ctx.currentTime, 0.25); // A5
      playTone(880.00, ctx.currentTime + 0.1, 0.35); // A5
    }
  } catch (e) {
    console.warn("Audio Context playback failed slightly", e);
  }
}

interface RestaurantContextType {
  tables: DiningTable[];
  customers: Customer[];
  sessions: Session[];
  categories: Category[];
  dishes: Dish[];
  recipes: RecipeItem[];
  orders: Order[];
  orderDetails: OrderDetail[];
  materials: RawMaterial[];
  importReceipts: ImportReceipt[];
  employees: Employee[];
  logs: SystemLog[];
  reservations: TableReservation[];
  inventoryTransactions: InventoryTransaction[];
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  currentUser: Employee | null;
  setCurrentUser: (user: Employee | null) => void;
  selectedTableId: string | null;
  setSelectedTableId: (id: string | null) => void;
  customerSession: any;
  setCustomerSession: (session: any) => void;
  toasts: ToastMessage[];
  addToast: (message: string, type?: 'success' | 'error' | 'info', duration?: number) => void;
  removeToast: (id: string) => void;
  quickAccounts: { username: string; name: string; role: string }[];
  backendReachable: boolean;
  authChecking: boolean;
  // Backend Sync Actions
  login: (username: string, pass: string, remember?: boolean) => Promise<{ success: boolean; user?: Employee; error?: string }>;
  logout: () => void;
  activateTable: (tableId: string) => void;
  deactivateTable: (tableId: string) => void;
  startTableSession: (tableId: string, phone: string, guestsCount?: number, existingCode?: string, customerName?: string) => Promise<string>;
  setCustomerAuth: (auth: { tableId: string; phone: string } | null) => void;
  verifyCustomer: (tableId: string, phone: string) => Promise<{ success: boolean; tableId?: string; shareCode?: string; error?: string }>;
  placeCustomerOrder: (tableId: string, cartItems: { dishId: string; quantity: number; notes: string }[], phone?: string) => Promise<string>;
  updateOrderItemStatus: (detailId: string, newStatus: OrderItemStatus, opts?: { silent?: boolean }) => Promise<{ success: boolean; error?: string }>;
  cancelOrderItem: (detailId: string, opts?: { reason?: string; markOutOfStock?: boolean; phone?: string }) => Promise<{ success: boolean; error?: string }>;
  addEmployee: (emp: Omit<Employee, 'Ma_nhan_vien'> & { password?: string }) => Promise<{ success: boolean; error?: string }>;
  updateEmployee: (emp: Employee & { password?: string }) => Promise<{ success: boolean; error?: string }>;
  deleteEmployee: (id: string) => void;
  addDish: (dish: Omit<Dish, 'Ma_mon'>) => Promise<boolean>;
  updateDish: (dish: Dish, opts?: { silent?: boolean }) => Promise<boolean>;
  deleteDish: (id: string) => void;
  updateRecipe: (dishId: string, newRecipe: RecipeItem[]) => Promise<boolean>;
  addCategory: (cat: Category) => Promise<boolean>;
  updateCategory: (cat: Category) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
  adjustInventory: (materialId: string, amount: number, reason: string) => Promise<{ success: boolean; error?: string }>;
  addNewMaterial: (material: RawMaterial) => Promise<any>;
  updateMaterial: (material: RawMaterial) => Promise<boolean>;
  addImportReceipt: (receipt: { shipper: string; note: string; anhDonNhap?: string; items: { materialId: string; quantity: number; price: number }[] }) => Promise<{ success: boolean; error?: string }>;
  logSystemAction: (action: string, changeDetails: string) => void;
  closeSessionAndPay: (sessionId: string) => void;
  setTableStatusManual: (tableId: string, status: TableStatus) => void;
  addReservation: (res: Omit<TableReservation, 'Ma_dat_ban'>) => void;
  updateReservationStatus: (resId: string, status: 'Chờ đến' | 'Đã nhận phiên' | 'Đã hủy') => void;
  updateOrderInvoice: (orderId: string, imageBase64: string) => void;
  refreshData: () => void;
}

const RestaurantContext = createContext<RestaurantContextType | undefined>(undefined);

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  // State elements
  const [currentUser, setCurrentUser] = useState<Employee | null>(null);
  const [currentRole, setCurrentRole] = useState<UserRole>(UserRole.QUAN_LY);
  const [selectedTableId, setSelectedTableId] = useState<string | null>('B03');
  const [customerSession, setCustomerSession] = useState<any>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [tables, setTables] = useState<DiningTable[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderDetails, setOrderDetails] = useState<OrderDetail[]>([]);
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [importReceipts, setImportReceipts] = useState<ImportReceipt[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [reservations, setReservations] = useState<TableReservation[]>([]);
  const [inventoryTransactions, setInventoryTransactions] = useState<InventoryTransaction[]>([]);

  // Toast notifications helpers
  const addToast = (message: string, type: 'success' | 'error' | 'info' = 'info', duration = 3500) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
    setToasts(prev => {
      // Drop duplicates of the same message, then keep only the 3 most recent
      const rest = prev.filter(t => t.message !== message);
      return [...rest, { id, message, type, duration }].slice(-3);
    });
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Intercept global window alert to turn it into a toast message!
  useEffect(() => {
    window.alert = (raw: any) => {
      const msg = String(raw ?? '');
      const lower = msg.toLowerCase();
      // So khớp không phân biệt hoa thường; câu báo lỗi được ưu tiên trước câu thành công
      const isFailure = /không thành công|thất bại/.test(lower);
      const isSuccess = !isFailure && (lower.includes('thành công') || lower.startsWith('đã ') || lower.includes('kích hoạt') || lower.includes('đặt bàn trước'));
      const isError = isFailure || /không|lỗi|từ chối|âm|tối thiểu|tối đa|chỉ có thể|hết món|ngừng phục vụ|thiếu|vui lòng|phải|trùng|đã tồn tại|\(br\d+\)/.test(lower);
      if (isSuccess && !isFailure) {
        addToast(msg, 'success');
      } else if (isError) {
        addToast(msg, 'error');
      } else {
        addToast(msg, 'info');
      }
    };
  }, []);

  // Giá trị mới nhất cho các callback chạy trong setInterval (tránh đọc currentUser cũ = null)
  const currentUserRef = useRef<Employee | null>(null);
  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);

  // Bàn + SĐT khách đã xác thực (trang /customer) để chỉ tải đơn của bàn đó
  const customerAuthRef = useRef<{ tableId: string; phone: string } | null>(null);
  const setCustomerAuth = (auth: { tableId: string; phone: string } | null) => {
    customerAuthRef.current = auth;
    refreshData();
  };

  const [quickAccounts, setQuickAccounts] = useState<{ username: string; name: string; role: string }[]>([]);
  // Đang kiểm tra token đã lưu với server (tránh nháy màn đăng nhập khi F5)
  const [authChecking, setAuthChecking] = useState<boolean>(() => !!authToken);
  const [backendReachable, setBackendReachable] = useState(true);

  // Fetch all databases from Express Backend
  const refreshData = () => {
    const isStaff = !!authToken;
    fetch('/api/tables').then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }).then(data => {
      setBackendReachable(true);
      setTables(data.map(mapTableToFrontend));
    }).catch(e => {
      setBackendReachable(false);
      console.error('Fetch tables error', e);
    });
    if (!isStaff) {
      fetch('/api/auth/quick-accounts').then(res => res.ok ? res.json() : []).then(setQuickAccounts).catch(() => setQuickAccounts([]));
    }
    if (isStaff) fetch('/api/customers').then(res => res.json()).then(data => setCustomers(data.map(mapCustomerToFrontend))).catch(e => {});
    fetch('/api/categories').then(res => res.json()).then(data => setCategories(data.map(mapCategoryToFrontend))).catch(e => {});
    fetch('/api/dishes').then(res => res.json()).then(data => setDishes(data.map(mapDishToFrontend))).catch(e => {});
    fetch('/api/recipes').then(res => res.json()).then(data => setRecipes(data.map(mapRecipeToFrontend))).catch(e => {});
    fetch('/api/sessions').then(res => res.json()).then(data => setSessions(data.map(mapSessionToFrontend))).catch(e => {});

    // Trang khách: chỉ lấy đơn của bàn đã xác thực SĐT
    if (!isStaff) {
      const guest = customerAuthRef.current;
      if (guest) {
        fetch('/api/customer/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(guest)
        }).then(res => res.json()).then(data => {
          if (!data.success) { setOrders([]); setOrderDetails([]); return; }
          setOrders(data.orders.map(mapOrderToFrontend));
          setOrderDetails(data.details.map(mapOrderDetailToFrontend));
        }).catch(e => {});
      } else {
        setOrders([]);
        setOrderDetails([]);
      }
    }
    if (isStaff) fetch('/api/orders').then(res => res.json()).then(data => setOrders(data.map(mapOrderToFrontend))).catch(e => {});

    if (isStaff) fetch('/api/order-details').then(res => res.json()).then(data => {
      const parsed = data.map(mapOrderDetailToFrontend);
      setOrderDetails(prev => {
        if (prev.length > 0) {
          const hasNewPending = parsed.some((item: any) => 
            item.Trang_thai_mon === OrderItemStatus.DANG_CHO && 
            !prev.some((p: any) => p.Ma_detail_id === item.Ma_detail_id)
          );
          const hasNewReady = parsed.some((item: any) => 
            item.Trang_thai_mon === OrderItemStatus.DA_HOAN_THANH && 
            !prev.some((p: any) => p.Ma_detail_id === item.Ma_detail_id && p.Trang_thai_mon === OrderItemStatus.DA_HOAN_THANH)
          );

          const user = currentUserRef.current;
          const isKitchenUser = user?.Vai_tro === UserRole.BEP || user?.Vai_tro === UserRole.QUAN_LY;
          const isWaiterUser = user?.Vai_tro === UserRole.PHUC_VU || user?.Vai_tro === UserRole.QUAN_LY;

          if (hasNewPending && isKitchenUser) {
            playNotificationSound('new_order');
          }
          if (hasNewReady && isWaiterUser) {
            playNotificationSound('ready_dish');
          }
        }
        return parsed;
      });
    }).catch(e => {});

    fetch('/api/materials').then(res => res.json()).then(data => setMaterials(data.map(mapMaterialToFrontend))).catch(e => {});
    // Các dữ liệu dưới đây chỉ dành cho nhân viên đã đăng nhập
    if (!isStaff) return;
    const role = currentUserRef.current?.Vai_tro;
    if (role === UserRole.QUAN_LY || role === UserRole.KHO) {
      fetch('/api/import-receipts').then(res => res.json()).then(data => setImportReceipts(data.map(mapImportReceiptToFrontend))).catch(e => {});
    }
    fetch('/api/employees').then(res => res.json()).then(data => setEmployees(data.map(mapEmployeeToFrontend))).catch(e => {});
    fetch('/api/reservations').then(res => res.json()).then(data => setReservations(data.map(mapReservationToFrontend))).catch(e => {});
    fetch('/api/logs').then(res => res.json()).then(data => {
      const parsed: SystemLog[] = data.map(mapLogToFrontend);
      setLogs(prev => {
        if (prev.length > 0 && parsed.length > 0) {
          // Mọi cảnh báo khẩn cấp mới (so theo Ma_log) kể từ lần tải trước
          const newWarnings = parsed.filter(l =>
            l.Hanh_dong === 'YÊU CẦU CẢNH BÁO KHẨN CẤP' && !prev.some(p => p.Ma_log === l.Ma_log)
          );
          const user = currentUserRef.current;
          const isManagerOrWarehouse = user?.Vai_tro === UserRole.QUAN_LY || user?.Vai_tro === UserRole.KHO;
          if (newWarnings.length > 0 && isManagerOrWarehouse) {
            newWarnings.forEach(w => addToast(`[CẢNH BÁO BẾP]: ${w.Du_lieu_thay_doi}`, 'error', 10000));
            playWarningSound();
          }
        }
        return parsed;
      });
    }).catch(e => {});

    fetch('/api/inventory-transactions').then(res => res.json()).then(data => {
      const mapped = data.map((tx: any) => ({
        id: tx.id,
        materialId: tx.material_id,
        transactionType: tx.transaction_type,
        quantity: tx.quantity,
        createdAt: tx.created_at,
        referenceId: tx.reference_id,
        notes: tx.notes
      }));
      setInventoryTransactions(mapped);
    }).catch(e => {});
  };

  // Xóa phiên đăng nhập ở trình duyệt (dùng cho đăng xuất, token hết hạn, tài khoản bị khóa)
  const clearLocalSession = () => {
    authToken = null;
    try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch {}
    currentUserRef.current = null;
    setCurrentUser(null);
    setEmployees([]);
    setLogs([]);
    setImportReceipts([]);
    setReservations([]);
    setCustomers([]);
  };

  // Đồng bộ tài khoản hiện tại theo server: vai trò bị đổi / tài khoản bị khóa có hiệu lực ngay
  const syncCurrentUser = (): Promise<void> => {
    if (!authToken) return Promise.resolve();
    return fetch('/api/auth/me').then(res => res.ok ? res.json() : null).then(data => {
      if (!data?.success) return;
      const emp = mapEmployeeToFrontend(data.user);
      const prev = currentUserRef.current;
      if (prev && prev.Vai_tro !== emp.Vai_tro) {
        addToast(`Vai trò tài khoản của bạn đã được đổi thành "${emp.Vai_tro}".`, 'info', 6000);
      }
      currentUserRef.current = emp;
      setCurrentUser(emp);
      setCurrentRole(emp.Vai_tro);
    }).catch(() => {});
  };

  // Load configuration on Startup
  useEffect(() => {
    onUnauthorized = () => {
      const hadUser = !!currentUserRef.current;
      clearLocalSession();
      if (hadUser) addToast('Phiên đăng nhập đã hết hạn hoặc tài khoản đã bị khóa/thay đổi. Vui lòng đăng nhập lại.', 'error', 6000);
    };

    syncCurrentUser().finally(() => setAuthChecking(false));
    refreshData();

    let tick = 0;
    const interval = setInterval(() => {
      refreshData();
      if (++tick % 3 === 0) syncCurrentUser();
    }, 3000);

    return () => { clearInterval(interval); onUnauthorized = null; };
  }, []);

  const logSystemAction = (action: string, changeDetails: string) => {
    fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, changedData: changeDetails })
    }).then(() => refreshData());
  };

  // --- ACTIONS WITH BACKEND INTEGRATION ---

  const login = async (username: string, pass: string, remember = true): Promise<{ success: boolean; user?: Employee; error?: string }> => {
    let res: Response;
    try {
      res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password: pass })
      });
    } catch {
      return { success: false, error: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra server (npm run server) rồi thử lại.' };
    }
    let data: any = null;
    try { data = await res.json(); } catch {}
    if (!data) {
      return { success: false, error: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra server (npm run server) rồi thử lại.' };
    }
    if (!data.success) {
      return { success: false, error: data.error || 'Thông tin đăng nhập không chính xác.' };
    }
    const emp = mapEmployeeToFrontend(data.user);
    authToken = data.token;
    try {
      if (remember) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: data.token }));
      else localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
    currentUserRef.current = emp;
    setCurrentUser(emp);
    setCurrentRole(emp.Vai_tro);
    addToast(`Chào mừng ${emp.Ho_ten} (${emp.Vai_tro}) đã quay lại!`, 'success');
    refreshData();
    return { success: true, user: emp };
  };

  const logout = () => {
    if (!currentUser) return;
    // Gửi log đăng xuất nhưng không chờ server: mất kết nối vẫn đăng xuất được ở trình duyệt
    fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
    clearLocalSession();
    addToast('Đăng xuất tài khoản thành công.', 'info');
  };

  const activateTable = (tableId: string) => {
    fetch(`/api/tables/${tableId}/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        addToast(`Bàn ${tableId} bắt đầu chuẩn bị.`, 'success');
        refreshData();
      }
    });
  };

  const deactivateTable = (tableId: string) => {
    fetch(`/api/tables/${tableId}/deactivate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        refreshData();
      }
    });
  };

  const startTableSession = async (tableId: string, phone: string, guestsCount = 4, existingCode?: string, customerName?: string): Promise<string> => {
    const displayName = customerName && customerName.trim() ? customerName.trim() : 'Khách vãng lai';
    const res = await fetch('/api/sessions/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableId, phone, guestsCount, existingCode, customerName: displayName, createdBy: currentUser?.Ma_nhan_vien })
    });
    const data = await res.json();
    if (data.success) {
      addToast(`Bàn ${tableId} đã đón ${displayName} (${guestsCount} khách) vào ăn.`, 'success');
      refreshData();
      return data.shareCode;
    }
    throw new Error(data.error || 'Không thể tạo phiên ăn lẩu.');
  };

  const verifyCustomer = async (tableId: string, phone: string): Promise<{ success: boolean; tableId?: string; shareCode?: string; error?: string }> => {
    try {
      const res = await fetch('/api/customer/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableId, phone })
      });
      const data = await res.json();
      if (data.success) return { success: true, tableId: data.tableId, shareCode: data.shareCode };
      return { success: false, error: data.error || 'Không xác thực được bàn ăn.' };
    } catch {
      return { success: false, error: 'Không thể kết nối đến máy chủ. Vui lòng thử lại.' };
    }
  };

  const placeCustomerOrder = async (tableId: string, cartItems: { dishId: string; quantity: number; notes: string }[], phone?: string): Promise<string> => {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableId, cartItems, phone })
    });
    const data = await res.json();
    if (data.success) {
      addToast(`Đã chuyển đơn đặt nấm của bàn ${tableId} xuống bếp thành công!`, 'success');
      refreshData();
      return data.orderId;
    }
    throw new Error(data.error || 'Đặt món thất bại.');
  };

  const updateOrderItemStatus = async (detailId: string, newStatus: OrderItemStatus, opts?: { silent?: boolean }): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch(`/api/order-details/${detailId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
      });
      const data = await res.json();
      if (data.success) {
        if (!opts?.silent) addToast(`Cập nhật trạng thái món ăn thành công: ${newStatus}`, 'success');
        refreshData();
        return { success: true };
      }
      return { success: false, error: data.error || 'Thao tác cập nhật lỗi.' };
    } catch (e) {
      return { success: false, error: 'Kết nối mạng thất bại.' };
    }
  };
  
  const cancelOrderItem = async (
    detailId: string,
    opts?: { reason?: string; markOutOfStock?: boolean; phone?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const byStaff = !!opts?.reason;
    try {
      const res = await fetch(`/api/order-details/${detailId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: opts?.reason,
          markOutOfStock: opts?.markOutOfStock,
          phone: opts?.phone,
        })
      });
      const data = await res.json();
      if (data.success) {
        addToast(byStaff ? 'Đã huỷ món và báo cho khách.' : 'Đã hủy món đang chờ bếp tiếp nhận.', 'success');
        refreshData();
        return { success: true };
      }
      return { success: false, error: data.error || 'Không thể hủy món.' };
    } catch (e) {
      return { success: false, error: 'Kết nối mạng thất bại.' };
    }
  };

  // Gửi request JSON và trả về { success, error, data } (không ném lỗi)
  const sendJson = async (url: string, method: string, body?: any): Promise<{ success: boolean; error?: string; data?: any }> => {
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
      });
      const data = await res.json().catch(() => null);
      if (data?.success) return { success: true, data };
      return { success: false, error: data?.error || `Thao tác thất bại (mã lỗi ${res.status}).`, data };
    } catch {
      return { success: false, error: 'Không thể kết nối đến máy chủ.' };
    }
  };

  const addEmployee = async (emp: Omit<Employee, 'Ma_nhan_vien'> & { password?: string }) => {
    const result = await sendJson('/api/employees', 'POST', {
      username: emp.Ten_dang_nhap,
      password: emp.password,
      role: emp.Vai_tro,
      name: emp.Ho_ten,
      phone: emp.SOT,
      status: emp.Trang_thai_tai_khoan
    });
    if (result.success) {
      addToast(`Đã thêm nhân viên ${emp.Ho_ten.trim()} mới.`, 'success');
      refreshData();
    }
    return result;
  };

  const updateEmployee = async (emp: Employee & { password?: string }) => {
    const result = await sendJson(`/api/employees/${emp.Ma_nhan_vien}`, 'PUT', {
      role: emp.Vai_tro,
      name: emp.Ho_ten,
      phone: emp.SOT,
      status: emp.Trang_thai_tai_khoan,
      password: emp.password || undefined
    });
    if (result.success) {
      addToast(`Đã cập nhật hồ sơ tài khoản nhân viên ${emp.Ho_ten.trim()}.`, 'success');
      refreshData();
    }
    return result;
  };

  const deleteEmployee = (id: string) => {
    sendJson(`/api/employees/${id}`, 'DELETE').then(result => {
      if (result.success) {
        addToast(`Đã khóa tài khoản của nhân viên ${id}.`, 'info');
        refreshData();
      } else {
        addToast(result.error || 'Không thể khóa tài khoản.', 'error');
      }
    });
  };

  const addDish = async (dish: Omit<Dish, 'Ma_mon'>): Promise<boolean> => {
    const res = await fetch('/api/dishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category_id: dish.Ma_danh_muc,
        name: dish.Ten_mon,
        price: dish.Don_gia,
        description: dish.Mo_ta,
        image_url: dish.Anh_mon,
        status: dish.Trang_thai,
        operatorId: currentUser?.Ma_nhan_vien,
        operatorName: currentUser?.Ho_ten
      })
    });
    const data = await res.json();
    if (data.success) {
      addToast(`Đã thêm món ${dish.Ten_mon.trim()} vào thực đơn.`, 'success');
      if (data.notice) addToast(data.notice, 'info', 7000);
      refreshData();
      return true;
    }
    addToast(data.error || 'Lỗi thêm món ăn.', 'error');
    return false;
  };

  const updateDish = async (dish: Dish, opts?: { silent?: boolean }): Promise<boolean> => {
    const res = await fetch(`/api/dishes/${dish.Ma_mon}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category_id: dish.Ma_danh_muc,
        name: dish.Ten_mon,
        price: dish.Don_gia,
        description: dish.Mo_ta,
        image_url: dish.Anh_mon,
        status: dish.Trang_thai,
        operatorId: currentUser?.Ma_nhan_vien,
        operatorName: currentUser?.Ho_ten
      })
    });
    const data = await res.json();
    if (data.success) {
      if (!opts?.silent) addToast(`Đã cập nhật món ăn "${dish.Ten_mon.trim()}".`, 'success');
      refreshData();
      return true;
    }
    addToast(data.error || 'Cập nhật món ăn thất bại.', 'error');
    return false;
  };

  const deleteDish = (id: string) => {
    const name = dishes.find(d => d.Ma_mon === id)?.Ten_mon || id;
    sendJson(`/api/dishes/${id}`, 'DELETE').then(result => {
      if (result.success) {
        addToast(`Đã ngừng phục vụ món "${name}".`, 'success');
        refreshData();
      } else {
        addToast(result.error || 'Không thể ngừng phục vụ món ăn.', 'error');
      }
    });
  };

  const updateRecipe = async (dishId: string, newRecipe: RecipeItem[]): Promise<boolean> => {
    const items = newRecipe.map(r => ({
      dish_id: r.Ma_mon,
      material_id: r.Ma_nvl,
      quantity: r.So_luong_dinh_luong,
      unit: r.Don_vi_tinh
    }));
    const result = await sendJson(`/api/recipes/${dishId}`, 'PUT', { recipeItems: items });
    if (result.success) {
      addToast('Cập nhật định lượng công thức món ăn thành công.', 'success');
      refreshData();
      return true;
    }
    addToast(result.error || 'Cập nhật định lượng thất bại.', 'error');
    return false;
  };

  const addCategory = async (cat: Category): Promise<boolean> => {
    const result = await sendJson('/api/categories', 'POST', {
      name: cat.Ten_danh_muc,
      sort_order: cat.Thu_tu_hien_thi,
      status: cat.Trang_thai
    });
    if (result.success) {
      addToast(`Đã tạo danh mục thực đơn "${cat.Ten_danh_muc.trim()}".`, 'success');
      if (result.data?.notice) addToast(result.data.notice, 'info', 7000);
      refreshData();
      return true;
    }
    addToast(result.error || 'Không thể tạo danh mục.', 'error');
    return false;
  };

  const updateCategory = async (cat: Category): Promise<boolean> => {
    const result = await sendJson(`/api/categories/${cat.Ma_danh_muc}`, 'PUT', {
      name: cat.Ten_danh_muc,
      sort_order: cat.Thu_tu_hien_thi,
      status: cat.Trang_thai
    });
    if (result.success) {
      addToast(`Đã cập nhật danh mục "${cat.Ten_danh_muc.trim()}".`, 'success');
      if (result.data?.notice) addToast(result.data.notice, 'info', 7000);
      refreshData();
      return true;
    }
    addToast(result.error || 'Không thể cập nhật danh mục.', 'error');
    return false;
  };

  const deleteCategory = async (id: string): Promise<boolean> => {
    const name = categories.find(c => c.Ma_danh_muc === id)?.Ten_danh_muc || id;
    const result = await sendJson(`/api/categories/${id}`, 'DELETE');
    if (result.success) {
      addToast(`Đã xóa danh mục "${name}".`, 'success');
      refreshData();
      return true;
    }
    addToast(result.error || 'Không thể xóa danh mục.', 'error');
    return false;
  };

  const adjustInventory = async (materialId: string, amount: number, reason: string): Promise<{ success: boolean; error?: string }> => {
    const res = await fetch(`/api/materials/${materialId}/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, reason, operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    });
    const data = await res.json();
    if (data.success) {
      addToast('Cân đối tồn kho thủ công thành công.', 'success');
      refreshData();
      return { success: true };
    }
    return { success: false, error: data.error };
  };

  const addNewMaterial = async (material: RawMaterial): Promise<any> => {
    const res = await fetch('/api/materials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: material.Ten_nvl,
        unit: material.Don_vi_tinh,
        stock_current: material.Ton_kho_hien_tai,
        stock_min: material.Ton_kho_toi_thieu,
        stock_max: material.Ton_kho_toi_da,
        operatorId: currentUser?.Ma_nhan_vien,
        operatorName: currentUser?.Ho_ten
      })
    });
    const data = await res.json();
    if (data.success) {
      addToast(`Thêm nguyên liệu "${material.Ten_nvl}" thành công.`, 'success');
      refreshData();
      return data.material;
    }
    addToast(data.error || 'Không thể thêm nguyên liệu.', 'error');
    return null;
  };

  const updateMaterial = async (material: RawMaterial): Promise<boolean> => {
    const res = await fetch(`/api/materials/${material.Ma_nvl}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: material.Ten_nvl,
        unit: material.Don_vi_tinh,
        stock_min: material.Ton_kho_toi_thieu,
        stock_max: material.Ton_kho_toi_da,
        status: material.Trang_thai,
        operatorId: currentUser?.Ma_nhan_vien,
        operatorName: currentUser?.Ho_ten
      })
    });
    const data = await res.json();
    if (data.success) {
      const oldMat = materials.find(m => m.Ma_nvl === material.Ma_nvl);
      let msg = `Cập nhật định mức "${material.Ten_nvl}" thành công!`;
      if (oldMat && oldMat.Trang_thai !== material.Trang_thai) {
        msg = material.Trang_thai === 'Ngừng hoạt động'
          ? `Đã ngừng sử dụng nguyên liệu "${material.Ten_nvl}".`
          : `Đã kích hoạt lại nguyên liệu "${material.Ten_nvl}".`;
      }
      addToast(msg, 'success');
      refreshData();
      return true;
    }
    addToast(data.error || 'Cập nhật định mức thất bại.', 'error');
    return false;
  };

  const addImportReceipt = async (receipt: { shipper: string; note: string; anhDonNhap?: string; items: { materialId: string; quantity: number; price: number }[] }): Promise<{ success: boolean; error?: string }> => {
    const res = await fetch('/api/import-receipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shipperName: receipt.shipper,
        notes: receipt.note,
        receiptImage: receipt.anhDonNhap,
        items: receipt.items,
        employeeId: currentUser?.Ma_nhan_vien,
        employeeName: currentUser?.Ho_ten
      })
    });
    const data = await res.json();
    if (data.success) {
      addToast('Biên bản nhập kho đã lưu thành công.', 'success');
      refreshData();
      return { success: true };
    }
    return { success: false, error: data.error };
  };

  const closeSessionAndPay = (sessionId: string) => {
    fetch(`/api/sessions/${sessionId}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        addToast('Thanh toán thành công! Bàn chuyển sang trạng thái Đang dọn.', 'success');
        refreshData();
      }
    });
  };

  const setTableStatusManual = (tableId: string, status: TableStatus) => {
    fetch(`/api/tables/${tableId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        refreshData();
      }
    });
  };

  const addReservation = (res: Omit<TableReservation, 'Ma_dat_ban'>) => {
    fetch('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableId: res.Ma_ban,
        customerName: res.Ten_khach_hang,
        phone: res.So_dien_thoai,
        date: res.Ngay_dat,
        time: res.Gio_dat
      })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        addToast('Lịch đặt bàn trước đã lưu thành công.', 'success');
        refreshData();
      }
    });
  };

  const updateReservationStatus = (resId: string, status: 'Chờ đến' | 'Đã nhận phiên' | 'Đã hủy') => {
    fetch(`/api/reservations/${resId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        refreshData();
      }
    });
  };

  const updateOrderInvoice = (orderId: string, imageBase64: string) => {
    fetch(`/api/orders/${orderId}/invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, operatorId: currentUser?.Ma_nhan_vien, operatorName: currentUser?.Ho_ten })
    }).then(res => res.json()).then(data => {
      if (data.success) {
        addToast('Đã tải ảnh hóa đơn biên nhận thành công!', 'success');
        refreshData();
      }
    });
  };

  return (
    <RestaurantContext.Provider
      value={{
        tables,
        customers,
        sessions,
        categories,
        dishes,
        recipes,
        orders,
        orderDetails,
        materials,
        importReceipts,
        employees,
        logs,
        reservations,
        inventoryTransactions,
        currentRole,
        setCurrentRole,
        currentUser,
        setCurrentUser,
        selectedTableId,
        setSelectedTableId,
        customerSession,
        setCustomerSession,
        toasts,
        addToast,
        removeToast,
        quickAccounts,
        backendReachable,
        authChecking,
        // Sync API actions
        login,
        logout,
        activateTable,
        deactivateTable,
        startTableSession,
        verifyCustomer,
        setCustomerAuth,
        placeCustomerOrder,
        updateOrderItemStatus,
        cancelOrderItem,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        addDish,
        updateDish,
        deleteDish,
        updateRecipe,
        addCategory,
        updateCategory,
        deleteCategory,
        adjustInventory,
        addNewMaterial,
        updateMaterial,
        addImportReceipt,
        logSystemAction,
        closeSessionAndPay,
        setTableStatusManual,
        addReservation,
        updateReservationStatus,
        updateOrderInvoice,
        refreshData,
      }}
    >
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurantStore() {
  const context = useContext(RestaurantContext);
  if (!context) {
    throw new Error('useRestaurantStore must be used within a RestaurantProvider');
  }
  return context;
}
