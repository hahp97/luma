# Kiến trúc Luma 0.6.0

## Luồng dữ liệu

Mỗi cửa sổ dùng một trình kết xuất React, chọn mô-đun qua URL hash. Vite tách từng ứng dụng thành một phần mã tải khi mở. Hub dùng chung bố cục và thanh điều hướng với các cửa sổ khác. Một tiến trình Electron giữ trạng thái toàn phiên. Mở lại ứng dụng đã có sẽ đưa cửa sổ đó lên trước.

- `apps/hub` chứa điểm vào React và định tuyến. Các thư mục còn lại trong `apps` chứa mô-đun độc lập.
- `packages/device-sdk` định nghĩa AppId, Command, Snapshot, Bridge và DeviceDriver.
- `packages/ui` chứa hàm đăng ký nhận trạng thái và các phần tử hiển thị lại được.
- `services/runtime` quản lý cửa sổ và IPC. Preload cung cấp read, send, subscribe, open và sample cho bản xem trước. Renderer không có Node.js. Các quyền thiết bị bị từ chối.
- `drivers/virtual` kiểm tra dữ liệu ngay tại đầu vào, giữ mô hình mô phỏng và áp dụng giới hạn PWM.
- `crates/core` xử lý màu RGB24 bằng số nguyên. `crates/bindings` đưa renderFrame và renderScene sang Node qua napi-rs.
- `tests` kiểm tra các lệnh trên driver mô phỏng dùng mô-đun Rust đã build.

## Ranh giới mô phỏng

RGB dùng năm dải 60, 20, 120, 20 và 60 bóng. Mười kênh PWM là mô hình riêng. Chưa có thông tin xác nhận cách nối dây giữa quạt và cổng PWM. Ba chế độ trong Fan mô phỏng ba giới hạn có thể gặp. PWM là phần trăm chu kỳ điều khiển, không phải số vòng quay đo được. Các giá trị không điều khiển được hiển thị bằng dấu gạch ngang.

Display mô phỏng nội dung văn bản. Monitor hiển thị dữ liệu trong ứng dụng. Studio phát cảnh trong worker, với một đồng hồ chung cho các cửa sổ. Nếu thêm giải mã video hoặc xử lý khung hình lớn, tách công việc đó khỏi luồng Electron chính.

## Phiên LED ảo

Electron giữ một DeviceManager dùng chung. Chỉ cửa sổ Monitor được gửi lệnh quản lý. Ở chế độ mô phỏng và chờ, không gửi gói. Khi người dùng nhận quyền từ chế độ chờ, bộ giả lập kiểm tra cổng còn trống trước khi cho Luma gửi bố trí và khung màu đầu tiên. Một bên giữ cổng thì bên kia bị từ chối. Không tự thử lại, không mở hay đóng ứng dụng bên ngoài.

- `drivers/virtual/src/leopard.ts` mô phỏng hồ sơ mẫu ngoại tuyến. Bộ nhận chấp nhận đúng gói bố trí 34 byte rồi mới cho phép gói màu 849 byte gồm 8 byte đầu, 280 bộ RGB và một byte XOR. Bộ nhận tách khung thành 5 dải để Monitor hiển thị độc lập với dữ liệu nguồn. Không có lệnh PWM, ghi cấu hình bền vững hay giao tiếp USB/COM.
- Đầu vào là màu cuối cùng sau khi điều chỉnh độ sáng. Studio và Field dùng chung mục tiêu 12, 18, 24, 30, 42 hoặc 60 FPS, mặc định 24. Bộ gửi giới hạn số khung trong một giây trượt, giữ tối đa một khung mới nhất, loại màu trùng và bỏ qua các nhịp đã trễ. FPS gửi tính trên các gói RGB hợp lệ mà bộ nhận ảo đã xử lý trong giây vừa qua. Nhật ký lưu tối đa 60 mục, lấy mẫu RGB tối đa một lần mỗi giây trong phiên.
- Mất kết nối, lỗi gói, hết thời gian chờ hoặc lỗi tiến trình giả lập sẽ hủy khung chờ và trả về chế độ chờ. Đóng, tải lại hoặc mất tiến trình hiển thị Monitor trả về mô phỏng. Khoảng chờ 450 ms và quy tắc giữ cổng là giả định để thử phần mềm. Chưa xác minh cơ chế phản hồi, quyền truy cập hoặc tốc độ của hub thật.

## Mở rộng

Để thêm ứng dụng, khai báo AppId và tiêu đề ở device-sdk, đăng ký biểu tượng cùng mô-đun lazy trong Hub, bổ sung kiểm tra cửa sổ và trạng thái. Khi hỗ trợ thêm thiết bị, cần công bố khả năng của từng thiết bị, tách ánh xạ ARGB và PWM, phân quyền theo từng kênh và đảm bảo chỉ runtime sở hữu kết nối. Không có đường bật driver thật trong phiên bản này.
## Designer

`apps/hub/src/editor` lưu mẫu vùng sáng riêng với vị trí, phép xoay, lật và địa chỉ của từng quạt. Quạt tham chiếu mẫu qua ID. Mỗi điểm có một chỉ số trong dải địa chỉ liên tục của quạt. Các vùng dùng chung địa chỉ lấy màu của vùng nguồn. Một quạt cần nằm trọn trong một cổng.

## Hiệu chỉnh và kết nối ảo

- Mẫu v0.1 không có trường `order` dùng thứ tự vùng ban đầu. V0.2 dùng danh sách khóa `zoneId:localIndex`. Vùng chia sẻ dùng khóa của vùng nguồn. Khi thay số lượng LED, những khóa còn hợp lệ giữ nguyên thứ tự và khóa mới được thêm ở cuối. Chỉ số nội bộ bắt đầu từ 0, số hiển thị bắt đầu từ 1.
- `route` kiểm tra toàn bộ lựa chọn trước khi thay đổi sơ đồ. Nối tiếp cấp dải liên tục. Nhánh song song tham chiếu ID quạt nguồn qua `source`. Khi `mirrored` bật, địa chỉ cục bộ i ánh xạ sang n − 1 − i. Chỉ quạt nguồn chiếm chỗ trên cổng và ghi vào khung. Xóa nguồn, mất cổng hoặc thay đổi độ dài không tương thích sẽ bỏ gán nhánh phụ.
- `probeFrame` tạo khung đủ năm dải, chỉ bật các địa chỉ đang dò. Mỗi 650 ms đổi giữa bật và tắt. Dừng dò hoặc rời màn Tín hiệu sẽ bỏ lớp xem thử. Không có kết nối thiết bị vật lý.
- Tệp `luma.fan` phiên bản 1 tối đa 512 KiB có các trường `format`, `version`, `name`, `zones` và `order` tùy chọn. Tối đa 64 vùng, mỗi vùng 1–120 LED. Mỗi dải tùy chỉnh có 2–512 điểm tọa độ 0–100. Khi nhập, kiểm tra đủ vùng chuẩn, khóa duy nhất, nguồn hợp lệ và thứ tự là một hoán vị. Ứng dụng tạo ID mẫu mới, không nhập cổng, lệnh hay đường dẫn tệp.

## Xem thử trên Field

Khi xem thử, Field lấy mẫu màu tại tọa độ đã biến đổi, rồi gửi một khung ảo đã kiểm tra kích thước qua IPC. Driver dùng Rust để áp độ sáng khi xuất khung. Chỉ hai cửa sổ Designer và Studio được gửi lớp xem thử. Tạm dừng hoặc đóng cửa sổ bỏ lớp này, giữ nguyên dữ liệu RGB gốc. Chế độ kiểm tra dùng thư mục riêng `.cache/smoke`.

## Studio và bộ phát

- `studioLayout` gom các điểm theo cổng và địa chỉ. Tọa độ của nguồn quyết định màu theo vị trí. Tất cả các nhánh dùng chung đều đóng góp vào tập đích có thể chọn. Thứ tự toàn dải tăng theo cổng rồi theo địa chỉ và bỏ qua khoảng trống. Quạt chưa gán không tham gia xuất khung.
- `compile` tạo danh sách điểm, lớp và mặt nạ khi cấu hình hoặc sơ đồ đổi. Từng điểm chứa x, y, pha theo quạt, pha toàn dải và màu tô tay. Mỗi lớp chứa 10 tham số và một giá trị bật/tắt cho mỗi điểm. Thứ tự effectIds trong SDK phải khớp Rust. Dữ liệu IPC được kiểm tra trước khi chuyển cho worker.
- `Player` dùng đồng hồ đơn điệu, tối đa một yêu cầu đang xử lý. Phản hồi thuộc cấu hình cũ bị loại bỏ. Worker gọi `renderScene` qua N-API. Chỉ khi đổi cấu hình mới cần gửi lại mảng điểm và lớp. Rust trộn các lớp từ dưới lên, áp màu tô tay rồi áp cảnh nguồn PC ảo. Driver ảo áp độ sáng toàn cục khi đọc.
- Thứ tự ưu tiên là dò LED, xem thử tạm thời trên Field, Studio, RGB thủ công. Runtime theo dõi lớp tạm theo ID cửa sổ và bỏ lớp khi cửa sổ đóng hoặc tải lại. Xem thử 4 mốc màu của Field vẫn được tính cục bộ để giữ hành vi v0.2.
- Cấu hình Studio đang chỉnh lưu ở `.cache/local/studio-v1.json`. Thư viện và sơ đồ dùng localStorage. Tệp `luma.studio` phiên bản 1 chứa `config` với tên, thời lượng 2–120 giây và 1–16 lớp. Không có lệnh hệ thống trong tệp. Các nút PC ảo chỉ gửi lệnh cho Player.

## Timeline và hai hub ảo

Mỗi lớp có thể lưu một track với tối đa 32 mốc. Vị trí mốc tính theo tỷ lệ thời lượng cảnh. Thời gian trễ lớp và khoảng lệch giữa quạt tính bằng giây. Worker tích phân tốc độ theo từng đoạn để việc tua và phát liên tục cho cùng pha. Rust nhận pha, hai màu RGB24 và độ mờ trên từng địa chỉ trước khi trộn lớp. Cảnh v0.5 không có track tiếp tục dùng renderScene. Đích part kết hợp ID quạt với ID vùng, kể cả vùng dùng chung nguồn.

Hai DeviceManager nhận cùng khung sau khi chỉnh độ sáng. Mỗi bên có bộ giới hạn FPS, bộ nhận, trạng thái kết nối và nhật ký riêng. Bộ hẹn giờ chọn hạn gần nhất của cả hai. Gói RGB đang truyền có thời gian chờ bằng độ trễ cộng thời gian truyền 849 byte. Khi mất kết nối, bộ quản lý hủy cả gói đang truyền lẫn khung đang chờ của hub đó.

## Đo hiệu năng

Sau khi build, chạy `.\luma.cmd bench` hoặc `pnpm bench`. Mỗi lượt đo 60 giây sau 1 giây làm nóng, với 280 địa chỉ, một lớp và bốn lớp. Script ghi số khung trả về từ worker, FPS trung bình, khoảng cách khung p95, số khoảng dài hơn 1,5 lần chu kỳ mục tiêu (62,5 ms ở 24 FPS) và mức CPU của tiến trình quy đổi theo một lõi. Đây là phép đo trước khâu vẽ giao diện. Cửa sổ có thể nhận ít khung hơn do giới hạn cập nhật, thu nhỏ hoặc chi phí vẽ.
