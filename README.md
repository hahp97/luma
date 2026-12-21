# Luma

Khung ứng dụng Windows gồm Hub, RGB, Display, Monitor, Fan và Studio. Mỗi ứng dụng có cửa sổ riêng. Các cửa sổ dùng chung một thiết bị mô phỏng trong tiến trình chính Electron.

**Bản này chỉ có thiết bị ảo.** Không dò USB, không mở cổng COM, không đọc cảm biến máy, không điều khiển quạt hoặc LED thật. Thay đổi chỉ nằm trong bộ nhớ. Đóng hết cửa sổ sẽ kết thúc tiến trình.

## Chạy tại D:\Code\Luma

Nhấp đúp `luma.cmd` hoặc mở PowerShell trong thư mục này.

```powershell
.\luma.cmd start
.\luma.cmd start --app=fan
.\luma.cmd dev
.\luma.cmd verify
```

- `start` mở bản đã build. Có thể thay fan bằng hub, rgb, display, monitor hoặc studio.
- `dev` biên dịch lại rồi chạy. Hãy đóng các cửa sổ trước khi build lại để Windows nhả tệp native.
- `verify` kiểm tra kiểu dữ liệu, build, chạy test Rust và Node rồi mở 6 cửa sổ ẩn để kiểm tra IPC. Ảnh kiểm tra nằm trong `.cache/checks`.
- Bản máy này có Rust và pnpm ở `.tools`. Lệnh chỉ thêm công cụ vào PATH trong phiên chạy. Node.js dùng bản có sẵn của máy.

## Thử nhanh

1. Mở RGB và Display từ Hub. Tô LED số 1 của cổng 1 rồi quan sát màu chữ ở màn hình ảo.
2. Ở Studio, phát hiệu ứng. Mở Monitor để theo dõi khung màu và mức PWM giả lập.
3. Mở Fan. Chọn PWM độc lập để chỉnh riêng từng kênh, PWM chung để kéo cả nhóm, hoặc Chỉ cổng 1 để khóa các kênh còn lại.

## Phát triển trên máy khác

Dùng Node.js 22.12+ hoặc 24+, pnpm 10.32.1 và Rust stable với linker phù hợp. Trên Windows có thể dùng bộ Rust MSVC và Visual Studio Build Tools C++. Khi dùng GNU cần có binutils gồm as và dlltool. Từ thư mục gốc chạy `pnpm install --frozen-lockfile` rồi `pnpm verify` và `pnpm start`. Công cụ riêng của máy và tệp build không nằm trong mã nguồn.

Xem [kiến trúc](docs/architecture.md) để thêm ứng dụng hoặc mô hình thiết bị.
