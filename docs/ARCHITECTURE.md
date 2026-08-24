# Kiến trúc BIM BOQ QS

## Luồng ưu tiên: Forma + AEC Data Model

1. Người dùng kết nối tài khoản Autodesk bằng OAuth 3-legged của một application
   **Traditional Web App** riêng. Credential của app Server-to-Server chỉ phục
   vụ APS/Model Derivative dự phòng và không được tái sử dụng cho bước đăng nhập.
2. Trình duyệt chọn Region, Forma Hub, dự án và một Element Group đã có, hoặc
   chọn thư mục Autodesk Docs để tải RVT 2024–2027 mới.
3. Với file mới, máy chủ tạo Data Management storage; trình duyệt upload trực
   tiếp bằng signed S3 multipart URL và máy chủ tạo item/version sau khi hoàn tất.
4. Ứng dụng theo dõi `elementGroupExtractionStatusAtTip` cho tới khi AEC Data
   Model được tạo.
5. Máy chủ lấy danh sách Category từ rule đang chọn và truy vấn đúng các
   Instance cần thiết bằng `elementsByElementGroup`, 100 phần tử mỗi trang.
6. Quan hệ AEC `Level`, `Type`, `Family` và các Parameter được chuyển sang cấu
   trúc chuẩn chung; Rule Engine ánh xạ mã, quy đổi đơn vị và cộng dồn kết quả.
7. Cursor, Category index và kết quả tạm được lưu để phiên có thể tiếp tục qua
   nhiều request ngắn; kết quả cuối lưu R2 và xuất Excel như luồng cũ.

## Luồng dự phòng: APS Model Derivative

Revit 2023 hoặc dự án chưa kích hoạt AEC Data Model vẫn dùng OSS multipart và
Model Derivative. Đây là lựa chọn dự phòng vì mỗi lần dịch RVT có thể tiêu thụ
quota complex job. Design Automation vẫn là tùy chọn cho phép tính bắt buộc dùng
Revit DB API.

## Ranh giới tin cậy

- Trình duyệt chỉ nhận URL tải tạm thời và ID công việc.
- APS Client Secret chỉ tồn tại trong biến môi trường phía máy chủ.
- Access/refresh token Autodesk được mã hóa AES-GCM trong D1, gắn với email của
  người dùng và chỉ giải mã phía máy chủ.
- OAuth dùng state cookie HttpOnly, Secure, SameSite=Lax; callback và session
  được ràng buộc với tài khoản ứng dụng hiện tại.
- Mọi truy vấn công việc/rule đều lọc theo email người dùng đã xác thực.
- File RVT gốc không bị sửa; cả hai chế độ chỉ đọc và tạo JSON kết quả.
- Kết quả có `elementTraces` giới hạn để đối chiếu ngược về phần tử Revit.

## Mô hình dữ liệu kết quả

`result.json` gồm:

- `summary`: tổng phần tử, phần tử khớp rule, số dòng BOQ, tỷ lệ ánh xạ.
- `boqRows`: mã công tác, tên, bộ môn, ĐVT, khối lượng, tầng, zone và trạng thái.
- `elementTraces`: Element ID, Unique ID, Category, Family, Type, vật liệu,
  parameter nguồn, giá trị nội bộ và khối lượng đã quy đổi.
- `warnings`: lỗi thiếu parameter, giá trị không dương, category/rule không hợp lệ.

## Giới hạn MVP

- Một RVT cho mỗi công việc; linked model chưa được hợp nhất tự động.
- AEC Data Model hiện áp dụng cho dữ liệu Revit 2024 trở lên và chỉ tạo dữ liệu
  cho file/version được upload hoặc publish sau khi Account Admin kích hoạt.
- AEC Data Model tránh quota Model Derivative complex job nhưng vẫn dùng Data
  Management và GraphQL; cần xử lý point rate limit và thời gian extraction.
- Các phép tính cần Revit DB API, hình học giao cắt hoặc vật liệu chi tiết vẫn
  cần Design Automation hay một pipeline chuyên dụng.
- Công thức chuẩn gồm `value`, `count` và `rebar_weight_ton`.
- Khối lượng ván khuôn, hoàn thiện nhiều lớp, trừ giao cắt và cấu kiện hình học
  đặc biệt phải bổ sung công thức riêng sau khi chốt quy ước QS.
- BOQ đầu ra chưa bao gồm đơn giá và thành tiền theo phạm vi đã thống nhất.
