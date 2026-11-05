# Format TypeScript và JavaScript

Project dùng một cấu hình chung cho TS/TSX/MTS/CTS và JS/JSX/MJS/CJS. Prettier xử lý bố cục; ESLint bổ sung quy tắc về dòng trống, khối lệnh, khai báo biến và decorator. Các phiên bản công cụ được khóa trong package.json/package-lock.json để hai máy format giống nhau.

## Quy ước

- Indent 2 dấu cách, single quote, semicolon, trailing comma; newline LF, UTF-8.
- `.gitattributes` giữ newline LF cho TS/JS khi checkout trên Windows/Linux, tránh mỗi máy đổi qua lại CRLF/LF.
- Độ rộng mục tiêu 100 ký tự, không ép cắt chuỗi/URL/SQL theo cách làm đổi giá trị.
- Mỗi decorator khai báo một dòng; mỗi field DTO và method cách nhau một dòng trống.
- Mỗi câu lệnh một dòng, mỗi khai báo biến một câu lệnh.
- Luôn có dấu `{}` cho if/else/vòng lặp.
- Có dòng trống giữa các khối khai báo, kiểm tra, xử lý và return. Những câu lệnh liên quan vẫn có thể nằm liền nhau.
- Không format file generated/build/dependency.

Ví dụ DTO:

```typescript
export class ReservationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ enum: reservation_status })
  @IsOptional()
  @IsEnum(reservation_status)
  status?: reservation_status;
}
```

Ví dụ xử lý:

```typescript
const warehouse = await this.warehouses.getActive(tx);
const quantity = new Prisma.Decimal(item.quantity);

if (quantity.isZero()) {
  continue;
}

const reservation = await tx.stock_reservations.create({
  data: {
    warehouse_id: warehouse.id,
    sale_order_item_id: item.id,
    quantity,
  },
});

return reservation;
```

## Lệnh dùng chung

Yêu cầu Node.js 22.13+ và cài dependency bằng `npm.cmd ci` ở gốc project.

```powershell
# Tự sửa format toàn bộ TS/JS, kể cả các feature mới chưa commit
npm.cmd run format

# Chỉ kiểm tra, không sửa file
npm.cmd run format:check

# Chỉ kiểm tra hoặc tự sửa các rule ESLint
npm.cmd run lint
npm.cmd run lint:fix
```

`format` chạy Prettier, ESLint --fix rồi Prettier lần cuối để căn lề phần mới thêm brace/xuống dòng. `format:check` kiểm tra cả hai; CI thất bại nếu code chưa đúng chuẩn. Đây là kiểm tra format, không thay thế build/test nghiệp vụ.

## VS Code / Cursor

Mở thư mục gốc B2B_system, cài các extension được đề xuất trong `.vscode/extensions.json`: Prettier, ESLint và EditorConfig. Cấu hình workspace đã bật format khi lưu TS/JS; Ctrl+S đồng thời áp dụng ESLint fix. Không cần sửa setting toàn máy.

Nếu chỉ dùng Format Document của Prettier, các rule bổ sung như tách decorator/dòng trống có thể chưa được áp dụng. Dùng Ctrl+S với extension ESLint hoặc chạy `npm.cmd run format` để áp dụng đầy đủ. Extension cần được cài và bật thì chức năng lưu file mới hoạt động; CLI/CI không phụ thuộc extension.

Quy tắc dành cho các lần sửa code tiếp theo nằm trong `AGENTS.md`.
