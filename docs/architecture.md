# Kiến trúc Luma 0.1

## Luồng dữ liệu

Mỗi cửa sổ dùng một trình kết xuất React, chọn mô-đun qua URL hash. Vite tách từng ứng dụng thành một phần mã tải khi mở. Hub dùng chung bố cục và thanh điều hướng với các cửa sổ khác. Một tiến trình Electron giữ trạng thái toàn phiên. Mở lại ứng dụng đã có sẽ đưa cửa sổ đó lên trước.

- `apps/hub` chứa điểm vào React và định tuyến. Các thư mục còn lại trong `apps` chứa mô-đun độc lập.
- `packages/device-sdk` định nghĩa AppId, Command, Snapshot, Bridge và DeviceDriver.
- `packages/ui` chứa hàm đăng ký nhận trạng thái và các phần tử hiển thị lại được.
- `services/runtime` quản lý cửa sổ và IPC. Preload chỉ cung cấp read, send, subscribe và open. Renderer không có Node.js. Các quyền thiết bị bị từ chối.
- `drivers/virtual` kiểm tra dữ liệu ngay tại đầu vào, giữ mô hình mô phỏng và áp dụng giới hạn PWM.
- `crates/core` xử lý màu RGB24 bằng số nguyên. `crates/bindings` đưa hàm renderFrame sang Node qua napi-rs.
- `tests` kiểm tra các lệnh trên driver mô phỏng dùng mô-đun Rust đã build.

## Ranh giới mô phỏng

RGB dùng năm dải 60, 20, 120, 20 và 60 bóng. Mười kênh PWM là mô hình riêng. Chưa có thông tin xác nhận cách nối dây giữa quạt và cổng PWM. Ba chế độ trong Fan mô phỏng ba giới hạn có thể gặp. PWM là phần trăm chu kỳ điều khiển, không phải số vòng quay đo được. Các giá trị không điều khiển được hiển thị bằng dấu gạch ngang.

Display mô phỏng nội dung văn bản. Monitor hiển thị dữ liệu trong ứng dụng. Studio dịch màu theo nhịp 100 ms. Rust chạy đồng bộ trên các dải ngắn. Nếu thêm giải mã video hoặc xử lý khung hình lớn, tách công việc đó khỏi luồng Electron chính.

## Mở rộng

Để thêm ứng dụng, khai báo AppId và tiêu đề ở device-sdk, đăng ký biểu tượng cùng mô-đun lazy trong Hub, bổ sung kiểm tra cửa sổ và trạng thái. Khi hỗ trợ thêm thiết bị, cần công bố khả năng của từng thiết bị, tách ánh xạ ARGB và PWM, phân quyền theo từng kênh và đảm bảo chỉ runtime sở hữu kết nối. Không có đường bật driver thật trong phiên bản này.
## Designer

`apps/hub/src/editor` lưu mẫu vùng sáng riêng với vị trí, phép xoay, lật và địa chỉ của từng quạt. Quạt tham chiếu mẫu qua ID. Mỗi điểm có một chỉ số trong dải địa chỉ liên tục của quạt. Các vùng dùng chung địa chỉ lấy màu của vùng nguồn. Một quạt cần nằm trọn trong một cổng.

Khi xem thử, Field lấy mẫu màu tại tọa độ đã biến đổi, rồi gửi một khung ảo đã kiểm tra kích thước qua IPC. Driver dùng Rust để áp độ sáng khi xuất khung. Chỉ cửa sổ Designer được gửi lớp xem thử. Tạm dừng hoặc đóng cửa sổ bỏ lớp này, giữ nguyên dữ liệu RGB gốc. Chế độ kiểm tra dùng thư mục riêng `.cache/smoke`.
