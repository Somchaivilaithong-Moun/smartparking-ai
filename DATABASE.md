# SmartParking AI · Cơ sở dữ liệu

MySQL 8.4 lưu dữ liệu của một bãi. Máy chủ tính ngày vé theo giờ Việt Nam. Thời hạn giữ ô dùng mili giây Unix.

```mermaid
erDiagram
    users ||--o{ sessions : "đăng nhập"
    users ||--o{ orders : "đăng ký"
    users o|--o{ passes : "sở hữu"
    users o|--o{ events : "thực hiện"
    slots o|--o{ orders : "được chọn"
    slots o|--o| passes : "dành riêng"
    slots ||--o{ visits : "ghi nhận ra vào"
```

| Bảng | Vai trò |
| --- | --- |
| users | Tài khoản, email duy nhất, mật khẩu băm Argon2, cờ quản lý |
| sessions | Mã phiên đã băm, tài khoản, hạn 12 giờ |
| slots | A01–A24, B01–B24, C01–C20. Mỗi ô có trạng thái, người giữ hoặc nguồn ghi nhận, thời hạn và phiên bản |
| orders | Đơn trực tuyến, số tiền tính trên máy chủ, thời điểm xác nhận, ngày bắt đầu và kết thúc |
| passes | Vé hiện tại của từng biển số, có thể gắn một ô riêng duy nhất. Lịch sử đơn trực tuyến nằm trong orders |
| events | Thời gian, tài khoản thao tác và nội dung. Sự kiện tự động không có tài khoản |
| ai_customer_usage | Số lượt OpenAI theo ngày của từng khách |
| ai_usage | Số lượt gửi tới OpenAI theo ngày Việt Nam, độc lập với tài khoản khách |
| visits | Lượt xe ra vào: biển số, ô, loại vé (lượt hoặc tháng), giờ vào, giờ ra, phí đã thu, người ghi nhận |
| payments | Mã thanh toán QR cho đơn vé tháng hoặc lượt xe ra: số tiền, nội dung, hạn hiệu lực, trạng thái, mã tham chiếu ngân hàng |
| garage | Một dòng độc lập lưu vùng camera dạng JSON và số phiên bản toàn bãi |

Khi ghi, máy chủ khóa dòng garage bằng SELECT FOR UPDATE trong giao dịch. Mọi thay đổi trên ô được đối chiếu với phiên bản rev. Hai khách chọn cùng phiên bản của một ô thì chỉ yêu cầu hợp lệ đầu tiên được ghi. Cách khóa chung phù hợp quy mô một bãi nhỏ.

WebSocket thông báo phiên bản mới. Giao diện tải lại trạng thái đã lọc theo quyền qua /api/state. Nếu kết nối bị ngắt, trình duyệt tự thử lại và kiểm tra định kỳ. Khi người dùng đang điền đăng ký, hệ thống giữ nguyên biểu mẫu và máy chủ kiểm tra lại ô khi gửi.
