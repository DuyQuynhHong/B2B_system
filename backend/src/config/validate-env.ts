export function validateEnvironment(values: Record<string, unknown>) {
  const databaseUrl = values.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL is required');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }
  if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol)) {
    throw new Error('DATABASE_URL must use the PostgreSQL protocol');
  }

  const port = Number(values.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const host = values.HOST ?? '127.0.0.1';
  if (typeof host !== 'string' || host.length === 0) {
    throw new Error('HOST must be a non-empty string');
  }

  const nodeEnv = values.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(String(nodeEnv))) {
    throw new Error('NODE_ENV must be development, test or production');
  }

  const jwtSecret = values.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }

  const resetPasswordUrl = values.RESET_PASSWORD_URL;
  if (typeof resetPasswordUrl !== 'string' || resetPasswordUrl.length === 0) {
    throw new Error('RESET_PASSWORD_URL is required');
  }
  try {
    new URL(resetPasswordUrl);
  } catch {
    throw new Error('RESET_PASSWORD_URL must be a valid URL');
  }

  return {
    ...values,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    RESET_PASSWORD_URL: resetPasswordUrl,
    PORT: port,
    HOST: host,
    NODE_ENV: nodeEnv,
  };
}
