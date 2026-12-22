# Luma

Luma mở thẳng vào Designer với hai màn Thiết bị (Fan Builder) và Ánh sáng (Field). Các cửa sổ Hub, RGB, Display, Monitor, Fan và Studio vẫn hoạt động độc lập. Mỗi ứng dụng có cửa sổ riêng. Các cửa sổ dùng chung một thiết bị mô phỏng trong tiến trình chính Electron.

**Bản này chỉ có thiết bị ảo.** Không dò USB, không mở cổng COM, không đọc cảm biến máy, không điều khiển quạt hoặc LED thật. Sơ đồ và mẫu đã lưu nằm trong bộ nhớ cục bộ của Electron tại `.cache/local`. Trạng thái điều khiển trực tiếp của hub ảo chỉ tồn tại trong phiên. Đóng hết cửa sổ sẽ kết thúc tiến trình.

## Chạy tại D:\Code\Luma

Nhấp đúp `luma.cmd` hoặc mở PowerShell trong thư mục này.

```powershell
.\luma.cmd start
.\luma.cmd start --app=fan
.\luma.cmd dev
.\luma.cmd verify
```

- `start` mở bản đã build. Có thể thay fan bằng designer, hub, rgb, display, monitor hoặc studio.
- `dev` biên dịch lại rồi chạy. Hãy đóng các cửa sổ trước khi build lại để Windows nhả tệp native.
- `verify` kiểm tra kiểu dữ liệu, build, chạy test Rust và Node rồi mở 7 cửa sổ ẩn để kiểm tra IPC. Ảnh kiểm tra nằm trong `.cache/checks`.
- Bản máy này có Rust và pnpm ở `.tools`. Lệnh chỉ thêm công cụ vào PATH trong phiên chạy. Node.js dùng bản có sẵn của máy.

## Dựng quạt và bố trí LED

1. Mở **Thiết bị**. Đặt tên mẫu, chọn mặt nhìn và bật các vùng sáng. Mở mũi tên của từng vùng để chỉnh số lượng, đảo chiều, thay thứ tự hoặc dùng chung địa chỉ với vùng khác. Với dải tự vẽ, đặt ít nhất hai điểm rồi chọn Xong.
2. Chuyển sang **LED View** để xem các điểm ánh sáng và số thứ tự. Dò thứ tự LED chạy tuần tự trên mô hình ảo, có thể tạm dừng và đi từng bước. **Realistic View** ghép các điểm với ảnh nền quạt. Đây là hình minh họa tổng quát.
3. Chọn số lượng rồi **Thêm vào sơ đồ**. Dùng Thư viện để sửa hoặc tạo bản sao một mẫu. Khi lưu thay đổi cho mẫu đang dùng, ứng dụng sẽ hỏi trước khi cập nhật các quạt liên kết. Dải bị xung đột sẽ được bỏ gán.
4. Trong **Ánh sáng**, kéo thả, quét chọn, giữ Shift để chọn thêm hoặc Alt khi nhấp vào một thành viên trong nhóm. Kéo góc dưới phải để chỉnh kích thước. Chọn một quạt để sửa cổng và địa chỉ đầu. Dấu ! là quạt chưa có chỗ trên hub ảo. Hình minh họa ban đầu dùng 10 quạt × 20 địa chỉ. Cổng ảo có tổng sức chứa 280 LED.
5. Chỉnh các mốc màu, hướng và tốc độ. Chọn **Xem thử** để hiển thị khung màu trên hub ảo và xem đồng thời trên Monitor. Tạm dừng để trả quyền hiển thị cho RGB và Studio. Chọn hiệu ứng Theo cổng RGB ảo để quan sát màu gốc trên Field. Cọ tô tay ghi đè từng địa chỉ.
6. Bấm Ctrl + S để lưu. Sơ đồ tự lưu sau mỗi thay đổi. Mẫu đang soạn cần bấm **Lưu mẫu** hoặc **Thêm vào sơ đồ** trước khi đóng.

| Phím | Thao tác |
| --- | --- |
| V, B | Chọn, tô LED |
| R, F | Xoay, lật |
| Space + kéo, cuộn chuột | Di chuyển nền, phóng to và thu nhỏ |
| Ctrl + D, Ctrl + C/V | Nhân bản, sao chép và dán |
| Ctrl + G, Ctrl + Shift + G | Gom và tách nhóm |
| Ctrl + Z, Ctrl + Y | Hoàn tác và làm lại trên sơ đồ |
| Delete, phím mũi tên | Xóa hoặc dịch chuyển |

## Các cửa sổ khác

1. Mở RGB và Display từ Hub. Tô LED số 1 của cổng 1 rồi quan sát màu chữ ở màn hình ảo.
2. Ở Studio, phát hiệu ứng. Mở Monitor để theo dõi khung màu và mức PWM giả lập.
3. Mở Fan. Chọn PWM độc lập để chỉnh riêng từng kênh, PWM chung để kéo cả nhóm, hoặc Chỉ cổng 1 để khóa các kênh còn lại.

## Phát triển trên máy khác

Dùng Node.js 22.12+ hoặc 24+, pnpm 10.32.1 và Rust stable với linker phù hợp. Trên Windows có thể dùng bộ Rust MSVC và Visual Studio Build Tools C++. Khi dùng GNU cần có binutils gồm as và dlltool. Từ thư mục gốc chạy `pnpm install --frozen-lockfile` rồi `pnpm verify` và `pnpm start`. Công cụ riêng của máy và tệp build không nằm trong mã nguồn.

Xem [kiến trúc](docs/architecture.md) để thêm ứng dụng hoặc mô hình thiết bị.
