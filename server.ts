import express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { db, hashPassword, verifyPassword, isLegacyHash, Employee, TableSession, DiningTable, Customer, Order, OrderDetail, Category, Dish, RawMaterial, ImportReceipt, ImportReceiptDetail, TableReservation, InventoryTransaction, SystemLog } from './db';
import { storeImage, isCloudinaryEnabled } from './cloudinary';

const CLOUDINARY_ERROR = 'Không tải được ảnh lên Cloudinary. Vui lòng thử lại.';

const app = express();
const PORT = process.env.PORT || 3001;

// Middlewares (ảnh món/chứng từ gửi dạng base64, giới hạn 5MB/ảnh ở phía giao diện)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// ================= AUTH HELPERS =================
// Token đăng nhập lưu trong bộ nhớ server: khởi động lại server thì nhân viên phải đăng nhập lại.
const ROLES = ['Lễ tân', 'Bếp', 'Phục vụ', 'Kho', 'Quản lý'] as const;
const authTokens = new Map<string, string>(); // token -> employee id

function publicEmployee(e: Employee) {
  const { password_hash, ...rest } = e;
  return rest;
}

function getAuthEmployee(req: express.Request): Employee | null {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  const empId = authTokens.get(token);
  if (!empId) return null;
  const emp = db.get('employees').find(e => e.id === empId);
  // Tài khoản bị khóa / bị xóa thì token hết hiệu lực ngay
  if (!emp || emp.status !== 'Hoạt động') {
    authTokens.delete(token);
    return null;
  }
  return emp;
}

// Yêu cầu đăng nhập; nếu truyền roles thì chỉ các vai trò đó (và Quản lý) được phép.
// Người thao tác ghi vào log luôn lấy từ token, không tin operatorId trong body.
function requireAuth(...roles: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const emp = getAuthEmployee(req);
    if (!emp) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.' });
    }
    if (roles.length > 0 && emp.role !== 'Quản lý' && !roles.includes(emp.role)) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    (req as any).user = emp;
    if (req.body && typeof req.body === 'object') {
      req.body.operatorId = emp.id;
      req.body.operatorName = emp.name;
      req.body.employeeId = emp.id;
      req.body.employeeName = emp.name;
    }
    next();
  };
}

const PHONE_REGEX = /^0[0-9]{9}$/;
const MAX_QTY_PER_DISH = 20;
// So sánh số thực có làm tròn (tránh 0.1 * 12 = 1.2000000000000002)
const roundQty = (n: number) => Math.round(n * 1e6) / 1e6;
const normalizeName = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
// Ngày theo giờ Việt Nam (UTC+7) của một mốc thời gian ISO, dạng YYYY-MM-DD
const vnDate = (iso: string) => {
  const t = new Date(iso).getTime();
  return isNaN(t) ? String(iso).split('T')[0] : new Date(t + 7 * 60 * 60 * 1000).toISOString().split('T')[0];
};

// Hủy món chưa nấu và chốt các món đã nấu khi phiên bàn kết thúc, để không còn món treo ở Bếp/Phục vụ.
function settleSessionItems(sessionId: string, reason: string) {
  const orders = db.get('orders');
  const sessionOrderIds = new Set(orders.filter(o => o.session_id === sessionId).map(o => o.id));
  if (sessionOrderIds.size === 0) return { cancelled: 0, served: 0 };

  const details = db.get('order_details');
  let cancelled = 0;
  let served = 0;
  details.forEach(od => {
    if (!sessionOrderIds.has(od.order_id)) return;
    if (od.item_status === 'Đang chờ') {
      od.item_status = 'Đã hủy';
      od.cancel_reason = reason;
      const o = orders.find(x => x.id === od.order_id);
      if (o) o.total_amount = Math.max(0, o.total_amount - od.price_at_time * od.quantity);
      cancelled++;
    } else if (od.item_status === 'Đang chế biến' || od.item_status === 'Đã hoàn thành') {
      od.item_status = 'Đã phục vụ';
      served++;
    }
  });
  if (cancelled + served > 0) {
    orders.forEach(o => {
      if (sessionOrderIds.has(o.id)) o.service_status = 'Đã phục vụ';
    });
    db.save('order_details', details);
    db.save('orders', orders);
  }
  return { cancelled, served };
}

// Simple Logging helper
function logAction(employeeId: string, employeeName: string, action: string, changedData: string) {
  const logs = db.get('system_logs');
  const newLog: SystemLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    employee_id: employeeId,
    employee_name: employeeName,
    action,
    created_at: new Date().toISOString(),
    changed_data: changedData
  };
  db.save('system_logs', [newLog, ...logs]);
}

// Helper to automatically close stale/overdue sessions from previous day or > 6 hours
function closeStaleSessions() {
  const sessions = db.get('table_sessions');
  const tables = db.get('dining_tables');
  let changed = false;
  let tablesChanged = false;

  const now = new Date();

  sessions.forEach(session => {
    if (session.status === 'active') {
      const startTime = new Date(session.start_time);
      if (isNaN(startTime.getTime())) return;

      const diffHours = (now.getTime() - startTime.getTime()) / (1000 * 60 * 60);

      // Check if it's older than 6 hours OR if it was created on a previous calendar day (Vietnam timezone local date)
      const isOver6Hours = diffHours >= 6;

      const sessionLocalDate = new Date(startTime.getTime() + 7 * 60 * 60 * 1000).toISOString().split('T')[0];
      const currentLocalDate = new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().split('T')[0];
      const isPreviousDay = sessionLocalDate !== currentLocalDate;

      if (isOver6Hours || isPreviousDay) {
        session.status = 'completed';
        session.end_time = now.toISOString();
        changed = true;
        settleSessionItems(session.id, 'Phiên bàn tự đóng do quá hạn');

        // Reset table status to 'trong'
        const tblIdx = tables.findIndex(t => t.id === session.table_id);
        if (tblIdx !== -1 && tables[tblIdx].status !== 'trong') {
          tables[tblIdx].status = 'trong';
          tablesChanged = true;
        }

        logAction(
          'system',
          'Hệ thống tự động',
          'Tự động đóng phiên quá hạn',
          `Phiên ${session.id} của bàn ${session.table_id} đã được đóng tự động do quá 6 tiếng hoặc quá ca.`
        );
      }
    }
  });

  if (changed) {
    db.save('table_sessions', sessions);
  }
  if (tablesChanged) {
    db.save('dining_tables', tables);
  }
}


// ================= AUTHENTICATION =================
app.post('/api/auth/login', (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!username || !password.trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
  }

  const employees = db.get('employees');
  const emp = employees.find(
    e => e.username.toLowerCase() === username.toLowerCase() && verifyPassword(password, e.password_hash)
  );

  if (emp) {
    if (emp.status === 'Ngừng hoạt động') {
      return res.status(403).json({ error: 'Tài khoản nhân viên này hiện đã bị khóa.' });
    }
    // Nâng cấp mật khẩu kiểu băm cũ sang scrypt
    if (isLegacyHash(emp.password_hash)) {
      emp.password_hash = hashPassword(password);
      db.save('employees', employees);
    }
    const token = crypto.randomBytes(32).toString('hex');
    authTokens.set(token, emp.id);
    logAction(emp.id, emp.name, 'Đăng nhập hệ thống', `Nhân viên đăng nhập với vai trò: ${emp.role}`);
    return res.json({ success: true, user: publicEmployee(emp), token });
  }

  return res.status(401).json({ error: 'Thông tin đăng nhập không chính xác.' });
});

// Thông tin tài khoản hiện tại theo token (vai trò/trạng thái luôn lấy từ server, không tin localStorage)
app.get('/api/auth/me', requireAuth(), (req, res) => {
  return res.json({ success: true, user: publicEmployee((req as any).user) });
});

// Danh sách tài khoản trải nghiệm nhanh trên màn đăng nhập: chỉ tài khoản đang hoạt động, không kèm mật khẩu
app.get('/api/auth/quick-accounts', (req, res) => {
  const list = db.get('employees')
    .filter(e => e.status === 'Hoạt động')
    .map(e => ({ id: e.id, username: e.username, name: e.name, role: e.role }));
  return res.json(list);
});

app.post('/api/auth/logout', (req, res) => {
  const emp = getAuthEmployee(req);
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) authTokens.delete(header.slice(7));
  if (emp) logAction(emp.id, emp.name, 'Đăng xuất hệ thống', 'Đăng xuất phiên làm việc');
  return res.json({ success: true });
});

// ================= EMPLOYEES CRUD =================
function validateEmployeeInput(body: any, employees: Employee[], editingId?: string): string | null {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return 'Họ và tên không hợp lệ (không được để trống hoặc chỉ gồm khoảng trắng).';
  if (body.role !== undefined && !ROLES.includes(body.role)) return 'Vai trò không hợp lệ.';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (phone && !PHONE_REGEX.test(phone)) return 'Số điện thoại không hợp lệ (gồm 10 chữ số, bắt đầu bằng 0).';
  if (body.status !== undefined && body.status !== 'Hoạt động' && body.status !== 'Ngừng hoạt động') return 'Trạng thái tài khoản không hợp lệ.';
  if (!editingId) {
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    if (!username || /\s/.test(username)) return 'Tên đăng nhập không hợp lệ (không được trống hoặc chứa khoảng trắng).';
    if (employees.some(e => e.username.toLowerCase() === username.toLowerCase())) {
      return `Tên đăng nhập "${username}" đã tồn tại.`;
    }
  }
  if (typeof body.password === 'string' && body.password !== '' && body.password.trim().length < 6) {
    return 'Mật khẩu phải có ít nhất 6 ký tự.';
  }
  return null;
}

app.get('/api/employees', requireAuth(), (req, res) => {
  return res.json(db.get('employees').map(publicEmployee));
});

app.post('/api/employees', requireAuth('Quản lý'), (req, res) => {
  const { password, role, operatorId, operatorName } = req.body;
  if (!password || !role) {
    return res.status(400).json({ error: 'Vui lòng điền đầy đủ thông tin nhân viên.' });
  }

  const employees = db.get('employees');
  const err = validateEmployeeInput(req.body, employees);
  if (err) return res.status(400).json({ error: err });

  const maxEmpId = employees.reduce((max: number, e: any) => {
    const num = parseInt(e.id.replace('mv', ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 0);
  const username = req.body.username.trim();
  const newEmp: Employee = {
    id: `mv${(maxEmpId + 1).toString().padStart(3, '0')}`,
    username,
    password_hash: hashPassword(password),
    role,
    name: req.body.name.trim(),
    status: req.body.status === 'Ngừng hoạt động' ? 'Ngừng hoạt động' : 'Hoạt động',
    phone: (req.body.phone || '').trim()
  };

  db.save('employees', [...employees, newEmp]);
  logAction(operatorId, operatorName, 'Thêm nhân viên', `Tạo tài khoản ${username} - vai trò ${role} - trạng thái ${newEmp.status}`);
  return res.json({ success: true, user: publicEmployee(newEmp) });
});

app.put('/api/employees/:id', requireAuth('Quản lý'), (req, res) => {
  const { id } = req.params;
  const { role, status, password, operatorId, operatorName } = req.body;

  const employees = db.get('employees');
  const empIdx = employees.findIndex(e => e.id === id);
  if (empIdx === -1) return res.status(404).json({ error: 'Không tìm thấy nhân viên.' });

  const err = validateEmployeeInput({ ...req.body, name: req.body.name ?? employees[empIdx].name }, employees, id);
  if (err) return res.status(400).json({ error: err });

  // Không cho tự khóa hoặc tự đổi vai trò của chính tài khoản đang đăng nhập
  if (id === operatorId) {
    if (status && status !== 'Hoạt động') {
      return res.status(400).json({ error: 'Bạn không thể tự khóa tài khoản đang đăng nhập.' });
    }
    if (role && role !== employees[empIdx].role) {
      return res.status(400).json({ error: 'Bạn không thể tự đổi vai trò của tài khoản đang đăng nhập.' });
    }
  }

  const passwordChanged = typeof password === 'string' && password !== '';
  employees[empIdx] = {
    ...employees[empIdx],
    role: role || employees[empIdx].role,
    name: typeof req.body.name === 'string' ? req.body.name.trim() : employees[empIdx].name,
    phone: typeof req.body.phone === 'string' ? req.body.phone.trim() : employees[empIdx].phone,
    status: status || employees[empIdx].status,
    password_hash: passwordChanged ? hashPassword(password) : employees[empIdx].password_hash
  };

  db.save('employees', employees);
  logAction(operatorId, operatorName, 'Cập nhật nhân viên', `Sửa đổi tài khoản ${employees[empIdx].name} (${id})${passwordChanged ? ' - đặt lại mật khẩu' : ''}`);
  return res.json({ success: true, user: publicEmployee(employees[empIdx]) });
});

app.delete('/api/employees/:id', requireAuth('Quản lý'), (req, res) => {
  const { id } = req.params;
  const { operatorId, operatorName } = req.body;

  if (id === operatorId) {
    return res.status(400).json({ error: 'Bạn không thể tự khóa tài khoản đang đăng nhập.' });
  }

  const employees = db.get('employees');
  const empIdx = employees.findIndex(e => e.id === id);
  if (empIdx === -1) return res.status(404).json({ error: 'Không tìm thấy nhân viên.' });

  // Soft lock account
  employees[empIdx].status = 'Ngừng hoạt động';
  db.save('employees', employees);

  logAction(operatorId, operatorName, 'Vô hiệu hóa nhân viên', `Khóa tài khoản nhân viên ${id}`);
  return res.json({ success: true, user: publicEmployee(employees[empIdx]) });
});

// ================= DINING TABLES =================
app.get('/api/tables', (req, res) => {
  closeStaleSessions();
  return res.json(db.get('dining_tables'));
});

app.post('/api/tables/:id/status', requireAuth('Lễ tân'), (req, res) => {
  const { id } = req.params;
  const { status, operatorId, operatorName } = req.body;

  const tables = db.get('dining_tables');
  const tblIdx = tables.findIndex(t => t.id === id);
  if (tblIdx === -1) return res.status(404).json({ error: 'Không tìm thấy bàn ăn.' });

  const oldStatus = tables[tblIdx].status;
  tables[tblIdx].status = status;
  db.save('dining_tables', tables);

  logAction(operatorId || 'system', operatorName || 'Lễ tân', 'Điều hành sơ đồ bàn', `Thay đổi trạng thái bàn ${id} từ "${oldStatus}" sang "${status}"`);
  return res.json({ success: true, table: tables[tblIdx] });
});

app.post('/api/tables/:id/activate', requireAuth('Lễ tân'), (req, res) => {
  const { id } = req.params;
  const { operatorId, operatorName } = req.body;

  const tables = db.get('dining_tables');
  const tblIdx = tables.findIndex(t => t.id === id);
  if (tblIdx === -1) return res.status(404).json({ error: 'Không tìm thấy bàn ăn.' });

  if (tables[tblIdx].status !== 'trong') {
    return res.status(400).json({ error: 'Bàn ăn không ở trạng thái trống để kích hoạt chuẩn bị.' });
  }

  tables[tblIdx].status = 'chuan_bi';
  db.save('dining_tables', tables);

  logAction(operatorId || 'system', operatorName || 'Nhân viên', 'Kích hoạt bàn', `Bàn ${id} chuyển sang "Đang chuẩn bị"`);
  return res.json({ success: true, table: tables[tblIdx] });
});

app.post('/api/tables/:id/deactivate', requireAuth('Lễ tân'), (req, res) => {
  const { id } = req.params;
  const { operatorId, operatorName } = req.body;

  const tables = db.get('dining_tables');
  const tblIdx = tables.findIndex(t => t.id === id);
  if (tblIdx === -1) return res.status(404).json({ error: 'Không tìm thấy bàn ăn.' });

  tables[tblIdx].status = 'trong';
  db.save('dining_tables', tables);

  logAction(operatorId || 'system', operatorName || 'Nhân viên', 'Hủy kích hoạt bàn', `Bàn ${id} chuyển về "Trống"`);
  return res.json({ success: true, table: tables[tblIdx] });
});

// ================= TABLE SESSIONS =================
app.get('/api/sessions', (req, res) => {
  closeStaleSessions();
  const sessions = db.get('table_sessions');
  if (getAuthEmployee(req)) return res.json(sessions);
  // Trang khách (chưa đăng nhập) không được thấy SĐT / mã chia sẻ của các bàn
  return res.json(sessions.map(({ customer_phone, customer_id, customer_name, share_code, ...rest }) => ({
    ...rest,
    customer_id: null,
    share_code: ''
  })));
});

// Khách xác thực SĐT của phiên bàn đang mở (kiểm tra ở server, không lộ SĐT ra trình duyệt)
function findActiveSessionForGuest(rawTableId: any, rawPhone: any): { session?: TableSession; error?: string } {
  const tableId = typeof rawTableId === 'string' ? rawTableId.trim().toUpperCase() : '';
  const phone = typeof rawPhone === 'string' ? rawPhone.replace(/\D/g, '') : '';
  if (!tableId) return { error: 'Thiếu thông tin bàn ăn.' };
  const session = db.get('table_sessions')
    .filter(s => s.table_id === tableId && s.status === 'active')
    .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())[0];
  if (!session) return { error: `Không tìm thấy phiên đặt bàn đang hoạt động cho Bàn ${tableId}` };
  if (phone.length !== 10) return { error: 'Số điện thoại phải gồm 10 chữ số.' };
  const linkedPhone = db.get('customers').find(c => c.id === session.customer_id)?.phone || '';
  const savedPhone = (session.customer_phone || linkedPhone || '').replace(/\D/g, '');
  if (savedPhone && savedPhone !== phone) {
    return { error: `Số điện thoại không đúng với SĐT đã đăng ký cho bàn ${tableId}.` };
  }
  return { session };
}

app.post('/api/customer/verify', (req, res) => {
  closeStaleSessions();
  const { session, error } = findActiveSessionForGuest(req.body.tableId, req.body.phone);
  if (!session) return res.status(400).json({ error });
  return res.json({ success: true, sessionId: session.id, tableId: session.table_id, shareCode: session.share_code, guestsCount: session.guests_count });
});

app.post(['/api/sessions', '/api/sessions/start'], requireAuth('Lễ tân'), (req, res) => {
  const { tableId: rawTableId, phone, guestsCount, existingCode, customerName } = req.body;
  const createdBy = req.body.operatorId;
  const tableId = typeof rawTableId === 'string' ? rawTableId.trim().toUpperCase() : '';
  if (!tableId || !phone) {
    return res.status(400).json({ error: 'Thiếu thông tin số bàn hoặc số điện thoại.' });
  }
  // Validate phone number: must be exactly 10 digits
  const trimmedPhone = phone.trim();
  const phoneRegex = /^[0-9]{10}$/;
  if (!phoneRegex.test(trimmedPhone)) {
    return res.status(400).json({ error: 'Số điện thoại phải gồm 10 chữ số.' });
  }

  const tables = db.get('dining_tables');
  const tblIdx = tables.findIndex(t => t.id === tableId);
  if (tblIdx !== -1 && tables[tblIdx].status === 'dang_don') {
    return res.status(400).json({ error: `Bàn ${tableId} đang dọn. Vui lòng bấm "Dọn xong · trả bàn trống" trước khi mở bàn.` });
  }
  let sessions = db.get('table_sessions');
  const activeSess = sessions.find(s => s.table_id === tableId && s.status === 'active');
  if (activeSess) {
    // If table is genuinely occupied, keep existing session; otherwise close orphaned session so new phone takes effect
    if (tblIdx !== -1 && tables[tblIdx].status === 'co_khach') {
      return res.json({ success: true, shareCode: activeSess.share_code, sessionId: activeSess.id });
    }
    sessions = sessions.map(s =>
      s.table_id === tableId && s.status === 'active'
        ? { ...s, status: 'completed' as const, end_time: new Date().toISOString() }
        : s
    );
  }

  // Find or register customer
  const customers = db.get('customers');
  let cust = customers.find(c => c.phone.trim() === trimmedPhone);
  if (!cust) {
    cust = { id: `cust_${Date.now()}`, phone: trimmedPhone };
    db.save('customers', [...customers, cust]);
  }

  const generatedCode = existingCode || Math.random().toString(36).substring(2, 6).toUpperCase();
  const sessionId = `s_${tableId}_${Date.now().toString().slice(-4)}`;
  const displayCustomerName = customerName && customerName.trim() ? customerName.trim() : 'Khách vãng lai';

  const newSession: TableSession = {
    id: sessionId,
    table_id: tableId,
    customer_id: cust.id,
    customer_phone: trimmedPhone,
    start_time: new Date().toISOString(),
    end_time: null,
    share_code: generatedCode,
    status: 'active',
    guests_count: guestsCount ? Number(guestsCount) : 4,
    customer_name: displayCustomerName,
    created_by: createdBy || null
  };

  db.save('table_sessions', [newSession, ...sessions]);

  // Update table status to co_khach
  if (tblIdx !== -1) {
    tables[tblIdx].status = 'co_khach';
    db.save('dining_tables', tables);
  }

  logAction(
    createdBy || 'guest',
    createdBy ? 'Nhân viên lễ tân' : 'Khách hàng',
    'Mở phiên đặt bàn',
    `Kích hoạt bàn ${tableId} cho ${displayCustomerName} cùng SĐT ${trimmedPhone} - Khách ngồi: ${newSession.guests_count} - Mã: ${generatedCode}`
  );

  return res.json({ success: true, shareCode: generatedCode, sessionId });
});


// ================= QR ORDER =================
app.get('/qr-order', (req, res) => {
  const tableId = req.query.table as string;
  if (!tableId) {
    return res.redirect('/customer');
  }
  return res.redirect(`/customer?table=${tableId}`);
});

app.post('/api/sessions/:id/pay', requireAuth('Lễ tân'), (req, res) => {
  const { id } = req.params;
  const { operatorId, operatorName } = req.body;

  const sessions = db.get('table_sessions');
  const sessIdx = sessions.findIndex(s => s.id === id && s.status === 'active');
  if (sessIdx === -1) return res.status(404).json({ error: 'Không tìm thấy phiên bàn ăn đang hoạt động.' });

  const session = sessions[sessIdx];
  session.status = 'completed';
  session.end_time = new Date().toISOString();
  db.save('table_sessions', sessions);

  // Món chưa bếp nhận -> hủy (không tính tiền); món đang nấu/đã nấu -> chốt đã phục vụ
  const settled = settleSessionItems(id, 'Hủy do kết thúc phiên bàn');
  if (settled.cancelled + settled.served > 0) {
    logAction(operatorId, operatorName, 'Xử lý món khi kết thúc phiên', `Phiên ${id}: hủy ${settled.cancelled} món chưa nấu, chốt ${settled.served} món đã nấu.`);
  }

  // Khách về -> bàn chuyển sang "Đang dọn"; Lễ tân bấm "Dọn xong" mới trả về Trống
  const tables = db.get('dining_tables');
  const tblIdx = tables.findIndex(t => t.id === session.table_id);
  if (tblIdx !== -1) {
    tables[tblIdx].status = 'dang_don';
    db.save('dining_tables', tables);
  }

  logAction(operatorId || 'system', operatorName || 'Lễ tân', 'Thanh toán & Đóng phiên', `Hoàn tất phiên ${id} cho bàn ${session.table_id}. Bàn chuyển sang trạng thái Đang dọn.`);
  return res.json({ success: true });
});

// ================= CATEGORIES & DISHES =================
app.get('/api/categories', (req, res) => {
  return res.json(db.get('categories'));
});

function validateCategoryInput(body: any, categories: Category[], editingId?: string): string | null {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return 'Tên danh mục không hợp lệ (không được để trống hoặc chỉ gồm khoảng trắng).';
  if (categories.some(c => c.id !== editingId && normalizeName(c.name) === normalizeName(name))) {
    return `Tên danh mục "${name}" đã tồn tại.`;
  }
  const order = Number(body.sort_order);
  if (body.sort_order !== undefined && body.sort_order !== '' && (!Number.isInteger(order) || order < 1)) {
    return 'Thứ tự hiển thị phải là số nguyên lớn hơn 0.';
  }
  if (body.status !== undefined && body.status !== 'Hiển thị' && body.status !== 'Ẩn') return 'Trạng thái danh mục không hợp lệ.';
  return null;
}

// Nếu thứ tự hiển thị đã có danh mục khác dùng thì dời các danh mục từ vị trí đó xuống 1 bậc
function shiftCategoryOrders(categories: Category[], order: number, exceptId: string): string[] {
  if (!categories.some(c => c.id !== exceptId && c.sort_order === order)) return [];
  const shifted: string[] = [];
  categories
    .filter(c => c.id !== exceptId && c.sort_order >= order)
    .sort((a, b) => a.sort_order - b.sort_order)
    .reduce((next, c) => {
      if (c.sort_order <= next) {
        c.sort_order = next + 1;
        shifted.push(c.name);
        return c.sort_order;
      }
      return next;
    }, order);
  return shifted;
}

app.post('/api/categories', requireAuth('Quản lý'), (req, res) => {
  const { sort_order, status, operatorId, operatorName } = req.body;
  const categories = db.get('categories');
  const err = validateCategoryInput(req.body, categories);
  if (err) return res.status(400).json({ error: err });

  const name = req.body.name.trim();
  const maxIdNum = categories.reduce((max: number, c: any) => {
    const num = parseInt(c.id.replace('dm', ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 0);
  const maxOrder = categories.reduce((m, c) => Math.max(m, c.sort_order), 0);
  const newCat: Category = {
    id: `dm${(maxIdNum + 1).toString().padStart(2, '0')}`,
    name,
    sort_order: sort_order ? Number(sort_order) : maxOrder + 1,
    status: status || 'Hiển thị'
  };

  const shifted = shiftCategoryOrders(categories, newCat.sort_order, newCat.id);
  db.save('categories', [...categories, newCat]);
  logAction(operatorId, operatorName, 'Thêm danh mục', `Tạo danh mục "${name}"`);
  return res.json({
    success: true,
    category: newCat,
    notice: shifted.length ? `Thứ tự ${newCat.sort_order} đã có danh mục khác, hệ thống đã dời: ${shifted.join(', ')}.` : undefined
  });
});

app.put('/api/categories/:id', requireAuth('Quản lý'), (req, res) => {
  const { id } = req.params;
  const { sort_order, status, operatorId, operatorName } = req.body;

  const categories = db.get('categories');
  const catIdx = categories.findIndex(c => c.id === id);
  if (catIdx === -1) return res.status(404).json({ error: 'Không tìm thấy danh mục.' });

  const err = validateCategoryInput(req.body, categories, id);
  if (err) return res.status(400).json({ error: err });

  const name = req.body.name.trim();
  const newOrder = sort_order !== undefined && sort_order !== '' ? Number(sort_order) : categories[catIdx].sort_order;
  categories[catIdx] = { ...categories[catIdx], name, sort_order: newOrder, status: status || categories[catIdx].status };
  const shifted = shiftCategoryOrders(categories, newOrder, id);
  db.save('categories', categories);

  logAction(operatorId, operatorName, 'Cập nhật danh mục', `Sửa thông tin danh mục "${name}"`);
  return res.json({
    success: true,
    category: categories[catIdx],
    notice: shifted.length ? `Thứ tự ${newOrder} đã có danh mục khác, hệ thống đã dời: ${shifted.join(', ')}.` : undefined
  });
});

app.delete('/api/categories/:id', requireAuth('Quản lý'), (req, res) => {
  const { id } = req.params;
  const { operatorId, operatorName } = req.body;
  const categories = db.get('categories');
  const cat = categories.find(c => c.id === id);
  if (!cat) return res.status(404).json({ error: 'Không tìm thấy danh mục.' });

  const dishCount = db.get('dishes').filter(d => d.category_id === id).length;
  if (dishCount > 0) {
    return res.status(400).json({ error: `Không thể xóa danh mục "${cat.name}" vì còn ${dishCount} món thuộc danh mục này. Hãy chuyển món sang danh mục khác hoặc chọn "Tạm ẩn".` });
  }

  db.save('categories', categories.filter(c => c.id !== id));
  logAction(operatorId, operatorName, 'Xóa danh mục', `Xóa danh mục "${cat.name}" (${id})`);
  return res.json({ success: true });
});

app.get('/api/dishes', (req, res) => {
  return res.json(db.get('dishes'));
});

const DISH_STATUSES = ['Còn phục vụ', 'Hết món', 'Ngừng phục vụ'];
const BR08_ERROR = 'Món ăn phải được khai báo ít nhất một nguyên liệu định lượng trước khi hoạt động! (BR08)';

function validateDishInput(body: any): string | null {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return 'Tên món ăn không được để trống.';
  const price = Number(body.price);
  if (body.price === undefined || body.price === null || body.price === '' || Number.isNaN(price)) return 'Vui lòng nhập đơn giá món ăn.';
  if (price < 0) return 'Đơn giá món ăn không được là số âm (BR09).';
  if (!body.category_id || !db.get('categories').some(c => c.id === body.category_id)) return 'Vui lòng chọn danh mục hợp lệ.';
  if (body.status !== undefined && !DISH_STATUSES.includes(body.status)) return 'Trạng thái món ăn không hợp lệ.';
  const img = body.image_url;
  if (img && typeof img === 'string' && img.startsWith('data:') && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(img)) {
    return 'Ảnh món ăn phải là file ảnh (PNG, JPG, WEBP, GIF).';
  }
  return null;
}

app.post('/api/dishes', requireAuth('Quản lý'), async (req, res) => {
  const { category_id, price, description, operatorId, operatorName } = req.body;
  const err = validateDishInput(req.body);
  if (err) return res.status(400).json({ error: err });
  let image_url: any;
  try {
    image_url = await storeImage(req.body.image_url, 'mon-an');
  } catch (e: any) {
    console.error('[Cloudinary] ảnh món:', e?.message);
    return res.status(502).json({ error: CLOUDINARY_ERROR });
  }

  const name = req.body.name.trim();
  const dishes = db.get('dishes');
  const maxDishId = dishes.reduce((max: number, d: any) => {
    const num = parseInt(d.id.replace('m', ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 0);
  // BR08: món mới chưa có định lượng nên chưa được bán; lưu ở trạng thái "Hết món"
  let status = req.body.status || 'Hết món';
  let notice: string | undefined;
  if (status === 'Còn phục vụ') {
    status = 'Hết món';
    notice = 'Món chưa có định lượng nguyên liệu nên được lưu ở trạng thái "Hết món". Hãy khai báo định lượng rồi chuyển sang "Còn phục vụ" (BR08).';
  }
  const newDish: Dish = {
    id: `m${(maxDishId + 1).toString().padStart(2, '0')}`,
    category_id,
    name,
    price: Number(price),
    description: description || '',
    image_url: image_url || 'https://images.unsplash.com/photo-1547928500-4722f55cc829?w=600',
    status
  };

  db.save('dishes', [...dishes, newDish]);
  logAction(operatorId, operatorName, 'Khai báo món ăn', `Tạo món mới "${name}" giá ${newDish.price.toLocaleString('vi-VN')}đ`);
  return res.json({ success: true, dish: newDish, notice });
});

app.put('/api/dishes/:id', requireAuth('Quản lý'), async (req, res) => {
  const { id } = req.params;
  const { category_id, price, description, status, operatorId, operatorName } = req.body;

  const err = validateDishInput(req.body);
  if (err) return res.status(400).json({ error: err });

  if (db.get('dishes').findIndex(d => d.id === id) === -1) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

  // BR08: chỉ kiểm tra khi CHUYỂN sang "Còn phục vụ" (đổi ảnh/tên của món đang bán không bị chặn)
  const current = db.get('dishes').find(d => d.id === id)!;
  if (status === 'Còn phục vụ' && current.status !== 'Còn phục vụ') {
    const recipes = db.get('recipe_items').filter(r => r.dish_id === id);
    if (recipes.length === 0) {
      return res.status(400).json({ error: BR08_ERROR });
    }
  }

  let image_url: any;
  try {
    image_url = await storeImage(req.body.image_url, 'mon-an');
  } catch (e: any) {
    console.error('[Cloudinary] ảnh món:', e?.message);
    return res.status(502).json({ error: CLOUDINARY_ERROR });
  }

  // đọc lại sau khi chờ tải ảnh để không ghi đè thay đổi khác vừa xảy ra
  const dishes = db.get('dishes');
  const dishIdx = dishes.findIndex(d => d.id === id);
  if (dishIdx === -1) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

  const name = req.body.name.trim();
  dishes[dishIdx] = {
    id,
    category_id,
    name,
    price: Number(price),
    description: description || '',
    image_url: image_url || dishes[dishIdx].image_url,
    status: status || dishes[dishIdx].status
  };
  db.save('dishes', dishes);

  logAction(operatorId, operatorName, 'Cập nhật món ăn', `Sửa thông tin món "${name}"`);
  return res.json({ success: true, dish: dishes[dishIdx] });
});

app.delete('/api/dishes/:id', requireAuth('Quản lý'), (req, res) => {
  const { id } = req.params;
  const { operatorId, operatorName } = req.body;

  // BR09: Cannot delete, change status to Ngừng phục vụ instead!
  const dishes = db.get('dishes');
  const dishIdx = dishes.findIndex(d => d.id === id);
  if (dishIdx === -1) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

  dishes[dishIdx].status = 'Ngừng phục vụ';
  db.save('dishes', dishes);

  logAction(operatorId || 'system', operatorName || 'Quản lý', 'Ngưng phục vụ món', `Ngừng phục vụ món ${id} (${dishes[dishIdx].name}) (BR09)`);
  return res.json({ success: true, dish: dishes[dishIdx] });
});

app.get('/api/recipes', (req, res) => {
  return res.json(db.get('recipe_items'));
});

app.put('/api/recipes/:dishId', requireAuth('Quản lý'), (req, res) => {
  const { dishId } = req.params;
  const { operatorId, operatorName } = req.body;
  const recipeItems: any[] = Array.isArray(req.body.recipeItems) ? req.body.recipeItems : [];

  const dish = db.get('dishes').find(d => d.id === dishId);
  if (!dish) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

  // BR08: món đang bán không được để công thức rỗng
  if (recipeItems.length === 0 && dish.status === 'Còn phục vụ') {
    return res.status(400).json({ error: `Món "${dish.name}" đang "Còn phục vụ" nên phải có ít nhất một nguyên liệu định lượng (BR08). Hãy chuyển món sang "Hết món"/"Ngừng phục vụ" trước khi xóa hết định lượng.` });
  }

  const materials = db.get('raw_materials');
  const seen = new Set<string>();
  for (const it of recipeItems) {
    const mat = materials.find(m => m.id === it.material_id);
    if (!mat) return res.status(400).json({ error: `Nguyên liệu ${it.material_id} không tồn tại.` });
    if (mat.status === 'Ngừng hoạt động') return res.status(400).json({ error: `Nguyên liệu "${mat.name}" đã ngừng sử dụng, không thể đưa vào định lượng.` });
    if (seen.has(mat.id)) return res.status(400).json({ error: `Nguyên liệu "${mat.name}" bị khai báo trùng.` });
    seen.add(mat.id);
    const q = Number(it.quantity);
    if (!Number.isFinite(q) || q <= 0) return res.status(400).json({ error: 'Lỗi: Số lượng định mức phải lớn hơn 0.' });
  }

  const recipes = db.get('recipe_items');
  const filtered = recipes.filter(r => r.dish_id !== dishId);
  const cleanItems = recipeItems.map(it => ({ dish_id: dishId, material_id: it.material_id, quantity: Number(it.quantity), unit: it.unit }));

  db.save('recipe_items', [...filtered, ...cleanItems]);
  logAction(operatorId, operatorName, 'Cập nhật định lượng', `Chỉnh sửa công thức định lượng nguyên vật liệu cho món ${dishId}`);
  return res.json({ success: true });
});

// ================= ORDERS & DETAILS =================
// Toàn bộ đơn của mọi bàn: chỉ nhân viên đã đăng nhập
app.get('/api/orders', requireAuth(), (req, res) => {
  return res.json(db.get('orders'));
});

app.get('/api/order-details', requireAuth(), (req, res) => {
  return res.json(db.get('order_details'));
});

// Khách chỉ xem được đơn của phiên bàn mình (xác thực bằng SĐT của phiên)
app.post('/api/customer/orders', (req, res) => {
  const { session, error } = findActiveSessionForGuest(req.body.tableId, req.body.phone);
  if (!session) return res.status(403).json({ error });
  const orders = db.get('orders').filter(o => o.session_id === session.id);
  const orderIds = new Set(orders.map(o => o.id));
  const details = db.get('order_details').filter(od => orderIds.has(od.order_id));
  return res.json({ success: true, sessionId: session.id, orders, details });
});

app.post('/api/orders', (req, res) => {
  const { cartItems } = req.body; // cartItems: { dishId: string, quantity: number, notes: string }[]
  const tableId = typeof req.body.tableId === 'string' ? req.body.tableId.trim().toUpperCase() : '';
  if (!tableId || !Array.isArray(cartItems) || cartItems.length === 0) {
    return res.status(400).json({ error: 'Thiếu thông tin bàn ăn hoặc giỏ hàng.' });
  }

  // Khách phải xác thực đúng SĐT của phiên bàn; nhân viên đã đăng nhập thì đặt hộ được
  const staff = getAuthEmployee(req);
  let activeSession: TableSession | undefined;
  if (staff) {
    activeSession = db.get('table_sessions').find(s => s.table_id === tableId && s.status === 'active');
    if (!activeSession) {
      return res.status(400).json({ error: `Không tìm thấy phiên đặt bàn đang hoạt động cho Bàn ${tableId}` });
    }
  } else {
    if (!req.body.phone) {
      return res.status(401).json({ error: 'Vui lòng xác thực số điện thoại của bàn trước khi đặt món.' });
    }
    const found = findActiveSessionForGuest(tableId, req.body.phone);
    if (!found.session) return res.status(found.error?.startsWith('Không tìm thấy') ? 400 : 403).json({ error: found.error });
    activeSession = found.session;
  }

  // Confirm items are not Out of Stock / Disabled, and quantities are sane
  const dishes = db.get('dishes');
  for (const item of cartItems) {
    const dish = dishes.find(d => d.id === item.dishId);
    if (!dish || dish.status !== 'Còn phục vụ') {
      return res.status(400).json({ error: `Món "${dish ? dish.name : item.dishId}" hiện đã hết món hoặc ngừng phục vụ.` });
    }
    const q = Number(item.quantity);
    if (!Number.isInteger(q) || q < 1) {
      return res.status(400).json({ error: `Số lượng món "${dish.name}" không hợp lệ.` });
    }
    if (q > MAX_QTY_PER_DISH) {
      return res.status(400).json({ error: `Mỗi lần gọi tối đa ${MAX_QTY_PER_DISH} phần cho một món ("${dish.name}"). Vui lòng liên hệ nhân viên nếu cần nhiều hơn.` });
    }
  }

  const orderId = `o_${tableId}_${Date.now().toString().slice(-4)}`;
  let totalComputed = 0;

  const orderDetails = db.get('order_details');
  const newDetails: OrderDetail[] = cartItems.map((item: any, index: number) => {
    const dish = dishes.find(d => d.id === item.dishId)!;
    totalComputed += dish.price * item.quantity;
    return {
      id: `od_${Date.now()}_${index}`,
      order_id: orderId,
      dish_id: item.dishId,
      quantity: Number(item.quantity),
      price_at_time: dish.price,
      item_status: 'Đang chờ',
      notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 255) : '',
      ordered_at: new Date().toISOString()
    };
  });

  const newOrder: Order = {
    id: orderId,
    session_id: activeSession.id,
    created_at: new Date().toISOString(),
    service_status: 'Đang chuẩn bị',
    total_amount: totalComputed
  };

  db.save('orders', [newOrder, ...db.get('orders')]);
  db.save('order_details', [...newDetails, ...orderDetails]);

  logAction(staff ? staff.id : 'guest', staff ? staff.name : 'Khách hàng', 'Đặt món ăn', `Khách bàn ${tableId} gửi đơn ${orderId} gồm ${cartItems.length} món. Tạm tính ${totalComputed.toLocaleString()}đ`);

  return res.json({ success: true, orderId });
});

app.put('/api/order-details/:id/status', requireAuth('Bếp', 'Phục vụ'), (req, res) => {
  const { id } = req.params;
  const { status, operatorId, operatorName } = req.body;
  const role = (req as any).user.role;

  const orderDetails = db.get('order_details');
  const detailIdx = orderDetails.findIndex(od => od.id === id);
  if (detailIdx === -1) return res.status(404).json({ error: 'Không tìm thấy chi tiết đơn hàng.' });

  const item = orderDetails[detailIdx];
  const oldStatus = item.item_status;

  // BR10: One-way status progression: Đang chờ -> Đang chế biến -> Đã hoàn thành -> Đã phục vụ
  const statusHierarchy = ['Đang chờ', 'Đang chế biến', 'Đã hoàn thành', 'Đã phục vụ'];
  const currentIndex = statusHierarchy.indexOf(oldStatus);
  const nextIndex = statusHierarchy.indexOf(status);

  if (nextIndex === -1 || currentIndex === -1) {
    return res.status(400).json({ error: `Không thể chuyển món từ "${oldStatus}" sang "${status}".` });
  }
  if (nextIndex <= currentIndex) {
    return res.status(400).json({
      error: `Quá trình chế biến chỉ di chuyển một chiều (BR10). Không thể cập nhật ngược từ "${oldStatus}" về "${status}".`
    });
  }
  // Không được nhảy bước: mọi món phải qua "Đang chế biến" (trừ kho) rồi mới hoàn thành / phục vụ
  if (nextIndex !== currentIndex + 1) {
    return res.status(400).json({
      error: `Không thể chuyển thẳng từ "${oldStatus}" sang "${status}". Món phải lần lượt qua: ${statusHierarchy.slice(currentIndex, nextIndex + 1).join(' → ')} (BR10).`
    });
  }
  // Bếp lo các bước chế biến, Phục vụ lo bước lên món
  if (role === 'Bếp' && status === 'Đã phục vụ') {
    return res.status(403).json({ error: 'Bước "Đã phục vụ" do bộ phận Phục vụ xác nhận.' });
  }
  if (role === 'Phục vụ' && status !== 'Đã phục vụ') {
    return res.status(403).json({ error: 'Bộ phận Phục vụ chỉ xác nhận bước lên món.' });
  }

  // BR11 / Deduct inventory automatically on transitioning into "Đang chế biến"
  if (oldStatus === 'Đang chờ' && status === 'Đang chế biến') {
    const recipes = db.get('recipe_items').filter(r => r.dish_id === item.dish_id);
    const materials = db.get('raw_materials');
    const transactions = db.get('inventory_transactions');
    const insufficient: string[] = [];

    // BR08: món chưa khai báo định lượng thì không nhận nấu được (không trừ kho được)
    if (recipes.length === 0) {
      const dishes = db.get('dishes');
      const dIdx = dishes.findIndex(d => d.id === item.dish_id);
      const dishName = dishes[dIdx]?.name || item.dish_id;
      if (dIdx !== -1 && dishes[dIdx].status === 'Còn phục vụ') {
        dishes[dIdx].status = 'Hết món';
        db.save('dishes', dishes);
      }
      logAction(operatorId, operatorName, 'Món chưa có định lượng', `Bếp không nhận nấu được món "${dishName}" vì chưa khai báo định lượng nguyên liệu`);
      return res.status(400).json({
        error: `Món "${dishName}" chưa được khai báo định lượng nguyên liệu nên không thể nhận nấu và trừ kho (BR08). Hệ thống đã chuyển món sang HẾT MÓN; vui lòng báo Quản lý khai báo định lượng.`
      });
    }

    // Pre-check stock levels
    recipes.forEach(recipe => {
      const mat = materials.find(m => m.id === recipe.material_id);
      if (!mat) return;
      const totalNeeded = roundQty(recipe.quantity * item.quantity);
      if (roundQty(mat.stock_current) < totalNeeded) {
        insufficient.push(`${mat.name} (Thiếu ${roundQty(totalNeeded - mat.stock_current).toLocaleString('vi-VN')}${mat.unit})`);
      }
    });

    if (insufficient.length > 0) {
      // Set dish status to Out of Stock
      const dishes = db.get('dishes');
      const dIdx = dishes.findIndex(d => d.id === item.dish_id);
      if (dIdx !== -1) {
        dishes[dIdx].status = 'Hết món';
        db.save('dishes', dishes);
      }

      logAction(operatorId || 'system', operatorName || 'Bếp', 'Thiếu hụt nguyên liệu', `Bếp từ chối nấu món "${dishes[dIdx]?.name}" do thiếu: ${insufficient.join(', ')}`);

      return res.status(400).json({
        error: `Không đủ tồn kho nguyên vật liệu để chế biến! Thiếu: ${insufficient.join(', ')}. Hệ thống đã tự động đánh dấu HẾT MÓN trên thực đơn.`
      });
    }

    // Deduct stock, record transactions, and update item status atomically
    const newTxList: InventoryTransaction[] = [];
    const committed = db.runTransaction(() => {
      recipes.forEach(recipe => {
        const mIdx = materials.findIndex(m => m.id === recipe.material_id);
        if (mIdx !== -1) {
          const consumed = roundQty(recipe.quantity * item.quantity);
          materials[mIdx].stock_current = Math.max(0, roundQty(materials[mIdx].stock_current - consumed));

          newTxList.push({
            id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
            material_id: recipe.material_id,
            transaction_type: 'XUAT',
            quantity: consumed,
            created_at: new Date().toISOString(),
            reference_id: item.order_id,
            notes: `Khấu trừ tự động chế biến chi tiết đơn ${item.id}`
          });
        }
      });

      item.item_status = status;
      db.save('raw_materials', materials);
      db.save('inventory_transactions', [...newTxList, ...transactions]);
      db.save('order_details', orderDetails);
      return true;
    });
    if (!committed) return res.status(500).json({ error: 'Lỗi giao dịch trừ kho khi nhận nấu.' });
    logAction(operatorId || 'system', operatorName || 'Bếp', 'Khấu trừ kho tự động', `Đã trừ nguyên liệu cho chi tiết món ${item.dish_id} x${item.quantity} trong đơn ${item.order_id}`);
  } else {
    // Update detail status
    item.item_status = status;
    db.save('order_details', orderDetails);
  }

  // Re-compute parent order aggregate service status
  setTimeout(() => {
    const latestDetails = db.get('order_details');
    const siblings = latestDetails.filter(od => od.order_id === item.order_id);
    const allServed = siblings.every(od => od.item_status === 'Đã phục vụ');
    const allDone = siblings.every(od => od.item_status === 'Đã hoàn thành' || od.item_status === 'Đã phục vụ');

    const orders = db.get('orders');
    const oIdx = orders.findIndex(o => o.id === item.order_id);
    if (oIdx !== -1) {
      if (allServed) {
        orders[oIdx].service_status = 'Đã phục vụ';
      } else if (allDone) {
        orders[oIdx].service_status = 'Đã chế biến';
      } else {
        orders[oIdx].service_status = 'Đang chế biến';
      }
      db.save('orders', orders);
    }
  }, 30);

  logAction(operatorId || 'system', operatorName || 'Nhân viên', 'Cập nhật món ăn', `Thay đổi trạng thái món ăn trong đơn ${item.order_id} sang "${status}"`);
  return res.json({ success: true });
});

app.post('/api/order-details/:id/cancel', (req, res) => {
  const { id } = req.params;
  const staff = getAuthEmployee(req);
  const reason = staff ? req.body.reason : undefined;
  const markOutOfStock = staff ? req.body.markOutOfStock : false;
  const operatorId = staff ? staff.id : 'guest';
  const operatorName = staff ? staff.name : 'Khách hàng';

  const orderDetails = db.get('order_details');
  const detailIdx = orderDetails.findIndex(od => od.id === id);
  if (detailIdx === -1) return res.status(404).json({ error: 'Không tìm thấy chi tiết đơn hàng.' });

  const item = orderDetails[detailIdx];

  // Khách chỉ được hủy món của chính bàn mình (xác thực bằng SĐT phiên)
  if (!staff) {
    const order = db.get('orders').find(o => o.id === item.order_id);
    const session = order ? db.get('table_sessions').find(s => s.id === order.session_id) : undefined;
    const found = session ? findActiveSessionForGuest(session.table_id, req.body.phone) : { error: 'Không tìm thấy phiên bàn của món này.' };
    if (!found.session || found.session.id !== session?.id) {
      return res.status(403).json({ error: found.error || 'Bạn không có quyền hủy món này.' });
    }
  }
  if (item.item_status !== 'Đang chờ') {
    return res.status(400).json({ error: 'Chỉ có thể hủy món ăn khi đang ở trạng thái Đang chờ.' });
  }

  item.item_status = 'Đã hủy';
  if (reason) item.cancel_reason = String(reason).slice(0, 255);
  db.save('order_details', orderDetails);

  // Kitchen reports the dish as out of stock -> hide it from the customer menu
  if (markOutOfStock) {
    const dishes = db.get('dishes');
    const dIdx = dishes.findIndex(d => d.id === item.dish_id);
    if (dIdx !== -1 && dishes[dIdx].status === 'Còn phục vụ') {
      dishes[dIdx].status = 'Hết món';
      db.save('dishes', dishes);
    }
  }

  // Recalculate parent order total price and status
  const orders = db.get('orders');
  const oIdx = orders.findIndex(o => o.id === item.order_id);
  if (oIdx !== -1) {
    const subtractedAmount = item.price_at_time * item.quantity;
    orders[oIdx].total_amount = Math.max(0, orders[oIdx].total_amount - subtractedAmount);

    const siblings = orderDetails.filter(od => od.order_id === item.order_id);
    const nonCancelled = siblings.filter(od => od.item_status !== 'Đã hủy');

    if (nonCancelled.length === 0) {
      orders[oIdx].service_status = 'Đã phục vụ';
    } else {
      const allServed = nonCancelled.every(od => od.item_status === 'Đã phục vụ');
      const allDone = nonCancelled.every(od => od.item_status === 'Đã hoàn thành' || od.item_status === 'Đã phục vụ');
      if (allServed) {
        orders[oIdx].service_status = 'Đã phục vụ';
      } else if (allDone) {
        orders[oIdx].service_status = 'Đã chế biến';
      } else {
        orders[oIdx].service_status = 'Đang chế biến';
      }
    }
    db.save('orders', orders);
  }

  logAction(operatorId || 'guest', operatorName || 'Khách hàng', 'Hủy món ăn', `Đã hủy món ăn trong đơn ${item.order_id}: chi tiết ${item.id}${reason ? `. Lý do: ${reason}` : ''}`);
  return res.json({ success: true });
});

app.post('/api/orders/:id/invoice', requireAuth('Lễ tân'), async (req, res) => {
  const { id } = req.params;
  const { imageBase64, operatorId, operatorName } = req.body;

  if (!db.get('orders').some(o => o.id === id)) return res.status(404).json({ error: 'Không tìm thấy hóa đơn.' });
  if (typeof imageBase64 !== 'string' || !imageBase64) return res.status(400).json({ error: 'Vui lòng chọn ảnh hóa đơn.' });
  if (imageBase64.startsWith('data:') && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(imageBase64)) {
    return res.status(400).json({ error: 'Ảnh hóa đơn phải là file ảnh (PNG, JPG, WEBP, GIF).' });
  }

  let stored: any;
  try {
    stored = await storeImage(imageBase64, 'hoa-don');
  } catch (e: any) {
    console.error('[Cloudinary] ảnh hóa đơn:', e?.message);
    return res.status(502).json({ error: CLOUDINARY_ERROR });
  }

  const orders = db.get('orders');
  const oIdx = orders.findIndex(o => o.id === id);
  if (oIdx === -1) return res.status(404).json({ error: 'Không tìm thấy hóa đơn.' });

  orders[oIdx].invoice_image = stored;
  db.save('orders', orders);

  logAction(operatorId || 'system', operatorName || 'Nhân viên', 'Cập nhật hóa đơn', `Tải ảnh hóa đơn thanh toán cho đơn ${id}`);
  return res.json({ success: true });
});

// ================= CUSTOMERS =================
app.get('/api/customers', requireAuth(), (req, res) => {
  return res.json(db.get('customers'));
});

// ================= WAREHOUSE & MATERIALS =================
app.get('/api/materials', (req, res) => {
  return res.json(db.get('raw_materials'));
});

app.post('/api/materials', requireAuth('Kho'), (req, res) => {
  const { stock_current, stock_min, stock_max, operatorId, operatorName } = req.body;
  const name = typeof req.body.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
  const unit = typeof req.body.unit === 'string' ? req.body.unit.trim() : '';
  if (!name || !unit) {
    return res.status(400).json({ error: 'Tên và đơn vị tính nguyên liệu không được trống.' });
  }

  const materials = db.get('raw_materials');
  const dup = materials.find(m => normalizeName(m.name) === normalizeName(name));
  if (dup) {
    return res.status(400).json({ error: `Nguyên liệu "${dup.name}" (${dup.id}) đã có trong kho. Vui lòng chọn nguyên liệu có sẵn thay vì tạo mới.`, existingId: dup.id });
  }
  const minV = stock_min ? Number(stock_min) : 0;
  const maxV = stock_max ? Number(stock_max) : 10000;
  if (minV >= maxV) {
    return res.status(400).json({ error: 'Ngưỡng tồn tối thiểu phải nhỏ hơn ngưỡng tồn tối đa! (BR05)' });
  }
  const maxMatId = materials.reduce((max: number, m: any) => {
    const num = parseInt(m.id.replace('nvl', ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 0);
  const newMat: RawMaterial = {
    id: `nvl${(maxMatId + 1).toString().padStart(2, '0')}`,
    name,
    unit,
    stock_current: stock_current ? Number(stock_current) : 0,
    stock_min: stock_min ? Number(stock_min) : 0,
    stock_max: stock_max ? Number(stock_max) : 10000
  };

  db.save('raw_materials', [...materials, newMat]);
  logAction(operatorId || 'system', operatorName || 'Kho', 'Khai báo nguyên liệu', `Thêm mới vật tư "${name}" vào danh mục`);
  return res.json({ success: true, material: newMat });
});

app.put('/api/materials/:id', requireAuth('Kho'), (req, res) => {
  const { id } = req.params;
  const { name, unit, stock_current, stock_min, stock_max, status, operatorId, operatorName } = req.body;

  if (status !== undefined && status !== 'Hoạt động' && status !== 'Ngừng hoạt động') {
    return res.status(400).json({ error: 'Trạng thái nguyên liệu không hợp lệ.' });
  }

  if (Number(stock_min) < 0 || Number(stock_min) >= Number(stock_max)) {
    return res.status(400).json({ error: 'Ngưỡng tồn tối thiểu phải nhỏ hơn ngưỡng tồn tối đa! (BR05)' });
  }

  const materials = db.get('raw_materials');
  const mIdx = materials.findIndex(m => m.id === id);
  if (mIdx === -1) return res.status(404).json({ error: 'Không tìm thấy nguyên vật liệu.' });
  if (name && materials.some(m => m.id !== id && normalizeName(m.name) === normalizeName(name))) {
    return res.status(400).json({ error: `Tên nguyên liệu "${String(name).trim()}" đã tồn tại.` });
  }

  const oldStatus = materials[mIdx].status;
  materials[mIdx] = {
    id,
    name: name || materials[mIdx].name,
    unit: unit || materials[mIdx].unit,
    stock_current: stock_current !== undefined ? Number(stock_current) : materials[mIdx].stock_current,
    stock_min: Number(stock_min),
    stock_max: Number(stock_max),
    status: status || materials[mIdx].status || 'Hoạt động'
  };
  const statusChanged = (oldStatus || 'Hoạt động') !== materials[mIdx].status;
  db.save('raw_materials', materials);

  if (statusChanged) {
    const verb = materials[mIdx].status === 'Ngừng hoạt động' ? 'Ngừng sử dụng' : 'Kích hoạt lại';
    logAction(operatorId || 'system', operatorName || 'Kho', `${verb} nguyên liệu`, `${verb} vật tư "${materials[mIdx].name}"`);
  } else {
    logAction(operatorId || 'system', operatorName || 'Kho', 'Cập nhật nguyên liệu', `Sửa cấu hình định mức tồn kho cho "${materials[mIdx].name}"`);
  }
  return res.json({ success: true, material: materials[mIdx] });
});

app.post('/api/materials/:id/adjust', requireAuth('Kho'), (req, res) => {
  const { id } = req.params;
  const { amount, reason, operatorId, operatorName } = req.body;

  if (!reason || reason.trim() === '') {
    return res.status(400).json({ error: 'Hãy nhập lý do điều chỉnh bắt buộc (BR12).' });
  }

  const materials = db.get('raw_materials');
  const mIdx = materials.findIndex(m => m.id === id);
  if (mIdx === -1) return res.status(404).json({ error: 'Không tìm thấy nguyên vật liệu.' });

  const mat = materials[mIdx];
  const finalStock = mat.stock_current + Number(amount);

  if (finalStock < 0) {
    return res.status(400).json({
      error: `Tồn kho không được nhỏ hơn 0 (BR04). Tồn hiện tại là ${mat.stock_current}, không thể giảm ${Math.abs(amount)}.`
    });
  }

  mat.stock_current = finalStock;
  db.save('raw_materials', materials);

  // Record transactions log
  const transactions = db.get('inventory_transactions');
  const txId = `tx_${Date.now()}`;
  const newTx: InventoryTransaction = {
    id: txId,
    material_id: id,
    transaction_type: amount > 0 ? 'NHAP' : 'XUAT',
    quantity: Math.abs(amount),
    created_at: new Date().toISOString(),
    reference_id: 'MANUAL',
    notes: reason
  };
  db.save('inventory_transactions', [newTx, ...transactions]);

  logAction(operatorId || 'system', operatorName || 'Kho', 'Điều chỉnh tồn kho', `Nhân viên điều chỉnh tồn kho thủ công: ${mat.name} (${amount > 0 ? '+' : ''}${amount} ${mat.unit}). Lý do: ${reason}`);
  return res.json({ success: true, stock: finalStock });
});

app.get('/api/import-receipts', requireAuth('Kho'), (req, res) => {
  return res.json(db.get('import_receipts'));
});

app.post('/api/import-receipts', requireAuth('Kho'), async (req, res) => {
  const { shipperName, notes, receiptImage, items, employeeId, employeeName } = req.body;
  // items: { materialId: string, quantity: number, price: number }[]

  if (!shipperName || !String(shipperName).trim()) return res.status(400).json({ error: 'Thiếu tên người giao hàng.' });
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Vui lòng nhập danh mục nguyên liệu nhận.' });
  if (!receiptImage) {
    return res.status(400).json({ error: 'QUY TRÌNH BẮT BUỘC: Bạn phải tải lên ảnh chụp Hóa đơn/Đơn nhập kho trước khi xác nhận!' });
  }
  if (typeof receiptImage === 'string' && receiptImage.startsWith('data:') && !/^data:(image\/(png|jpe?g|webp|gif)|application\/pdf);base64,/i.test(receiptImage)) {
    return res.status(400).json({ error: 'Chứng từ nhập kho phải là ảnh (PNG, JPG, WEBP, GIF) hoặc PDF.' });
  }

  // BR06: Check non-negative quantity. If zero quantity, notes must exist.
  const validateItems = (): string | null => {
    const allMaterials = db.get('raw_materials');
    for (const it of items) {
      const mat = allMaterials.find(m => m.id === it.materialId);
      if (!mat) return `Nguyên liệu ${it.materialId} không tồn tại.`;
      if (mat.status === 'Ngừng hoạt động') return `Nguyên liệu "${mat.name}" đã ngừng sử dụng, không thể nhập kho.`;
      const q = Number(it.quantity);
      const price = Number(it.price || 0);
      if (!Number.isFinite(q) || q < 0) return 'Số lượng thực nhận không được là số âm (BR06).';
      if (!Number.isFinite(price) || price < 0) return `Đơn giá nhập của "${mat.name}" không hợp lệ.`;
      if (q === 0 && (!notes || notes.trim() === '')) {
        return `Nguyên liệu "${mat.name}" có số lượng nhận bằng 0. Bạn phải ghi chú thích lý do khuyết vật tư (BR06).`;
      }
      if (mat.stock_max && roundQty(mat.stock_current + q) > mat.stock_max) {
        return `Nhập ${q.toLocaleString('vi-VN')} ${mat.unit} "${mat.name}" sẽ làm tồn kho (${roundQty(mat.stock_current + q).toLocaleString('vi-VN')}) vượt mức tồn tối đa ${mat.stock_max.toLocaleString('vi-VN')} ${mat.unit}. Chỉ nhập được tối đa ${roundQty(mat.stock_max - mat.stock_current).toLocaleString('vi-VN')} ${mat.unit}.`;
      }
    }
    return null;
  };
  const itemError = validateItems();
  if (itemError) return res.status(400).json({ error: itemError });

  // Chứng từ (ảnh/PDF) -> Cloudinary; chỉ tải lên sau khi dữ liệu đã hợp lệ
  let storedReceipt: any;
  try {
    storedReceipt = await storeImage(receiptImage, 'chung-tu-nhap-kho');
  } catch (e: any) {
    console.error('[Cloudinary] chứng từ nhập kho:', e?.message);
    return res.status(502).json({ error: CLOUDINARY_ERROR });
  }
  // kiểm tra lại tồn kho vì trong lúc chờ tải lên có thể có phiếu khác vừa được ghi
  const itemError2 = validateItems();
  if (itemError2) return res.status(400).json({ error: itemError2 });

  const receiptId = `bb_${Date.now().toString().slice(-6)}`;
  let totalValue = 0;

  const receiptDetails: ImportReceiptDetail[] = items.map((it: any) => {
    totalValue += Number(it.price || 0) * Number(it.quantity);
    return {
      receipt_id: receiptId,
      material_id: it.materialId,
      quantity_received: Number(it.quantity),
      price: Number(it.price || 0)
    };
  });

  const newReceipt: ImportReceipt = {
    id: receiptId,
    date_received: new Date().toISOString(),
    employee_id: employeeId,
    employee_name: employeeName,
    shipper_name: String(shipperName).trim(),
    notes: notes || 'Nhập kho từ nhà cung cấp',
    total_value: totalValue,
    receipt_image: storedReceipt
  };

  const committed = db.runTransaction(() => {
    db.save('import_receipts', [newReceipt, ...db.get('import_receipts')]);
    db.save('import_receipt_details', [...receiptDetails, ...db.get('import_receipt_details')]);

    // Adjust materials inventory and write transaction logs
    const materials = db.get('raw_materials');
    const transactions = db.get('inventory_transactions');
    const newTxList: InventoryTransaction[] = [];

    items.forEach((it: any) => {
      const mIdx = materials.findIndex(m => m.id === it.materialId);
      if (mIdx !== -1) {
        materials[mIdx].stock_current = roundQty(materials[mIdx].stock_current + Number(it.quantity));
        newTxList.push({
          id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
          material_id: it.materialId,
          transaction_type: 'NHAP',
          quantity: Number(it.quantity),
          created_at: new Date().toISOString(),
          reference_id: receiptId,
          notes: `Nhập kho theo biên bản ${receiptId}`
        });
      }
    });

    db.save('raw_materials', materials);
    db.save('inventory_transactions', [...newTxList, ...transactions]);
    return true;
  });
  if (!committed) return res.status(500).json({ error: 'Lỗi giao dịch lưu biên bản nhập kho.' });

  logAction(employeeId, employeeName, 'Biên bản nhập hàng', `Tạo biên bản nhập hàng ${receiptId} (người giao: ${String(shipperName).trim()}), tổng cộng trị giá: ${totalValue.toLocaleString('vi-VN')}đ (BR07)`);
  return res.json({ success: true, receipt: newReceipt });
});

app.get('/api/inventory-transactions', requireAuth(), (req, res) => {
  return res.json(db.get('inventory_transactions'));
});

// ================= RESERVATIONS =================
app.get('/api/reservations', requireAuth(), (req, res) => {
  return res.json(db.get('table_reservations'));
});

app.post('/api/reservations', requireAuth('Lễ tân'), (req, res) => {
  const { tableId, customerName, phone, date, time } = req.body;
  if (!tableId || !customerName || !phone || !date || !time) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ các thông tin đặt bàn trước.' });
  }

  // ── 2.5-hour lock validation ───────────────────────────────────────────────
  const LOCK_MINUTES = 150; // 2 hours 30 minutes
  const reservations = db.get('table_reservations');
  const [newH, newM] = time.split(':').map(Number);
  const newTotalMin = newH * 60 + newM;

  const conflict = reservations.find((r: TableReservation) => {
    if (r.table_id !== tableId) return false;
    if (r.reservation_date !== date) return false;
    if (r.status !== 'Chờ đến') return false;
    const [exH, exM] = r.reservation_time.split(':').map(Number);
    const exTotalMin = exH * 60 + exM;
    return Math.abs(newTotalMin - exTotalMin) < LOCK_MINUTES;
  });

  if (conflict) {
    const [cH, cM] = conflict.reservation_time.split(':').map(Number);
    const unlockMin = cH * 60 + cM + LOCK_MINUTES;
    const unlockStr = `${String(Math.floor(unlockMin / 60)).padStart(2, '0')}:${String(unlockMin % 60).padStart(2, '0')}`;
    const beforeMin = cH * 60 + cM - LOCK_MINUTES;
    const beforeStr = beforeMin >= 0 ? `${String(Math.floor(beforeMin / 60)).padStart(2, '0')}:${String(beforeMin % 60).padStart(2, '0')}` : '';
    return res.status(409).json({
      success: false,
      error: `Bàn ${tableId}: giờ ${time} trùng lịch đặt lúc ${conflict.reservation_time} (mỗi lượt cách nhau ít nhất 2 giờ 30 phút). ` +
        (beforeStr ? `Chỉ đặt được từ ${beforeStr} trở về trước hoặc từ ${unlockStr}.` : `Chỉ đặt được từ ${unlockStr}.`),
      conflictTime: conflict.reservation_time,
      unlockTime: unlockStr
    });
  }
  // ──────────────────────────────────────────────────────────────────────────

  const newRes: TableReservation = {
    id: `db_${Date.now()}`,
    table_id: tableId,
    customer_name: customerName,
    phone,
    reservation_date: date,
    reservation_time: time,
    status: 'Chờ đến'
  };

  db.save('table_reservations', [newRes, ...reservations]);
  logAction('system', 'Nhân viên lễ tân', 'Đặt bàn trước', `Tạo lịch đặt bàn cho ${customerName} SĐT ${phone} nhắm bàn ${tableId} ngày ${date} lúc ${time}`);
  return res.json({ success: true, reservation: newRes });
});

app.put('/api/reservations/:id/status', requireAuth('Lễ tân'), (req, res) => {
  const { id } = req.params;
  const { status, operatorId, operatorName } = req.body;

  const reservations = db.get('table_reservations');
  const resIdx = reservations.findIndex(r => r.id === id);
  if (resIdx === -1) return res.status(404).json({ error: 'Không tìm thấy lượt đặt bàn.' });

  const old = reservations[resIdx];
  reservations[resIdx].status = status;
  db.save('table_reservations', reservations);

  logAction(operatorId || 'system', operatorName || 'Lễ tân', 'Đổi trạng thái đặt bàn', `Lượt đặt bàn ${old.table_id} của ${old.customer_name} chuyển sang "${status}"`);
  return res.json({ success: true });
});

// ================= LOGS =================
app.get('/api/logs', requireAuth(), (req, res) => {
  return res.json(db.get('system_logs'));
});

app.post('/api/logs', requireAuth(), (req, res) => {
  const { employeeId, employeeName, action, changedData } = req.body;
  logAction(employeeId || 'hethong', employeeName || 'Nhà bếp', action, changedData || '');
  return res.json({ success: true });
});

// ================= SPECIAL ANALYTICAL REPORTS =================
// Date range filter report for Materials
app.get('/api/reports/materials', requireAuth('Kho'), (req, res) => {
  const from = req.query.from as string;
  const to = req.query.to as string;

  const materials = db.get('raw_materials');
  const txs = db.get('inventory_transactions');

  // Filter transactions in range
  const filteredTxs = txs.filter(tx => {
    const d = vnDate(tx.created_at);
    return (!from || d >= from) && (!to || d <= to);
  });

  const report = materials.map(mat => {
    const matTxs = filteredTxs.filter(tx => tx.material_id === mat.id);
    const imported = matTxs.filter(tx => tx.transaction_type === 'NHAP').reduce((sum, tx) => sum + tx.quantity, 0);
    const consumed = matTxs.filter(tx => tx.transaction_type === 'XUAT').reduce((sum, tx) => sum + tx.quantity, 0);

    // Simulating starting stock level before filtering
    const startingStock = mat.stock_current - imported + consumed;

    return {
      id: mat.id,
      name: mat.name,
      unit: mat.unit,
      starting: startingStock < 0 ? 0 : startingStock,
      imported,
      consumed,
      current: mat.stock_current,
      min: mat.stock_min,
      max: mat.stock_max
    };
  });

  return res.json(report);
});

// Date range filter report for Staff Activity
app.get('/api/reports/staff', requireAuth('Quản lý'), (req, res) => {
  const from = req.query.from as string;
  const to = req.query.to as string;

  const employees = db.get('employees');
  const logs = db.get('system_logs');

  const filteredLogs = logs.filter(l => {
    const d = vnDate(l.created_at);
    return (!from || d >= from) && (!to || d <= to);
  });

  const report = employees.map(emp => {
    const empLogs = filteredLogs.filter(l => l.employee_id === emp.id);
    const actionsCount = empLogs.length;
    const lastActive = empLogs[0] ? empLogs[0].created_at : 'Không hoạt động';

    return {
      id: emp.id,
      name: emp.name,
      username: emp.username,
      role: emp.role,
      status: emp.status,
      actionsCount,
      lastActive
    };
  });

  return res.json(report);
});

// CSV Export Endpoint
app.get('/api/reports/export', requireAuth('Quản lý'), (req, res) => {
  const { type, from, to } = req.query;
  let csvContent = '\uFEFF'; // Add BOM for Excel Vietnamese compatibility

  if (type === 'revenue') {
    csvContent += 'Mã Phiên,Mã Bàn,Thời Gian Bắt Đầu,Thời Gian Kết Thúc,Trạng Thái,Tổng Thanh Toán (VND)\n';
    const sessions = db.get('table_sessions');
    const orders = db.get('orders');

    sessions.forEach(sess => {
      const d = vnDate(sess.start_time);
      if ((from && d < from) || (to && d > to)) return;

      const sessionOrders = orders.filter(o => o.session_id === sess.id);
      const totalCost = sessionOrders.reduce((sum, o) => sum + o.total_amount, 0);

      csvContent += `${sess.id},${sess.table_id},${sess.start_time},${sess.end_time || 'Chưa đóng'},${sess.status},${totalCost}\n`;
    });
  } else if (type === 'materials') {
    csvContent += 'Mã NVL,Tên Nguyên Liệu,Đơn Vị,Tồn Đầu Kỳ,Nhập Trong Kỳ,Xuất Tiêu Thụ,Tồn Hiện Tại\n';
    const materials = db.get('raw_materials');
    const txs = db.get('inventory_transactions');
    const filteredTxs = txs.filter(tx => {
      const d = vnDate(tx.created_at);
      return (!from || d >= from) && (!to || d <= to);
    });

    materials.forEach(mat => {
      const matTxs = filteredTxs.filter(tx => tx.material_id === mat.id);
      const imported = matTxs.filter(tx => tx.transaction_type === 'NHAP').reduce((sum, tx) => sum + tx.quantity, 0);
      const consumed = matTxs.filter(tx => tx.transaction_type === 'XUAT').reduce((sum, tx) => sum + tx.quantity, 0);
      const startingStock = mat.stock_current - imported + consumed;

      csvContent += `${mat.id},${mat.name},${mat.unit},${startingStock < 0 ? 0 : startingStock},${imported},${consumed},${mat.stock_current}\n`;
    });
  } else {
    csvContent += 'Mã NV,Tên Nhân Viên,Tài Khoản,Vai Trò,Trạng Thái,Số Thao Tác Ghi Nhận,Hoạt Động Cuối\n';
    const employees = db.get('employees');
    const logs = db.get('system_logs');
    const filteredLogs = logs.filter(l => {
      const d = vnDate(l.created_at);
      return (!from || d >= from) && (!to || d <= to);
    });

    employees.forEach(emp => {
      const empLogs = filteredLogs.filter(l => l.employee_id === emp.id);
      const actionsCount = empLogs.length;
      const lastActive = empLogs[0] ? empLogs[0].created_at : 'Không hoạt động';

      csvContent += `${emp.id},${emp.name},${emp.username},${emp.role},${emp.status},${actionsCount},${lastActive}\n`;
    });
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=bao_cao_${type}_${from}_to_${to}.csv`);
  return res.send(csvContent);
});

// Serves built client in production
const distPath = path.join(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Start Server
db.init().then(() => {
  app.listen(PORT, () => {
    console.log(`Express API Server running on port ${PORT}`);
    console.log(isCloudinaryEnabled()
      ? '[Cloudinary] Đã bật: ảnh món/hóa đơn/chứng từ được lưu trên Cloudinary.'
      : '[Cloudinary] Chưa cấu hình (.env) -> ảnh vẫn lưu dạng base64 trong database.');
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});

