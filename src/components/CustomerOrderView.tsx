/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useRestaurantStore } from '../data/store';
import { DishStatus, OrderItemStatus } from '../types';
import { ITEM_STATUS } from './SharedUI';
import AuspiciousCloud from './AuspiciousCloud';
import { Phone, Users, Plus, Minus, ShoppingCart, Check, Clock, ChevronRight, ArrowLeft, Send, Heart, BookOpen, Trash2, Search, X, Home, Sparkles, MessageCircle, LogOut, Pencil } from 'lucide-react';

// Circular Official Brand Logo matching the uploaded image perfectly
const BrandLogo = ({ size = 120 }: { size?: number }) => {
  return (
    <div className="flex flex-col items-center justify-center text-center select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 500 500"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="drop-shadow-md rounded-full overflow-hidden"
      >
        {/* Red circular background */}
        <circle cx="250" cy="235" r="235" fill="#EE3124" />

        {/* Elegant Gold traditional corners outside inner border */}
        <circle cx="250" cy="235" r="190" stroke="#FFE600" strokeWidth="5" />
        <circle cx="250" cy="235" r="178" stroke="#FFE600" strokeWidth="2" strokeDasharray="6 5" />

        {/* Traditional profile facing right */}
        <g transform="translate(145, 95) scale(1.05)">
          {/* Emperor hat */}
          <path d="M105 10C105 10 95 15 80 20C75 10 50 15 45 35C40 50 60 65 75 65C85 65 95 62 105 58C110 58 115 50 120 40C125 30 115 15 105 10Z" fill="#FFE600" />
          <path d="M100 12L85 -18L103 -13L112 8L100 12Z" fill="#FFE600" />
          <line x1="100" y1="12" x2="85" y2="-18" stroke="#EE3124" strokeWidth="2.5" />
          <path d="M115 25C130 20 145 35 140 50C135 60 120 62 112 58" fill="#FFE600" />

          {/* Head/Face profile */}
          <path d="M80 62C75 62 70 65 68 70C65 75 65 80 67 85C69 90 73 95 73 98C68 102 62 104 60 108C58 112 60 118 64 122C70 125 78 122 83 120C85 125 90 130 95 132C100 134 105 132 108 130" fill="#FFE600" />
          <path d="M103 58C103 62 110 68 110 72C110 75 105 78 108 82C110 85 116 87 114 91C112 94 106 94 104 98" stroke="#EE3124" strokeWidth="2.5" fill="none" />
          
          <ellipse cx="94" cy="74" rx="6" ry="2.5" transform="rotate(-15 94 74)" fill="#EE3124" />
          <path d="M85 68C90 66 100 68 103 72" stroke="#EE3124" strokeWidth="3" strokeLinecap="round" fill="none" />

          {/* Mustache */}
          <path d="M102 85C110 85 115 88 118 94C115 96 110 94 106 91C104 93 104 96 102 98C100 95 101 90 102 85Z" fill="#EE3124" />
          <path d="M107 88C114 88 124 92 126 99C121 101 116 97 112 93" stroke="#EE3124" strokeWidth="2" strokeLinecap="round" fill="none" />

          {/* Beard */}
          <path d="M96 100C96 100 98 115 104 125C108 130 112 120 110 112C105 108 100 102 96 100Z" fill="#EE3124" />
          <path d="M102 98C102 108 108 118 112 122" stroke="#EE3124" strokeWidth="2" />
          <path d="M72 65C62 75 60 90 62 105C64 110 68 110 68 105C66 95 70 80 76 70L72 65Z" fill="#EE3124" />

          {/* Neck and collar */}
          <path d="M80 110C83 115 86 122 88 130H100C101 122 102 115 104 110" fill="#FFE600" />
          
          {/* Armor robe */}
          <path d="M42 125C30 135 15 150 10 170H140C130 150 115 135 103 125C98 128 88 128 83 125C78 128 68 128 63 125C58 128 48 128 42 125Z" fill="#FFE600" />
          <path d="M45 125L83 170" stroke="#EE3124" strokeWidth="3.5" />
          <path d="M100 125L60 170" stroke="#EE3124" strokeWidth="3.5" fill="none" />
          <path d="M10 170C10 170 15 195 28 205C40 195 50 170 50 170" fill="#FFE600" />
          <path d="M85 170C85 170 95 195 107 205C120 195 125 170 125 170" fill="#FFE600" />
        </g>

        {/* Master typography brand name */}
        <text
          x="250"
          y="350"
          textAnchor="middle"
          fill="#FFE600"
          fontFamily="'Be Vietnam Pro', system-ui, sans-serif"
          fontWeight="900"
          fontSize="48"
          letterSpacing="1"
        >
          GIA KHÁNH
        </text>

        {/* Sub-label banner */}
        <text
          x="250"
          y="388"
          textAnchor="middle"
          fill="#FFE600"
          fontFamily="'Inter', system-ui, sans-serif"
          fontWeight="700"
          fontSize="18"
          letterSpacing="4"
        >
          MUSHROOM HOTPOT
        </text>

        <line x1="120" y1="410" x2="380" y2="410" stroke="#FFE600" strokeWidth="3" />

        {/* Website Domain */}
        <text
          x="250"
          y="435"
          textAnchor="middle"
          fill="#FFE600"
          fontFamily="'JetBrains Mono', monospace"
          fontWeight="500"
          fontSize="15"
          letterSpacing="0.5"
        >
          www.launamgiakhanh.vn
        </text>
      </svg>
    </div>
  );
};

export default function CustomerOrderView() {
  const {
    tables,
    dishes,
    categories,
    verifyCustomer,
    setCustomerAuth,
    placeCustomerOrder,
    cancelOrderItem,
    addToast,
    sessions,
    orders,
    orderDetails,
    recipes,
    materials
  } = useRestaurantStore();

  // Giới hạn số phần mỗi món trong một lần gọi (server cũng kiểm tra)
  const MAX_QTY_PER_DISH = 20;
  const warnMaxQty = () => addToast(`Mỗi lần gọi tối đa ${MAX_QTY_PER_DISH} phần cho một món. Vui lòng liên hệ nhân viên nếu cần nhiều hơn.`, 'error');

  const formatPrice = (price: any) => {
    const num = typeof price === 'string' ? parseFloat(price) : price;
    return Math.round(num || 0).toLocaleString('vi-VN') + 'đ';
  };

  const removeDiacritics = (str: string) => {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  };

  // QR Session states
  const [phoneNumber, setPhoneNumber] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  // Bàn lấy từ ?table=; mặc định B12
  const [tableId, setTableId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.split('?')[1] || '');
    const raw = params.get('table') || params.get('tableId') || hashParams.get('table') || hashParams.get('tableId') || 'B12';
    return raw.trim().toUpperCase();
  });
  // SĐT đã được server xác thực cho bàn hiện tại (dùng để gửi đơn / hủy món)
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [enteredCode, setEnteredCode] = useState('');
  const [activeStep, setActiveStep] = useState<'phone' | 'menu' | 'dish_detail' | 'cart' | 'success' | 'tracking'>('phone');
  
  const [currentSessionCode, setCurrentSessionCode] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Cart Local state
  interface CartItem {
    dishId: string;
    quantity: number;
    notes: string;
  }
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedDishId, setSelectedDishId] = useState<string | null>(null);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<'home' | 'guests' | 'taste' | 'budget' | 'ordered' | 'popular' | 'combo'>('home');
  const [assistantFilter, setAssistantFilter] = useState<string>('');

  // Detail View configurations
  const [detailQuantity, setDetailQuantity] = useState(1);
  const [dishNotes, setDishNotes] = useState('');

  // Desktop phone mock-up: the status bar takes the colour of the current screen
  useEffect(() => {
    const red = activeStep === 'phone';
    document.documentElement.style.setProperty('--phone-status-bg', '#ffffff');
    document.documentElement.style.setProperty('--phone-status-fg', '#1c1a19');
    document.documentElement.style.setProperty('--phone-bottom-bg', red ? '#8E0F15' : '#ffffff');
    // real phones: tint the browser/status bar the same colour as the screen top
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
    meta.content = '#ffffff';
  }, [activeStep]);

  // Scroll to top handler (also inside the desktop phone mock-up)
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('phone-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Giữ SĐT đã xác thực + giỏ hàng chưa gửi qua F5 (theo từng bàn, chỉ trong tab hiện tại)
  const storageKey = `giakhanh_customer_${tableId}`;
  const clearStoredCustomer = () => {
    try { sessionStorage.removeItem(storageKey); } catch {}
  };

  const handleLeaveTable = () => {
    if (window.confirm('Bạn có chắc chắn muốn rời bàn? Giỏ hàng hiện tại chưa đặt sẽ bị xóa.')) {
      setPhoneNumber('');
      setVerifiedPhone('');
      setCustomerAuth(null);
      setCart([]);
      clearStoredCustomer();
      setActiveStep('phone');
      setErrorMessage('');
    }
  };

  // Xác thực SĐT với server (SĐT của phiên không được gửi xuống trình duyệt)
  const enterTable = async (phone: string, silent = false) => {
    setVerifying(true);
    const result = await verifyCustomer(tableId.trim().toUpperCase(), phone);
    setVerifying(false);
    if (!result.success) {
      if (!silent) setErrorMessage(result.error || 'Không xác thực được bàn ăn.');
      return false;
    }
    if (result.tableId) setTableId(result.tableId);
    setCurrentSessionCode(result.shareCode || '');
    setVerifiedPhone(phone);
    // Chỉ tải đơn của đúng bàn này (server kiểm tra SĐT)
    setCustomerAuth({ tableId: result.tableId || tableId.trim().toUpperCase(), phone });
    setActiveStep('menu');
    setErrorMessage('');
    return true;
  };

  // Submit Phone / Check in as Host
  const handlePhoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEntered = phoneNumber.replace(/\D/g, '');
    if (trimmedEntered.length !== 10) {
      setErrorMessage('Số điện thoại phải gồm 10 chữ số.');
      return;
    }
    enterTable(trimmedEntered);
  };

  // Khôi phục sau F5: vào lại bàn và lấy lại giỏ hàng chưa gửi
  useEffect(() => {
    let saved: { phone?: string; cart?: any[] } | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch {}
    if (!saved?.phone) return;
    if (Array.isArray(saved.cart)) setCart(saved.cart);
    setPhoneNumber(saved.phone);
    enterTable(saved.phone, true).then(ok => { if (!ok) clearStoredCustomer(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!verifiedPhone) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify({ phone: verifiedPhone, cart })); } catch {}
  }, [verifiedPhone, cart, storageKey]);

  // Cart operations
  const mergeNotes = (oldNote: string, newNote: string) => {
    const a = (oldNote || '').trim();
    const b = (newNote || '').trim();
    if (!a) return b;
    if (!b || a.split('; ').includes(b)) return a;
    return `${a}; ${b}`;
  };

  const addToCart = (dishId: string, quantity: number, notes: string) => {
    const existingQty = cart.find(item => item.dishId === dishId)?.quantity || 0;
    if (existingQty + quantity > MAX_QTY_PER_DISH) {
      warnMaxQty();
      return;
    }
    setCart(prev => {
      const existing = prev.find(item => item.dishId === dishId);
      if (existing) {
        // Thêm lại cùng món: giữ ghi chú cũ và nối thêm ghi chú mới
        return prev.map(item =>
          item.dishId === dishId
            ? { ...item, quantity: item.quantity + quantity, notes: mergeNotes(item.notes, notes) }
            : item
        );
      }
      return [...prev, { dishId, quantity, notes: notes.trim() }];
    });
    setSelectedDishId(null);
    setDishNotes('');
    setDetailQuantity(1);
    setActiveStep('menu');
  };

  const updateCartQty = (dishId: string, delta: number) => {
    if (delta > 0 && (cart.find(item => item.dishId === dishId)?.quantity || 0) + delta > MAX_QTY_PER_DISH) {
      warnMaxQty();
      return;
    }
    setCart(prev =>
      prev
        .map(item => (item.dishId === dishId ? { ...item, quantity: item.quantity + delta } : item))
        .filter(item => item.quantity > 0)
    );
  };

  const updateCartNote = (dishId: string, notes: string) => {
    setCart(prev => prev.map(item => (item.dishId === dishId ? { ...item, notes } : item)));
  };
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const getCartTotal = () => {
    return cart.reduce((sum, item) => {
      const dish = dishes.find(d => d.Ma_mon === item.dishId);
      return sum + (dish ? dish.Don_gia * item.quantity : 0);
    }, 0);
  };

  // Confirm order
  const handleConfirmOrder = () => {
    if (cart.length === 0) return;
    
    placeCustomerOrder(tableId, cart, verifiedPhone)
      .then(() => {
        setCart([]);
        setActiveStep('success');
      })
      .catch((err: any) => {
        alert(err.message || 'Đặt món không thành công.');
      });
  };

  const handleCancelOrderItem = async (detailId: string) => {
    const confirmed = window.confirm('Bạn muốn hủy món này khi bếp chưa tiếp nhận?');
    if (!confirmed) return;

    const result = await cancelOrderItem(detailId, { phone: verifiedPhone });
    if (!result.success) {
      alert(result.error || 'Không thể hủy món. Vui lòng liên hệ nhân viên để được hỗ trợ.');
    }
  };

  const selectedDish = dishes.find(d => d.Ma_mon === selectedDishId);
  
  // Filter categories to show and sort them by Thu_tu_hien_thi ascending
  const activeTabsCategories = categories
    .filter(c => c.Trang_thai === 'Hiển thị')
    .sort((a, b) => a.Thu_tu_hien_thi - b.Thu_tu_hien_thi);
  const [selectedCatId, setSelectedCatId] = useState('all');

  // Customers only see dishes that can be ordered right now (out-of-stock / stopped dishes are hidden)
  const activeCategoryDishes = (catId: string) => {
    const orderable = dishes.filter(d => d.Trang_thai === DishStatus.CON_PHUC_VU);
    let list = orderable;
    if (catId === 'all') {
      const activeCatIds = activeTabsCategories.map(c => c.Ma_danh_muc);
      list = orderable.filter(d => activeCatIds.includes(d.Ma_danh_muc));
    } else {
      list = orderable.filter(d => d.Ma_danh_muc === catId);
    }

    if (searchQuery.trim()) {
      const query = removeDiacritics(searchQuery.trim()).toLowerCase();
      // Tìm theo tên món + tên danh mục (không tìm trong mô tả: mô tả món nào cũng chứa "Lẩu nấm Gia Khánh" nên sẽ khớp gần hết)
      const norm = (s: string) => removeDiacritics(s).toLowerCase();
      list = list.filter(d => {
        const catName = categories.find(c => c.Ma_danh_muc === d.Ma_danh_muc)?.Ten_danh_muc || '';
        return norm(d.Ten_mon).includes(query) || norm(catName).includes(query);
      });
    }
    return list;
  };

  // Load placed orders for tracking
  const placedSession = sessions.find(s => s.Ma_ban === tableId && s.Trang_thai === 'active');
  const placedOrdersDetails = orderDetails.filter(od => {
    const parent = orders.find(o => o.Ma_hd_dat_mon === od.Ma_hd_dat_mon);
    return parent && parent.Ma_phien === placedSession?.Ma_phien;
  });

  // Get ingredients formatted from recipes & materials
  const getDishIngredients = (dishId: string) => {
    const dishRecipes = recipes.filter(r => r.Ma_mon === dishId);
    if (dishRecipes.length === 0) return [];
    return dishRecipes.map(r => {
      const mat = materials.find(m => m.Ma_nvl === r.Ma_nvl);
      return mat ? mat.Ten_nvl : '';
    }).filter(Boolean);
  };

  type AssistantSuggestion = {
    id: string;
    title: string;
    description: string;
    price: number;
    dishIds: string[];
    note?: string;
  };

  const availableDishes = dishes.filter(d => d.Trang_thai === DishStatus.CON_PHUC_VU);
  const guestCount = placedSession?.So_khach || 4;
  const cartDishIds = cart.map(item => item.dishId);
  const orderedDishIds = placedOrdersDetails
    .filter(item => item.Trang_thai_mon !== OrderItemStatus.DA_HUY)
    .map(item => item.Ma_mon);
  const selectedDishIds = [...cartDishIds, ...orderedDishIds];

  const findDishesByKeywords = (keywords: string[], limit = 3, excludeSelected = false) => {
    const normalizedKeywords = keywords.map(k => removeDiacritics(k).toLowerCase());
    const found = availableDishes.filter(dish => {
      if (excludeSelected && selectedDishIds.includes(dish.Ma_mon)) return false;
      const haystack = removeDiacritics(`${dish.Ten_mon} ${dish.Mo_ta || ''}`).toLowerCase();
      return normalizedKeywords.some(keyword => haystack.includes(keyword));
    });
    const fallback = availableDishes.filter(dish => !excludeSelected || !selectedDishIds.includes(dish.Ma_mon));
    return (found.length ? found : fallback).slice(0, limit);
  };

  const toSuggestion = (dishIds: string[], title: string, description: string, note?: string): AssistantSuggestion => {
    const comboDishes = dishIds
      .map(id => availableDishes.find(d => d.Ma_mon === id))
      .filter(Boolean) as typeof availableDishes;
    return {
      id: `${title}_${dishIds.join('_')}`,
      title,
      description,
      price: comboDishes.reduce((sum, dish) => sum + dish.Don_gia, 0),
      dishIds,
      note
    };
  };

  const buildDishSuggestions = (keywordGroups: string[][], note?: string) => {
    return keywordGroups.flatMap(keywords =>
      findDishesByKeywords(keywords, 1, true).map(dish =>
        toSuggestion([dish.Ma_mon], dish.Ten_mon, dish.Mo_ta || 'Món phù hợp để bổ sung cho bàn lẩu nấm.', note)
      )
    ).slice(0, 4);
  };

  const buildComboSuggestion = (size: 'small' | 'medium' | 'group' | 'large', budget = 'Vừa đủ') => {
    const baseCount = size === 'small' ? 2 : size === 'medium' ? 3 : size === 'group' ? 4 : 5;
    const pools = [
      findDishesByKeywords(['lau', 'lẩu'], 1),
      findDishesByKeywords(['nam', 'nấm'], 2),
      findDishesByKeywords(['bo', 'ga', 'hai san', 'hải sản', 'topping'], 2),
      findDishesByKeywords(['nuoc', 'trà', 'lavie', 'do uong', 'đồ uống'], 1)
    ].flat();
    const unique = Array.from(new Map(pools.map(d => [d.Ma_mon, d])).values()).slice(0, baseCount);
    return toSuggestion(
      unique.map(d => d.Ma_mon),
      size === 'large' ? 'Combo lớn cho bàn đông' : size === 'group' ? 'Combo nhóm Gia Khánh' : size === 'medium' ? 'Combo 4 người' : 'Combo nhỏ',
      `${budget}. Gợi ý cân bằng giữa lẩu, nấm/topping và đồ uống.`,
      'Các món sẽ được thêm vào giỏ tạm, chưa gửi xuống bếp.'
    );
  };

  const assistantOptions = {
    home: ['Theo số lượng khách', 'Theo khẩu vị', 'Theo ngân sách', 'Theo món đã gọi', 'Món bán chạy', 'Combo gợi ý'],
    taste: ['Thanh đạm', 'Cay nhẹ', 'Đậm đà', 'Ăn chay', 'Có trẻ em'],
    budget: ['Tiết kiệm', 'Vừa đủ', 'Đầy đủ', 'Cao cấp']
  };

  const getAssistantSuggestions = (): AssistantSuggestion[] => {
    if (assistantMode === 'guests') {
      if (guestCount <= 2) return [buildComboSuggestion('small')];
      if (guestCount <= 4) return [buildComboSuggestion('medium')];
      if (guestCount <= 6) return [buildComboSuggestion('group')];
      return [buildComboSuggestion('large', 'Nên gọi nhân viên hỗ trợ sắp bàn và khẩu phần')];
    }
    if (assistantMode === 'taste') {
      const map: Record<string, string[][]> = {
        'Thanh đạm': [['nam', 'nấm'], ['rau'], ['lau', 'lẩu']],
        'Cay nhẹ': [['cay'], ['lau', 'lẩu'], ['bo', 'bò']],
        'Đậm đà': [['bo', 'bò'], ['ga', 'gà'], ['hai san', 'hải sản']],
        'Ăn chay': [['nam', 'nấm'], ['rau'], ['tau hu', 'đậu', 'chay']],
        'Có trẻ em': [['nuoc', 'nước'], ['ga', 'gà'], ['nam', 'nấm']]
      };
      return buildDishSuggestions(map[assistantFilter] || map['Thanh đạm'], assistantFilter);
    }
    if (assistantMode === 'budget') {
      const sorted = [...availableDishes].sort((a, b) =>
        assistantFilter === 'Cao cấp' ? b.Don_gia - a.Don_gia : a.Don_gia - b.Don_gia
      );
      const count = assistantFilter === 'Tiết kiệm' ? 2 : assistantFilter === 'Cao cấp' ? 4 : 3;
      return sorted.slice(0, count).map(d => toSuggestion([d.Ma_mon], d.Ten_mon, d.Mo_ta || `${assistantFilter} cho bàn lẩu nấm.`, assistantFilter));
    }
    if (assistantMode === 'ordered') {
      const selectedText = selectedDishIds
        .map(id => availableDishes.find(d => d.Ma_mon === id) || dishes.find(d => d.Ma_mon === id))
        .filter(Boolean)
        .map(d => removeDiacritics(`${d!.Ten_mon} ${d!.Mo_ta || ''}`).toLowerCase())
        .join(' ');
      const groups: string[][] = [];
      if (!selectedText.includes('rau')) groups.push(['rau']);
      if (!selectedText.includes('nam')) groups.push(['nam', 'nấm']);
      if (!selectedText.includes('bo') && !selectedText.includes('ga') && !selectedText.includes('hai san')) groups.push(['bo', 'gà', 'hải sản', 'topping']);
      if (!selectedText.includes('nuoc') && !selectedText.includes('lavie') && !selectedText.includes('tra')) groups.push(['nuoc', 'nước', 'lavie', 'trà']);
      return buildDishSuggestions(groups.length ? groups : [['nam', 'nấm'], ['nuoc', 'nước']], 'Bổ sung theo món đã gọi');
    }
    if (assistantMode === 'popular') {
      return availableDishes
        .filter(d => /lẩu|nấm|bò|hải sản|gà/i.test(d.Ten_mon))
        .concat(availableDishes)
        .filter((dish, index, arr) => arr.findIndex(d => d.Ma_mon === dish.Ma_mon) === index)
        .slice(0, 4)
        .map(d => toSuggestion([d.Ma_mon], d.Ten_mon, d.Mo_ta || 'Món được nhiều bàn lựa chọn tại Gia Khánh.', 'Món bán chạy'));
    }
    if (assistantMode === 'combo') {
      if (guestCount <= 2) return [buildComboSuggestion('small', assistantFilter || 'Vừa đủ')];
      if (guestCount <= 4) return [buildComboSuggestion('medium', assistantFilter || 'Vừa đủ')];
      if (guestCount <= 6) return [buildComboSuggestion('group', assistantFilter || 'Vừa đủ')];
      return [buildComboSuggestion('large', assistantFilter || 'Cao cấp')];
    }
    return [];
  };

  const handleAssistantChoice = (label: string) => {
    if (label === 'Theo số lượng khách') {
      setAssistantMode('guests');
      setAssistantFilter('');
    } else if (label === 'Theo khẩu vị') {
      setAssistantMode('taste');
      setAssistantFilter('');
    } else if (label === 'Theo ngân sách') {
      setAssistantMode('budget');
      setAssistantFilter('');
    } else if (label === 'Theo món đã gọi') {
      setAssistantMode('ordered');
      setAssistantFilter('');
    } else if (label === 'Món bán chạy') {
      setAssistantMode('popular');
      setAssistantFilter('');
    } else if (label === 'Combo gợi ý') {
      setAssistantMode('combo');
      setAssistantFilter('');
    }
  };

  const addSuggestionToCart = (suggestion: AssistantSuggestion) => {
    // Ghi chú của trợ lý chỉ để khách đọc, không gửi xuống bếp
    suggestion.dishIds.forEach(dishId => addToCart(dishId, 1, ''));
    setIsAssistantOpen(false);
    setActiveStep('cart');
  };

  const viewSuggestionDetail = (suggestion: AssistantSuggestion) => {
    const firstDishId = suggestion.dishIds[0];
    if (!firstDishId) return;
    setSelectedDishId(firstDishId);
    setDetailQuantity(1);
    setDishNotes('');
    setIsAssistantOpen(false);
    setActiveStep('dish_detail');
  };

  // Keep selected category correct on start
  useEffect(() => {
    if (selectedCatId !== 'all' && activeTabsCategories.length > 0 && !activeTabsCategories.some(c => c.Ma_danh_muc === selectedCatId)) {
      setSelectedCatId('all');
    }
  }, [categories]);

  const openAssistant = () => {
    setAssistantMode('home');
    setAssistantFilter('');
    setIsAssistantOpen(true);
  };

  const renderAssistantModal = () => {
    if (!isAssistantOpen) return null;

    const suggestions = getAssistantSuggestions();
    const showHome = assistantMode === 'home';
    const showTasteOptions = assistantMode === 'taste' && !assistantFilter;
    const showBudgetOptions = assistantMode === 'budget' && !assistantFilter;
    const showComboBudgetOptions = assistantMode === 'combo' && !assistantFilter;

    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="bg-white w-full sm:max-w-2xl max-h-[88vh] overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl border border-gray-200 flex flex-col">
          <div className="bg-[#EE3124] text-white px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={20} />
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">Trợ lý gợi ý món</h3>
                <p className="text-[10px] text-white/80 font-semibold">Chọn nhanh, không cần nhập tin nhắn</p>
              </div>
            </div>
            <button
              onClick={() => {
                setIsAssistantOpen(false);
                setAssistantMode('home');
                setAssistantFilter('');
              }}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              aria-label="Đóng trợ lý"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5">
            <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4">
              <p className="text-sm font-bold text-gray-800 leading-relaxed">
                Mình có thể gợi ý món phù hợp cho bàn của bạn. Bạn muốn gợi ý theo tiêu chí nào?
              </p>
              <p className="mt-2 text-[11px] text-gray-500 font-semibold">
                Bàn {tableId} • {guestCount} khách • Giỏ tạm {cart.reduce((sum, item) => sum + item.quantity, 0)} món
              </p>
            </div>

            {showHome && (
              <div className="grid grid-cols-2 gap-3">
                {assistantOptions.home.map(label => (
                  <button
                    key={label}
                    onClick={() => handleAssistantChoice(label)}
                    className="min-h-14 rounded-2xl border border-gray-200 bg-white px-3 py-3 text-xs font-black text-gray-800 hover:border-[#EE3124] hover:text-[#EE3124] hover:bg-red-50 active:scale-[0.98]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {(showTasteOptions || showBudgetOptions || showComboBudgetOptions) && (
              <div className="grid grid-cols-2 gap-3">
                {(showTasteOptions ? assistantOptions.taste : assistantOptions.budget).map(label => (
                  <button
                    key={label}
                    onClick={() => setAssistantFilter(label)}
                    className="min-h-12 rounded-2xl border border-gray-200 bg-white px-3 py-3 text-xs font-black text-gray-800 hover:border-[#EE3124] hover:text-[#EE3124] hover:bg-red-50 active:scale-[0.98]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {!showHome && !showTasteOptions && !showBudgetOptions && !showComboBudgetOptions && (
              <div className="space-y-3">
                {suggestions.length === 0 ? (
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 text-center text-sm text-gray-500 font-semibold">
                    Chưa có món phù hợp. Bạn có thể chọn tiêu chí khác hoặc gọi nhân viên hỗ trợ.
                  </div>
                ) : (
                  suggestions.map(suggestion => {
                    const suggestionDishes = suggestion.dishIds
                      .map(id => availableDishes.find(d => d.Ma_mon === id) || dishes.find(d => d.Ma_mon === id))
                      .filter(Boolean) as typeof availableDishes;
                    const coverDish = suggestionDishes[0];
                    const extraDishCount = Math.max(0, suggestionDishes.length - 1);

                    return (
                    <div key={suggestion.id} className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-gray-100 bg-gray-100">
                          {coverDish?.Anh_mon ? (
                            <img
                              src={coverDish.Anh_mon}
                              alt={coverDish.Ten_mon}
                              className="h-full w-full object-cover"
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-red-50 text-[#EE3124]">
                              <Sparkles size={22} />
                            </div>
                          )}
                          {extraDishCount > 0 && (
                            <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-black text-white">
                              +{extraDishCount}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-black uppercase text-gray-950 leading-tight line-clamp-2">{suggestion.title}</h4>
                            <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-black text-[#EE3124]">
                              {formatPrice(suggestion.price)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-gray-600 leading-relaxed line-clamp-2">{suggestion.description}</p>
                          {suggestion.note && (
                            <p className="mt-1 text-[10px] text-[#EE3124] font-bold line-clamp-1">{suggestion.note}</p>
                          )}
                          {suggestionDishes.length > 1 && (
                            <p className="mt-1 text-[10px] text-gray-500 font-semibold line-clamp-1">
                              Gồm: {suggestionDishes.map(dish => dish.Ten_mon).join(', ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => addSuggestionToCart(suggestion)}
                          className="rounded-xl bg-[#EE3124] px-3 py-3 text-[11px] font-black uppercase text-white hover:bg-[#800F14]"
                        >
                          Thêm vào đơn
                        </button>
                        <button
                          onClick={() => viewSuggestionDetail(suggestion)}
                          className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-[11px] font-black uppercase text-gray-700 hover:bg-gray-50"
                        >
                          Xem chi tiết
                        </button>
                        <button
                          onClick={() => {
                            setAssistantMode('home');
                            setAssistantFilter('');
                          }}
                          className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-[11px] font-black uppercase text-gray-700 hover:bg-gray-50"
                        >
                          Gợi ý món khác
                        </button>
                        <button
                          onClick={() => {
                            setAssistantMode('home');
                            setAssistantFilter('');
                          }}
                          className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-[11px] font-black uppercase text-gray-700 hover:bg-gray-50"
                        >
                          Quay lại
                        </button>
                      </div>
                    </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div className="border-t border-gray-200 bg-gray-50 p-4 grid grid-cols-3 gap-2">
            <button
              onClick={() => {
                setAssistantMode('home');
                setAssistantFilter('');
              }}
              className="rounded-xl border border-gray-200 bg-white py-3 text-[10px] font-black uppercase text-gray-700"
            >
              Quay lại
            </button>
            <button
              onClick={() => {
                setIsAssistantOpen(false);
                setActiveStep('cart');
              }}
              className="rounded-xl border border-gray-200 bg-white py-3 text-[10px] font-black uppercase text-gray-700"
            >
              Xem đơn tạm
            </button>
            <button
              onClick={() => {
                setIsAssistantOpen(false);
                handleConfirmOrder();
              }}
              disabled={cart.length === 0}
              className={`rounded-xl py-3 text-[10px] font-black uppercase ${cart.length > 0 ? 'bg-[#EE3124] text-white' : 'bg-gray-200 text-gray-400'}`}
            >
              Xác nhận gọi món
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ---------- display helpers (mobile-first UI) ----------
  /** "KHOAI MÔN CHIÊN" → "Khoai môn chiên"; leaves normal names untouched */
  const niceName = (name: string) => {
    if (!name) return '';
    const letters = name.replace(/[^A-Za-zÀ-ỹ]/g, '');
    if (letters && letters === letters.toUpperCase()) {
      const lower = name.toLowerCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    }
    return name;
  };
  /** Hide the generic auto-generated description ("<name> chế biến từ nguyên liệu tươi…") in lists */
  const shortDesc = (dish: any) => {
    const d = (dish.Mo_ta || '').trim();
    if (!d) return '';
    if (removeDiacritics(d).toLowerCase().startsWith(removeDiacritics(dish.Ten_mon).toLowerCase())) return '';
    return d;
  };
  const qtyInCart = (dishId: string) => cart.find(c => c.dishId === dishId)?.quantity || 0;
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const currentTable = tables.find(t => t.Ma_ban === tableId);
  const isOut = (dish: any) => dish.Trang_thai === DishStatus.HET_MON || dish.Trang_thai === DishStatus.NGUNG_PHUC_VU;
  const openDish = (dishId: string) => {
    setSelectedDishId(dishId);
    setDetailQuantity(1);
    setDishNotes('');
    setActiveStep('dish_detail');
    window.scrollTo({ top: 0 });
    document.getElementById('phone-scroll')?.scrollTo({ top: 0 });
  };
  const quickAdd = (dishId: string) => {
    if (qtyInCart(dishId) >= MAX_QTY_PER_DISH) { warnMaxQty(); return; }
    setCart(prev => {
      const ex = prev.find(i => i.dishId === dishId);
      if (ex && ex.quantity >= MAX_QTY_PER_DISH) return prev;
      return ex ? prev.map(i => (i.dishId === dishId ? { ...i, quantity: i.quantity + 1 } : i)) : [...prev, { dishId, quantity: 1, notes: '' }];
    });
  };

  /** Round add button that turns into a − n + stepper once the dish is in the cart */
  const renderAddControl = (dishId: string, compact = false) => {
    const q = qtyInCart(dishId);
    const size = compact ? 'w-7 h-7' : 'w-8 h-8';
    if (!q) {
      return (
        <button
          onClick={e => { e.stopPropagation(); quickAdd(dishId); }}
          className={`${size} rounded-full bg-[#EE3124] text-white flex items-center justify-center shadow-[0_4px_10px_-2px_rgb(238_49_36/0.5)] active:scale-90 transition`}
          aria-label="Thêm món"
        >
          <Plus size={16} strokeWidth={2.5} />
        </button>
      );
    }
    return (
      <div className="flex items-center gap-1 rounded-full bg-[#FFF1EF] p-0.5" onClick={e => e.stopPropagation()}>
        <button onClick={() => updateCartQty(dishId, -1)} className={`${size} rounded-full bg-white text-[#EE3124] flex items-center justify-center active:scale-90 transition shadow-sm`} aria-label="Bớt">
          <Minus size={14} strokeWidth={2.5} />
        </button>
        <span className="min-w-[18px] text-center text-[13px] font-semibold text-gray-900 tabular-nums">{q}</span>
        <button onClick={() => updateCartQty(dishId, 1)} className={`${size} rounded-full bg-[#EE3124] text-white flex items-center justify-center active:scale-90 transition`} aria-label="Thêm">
          <Plus size={14} strokeWidth={2.5} />
        </button>
      </div>
    );
  };

  /** One dish row: photo left, name / note / price right */
  const renderDishRow = (dish: any) => {
    const out = isOut(dish);
    const desc = shortDesc(dish);
    return (
      <div
        key={dish.Ma_mon}
        onClick={() => !out && openDish(dish.Ma_mon)}
        className={`flex gap-3 p-2.5 rounded-2xl bg-white border border-[#F0E8DC] active:bg-[#FFFAF5] transition ${out ? 'opacity-60' : 'cursor-pointer'}`}
      >
        <div className="relative w-[88px] h-[88px] shrink-0 rounded-xl overflow-hidden bg-gray-100">
          <img src={dish.Anh_mon} alt={dish.Ten_mon} className={`w-full h-full object-cover ${out ? 'grayscale' : ''}`} referrerPolicy="no-referrer" loading="lazy" />
          {out && <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[10px] font-medium text-center py-0.5">Tạm hết</span>}
        </div>
        <div className="flex-1 min-w-0 flex flex-col">
          <h4 className="text-[14.5px] font-semibold text-gray-900 leading-snug line-clamp-2">{niceName(dish.Ten_mon)}</h4>
          {desc && <p className="text-[12px] text-gray-500 leading-snug line-clamp-1 mt-0.5">{desc}</p>}
          <div className="mt-auto flex items-end justify-between gap-2 pt-1">
            <span className="text-[14.5px] font-semibold text-[#EE3124] tabular-nums">{formatPrice(dish.Don_gia)}</span>
            {!out && renderAddControl(dish.Ma_mon)}
          </div>
        </div>
      </div>
    );
  };

  /** Sticky top bar for the inner screens (back · title · table) */
  const renderSubHeader = (title: string, onBack: () => void, right?: React.ReactNode) => (
    <header className="sticky top-0 z-40 bg-[#FBF8F3]/90 backdrop-blur-md border-b border-[#F0E8DC]">
      <div className="max-w-2xl mx-auto h-14 px-3 flex items-center gap-2">
        <button onClick={onBack} className="w-10 h-10 rounded-full flex items-center justify-center text-gray-700 active:bg-gray-100" aria-label="Quay lại">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 font-display text-[18px] font-semibold text-gray-900 truncate">{title}</h1>
        {right ?? <span className="text-[12px] text-gray-600 bg-white border border-[#F0E8DC] rounded-full px-2.5 py-1">Bàn {tableId}</span>}
      </div>
    </header>
  );

  const allDishes = activeCategoryDishes(selectedCatId);
  // Combo nổi bật cũng phải thuộc danh mục đang hiển thị
  const visibleCatIds = activeTabsCategories.map(c => c.Ma_danh_muc);
  const featured = dishes.filter(d => /combo/i.test(d.Ten_mon) && !isOut(d) && visibleCatIds.includes(d.Ma_danh_muc)).slice(0, 6);
  const browsingAll = selectedCatId === 'all' && !searchQuery.trim();
  const showTabBar = activeStep === 'menu' || activeStep === 'tracking' || activeStep === 'success';

  return (
    <div className={`min-h-screen w-full font-sans overflow-x-hidden relative ${activeStep === 'phone' ? 'bg-[#8E0F15]' : 'bg-[#FBF8F3]'}`} id="customer-root-wrapper">

      {/* ================= SCREEN 1: WELCOME / PHONE ================= */}
      {activeStep === 'phone' && (
        <div
          className="screen-fit flex flex-col relative overflow-hidden"
          id="customer-phone-view"
          style={{ background: 'radial-gradient(120% 70% at 50% 18%, #C8231B 0%, #A8141A 55%, #8E0F15 100%)' }}
        >

          {/* thin gold ribbons + clouds (tone-sur-tone) */}
          <svg className="pointer-events-none absolute inset-x-0 top-[170px] w-full h-[330px]" viewBox="0 0 390 330" preserveAspectRatio="none" aria-hidden>
            <path d="M-20 70 C 80 20, 150 140, 250 96 S 370 40, 420 92" fill="none" stroke="#E9C38A" strokeOpacity=".4" strokeWidth="1.4" />
            <path d="M-20 286 C 90 320, 190 230, 290 270 S 380 300, 420 280" fill="none" stroke="#E9C38A" strokeOpacity=".3" strokeWidth="1.4" />
          </svg>
          <AuspiciousCloud className="pointer-events-none absolute -left-8 top-[58px] w-[110px] opacity-60" />
          <AuspiciousCloud flip className="pointer-events-none absolute -right-8 top-[92px] w-[96px] opacity-45" />

          {/* brand: serif caps + Ballet script, like a lacquer-box title */}
          <div className="relative max-w-md w-full mx-auto px-6 pt-5 text-center shrink-0 [@media(max-height:640px)]:pt-3">
            <div className="flex justify-center [@media(max-height:640px)]:hidden"><BrandLogo size={34} /></div>
            <h1 className="mt-2">
              <span className="block font-display text-[32px] leading-[1.35] pt-1 font-semibold tracking-[0.14em] bg-gradient-to-b from-[#FFE6B8] to-[#D9A45A] bg-clip-text text-transparent">LẨU NẤM</span>
              <span className="block font-script text-[38px] leading-[1.2] text-[#FFF3E2] mt-0.5 translate-x-10">Gia Khánh</span>
            </h1>
            <p className="mt-2 text-[12.5px] text-[#FFE3CF]/85 [@media(max-height:640px)]:hidden">Gọi món tại bàn — nóng hổi, nhanh & tiện.</p>
          </div>

          {/* hero: the hotpot photo, zoomed out so the whole pot, stove and bowls show; only the very edges melt into the red */}
          <div className="relative flex-1 min-h-[90px] w-full max-w-md mx-auto flex items-center">
            <div className="relative w-full aspect-[4/3] max-h-full">
            <img
              src="/images/hero-hotpot.png"
              alt="Nồi lẩu nấm"
              className="absolute inset-0 w-full h-full object-cover"
              style={{
                objectPosition: '50% 30%',
                WebkitMaskImage: 'radial-gradient(ellipse 54% 54% at 50% 50%, #000 66%, transparent 100%)',
                maskImage: 'radial-gradient(ellipse 54% 54% at 50% 50%, #000 66%, transparent 100%)',
              }}
            />
            </div>
            <AuspiciousCloud className="pointer-events-none absolute -left-10 bottom-[-6px] w-[170px] drop-shadow-[0_10px_14px_rgb(40_0_0/0.45)]" />
            <AuspiciousCloud flip className="pointer-events-none absolute -right-12 top-[8%] w-[140px] drop-shadow-[0_10px_14px_rgb(40_0_0/0.45)]" />
          </div>

          {/* form card */}
          <div className="relative z-10 px-4 pt-1 shrink-0" style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
            <div className="max-w-md w-full mx-auto bg-[#FFF8EF] rounded-[28px] shadow-[0_24px_50px_-20px_rgb(40_0_0/0.65)] p-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#A8141A] text-[#FFF6EA] flex flex-col items-center justify-center shrink-0">
                  <span className="text-[9px] opacity-75 leading-none">Bàn</span>
                  <span className="font-display text-[16px] font-semibold leading-tight">{tableId}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-gray-900">Chào mừng quý khách!</p>
                  <p className="text-[12.5px] text-gray-500">{currentTable ? `Tầng ${currentTable.Tang} · ${currentTable.Suc_chua} chỗ ngồi` : 'Nhập SĐT để bắt đầu gọi món'}</p>
                </div>
                {tables.length > 0 && (
                  <select
                    aria-label="Chọn bàn"
                    value={tableId}
                    onChange={e => {
                      setTableId(e.target.value);
                      setErrorMessage('');
                    }}
                    className="h-9 max-w-[118px] rounded-xl border border-[#EADCC8] bg-white px-2 text-[12px] font-semibold text-gray-800 cursor-pointer"
                  >
                    {[...tables]
                      .sort((a, b) => {
                        const aActive = sessions.some(s => s.Ma_ban === a.Ma_ban && s.Trang_thai === 'active') ? 0 : 1;
                        const bActive = sessions.some(s => s.Ma_ban === b.Ma_ban && s.Trang_thai === 'active') ? 0 : 1;
                        if (aActive !== bActive) return aActive - bActive;
                        return a.Ma_ban.localeCompare(b.Ma_ban);
                      })
                      .map(t => {
                        const isOpen = sessions.some(s => s.Ma_ban === t.Ma_ban && s.Trang_thai === 'active');
                        return (
                          <option key={t.Ma_ban} value={t.Ma_ban}>
                            {t.Ma_ban}{isOpen ? ' (Đang mở)' : ''}
                          </option>
                        );
                      })}
                  </select>
                )}
              </div>

              <form onSubmit={handlePhoneSubmit} className="pt-4 space-y-2.5">
                <div className="flex items-center gap-2.5 h-14 px-4 rounded-2xl bg-white border border-[#EADCC8] focus-within:border-[#A8141A] focus-within:ring-2 focus-within:ring-[#A8141A]/10 transition">
                  <Phone size={18} className="text-[#A8141A]/70 shrink-0" />
                  <input
                    id="cust-phone-inp"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    maxLength={10}
                    aria-label="Số điện thoại của bàn"
                    className="w-full bg-transparent border-none outline-none text-[17px] font-medium tracking-wider text-gray-900 placeholder-gray-400 focus:ring-0 focus:shadow-none"
                    placeholder="Số điện thoại của bàn"
                    value={phoneNumber}
                    onChange={e => {
                      setPhoneNumber(e.target.value.replace(/\D/g, ''));
                      if (errorMessage) setErrorMessage('');
                    }}
                  />
                </div>
                <p className="text-[12px] text-gray-500 leading-snug px-1 [@media(max-height:640px)]:hidden">Ăn chung bàn? Nhập SĐT người đã mở bàn để cùng gọi món.</p>
                {errorMessage && (
                  <p className="px-3 py-2.5 rounded-xl bg-red-50 text-[#C0271E] text-[13px] border border-red-100">{errorMessage}</p>
                )}
                <button
                  id="btn-guest-submit"
                  type="submit"
                  disabled={verifying}
                  className="w-full h-14 rounded-2xl bg-[#A8141A] hover:bg-[#8E0F15] disabled:opacity-70 text-[#FFF6EA] text-[15px] font-semibold shadow-[0_12px_24px_-10px_rgb(168_20_26/0.8)] active:scale-[0.98] transition flex items-center justify-center gap-2"
                >
                  {verifying ? 'Đang kiểm tra...' : <>Xem thực đơn <ChevronRight size={18} /></>}
                </button>
              </form>
            </div>

          </div>
        </div>
      )}

      {/* ================= SCREEN 2: MENU ================= */}
      {activeStep === 'menu' && (
        <div id="customer-browsing-menu">
          {/* sticky header: brand · table · search · categories */}
          <header className="sticky top-0 z-40 bg-[#FBF8F3]/92 backdrop-blur-md border-b border-[#F0E8DC]">
            <div className="max-w-2xl mx-auto px-4 pt-3 pb-2 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 shrink-0"><BrandLogo size={36} /></div>
                <div className="flex-1 min-w-0 leading-tight">
                  <p className="font-display text-[17px] font-semibold text-gray-900 truncate">Lẩu Nấm Gia Khánh</p>
                  <p className="text-[12px] text-gray-500">Bàn <b className="text-[#EE3124] font-semibold">{tableId}</b>{currentTable ? ` · Tầng ${currentTable.Tang}` : ''}</p>
                </div>
                <button onClick={openAssistant} className="h-10 px-3 rounded-full bg-[#FFF1EF] text-[#EE3124] text-[13px] font-medium flex items-center gap-1.5 active:scale-95" aria-label="Mở trợ lý gợi ý món">
                  <Sparkles size={15} /> Gợi ý
                </button>
                <button onClick={handleLeaveTable} className="w-10 h-10 rounded-full bg-white border border-[#F0E8DC] text-gray-500 flex items-center justify-center active:scale-95" title="Rời bàn" aria-label="Rời bàn">
                  <LogOut size={16} />
                </button>
              </div>
              <div className="flex items-center gap-2 h-11 px-3.5 rounded-full bg-white border border-[#E9DFCF] focus-within:border-[#EE3124] transition">
                <Search size={17} className="text-gray-400 shrink-0" />
                <input
                  type="text"
                  className="w-full bg-transparent border-none outline-none text-[14px] text-gray-800 placeholder-gray-400 focus:ring-0 focus:shadow-none"
                  placeholder="Tìm món: lẩu, nấm, bò…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="w-7 h-7 rounded-full text-gray-400 flex items-center justify-center" aria-label="Xoá tìm kiếm"><X size={15} /></button>
                )}
              </div>
              <div className="-mx-4 px-4 flex gap-2 overflow-x-auto hide-scrollbar pb-0.5">
                {[{ Ma_danh_muc: 'all', Ten_danh_muc: 'Tất cả' }, ...activeTabsCategories].map(cat => (
                  <button
                    key={cat.Ma_danh_muc}
                    onClick={() => { setSelectedCatId(cat.Ma_danh_muc); scrollToTop(); }}
                    className={`shrink-0 h-9 px-4 rounded-full text-[13px] whitespace-nowrap transition active:scale-95 ${
                      selectedCatId === cat.Ma_danh_muc ? 'bg-gray-900 text-white font-medium' : 'bg-white text-gray-700 border border-[#E9DFCF]'
                    }`}
                  >
                    {niceName(cat.Ten_danh_muc)}
                  </button>
                ))}
              </div>
            </div>
          </header>

          <main className="max-w-2xl mx-auto px-4 pt-4" style={{ paddingBottom: `calc(${cart.length ? 150 : 96}px + env(safe-area-inset-bottom))` }}>
            {/* featured combos */}
            {browsingAll && featured.length > 0 && (
              <section className="mb-6">
                <div className="flex items-baseline justify-between mb-2.5">
                  <h2 className="font-display text-[20px] font-semibold text-gray-900">Combo nổi bật</h2>
                  <span className="text-[12px] text-gray-500">Vuốt để xem thêm</span>
                </div>
                <div className="-mx-4 px-4 flex gap-3 overflow-x-auto hide-scrollbar snap-x snap-mandatory pb-1">
                  {featured.map(d => (
                    <div key={d.Ma_mon} onClick={() => openDish(d.Ma_mon)} className="snap-start shrink-0 w-[240px] rounded-2xl bg-white border border-[#F0E8DC] overflow-hidden shadow-[0_8px_20px_-12px_rgb(60_42_12/0.35)] cursor-pointer active:scale-[0.99] transition">
                      <div className="relative h-[140px]">
                        <img src={d.Anh_mon} alt={d.Ten_mon} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <span className="absolute top-2 left-2 text-[11px] font-medium bg-white/90 text-[#B8862F] rounded-full px-2 py-0.5">★ Gợi ý</span>
                      </div>
                      <div className="p-3">
                        <h3 className="text-[14.5px] font-semibold text-gray-900 leading-snug line-clamp-1">{niceName(d.Ten_mon)}</h3>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-[15px] font-semibold text-[#EE3124] tabular-nums">{formatPrice(d.Don_gia)}</span>
                          {renderAddControl(d.Ma_mon)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {allDishes.length === 0 ? (
              <div className="py-16 text-center">
                <Search size={28} className="mx-auto text-gray-300" />
                <p className="mt-3 text-[15px] font-medium text-gray-800">Không tìm thấy món phù hợp</p>
                <p className="text-[13px] text-gray-500">Thử từ khoá khác hoặc chọn danh mục “Tất cả”.</p>
              </div>
            ) : browsingAll ? (
              activeTabsCategories.map(cat => {
                const list = activeCategoryDishes(cat.Ma_danh_muc);
                if (!list.length) return null;
                return (
                  <section key={cat.Ma_danh_muc} className="mb-6">
                    <h2 className="font-display text-[20px] font-semibold text-gray-900 mb-2.5">{niceName(cat.Ten_danh_muc)}</h2>
                    <div className="space-y-2.5">{list.map(d => renderDishRow(d))}</div>
                  </section>
                );
              })
            ) : (
              <div className="space-y-2.5" id="guest-dishes-grid">
                {allDishes.map(d => renderDishRow(d))}
              </div>
            )}
          </main>

          {/* sticky cart bar */}
          {cart.length > 0 && (
            <div className="fixed inset-x-0 z-40 px-4" style={{ bottom: `calc(68px + env(safe-area-inset-bottom))` }}>
              <button
                onClick={() => setActiveStep('cart')}
                className="max-w-2xl mx-auto w-full h-14 rounded-2xl bg-[#EE3124] text-white px-4 flex items-center gap-3 shadow-[0_12px_28px_-10px_rgb(238_49_36/0.7)] active:scale-[0.99] transition"
              >
                <span className="relative">
                  <ShoppingCart size={20} />
                  <span className="absolute -top-2 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#EE3124] text-[11px] font-semibold flex items-center justify-center">{cartCount}</span>
                </span>
                <span className="text-[14px] font-medium ml-1">Xem giỏ hàng</span>
                <span className="ml-auto text-[15px] font-semibold tabular-nums">{formatPrice(getCartTotal())}</span>
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================= SCREEN 3: DISH DETAIL ================= */}
      {activeStep === 'dish_detail' && selectedDish && (
        <div id="customer-dish-detail">
          <div className="relative h-[300px] max-w-2xl mx-auto">
            <img src={selectedDish.Anh_mon} alt={selectedDish.Ten_mon} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 to-transparent" />
            <button onClick={() => setActiveStep('menu')} className="absolute top-3 left-3 w-10 h-10 rounded-full bg-white/95 text-gray-800 flex items-center justify-center shadow-md active:scale-95" aria-label="Quay lại thực đơn">
              <ArrowLeft size={20} />
            </button>
            <span className="absolute top-3 right-3 text-[12px] text-gray-800 bg-white/95 rounded-full px-3 py-1.5 shadow-md">Bàn {tableId}</span>
          </div>

          <div className="relative -mt-6 max-w-2xl mx-auto bg-[#FBF8F3] rounded-t-3xl px-5 pt-5" style={{ paddingBottom: `calc(110px + env(safe-area-inset-bottom))` }}>
            <h1 className="font-display text-[26px] font-semibold text-gray-900 leading-tight">{niceName(selectedDish.Ten_mon)}</h1>
            <p className="mt-1 text-[20px] font-semibold text-[#EE3124] tabular-nums">{formatPrice(selectedDish.Don_gia)}</p>
            <p className="mt-3 text-[14px] text-gray-600 leading-relaxed">
              {selectedDish.Mo_ta ? selectedDish.Mo_ta.replace(selectedDish.Ten_mon, niceName(selectedDish.Ten_mon)) : 'Hương vị thơm ngọt thanh lành từ nấm tự nhiên, giàu dinh dưỡng và tốt cho sức khỏe.'}
            </p>

            {getDishIngredients(selectedDish.Ma_mon).length > 0 && (
              <section className="mt-5">
                <h2 className="text-[13px] font-semibold text-gray-800 mb-2">Thành phần</h2>
                <div className="flex flex-wrap gap-1.5">
                  {getDishIngredients(selectedDish.Ma_mon).map((name, idx) => (
                    <span key={idx} className="text-[12.5px] text-gray-700 bg-white border border-[#E9DFCF] rounded-full px-3 py-1 capitalize">{name}</span>
                  ))}
                </div>
              </section>
            )}

            <section className="mt-5">
              <label htmlFor="guest-dish-memo-inp" className="text-[13px] font-semibold text-gray-800">Ghi chú cho bếp</label>
              <input
                id="guest-dish-memo-inp"
                type="text"
                className="mt-2 w-full h-12 px-4 rounded-2xl border border-[#E9DFCF] bg-white text-[14px] placeholder-gray-400"
                placeholder="VD: ít cay, không hành…"
                value={dishNotes}
                onChange={e => setDishNotes(e.target.value)}
              />
            </section>

            <section className="mt-7">
              <h2 className="font-display text-[18px] font-semibold text-gray-900 mb-2.5">Món khác bạn có thể thích</h2>
              <div className="-mx-5 px-5 flex gap-3 overflow-x-auto hide-scrollbar pb-1">
                {dishes
                  .filter(d => d.Ma_mon !== selectedDish.Ma_mon && d.Trang_thai === DishStatus.CON_PHUC_VU)
                  .slice(0, 8)
                  .map(d => (
                    <div key={d.Ma_mon} onClick={() => openDish(d.Ma_mon)} className="shrink-0 w-[140px] rounded-2xl bg-white border border-[#F0E8DC] overflow-hidden cursor-pointer active:scale-[0.99]">
                      <img src={d.Anh_mon} alt={d.Ten_mon} className="w-full h-[96px] object-cover" referrerPolicy="no-referrer" loading="lazy" />
                      <div className="p-2.5">
                        <p className="text-[12.5px] font-medium text-gray-900 leading-snug line-clamp-2 min-h-[2.4em]">{niceName(d.Ten_mon)}</p>
                        <p className="mt-1 text-[12.5px] font-semibold text-[#EE3124] tabular-nums">{formatPrice(d.Don_gia)}</p>
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          </div>

          {/* sticky add bar */}
          <div className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#F0E8DC] px-4 pt-3" style={{ paddingBottom: `calc(12px + env(safe-area-inset-bottom))` }}>
            <div className="max-w-2xl mx-auto flex items-center gap-3">
              <div className="flex items-center gap-1 rounded-full bg-[#FBF8F3] border border-[#E9DFCF] p-1">
                <button onClick={() => setDetailQuantity(q => Math.max(1, q - 1))} className="w-10 h-10 rounded-full bg-white text-gray-700 flex items-center justify-center shadow-sm active:scale-90" aria-label="Bớt"><Minus size={16} /></button>
                <span className="w-7 text-center text-[16px] font-semibold tabular-nums">{detailQuantity}</span>
                <button onClick={() => setDetailQuantity(q => {
                  if (q + qtyInCart(selectedDishId || '') >= MAX_QTY_PER_DISH) { warnMaxQty(); return q; }
                  return q + 1;
                })} className="w-10 h-10 rounded-full bg-white text-gray-700 flex items-center justify-center shadow-sm active:scale-90" aria-label="Thêm"><Plus size={16} /></button>
              </div>
              <button
                id="btn-add-to-cart-confirm"
                onClick={() => addToCart(selectedDish.Ma_mon, detailQuantity, dishNotes)}
                className="flex-1 h-12 rounded-2xl bg-[#EE3124] text-white text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_10px_24px_-10px_rgb(238_49_36/0.7)] active:scale-[0.98] transition"
              >
                Thêm · <span className="tabular-nums">{formatPrice(selectedDish.Don_gia * detailQuantity)}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SCREEN 4: CART ================= */}
      {activeStep === 'cart' && (
        <div id="customer-cart-checkout">
          {renderSubHeader('Giỏ hàng', () => setActiveStep('menu'), cart.length > 0 ? (
            <button onClick={() => setCart([])} className="h-9 px-3 rounded-full text-[13px] text-gray-500 flex items-center gap-1 active:bg-gray-100">
              <Trash2 size={14} /> Xoá hết
            </button>
          ) : undefined)}
          <main className="max-w-2xl mx-auto px-4 pt-4" style={{ paddingBottom: `calc(120px + env(safe-area-inset-bottom))` }}>
            {cart.length === 0 ? (
              <div className="py-20 text-center">
                <ShoppingCart size={30} className="mx-auto text-gray-300" />
                <p className="mt-3 text-[15px] font-medium text-gray-800">Giỏ hàng đang trống</p>
                <button onClick={() => setActiveStep('menu')} className="mt-4 h-11 px-5 rounded-full bg-gray-900 text-white text-[14px]">Xem thực đơn</button>
              </div>
            ) : (
              <>
                <div className="rounded-3xl bg-white border border-[#F0E8DC] divide-y divide-[#F3ECE1]" id="cart-rows-wrap">
                  {cart.map(item => {
                    const dish = dishes.find(d => d.Ma_mon === item.dishId);
                    if (!dish) return null;
                    const editing = editingNoteId === item.dishId;
                    return (
                      <div key={item.dishId} className="p-3">
                        <div className="flex gap-3">
                          <img src={dish.Anh_mon} alt={dish.Ten_mon} className="w-16 h-16 rounded-xl object-cover shrink-0" referrerPolicy="no-referrer" />
                          <div className="flex-1 min-w-0 flex flex-col">
                            <p className="text-[14px] font-medium text-gray-900 leading-snug line-clamp-2">{niceName(dish.Ten_mon)}</p>
                            {!editing && (
                              <button
                                onClick={() => setEditingNoteId(item.dishId)}
                                className={`self-start mt-1.5 max-w-full inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-[12px] font-medium active:scale-95 transition ${
                                  item.notes
                                    ? 'bg-[#FFF7E8] border-[#EBD3A6] text-[#8A6420]'
                                    : 'bg-white border-dashed border-[#E3D3BC] text-gray-600'
                                }`}
                              >
                                <Pencil size={12} className="shrink-0" />
                                <span className="truncate">{item.notes ? item.notes : 'Ghi chú cho bếp'}</span>
                              </button>
                            )}
                            <div className="mt-auto flex items-center justify-between pt-1">
                              <span className="text-[14px] font-semibold text-gray-900 tabular-nums">{formatPrice(dish.Don_gia * item.quantity)}</span>
                              {renderAddControl(item.dishId, true)}
                            </div>
                          </div>
                        </div>
                        {editing && (
                          <div className="mt-2.5 flex items-center gap-2">
                            <input
                              autoFocus
                              type="text"
                              className="flex-1 h-10 px-3.5 rounded-xl border border-[#E9DFCF] bg-[#FBF8F3] text-[13.5px] placeholder-gray-400 focus:border-[#EE3124] focus:bg-white transition"
                              placeholder="VD: ít cay, không hành…"
                              value={item.notes}
                              onChange={e => updateCartNote(item.dishId, e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') setEditingNoteId(null); }}
                            />
                            <button
                              onClick={() => { updateCartNote(item.dishId, item.notes.trim()); setEditingNoteId(null); }}
                              className="h-10 px-4 rounded-xl bg-gray-900 text-white text-[13px] font-medium active:scale-95 transition"
                            >
                              Xong
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button onClick={() => setActiveStep('menu')} className="mt-3 w-full h-11 rounded-2xl border border-dashed border-[#E3D3BC] text-[14px] text-gray-600 flex items-center justify-center gap-1.5 active:bg-white">
                  <Plus size={16} /> Thêm món khác
                </button>

                <section className="mt-5 rounded-3xl bg-white border border-[#F0E8DC] p-4 space-y-2 text-[14px]" id="billing-summary-block">
                  <div className="flex justify-between text-gray-600"><span>Tạm tính ({cartCount} món)</span><span className="tabular-nums">{formatPrice(getCartTotal())}</span></div>
                  <div className="flex justify-between text-gray-600"><span>Bàn</span><span>{tableId}</span></div>
                  <div className="pt-2 border-t border-[#F3ECE1] flex justify-between items-baseline">
                    <span className="font-medium text-gray-900">Tổng cộng</span>
                    <span className="text-[20px] font-semibold text-[#EE3124] tabular-nums">{formatPrice(getCartTotal())}</span>
                  </div>
                  <p className="text-[12px] text-gray-500">Thanh toán tại quầy khi dùng bữa xong.</p>
                </section>
              </>
            )}
          </main>

          {cart.length > 0 && (
            <div className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#F0E8DC] px-4 pt-3" style={{ paddingBottom: `calc(12px + env(safe-area-inset-bottom))` }}>
              <button
                id="btn-place-order-confirm"
                onClick={handleConfirmOrder}
                className="max-w-2xl mx-auto w-full h-14 rounded-2xl bg-[#EE3124] text-white text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_10px_24px_-10px_rgb(238_49_36/0.7)] active:scale-[0.98] transition"
              >
                <Send size={17} /> Gửi đơn xuống bếp · <span className="tabular-nums">{formatPrice(getCartTotal())}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================= SCREEN 5: SUCCESS ================= */}
      {activeStep === 'success' && (
        <div className="min-h-screen max-w-md mx-auto px-5 pt-16 text-center animate-slide-up" id="customer-success-splash" style={{ paddingBottom: `calc(96px + env(safe-area-inset-bottom))` }}>
          <div className="mx-auto w-20 h-20 rounded-full bg-emerald-50 flex items-center justify-center animate-bounce-in">
            <div className="w-14 h-14 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-[0_10px_24px_-8px_rgb(16_185_129/0.7)]">
              <Check size={30} strokeWidth={3} />
            </div>
          </div>
          <h1 className="mt-5 font-display text-[26px] font-semibold text-gray-900">Đã gửi đơn!</h1>
          <p className="mt-1.5 text-[14px] text-gray-600 leading-relaxed">Bếp đang chuẩn bị món cho bàn <b className="text-gray-900">{tableId}</b>. Chúc quý khách ngon miệng!</p>

          <div className="mt-6 rounded-3xl bg-white border border-[#F0E8DC] p-4 text-left flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF1EF] text-[#EE3124] flex items-center justify-center shrink-0"><Users size={20} /></div>
            <div className="min-w-0">
              <p className="text-[13px] text-gray-500">Mời bạn cùng bàn gọi món</p>
              <p className="text-[15px] font-semibold text-gray-900 tracking-wide">{phoneNumber || '---'}</p>
              <p className="text-[12px] text-gray-500 leading-snug">Quét mã QR trên bàn và nhập số này.</p>
            </div>
          </div>

          <div className="mt-6 space-y-2.5">
            <button onClick={() => setActiveStep('tracking')} id="btn-go-to-tracking" className="w-full h-13 py-3.5 rounded-2xl bg-[#EE3124] text-white text-[15px] font-semibold shadow-[0_10px_24px_-10px_rgb(238_49_36/0.7)] active:scale-[0.98]">
              Theo dõi món đang nấu
            </button>
            <button onClick={() => setActiveStep('menu')} className="w-full py-3.5 rounded-2xl bg-white border border-[#E9DFCF] text-gray-800 text-[15px] font-medium active:bg-gray-50">
              Gọi thêm món
            </button>
          </div>
        </div>
      )}

      {/* ================= SCREEN 6: ORDER TRACKING ================= */}
      {activeStep === 'tracking' && (
        <div className="animate-slide-up" id="customer-order-tracking">
          {renderSubHeader('Món đã gọi', () => setActiveStep('menu'))}
          <main className="max-w-2xl mx-auto px-4 pt-4" style={{ paddingBottom: `calc(96px + env(safe-area-inset-bottom))` }}>
            {placedOrdersDetails.length === 0 ? (
              <div className="py-20 text-center">
                <Clock size={30} className="mx-auto text-gray-300" />
                <p className="mt-3 text-[15px] font-medium text-gray-800">Chưa có món nào được gọi</p>
                <button onClick={() => setActiveStep('menu')} className="mt-4 h-11 px-5 rounded-full bg-gray-900 text-white text-[14px]">Xem thực đơn</button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {placedOrdersDetails.map((item, index) => {
                  const dish = dishes.find(d => d.Ma_mon === item.Ma_mon);
                  if (!dish) return null;
                  const steps = [OrderItemStatus.DANG_CHO, OrderItemStatus.DANG_CHE_BIEN, OrderItemStatus.DA_HOAN_THANH, OrderItemStatus.DA_PHUC_VU];
                  const stepNames = ['Chờ bếp', 'Đang nấu', 'Chờ lên món', 'Đã lên món'];
                  const stepIndex = steps.indexOf(item.Trang_thai_mon);
                  const canCancel = item.Trang_thai_mon === OrderItemStatus.DANG_CHO;
                  const isCanceled = item.Trang_thai_mon === OrderItemStatus.DA_HUY;
                  const chip = (ITEM_STATUS[item.Trang_thai_mon] || ITEM_STATUS[OrderItemStatus.DANG_CHO]).chip + ' border';
                  return (
                    <div key={index} className={`rounded-2xl bg-white border border-[#F0E8DC] p-3 ${isCanceled && !item.Ly_do_huy ? 'opacity-60' : ''}`}>
                      <div className="flex gap-3">
                        <img src={dish.Anh_mon} alt={dish.Ten_mon} className="w-14 h-14 rounded-xl object-cover shrink-0" referrerPolicy="no-referrer" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[14px] font-medium text-gray-900 leading-snug line-clamp-2">{niceName(dish.Ten_mon)}</p>
                            <span className={`shrink-0 text-[11.5px] font-medium rounded-full px-2.5 py-1 ${chip}`}>
                              {isCanceled ? 'Đã huỷ' : stepNames[Math.max(0, stepIndex)]}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-gray-500">×{item.So_luong}{item.Ghi_chu ? ` · ${item.Ghi_chu}` : ''}</p>
                        </div>
                      </div>
                      {isCanceled && item.Ly_do_huy && (
                        <p className="mt-2.5 px-3 py-2 rounded-xl bg-red-50 border border-red-100 text-[12.5px] text-[#C0271E] leading-snug">
                          {item.Ly_do_huy}. Món không tính tiền — mời quý khách chọn món khác.
                        </p>
                      )}
                      {!isCanceled && (
                        <>
                          <div className="mt-3 grid grid-cols-4 gap-1.5">
                            {steps.map((st, sIdx) => (
                              <div key={st}>
                                <div className={`h-1.5 rounded-full ${sIdx <= stepIndex ? 'bg-[#EE3124]' : 'bg-[#F0E8DC]'} ${sIdx === stepIndex && stepIndex < 3 ? 'animate-pulse' : ''}`} />
                                <p className={`mt-1 text-[10.5px] text-center ${sIdx <= stepIndex ? 'text-gray-800' : 'text-gray-400'}`}>{stepNames[sIdx]}</p>
                              </div>
                            ))}
                          </div>
                          {canCancel && (
                            <button onClick={() => handleCancelOrderItem(item.Ma_detail_id)} className="mt-2.5 w-full h-10 rounded-xl border border-red-100 text-[#C0271E] text-[13px] flex items-center justify-center gap-1.5 active:bg-red-50">
                              <Trash2 size={14} /> Huỷ món (bếp chưa nhận)
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
                <p className="pt-2 text-center text-[12px] text-gray-500">Muốn huỷ món bếp đã nhận? Vui lòng gọi nhân viên.</p>
              </div>
            )}
          </main>
        </div>
      )}


      {/* bottom tab bar (menu · cart · orders) */}
      {showTabBar && (
        <nav className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#F0E8DC]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} id="cart-bottom-navbar">
          <div className="max-w-2xl mx-auto h-16 grid grid-cols-3">
            {([
              ['menu', 'Thực đơn', <Home size={21} />],
              ['cart', 'Giỏ hàng', <ShoppingCart size={21} />],
              ['tracking', 'Món đã gọi', <Clock size={21} />],
            ] as const).map(([k, l, icon]) => {
              const active = activeStep === k || (k === 'tracking' && activeStep === 'success');
              return (
                <button key={k} onClick={() => setActiveStep(k)} className={`relative flex flex-col items-center justify-center gap-0.5 ${active ? 'text-[#EE3124]' : 'text-gray-500'}`}>
                  {icon}
                  <span className={`text-[11.5px] ${active ? 'font-semibold' : ''}`}>{l}</span>
                  {k === 'cart' && cartCount > 0 && (
                    <span className="absolute top-2 left-1/2 ml-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EE3124] text-white text-[10.5px] font-semibold flex items-center justify-center">{cartCount}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {renderAssistantModal()}
    </div>
  );
}
