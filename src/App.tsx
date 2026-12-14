/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useRestaurantStore, playWarningSound } from './data/store';
import { UserRole } from './types';
import LoginView from './components/LoginView';
import { ToastContainer } from './components/SharedUI';
import GiaKhanhLogo from './components/GiaKhanhLogo';
import DashboardView from './components/DashboardView';
import AccountView from './components/AccountView';
import MenuView from './components/MenuView';
import RecipeView from './components/RecipeView';
import CategoryView from './components/CategoryView';
import MaterialCalcView from './components/MaterialCalcView';
import WarehouseView from './components/WarehouseView';
import ReceptionLayout from './components/ReceptionLayout';
import WaiterDashboard from './components/WaiterDashboard';
import CustomerOrderView from './components/CustomerOrderView';
import PhoneFrame from './components/PhoneFrame';
import KitchenKanban from './components/KitchenKanban';
import {
  LayoutDashboard,
  Users2,
  Utensils,
  BookOpen,
  Boxes,
  ShieldCheck,
  TrendingUp,
  MapPin,
  Flame,
  User,
  LogOut,
  Sparkles,
  Calculator,
  AlertTriangle,
  ChevronsLeft,
  ChevronsRight,
  X
} from 'lucide-react';

export default function App() {
  const { currentUser, logout, toasts, removeToast, materials, authChecking } = useRestaurantStore();
  
  // Check if we are in customer view mode
  const isCustomerMode = 
    window.location.pathname === '/customer' || 
    window.location.search.includes('view=customer') || 
    window.location.hash === '#/customer' ||
    window.location.hash.startsWith('#/customer?');

  if (isCustomerMode) {
    return (
      <PhoneFrame>
        <div className="min-h-screen bg-[#FDFBF7] flex flex-col font-sans" id="app-cabinet">
          <CustomerOrderView />
          {toasts && removeToast && <ToastContainer toasts={toasts} onRemove={removeToast} />}
        </div>
      </PhoneFrame>
    );
  }

  // View navigation state
  const [activeTab, setActiveTab] = useState<string>(() => {
    return localStorage.getItem('giakhanh_activeTab') || 'dashboard';
  });
  
  // Recipe sub-view state
  const [selectedRecipeDishId, setSelectedRecipeDishId] = useState<string | null>(null);

  const [isWarningModalOpen, setIsWarningModalOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('giakhanh_sidebarCollapsed') === '1'; } catch { return false; }
  });
  const [prevWarningCount, setPrevWarningCount] = useState(0);

  const warningMaterials = (materials || []).filter(
    m => m.Trang_thai !== 'Ngừng hoạt động' && m.Ton_kho_hien_tai <= m.Ton_kho_toi_thieu
  );
  const hasWarnings = warningMaterials.length > 0;

  useEffect(() => {
    if (!currentUser) return;
    const isManagerOrWarehouse = currentUser.Vai_tro === UserRole.QUAN_LY || currentUser.Vai_tro === UserRole.KHO;
    if (isManagerOrWarehouse && warningMaterials.length > prevWarningCount) {
      playWarningSound();
    }
    setPrevWarningCount(warningMaterials.length);
  }, [warningMaterials.length, currentUser]);

  // Đang kiểm tra phiên đăng nhập đã lưu với server
  if (!currentUser && authChecking) {
    return <div className="min-h-screen bg-[#FAF9F6]" />;
  }

  // If there is no user logged in, render the login screen (Screen 01)
  if (!currentUser) {
    return (
      <>
        <LoginView />
        {toasts && removeToast && <ToastContainer toasts={toasts} onRemove={removeToast} />}
      </>
    );
  }

  // Handle auto route checks based on staff role access gates (BR12)
  const isAllAccess = currentUser.Vai_tro === UserRole.QUAN_LY;
  const isReception = currentUser.Vai_tro === UserRole.LE_TAN;
  const isKitchen = currentUser.Vai_tro === UserRole.BEP;
  const isWarehouse = currentUser.Vai_tro === UserRole.KHO;
  const isWaiter = currentUser.Vai_tro === UserRole.PHUC_VU;

  // Set default tabs based on role permissions
  let finalDefaultTab = activeTab;
  if (isReception && activeTab !== 'reception') {
    finalDefaultTab = 'reception';
  } else if (isKitchen && activeTab !== 'kitchen') {
    finalDefaultTab = 'kitchen';
  } else if (isWarehouse && activeTab !== 'warehouse_mgmt') {
    finalDefaultTab = 'warehouse_mgmt';
  } else if (isWaiter && activeTab !== 'reception') {
    finalDefaultTab = 'reception';
  } else if (isAllAccess && !['dashboard', 'reception', 'kitchen', 'warehouse_mgmt', 'menu', 'categories', 'calc', 'accounts'].includes(activeTab)) {
    finalDefaultTab = 'dashboard';
  }

  // Menu Tabs definitions
  const allTabs = [
    { id: 'dashboard', name: 'Dashboard Tổng Quan', short: 'Tổng quan', icon: LayoutDashboard, visible: isAllAccess },
    { id: 'reception', name: isWaiter ? 'Màn hình Phục vụ' : 'Sơ đồ Bàn / Lễ Tân', short: isWaiter ? 'Phục vụ' : 'Sơ đồ bàn', icon: MapPin, visible: isAllAccess || isReception || isWaiter },
    { id: 'kitchen', name: 'Bếp / Kanban Queue', short: 'Bếp', icon: Flame, visible: isAllAccess || isKitchen },
    { id: 'warehouse_mgmt', name: 'Kho & Nguyên Vật Liệu', short: 'Kho NVL', icon: Boxes, visible: isAllAccess || isWarehouse },
    { id: 'menu', name: 'Thực Đơn & Món Ăn', short: 'Thực đơn', icon: Utensils, visible: isAllAccess },
    { id: 'categories', name: 'Danh Mục Thực Đơn', short: 'Danh mục', icon: BookOpen, visible: isAllAccess },
    { id: 'calc', name: 'Tra Cứu Nhu Cầu NVL', short: 'Dự báo NVL', icon: Calculator, visible: isAllAccess },
    { id: 'accounts', name: 'Chốt Quyền Nhân Viên', short: 'Nhân viên', icon: Users2, visible: isAllAccess },
  ];

  const handleLogoutClick = () => {
    logout();
    setSelectedRecipeDishId(null);
  };

  const visibleTabs = allTabs.filter(tab => tab.visible);
  const userInitial = (currentUser.Ho_ten || '?').trim().split(/\s+/).pop()?.charAt(0).toUpperCase() || '?';
  const hasSidebar = visibleTabs.length > 1;
  const canSeeWarnings = (currentUser.Vai_tro === UserRole.QUAN_LY || currentUser.Vai_tro === UserRole.KHO) && hasWarnings;

  const selectTab = (tabId: string) => {
    setSelectedRecipeDishId(null);
    setActiveTab(tabId);
    localStorage.setItem('giakhanh_activeTab', tabId);
  };

  const toggleSidebar = () => {
    setIsSidebarCollapsed(prev => {
      try { localStorage.setItem('giakhanh_sidebarCollapsed', prev ? '0' : '1'); } catch {}
      return !prev;
    });
  };

  // Serif, uppercase, letter-spaced nav label (editorial style)
  const navLabel = 'font-heading uppercase tracking-[0.14em] text-[12.5px] font-semibold';

  const brand = (compact: boolean) => (
    <div className={`flex items-center gap-2.5 ${compact ? 'justify-center' : ''}`} id="brand-crest">
      <GiaKhanhLogo size={compact ? 36 : 40} />
      {!compact && (
        <div className="leading-tight min-w-0">
          <h1 className="font-display text-[19px] font-semibold !text-[#EE3124]">Lẩu Nấm</h1>
          <p className="font-heading text-[10.5px] uppercase tracking-[0.3em] text-brand-gold font-semibold">Gia Khánh</p>
        </div>
      )}
    </div>
  );

  const warningButton = canSeeWarnings && (
    <button
      onClick={() => {
        playWarningSound();
        setIsWarningModalOpen(true);
      }}
      className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-red-50 text-[#EE3124] border border-red-200 hover:bg-red-100 cursor-pointer shrink-0"
      title={`Cảnh báo: ${warningMaterials.length} nguyên vật liệu thiếu hụt`}
    >
      <AlertTriangle size={16} />
      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EE3124] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">
        {warningMaterials.length}
      </span>
    </button>
  );

  const userChip = (compact: boolean) => (
    <div className={`flex items-center gap-2.5 min-w-0 ${compact ? 'justify-center' : ''}`} title={`${currentUser.Ho_ten} — ${currentUser.Vai_tro}`}>
      <span className="w-9 h-9 shrink-0 rounded-full bg-[#F6EEDD] border border-brand-gold/50 text-[#8A6420] font-heading text-sm font-semibold flex items-center justify-center">
        {userInitial}
      </span>
      {!compact && (
        <div className="leading-tight min-w-0">
          <p className="text-[13px] font-medium text-gray-900 truncate">{currentUser.Ho_ten}</p>
          <p className="text-[11px] text-gray-500 truncate">{currentUser.Vai_tro}</p>
        </div>
      )}
    </div>
  );

  const logoutButton = (
    <button
      id="btn-logout"
      onClick={handleLogoutClick}
      className="inline-flex items-center justify-center w-9 h-9 rounded-full text-gray-500 hover:text-[#EE3124] hover:bg-red-50 cursor-pointer shrink-0"
      title="Đăng xuất"
    >
      <LogOut size={16} />
    </button>
  );

  return (
    <div className="h-screen bg-brand-cream flex font-sans" id="app-cabinet">
      {/* SIDEBAR (desktop, roles with several sections) */}
      {hasSidebar && (
        <aside
          className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-gray-200 transition-[width] duration-200 ${isSidebarCollapsed ? 'w-[76px]' : 'w-[248px]'}`}
          id="main-sidebar"
        >
          <div className={`h-[68px] flex items-center border-b border-gray-150 ${isSidebarCollapsed ? 'justify-center px-2' : 'px-5'}`}>
            {brand(isSidebarCollapsed)}
          </div>

          <nav className="flex-1 overflow-y-auto hide-scrollbar px-3 py-4 flex flex-col gap-1" id="side-nav">
            {visibleTabs.map(tab => {
              const TabIcon = tab.icon;
              const isSelected = finalDefaultTab === tab.id && !selectedRecipeDishId;
              return (
                <button
                  key={tab.id}
                  onClick={() => selectTab(tab.id)}
                  title={isSidebarCollapsed ? tab.name : undefined}
                  className={`w-full flex items-center gap-3 h-11 rounded-full cursor-pointer whitespace-nowrap transition-colors ${navLabel} ${
                    isSidebarCollapsed ? 'justify-center px-0' : 'px-4'
                  } ${
                    isSelected
                      ? 'bg-[#EE3124] text-white shadow-md shadow-red-500/25'
                      : 'text-gray-700 hover:bg-[#FBF3E6] hover:text-[#EE3124]'
                  }`}
                >
                  <TabIcon size={17} className={`shrink-0 ${isSelected ? 'text-white' : 'text-brand-gold'}`} />
                  {!isSidebarCollapsed && <span className="truncate">{tab.short}</span>}
                </button>
              );
            })}
          </nav>

          <div className={`border-t border-gray-150 p-3 flex ${isSidebarCollapsed ? 'flex-col items-center gap-2' : 'items-center gap-2'}`}>
            <div className={isSidebarCollapsed ? '' : 'flex-1 min-w-0'}>{userChip(isSidebarCollapsed)}</div>
            {warningButton}
            {logoutButton}
          </div>
          <button
            onClick={toggleSidebar}
            className="h-9 border-t border-gray-150 text-gray-400 hover:text-gray-700 hover:bg-gray-50 flex items-center justify-center cursor-pointer"
            title={isSidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {isSidebarCollapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </aside>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* TOP BAR: always on small screens; on desktop only for single-section roles */}
        <header
          className={`${hasSidebar ? 'lg:hidden' : ''} shrink-0 bg-white border-b border-gray-200 px-3 md:px-5`}
          id="main-app-header"
        >
          <div className="h-[60px] flex items-center gap-3">
            {brand(false)}
            {!hasSidebar && visibleTabs[0] && (
              <span className={`hidden sm:inline-flex items-center gap-2 ml-3 pl-4 border-l border-gray-200 text-gray-700 ${navLabel}`}>
                {React.createElement(visibleTabs[0].icon, { size: 16, className: 'text-brand-gold' })}
                {visibleTabs[0].short}
              </span>
            )}
            <div className="ml-auto flex items-center gap-2">
              {warningButton}
              <div className="hidden sm:block">{userChip(false)}</div>
              {logoutButton}
            </div>
          </div>
          {hasSidebar && (
            <nav className="flex items-center gap-1 overflow-x-auto hide-scrollbar pb-2.5" id="top-nav">
              {visibleTabs.map(tab => {
                const TabIcon = tab.icon;
                const isSelected = finalDefaultTab === tab.id && !selectedRecipeDishId;
                return (
                  <button
                    key={tab.id}
                    onClick={() => selectTab(tab.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full whitespace-nowrap cursor-pointer ${navLabel} !text-[11.5px] ${
                      isSelected ? 'bg-[#EE3124] text-white shadow-md shadow-red-500/25' : 'text-gray-700 hover:bg-[#FBF3E6]'
                    }`}
                  >
                    <TabIcon size={14} className={isSelected ? 'text-white' : 'text-brand-gold'} />
                    {tab.short}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {/* WORKSPACE */}
        <main className="flex-1 overflow-y-auto px-3 md:px-5 py-3 md:py-4" id="active-rendition-panel">
          {selectedRecipeDishId ? (
            <RecipeView
              dishId={selectedRecipeDishId}
              onBack={() => setSelectedRecipeDishId(null)}
            />
          ) : (
            <>
              {finalDefaultTab === 'dashboard' && <DashboardView />}
              {finalDefaultTab === 'accounts' && <AccountView />}
              {finalDefaultTab === 'menu' && (
                <MenuView
                  onSelectRecipe={(dishId) => setSelectedRecipeDishId(dishId)}
                />
              )}
              {finalDefaultTab === 'categories' && <CategoryView />}
              {finalDefaultTab === 'calc' && <MaterialCalcView />}
              {finalDefaultTab === 'warehouse_mgmt' && <WarehouseView />}
              {finalDefaultTab === 'reception' && (isWaiter ? <WaiterDashboard /> : <ReceptionLayout />)}
              {finalDefaultTab === 'kitchen' && <KitchenKanban />}
            </>
          )}
        </main>
      </div>
      {toasts && removeToast && <ToastContainer toasts={toasts} onRemove={removeToast} />}

      {isWarningModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center pb-2 border-b border-gray-105">
              <h3 className="font-sans font-bold text-red-600 text-xs uppercase tracking-wide flex items-center space-x-1.5">
                <AlertTriangle className="text-[#EE3124] animate-bounce" size={16} />
                <span>CẢNH BÁO TỒN KHO THIẾU HỤT</span>
              </h3>
              <button 
                onClick={() => setIsWarningModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100 transition"
              >
                <X size={15} />
              </button>
            </div>
            
            <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
              {warningMaterials.map(m => (
                <div key={m.Ma_nvl} className="p-3 bg-red-50/50 border border-red-100 rounded-xl flex justify-between items-center">
                  <div>
                    <p className="font-bold text-xs text-gray-800">{m.Ten_nvl}</p>
                    <p className="text-[10px] text-gray-400 font-mono mt-0.5">Mã: {m.Ma_nvl} | ĐVT: {m.Don_vi_tinh}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-black text-[#EE3124]">{m.Ton_kho_hien_tai.toLocaleString()} / {m.Ton_kho_toi_thieu.toLocaleString()}</p>
                    <span className="text-[8px] font-bold uppercase tracking-wider text-red-500 bg-red-100/50 px-1.5 py-0.5 rounded-md mt-1 inline-block">
                      {m.Ton_kho_hien_tai === 0 ? 'Hết hàng' : 'Sắp hết'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 text-right">
              <button
                onClick={() => setIsWarningModalOpen(false)}
                className="px-5 py-2.5 bg-gray-150 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                ĐÓNG CỬA SỔ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
