# Thiết lập APS Model Derivative dự phòng

Luồng chính hiện dùng Forma/AEC Data Model theo `FORMA_SETUP.md`. Tài liệu này
chỉ áp dụng cho Revit 2023, dự án chưa bật AEC Data Model hoặc tình huống cần
Model Derivative/Design Automation.

## 1. Tạo ứng dụng APS

Tạo một APS application và giữ `Client ID`, `Client Secret` ở nơi quản lý bí
mật. Chế độ mặc định sử dụng Data Management và Model Derivative; `code:all`
chỉ cần khi bật Design Automation.

## 2. Tạo OSS bucket

Đặt một bucket key duy nhất toàn APS vào `APS_BUCKET_KEY`. Ứng dụng sẽ tự tạo
bucket với chính sách `transient` ở lần tải file đầu tiên.

## 3. Đọc RVT ngay bằng Model Derivative

Chỉ cần ba biến ở mục 6, ứng dụng có thể dịch RVT, đọc category/parameter và
tổng hợp BOQ. Cách này không cần máy Windows hoặc cài Revit.

## 4. Tùy chọn: build Revit AppBundle

Thực hiện trên máy Windows có Revit 2025 và .NET 8:

```powershell
cd appbundle\BimBoqExtractor
.\package.ps1 -RevitPath "C:\Program Files\Autodesk\Revit 2025"
```

Script tạo `BimBoqExtractor.bundle.zip`. `RevitAPI.dll` chỉ dùng để biên dịch và
không được đóng gói; Revit engine cung cấp DLL tương ứng.

## 5. Tùy chọn: phát hành AppBundle và Activity

1. Tạo AppBundle ID `BimBoqExtractor` với engine `Autodesk.Revit+2025`.
2. Tải archive lên, tạo alias `prod`.
3. Thay `YOUR_APS_NICKNAME` trong `activity.template.json`.
4. Tạo Activity ID `BimBoqExtract` và alias `prod`.
5. Giá trị đầy đủ thường có dạng
   `YOUR_APS_NICKNAME.BimBoqExtract+prod`; dùng giá trị này cho
   `APS_ACTIVITY_ID`.

## 6. Cấu hình runtime

Thiết lập ba biến môi trường phía máy chủ:

- `APS_CLIENT_ID`
- `APS_CLIENT_SECRET` — phải đánh dấu là secret
- `APS_BUCKET_KEY`
- `APS_ACTIVITY_ID` — tùy chọn; khi có, hệ thống dùng Design Automation thay cho
  Model Derivative

Sau khi triển khai lại, `/api/health` phải trả `apsConfigured: true` và
`apsMode: model-derivative` hoặc `design-automation`. Nhãn đầu trang sẽ chuyển
từ `Chế độ mô phỏng` sang `APS RVT Engine`.

## 7. Kiểm thử nghiệm thu

Dùng một RVT 2025 đã loại bỏ dữ liệu nhạy cảm, có tối thiểu tường, sàn, móng,
cột/dầm, cốt thép, ống và ống gió. Đối chiếu tối thiểu:

- Revit Schedule gốc;
- BOQ do ứng dụng xuất;
- 10 phần tử ngẫu nhiên của mỗi Category;
- tình huống thiếu Level, thiếu BIM_ZONE, thiếu parameter và giá trị bằng 0;
- sai khác do opening, join, phase, design option và linked model.
