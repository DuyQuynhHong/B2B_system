// Explicit opt-in only. Uses the same HTTP validation and business rules as FE.
if (process.env.NODE_ENV === 'production') {
  throw new Error('Demo seed is disabled in production');
}

const base = new URL(process.env.DEMO_BASE_URL ?? 'http://127.0.0.1:3000');
const code = process.env.DEMO_BUSINESS_CODE;
const password = process.env.DEMO_PASSWORD;

if (!code || !password || password.length < 12) {
  throw new Error('Set a new DEMO_BUSINESS_CODE and DEMO_PASSWORD (at least 12 characters)');
}

let token;

async function post(path, body) {
  const response = await fetch(new URL(`/api/v1/${path}`, base), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status} ${payload.code ?? ''}`);
  }

  return payload.data;
}

const session = await post('auth/register-business', {
  businessCode: code,
  businessName: 'Cửa hàng demo FE',
  username: 'manager',
  password,
  fullName: 'Quản lý demo',
  email: 'manager@example.test',
});

token = session.accessToken;
await post('products', {
  code: 'DEMO-001',
  name: 'Sản phẩm demo',
  unit: 'cái',
  purchasePrice: '40000',
  sellingPrice: '100000',
});
await post('customers', { code: 'DEMO-CUSTOMER', name: 'Khách hàng demo' });
await post('suppliers', { code: 'DEMO-SUPPLIER', name: 'Nhà cung cấp demo' });
await post('auth/logout');
process.stdout.write(
  `Created demo business ${code}; username manager. Password and tokens were not logged.\n`,
);
