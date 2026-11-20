export function validateEnvironment(values: Record<string, unknown>) {
  const databaseUrl = values.DATABASE_URL;

  if (typeof databaseUrl !== 'string' || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL is required');
  }

  let parsedDatabaseUrl: URL;

  try {
    parsedDatabaseUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }

  if (!['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL');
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

  const frontendUrl = values.FRONTEND_URL ?? 'http://localhost:3001';
  const passwordResetDelivery =
    values.PASSWORD_RESET_DELIVERY ?? (nodeEnv === 'production' ? 'disabled' : 'file');

  if (
    !['file', 'disabled'].includes(String(passwordResetDelivery)) ||
    (nodeEnv === 'production' && passwordResetDelivery === 'file')
  ) {
    throw new Error(
      'PASSWORD_RESET_DELIVERY must be disabled in production or file in development',
    );
  }

  if (typeof frontendUrl !== 'string' || frontendUrl.length === 0) {
    throw new Error('FRONTEND_URL is required');
  }

  let parsedFrontendUrl: URL;

  try {
    parsedFrontendUrl = new URL(frontendUrl);
  } catch {
    throw new Error('FRONTEND_URL must be a valid URL');
  }

  if (
    !['http:', 'https:'].includes(parsedFrontendUrl.protocol) ||
    parsedFrontendUrl.username ||
    parsedFrontendUrl.password ||
    parsedFrontendUrl.search ||
    parsedFrontendUrl.hash
  ) {
    throw new Error(
      'FRONTEND_URL must be an HTTP(S) URL without credentials, query parameters or a fragment',
    );
  }

  return {
    ...values,
    DATABASE_URL: databaseUrl,
    FRONTEND_URL: parsedFrontendUrl.href.replace(/\/$/, ''),
    PORT: port,
    HOST: host,
    NODE_ENV: nodeEnv,
    PASSWORD_RESET_DELIVERY: passwordResetDelivery,
  };
}
