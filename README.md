# SmartParking AI · Data Minds

Ứng dụng quản lý, tìm kiếm và đề xuất vị trí đỗ xe thông minh với FastAPI, WebSocket, YOLOv8n-OBB và TiDB Cloud tương thích MySQL. Bản này dùng một dịch vụ Render, một database riêng và nhánh GitHub main. Cấu hình khởi tạo gồm 68 ô; hệ thống triển khai hiện có 72 ô (kiểm tra ngày 26/12/2026).

## Website đang triển khai

- **[Truy cập SmartParking AI](https://smartparking-dataminds.onrender.com/)** — website chính thức của dự án.
- **[Giao diện quản trị](https://smartparking-dataminds.onrender.com/#quanly)** — dành cho tài khoản quản trị đã được cấp quyền.
- **[Kiểm tra số lượng ô đỗ](https://smartparking-dataminds.onrender.com/health)** — số ô theo cấu hình hiện hành.

Khách hàng truy cập website chính và đăng ký hoặc đăng nhập. Dịch vụ Render miễn phí có thể cần thời gian khởi động khi không có lượt truy cập. Thông tin đăng nhập quản trị được cung cấp riêng, không công khai trong kho mã nguồn.

## 1. Đưa mã lên GitHub lần đầu

1. Trên Windows, cài [Git for Windows](https://git-scm.com/download/win) và [Python 3.12](https://www.python.org/downloads/windows/) với tùy chọn thêm Python vào PATH. Giải nén ZIP vào thư mục riêng, chẳng hạn `C:\DuAn\SmartParking`. Không đặt trong thư mục dự án cũ. Mở thư mục chứa render.yaml bằng VS Code. Không cần Docker Desktop nếu chỉ triển khai lên Render.
2. Trên [GitHub](https://github.com/new), tạo kho riêng **Private** tên `smartparking-ai`. Để trống README, .gitignore và license khi tạo. Sao chép đường dẫn HTTPS kết thúc bằng .git.
3. Nhấp đúp **CAP_NHAT_WEB.bat**. Dán đường dẫn đó, kiểm tra tên kho rồi gõ OK. Nhập tên và email tác giả nếu Git hỏi. Đăng nhập GitHub trong trình duyệt khi Git yêu cầu. Không dán mật khẩu hay token vào URL.
4. Tải lại trang GitHub. Phải thấy Dockerfile, render.yaml, main.py và web ở cấp đầu tiên. Nếu chỉ thấy một thư mục bọc ngoài, kiểm tra lại vị trí tạo kho. Không đưa .env lên GitHub.

## 2. Tạo database mới

1. Mở [TiDB Cloud](https://tidbcloud.com/), tạo **Starter**, chế độ **MySQL-compatible**, gói **Free**. Ưu tiên Singapore nếu có. Giữ giới hạn miễn phí, không bật chi trả theo mức sử dụng.
2. Trong SQL Editor, chạy `CREATE DATABASE IF NOT EXISTS smartparking;` rồi dùng database này riêng cho dự án. Ứng dụng tạo bảng ở lần chạy đầu. Không cần nhập schema.sql thủ công.
3. Mở **Connect**, lấy thông tin kết nối công khai qua TLS. Giữ nguyên tên người dùng đầy đủ gồm tiền tố nếu có. Lưu mật khẩu vào trình quản lý mật khẩu. Nếu đang dùng danh sách IP được phép, thêm dải IP outbound của dịch vụ Render theo mục Connect → Outbound trên Render rồi triển khai lại. Không tắt xác minh chứng chỉ.

## 3. Liên kết Render một lần

1. Vào [Render Dashboard](https://dashboard.render.com/) → New → Blueprint. Kết nối GitHub, chỉ cấp quyền cho kho vừa tạo và chọn nhánh main. Dùng render.yaml ở thư mục gốc.
2. Kiểm tra chỉ có một Web Service **Free** ở Singapore. Nếu tên trùng, đổi trường name trong render.yaml trước khi tạo rồi chạy lại CAP_NHAT_WEB.bat. Không đổi tên tài nguyên sau khi đã liên kết nếu chưa kiểm tra tác động.
3. Điền sáu giá trị khi Render hỏi. Chỉ điền trong giao diện Render.

| Biến | Nội dung |
| --- | --- |
| MYSQLHOST | Host từ TiDB, không thêm https:// hay cổng |
| MYSQLUSER | Tên đăng nhập TiDB đầy đủ |
| MYSQLPASSWORD | Mật khẩu của người dùng database |
| MYSQLDATABASE | smartparking |
| ADMIN_EMAIL | Email đăng nhập quản lý |
| ADMIN_PASSWORD | Mật khẩu quản lý riêng ít nhất 12 ký tự, nên dùng mật khẩu ngẫu nhiên |

Cổng mặc định 4000. Nếu Connect hiển thị cổng khác, sửa MYSQLPORT trong render.yaml trước khi đồng bộ. Người quản lý được tạo một lần khi database chưa có quản lý. Đổi biến sau đó không đổi mật khẩu đã lưu.

4. Kiểm tra chi phí dự kiến rồi chọn tạo Blueprint. Khi trạng thái là **Live**, mở đường dẫn HTTPS Render cấp, ghép thêm `/health`. Với cơ sở dữ liệu mới, kết quả khởi tạo là `{"slots":68}`; nếu đã cấu hình lại bãi, đối chiếu số ô thực tế đang hoạt động. Đường dẫn `/live` chỉ kiểm tra ứng dụng đang chạy.
5. Vào trang chính bằng tài khoản quản lý. Mở cửa sổ ẩn danh đăng ký một khách và thử luồng tại mục 2 trong HUONG_DAN.txt. Chỉ gửi đường dẫn trang chính cho thầy. Không gửi mật khẩu quản lý hoặc khóa API. Sau khi bãi ngủ, lần mở đầu có thể chậm. Mở trước buổi thuyết trình và chuẩn bị video dự phòng.

### OpenAI tùy chọn

Mặc định chưa bật. Muốn bật, mở Environment của dịch vụ web trên Render, thêm OPENAI_API_KEY rồi lưu và triển khai lại. Không chèn khóa vào render.yaml, file web hoặc ZIP. Cả hai vai trò có thể hỏi ParkAI. Mặc định không giới hạn số lượt hỏi (chỉ chặn hỏi dồn dập: tối đa 1 câu mỗi 2 giây mỗi tài khoản). Muốn giới hạn để kiểm soát chi phí, đặt OPENAI_DAILY_LIMIT (cả bãi) và OPENAI_CUSTOMER_LIMIT (mỗi khách) là số lượt mỗi ngày; để trống hoặc 0 là không giới hạn. Phí API tính riêng. Chi tiết ở HUONG_DAN.txt mục 4A.

## 4. Cập nhật sau mỗi lần sửa

Lưu code trong VS Code, xem những thay đổi bằng Source Control, rồi nhấp đúp **CAP_NHAT_WEB.bat**. Script tự tạo commit và gửi lên main. Không cần nhập lại URL. Lệnh tương đương trong Terminal là `python publish.py`. Đây là thao tác gửi mã thật. Không đưa dữ liệu cá nhân, ảnh khách hoặc bí mật vào mã.

- Script chỉ chọn các tệp ứng dụng đã liệt kê trong publish.py và các loại tài nguyên web được hỗ trợ. Nếu thêm module Python mới, thêm tên vào allowed và COPY trong Dockerfile. Việc quét khóa chỉ phát hiện một số định dạng. Luôn kiểm tra nội dung trước khi gửi.
- Xem mã commit in ra và đối chiếu với mục Events trên Render. GitHub nhận mã chưa đồng nghĩa Render đã chạy phiên bản mới. Chờ Live và kiểm tra /health.
- Nếu Git báo rejected, mở Source Control trong VS Code, Pull, giải quyết khác biệt với đồng đội rồi chạy lại. Không dùng force push. Nếu mạng gián đoạn, chạy lại script để gửi commit còn chờ.
- Khi cần quay lại, chọn bản triển khai thành công trước trong Render, đồng thời hoàn tác thay đổi tương ứng trên GitHub. Sao lưu dữ liệu riêng trước khi sửa cấu trúc bảng. Triển khai lại code không tự khôi phục database.
- KHOI_DONG.bat dùng cho localhost với Docker. Dữ liệu máy tính, website cũ và TiDB độc lập. Bản mới bắt đầu với 68 ô trống. Kiểm kê và đối soát trước khi sử dụng.

## Chức năng vận hành bãi xe

- **Xe ra vào** (menu Vận hành): nhập biển số để ghi nhận xe vào, hệ thống gợi ý ô trống và tự nhận xe có vé tháng còn hạn. Danh sách xe trong bãi hiển thị giờ vào, thời gian đỗ và tiền tạm tính; bấm **Cho xe ra** để máy chủ tính phí theo giờ ra thực tế và in phiếu thu.
- **Biểu phí vé lượt ô tô**: miễn phí 10 phút đầu, 25.000 đ cho 2 giờ đầu, thêm 10.000 đ mỗi giờ, tối đa 200.000 đ mỗi 24 giờ. Xe có vé tháng còn hạn không mất phí. Đổi biểu phí tại `TARIFF` trong main.py.
- **Báo cáo**: doanh thu vé lượt và vé tháng theo ngày (7/14/30 ngày), lưu lượng xe vào theo giờ, thời gian đỗ trung bình, lịch sử ra vào có tìm biển số và **Xuất Excel** (CSV UTF-8 mở trực tiếp bằng Excel).
- Giao diện khách hàng có menu 7 mục: Trang chủ, Tìm chỗ đỗ (sơ đồ trực tiếp và ParkAI đề xuất ô theo quãng đường hợp lệ từ cổng vào (40%), độ dễ vào ô (25%), ô bên cạnh trống (20%) và lối đi bộ (15%)), Xe của tôi, Vé tháng (đăng ký và gia hạn, ngày mới cộng tiếp từ hạn cũ), Thanh toán và hóa đơn, Lịch sử (gửi xe, đặt chỗ, giao dịch), Hỗ trợ. Trên điện thoại dùng thanh điều hướng dưới với nút Thêm.
- **Thanh toán chuyển khoản QR**: khách đăng ký vé tháng chọn Chuyển khoản QR, quét mã bằng điện thoại để mở màn hình ngân hàng MindsBank, xác thực vân tay và chuyển tiền. Hệ thống tự đối soát theo mã đơn và kích hoạt vé ngay, không cần quản lý bấm xác nhận. Khi cho xe ra, quản lý chọn Tiền mặt hoặc Chuyển khoản QR; khách quét mã, thanh toán xong phiếu thu tự hiện.
- MindsBank là ngân hàng giả lập dùng cho đồ án: không kết nối ngân hàng thật, không có tiền thật. Mã QR chứa đường dẫn `/pay/<mã>` của chính website nên điện thoại cần mở được địa chỉ web (dùng bản Render HTTPS khi thuyết trình). Hãy nêu rõ điều này khi trình bày với giảng viên.
- Chân trang (footer) có ở cả giao diện quản lý và khách hàng: bảng giá, hướng dẫn, quy định, liên hệ. Thông tin địa chỉ, hotline và email trong footer là thông tin minh họa, sửa tại biến `contact` trong web/ops.js.

## Phạm vi và kiểm thử

Cấu hình một tiến trình Uvicorn. Khi ghi dữ liệu, ứng dụng thông báo cho các kết nối đang mở và tính lại mốc hết hạn tiếp theo. Lúc khởi động, hệ thống dọn các lượt giữ quá hạn trước khi nhận khách. Máy chủ ngủ không chạy tác vụ nền. Xác nhận thu tại quầy là thủ công. Dùng dữ liệu học tập, xem nguồn và điều kiện sử dụng ảnh camera ở cuối HUONG_DAN.txt trước khi chia sẻ công khai.

Chỉ chạy smoke.py và test_openai.py trên database kiểm thử trống. Các bài kiểm thử có ghi dữ liệu. Không chạy trên TiDB đang gửi cho thầy.
