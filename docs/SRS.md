# Đặc tả yêu cầu phần mềm (SRS) - Sử Việt Hành

Dec 24, 2026

Trường Đại học Lạc Hồng, Khoa Công nghệ Thông tin. Học phần Lập trình ứng dụng web (111102). Nhóm: Nguyễn Diệu Hữu, Nguyễn Huỳnh Duy Thức, Trần Lê Thiện Trung. Bản thảo.

## 1. Giới thiệu

### 1.1. Mục đích tài liệu

Tài liệu đặc tả yêu cầu của Sử Việt Hành, web game 3D cốt truyện phân nhánh để học lịch sử Việt Nam. Nhóm dùng làm căn cứ khi thiết kế, lập trình, kiểm thử và làm ngữ cảnh cho trợ lý AI. Giảng viên dùng để đối chiếu sản phẩm.

### 1.2. Phạm vi

Phạm vi môn học là một chương: trận Bạch Đằng năm 938 (Ngô Quyền). Game đưa ra tình huống 3D và người chơi chọn. Chọn đúng thì đi tiếp. Chọn sai thì xem kết cục kèm giải thích, rồi quay lại điểm chọn.

Ngoài phạm vi: các giai đoạn lịch sử khác, nhiều người chơi, thanh toán, ứng dụng di động. Kiến trúc nội dung cho phép thêm chương mới mà không sửa code.

### 1.3. Thuật ngữ

| Thuật ngữ | Ý nghĩa |
| --- | --- |
| Chương | Một chiến dịch hoặc sự kiện lịch sử chơi trọn vẹn |
| Cảnh | Một tình huống 3D trong chương |
| Điểm chọn | Chỗ người chơi phải quyết định, có từ hai phương án |
| Kết cục | Kết quả của phương án sai, kèm giải thích và nguồn |
| Điểm lưu | Điểm chọn gần nhất mà người chơi đã tới |
| Cờ cần kiểm chứng | Đánh dấu nội dung chưa có nguồn chắc chắn |
| Phiên | Thời gian hệ thống còn nhớ người dùng đã đăng nhập (JWT) |
| B / N | Ưu tiên bắt buộc / nên có |

### 1.4. Tài liệu liên quan

- Mẫu SRS dự án LHU Food (ThS. Nguyễn Minh Phúc).
- File hướng dẫn 6 bước triển khai dự án phần mềm.
- [Bảng actor, hành vi, user story, module](https://docs.google.com/spreadsheets/d/10r4XUPoZ5K-FiEaqOUBgnO-oPTtTm9lZMVBBZA1LQVg/edit). Tab “User story (gọn)” là bản chính.
- [User flow](https://claude.ai/artifact/NGsCoh9osXPbo2kQHzExgy).

## 2. Mô tả tổng quan

### 2.1. Bối cảnh

Học lịch sử qua đọc và trả lời trắc nghiệm dễ khiến người học thụ động. Sử Việt Hành đặt người học vào tình huống, để họ tự quyết định và thấy hệ quả. Đối tượng chính là học sinh.

### 2.2. Mục tiêu sản phẩm

| Mã | Mục tiêu | Cách đo (đề xuất) |
| --- | --- | --- |
| G1 | Người chơi hoàn thành được chương Bạch Đằng | Chơi trọn từ cảnh đầu đến tổng kết |
| G2 | Người chơi hiểu vì sao lựa chọn sai | Mọi kết cục có giải thích và ít nhất một nguồn |
| G3 | Game chạy mượt trên trình duyệt | Tối thiểu 30 FPS trên cấu hình tối thiểu |
| G4 | Thêm chương không sửa code | Nhập nội dung qua trang quản trị là chơi được |

### 2.3. Kiến trúc tổng thể

```text
Trình duyệt
  Next.js (App Router) + Babylon.js (Client Component)
        | HTTPS REST, JWT trong cookie httpOnly
        v
Backend NestJS (Windows Server Khoa) ----> Dịch vụ gửi email
        | chỉ gọi stored procedure
        v
Microsoft SQL Server
```

Ràng buộc kiến trúc: web không kết nối thẳng CSDL; backend chỉ truy cập dữ liệu qua stored procedure có tham số; đáp án chỉ được chấm ở máy chủ.

| Phần | Công nghệ |
| --- | --- |
| Web | Next.js, TypeScript, Tailwind CSS, shadcn/ui |
| 3D | Babylon.js |
| Backend | Node.js, NestJS |
| CSDL | Microsoft SQL Server |
| Kiểm thử | Vitest, Testing Library, Playwright |
| Triển khai | Windows Server của Khoa |

### 2.4. Phân công trong nhóm

| Thành viên | Vai trò chính |
| --- | --- |
| Nguyễn Diệu Hữu | Gameplay 3D |
| Nguyễn Huỳnh Duy Thức | Backend và cơ sở dữ liệu |
| Trần Lê Thiện Trung | Giao diện, nội dung, nguồn lịch sử |

### 2.5. Giả định và ràng buộc

| Mã | Nội dung |
| --- | --- |
| C1 | Ưu tiên trình duyệt máy tính; điện thoại chưa thuộc cam kết (đề xuất) |
| C2 | Người chơi phải xác thực email mới đăng nhập được |
| C3 | Thời gian làm khoảng 3–4 tháng, nhóm 3 người |
| C4 | Mọi thông tin lịch sử phải có nguồn thật hoặc mang cờ cần kiểm chứng |
| C5 | Người dùng có thể dưới 18 tuổi, chỉ thu thập email, tên hiển thị, tiến trình |
| C6 | Trợ lý AI được dùng để sinh mã; prompt chính ghi trong PROMPTS.md |

### 2.6. Đánh giá khả thi

| Mặt | Đánh giá | Rủi ro chính và cách giảm |
| --- | --- | --- |
| Kỹ thuật | Khả thi: web và backend dùng công nghệ đã học | 3D là phần mới; làm bản chơi thử một cảnh trước |
| Thời gian | Khả thi nếu giữ một chương 4–5 cảnh | Thiếu thời gian thì bỏ các phần ưu tiên N |
| Nguồn lực | 3 người, công cụ miễn phí, máy chủ của Khoa | Tài nguyên 3D tốn công; dùng tài nguyên có giấy phép mở |

## 3. Actor và hành vi

### 3.1. Danh sách actor

| Mã | Actor | Loại | Mô tả | Vai trò trong hệ thống |
| --- | --- | --- | --- | --- |
| A1 | Khách | Chính (người) | Chưa đăng nhập | Không có token |
| A2 | Người chơi | Chính (người) | Học sinh đã đăng nhập, chơi chương | player |
| A3 | Biên tập viên | Chính (người) | Soạn nội dung lịch sử | editor |
| A4 | Quản trị viên | Chính (người) | Quản lý người dùng, duyệt, thống kê | admin |
| A5 | Hệ thống | Hệ thống | Xác thực, lưu tiến trình, chấm lựa chọn | Không áp dụng |
| A6 | Dịch vụ email | Hệ thống phụ (bên thứ ba) | Gửi liên kết xác thực và đặt lại mật khẩu | Không áp dụng |

Quan hệ kế thừa: Biên tập viên và Quản trị viên dùng được đăng xuất và hồ sơ như Người chơi. Quản trị viên có mọi hành vi của Biên tập viên.

### 3.2. Hành vi của từng actor

| Actor | Bắt buộc | Nên có |
| --- | --- | --- |
| Khách | Xem trang chủ và danh sách chương, đăng ký, xác thực email, đăng nhập | Đặt lại mật khẩu, chơi thử, xem giới thiệu nhóm và nguồn |
| Người chơi | Đăng xuất, bắt đầu, tiếp tục, chơi lại chương; xem cảnh 3D, lời thoại; chọn phương án; xem kết cục, nguồn; thử lại; tổng kết | Hồ sơ, bộ sưu tập kết cục, cài đặt, phản hồi, giới thiệu chương, xóa tài khoản |
| Biên tập viên | Quản lý chương, cảnh, điểm chọn, kết cục, lời thoại, tóm tắt, nguồn, cờ kiểm chứng; xuất bản, gỡ | Gửi duyệt, xem trước, xóa nội dung, tài nguyên 3D, xử lý phản hồi |
| Quản trị viên | Khóa, mở khóa tài khoản; đổi vai trò | Duyệt nội dung, thống kê, xem tiến trình người chơi |
| Hệ thống | Xác thực, phân quyền, lưu tiến trình, ghi lựa chọn, chấm ở máy chủ, tải trước tài nguyên, kiểm tra WebGL | Ghi log và trang lỗi |
| Dịch vụ email | Gửi email xác thực | Gửi email đặt lại mật khẩu |

### 3.3. Sơ đồ use case tổng quát

```text
┌──────────────────── Sử Việt Hành ─────────────────────┐
Khách ─────────┤ Xem chương · Đăng ký · Xác thực email · Đăng nhập     │
Người chơi ────┤ Chơi chương · Chọn · Xem kết cục · Thử lại · Tổng kết │
Biên tập viên ─┤ Soạn chương, cảnh, điểm chọn, nguồn · Xuất bản        │
Quản trị viên ─┤ Người dùng · Vai trò · Duyệt · Thống kê               │
               └───────────────────────────────────────────────────────┘
Hệ thống: phân quyền, lưu tiến trình, chấm lựa chọn
Dịch vụ email: gửi liên kết xác thực, đặt lại mật khẩu
```

Hai luồng chính (đăng ký, đăng nhập và chơi một chương) được vẽ trong [User flow](https://claude.ai/artifact/NGsCoh9osXPbo2kQHzExgy).

## 4. User stories

### 4.1. Quy ước

Mẫu: Là \<actor>, tôi muốn \<hành động>, để \<giá trị>. Mã US giữ theo tab “User story (gọn)” nên số không liên tục. B là bắt buộc, N là nên có. Tiêu chí chấp nhận của story B ở mục 4.7; bản đầy đủ của cả 54 story nằm trong bảng tính.

### 4.2. Khách (A1)

| Mã | User story | Ưu tiên |
| --- | --- | --- |
| US-01 | Là khách, tôi muốn xem trang giới thiệu và danh sách chương, để biết game dạy gì | B |
| US-02 | Là khách, tôi muốn đăng ký bằng email và mật khẩu, để lưu tiến trình | B |
| US-66 | Là khách, tôi muốn xác thực email sau khi đăng ký, để tài khoản dùng được | B |
| US-03 | Là người có tài khoản, tôi muốn đăng nhập và vào đúng nơi được phép, để chơi tiếp hoặc quản trị | B |
| US-04 | Là khách, tôi muốn đặt lại mật khẩu khi quên, để vào lại tài khoản | N |
| US-05 | Là khách, tôi muốn chơi thử không cần tài khoản, để trải nghiệm trước | N |
| US-63 | Là khách, tôi muốn xem giới thiệu nhóm và danh mục nguồn, để biết nội dung dựa trên đâu | N |

### 4.3. Người chơi (A2)

| Mã | User story (là người chơi, tôi muốn…) | Ưu tiên |
| --- | --- | --- |
| US-06 | đăng xuất, để không ai dùng tài khoản trên máy chung | B |
| US-08 | xem trạng thái từng chương, để biết đã chơi tới đâu | B |
| US-09 | bắt đầu chương mới, để học từ cảnh đầu | B |
| US-10 | tiếp tục từ điểm lưu, để không chơi lại phần đã qua | B |
| US-11 | chơi lại chương, để ôn hoặc thử nhánh khác | B |
| US-12 | xem cảnh 3D và điều khiển, để quan sát như có mặt ở đó | B |
| US-13 | đọc lời thoại, bỏ qua đoạn đã xem, để hiểu bối cảnh | B |
| US-14 | chọn một phương án, để thấy hệ quả quyết định | B |
| US-15 | xem kết cục kèm giải thích khi chọn sai, để hiểu vì sao | B |
| US-16 | xem nguồn tư liệu, để kiểm tra độ tin cậy | B |
| US-17 | thử lại ngay tại điểm chọn, để không chơi từ đầu | B |
| US-18 | xem tổng kết khi hoàn thành, để biết đã học gì | B |
| US-20 | tạm dừng, thoát, tải lại rồi chơi tiếp, để không mất tiến trình | B |
| US-48 | được báo rõ khi thiết bị không chạy được 3D, để biết cách xử lý | B |
| US-07 | xem, sửa hồ sơ và đổi mật khẩu, để giữ tài khoản an toàn | N |
| US-19 | xem lại kết cục đã mở, để ôn bài | N |
| US-21 | chỉnh âm thanh và đồ họa, để chơi mượt | N |
| US-43 | xem giới thiệu bối cảnh chương, để nắm tình hình | N |
| US-46 | gửi phản hồi khi thấy lỗi, để nhóm sửa | N |
| US-47 | xóa tài khoản, để kiểm soát dữ liệu cá nhân | N |
| US-49 | được báo khi mất mạng và chơi tiếp, để không mất công | N |
| US-50 | đăng nhập lại khi hết phiên, để không mất vị trí | N |

### 4.4. Biên tập viên (A3)

| Mã | User story (là biên tập viên, tôi muốn…) | Ưu tiên |
| --- | --- | --- |
| US-23 | tạo và sửa chương, để thêm nội dung không cần sửa code | B |
| US-24 | thêm, sắp xếp cảnh và gắn tài nguyên 3D, để dựng chuỗi cảnh | B |
| US-25 | tạo điểm chọn, phương án đúng/sai và đích đến, để thiết kế nhánh truyện | B |
| US-26 | soạn kết cục sai và giải thích, để người chơi hiểu điều đã xảy ra | B |
| US-27 | quản lý và gắn nguồn tư liệu, để mọi thông tin truy được nguồn | B |
| US-28 | đánh dấu cần kiểm chứng, để thông tin chưa chắc không được xuất bản | B |
| US-60 | soạn lời thoại và chú thích, để người chơi hiểu bối cảnh | B |
| US-61 | soạn giới thiệu và tóm tắt diễn biến thật, để người chơi nắm trước và sau khi chơi | B |
| US-62 | đặt thứ tự và trạng thái hiển thị chương, để danh sách hiển thị đúng | B |
| US-68 | kiểm tra, xuất bản, gỡ chương, để chỉ chương hoàn chỉnh đến người chơi | B |
| US-29 | gửi duyệt nội dung (cùng Quản trị viên duyệt), để nội dung được kiểm tra | N |
| US-30 | xem trước chương như người chơi, để kiểm tra | N |
| US-51 | xóa nội dung thừa, để dọn và sửa sai | N |
| US-52 | quản lý tài nguyên 3D, để gắn đúng vào cảnh | N |
| US-53 | xử lý phản hồi của người chơi, để sửa kịp thời | N |

### 4.5. Quản trị viên (A4)

| Mã | User story (là quản trị viên, tôi muốn…) | Ưu tiên |
| --- | --- | --- |
| US-32 | xem, khóa và mở khóa tài khoản, để quản lý người dùng | B |
| US-33 | đổi vai trò người dùng, để giao đúng quyền | B |
| US-35 | xem thống kê người chơi, để biết họ vướng ở đâu | N |
| US-54 | xem tiến trình một người chơi, để hỗ trợ khi có lỗi | N |

### 4.6. Hệ thống (A5)

| Mã | User story (hệ thống phải…) | Ưu tiên |
| --- | --- | --- |
| US-36 | xác thực và kiểm tra quyền, để chỉ đúng người dùng được chức năng | B |
| US-37 | tự lưu tiến trình tại mỗi điểm chọn, để không mất tiến trình | B |
| US-38 | ghi mỗi lựa chọn, để có dữ liệu tổng kết và thống kê | B |
| US-39 | gửi dữ liệu theo phần và tự chấm, để không lộ đáp án | B |
| US-40 | tải trước tài nguyên 3D và hiện tiến độ, để chuyển cảnh mượt | B |
| US-41 | ghi log và hiện trang lỗi thân thiện, để nhóm sửa được lỗi | N |

### 4.7. Tiêu chí chấp nhận (story B)

| Mã | Khi làm đúng | Khi có lỗi |
| --- | --- | --- |
| US-01 | Khách mở trang chủ thấy mô tả game và chương Bạch Đằng mở | Bấm chương khóa thì không vào được, báo sắp ra mắt |
| US-02 | Dữ liệu hợp lệ thì tạo tài khoản Người chơi, mật khẩu lưu dạng băm | Email trùng, sai định dạng, mật khẩu dưới 8 ký tự hoặc không khớp thì báo tại ô sai |
| US-03 | Tài khoản đã xác thực đăng nhập đúng thì vào danh sách chương | Sai thông tin báo chung; tài khoản khóa hoặc chưa xác thực bị từ chối |
| US-06 | Đăng xuất thì hủy phiên, tiến trình còn nguyên | Bấm Quay lại không xem được trang cần đăng nhập |
| US-08 | Mỗi chương hiện chưa chơi, đang chơi hoặc hoàn thành | Không tải được tiến trình thì có nút Thử lại |
| US-09 | Bấm Bắt đầu thì vào cảnh đầu, chương thành đang chơi | Tải lỗi thì không đổi trạng thái chương |
| US-10 | Tiếp tục đúng điểm lưu, cả trên thiết bị khác | Điểm lưu hỏng thì cho chơi lại từ đầu |
| US-11 | Xác nhận chơi lại thì về cảnh đầu, giữ lịch sử chọn | Bấm Hủy thì không đổi gì |
| US-12 | Camera và nhân vật phản hồi đúng, đạt 30 FPS (đề xuất) | Tài nguyên lỗi thì cho tải lại, không treo |
| US-13 | Lời thoại hiện đúng thứ tự, đúng dấu tiếng Việt | Bấm liên tục không bỏ qua điểm chọn |
| US-14 | Chọn đúng sang cảnh kế, chọn sai tới kết cục | Bấm lặp chỉ ghi lựa chọn đầu tiên |
| US-15 | Kết cục có hệ quả, giải thích và nút Thử lại | Không tải được thì cho quay lại điểm chọn |
| US-16 | Thấy tên tài liệu và trích dẫn; link mở tab mới | Link hỏng thì game và trích dẫn vẫn dùng được |
| US-17 | Thử lại về đúng điểm chọn, ghi số lần thử | Mất mạng vẫn quay về, ghi bù sau |
| US-18 | Hiện số lần sai, kết cục đã gặp, diễn biến thật | Lưu hoàn thành lỗi thì tự thử lại |
| US-20 | Thoát rồi Tiếp tục thì vào lại điểm lưu | Đóng tab đột ngột vẫn còn điểm lưu |
| US-23 | Lưu chương mới ở trạng thái nháp | Thiếu trường bắt buộc thì không lưu |
| US-24 | Cảnh đã lưu dùng được trong game | Xóa cảnh đang được trỏ tới thì cảnh báo |
| US-25 | Từ hai phương án, có đúng/sai và đích thì lưu được | Thiếu phương án đúng hoặc đích thì không lưu |
| US-26 | Kết cục có tiêu đề, hệ quả, giải thích được lưu | Thiếu giải thích thì không lưu |
| US-27 | Nguồn gắn vào nội dung hiện cho người chơi | Xóa nguồn đang dùng thì cảnh báo |
| US-28 | Gắn nguồn rồi gỡ cờ thì xuất bản được | Còn cờ thì chặn xuất bản |
| US-32 | Khóa hoặc mở khóa có hiệu lực ngay | Không tự khóa chính mình |
| US-33 | Quyền mới có hiệu lực ngay | Không hạ quyền quản trị viên cuối cùng |
| US-36 | Phiên hợp lệ, đủ quyền thì được xử lý | Trả 401 khi chưa xác thực, 403 khi thiếu quyền |
| US-37 | Tới điểm chọn thì lưu vị trí | Lưu lỗi thì giữ điểm lưu cũ và thử lại |
| US-38 | Ghi người chơi, phương án, đúng/sai, thời điểm | Gửi lặp chỉ có một bản ghi |
| US-39 | Chỉ trả cảnh, câu hỏi, phương án; chấm ở máy chủ | Chương nháp hoặc không tồn tại trả lỗi, không lộ nội dung |
| US-40 | Tài nguyên tải trước được dùng lại, không lộ đáp án | Tải lỗi thì có nút tải lại |
| US-48 | Trình duyệt có WebGL thì dựng cảnh | Không hỗ trợ thì nêu lý do và cách xử lý |
| US-60 | Lời thoại lưu và hiện đúng thứ tự | Nội dung trống thì không lưu |
| US-61 | Giới thiệu và tóm tắt hiện đúng chỗ | Thiếu tóm tắt thì chặn xuất bản |
| US-62 | Danh sách hiển thị đúng thứ tự và trạng thái | Chương chưa xuất bản không đặt mở được |
| US-66 | Bấm link còn hạn thì tài khoản được xác thực | Link hết hạn hoặc đã dùng thì cho gửi lại |
| US-68 | Đủ điều kiện thì xuất bản, ghi người và thời gian | Thiếu điều kiện thì chặn và liệt kê lỗi |

## 5. Phân tích module và chức năng

### 5.1. Tổng quan module

| Mã | Module | Actor | Số chức năng |
| --- | --- | --- | --- |
| M1 | Tài khoản | Khách, Người chơi | 6 |
| M2 | Chơi game | Khách, Người chơi | 11 |
| M3 | Tiến trình | Người chơi, Hệ thống | 6 |
| M4 | Soạn nội dung | Biên tập viên | 9 |
| M5 | Kiểm duyệt, xuất bản | Biên tập viên, Quản trị viên | 3 |
| M6 | Quản trị, thống kê | Quản trị viên, Biên tập viên | 5 |
| M7 | Nền tảng | Hệ thống | 4 |

### 5.2. M1 - Tài khoản

| Mã | Chức năng | Đầu vào | Xử lý | Đầu ra | US | Ưu tiên |
| --- | --- | --- | --- | --- | --- | --- |
| M1.1 | Đăng ký | Tên, email, mật khẩu, đồng ý điều khoản | Kiểm tra, băm mật khẩu, gán vai trò | Tài khoản chưa xác thực, email xác thực | 02 | B |
| M1.2 | Xác thực email | Liên kết | Kiểm tra hạn, đã dùng | Đã xác thực hoặc gửi lại | 66 | B |
| M1.3 | Đăng nhập, đăng xuất | Email, mật khẩu | Kiểm tra xác thực, khóa, số lần sai; tạo hoặc hủy phiên | Trang theo vai trò hoặc lỗi | 03, 06, 50 | B (US-50: N) |
| M1.4 | Đặt lại mật khẩu | Email, mật khẩu mới | Gửi liên kết dùng một lần | Mật khẩu mới | 04 | N |
| M1.5 | Hồ sơ, đổi mật khẩu | Tên, mật khẩu cũ và mới | Kiểm tra và lưu | Hồ sơ cập nhật | 07 | N |
| M1.6 | Xóa tài khoản | Mật khẩu | Xóa thông tin, ẩn danh số liệu | Tài khoản đã xóa | 47 | N |

### 5.3. M2 - Chơi game

| Mã | Chức năng | Đầu vào | Xử lý | Đầu ra | US | Ưu tiên |
| --- | --- | --- | --- | --- | --- | --- |
| M2.1 | Trang chủ, danh sách chương | Phiên nếu có | Lấy chương và tiến trình | Danh sách theo trạng thái | 01, 08 | B |
| M2.2 | Giới thiệu nhóm, nguồn | Mở trang | Gom nguồn chương đã xuất bản | Trang giới thiệu | 63 | N |
| M2.3 | Chơi thử | Bấm Chơi thử | Không lưu, chấm ở máy chủ | Phần thử, mời đăng ký | 05 | N |
| M2.4 | Bắt đầu chương | Mã chương | Tạo tiến trình, tải cảnh đầu | Giới thiệu, cảnh đầu | 09, 43 | B (US-43: N) |
| M2.5 | Cảnh 3D, điều khiển | Dữ liệu cảnh, thao tác | Dựng cảnh, camera, tương tác | Cảnh phản hồi | 12 | B |
| M2.6 | Lời thoại | Dữ liệu thoại | Hiện theo thứ tự, bỏ qua đã xem | Lời thoại | 13 | B |
| M2.7 | Chọn và chấm | Mã điểm chọn, phương án | Máy chủ chấm | Cảnh tiếp hoặc kết cục | 14, 39 | B |
| M2.8 | Kết cục, thử lại | Kết cục, bấm Thử lại | Hiện giải thích, nguồn; đếm số lần | Điểm chọn dựng lại | 15, 16, 17 | B |
| M2.9 | Tổng kết chương | Tiến trình, lựa chọn | Đánh dấu hoàn thành, tính số lần sai | Màn tổng kết | 18 | B |
| M2.10 | Cài đặt | Âm lượng, đồ họa | Áp dụng, lưu, gợi ý khi máy yếu | Cài đặt mới | 21 | N |
| M2.11 | Phản hồi | Loại, mô tả, vị trí | Kiểm tra, lưu | Xác nhận đã gửi | 46 | N |

### 5.4. M3 - Tiến trình

| Mã | Chức năng | Đầu vào | Xử lý | Đầu ra | US | Ưu tiên |
| --- | --- | --- | --- | --- | --- | --- |
| M3.1 | Lưu tiến trình | Chương, điểm chọn | Ghi điểm lưu, chống ghi đè | Điểm lưu mới nhất | 37 | B |
| M3.2 | Tiếp tục, tạm dừng, thoát | Thao tác người chơi | Đọc điểm lưu, xử lý lỗi | Đúng cảnh đã lưu | 10, 20 | B |
| M3.3 | Chơi lại | Mã chương, xác nhận | Đặt lại, giữ lịch sử | Cảnh đầu | 11 | B |
| M3.4 | Ghi lựa chọn | Phương án, thời điểm | Ghi đúng/sai, chống trùng | Bản ghi | 38 | B |
| M3.5 | Bộ sưu tập kết cục | Chương | Lọc kết cục đã gặp | Danh sách | 19 | N |
| M3.6 | Xử lý mất mạng | Trạng thái kết nối | Báo và gửi lại | Dữ liệu lưu bù | 49 | N |

### 5.5. M4 - Soạn nội dung

| Mã | Chức năng | Đầu vào | Xử lý | Đầu ra | US | Ưu tiên |
| --- | --- | --- | --- | --- | --- | --- |
| M4.1 | Quản lý chương | Tên, mô tả, thời kỳ, thứ tự | Kiểm tra, lưu | Chương nháp | 23, 62 | B |
| M4.2 | Quản lý cảnh | Tài nguyên, thứ tự | Gắn tài nguyên, cảnh báo khi xóa | Chuỗi cảnh | 24 | B |
| M4.3 | Tài nguyên 3D | Tệp, tên | Kiểm tra định dạng, dung lượng | Danh sách tài nguyên | 52 | N |
| M4.4 | Điểm chọn | Phương án, đích | Kiểm tra quy tắc nhánh | Nhánh cốt truyện | 25 | B |
| M4.5 | Kết cục | Tiêu đề, hệ quả, giải thích | Kiểm tra, gắn phương án sai | Kết cục | 26 | B |
| M4.6 | Lời thoại | Người nói, nội dung | Thêm, sửa, xóa, sắp xếp | Lời thoại của cảnh | 60 | B |
| M4.7 | Giới thiệu, tóm tắt | Bối cảnh, diễn biến, nguồn | Lưu, gắn nguồn | Nội dung chương | 61 | B |
| M4.8 | Nguồn, kiểm chứng | Trích dẫn, cờ | Gắn nguồn, đặt hoặc gỡ cờ | Danh sách cần kiểm chứng | 27, 28 | B |
| M4.9 | Xóa nội dung | Mã, xác nhận | Kiểm tra liên kết | Đã xóa hoặc cảnh báo | 51 | N |

### 5.6. M5, M6, M7

| Mã | Chức năng | Đầu vào | Xử lý | Đầu ra | US | Ưu tiên |
| --- | --- | --- | --- | --- | --- | --- |
| M5.1 | Xem trước | Chương nháp | Chạy như người chơi, không ghi | Bản xem trước | 30 | N |
| M5.2 | Kiểm tra, xuất bản, gỡ | Lệnh | Kiểm tra cốt truyện, nguồn, cờ | Chương hiện hoặc ẩn | 68 | B |
| M5.3 | Quy trình duyệt | Gửi, duyệt, từ chối | Đổi trạng thái theo quyền | Xuất bản hoặc trả về | 29 | N |
| M6.1 | Quản lý người dùng | Từ khóa, lệnh khóa | Kiểm tra quyền | Danh sách, trạng thái | 32 | B |
| M6.2 | Đổi vai trò | Người dùng, vai trò | Giữ ít nhất một quản trị viên | Quyền mới | 33 | B |
| M6.3 | Xem tiến trình | Email hoặc tên | Chỉ đọc | Chi tiết tiến trình | 54 | N |
| M6.4 | Thống kê | Dữ liệu chơi | Tính tỉ lệ | Bảng số liệu | 35 | N |
| M6.5 | Xử lý phản hồi | Phản hồi, bộ lọc | Cập nhật trạng thái | Phản hồi đã xử lý | 53 | N |
| M7.1 | Xác thực, phân quyền | Yêu cầu API | Kiểm tra phiên, quyền | Cho xử lý hoặc 401, 403 | 36 | B |
| M7.2 | Tải tài nguyên | Danh sách tài nguyên | Tải trước, lưu đệm | Tiến độ, tài nguyên | 40 | B |
| M7.3 | Kiểm tra thiết bị | Trình duyệt | Kiểm tra WebGL | Vào game hoặc hướng dẫn | 48 | B |
| M7.4 | Lỗi và log | Lỗi, đường dẫn sai | Ghi log, chọn trang lỗi | Trang lỗi thân thiện | 41 | N |

### 5.7. Danh sách màn hình (đề xuất)

| Đường dẫn | Màn hình | Actor |
| --- | --- | --- |
| / | Trang chủ, danh sách chương | A1, A2 |
| /gioi-thieu | Giới thiệu nhóm và nguồn | A1 |
| /dang-ky, /dang-nhap, /xac-thuc, /quen-mat-khau | Tài khoản | A1 |
| /ho-so, /bo-suu-tap | Hồ sơ, kết cục đã mở | A2 |
| /choi/\[chapterId\] | Giới thiệu, cảnh 3D, lựa chọn, kết cục, tổng kết | A2 |
| /quan-tri/chuong | Soạn nội dung, xuất bản | A3, A4 |
| /quan-tri/nguoi-dung, /quan-tri/thong-ke | Người dùng, thống kê | A4 |

## 6. Quy tắc nghiệp vụ

| Mã | Quy tắc | Nơi kiểm tra |
| --- | --- | --- |
| BR-01 | Email là duy nhất | Ràng buộc UNIQUE, thủ tục đăng ký |
| BR-02 | Mật khẩu tối thiểu 8 ký tự, lưu dạng băm bcrypt | Web và API |
| BR-03 | Chỉ tài khoản đã xác thực email mới đăng nhập được | AuthService |
| BR-04 | Đăng nhập sai chỉ báo một thông báo chung | AuthService |
| BR-05 | Sai 5 lần liên tiếp thì khóa tạm 15 phút (đề xuất, ưu tiên N) | AuthService |
| BR-06 | Mã người dùng lấy từ token, không lấy từ dữ liệu gửi lên | Controller |
| BR-07 | Vai trò và trạng thái khóa được đọc lại từ CSDL ở mỗi yêu cầu | Guard |
| BR-08 | Đúng/sai và kết cục không gửi xuống trước khi người chơi chọn | API cảnh |
| BR-09 | Mỗi điểm chọn có từ hai phương án, ít nhất một đúng | Thủ tục xuất bản |
| BR-10 | Phương án đúng dẫn tới cảnh kế hoặc kết thúc chương; phương án sai dẫn tới một kết cục | Thủ tục xuất bản |
| BR-11 | Mỗi kết cục có giải thích và ít nhất một nguồn | Thủ tục xuất bản |
| BR-12 | Chương thiếu tóm tắt diễn biến thật hoặc còn cờ kiểm chứng thì không xuất bản được | Thủ tục xuất bản |
| BR-13 | Người chơi chỉ thấy chương đã xuất bản | Thủ tục đọc nội dung |
| BR-14 | Mỗi người có một bản tiến trình cho mỗi chương | Khóa chính kép |
| BR-15 | Một lần chọn chỉ được ghi một lần, kể cả khi gửi lặp | Ràng buộc UNIQUE theo mã yêu cầu |
| BR-16 | Hệ thống luôn còn ít nhất một quản trị viên | Thủ tục đổi vai trò |

### 6.1. Trạng thái chương

```text
nháp ──(gửi duyệt, N)──> chờ duyệt ──(duyệt)──> đã xuất bản
  ▲                          │                        │
  └────(từ chối kèm lý do)───┘                        │
  └──────────────────(gỡ xuất bản)────────────────────┘
Khi chưa làm quy trình duyệt: nháp ──(xuất bản)──> đã xuất bản
```

### 6.2. Trạng thái tiến trình của người chơi

```text
chưa chơi ──(bắt đầu)──> đang chơi ──(chọn đúng ở điểm cuối)──> hoàn thành
                            ▲                                      │
                            └──────────────(chơi lại)──────────────┘
```

## 7. Dữ liệu (đề xuất)

### 7.1. Các bảng

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| Users | UserId, DisplayName, Email, PasswordHash, Role, IsEmailVerified, IsLocked, FailedLogins, LockedUntil, ConsentAt | Role: player, editor, admin |
| EmailTokens | TokenId, UserId, Type, TokenHash, ExpiresAt, UsedAt | Xác thực, đặt lại mật khẩu |
| Chapters | ChapterId, Title, Description, Era, SortOrder, Visibility, Status, Intro, Summary, StartSceneId, NeedsCheck | Visibility: open, soon, hidden |
| Assets | AssetId, Name, Type, SizeBytes, Path | CSDL chỉ lưu đường dẫn |
| Scenes | SceneId, ChapterId, AssetId, SortOrder, NeedsCheck |  |
| DialogueLines | LineId, SceneId, Speaker, Content, SortOrder, NeedsCheck |  |
| ChoicePoints | ChoicePointId, SceneId, Question |  |
| Options | OptionId, ChoicePointId, Content, IsCorrect, NextSceneId, EndingId, NeedsCheck | NextSceneId trống và đúng = hết chương |
| Endings | EndingId, ChapterId, Title, Consequence, Explanation, NeedsCheck |  |
| Sources | SourceId, Title, Author, Year, PageOrUrl |  |
| ContentSources | SourceId, ContentType, ContentId | Nguồn gắn nhiều nội dung |
| Progress | UserId, ChapterId, ChoicePointId, Status, Version, UpdatedAt | Khóa chính (UserId, ChapterId) |
| ChoiceLogs | LogId, UserId, ChoicePointId, OptionId, IsCorrect, RequestKey, CreatedAt | RequestKey duy nhất |
| Feedbacks | FeedbackId, UserId, Type, Content, ChapterId, SceneId, EndingId, Status, CreatedAt | Ưu tiên N |
| PublishLogs | LogId, ChapterId, UserId, Action, Reason, CreatedAt | Ai xuất bản, gỡ, duyệt |

### 7.2. Quan hệ

```text
Chapters 1──< Scenes 1──< ChoicePoints 1──< Options >──1 Endings
                 │ 1──< DialogueLines                    
Assets 1──< Scenes
Users 1──< Progress >──1 Chapters
Users 1──< ChoiceLogs >──1 Options
Users 1──< EmailTokens, Feedbacks, PublishLogs
Sources 1──< ContentSources
```

### 7.3. Script CSDL

| File | Nội dung |
| --- | --- |
| 01-tables.sql | Bảng, ràng buộc, chỉ mục |
| 02-auth.sql | Thủ tục tài khoản |
| 03-content.sql | Thủ tục soạn nội dung, xuất bản |
| 04-play.sql | Thủ tục chơi, chấm, tiến trình |
| 05-admin.sql | Thủ tục quản trị, thống kê |
| 99-seed.sql | Chương Bạch Đằng mẫu; tài khoản mẫu đã xác thực sẵn |

## 8. Danh mục API (đề xuất)

API trả JSON. Mã lỗi: 400 dữ liệu sai, 401 chưa đăng nhập, 403 thiếu quyền, 404 không tìm thấy, 409 xung đột. Tài liệu Swagger tại /docs.

| Phương thức và đường dẫn | Mô tả | Quyền | Chức năng |
| --- | --- | --- | --- |
| POST /auth/register | Đăng ký | Công khai | M1.1 |
| POST /auth/verify-email, /auth/resend-verification | Xác thực email | Công khai | M1.2 |
| POST /auth/login | Đăng nhập | Công khai | M1.3 |
| POST /auth/logout | Đăng xuất | Đăng nhập | M1.3 |
| POST /auth/forgot-password, /auth/reset-password | Đặt lại mật khẩu | Công khai | M1.4 |
| GET, PATCH, DELETE /me | Hồ sơ, xóa tài khoản | Đăng nhập | M1.5, M1.6 |
| GET /chapters | Danh sách chương | Công khai | M2.1 |
| POST /chapters/:id/start, /continue, /restart | Bắt đầu, tiếp tục, chơi lại | player | M2.4, M3.2, M3.3 |
| GET /scenes/:id | Cảnh, câu hỏi, phương án (không có đáp án) | player | M2.5, M2.6 |
| POST /choice-points/:id/answer | Gửi lựa chọn, nhận kết quả | player | M2.7, M3.1, M3.4 |
| GET /chapters/:id/summary | Tổng kết | player | M2.9 |
| GET /chapters/:id/endings | Kết cục đã mở | player | M3.5 |
| POST /feedbacks | Gửi phản hồi | player | M2.11 |
| /admin/chapters, /scenes, /choice-points, /endings, /dialogues, /sources, /assets | Thêm, sửa, xóa nội dung | editor, admin | M4 |
| POST /admin/chapters/:id/publish, /unpublish | Xuất bản, gỡ | editor, admin | M5.2 |
| GET /admin/users; PATCH /admin/users/:id | Khóa, đổi vai trò | admin | M6.1, M6.2 |
| GET /admin/stats | Thống kê | admin | M6.4 |
| GET /health | Kiểm tra hệ thống | Công khai | Vận hành |

Dự án không dùng sự kiện thời gian thực, nên Socket.IO chưa có trong thiết kế.

## 9. Yêu cầu phi chức năng

Các con số dưới đây là đề xuất, nhóm xác nhận trước khi kiểm thử.

| Mã | Nhóm | Yêu cầu | Cách kiểm tra |
| --- | --- | --- | --- |
| NFR-01 | Nền tảng | Chạy trên Chrome và Edge bản mới trên máy tính có WebGL | Chơi trọn chương trên hai trình duyệt |
| NFR-02 | Hiệu năng | Tối thiểu 30 FPS trên cấu hình tối thiểu | Đo FPS trong cảnh nặng nhất |
| NFR-03 | Hiệu năng | API chấm lựa chọn phản hồi dưới 1 giây trong mạng Khoa | Log thời gian |
| NFR-04 | Bảo mật | Mật khẩu băm; JWT trong cookie httpOnly; CSDL chỉ cấp quyền EXECUTE cho API | Review mã, kiểm tra quyền SQL |
| NFR-05 | Toàn vẹn | Gửi lặp hoặc nhiều tab không làm sai tiến trình | Kịch bản kiểm thử |
| NFR-06 | Khả dụng | Mất mạng hoặc tải lỗi có thông báo và nút thử lại | Kiểm thử thủ công |
| NFR-07 | Truy cập | Chữ tiếng Việt rõ, tắt được âm thanh, kết quả không chỉ phân biệt bằng màu | Kiểm tra giao diện |
| NFR-08 | Riêng tư | Chỉ thu thập email, tên hiển thị, tiến trình, lựa chọn | Đối chiếu bảng dữ liệu |
| NFR-09 | Bảo trì | CSDL dựng lại được từ script; README hướng dẫn chạy và triển khai | Người ngoài nhóm làm theo |
| NFR-10 | Quy trình | Prompt chính ghi trong PROMPTS.md; người viết giải thích được mã | Review, Demo Day |

## 10. Truy vết và lộ trình

### 10.1. Lộ trình theo sprint (đề xuất)

| Sprint | Buổi | Công việc | User story |
| --- | --- | --- | --- |
| 1 | 1–3 | Khung dự án, CSDL, đăng ký, đăng nhập; thử một cảnh 3D | 01, 02, 03, 06, 36, 66, 48 |
| 2 | 4–6 | Cảnh, lời thoại, chọn và chấm, kết cục, lưu tiến trình | 09, 12, 13, 14, 15, 17, 37, 38, 39 |
| 3 | 7–9 | Trang soạn nội dung, xuất bản, tiếp tục, chơi lại, tổng kết | 08, 10, 11, 16, 18, 20, 23–28, 40, 60–62, 68 |
| 4 | 10–12 | Quản trị người dùng, kiểm thử, triển khai, Demo Day | 32, 33, rồi các story N nếu còn giờ |

### 10.2. Vấn đề chờ quyết định

- Nhóm có hỗ trợ điện thoại hay chỉ máy tính?
- Nhóm xác nhận các con số 30 FPS, 5 lần sai, 15 phút, 8 ký tự?
- Socket.IO có bắt buộc với mọi đề tài không (hỏi thầy)?
- Thu thập dữ liệu người dùng dưới 18 tuổi cần điều kiện gì (hỏi thầy)?
- Sử liệu nào dùng cho chương Bạch Đằng?

### 10.3. Hướng phát triển

- Thêm các chương lịch sử khác, hướng tới đồ án tốt nghiệp.
- Hỗ trợ điện thoại.
- Lớp học cho giáo viên theo dõi tiến trình học sinh.
