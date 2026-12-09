KIỂM TRA CHỨC NĂNG BẰNG NODE.JS

Chạy từ thư mục bộ học liệu:
  node tools/kiem_tra_runtime.js

Hoặc chỉ định đường dẫn dữ liệu và thư mục kết quả:
  node tools/kiem_tra_runtime.js "duong-dan-bo-hoc-lieu" "thu-muc-ket-qua"

Script không cần gói npm hoặc kết nối mạng. Kết quả mặc định được ghi trong kiem-tra-ket-qua; không sửa mã nguồn hoặc bản vẽ đang dùng trong học liệu.

Phạm vi: nạp các script thật của 16 trang vào DOM mô phỏng và WebGL giả lập; kiểm tra ẩn/hiện hình đối chiếu, chuyển bài hình cắt, 13 vị trí A–A mỗi mẫu, nhãn tọa độ, cùng tỷ lệ của SVG, điều hướng hộp thoại, điều kiện in và trường hợp WebGL không khả dụng hoặc biên dịch/liên kết shader thất bại. Xuất SVG do mã thật sinh ra để kiểm tra hình ảnh.

Giới hạn: đây không phải trình duyệt hoặc GPU thật; không chứng minh bố cục trên từng màn hình, thao tác chạm, hiệu năng GPU hay chứng nhận tiêu chuẩn kỹ thuật. Cần thử trực tiếp trên thiết bị giảng dạy trước khi sử dụng.
