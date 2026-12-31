# Fashion Shop

Website quản lý bán hàng thời trang đa kênh, gồm cửa hàng trực tuyến, bán tại quầy (POS), quản lý đơn hàng, sản phẩm, kho và báo cáo. Giao diện dùng Next.js, React và TypeScript. API viết bằng C# trên ASP.NET Core 9, dữ liệu lưu trong MongoDB.

**Chạy trên Windows 10/11 x64.** Sau khi cài đủ bốn phần mềm bên dưới, giải nén mã nguồn, nhấp đúp **start.cmd** rồi mở [Fashion Shop](http://127.0.0.1:3000). Dự án chạy cục bộ, không cần thuê máy chủ, đăng ký MongoDB Atlas hay dùng dịch vụ gửi email trả phí.

## 1. Cài phần mềm trên laptop mới

Kết nối Internet để tải bộ cài và các thư viện lần đầu. Dùng tài khoản Windows có quyền cài phần mềm.

| Phần mềm | Cách cài |
|---|---|
| [Node.js 24](https://nodejs.org/dist/latest-v24.x/) | Chọn tệp kết thúc bằng `-x64.msi`. Giữ tùy chọn cài npm và thêm vào PATH. |
| [.NET SDK 9](https://dotnet.microsoft.com/download/dotnet/9.0) | Trong phần SDK 9.0, chọn Windows x64. Cần SDK để biên dịch API, chỉ cài Runtime sẽ thiếu lệnh build. |
| [MongoDB Community Server 9.0](https://www.mongodb.com/try/download/community) | Chọn phiên bản 9.0, Windows x64, gói MSI. Cài vào đường dẫn mặc định. MongoDB Compass là công cụ xem dữ liệu tùy chọn. |
| [Mailpit](https://github.com/axllent/mailpit) | Mở PowerShell bằng tài khoản sẽ chạy dự án và thực hiện lệnh dưới đây để cài hộp thư thử nghiệm. |

```powershell
winget install --id axllent.mailpit --exact
```

Đóng rồi mở lại PowerShell. Kiểm tra từng dòng sau.

```powershell
node --version
npm.cmd --version
dotnet --list-sdks
Test-Path 'C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe'
Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\axllent.mailpit_*\mailpit.exe"
```

Kết quả cần có Node.js v24.x, số phiên bản npm, một dòng SDK 9.0.xxx, giá trị `True` và đường dẫn đến `mailpit.exe`. Nếu MongoDB nằm ở thư mục khác, sửa đường dẫn đến `mongod.exe` trong `db.ps1` cho đúng với máy.

## 2. Lấy mã nguồn

Chọn một trong hai cách sau.

- **Dùng ZIP** — Tải [mã nguồn nhánh main](https://github.com/Krad05/Fashion-Shop/archive/refs/heads/main.zip) hoặc dùng tệp `Fashion-Shop-Source.zip` được cung cấp. Nhấp chuột phải → **Extract All**. Mở thư mục con chứa trực tiếp `start.cmd`, `package.json`, `app` và `Api`. Không chạy từ bên trong tệp nén.
- **Dùng Git** — Nếu đã cài [Git](https://git-scm.com/download/win), mở PowerShell tại thư mục muốn lưu dự án và chạy:

```powershell
git clone https://github.com/Krad05/Fashion-Shop.git
cd Fashion-Shop
```

Nên đặt dự án trong thư mục có quyền ghi, ví dụ `C:\Projects\Fashion-Shop`. Các lệnh tiếp theo chạy tại thư mục chứa `start.cmd`. Có thể gõ `powershell` vào thanh địa chỉ File Explorer ở thư mục đó và nhấn Enter.

## 3. Khởi động lần đầu và những lần sau

1. Nhấp đúp **start.cmd** hoặc chạy `.\start.cmd` trong PowerShell. Chỉ chọn một cách.
2. Lần đầu, chờ npm tải thư viện và .NET khôi phục các gói NuGet. Sau đó chương trình khởi tạo MongoDB, nạp dữ liệu mẫu, mở Mailpit, biên dịch API và chạy giao diện. Không cần chạy riêng `seed.cjs` hay nhập CSV.
3. Khi Next.js báo sẵn sàng, giữ cửa sổ đang chạy và mở các địa chỉ dưới đây trong Chrome. Lần mở trang đầu tiên có thể mất thêm thời gian để biên dịch.
4. Những lần sau, chạy lại **start.cmd** từ cùng thư mục để sử dụng dữ liệu đã lưu.

| Thành phần | Địa chỉ | Cách kiểm tra |
|---|---|---|
| Website | http://127.0.0.1:3000 | Trang chủ hiển thị sản phẩm. |
| Swagger | http://127.0.0.1:5088/swagger | Hiển thị danh sách API. |
| API sản phẩm | http://127.0.0.1:5088/api/products | Trình duyệt trả về dữ liệu JSON. |
| Mailpit | http://127.0.0.1:8025 | Mở được hộp thư thử nghiệm. Máy chủ SMTP dùng cổng 1025. |

## 4. Đăng nhập và kiểm tra chức năng

Trên trang chủ, chọn **Đăng nhập / Đăng ký**. Các tài khoản mẫu được tạo khi cơ sở dữ liệu mới được khởi tạo. Mật khẩu chung là **`Fashion@123`** (chữ F viết hoa).

| Vai trò | Email mẫu |
|---|---|
| Quản trị viên | `admin@fashion.vn` |
| Quản lý | `manager@fashion.vn` |
| Nhân viên bán hàng | `sales01@fashion.vn` hoặc `sales02@fashion.vn` |
| Nhân viên kho | `warehouse@fashion.vn` |
| Kế toán | `accountant@fashion.vn` |
| Khách hàng | `customer1@example.com` |

- **Quản trị** — Đăng nhập bằng tài khoản quản trị viên, chọn **Trang quản trị** hoặc **Quản trị cửa hàng** và kiểm tra danh sách sản phẩm.
- **Mua hàng** — Đăng xuất rồi đăng nhập bằng tài khoản khách hàng. Chọn màu, kích thước còn hàng và thêm sản phẩm vào giỏ.
- **Kiểm tra OTP** — Đăng xuất, chọn **Quên mật khẩu**, nhập email đã đăng ký rồi yêu cầu gửi mã. Mở Mailpit và đọc thư mới nhất gửi đến đúng địa chỉ. Thư chỉ xuất hiện trong Mailpit. Nếu hoàn tất đặt lại mật khẩu, lần sau phải dùng mật khẩu mới.

> Tài khoản mẫu được công khai để trình diễn trên localhost. Không dùng dữ liệu cá nhân thật hoặc mở các cổng này ra Internet.

## 5. Dữ liệu trên máy mới

- `db.ps1` chạy MongoDB riêng tại cổng **27028**. Dịch vụ MongoDB mặc định ở cổng 27017 không thay thế tiến trình này.
- `init.cjs` khởi tạo replica set một thành viên tên `fashion`. Sau đó `seed.cjs` tạo dữ liệu mẫu cho từng bộ sưu tập trống và bỏ qua bộ sưu tập đã có dữ liệu.
- Để xem bằng Compass, kết nối với `mongodb://127.0.0.1:27028/?replicaSet=fashion` rồi chọn cơ sở dữ liệu `fashion_shop`.
- Dữ liệu MongoDB nằm trong `data/`, ảnh tải lên nằm trong `Api/wwwroot/uploads/`. Bản ZIP mã nguồn chỉ kèm chương trình tạo dữ liệu mẫu. Đơn hàng, mật khẩu đã thay đổi và ảnh đã tải lên trên máy cũ không tự chuyển sang laptop mới. Hãy sao lưu riêng trước khi chuyển máy. Không xóa thư mục dữ liệu để xử lý lỗi khởi động.

## 6. Dừng và chạy riêng từng phần khi cần

Nhấn **Ctrl+C** trong cửa sổ chạy Next.js để dừng giao diện. API, MongoDB và Mailpit có thể vẫn chạy nền. Có thể chạy lại `start.cmd` để dùng tiếp. Khi cần dừng toàn bộ sau buổi demo, lưu công việc rồi khởi động lại Windows.

Để xem lỗi trực tiếp, dùng các lệnh dưới đây **thay cho** `start.cmd` khi các cổng chưa bị chiếm. Mở hai cửa sổ PowerShell tại thư mục gốc.

**Cửa sổ 1 — chuẩn bị dữ liệu, Mailpit và API**

```powershell
npm.cmd ci
dotnet restore Api
New-Item -ItemType Directory -Force -Path Api/wwwroot/uploads | Out-Null
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\db.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\mail.ps1
dotnet run --project Api --no-launch-profile
```

Chờ API sản phẩm trả về JSON trước khi tiếp tục. Nếu một bước báo lỗi, xử lý lỗi đó trước khi chạy bước kế tiếp.

**Cửa sổ 2 — giao diện**

```powershell
npm.cmd run dev -- -H 127.0.0.1 -p 3000
```

## 7. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Không nhận lệnh node, npm, dotnet hoặc winget | Mở lại PowerShell sau khi cài đặt. Kiểm tra mục 1. Nếu thiếu winget, cài hoặc cập nhật App Installer trong Microsoft Store. |
| Tải thư viện bị gián đoạn, thiếu Next.js | Dừng giao diện, kiểm tra mạng, chạy lại `npm.cmd ci` tại thư mục chứa `package-lock.json`, sau đó chạy `start.cmd`. |
| MongoDB init failed | Kiểm tra đường dẫn `mongod.exe`, quyền ghi thư mục và cổng 27028. Xem `mongo.log`. |
| API stopped, API unavailable hoặc lỗi build | Kiểm tra SDK 9, chạy `dotnet restore Api` rồi `dotnet build Api`. Xem `api-err.log` và `api.log`. |
| Không có OTP | Kiểm tra Mailpit ở cổng 8025, SMTP ở cổng 1025 và email đã đăng ký. Nếu không tìm thấy `mailpit.exe`, cài bằng WinGet theo mục 1 rồi chạy lại dự án. |
| Đăng nhập mẫu thất bại | Kiểm tra chữ hoa trong mật khẩu và xem dữ liệu có được tạo mới không. Chạy lại ứng dụng không đặt lại mật khẩu đã đổi. |
| Port 3000 is already in use hoặc mở nhầm ứng dụng | Kiểm tra tiến trình bằng lệnh bên dưới. Nếu đúng Fashion Shop đang chạy, mở lại trang. Nếu là ứng dụng khác, đóng ứng dụng đó trước khi chạy dự án. |

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3000,5088,27028,8025,1025 -ErrorAction SilentlyContinue |
  Select-Object LocalPort, OwningProcess
```

Đối chiếu cột `OwningProcess` với PID trong **Task Manager → Details**. Nhật ký thường nằm ở `logs/` trong thư mục dự án. Nếu bên cạnh dự án có thư mục `Kiểm thử`, kiểm tra thêm `Kiểm thử/Nhật ký/`.

