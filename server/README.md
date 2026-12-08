# MiauCook Push Reminder Server

Server nhẹ chạy trên Node.js thuần (`node:http`) phục vụ nhắc nhở Web Push khi người dùng đóng ứng dụng/trình duyệt.

## Nguyên tắc bảo mật & riêng tư
- **Chỉ lưu trữ tối thiểu:** Mã thiết bị ẩn danh (`device_id`), đối tượng `subscription` của trình duyệt, và danh sách lịch nhắc `{ fire_at, title, body }`.
- **Không nhận / không lưu hồ sơ cá nhân:** Mọi trường thông tin cá nhân (tên, tuổi, giới tính, cân nặng, chiều cao, danh sách tủ lạnh...) đều bị loại bỏ và không bao giờ gửi lên server.

## API Endpoints
- `GET /health` — Kiểm tra trạng thái server.
- `POST /api/push/register` — Đăng ký thiết bị ẩn danh & Web Push subscription.
  - Body: `{ device_id, subscription, schedules?: [{ fire_at, title, body }] }`
- `PUT /api/push/schedule` — Cập nhật lịch nhắc cho thiết bị đã đăng ký.
  - Body: `{ device_id, schedules: [{ fire_at, title, body }] }`
- `DELETE /api/push/register` — Hủy đăng ký & xóa toàn bộ lịch nhắc của thiết bị.
  - Body: `{ device_id }` (hoặc query `?device_id=...`)

## Chạy thử
```bash
npm run start:push
```

Server mặc định lắng nghe tại `http://localhost:3001`, đúng với địa chỉ Push Server mà ứng dụng sử dụng. Nếu trình duyệt báo `ERR_CONNECTION_REFUSED` tại `/api/push/config`, hãy mở terminal ở thư mục gốc dự án và chạy lệnh trên; giữ terminal đó hoạt động trong khi dùng ứng dụng.

Để bật gửi thông báo Web Push thật, sao chép `.env.example` thành `.env` trong thư mục `server` và cấu hình các khóa VAPID. Server vẫn có thể chạy với cấu hình mẫu, nhưng chức năng Push sẽ chưa được bật.
