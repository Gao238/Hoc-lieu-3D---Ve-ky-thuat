HỌC LIỆU 3D – 8 MẪU – HAI CHUYÊN ĐỀ
Bản 2.2 – ngày 09/12/2026
Giữ hai chuyên đề hình chiếu và hình cắt từ bản 2.1.

BẮT ĐẦU
1. Giải nén TOÀN BỘ gói ZIP vào một thư mục.
2. Mở index.html bằng Chrome hoặc Edge.
3. Chọn Ba hình chiếu vuông góc, Hình cắt toàn phần.
4. Chọn một mẫu, quan sát, tự vẽ vào vở rồi mở hình đối chiếu.
Không cần Internet, máy chủ, tài khoản hoặc cài thư viện.
Không chỉ sao chép riêng index.html và không mở HTML trực tiếp trong ZIP.

CÁC TỆP CHÍNH
- index.html: trang bắt đầu.
- huong-dan.html: cách dùng, mục tiêu, quy ước, nguồn và bản đồ mã mẫu.
- doi-chieu-16-hinh-cat.html: đối chiếu A–A/B–B của tám mẫu.
- tai-lieu/bo-hinh-doi-chieu.pdf: 26 trang gồm hướng dẫn, 24 phiếu đối chiếu
  và một ví dụ gân cắt dọc của Mẫu 04.
- tai-lieu/doi-chieu-giao-trinh.pdf: 9 trang trích từ sách đã cung cấp.
- BAO_CAO_HOAN_THIEN.txt: thay đổi, quyết định kỹ thuật và phạm vi kiểm tra.
- tools/: script tái tạo/kiểm tra dành cho người bảo trì; không cần chạy để học.
- nguon_goc/: STEP, STL, IDW và ảnh bản vẽ gốc để truy nguyên.

THAO TÁC
Kéo chuột/ngón tay để xoay, cuộn/chụm để thu phóng; có nút +, − và Đặt lại.
Chế độ hình chiếu giữ hướng nhìn trực giao. Tự luyện ẩn hình cho đến khi mở.
Đổi hướng hoặc đổi vị trí cắt sẽ ẩn lại hình đối chiếu trong chế độ Tự luyện.
A–A có 13 vị trí cắt. B–B cố định ở giữa chiều dài nên thanh trượt được khóa.
Nút Hiện đường dóng giúp theo dõi các kích thước chung của cặp hình.
Khi không hiển thị được WebGL, phần hình 2D và các điều khiển bài học vẫn dùng được.
Dùng Tab/Enter/Space để thao tác nút; Escape đóng hình lớn hoặc dừng hoạt cảnh.

ĐỌC THÔNG TIN ĐÚNG
- Kích thước: Dài × Cao × Sâu = X × Y × Z, đơn vị mm.
- Mẫu 08 thuộc bài 2.01.03(b); tên tệp CAD nguồn vẫn là 2.01.03A.stp.
- Mẫu 03 mặc định Z = −7,86 mm; Mẫu 08 mặc định Z = −11,5 mm.
- A–A giữ Z ≤ Z₀, bỏ Z > Z₀. B–B giữ X ≥ X₀, bỏ X < X₀.
- Các hình trong một bản tổng hợp/cặp hình cắt dùng chung tỷ lệ hình học.
  Không đo kích thước vật lý trên màn hình hoặc coi bản in tự co là 1:1.
- Hình đối chiếu hỗ trợ đọc hình và đường nét; bài nộp hoàn chỉnh cần ghi kích thước.
- Màu vàng 3D và diện tích tiết diện mô tả vật liệu thật. Riêng quy ước gân cắt dọc
  có thể để trắng trên 2D dù vùng ấy vẫn là vật liệu đặc; xem ghi chú theo vị trí.

NỘI DUNG KIỂM TRA CỦA BẢN GỐC 2.0
Đã kiểm tra 16 bài qua 4 điều kiện bộ hiển thị, 416 chuyển vị trí cắt,
112 bộ dữ liệu tiết diện, đường dẫn tệp, tỷ lệ SVG và bản PDF xuất.
Báo cáo JSON và hướng dẫn tái chạy nằm trong tools/.
Kiểm tra JavaScript dùng DOM/WebGL mô phỏng; môi trường tạo tệp chặn khởi chạy
Chromium, nên không ghi nhận thử nghiệm GPU, cảm ứng hay bố cục trình duyệt thật.


