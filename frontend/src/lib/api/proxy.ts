import 'server-only';
import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '../env';
import { ApiError, isRecord, parseApiError } from './errors';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}
const accessName = 'b2b_access';
const refreshName = 'b2b_refresh';
const rotations = new Map<string, Promise<Tokens | null>>();

function tokensFrom(payload: unknown): Tokens | null {
  if (!isRecord(payload) || !isRecord(payload.data)) {
    return null;
  }

  const data = payload.data;

  return typeof data.accessToken === 'string' && typeof data.refreshToken === 'string'
    ? { accessToken: data.accessToken, refreshToken: data.refreshToken }
    : null;
}

function saveTokens(response: NextResponse, tokens: Tokens | null) {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
  };

  response.cookies.set(accessName, tokens?.accessToken ?? '', {
    ...options,
    maxAge: tokens ? 900 : 0,
  });
  response.cookies.set(refreshName, tokens?.refreshToken ?? '', {
    ...options,
    maxAge: tokens ? 604800 : 0,
  });
}

async function rotate(base: string, refreshToken: string): Promise<Tokens | null> {
  const key = createHash('sha256').update(refreshToken).digest('hex');
  const existing = rotations.get(key);

  if (existing) {
    return existing;
  }

  const rotation = (async () => {
    const response = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      if ([400, 401, 403].includes(response.status)) {
        return null;
      }

      throw parseApiError(await response.json().catch(() => null), response.status);
    }

    return tokensFrom(await response.json());
  })();

  rotations.set(key, rotation);
  void rotation.then(
    () => {
      // Keep the promise throughout the refresh and the following request, so
      // concurrent requests carrying the old cookie cannot rotate it twice.
      const cleanup = setTimeout(() => rotations.delete(key), 30000);

      cleanup.unref();
    },
    () => rotations.delete(key),
  );

  return rotation;
}

export async function proxyRequest(
  request: NextRequest,
  segments: string[],
): Promise<NextResponse> {
  const path = segments.join('/');

  if (!segments.length || segments.some((segment) => !/^[a-zA-Z0-9_-]+$/.test(segment))) {
    return NextResponse.json(
      { success: false, code: 'INVALID_PATH', message: 'Đường dẫn không hợp lệ.' },
      { status: 400 },
    );
  }

  if (!['GET', 'HEAD'].includes(request.method)) {
    const origin = request.headers.get('origin');
    // Next's internal URL can use localhost behind its dev server or a reverse proxy.
    // Match the public Host header rather than that internal origin.
    const host = request.headers.get('host');
    let sameHost = !origin;

    if (origin) {
      try {
        const originUrl = new URL(origin);

        sameHost = ['http:', 'https:'].includes(originUrl.protocol) && originUrl.host === host;
      } catch {
        sameHost = false;
      }
    }

    if (!sameHost || request.headers.get('sec-fetch-site') === 'cross-site') {
      return NextResponse.json(
        { success: false, code: 'FORBIDDEN', message: 'Nguồn yêu cầu không hợp lệ.' },
        { status: 403 },
      );
    }
  }

  let base: string;

  try {
    base = getApiBaseUrl();
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        code: 'API_CONFIGURATION_ERROR',
        message: error instanceof Error ? error.message : 'Thiếu cấu hình API.',
      },
      { status: 500 },
    );
  }

  const publicRequest =
    ['auth/login', 'auth/forgot-password'].includes(path) ||
    path.startsWith('auth/reset-password/');
  let access = request.cookies.get(accessName)?.value;
  let refresh = request.cookies.get(refreshName)?.value;
  let rotated: Tokens | null = null;

  try {
    if (!publicRequest && !access && refresh) {
      rotated = await rotate(base, refresh);
      access = rotated?.accessToken;
      refresh = rotated?.refreshToken;
    }

    if (!publicRequest && !access) {
      const response = NextResponse.json(
        { success: false, code: 'AUTH_REQUIRED', message: 'Phiên đăng nhập đã hết hạn.' },
        { status: 401 },
      );

      saveTokens(response, null);

      return response;
    }

    const rawBody = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text();
    const send = (token: string | undefined, refreshToken: string | undefined) =>
      fetch(`${base}/${path}${request.nextUrl.search}`, {
        method: request.method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body:
          path === 'auth/logout' || path === 'auth/refresh'
            ? JSON.stringify({ refreshToken })
            : rawBody,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
      });
    let upstream = await send(access, refresh);
    let payload: unknown = await upstream.json().catch(() => null);

    if (
      upstream.status === 401 &&
      !publicRequest &&
      refresh &&
      isRecord(payload) &&
      ['ACCESS_TOKEN_EXPIRED', 'AUTH_REQUIRED'].includes(String(payload.code))
    ) {
      rotated = await rotate(base, refresh);

      if (rotated) {
        upstream = await send(rotated.accessToken, rotated.refreshToken);
        payload = await upstream.json().catch(() => null);
      }
    }

    const fresh = tokensFrom(payload);

    if (fresh && isRecord(payload) && isRecord(payload.data)) {
      payload = { success: true, data: { user: payload.data.user } };
    }

    const response = NextResponse.json(
      payload ?? {
        success: false,
        code: 'INVALID_RESPONSE',
        message: 'API trả dữ liệu không hợp lệ.',
      },
      {
        status: upstream.status === 204 ? 200 : upstream.status,
        headers: { 'Cache-Control': 'no-store' },
      },
    );

    if (fresh || rotated) {
      saveTokens(response, fresh ?? rotated);
    }

    if (
      path === 'auth/logout' ||
      (path === 'auth/change-password' && upstream.ok) ||
      (!publicRequest && upstream.status === 401)
    ) {
      saveTokens(response, null);
    }

    return response;
  } catch (error) {
    const response = NextResponse.json(
      {
        success: false,
        code: error instanceof ApiError ? error.code : 'NETWORK_ERROR',
        message:
          error instanceof ApiError
            ? error.message
            : 'Không kết nối được backend hoặc backend phản hồi quá chậm.',
      },
      { status: error instanceof ApiError ? error.status : 502 },
    );

    if (rotated) {
      // Refresh has already consumed the old cookie even if the next request
      // fails. Deliver the replacement cookies with the error response too.
      saveTokens(response, rotated);
    }

    return response;
  }
}
