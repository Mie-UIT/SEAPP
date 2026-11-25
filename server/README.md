# SmartBep Push Reminder Server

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
cp .env.example .env
node server/index.js
```
