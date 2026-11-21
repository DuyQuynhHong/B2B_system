function requireEnvironmentVariable(name: string, value: string | undefined): string {
  if (!value?.trim()) {
    throw new Error(
      `Missing required environment variable ${name}. Declare it in frontend/.env.local.`,
    );
  }

  return value;
}

function requireUrl(name: string, value: string | undefined): string {
  const configuredValue = requireEnvironmentVariable(name, value);

  try {
    return new URL(configuredValue).toString().replace(/\/$/, '');
  } catch {
    throw new Error(`Environment variable ${name} must be a valid absolute URL.`);
  }
}

function requirePositiveInteger(name: string, value: string | undefined): number {
  const configuredValue = requireEnvironmentVariable(name, value);
  const parsedValue = Number(configuredValue);

  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer.`);
  }

  return parsedValue;
}

export const env = {
  apiTimeoutMs: requirePositiveInteger(
    'NEXT_PUBLIC_API_TIMEOUT_MS',
    process.env.NEXT_PUBLIC_API_TIMEOUT_MS,
  ),
  apiUrl: requireUrl('NEXT_PUBLIC_API_URL', process.env.NEXT_PUBLIC_API_URL),
  mockApiUrl: requireUrl('NEXT_PUBLIC_MOCK_API_URL', process.env.NEXT_PUBLIC_MOCK_API_URL),
} as const;
