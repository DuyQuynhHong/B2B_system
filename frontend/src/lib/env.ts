export function parseApiBaseUrl(value: string | undefined): string {
  if (!value?.trim()) {
    throw new Error('API_BASE_URL chưa được khai báo trong frontend/.env.');
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error('API_BASE_URL phải là URL tuyệt đối hợp lệ.');
  }

  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'API_BASE_URL chỉ được dùng HTTP/HTTPS, không chứa credentials, query hoặc fragment.',
    );
  }

  return url.toString().replace(/\/$/, '');
}

export function getApiBaseUrl(): string {
  return parseApiBaseUrl(process.env.API_BASE_URL);
}
