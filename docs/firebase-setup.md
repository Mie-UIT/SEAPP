# Hướng dẫn Cấu hình Đăng nhập Google, Facebook & Đồng bộ Cloud (Firebase)

SmartBếp sử dụng **Firebase Authentication** và **Cloud Firestore** để:
- Cho phép người dùng dùng thử ngay trên máy (chế độ Khách, lưu `LocalStorage`).
- Khi đăng nhập bằng **Google**, **Facebook**, hoặc **Email/Mật khẩu**, toàn bộ tủ lạnh, hồ sơ dinh dưỡng, thực đơn tuần, danh sách đi chợ và báo cáo tuần được đồng bộ lên tài khoản để dùng tiếp trên thiết bị khác.

---

## Bước 1: Tạo Firebase Project
1. Truy cập [Firebase Console](https://console.firebase.google.com/) -> **Create a project** (hoặc **Add project**), đặt tên ví dụ `smartbep-app`.
2. Ở màn hình tổng quan Project, bấm biểu tượng **Web (`</>`)** để đăng ký ứng dụng Web -> copy object `firebaseConfig`.
3. Mở file `src/config/firebaseConfig.js` trong dự án và dán các giá trị `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` vào `FIREBASE_CONFIG`.

---

## Bước 2: Bật Đăng nhập Google, Facebook & Email
Trong Firebase Console -> **Build -> Authentication -> Get started -> Sign-in method**:
1. **Email/Password:** Bật **Enable** -> **Save**.
2. **Google:** Bật **Enable**, chọn email hỗ trợ -> **Save**.
3. **Facebook:**
   - Truy cập [Meta for Developers](https://developers.facebook.com/) -> tạo App (Consumer / Authenticate and request data from users).
   - Bật sản phẩm **Facebook Login**, lấy **App ID** và **App Secret** dán vào Firebase Console.
   - Copy **OAuth Redirect URI** từ Firebase Console (`https://<PROJECT_ID>.firebaseapp.com/__/auth/handler`) dán vào phần *Valid OAuth Redirect URIs* trên Meta Developer.
4. Trong tab **Authentication -> Settings -> Authorized domains**:
   - Đảm bảo đã có `localhost` và tên miền deploy của bạn (ví dụ `mie-uit.github.io`).

---

## Bước 3: Bật Cloud Firestore & Áp dụng Security Rules
1. Trong Firebase Console -> **Build -> Firestore Database -> Create database** (chọn chế độ Production, khu vực `asia-southeast1` Singapore).
2. Vào tab **Rules**, dán nội dung từ file `firestore.rules` ở thư mục gốc dự án rồi bấm **Publish** (hoặc deploy bằng Firebase CLI: `npx firebase-tools deploy --only firestore:rules`).
