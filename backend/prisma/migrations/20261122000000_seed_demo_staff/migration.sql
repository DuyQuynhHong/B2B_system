BEGIN;

UPDATE roles
SET name = 'Nhân viên bán hàng'
WHERE code = 'SALES';

WITH staff(username, full_name, email, phone) AS (
  VALUES
    ('staff01', 'Nguyễn Minh An', 'staff01@example.test', '0900000001'),
    ('staff02', 'Trần Hoàng Anh', 'staff02@example.test', '0900000002'),
    ('staff03', 'Lê Quốc Bảo', 'staff03@example.test', '0900000003'),
    ('staff04', 'Phạm Gia Huy', 'staff04@example.test', '0900000004'),
    ('staff05', 'Võ Khánh Linh', 'staff05@example.test', '0900000005'),
    ('staff06', 'Đặng Nhật Nam', 'staff06@example.test', '0900000006'),
    ('staff07', 'Bùi Ngọc Mai', 'staff07@example.test', '0900000007'),
    ('staff08', 'Đỗ Thành Đạt', 'staff08@example.test', '0900000008'),
    ('staff09', 'Hồ Thùy Dương', 'staff09@example.test', '0900000009'),
    ('staff10', 'Ngô Đức Long', 'staff10@example.test', '0900000010'),
    ('staff11', 'Phan Anh Khoa', 'staff11@example.test', '0900000011'),
    ('staff12', 'Vũ Thanh Tâm', 'staff12@example.test', '0900000012'),
    ('staff13', 'Huỳnh Mỹ Hạnh', 'staff13@example.test', '0900000013'),
    ('staff14', 'Dương Quang Vinh', 'staff14@example.test', '0900000014'),
    ('staff15', 'Mai Thu Trang', 'staff15@example.test', '0900000015'),
    ('staff16', 'Trương Gia Bảo', 'staff16@example.test', '0900000016'),
    ('staff17', 'Nguyễn Hà My', 'staff17@example.test', '0900000017'),
    ('staff18', 'Lý Hoài Phương', 'staff18@example.test', '0900000018'),
    ('staff19', 'Cao Minh Quân', 'staff19@example.test', '0900000019'),
    ('staff20', 'Đinh Hải Yến', 'staff20@example.test', '0900000020')
), target AS (
  SELECT
    business.id AS business_id,
    role.id AS role_id,
    branch.id AS branch_id
  FROM businesses business
  JOIN roles role
    ON role.business_id = business.id
    AND role.code = 'SALES'
    AND role.status = 'ACTIVE'
  LEFT JOIN LATERAL (
    SELECT id
    FROM branches
    WHERE business_id = business.id
      AND status = 'ACTIVE'
    ORDER BY created_at, id
    LIMIT 1
  ) branch ON true
  WHERE business.code = 'FE_DEMO_28BAAEC2'
)
INSERT INTO users (
  business_id,
  branch_id,
  role_id,
  username,
  password_hash,
  full_name,
  email,
  phone,
  status
)
SELECT
  target.business_id,
  target.branch_id,
  target.role_id,
  staff.username,
  'scrypt-v1$5a4055fb69de35ca8e57e157a021e00d$8a3e6b83d4b8d336797e49e2a856d518e4e74381971b391754157799255b018a491044c54e8753816391e7499d1b0f50a742e8129227d724c4ac74b4656242c7',
  staff.full_name,
  staff.email,
  staff.phone,
  'ACTIVE'
FROM target
CROSS JOIN staff
ON CONFLICT DO NOTHING;

COMMIT;
