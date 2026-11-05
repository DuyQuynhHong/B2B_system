# Quy tắc làm việc trong repository

## Format TypeScript và JavaScript

Mọi lần tạo hoặc sửa TypeScript/JavaScript phải tuân theo `.prettierrc.json`, `eslint.config.mjs` và `.editorconfig` ở gốc repository. Đây là quy tắc chung cho backend, frontend, scripts, tests và tools.

- Ưu tiên code thoáng, dễ đọc; không nén để giảm số dòng.
- Thụt lề 2 dấu cách, dùng single quote, semicolon và trailing comma. Độ rộng mục tiêu 100 ký tự; để formatter xử lý chuỗi dài hoặc cú pháp không thể xuống dòng an toàn.
- Mỗi decorator của class/method/property một dòng; có dòng trống giữa các method và các field DTO. Decorator của tham số như `@Body() dto` được giữ cùng tham số.
- Mỗi câu lệnh một dòng. Không gộp nhiều khai báo biến bằng dấu phẩy.
- `if`, `else`, `for`, `while`, `do` phải có `{}` kể cả khi chỉ chứa một câu lệnh.
- Ngăn cách rõ các khối khai báo, kiểm tra điều kiện, xử lý và trả kết quả bằng dòng trống. Không thêm dòng trống sau từng câu lệnh một cách máy móc.
- Tách object/argument/chuỗi thao tác dài thành nhiều dòng theo formatter. Không gộp nhiều công việc vào một dòng để lách giới hạn độ rộng.
- Không thêm `prettier-ignore`, tắt ESLint hoặc nới rule chỉ để giữ code viết dồn. Chỉ dùng ngoại lệ có lý do cụ thể và giải thích ngay tại chỗ.
- Không format/sửa thủ công `generated`, `dist`, `dist-test`, `node_modules`, coverage hoặc file sinh tự động.
- Giữ nguyên các thay đổi đang có của người dùng; format không được đổi nghiệp vụ hay dữ liệu.

Sau khi sửa code, chạy từ gốc repository:

```powershell
npm.cmd run format
npm.cmd run format:check
```

Chạy build/test phù hợp nếu có thay đổi code. Không báo hoàn thành khi `format:check` còn lỗi. CI cũng chạy lệnh này trước build/test.

Xem ví dụ và cách cấu hình editor trong `docs/code-style.md`.
