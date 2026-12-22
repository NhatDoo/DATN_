# Học Mở / Course Platform

Hệ thống học trực tuyến gồm frontend Next.js và backend NestJS/Prisma.

## Chạy dự án

```bash
cp -n .env.example .env
docker compose up --build
```

- Frontend: `http://localhost:8080`
- Backend API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/docs`

Khi chạy thủ công:

```bash
cd backend
npm install
npm run prisma:generate
npm run start:dev

cd ../frontend
npm install
npm run dev
```

Điền `DATABASE_URL`, `JWT_SECRET` và các cấu hình SMTP/S3/VNPAY cần thiết vào `.env`.

## Swagger và xác thực

Mở `/docs`, chọn **Authorize**, đăng nhập bằng `POST /api/v1/auth/login`, copy `accessToken`, rồi nhập `Bearer <accessToken>`.

### Kịch bản 1: đăng ký và xác nhận tài khoản

1. `POST /api/v1/auth/register` với vai trò học viên hoặc giảng viên.
2. Mở liên kết xác nhận trong email.
3. `POST /api/v1/auth/verify-email` nếu cần xác nhận bằng API.
4. `POST /api/v1/auth/login` để lấy token.

### Kịch bản 2: giảng viên tạo và xuất bản khóa học

1. Đăng nhập tài khoản `INSTRUCTOR`, Authorize token.
2. `POST /api/v1/courses` tạo khóa học.
3. `POST /api/v1/courses/:courseId/sections` tạo chương.
4. `POST /api/v1/courses/sections/:sectionId/lessons` tạo bài học.
5. Upload ảnh/video/tài liệu bằng các endpoint `media`.
6. Gọi endpoint cập nhật/xuất bản khóa học tương ứng trong Swagger.

### Kịch bản 3: học viên học khóa học

1. Đăng nhập học viên và Authorize.
2. `POST /api/v1/learning/enrollments` (hoặc hoàn tất thanh toán VNPAY rồi xác nhận đăng ký).
3. `GET /api/v1/learning/courses/:courseId/progress` xem bài/quiz/certificate.
4. `GET /api/v1/media/lessons/:lessonId/playback` lấy quyền phát bài học.
5. `PATCH /api/v1/learning/lessons/:lessonId/progress` cập nhật tiến độ; bài học hoàn thành khi đạt ngưỡng xem tối thiểu.
6. `POST /api/v1/learning/quizzes/:quizId/attempts` nộp quiz sau khi đủ điều kiện.

### Kịch bản 4: thống kê và PDF giảng viên

1. Đăng nhập giảng viên.
2. `GET /api/v1/statistics/me?sortBy=revenue&order=desc` xem tổng quan và chi tiết từng khóa học.
3. `GET /api/v1/statistics/me/pdf` tải báo cáo PDF có tổng doanh thu, học viên, hoạt động, đánh giá, chi tiết khóa học và phản hồi gần đây.

## Ghi chú PDF

Báo cáo PDF hỗ trợ tiếng Việt Unicode, dùng font DejaVuSans đi kèm backend. Nội dung chính có cỡ 13pt, các tựa mục có cỡ 15pt và được in đậm. Báo cáo gồm tổng quan, biểu đồ chi tiết theo khóa học, bảng thống kê và phản hồi gần đây.

## Kiểm tra

```bash
cd backend
npm run build
npm test

cd ../frontend
npm run lint
npm run build
```

## Kịch bản báo cáo DATN (khoảng 10 phút)

> Nội dung dưới đây là mẫu để thuyết trình. Trước báo cáo, thay các mục trong ngoặc vuông bằng thông tin thật. Chỉ nói phần IoT nếu dự án có tích hợp thực tế; không nên tự nhận đã có khi chưa triển khai.

### Quy tắc trình bày

- Suốt buổi báo cáo, mở camera đủ để thầy nhìn rõ khuôn mặt và cả tay khi thao tác demo.
- Mỗi bạn có 10 phút: đề nghị dành khoảng 4 phút cho PPT và 5–6 phút cho demo; còn lại 1–2 phút dự phòng và kết luận.
- Không dành thời gian cho các chức năng CRUD thuần túy, đăng nhập/đăng xuất trừ khi cần mở đầu luồng demo.
- Không cần demo toàn bộ, tập trung vào:
  1. Luồng dữ liệu và giải thuật gợi ý khóa học.
  2. Luồng xử lý chat AI.
  3. Chức năng import/export Excel, Word hoặc PDF nếu dự án có.
  4. IoT nếu dự án thực sự có, với sơ đồ thiết bị → gateway/protocol → backend → cơ sở dữ liệu → giao diện.
- Khi chuyển slide, thao tác hoặc demo, nói rõ mục đích trước rồi mới thực hiện.
- Chuẩn bị sẵn dữ liệu demo, tài khoản, mạng và Ollama; thử trước để tránh tình trạng mô hình hoặc dịch vụ không sẵn sàng.

### Thời lượng gợi ý

| Phần | Thời gian | Nội dung |
|---|---:|---|
| Mở đầu | 45 giây | Giới thiệu, đề tài, mục tiêu |
| Bối cảnh và kiến trúc | 45 giây | Hệ thống, công nghệ, luồng tổng thể |
| Giải thuật gợi ý | 90 giây | Dữ liệu đầu vào, quy trình tính điểm, đầu ra |
| Model/chat AI | 75 giây | Truy vấn khóa học, Ollama và luồng prompt |
| Demo | 5 phút | Gợi ý, chat, PDF/file nếu có |
| Kết luận | 30 giây | Kết quả, hạn chế, hướng phát triển |

## Phần PPT — kịch bản nói

### 1. Mở đầu (45 giây)

“Thưa thầy/cô, em là [Họ tên – MSSV], thành viên của nhóm [Tên nhóm]. Hôm nay em xin báo cáo phần [tên phần phụ trách/đề tài]. Mục tiêu của hệ thống là hỗ trợ người học tìm kiếm và tiếp cận khóa học phù hợp, đồng thời cung cấp trải nghiệm học tập và tư vấn khóa học trực tuyến. Em đã triển khai/kiểm thử các phần [liệt kê ngắn phần em phụ trách]. Bài báo cáo của em gồm kiến trúc tổng thể, giải thuật gợi ý khóa học, luồng xử lý chat AI và phần demo.”

### 2. Bối cảnh, kiến trúc và công nghệ (45 giây)

“Hệ thống gồm frontend Next.js, backend NestJS, cơ sở dữ liệu PostgreSQL qua Prisma và các dịch vụ bổ sung như lưu trữ media hoặc thanh toán. Frontend gửi yêu cầu đến API; backend xác thực dữ liệu, truy cập cơ sở dữ liệu hoặc dịch vụ ngoài, rồi trả kết quả về giao diện.”

Tùy thiết kế thực tế, có thể bổ sung:

“Luồng chính là Người dùng → Frontend → API NestJS → Prisma/PostgreSQL; các luồng media, thanh toán hoặc AI có thể gọi qua dịch vụ tương ứng.”

### 3. Giải thuật gợi ý khóa học (90 giây)

“Chức năng gợi ý lấy dữ liệu từ các khóa học đã xuất bản và chưa đăng ký của người dùng. Hệ thống thu thập tín hiệu lịch sử gồm khóa đã đăng ký, khóa đã xem, tiến độ bài học và truy vấn tìm kiếm. Với mỗi ứng viên, backend tính tổng điểm dựa trên mức phù hợp của danh mục, thẻ, giảng viên, từ khóa tìm kiếm, mức độ phổ biến trong 30 ngày gần đây và điểm đánh giá.”

Trình bày công thức ở mức dễ hiểu:

“Điểm ứng viên được cộng bởi mức phù hợp nội dung và lịch sử người dùng, sau đó cộng tín hiệu phổ biến và chất lượng đánh giá. Cụ thể, danh mục được nhân hệ số 2, thẻ nhân 2.5, tìm kiếm theo tiêu đề/mô tả có trọng số riêng; đăng ký, xem khóa học và tiến độ bài học có trọng số khác nhau; điểm đánh giá dùng chuẩn Bayesian để tránh khóa ít lượt đánh giá có điểm cao bất lợi.”

Luồng dữ liệu:

1. Frontend gọi API gợi ý của người dùng.
2. Backend lấy danh sách khóa đã đăng ký, activity của người dùng trong 200 bản ghi gần nhất và dữ liệu tương tác phổ biến trong 30 ngày.
3. Hệ thống loại khóa đã đăng ký, lấy ứng viên đã xuất bản và chưa bị xóa.
4. Tính điểm theo danh mục, thẻ, giảng viên, từ khóa, mức phổ biến và đánh giá.
5. Sắp xếp giảm dần, giới hạn số lượng trả về, ghi impression và trả dữ liệu kèm thumbnail công khai.

“Đây là hệ thống gợi ý theo luật/xếp hạng có trọng số, chưa phải mô hình machine learning huấn luyện end-to-end. Điểm mạnh là giải thích được, ít phụ thuộc dữ liệu huấn luyện và triển khai nhanh; hạn chế là trọng số đang cố định và chất lượng phụ thuộc dữ liệu hoạt động.”

### 4. Luồng chat AI/model (75 giây)

“Widget chat ở frontend gửi câu hỏi đến API `/chat`. Backend chuẩn hóa câu hỏi, bỏ từ dừng, tách token và tìm trong các khóa học đang xuất bản.”

Nêu luồng xử lý:

1. Chuẩn hóa tiếng Việt: chuyển thường, bỏ dấu, chuẩn hóa ký tự rồi tách từ.
2. Tính điểm khớp theo tiêu đề, thẻ, danh mục, cấp độ, mô tả và giảng viên với các trọng số khác nhau.
3. Lấy tối đa 5 khóa phù hợp làm context.
4. Gửi context cùng câu hỏi tới Ollama qua API chat; cấu hình mặc định trong mã dùng model `llama3.2:3b`.
5. Ollama tạo câu trả lời dựa trên danh sách khóa đã xuất bản; backend kiểm tra kết quả và trả answer cùng danh sách khóa cho frontend.

“Tác dụng của bước lọc là hạn chế hallucination bằng cách chỉ đưa các khóa hợp lệ vào context. Nếu không tìm thấy khóa phù hợp, backend yêu cầu người dùng bổ sung chủ đề hoặc trình độ thay vì để model tự bịa khóa học.”

### 5. IoT (chỉ khi dự án thực sự có)

Nếu có tích hợp IoT, thay câu sau bằng sơ đồ và dữ liệu thật:

“Luồng IoT là [Thiết bị/cảm biến] → [giao thức ESP32/MQTT/HTTP] → [gateway/API] → [backend NestJS] → [PostgreSQL] → [dashboard frontend]. Backend kiểm tra xác thực và định dạng dữ liệu, xử lý/quy đổi đơn vị, lưu bản ghi và phát cập nhật cho giao diện. Phần demo sẽ trình diễn [thiết bị hoặc mô phỏng], giá trị cảm biến thời gian thực và hành vi khi dữ liệu vượt ngưỡng.”

Nếu dự án chưa có IoT:

“Trong phạm vi mã nguồn hiện tại, em chưa thấy module IoT; hệ thống đang tập trung vào nền tảng khóa học, gợi ý và chat AI. Nếu thầy yêu cầu phần mở rộng, hướng phát triển IoT là kết nối thiết bị, gateway hoặc mô phỏng dữ liệu cảm biến rồi đưa sự kiện vào backend để lưu và giám sát.”

## Phần demo — kịch bản nói

### Mở đầu demo (30 giây)

“Em xin chuyển sang phần demo. Em sẽ không trình bày các chức năng CRUD hoặc đăng nhập/đăng xuất. Em tập trung demo luồng gợi ý, chat và các chức năng liên quan đến AI/model; nếu có import/export file hoặc IoT thì em sẽ demo theo luồng dữ liệu.”

### A. Demo giải thuật gợi ý (90 giây)

1. Mở tài khoản có lịch sử xem/tìm kiếm/đăng ký để kết quả không rỗng.
2. Bật trang gợi ý và nói: “Đây là danh sách ứng viên đã được backend lọc và xếp hạng.”
3. Tìm/ xem 1–2 khóa thuộc danh mục hoặc thẻ quan tâm, rồi quay lại trang gợi ý để minh họa tín hiệu người dùng.
4. Nói rõ thứ tự thay đổi có thể đến từ danh mục, thẻ, giảng viên, truy vấn tìm kiếm, mức phổ biến hoặc đánh giá.
5. Mở khóa học hoặc click một gợi ý để minh họa impression/click được ghi nhận.
6. Nếu tài khoản ADMIN có quyền xem metrics, mở phần metrics và giải thích: impression, click, CTR, đăng ký và hoàn thành; lưu ý phải có dữ liệu/attribution hợp lệ mới được tính.

Kịch bản nói:

“Em đang dùng tài khoản có hoạt động để tránh trường hợp hệ thống phải dùng dữ liệu dự phòng cho người dùng mới. Trên trang gợi ý, backend đã loại khóa đã đăng ký và khóa không còn xuất bản. Khi em tìm/xem khóa thuộc một chủ đề, tín hiệu đó được ghi nhận. Sau đó API gợi ý tính điểm ứng viên và sắp xếp lại. Phần này không chỉ dựa trên mức độ phổ biến mà kết hợp lịch sử cá nhân, tìm kiếm, thẻ/danh mục, giảng viên và đánh giá.”

Nếu kết quả không thay đổi rõ ràng:

“Dữ liệu demo hiện chưa đủ để kết quả thay đổi mạnh; em sẽ giải thích yếu tố xếp hạng và chỉ ra các impression/click đã ghi nhận thay vì kết luận sai.”

### B. Demo chat/model (90 giây)

1. Mở widget “Trợ lý Học Mở”.
2. Hỏi một câu có chủ đề thực sự tồn tại trong dữ liệu, ví dụ: “Tôi muốn học [chủ đề có trong hệ thống], cho tôi khóa phù hợp”.
3. Chờ kết quả và chỉ ra câu trả lời cùng các khóa được gợi ý.
4. Mở khóa được chat đề xuất để minh họa liên kết từ kết quả sang trang chi tiết.
5. Có thể hỏi câu không khớp để demo fallback.

Kịch bản nói:

“Ở đây câu hỏi được frontend gửi tới API chat. Backend chuẩn hóa câu hỏi, tách token và chấm điểm khớp với tiêu đề, thẻ, danh mục, cấp độ, mô tả và giảng viên. Top khóa phù hợp được đưa vào context cho Ollama cùng câu hỏi. Model trả câu tư vấn bằng tiếng Việt; frontend hiển thị answer và danh sách khóa để người dùng mở chi tiết.”

“Em đang minh họa cả trường hợp khớp dữ liệu và trường hợp không khớp. Với câu không khớp, hệ thống nên hỏi thêm thay vì đưa ra khóa không có trong hệ thống.”

### C. Demo Excel/Word/PDF (nếu dự án có) (45–60 giây)

Kịch bản nói:

“Em xin demo nhanh luồng import/export file. Em chọn [Excel/Word/PDF], hệ thống đọc/ghi dữ liệu và trả kết quả; phần demo chỉ cần xem định dạng, dữ liệu, thông báo thành công/lỗi và file tải xuống.”

Luồng demo:

1. Chuẩn bị file mẫu hợp lệ và một file lỗi.
2. Import file hợp lệ, chỉ ra bản ghi được thêm/cập nhật.
3. Import file lỗi để cho thấy validate và thông báo.
4. Xuất file PDF/Excel/Word; tải xuống và mở nhanh để kiểm tra dữ liệu/định dạng.

Chỉ nói các chức năng thật có trong dự án; không nói “tích hợp Excel/Word/PDF” nếu chỉ có PDF thống kê.

### D. Demo IoT (nếu có) (60–90 giây)

1. Giới thiệu thiết bị hoặc mô phỏng dữ liệu.
2. Gửi dữ liệu hợp lệ và chỉ ra đường đi từ thiết bị đến backend/database/dashboard.
3. Gửi dữ liệu vượt ngưỡng hoặc mất kết nối nếu có xử lý.
4. Chỉ ra cơ chế xác thực, validate, lưu trữ và cảnh báo.

Kịch bản nói:

“Em bắt đầu từ [thiết bị/mô phỏng]. Khi giá trị cảm biến được gửi lên, [gateway/API] truyền dữ liệu vào backend; backend xác thực định dạng, quy đổi đơn vị nếu cần, lưu PostgreSQL và cập nhật dashboard. Em cũng có [cảnh báo/lưu lịch sử/reconnect] để xử lý trường hợp [vượt ngưỡng/mất kết nối].”

### E. Kết luận (30 giây)

“Như vậy, hệ thống đã đáp ứng [nêu 2–3 kết quả cụ thể]. Điểm mạnh là [luồng gợi ý có trọng số/dễ giải thích, chat giới hạn context từ dữ liệu khóa học]. Hạn chế hiện tại là [trọng số gợi ý chưa được tối ưu bằng dữ liệu lớn/model ML, chưa có module IoT nếu chưa triển khai, hoặc hạn chế thật của hệ thống]. Hướng phát triển tiếp theo là đánh giá offline/online của thuật toán, thu thập thêm dữ liệu hành vi, tối ưu model chat và triển khai [IoT/nâng cấp mô hình] nếu nằm trong phạm vi đề tài.”

## Câu hỏi phản biện thường gặp và câu trả lời gợi ý

### Vì sao không dùng machine learning cho gợi ý?

“Hiện tại dữ liệu hành vi chưa đủ lớn/ổn định để huấn luyện và đánh giá model. Nhóm chọn gợi ý theo luật/xếp hạng có trọng số để có thể giải thích và triển khai được. Trong tương lai có thể thu thập impression/click/enrollment/completion, thử baseline/so sánh offline và chuyển sang collaborative filtering hoặc model học máy nếu dữ liệu đáp ứng.”

### Hệ thống gợi ý dùng dữ liệu nào?

“Backend lấy khóa đã đăng ký, activity xem/tiến độ/tìm kiếm, tương tác phổ biến trong 30 ngày, dữ liệu ứng viên và đánh giá. Các tín hiệu được chuyển thành trọng số danh mục, thẻ, giảng viên, truy vấn, phổ biến và chất lượng.”

### Công thức gợi ý chính xác thế nào?

“Có thể nói ngắn gọn: điểm = điểm tìm kiếm + danh mục×2 + thẻ×2.5 + giảng viên + log(popularity+1)×1.5 + log(enrollment+1) + phần điều chỉnh đánh giá theo số lượt đánh giá. Các hệ số cụ thể lấy trong implementation để tránh nhớ sai.”

### Làm sao chat tránh trả sai/không bịa khóa học?

“Backend lọc khóa đang xuất bản, chuẩn hóa câu hỏi và lấy tối đa 5 khóa liên quan làm context. Ollama được yêu cầu chỉ tư vấn trong context và có xử lý câu hỏi ngoài dữ liệu; câu không khớp có thể dẫn đến câu hỏi bổ sung thay vì khóa bịa.”

### Ollama/model chat chạy ở đâu?

“Backend gọi Ollama qua `OLLAMA_BASE_URL`, mặc định `http://localhost:11434`, model mặc định `llama3.2:3b`. Khi demo phải chạy Ollama và tải model tương ứng; nếu không kết nối được backend trả lỗi service unavailable.”

### Dự án có IoT không?

“Theo mã nguồn hiện tại chưa thấy module IoT. Nếu chưa triển khai, không nên khoanh vùng là đã có; nói rõ chưa tích hợp và nêu hướng phát triển. Nếu đã bổ sung riêng, phải mô tả chính xác thiết bị, giao thức, luồng dữ liệu và phần demo.”

## Checklist trước báo cáo

- [ ] Thay hết các mục trong ngoặc vuông.
- [ ] Thử toàn bộ luồng demo với dữ liệu sạch.
- [ ] Mở camera và kiểm tra thầy nhìn rõ cả tay thao tác.
- [ ] Chuẩn bị 1–2 tài khoản phù hợp, tránh phụ thuộc đăng nhập/đăng xuất.
- [ ] Kiểm tra frontend, backend, database, Ollama và model trước giờ báo cáo.
- [ ] Chuẩn bị file mẫu Excel/Word/PDF hợp lệ và file lỗi nếu có.
- [ ] Chuẩn bị thiết bị/mô phỏng IoT nếu có; nếu không có, dùng kịch bản không có IoT ở trên.
- [ ] Đếm thời gian ít nhất một lần; giữ PPT ~4 phút và demo ~5–6 phút.
- [ ] Không đọc hết slide; tập trung giải thích giải thuật, luồng dữ liệu và kết quả demo.
