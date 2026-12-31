# Quyết định

## Chủ dự án đã chốt ngày 31/12/2026
- Dựng mô hình bằng Blender, tải từ blender.org.
- Bản đồ là file riêng Việt Nam cắt từ Protomaps.
- Hệ nhận diện (số hoặc màu) chọn một lần cho mỗi map.
- Giá 8.000 VND mỗi ga đi qua, không tính ga lên tàu.
- Ranh giới giữ nguyên theo OSM. Hệ quả: gồm Trường Sa Lớn, không gồm Hoàng Sa.

## Mặc định tạm, chờ xác nhận
Số liệu nằm trong `src/data/config.ts` trừ khi ghi khác.

| Việc | Giá trị |
|---|---|
| Tên game, chữ ký trên vé | Metro Sandbox, Metro Sandbox Operations |
| Tầng | Ground = G; Underground = B1 đến B9; Sky = L1 đến L9. Hai tuyến được chung tầng |
| Ga chưa có tuyến | Vẫn phải chọn một tầng để mở 3D |
| Nhiều ga Central | Lấy ga gần điểm đi nhất; đúng 100 km vẫn hợp lệ |
| Tốc độ | Đi bộ 4,5 km/h; tàu 35 km/h; cộng 30 giây mỗi ga; đổi tuyến 2 phút |
| Hành trình | Tối đa 3: nhanh nhất, rẻ nhất, ít chuyển nhất; bỏ bản trùng |
| Điểm đi và đến chung ga gần nhất | Đi bộ thẳng giữa hai điểm, miễn phí |
| Vùng đệm mặt nước | Sông 15 m, kênh 10 m, suối 5 m quanh đường tim |
| Màu tuyến số | Ngẫu nhiên từ 19 màu, hết thì sinh thêm; xóa tuyến vẫn giữ màu của số đó |
| Đồng hồ 72 giờ | Lần mở đầu tiên khớp giờ địa phương, dùng chung cho mọi map |
| Góc nhìn 3D | Trái phải 75°, lên xuống 12°, FOV dọc 56° |
| Tàu | Chờ 4 giây, vào 9, dừng 30 (mở 1,5, đợi 27, đóng 1,5), rời 8; nhiều tuyến thì luân phiên |
| Vé | PDF A4 bằng jsPDF, nhúng font Overpass |
| Zoom dữ liệu bản đồ | Mức 14 |

TypeScript dùng bản 6 vì bản 7 không khởi động được trong thư mục có đường dẫn dài trên Windows.
