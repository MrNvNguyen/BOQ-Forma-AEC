# Quy ước bộ quy tắc QS

Mỗi rule ánh xạ một nhóm phần tử Revit sang một mã công tác BIM và mã định mức
hoặc mã nhóm theo TT 38/2026/TT-BXD. Các trường bắt buộc là Category, Parameter
nguồn, mã/tên công tác, bộ môn, công thức và ĐVT. Mã nhóm được gán mặc định;
mã chi tiết chỉ được chốt khi Type/Parameter đủ thông tin kỹ thuật.

## Công thức lõi

| Công thức | Cách tính | Phạm vi |
| --- | --- | --- |
| `value` | Quy đổi giá trị parameter từ đơn vị nội bộ Revit sang ĐVT rule | Chiều dài, diện tích, thể tích |
| `count` | Mỗi instance bằng 1 | Cửa, thiết bị, phụ kiện |
| `rebar_weight_ton` | `REBAR_VOLUME × 7,85 t/m³` | Cốt thép có volume hợp lệ |

`factor` được nhân sau khi quy đổi. Không dùng factor để che lỗi mô hình hoặc
thay thế một công thức hình học chưa được kiểm chứng.

## Nguyên tắc ánh xạ

- Ưu tiên BuiltIn Category và BuiltIn Parameter để tránh phụ thuộc ngôn ngữ UI.
- Dùng `FamilyPattern` và `TypePattern` khi cùng Category chứa nhiều nhóm công tác.
- Tách dòng theo `Mã công tác + Mã định mức + Level + BIM_ZONE + ĐVT`.
- Không cộng chung các giá trị khác dimension hoặc khác ĐVT.
- Giá trị thiếu, bằng 0, âm hoặc không đọc được phải tạo warning.
- Một phần tử có thể sinh nhiều công tác hợp lệ, ví dụ tường xây và trát.

## Các rule cần hiệu chỉnh theo doanh nghiệp

- Trát/sơn một hay hai mặt và quy tắc trừ cửa.
- Ván khuôn theo diện tích tiếp xúc bê tông.
- Cấu kiện composite hoặc nhiều lớp vật liệu.
- Co nối, phụ kiện MEP và hệ số hao hụt.
- Phase, Design Option, Workset, Zone và mô hình link.
- Mã định mức/đơn giá doanh nghiệp hoặc bộ mã địa phương.

## Quản lý phiên bản định mức

- `tt38-2026-v1`: bộ mặc định theo Thông tư 38/2026/TT-BXD; tự động gán mã nhóm
  và yêu cầu xác nhận thông số trước khi chọn mã chi tiết.
- `project-pdf-v1`: bộ mã dự án tùy chỉnh theo hồ sơ đã được phê duyệt.
- `vn-general-v1`: quy tắc nội bộ doanh nghiệp, không mặc nhiên là căn cứ pháp lý.

Không trộn mã của hai bộ định mức trong cùng một rule set. Khi thay tài liệu
nguồn, tạo phiên bản mới và lưu ngày hiệu lực/người duyệt trong hồ sơ kiểm soát.

File Excel `Quy tắc ánh xạ` có thể chỉnh ngoài ứng dụng rồi nhập lại. Hệ thống
khớp theo `Mã công tác BIM`, không xóa quy tắc vắng mặt trong file, và từ chối
dòng thiếu trường bắt buộc hoặc điều kiện hệ thống không đủ cặp Parameter/giá trị.
