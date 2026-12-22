# Luma 0.4.0-alpha.4

Luma mở thẳng vào Designer với bốn màn Thiết bị (Fan Builder), Ánh sáng (Field), Tín hiệu và Studio. Các cửa sổ Hub, RGB, Display, Monitor, Fan và Studio vẫn hoạt động độc lập. Mỗi ứng dụng có cửa sổ riêng. Các cửa sổ dùng chung một thiết bị mô phỏng trong tiến trình chính Electron.

**Bản này chỉ có thiết bị ảo.** Không dò USB, không mở cổng COM, không đọc cảm biến máy, không điều khiển quạt hoặc LED thật. Sơ đồ và mẫu đã lưu nằm trong bộ nhớ cục bộ của Electron tại `.cache/local`. Trạng thái điều khiển trực tiếp của hub ảo chỉ tồn tại trong phiên. Đóng hết cửa sổ sẽ kết thúc tiến trình.

## Chạy tại D:\Code\Luma

Nhấp đúp `luma.cmd` hoặc mở PowerShell trong thư mục này.

```powershell
.\luma.cmd start
.\luma.cmd start --app=studio
.\luma.cmd start --app=monitor
.\luma.cmd dev
.\luma.cmd verify
```

- `start` mở bản đã build. Có thể thay studio bằng designer, hub, rgb, display, monitor hoặc studio.
- `dev` biên dịch lại rồi chạy. Hãy đóng các cửa sổ trước khi build lại để Windows nhả tệp native.
- `verify` kiểm tra kiểu dữ liệu, build, chạy test Rust và Node rồi mở 7 cửa sổ ẩn để kiểm tra IPC. Ảnh kiểm tra nằm trong `.cache/checks`.
- Bản máy này có Rust và pnpm ở `.tools`. Lệnh chỉ thêm công cụ vào PATH trong phiên chạy. Node.js dùng bản có sẵn của máy.

## Hub ảo

1. Trong **Studio**, bật một cảnh như Polar Night. Mở **Hub ảo** từ thanh bên Designer hoặc mở Monitor từ Hub. Mặc định Luma chỉ xem trước, chưa gửi dữ liệu đến bộ mô phỏng Leopard.
2. Chọn **Chuyển sang chờ → Nhận quyền LED** để bắt đầu một phiên ảo. Quan sát 5 dải LED, FPS và nhật ký. Cảnh động dùng mức mặc định 24 FPS. Có thể chọn 12, 18 hoặc 24 FPS cho phiên chạy Luma. Màu tĩnh chỉ gửi một lần nên FPS gửi về 0 khi khung không đổi.
3. Để thử tranh quyền, bấm **Nhả quyền → Mở app hãng ảo → Nhận quyền LED**. Luma báo bận và không gửi dữ liệu. Chọn **Thoát app hãng ảo** rồi nhận quyền lại. Các nút này chỉ đổi trạng thái trong bộ nhớ.
4. Trong phiên, thử **Timeout**, **Sai gói**, **Luma lỗi** hoặc **Rút hub ảo**. Sau mỗi lỗi, Luma hủy khung chờ và nhả quyền. Nếu vừa rút, chọn **Cắm lại hub ảo**. Luôn cần bấm nhận quyền lại. Đóng Monitor kết thúc phiên truyền và giữ nguyên cảnh đang phát nếu còn cửa sổ khác.

Mô hình chỉ truyền bố trí và màu LED. Không gửi lệnh PWM. Dây PWM nối xuống main chưa đủ để xác định bên nào đang điều khiển tốc độ thực tế. Bản này không kiểm tra nguồn PWM, phần mềm hãng hoặc phản hồi của firmware.

## Studio

Chọn **Studio → Hyperdrive** để xem vệt sáng chạy từ quạt này sang quạt khác. Chọn lớp **Đuổi màu** rồi chuyển **Đường chạy** từ **Toàn dải LED** sang **Từng quạt** để mỗi fan có một vệt riêng. Hướng 180° đảo hướng đuổi. Thử **Tokyo Drift** để xem hai vệt đuổi hoặc **Polar Night** để phối cực quang với ánh sao.

- Chọn một trong 12 preset hoặc tự phối tối đa 16 lớp. Có 14 hiệu ứng gồm màu tĩnh, sóng màu, nhịp thở, sao băng, gợn sóng, lửa, nhạc, màn hình, đuổi màu, đuổi đôi, cực quang, quét hai chiều, lấp lánh và cầu vồng. Nhạc và màn hình dùng dữ liệu giả lập. Ứng dụng không thu âm hoặc chụp màn hình thật.
- Nhấp một quạt, dùng công cụ chọn LED hoặc chọn phạm vi lớp. Các vùng và quạt dùng chung địa chỉ nhận cùng màu. Màu tô tay trong Field có ưu tiên cao hơn các lớp. Có thể xóa màu tô tay trong Field.
- Kéo để đổi thứ tự lớp, dùng nút mắt để ẩn hoặc S để phát riêng. Điều chỉnh độ mờ, màu, tốc độ và chế độ hòa trộn Normal, Add hoặc Screen. Tua sẽ tạm dừng, nhấn Phát để chạy tiếp.
- **PC ảo** có bốn nút Bật PC, Tắt PC, Ngủ và Đánh thức. Bật và đánh thức quét sáng vào cảnh đang chọn. Tắt quét về đen và giữ đen đến khi phát lại hoặc đánh thức. Ngủ dùng nhịp thở xanh. Các nút này chỉ mô phỏng ánh sáng trong Luma. Không bật, tắt, theo dõi hoặc thay đổi chế độ nguồn của Windows.
- **Lưu** trong Studio lưu theo tên vào thư viện tối đa 24 cảnh. Dùng **Cảnh** để xuất hoặc nhập tệp JSON phiên bản 1. Nếu sơ đồ đích thiếu quạt hoặc vùng, hãy gán lại phạm vi của các lớp được cảnh báo. Tệp cảnh và tệp mẫu quạt là hai định dạng riêng.
- Khi rời Studio, bộ phát tiếp tục chạy trong lúc Luma còn mở. Nháy thử LED và Xem thử trên Field tạm thay thế màu Studio. Nhấn **Dừng** ở Studio để trở về màu thủ công. Lần mở tiếp theo giữ cấu hình gần nhất và chờ lệnh phát.

## Dựng quạt và bố trí LED

1. Mở **Thiết bị**. Đặt tên mẫu, chọn mặt nhìn và bật các vùng sáng. Mở mũi tên của từng vùng để chỉnh số lượng, đảo chiều, thay thứ tự hoặc dùng chung địa chỉ với vùng khác. Với dải tự vẽ, đặt ít nhất hai điểm rồi chọn Xong.
2. Chuyển sang **LED View** để xem các điểm ánh sáng và số thứ tự. Dò thứ tự LED chạy tuần tự trên mô hình ảo, có thể tạm dừng và đi từng bước. **Realistic View** ghép các điểm với ảnh nền quạt. Đây là hình minh họa tổng quát.
3. Chọn số lượng rồi **Thêm vào sơ đồ**. Dùng Thư viện để sửa hoặc tạo bản sao một mẫu. Khi lưu thay đổi cho mẫu đang dùng, ứng dụng sẽ hỏi trước khi cập nhật các quạt liên kết. Dải bị xung đột sẽ được bỏ gán.
4. Trong **Ánh sáng**, kéo thả, quét chọn, giữ Shift để chọn thêm hoặc Alt khi nhấp vào một thành viên trong nhóm. Kéo góc dưới phải để chỉnh kích thước. Chọn một quạt để sửa cổng và địa chỉ đầu. Dấu ! là quạt chưa có chỗ trên hub ảo. Hình minh họa ban đầu dùng 10 quạt × 20 địa chỉ. Cổng ảo có tổng sức chứa 280 LED.
5. Chỉnh các mốc màu, hướng và tốc độ. Chọn **Xem thử** để hiển thị khung màu trên hub ảo và xem đồng thời trên Monitor. Tạm dừng để trả quyền hiển thị cho Studio hoặc RGB. Chọn hiệu ứng Theo cổng RGB ảo để quan sát màu gốc trên Field. Cọ tô tay ghi đè từng địa chỉ.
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

## Hiệu chỉnh LED và đường tín hiệu

**Dùng thử với sơ đồ minh họa**. Mở Tín hiệu, chọn Quạt 01 rồi bấm dấu + trên Quạt 02 và 03. Chọn cổng 01, LED đầu 1 và áp dụng một trong ba cách nối.

| Chế độ | Ba quạt có 20 địa chỉ mỗi quạt |
| --- | --- |
| Nối tiếp | Dùng 60 địa chỉ, lần lượt 1–20, 21–40 và 41–60. |
| Song song | Cả ba đọc 1–20 từ quạt đầu tiên. |
| Mirror | Quạt đầu đọc 1–20, hai nhánh sau đọc 20–1. |

Hai chế độ dùng chung yêu cầu các quạt có cùng số địa chỉ. Tô một bóng trên nhánh phụ trong Field sẽ chỉnh màu ở địa chỉ tương ứng của quạt nguồn. Màu tô riêng trước đó của nhánh phụ sẽ hiện lại khi tách nhánh. Khi gán lại quạt nguồn trên màn Tín hiệu, hãy chọn cả các nhánh của nó. Dùng Hoàn tác hoặc Làm lại để kiểm tra thay đổi. Nhóm vị trí trên Field độc lập với cách nối.

- **Dò địa chỉ**. Chọn một quạt đang gán cổng. Chọn Từng LED hoặc Theo vùng rồi Nháy thử. Chọn một ô trong dải dưới sơ đồ để dò trực tiếp một địa chỉ cổng. Quét tự động chuyển bước sau mỗi 1,3 giây. Dừng dò hoặc rời màn Tín hiệu để trả lại cảnh Studio đang chạy hoặc màu gốc trên hub ảo.
- **Chỉnh thứ tự**. Trong Thiết bị → Hiệu chỉnh thứ tự, kéo thả từng dòng hoặc dùng mũi tên. Có thể chọn trực tiếp một bóng trên hình quạt. Theo vùng gom các LED của từng vùng lại khi di chuyển. Các vùng chung nguồn luôn sáng cùng địa chỉ. Lưu mẫu để áp dụng. Khi sửa mẫu đã dùng, kiểm tra thông báo về các quạt liên kết.
- **Chia sẻ**. Trong Thư viện, nút tải xuống cạnh mỗi mẫu xuất tệp JSON. Nhập mẫu JSON tạo một mẫu mới. Tệp chứa tên, vùng sáng, đường tự vẽ, liên kết vùng và thứ tự LED. Cách nối quạt, tọa độ trên Field và màu tô riêng nằm trong sơ đồ cục bộ.

Các giới hạn trên chỉ mô tả mô hình ảo. Chưa xác minh khả năng hoặc thứ tự LED của hub Leopard.

## Các cửa sổ khác

1. Mở RGB và Display từ Hub. Tô LED số 1 của cổng 1 rồi quan sát màu chữ ở màn hình ảo.
2. Ở Studio, phát hiệu ứng. Mở Monitor để theo dõi khung màu và mức PWM giả lập.
3. Mở Fan. Chọn PWM độc lập để chỉnh riêng từng kênh, PWM chung để kéo cả nhóm, hoặc Chỉ cổng 1 để khóa các kênh còn lại.

## Phát triển trên máy khác

Dùng Node.js 22.12+ hoặc 24+, pnpm 10.32.1 và Rust stable với linker phù hợp. Trên Windows có thể dùng bộ Rust MSVC và Visual Studio Build Tools C++. Khi dùng GNU cần có binutils gồm as và dlltool. Từ thư mục gốc chạy `pnpm install --frozen-lockfile` rồi `pnpm verify` và `pnpm start`. Công cụ riêng của máy và tệp build không nằm trong mã nguồn.

Xem [kiến trúc](docs/architecture.md) để thêm ứng dụng hoặc mô hình thiết bị.
