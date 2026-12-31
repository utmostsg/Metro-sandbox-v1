# Metro Sandbox

**Chơi ngay: https://utmostsg.github.io/Metro-sandbox-v1/**

Web game sandbox: đặt ga và nối tuyến metro trên bản đồ OpenStreetMap của Việt Nam, xem sơ đồ giản lược, vào sân ga 3D, tìm đường và xuất vé mô phỏng. Chạy hoàn toàn trong trình duyệt, không cần tài khoản.

## Chạy

Cần Node 22 trở lên (đã thử với Node 26.14 trên Windows 11).

```
npm install
npm run dev        # http://localhost:5317
npm run build      # kiểm tra kiểu và đóng gói vào dist/
npm run preview    # chạy bản đóng gói tại http://localhost:5318
npm test           # test logic
npm run e2e        # test trình duyệt, dùng Microsoft Edge có sẵn
```

## Map data

Bản đồ là một file PMTiles (658 MB), không nằm trong mã nguồn. Đặt đường dẫn trong `.env.local`:

```
METRO_PMTILES=D:/MetroSandboxTools/pmtiles/vietnam-z14.pmtiles
```

Tạo lại bằng [pmtiles CLI](https://github.com/protomaps/go-pmtiles). Chọn ngày còn có ở https://maps.protomaps.com/builds:

```
pmtiles extract https://build.protomaps.com/20261230.pmtiles vietnam-z14.pmtiles --bbox=102.0,6.0,117.6,23.5 --maxzoom=14
```

`npm run geo` dựng lại `public/geo/` từ `data-source/`: ranh giới OSM (relation 49915) và nền thế giới Natural Earth.

Khi đưa lên hosting, đặt file tại `/tiles/vietnam.pmtiles`; máy chủ phải hỗ trợ HTTP Range. Đổi địa chỉ ở `TILES_URL` trong `src/data/config.ts`. Nếu khác tên miền thì cần bật CORS.

## Một file HTML

`npm run build:single` tạo `release/Metro-Sandbox.html` (khoảng 43 MB), mở trực tiếp được, không cần mạng hay máy chủ. File kèm bản đồ thu gọn mức zoom 11, đường dẫn đặt ở `METRO_PMTILES_MINI` trong `.env.local`. Tạo bản đồ này từ file lớn:

```
pmtiles extract vietnam-z14.pmtiles mini-z11.pmtiles --region=public/geo/vietnam.json --maxzoom=11
```

Bản đồ thu gọn thiếu phố nhỏ và suối nhỏ. Nút "Nạp bản đồ chi tiết" dùng file 658 MB cho đến khi đóng trang. `node scripts/check-single.mjs` thử file này khi ngắt mạng.

## GitHub Pages

`npm run build:pages` tạo `dist-pages/`, nội dung của nhánh `gh-pages`. Bản này dùng bản đồ mức zoom 12 (74 MB, trình duyệt chỉ tải phần đang xem), đường dẫn đặt ở `METRO_PMTILES_PAGES` trong `.env.local`. GitHub không nhận file trên 100 MB nên không dùng được bản mức 14.

## Cách chơi

1. Đặt tên map, bấm **New Map**.
2. **New Station**: chạm một điểm trên đất liền, đặt tên. Điểm ở ngoài Việt Nam hoặc trên mặt nước bị từ chối kèm lý do.
3. **New Connection**: lần đầu chọn Number hoặc Color cho cả map, chọn tuyến, chạm hai ga, bấm Connect.
4. **Add Path**: nối đường đi bộ giữa hai ga.
5. Chạm ga, bấm **View** để đặt trạng thái. Đủ mọi ga thì mở phần tầng; đủ mọi tầng thì mở **3D View**.
6. Trong 3D: kéo để nhìn trái phải, chọn tầng bằng bảng nút bên trái.
7. **Schematic**: chạm ga hoặc đoạn rồi bấm Delete.
8. **Phone**: cần một ga có chữ "Central". Chọn From và To trên bản đồ, Search, rồi Export Ticket.

Có thể mở nhanh mạng mẫu `tests/fixtures/saigon-demo.metro.json` bằng nút "Mở bản sao lưu".

## Lưu trữ

Tự lưu vào localStorage của trình duyệt. Xóa dữ liệu trang hoặc dùng cửa sổ ẩn danh sẽ mất map, nên hãy dùng nút tải bản sao lưu ở góc trái trên. Nếu bộ nhớ đầy, game báo "Chưa lưu" và giữ nguyên bản lưu trước.

## Màn hình ngang

Điện thoại cầm dọc vẫn thấy game nằm ngang: cả khung được xoay bằng CSS và tọa độ chạm được quy đổi tại một chỗ (`src/ui/viewport.ts`). Game không khóa hướng màn hình của hệ điều hành.

## Mô hình 3D

```
blender --background --factory-startup --python asset-source/blender/build_assets.py
```

Tạo lại `public/3d/*.glb` và file `.blend` (đã chạy với Blender 5.3.1). Bản dev nhận thêm `?hour=0..24` để xem trước giờ trong game và `?now=<epoch ms>` để giả giờ thật.
