# SmartTKB Studio

Phần mềm xếp và tối ưu Thời Khóa Biểu trường học hiện đại, đa nền tảng — kế thừa đầy đủ quy trình nghiệp vụ của **SmartScheduler 7.3** (Tin Học Hoàng Gia) và nâng cấp toàn diện về trải nghiệm người dùng, chẩn đoán xung đột thông minh, dạy thay/dự giờ và xuất bản đa định dạng.

## Tính năng nổi bật

1. **Bước 1 — Quản lý Dữ liệu & Phân công Giảng dạy (PCGD):**
   - Quản lý đầy đủ: Thông tin trường, Khối, Lớp (1 buổi / 2 buổi, nhiều cơ sở), Giáo viên (Tổ chuyên môn, GVCN, Kiêm nhiệm, Email/SĐT), Môn học (màu sắc, Có/Không giáo án), Nhóm môn, Phòng học bộ môn, Tiết Ngoại lệ (`Hiển thị` & `Có tiết`).
   - Hỗ trợ **PCGD ghép** (nhiều lớp/GV học chung tiết), số tiết = 0 (CT GDPT 2018), và **4 trường ánh xạ phụ (`Tên 2 / Mã 2`)** tương thích SMAS / vnEdu / CSDL ngành.
   - Tải mẫu Excel & **Nhập trực tiếp từ `.xlsx`**, lưu/mở `.json` và **Ghép nối dữ liệu nhiều phân hiệu**.

2. **Bước 2 — Hệ thống Ràng buộc Trực quan:**
   - Lưới click trực quan **Cố định tiết nghỉ** cho Lớp, Giáo viên, Môn học và Phòng học (chọn nhanh theo cả buổi hoặc cả hàng).
   - **Yêu cầu Giáo viên:** Giới hạn ngày dạy/tuần, tiết/buổi, tiết/ngày, chỉ dạy 1 buổi/ngày, không dạy Tiết 5 sáng & Tiết 1 chiều, chỉ dạy 1 cơ sở/buổi.
   - **Yêu cầu Môn & Nhóm môn:** Tiết xếp liền (2–3 tiết, tránh giờ ra chơi 2–3 sáng & 3–4 chiều), học cách ngày (1–2 ngày), giới hạn số lớp đồng thời (phòng Tin, sân Thể dục), cân bằng nhóm môn Tự nhiên – Xã hội.

3. **Bước 3 — Bàn Soạn thảo TKB (4 Khung Cá nhân & Toàn trường):**
   - **Giao diện 4 khung đồng bộ:** Khung chính + 3 khung phụ (`TKB Lớp học | Giáo viên | Phòng học`) tự động đồng bộ theo tiết học đang chọn/trỏ chuột.
   - **Giao diện TKB Toàn trường:** Ma trận theo Lớp / Giáo viên / Phòng học, thu phóng linh hoạt, tô sáng nhanh theo từ khóa.
   - **3 Động cơ tự động:** *Xếp tự động (MRV + Ejection Chain)*, *Tối ưu 5 bước*, *Tinh chỉnh 5 nhóm chuyên sâu*.
   - **Soạn thảo tay thông minh:** Kéo-thả tự động **dịch chuyển dây chuyền (Cascade Swap)** có hộp thoại xem trước từng bước, gợi ý di chuyển (`Ctrl+T`), gợi ý hoán đổi an toàn (`Ctrl+H`) kèm chênh lệch điểm chất lượng (`+Δ`), gợi ý xếp phòng (`Ctrl+P`), cố định ô (`Ctrl+Click`), công cụ hàng loạt (*Xếp môn học*, *Xếp tiết GVCN*, *Cố định/Xóa lọc*), **Sao lưu & So sánh 20 phương án**, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), và **Bảng lối tắt `Ctrl+K`**.
   - **Bảng Xem nhanh:** Chẩn đoán xung đột trực tiếp có nút **Khắc phục 1-click**, Thống kê chất lượng 0–100đ, Danh sách tiết trống GV và Sổ tay ghi chú.

4. **Bước 4 — Thống kê, Tìm GV Dạy thay & Dự giờ:**
   - Đánh giá chất lượng TKB từng giáo viên & toàn trường.
   - **Trợ lý Tìm GV Dạy thay thông minh:** Xếp hạng tự động GV trống tiết theo đúng môn → cùng tổ → đang có mặt tại trường → ít tiết nhất.
   - **Tìm Tiết Dự giờ Tổ chuyên môn** & **Thống kê PCGD / Tiết dạy PPCT**.

5. **Bước 5 — In ấn, Xuất bản & Thông báo:**
   - **In trực tiếp / Lưu PDF & Xuất Word (`.doc`)** khổ A4, A5, A3 chuẩn mẫu nhà trường.
   - **Xuất Excel đa sheet (`.xlsx`)** (Toàn trường Lớp/GV, từng Tổ chuyên môn, PCGD, Thống kê tiết dạy) có tùy chọn ánh xạ `Mã 2` cho SMAS/vnEdu.
   - **Xuất Website TKB tĩnh (1 file `.html` duy nhất):** Chạy offline trên điện thoại/PC hoặc tải lên Netlify / nhúng web trường.
   - **Tạo nhanh thông báo gửi Zalo / Email** cho từng lớp và giáo viên.

## Cấu hình Firebase & Triển khai lên InfinityFree (`tranphanky.page.gd`)

Ứng dụng đã được tích hợp sẵn **Firebase Authentication (Email/Password)** và **Cloud Firestore** (dự án `chitieu-bf915`). Mỗi tài khoản người dùng có không gian dữ liệu thời khóa biểu riêng biệt tại `users/{uid}/projects/{projectId}`.

### Bước 1: Thiết lập trên Firebase Console (`chitieu-bf915`)
1. **Bật đăng nhập Email/Mật khẩu:** Vào **Authentication → Sign-in method → Email/Password → Enable**.
2. **Cấp phép tên miền:** Vào **Authentication → Settings → Authorized domains → Add domain**, thêm `tranphanky.page.gd`.
3. **Tạo & quản lý tài khoản người dùng:** Vào **Authentication → Users → Add user** để tạo Email/Mật khẩu cho từng trường/người dùng (có thể đổi mật khẩu hoặc khóa tài khoản trực tiếp tại đây bất cứ lúc nào).
4. **Tạo Firestore Database & dán Rules bảo mật:** Vào **Firestore Database → Create database** (chọn vùng `asia-southeast1` Singapore cho tốc độ nhanh tại Việt Nam) → tab **Rules** → dán nội dung file [`firestore.rules`](./firestore.rules) và bấm **Publish**.

### Bước 2: Build & Upload lên InfinityFree
```bash
npm install
npm run build
```
Sau khi chạy `npm run build`, toàn bộ mã nguồn tĩnh sẵn sàng nằm trong thư mục `dist/` (gồm `index.html`, `.htaccess` và thư mục `assets/`).
- Mở **File Manager** (hoặc FTP FileZilla) của InfinityFree → vào thư mục `htdocs/` của tên miền `tranphanky.page.gd`.
- Upload toàn bộ các file và thư mục **bên trong `dist/`** vào `htdocs/` (hoặc vào thư mục con như `htdocs/tkb/` — dự án đã cấu hình `base: './'` nên chạy tốt ở cả thư mục gốc lẫn thư mục con).

