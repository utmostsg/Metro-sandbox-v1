# QA, 31/12/2026

Máy thử: Windows 11, GTX 1650, Edge. 21 test logic, 7 luồng trình duyệt và một lượt chạy bản đóng gói đều đạt.

| ID | Kết quả | Bằng chứng |
|---|---|---|
| P01, P02 | Đạt | Tách map, xóa đúng map, tải lại trang, giả lập bộ nhớ đầy |
| M01 | Đạt | Dữ liệu OSM thật: Fansipan, Phú Quốc, Trường Sa Lớn được đặt; sông Sài Gòn, sông Hồng, hồ Gươm, hồ Tây, biển, Phnom Penh bị từ chối |
| M02 | Đạt một phần | Chạm đúng tọa độ ở khung dọc 390×844 giả lập. Chụm hai ngón chưa thử |
| G01 đến G06 | Đạt | Test logic và thao tác thật |
| U01, U02 | Đạt | Thứ tự mở khóa, khóa lại khi đổi |
| T01 đến T05 | Đạt | Khớp số mẫu trong brief: 24.000 VND, 5,7 km, 1284,29 giây; vé qua nửa đêm; vé 3 trang |
| S01, S02 | Đạt | Cùng mô hình, giới hạn 75°, tàu không chạy khi cửa mở, dừng 30 giây |
| S03 | Đạt một phần | Đổi tầng 6 lần không tăng hình học, vào lại được. Dừng khi ẩn tab chưa thử riêng |
| V01 | Đạt | Ảnh lúc 0, 12, 18 giờ; tính liên tục và lặp 72 giờ bằng test logic |
| V02 | Đạt | 1280×720, 844×390, 390×844 |
| B01 | Đạt | Build sạch, không lỗi console |

Hiệu năng đo được: 3D 116 đến 139 FPS ở 1280×720, 36 lệnh vẽ. Mạng 300 ga, 565 đoạn: khoảng 246 ms cho sơ đồ, khoảng 45 ms tìm đường.

## Chưa kiểm chứng
- Điện thoại thật, Safari, Firefox. Bàn phím ảo trong khung xoay chỉ được xử lý trong mã.
- Âm thanh: chạy không lỗi nhưng chưa ai nghe thử.
- Vuốt chụm hai ngón, mất WebGL giữa chừng.

## Giới hạn
- Kết quả kiểm tra mặt nước phụ thuộc dữ liệu OSM; suối chưa được vẽ thì không bị chặn.
- Màu tuyến do ngẫu nhiên nên vẫn có cặp gần nhau.
- Mạng rất dày có thể còn đoạn đè nhau trên sơ đồ; chạm vào sẽ hiện danh sách chọn.
