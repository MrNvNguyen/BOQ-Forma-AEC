# Thiết lập Autodesk Forma / AEC Data Model

## 1. Điều kiện Autodesk

- Tài khoản có quyền truy cập Forma/Autodesk Construction Cloud Hub và dự án.
- Account Admin kích hoạt AEC Data Model cho toàn Hub.
- Sau khi kích hoạt, upload/publish một version RVT 2024 trở lên. File cũ không
  tự sinh AEC Data Model nếu chưa có version mới.
- Chọn đúng vùng dữ liệu trong ứng dụng: `AUS`, `US`, `EMEA`, `IND`, `JPN`,
  `GBR`, `DEU` hoặc `CAN`.

## 2. Tạo ứng dụng OAuth riêng

Luồng Forma cần đăng nhập thay mặt người dùng, vì vậy phải dùng application loại
**Traditional Web App**. Application **Server-to-Server** đang dùng cho Model
Derivative dự phòng không hỗ trợ OAuth 3-legged và sẽ đưa người dùng đến trang
Autodesk `Request error`.

Trong Developer Hub, tạo một application mới, ví dụ
`OneCAD BIM BOQ Forma OAuth`, loại **Traditional Web App**, sau đó:

1. Bật Data Management API và AEC Data Model API.
2. Thêm callback URL chính xác:

   `https://boq.bimonecadvn.com/api/autodesk/callback`

3. Giữ `Client ID` và `Client Secret` phía máy chủ. OAuth sử dụng các scope:
   `data:read data:write data:create`.

## 3. Biến runtime

- `AUTODESK_OAUTH_CLIENT_ID`
- `AUTODESK_OAUTH_CLIENT_SECRET` — secret của Traditional Web App
- `APS_CLIENT_ID`
- `APS_CLIENT_SECRET` — secret của app APS/Model Derivative dự phòng
- `AUTODESK_SESSION_SECRET` — secret ngẫu nhiên tối thiểu 32 byte, khuyến nghị
- `AUTODESK_CALLBACK_URL=https://boq.bimonecadvn.com/api/autodesk/callback`

Không dùng chung Client ID giữa app Server-to-Server và app Traditional Web
App. Việc tách hai bộ credential cũng giúp xoay secret độc lập mà không làm gián
đoạn luồng APS dự phòng.

`APS_BUCKET_KEY` vẫn cần cho chế độ Model Derivative dự phòng, không dùng cho
upload Forma Data Management.

## 4. Nghiệm thu

1. Mở ứng dụng bằng domain chính và nhấn **Kết nối Autodesk**.
2. Chọn đúng Region; xác nhận thấy Hub, dự án và mô hình AEC Data Model.
3. Chạy một mô hình có Door, cột/sàn và MEP; đối chiếu Category, Level, Type,
   System, kích thước, Description và Parameter khối lượng.
4. Thử upload RVT mới vào một thư mục test; xác nhận trạng thái chuyển từ
   `waiting-aec` sang `processing` rồi `completed`.
5. Đối chiếu ít nhất 10 cấu kiện mỗi Category với Revit Schedule trước khi dùng
   BOQ cho hồ sơ phát hành.

## 5. Lưu ý quota

Luồng Forma không gọi Model Derivative translate/manifest/properties nên không
tiêu thụ complex-job quota đang bị chạm. Đây không phải luồng “không API”:
Data Management upload và AEC Data Model GraphQL vẫn có giới hạn riêng. Ứng dụng
phân trang truy vấn, lưu cursor và tự chờ khi GraphQL trả rate limit.
