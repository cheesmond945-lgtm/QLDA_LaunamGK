# Lẩu Nấm Gia Khánh – Hệ thống quản lý nhà hàng

Bài tập lớn môn Quản lý dự án CNTT – Nhóm 04.

Ứng dụng web gồm giao diện **gọi món cho khách** (quét QR tại bàn) và các màn hình cho **lễ tân, bếp, phục vụ, kho, quản lý**.

- Frontend: React + Vite + Tailwind (cổng **3000**)
- Backend: Express (cổng **3001**)
- Dữ liệu: file `database.json` (mặc định) hoặc MySQL (không bắt buộc)

---

## 1. Cài đặt (làm 1 lần)

**Cần có:** [Node.js](https://nodejs.org) bản 20 trở lên và Git.

```bash
git clone https://github.com/cheesmond945-lgtm/QLDA_LaunamGK.git
cd QLDA_LaunamGK
npm install
```

> Không cần tạo file `.env`. Khi không có `.env`, app tự dùng `database.json`.

## 2. Chạy app

Mở **2 cửa sổ terminal** trong thư mục dự án và chạy:

| Terminal 1 – Backend | Terminal 2 – Frontend |
|---|---|
| `npm run server` | `npm run dev` |
| Thấy `Express API Server running on port 3001` là được | Thấy `Local: http://localhost:3000/` là được |

Phải chạy **cả hai**. Nếu chỉ chạy `npm run dev`, trang sẽ mở được nhưng không có dữ liệu và không đăng nhập được.

Để tắt app, bấm `Ctrl + C` ở từng terminal.

## 3. Đường dẫn

| Trang | Link |
|---|---|
| Nhân viên (đăng nhập) | http://localhost:3000 |
| Khách hàng gọi món (bàn mặc định B12) | http://localhost:3000/customer |
| Khách hàng ở bàn khác | http://localhost:3000/customer?table=B04 |

## 4. Tài khoản đăng nhập

Mật khẩu của tất cả tài khoản: **`123456`**. Màn đăng nhập cũng có sẵn các nút chọn nhanh tài khoản.

| Tên đăng nhập | Vai trò |
|---|---|
| `admin` | Quản lý |
| `letan01` | Lễ tân |
| `bep01` | Bếp |
| `phucvu01` | Phục vụ |
| `kho01` | Kho |

## 5. Thử nhanh luồng gọi món

1. Đăng nhập `letan01`, chọn **Tầng 2**, bấm bàn **B12**, sau đó ở tab **Mở bàn ngay** nhập SĐT `0123456789` và bấm **Mở bàn B12**.
2. Mở http://localhost:3000/customer, nhập `0123456789` và bấm **Xem thực đơn**. Chọn món rồi bấm **Gửi đơn xuống bếp**.
3. Đăng nhập `bep01`, bấm **Nhận nấu · trừ kho** rồi **Nấu xong**. Nếu kho thiếu nguyên liệu, bấm **Báo hết · huỷ món**.
4. Đăng nhập `phucvu01` để lên món.
5. Quay lại `letan01`, bấm bàn B12, sau đó bấm **Kết thúc & trả bàn**. Bàn chuyển sang **Đang dọn**; bấm lại B12 → **Bắt đầu dọn bàn** → **Dọn xong · trả bàn trống** để bàn về Trống.

> Khách chỉ vào được thực đơn khi bàn đã được lễ tân mở phiên, và phải nhập đúng SĐT đã dùng để mở bàn.

## 6. Lưu ý khi làm việc nhóm

- **`database.json` thay đổi mỗi khi bạn bấm trên web** (mở bàn, gọi món, trừ kho…). **Đừng commit file này** trừ khi cả nhóm thống nhất cập nhật dữ liệu mẫu.
- Muốn đưa dữ liệu về bản gốc, hoặc khi `git pull` báo lỗi vì `database.json`, chạy:
  ```bash
  git checkout -- database.json
  ```
  (lệnh này xoá toàn bộ dữ liệu test trên máy bạn)
- Sau khi `git pull` có sửa `server.ts` hoặc `db.ts`, phải **tắt và chạy lại `npm run server`**, vì backend không tự nạp lại code. Frontend thì tự cập nhật.
- Một món bị đánh dấu **Hết món** sẽ bị ẩn khỏi thực đơn của khách. Để bật lại, vào tài khoản `admin`, mục Thực đơn, rồi đổi về **Còn phục vụ**.

## 7. Dùng MySQL (không bắt buộc)

1. Copy `.env.example` thành `.env`, rồi sửa `DB_USER`, `DB_PASSWORD`, `DB_NAME` cho đúng MySQL trên máy.
2. Tạo bảng và nạp dữ liệu từ `database.json`:
   ```bash
   npx tsx migrate-mysql.ts
   ```
3. Chạy lại `npm run server`. Nếu thấy dòng `USE_MYSQL is true. Connecting to MySQL Database...` là app đang dùng MySQL.

Muốn quay lại dùng file JSON thì đặt `USE_MYSQL=false` trong `.env` hoặc xoá file `.env`.

## 8. Lưu ảnh trên Cloudinary (không bắt buộc)

Ảnh món ăn, ảnh hóa đơn thanh toán và chứng từ nhập kho (ảnh/PDF) được server tải lên Cloudinary, database chỉ lưu đường link ảnh.

1. Đăng nhập [Cloudinary Console](https://console.cloudinary.com/) → **Dashboard** → lấy `Cloud name`, `API Key`, `API Secret`.
2. Thêm vào file `.env` (nếu chưa có thì tạo mới; nếu copy từ `.env.example` mà không dùng MySQL thì sửa `USE_MYSQL=false`):
   ```env
   CLOUDINARY_CLOUD_NAME=ten_cloud
   CLOUDINARY_API_KEY=123456789012345
   CLOUDINARY_API_SECRET=chuoi_bi_mat
   ```
   Hoặc 1 dòng: `CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>`
3. Chạy lại `npm run server`. Thấy dòng `[Cloudinary] Đã bật…` là đã dùng Cloudinary; ảnh nằm trong thư mục `lau-nam-gia-khanh/` (`mon-an`, `hoa-don`, `chung-tu-nhap-kho`).

Không cấu hình thì app vẫn chạy bình thường, ảnh lưu dạng base64 trong database như trước. **Không commit file `.env`** (đã có trong `.gitignore`) vì chứa API Secret.

## 9. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Trang trắng hoặc không đăng nhập được | Kiểm tra terminal `npm run server` còn chạy không |
| `Port 3000/3001 is already in use` | Một bản app khác đang chạy: tắt nó đi, hoặc khởi động lại máy |
| Khách báo "Bàn chưa được kích hoạt" | Lễ tân chưa mở bàn đó (xem mục 5) |
| Bếp báo "Không nhận nấu được – thiếu nguyên liệu" | Đăng nhập `kho01`, bấm **Nhập kho** để thêm nguyên liệu, hoặc bếp bấm **Báo hết · huỷ món** |
| `npm install` lỗi | Kiểm tra Node.js đã từ bản 20 trở lên chưa (`node -v`) |
