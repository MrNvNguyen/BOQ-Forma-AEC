# BIM BOQ QS

Ứng dụng web định lượng mô hình Revit (Kiến trúc, Kết cấu, MEPF) theo bộ quy
tắc QS, dành cho người dùng không cài Revit trên máy. Luồng ưu tiên đọc Revit
2024–2027 từ Autodesk Forma Data Management bằng AEC Data Model GraphQL; APS
Model Derivative được giữ làm phương án dự phòng cho Revit 2023 hoặc dự án chưa
kích hoạt AEC Data Model. Ứng dụng quản lý nguồn mô hình, quy tắc, trạng thái xử
lý, truy vết và xuất Excel.

## Trạng thái MVP

- Giao diện tải đồng thời nhiều RVT, gán bộ môn, chỉnh quy tắc và xem BOQ.
- Kết nối Autodesk bằng OAuth 3-legged, chọn Region, Forma Hub, dự án và mô hình
  AEC Data Model đã có; hoặc tải RVT mới trực tiếp vào thư mục Autodesk Docs.
- Chỉ truy vấn các Category có trong bộ quy tắc và đọc từng trang bằng AEC Data
  Model GraphQL, tránh tạo Model Derivative complex job cho luồng Forma.
- Theo dõi trạng thái tạo AEC Data Model sau upload, tự tiếp tục qua cursor và
  hiển thị trạng thái giới hạn tốc độ thay vì làm hỏng phiên phân tích.
- Token Autodesk được mã hóa AES-GCM trong D1, gắn với email người dùng và tự
  làm mới phía máy chủ; Client Secret không xuất hiện ở trình duyệt.
- Luồng mô phỏng hoàn chỉnh để duyệt nghiệp vụ không cần tài khoản Autodesk.
- API tải RVT trực tiếp theo nhiều phần, hỗ trợ tệp tới 2 GB.
- Hàng đợi công việc Revit 2024–2027 cho Forma và Revit 2023–2027 cho APS dự
  phòng, theo dõi trạng thái và tải kết quả JSON.
- Cảnh báo bắt buộc trước khi phân tích; Revit 2027 được đánh dấu cần kiểm tra
  tương thích APS và chất lượng Parameter.
- Đọc Type/Type Name của cấu kiện và cho phép gom khối lượng theo Tầng, Type,
  Tầng + Type, mã công tác hoặc giữ chi tiết theo kích thước.
- Đọc Level của family hosted (Door/Window) từ parameter trực tiếp, Host Level
  và cả hai thứ tự phân cấp Level–Category trong cây APS; loại Family/Type node
  khỏi phép đếm cấu kiện đặt thực tế.
- D1 chỉ lưu metadata công việc và bộ quy tắc; kết quả JSON lớn được lưu trong
  R2 để không vượt giới hạn kích thước dòng của cơ sở dữ liệu.
- Bảng BOQ phân trang 200 dòng; Excel vẫn xuất đầy đủ dữ liệu sau gom.
- Card kết quả dùng toàn bộ chiều rộng cửa sổ; bảng có cột định cỡ, header cố
  định và vùng cuộn thích ứng theo chiều cao màn hình.
- Bộ lọc cấu kiện đa điều kiện theo Category, mã, công tác, Level, Zone, Type,
  kích thước, mô tả, bộ môn, đơn vị và trạng thái. Điều kiện được áp dụng trước
  bước gom tổng nên cấu kiện bị loại không tham gia khối lượng hoặc file Excel;
  sheet `Bộ lọc BOQ` lưu lại dấu vết kiểm tra.
- Rule Engine phân biệt các hệ dùng chung Revit Category bằng tổ hợp Parameter
  (`System Abbreviation`, `System Classification`, `System Type`, `System Name`,
  `Service Type`, `BIM_SYSTEM` và tên tiếng Việt). Danh mục 35 hệ ACMV, Điện,
  Cấp thoát nước và PCCC được chuẩn hóa theo tài liệu màu hệ thống; quy tắc hệ
  cụ thể ưu tiên trước quy tắc Category dự phòng và xuất kèm mã/tên hệ sang BOQ.
- AppBundle C# Revit 2025 đọc Category, Type, Parameter, Level, Zone, Material và
  xuất dấu vết theo Element ID.
- Tách riêng `Mã công tác BIM` và `Mã định mức QS`; mã định mức chưa được xác
  nhận luôn được đánh dấu cần kiểm tra.
- Xuất Excel gồm `BOQ Tổng hợp`, ba sheet bộ môn, `Quy tắc QS` và `Kiểm tra`.
- Xuất và nhập lại bộ quy tắc ánh xạ bằng Excel: mã trùng được cập nhật, mã mới được thêm, các quy tắc khác giữ nguyên.

## Cấu trúc chính

- `app/`: giao diện và API của ứng dụng web.
- `db/`: schema công việc xử lý và quy tắc QS.
- `lib/aps.ts`: xác thực, tải tệp OSS và gọi Model Derivative/Automation API.
- `lib/autodesk-oauth.ts`: OAuth 3-legged, mã hóa và làm mới phiên Autodesk.
- `lib/forma.ts`: Data Management upload, AEC Data Model GraphQL và chuyển dữ
  liệu AEC về cùng cấu trúc BOQ hiện hữu.
- `lib/revit-version.ts`: nhận diện và phân loại tương thích Revit 2023–2027.
- `lib/boq-grouping.ts`: tổng hợp BOQ theo Tầng, Type và các chế độ hiển thị.
- `appbundle/BimBoqExtractor/`: mã C# chạy trong Revit 2025.
- `docs/`: kiến trúc, thiết lập APS và nguyên tắc QS.

## Chạy cục bộ

```bash
npm install
npm run dev
```

Chế độ Forma dùng bộ credential riêng `AUTODESK_OAUTH_CLIENT_ID`,
`AUTODESK_OAUTH_CLIENT_SECRET` của application loại Traditional Web App và
callback OAuth đã đăng ký; xem `docs/FORMA_SETUP.md`. `APS_CLIENT_ID` và
`APS_CLIENT_SECRET` chỉ dành cho APS/Model Derivative dự phòng.
`AUTODESK_SESSION_SECRET` được khuyến nghị để mã
hóa token độc lập với Client Secret. Không lưu bí mật vào mã nguồn.

## Kiểm tra

```bash
npm run lint
npm run build
```

Việc phát hành BOQ chính thức vẫn cần bước kiểm soát của QS/BIM Manager. Bộ mã
định mức phải được phiên bản hóa theo hồ sơ dự án hoặc văn bản hiện hành; không
suy đoán mã khi chưa đọc được tài liệu nguồn. Những công thức phụ thuộc quy ước
dự án, hình học đặc biệt hoặc chất lượng tham số được đánh dấu `Cần kiểm tra`.
