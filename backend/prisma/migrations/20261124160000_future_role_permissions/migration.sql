BEGIN;

INSERT INTO permissions (code, name) VALUES
  ('packing.create', 'Đóng hàng - Tạo mới'),
  ('packing.read', 'Đóng hàng - Xem'),
  ('packing.update', 'Đóng hàng - Sửa'),
  ('packing.confirm', 'Đóng hàng - Xác nhận đã đóng hàng'),
  ('shopee.create', 'Kênh bán Shopee - Tạo mới'),
  ('shopee.delete', 'Kênh bán Shopee - Xóa'),
  ('shopee.read', 'Kênh bán Shopee - Xem'),
  ('shopee.update', 'Kênh bán Shopee - Sửa')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (business_id, role_id, permission_id)
SELECT r.business_id, r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.is_system = true
  AND r.code = 'MANAGER'
  AND p.code IN (
    'packing.create', 'packing.read', 'packing.update', 'packing.confirm',
    'shopee.create', 'shopee.delete', 'shopee.read', 'shopee.update'
  )
ON CONFLICT DO NOTHING;

COMMIT;
