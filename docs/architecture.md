# Kiến trúc Luma 0.13.1

## Đầu ra vật lý trên Windows

Luma mở ở chế độ xem trước. Người dùng chủ động bật riêng LED trong Kết nối và LCD trong LCD Studio. IPC chỉ nhận điều khiển phiên và dữ liệu hình ảnh từ cửa sổ Luma. Main kiểm tra mã thiết bị và cấu hình qua LumaOutput.exe. Tiến trình con C# mở COM hoặc WinUSB độc quyền, không có lệnh điều khiển quạt, bơm hoặc cập nhật firmware. Khi khóa máy, ngủ hoặc thoát, Luma dừng các phiên. Đóng vào khay chỉ ẩn cửa sổ.

- Thanh sáng trong Hiệu ứng áp dụng cho cả 6 cổng. Nếu chưa chỉnh trong phiên này, lần kết nối đầu tiên dùng tối đa 5%. Khi kết nối thành công, thanh sáng hiển thị đúng mức đang phát. Kết nối thất bại giữ nguyên bản xem trước.
- Hub thật dùng 5 dải của bộ dựng và một dải 88 LED bổ sung, lấy màu theo một trong 5 dải hoặc tô riêng. Khung có 368 bộ RGB. Cổng và địa chỉ mô phỏng vẫn giữ cấu trúc 280 LED để đọc các bố trí cũ.
- LCD nhận JPEG kích thước 1600 × 720 qua WinUSB sau khi phản hồi PM 64 và SUB 1. Worker dựng khung truyền riêng và xoay 180° theo hướng đã thử. Luma không thay đổi độ phân giải tài liệu 2400 × 1080.
- Windows cung cấp tên CPU, GPU, phần cứng USB tương thích và tải hệ thống. Bộ đọc sử dụng nvidia-smi cho GPU. Nhiệt CPU ưu tiên mẫu hợp lệ từ dịch vụ LumaCpu trên máy Intel có PawnIO. Nếu thiếu mẫu, Luma thử dữ liệu mới của Jungle Leopard (SystemInfos), sau đó tới TRCC, MSI Afterburner (MAHM), WMI và vùng nhiệt có tên CPU. Xung CPU là trung bình các nhân hoặc ước tính từ bộ đếm Windows. Luma không khởi chạy tiện ích hãng hay cài trình điều khiển. Nếu không có nguồn hợp lệ, ứng dụng hiện dấu gạch ngang.
- Chế độ --smoke chặn cả hai đầu ra thật, không khởi tạo khay và truy vấn hệ thống.

## Luồng dữ liệu

Luma dùng một cửa sổ Electron. Các liên kết nội bộ và cờ --app chuyển tab qua IPC. React giữ trạng thái của từng trình chỉnh sửa. Video LCD và kết nối USB tiếp tục chạy khi chuyển tab. Chế độ dò địa chỉ LED dừng khi rời tab. Chỉ bộ kiểm thử mở thêm cửa sổ mô phỏng để kiểm tra IPC.

- `apps/hub` chứa điểm vào React và định tuyến. Các thư mục còn lại trong `apps` chứa mô-đun độc lập.
- `packages/device-sdk` định nghĩa AppId, Command, Snapshot, Bridge và DeviceDriver.
- `packages/ui` chứa hàm đăng ký nhận trạng thái và các phần tử hiển thị lại được.
- `services/runtime` quản lý cửa sổ và IPC. Preload cung cấp read, send, subscribe, open và sample cho bản xem trước. Renderer không có Node.js. Các quyền thiết bị bị từ chối.
- `drivers/virtual` kiểm tra dữ liệu ngay tại đầu vào, giữ mô hình mô phỏng và áp dụng giới hạn PWM.
- `crates/core` xử lý màu RGB24 bằng số nguyên. `crates/bindings` đưa renderFrame và renderScene sang Node qua napi-rs.
- `tests` kiểm tra các lệnh trên driver mô phỏng dùng mô-đun Rust đã build.

## Ranh giới mô phỏng

RGB dùng năm dải 60, 20, 120, 20 và 60 bóng. Mười kênh PWM là mô hình riêng. Chưa có thông tin xác nhận cách nối dây giữa quạt và cổng PWM. Ba chế độ trong Fan mô phỏng ba giới hạn có thể gặp. PWM là phần trăm chu kỳ điều khiển, không phải số vòng quay đo được. Các giá trị không điều khiển được hiển thị bằng dấu gạch ngang.

Display dựng ảnh, video và thông tin trên canvas LCD ảo. Monitor hiển thị dữ liệu trong ứng dụng. Studio phát cảnh trong worker, với một đồng hồ chung cho các cửa sổ. Renderer dùng bộ giải mã riêng, lấy từng khung theo thời gian của clip ở 24 FPS, mã hóa VP8 bằng WebCodecs rồi đóng gói WebM có chỉ mục tua. Chỉ khi bật xuất màn hình, ảnh JPEG đã mã hóa mới chuyển qua IPC.

## Phiên LED ảo

Electron giữ một DeviceManager dùng chung. Cửa sổ chính quản lý cả hai hub ảo. Ở chế độ mô phỏng và chờ, không gửi gói. Khi người dùng nhận quyền từ chế độ chờ, bộ giả lập kiểm tra cổng còn trống trước khi cho Luma gửi bố trí và khung màu đầu tiên. Một bên giữ cổng thì bên kia bị từ chối. Không tự thử lại, không mở hay đóng ứng dụng bên ngoài.

- `drivers/virtual/src/leopard.ts` mô phỏng hồ sơ mẫu ngoại tuyến. Bộ nhận chấp nhận đúng gói bố trí 34 byte rồi mới cho phép gói màu 849 byte gồm 8 byte đầu, 280 bộ RGB và một byte XOR. Bộ nhận tách khung thành 5 dải để Monitor hiển thị độc lập với dữ liệu nguồn. Không có lệnh PWM, ghi cấu hình bền vững hay giao tiếp USB/COM.
- Đầu vào là màu cuối cùng sau khi điều chỉnh độ sáng. Studio và Field dùng chung mục tiêu 12, 18, 24, 30, 42 hoặc 60 FPS, mặc định 24. Bộ gửi giới hạn số khung trong một giây trượt, giữ tối đa một khung mới nhất, loại màu trùng và bỏ qua các nhịp đã trễ. FPS gửi tính trên các gói RGB hợp lệ mà bộ nhận ảo đã xử lý trong giây vừa qua. Nhật ký lưu tối đa 60 mục, lấy mẫu RGB tối đa một lần mỗi giây trong phiên.
- Mất kết nối, lỗi gói, hết thời gian chờ hoặc lỗi tiến trình giả lập sẽ hủy khung chờ và trả về chế độ chờ. Đóng, tải lại hoặc mất tiến trình hiển thị Monitor trả về mô phỏng. Khoảng chờ 450 ms và quy tắc giữ cổng là giả định để thử phần mềm. Chưa xác minh cơ chế phản hồi, quyền truy cập hoặc tốc độ của hub thật.

## Mở rộng

Để thêm ứng dụng, khai báo AppId và tiêu đề ở device-sdk, đăng ký biểu tượng cùng mô-đun lazy trong Hub, bổ sung kiểm tra cửa sổ và trạng thái. Khi hỗ trợ thêm thiết bị, cần công bố khả năng của từng thiết bị, tách ánh xạ ARGB và PWM, phân quyền theo từng kênh và đảm bảo chỉ runtime sở hữu kết nối. Phiên LED và LCD vật lý phải được mở thủ công.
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

## Packet Lab

Mỗi DeviceManager lưu gói bố trí và tối đa 240 gói RGB gần nhất đã được bộ mô phỏng chấp nhận. Lịch sử độc lập với nhật ký sự kiện. Nhả quyền vẫn giữ bản ghi trong bộ nhớ để xem lại. Nhận quyền lần tiếp theo bắt đầu bản ghi mới. Chỉ Monitor được đọc bản chụp qua IPC.

Định dạng luma.leopard phiên bản 1 lưu mã hub A hoặc B, gói bố trí dạng hex và danh sách khung gồm ms và hex. Thời gian tính từ khung đầu tiên còn lưu, tính bằng mili giây và không giảm. Bộ nhập từ chối toàn bộ tệp nếu một khung sai. Bộ nhận dùng để kiểm tra tệp không chia sẻ trạng thái với hub A hay B.

## Đo hiệu năng

Sau khi build, chạy `.\luma.cmd bench` hoặc `pnpm bench`. Mỗi lượt đo 60 giây sau 1 giây làm nóng, với 280 địa chỉ, một lớp và bốn lớp. Script ghi số khung trả về từ worker, FPS trung bình, khoảng cách khung p95, số khoảng dài hơn 1,5 lần chu kỳ mục tiêu (62,5 ms ở 24 FPS) và mức CPU của tiến trình quy đổi theo một lõi. Đây là phép đo trước khâu vẽ giao diện. Cửa sổ có thể nhận ít khung hơn do giới hạn cập nhật, thu nhỏ hoặc chi phí vẽ.

## Cover dây nguồn và kiểm tra mô phỏng

- Mẫu có thuộc tính `cable` dùng chung hệ tọa độ với quạt. Mỗi dải là một đường cong có mã `wire-i`. Khi nhập JSON, Luma dựng lại mẫu và kiểm tra hình học, thứ tự và liên kết trước khi chấp nhận.
- Với dây zíc zắc, dải lẻ theo chỉ số từ 0 đảo địa chỉ. Pha hiệu ứng theo vị trí hình học để sao băng vẫn chạy cùng chiều trên từng dải. Chế độ song song dùng địa chỉ của dải đầu và bỏ lệch pha.
- Mỗi cover chiếm một khoảng liên tục trên một cổng ảo. Đích `cables` bao gồm các địa chỉ đã gán cho dây. Mẫu trong bộ Cables thêm một lớp vào cảnh đang chỉnh. Chọn mẫu khác thay lớp mẫu dây và giữ các lớp còn lại.
- `virtual:preflight` chỉ nhận yêu cầu từ Monitor. Mỗi lần chạy tạo bộ giả lập và phiên riêng với mốc thời gian nhân tạo. Hai phiên đang mở và bản ghi của chúng không tham gia. Kết quả chỉ đánh giá quy tắc của mô phỏng.

## Alpha 3 · Đường chạy liên thiết bị

- Mẫu dây cũ dùng chiều ngang 88 đơn vị và đường cong theo độ cong ban đầu. Hai điểm điều khiển tùy chọn nằm tại 1/3 và 2/3 chiều ngang. Phép nội suy thay đổi tọa độ, giữ nguyên khóa LED và thứ tự địa chỉ.
- Đường chạy relay xếp các địa chỉ đã chọn của quạt trước các địa chỉ cover, giữ thứ tự cổng và địa chỉ trong mỗi nhóm. Bộ biên dịch giữ nguyên mảng điểm đầu ra và tính vị trí riêng cho từng lớp. Mã đường chạy 2 dùng giá trị 0 cho điểm bị loại và 1 cộng vị trí chuẩn hóa cho điểm được chọn. Mã 0 và 1 giữ mặt nạ nhị phân.
- Trong phép đo 10 giây mỗi lượt trên 280 LED ảo, tiến trình benchmark đạt 23,98 FPS với một lớp và 23,99 FPS với bốn lớp. Bộ nhớ RSS lần lượt là 82,5 và 83,9 MiB. CPU tương ứng 2,03% và 1,88% của một lõi. Các số liệu chỉ phản ánh tiến trình benchmark trên máy thử.
- Trong phép thử riêng với đồng hồ mô phỏng và nguồn 24 FPS, giới hạn 8, 16, 32 và 64 KiB/s cho tốc độ nhận lần lượt 9,6, 19,2, 23,4 và 23,7 FPS. Cả bốn lần ngắt và kết nối lại đều giữ quyền của ứng dụng hãng ảo. Chạy lại bằng lệnh `node --import tsx scripts/bench.ts 10` sau khi build.

## Alpha 4 · Xếp thứ tự Relay

- Mỗi lớp có thể lưu danh sách relay gồm mã thiết bị và cờ đảo chiều. Chỉ các lớp chạy theo đường Relay mới dùng danh sách này. Tệp cũ tiếp tục dùng thứ tự quạt trước, dây sau.
- Bộ biên dịch, bảng chỉnh tuyến và độ trễ từng thiết bị trên timeline dùng chung hàm relaySegments. Mỗi địa chỉ đã chọn thuộc về đúng một nguồn, kể cả khi chọn qua nhánh song song hoặc phản chiếu.
- Thứ tự chỉ thay đổi vị trí lấy mẫu hiệu ứng. Các điểm xuất vẫn theo cổng và địa chỉ. Thiết bị thiếu được bỏ qua và thiết bị mới được nối vào cuối. Khi người dùng sửa tuyến, danh sách lưu lại chỉ gồm các nguồn đang nằm trong phạm vi lớp.

## Alpha 5 · Thư viện tuyến

- Studio lưu tối đa 24 tuyến trong localStorage với khóa luma.studio.routes.1. Cửa sổ đang mở đồng bộ qua sự kiện storage. Mỗi tuyến là một bản sao riêng, không liên kết với cảnh gốc.
- Tệp luma.relay phiên bản 1 có tên và danh sách bước. Mỗi bước chứa mã nguồn, tên hiển thị, loại quạt hoặc dây, số địa chỉ và chiều chạy. Bộ đọc kiểm tra mã trùng, giới hạn 280 địa chỉ và kích thước nhập tối đa 128 KiB.
- Bảng ghép chỉ cho chọn thiết bị cùng loại trong phạm vi lớp hiện tại. Khi áp dụng, các bước đã ghép giữ thứ tự và chiều của tuyến lưu. Các thiết bị còn lại nối cuối theo thứ tự và chiều của lớp hiện tại. Thay đổi đi qua lịch sử hoàn tác của Studio.

## Alpha 6 · Effect Designer

- Hai màu đầu và cuối của lớp là hai đầu gradient. Mảng gradient chứa tối đa 10 điểm bên trong, có tọa độ tăng nghiêm ngặt từ 0 đến 1. Mảng rỗng bật nội suy hai màu. Nếu không có trường này, lớp vẫn dùng hành vi cũ.
- Worker tính tọa độ một lần khi cấu hình thay đổi. Khi phát, worker lấy mẫu bảng màu ở từng LED theo đường chạy và tích phân tốc độ. Hai bảng màu ở các mốc liền kề được lấy mẫu riêng, nên chúng có thể có số điểm khác nhau.
- Worker chuyển màu đã lấy mẫu vào kênh màu đầu của renderTimed. Rust tiếp tục xử lý hiệu ứng, mặt nạ, hòa trộn, màu tô tay và sự kiện nguồn ảo. Lớp gradient mới dùng hiệu ứng màu tĩnh làm nền, chế độ screen và độ mờ 70%.

## Bản 0.13.1 · Windows x64

- Lệnh `pnpm installer` tạo `dist/LumaSetup.exe`, gồm MSI và bộ cài PawnIO 2.2.0 nguyên bản. Khi build, script xác minh chữ ký và mã SHA-256 của PawnIO. Trước khi chạy mỗi gói, trình cài kiểm tra lại mã SHA-256.
- LumaSetup chuyển lựa chọn lối tắt và đăng nhập cho Windows Installer. Sau khi MSI hoàn tất, trình cài chỉ mở PawnIO nếu người dùng đã chọn, máy có CPU Intel và vẫn thiếu driver. Người dùng xác nhận riêng trong bộ cài chính thức. Gỡ Luma sẽ giữ nguyên PawnIO.

## Bản 0.13.0 · Windows x64

- `pnpm installer` đóng gói MSI cho toàn máy. Luma lưu dữ liệu người dùng tại `%APPDATA%\Luma`. Chế độ kiểm thử từ MSI dùng thư mục tạm riêng.
- Dịch vụ `LumaCpu` chỉ chạy khi có yêu cầu và tự dừng sau khoảng 18 giây không có kết nối. Tiến trình Electron chạy với quyền người dùng. Dịch vụ đọc hai thanh ghi nhiệt Intel qua thư viện LibreHardwareMonitor và PawnIO, rồi gửi một mẫu qua kênh cục bộ một chiều. Không có lệnh điều khiển PWM, bơm hoặc thiết bị USB.
- Tổng quan và lớp nhiệt độ trên màn LCD dùng chung mẫu đo. Xem [hướng dẫn kiểm tra](standalone-cpu-temperature.md) để phân biệt nguồn tích hợp với nguồn dự phòng.

## Bản 0.12.0 · Windows x64

- Lệnh pnpm portable tạo ZIP từ Electron cục bộ, giao diện đã build, ba bundle runtime, module Rust, các tệp mẫu và thông báo giấy phép. Bản chạy từ ZIP dùng thư mục Data cạnh Luma.exe. Bản chạy từ source vẫn dùng .cache/local và bài thử chỉ dùng hồ sơ smoke riêng.
- Đã kiểm tra cả source và bản giải nén với bảy cửa sổ ảo. Bài thử mở cảnh Afterglow, chọn lớp Horizon và kiểm tra mốc 8 giây. Thêm mốc cho lớp màu thường giữ nguyên trạng thái không có gradient.
- Phép đo 10 giây trên 280 địa chỉ cho 240 khung ở cả một và bốn lớp. Với bốn lớp có gradient chuyển động, khoảng thời gian khung ở phân vị 95 là 43,99 ms. Tiến trình đo dùng 95,2 MiB RSS và 3,44% một lõi CPU. Đây là tốc độ bộ phát trên máy thử, không phải kết quả đo thiết bị thật.

## LCD Studio và ngôn ngữ

LCD Studio chạy trong tab Màn hình LCD. GIF được giải mã từng khung bằng ImageDecoder rồi lưu một vòng WebM qua MediaRecorder. Canvas vẽ theo kích thước xuất ảnh. Đồng hồ lấy giờ máy, nhiệt độ và tải dùng bộ đếm Windows hoặc dữ liệu thử khi chạy smoke. Cấu hình và ảnh được lưu trong hồ sơ cục bộ. Lệnh caption chỉ chuyển chữ tới thiết bị ảo.

Cửa sổ đồng bộ lựa chọn ngôn ngữ qua localStorage. Bộ chuyển đổi JSX dịch nhãn khi kết xuất, không ghi bản dịch vào dữ liệu cảnh. LCD Studio có từ điển riêng.

Xem [kế hoạch kết nối Leopard](leopard-connection-plan.md) trước khi triển khai trình điều khiển thật.

## Đồng bộ video LCD

IndexedDB giữ tệp nguồn theo UUID, localStorage giữ bản nháp, mẫu LCD và liên kết theo tên cảnh. Khi nhận bản nháp từ cửa sổ khác, renderer bỏ qua sự kiện cũ và không ghi trả lại cùng bản nháp. Màu nhấn lấy từ địa chỉ LED sau khi áp dụng độ sáng. Tùy chọn Studio đồng bộ video theo thời gian của cảnh. Chuyển tab giữ nguyên bộ giải mã.

Video được giải mã cục bộ qua blob URL. Phiên xuất dùng bộ giải mã riêng, chỉ ghi hình từ canvas, tối đa năm phút, không yêu cầu thiết bị thu âm hay camera. Khi hủy hoặc đóng trình chỉnh sửa, phiên ghi dừng và giải phóng luồng. Kiểm thử tạo WebM từ đồ họa canvas trong hồ sơ smoke, sau đó giải mã lại tệp xuất.
