import { API_MESSAGES } from '../../../common/api-messages.js';
import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../../common/http-errors.js';

const authErrors = {
  AUTH_REQUIRED: [HttpStatus.UNAUTHORIZED, API_MESSAGES.AUTH_REQUIRED],
  INVALID_ACCESS_TOKEN: [HttpStatus.UNAUTHORIZED, 'Access token is invalid; sign in again'],
  ACCESS_TOKEN_EXPIRED: [HttpStatus.UNAUTHORIZED, 'Access token has expired; refresh your token'],
  SESSION_UNAVAILABLE: [HttpStatus.UNAUTHORIZED, 'Session is no longer available; sign in again'],
  SESSION_REVOKED: [HttpStatus.UNAUTHORIZED, 'Session has been revoked; sign in again'],
  SESSION_EXPIRED: [HttpStatus.UNAUTHORIZED, 'Session has expired; sign in again'],
  ACCOUNT_LOCKED: [HttpStatus.FORBIDDEN, 'Your account is locked; contact an administrator'],
  ACCOUNT_INACTIVE: [HttpStatus.FORBIDDEN, 'Your account is inactive; contact an administrator'],
  INVALID_CREDENTIALS: [HttpStatus.UNAUTHORIZED, 'Username or password is incorrect'],
  INVALID_REFRESH_TOKEN: [HttpStatus.UNAUTHORIZED, 'Refresh token is invalid; sign in again'],
  REFRESH_TOKEN_EXPIRED: [HttpStatus.UNAUTHORIZED, 'Refresh token has expired; sign in again'],
  REFRESH_TOKEN_REUSED: [
    HttpStatus.UNAUTHORIZED,
    'Refresh token has already been used; this session was revoked; sign in again',
  ],
  INVALID_CURRENT_PASSWORD: [HttpStatus.BAD_REQUEST, 'Current password is incorrect'],
  PASSWORD_UNCHANGED: [
    HttpStatus.BAD_REQUEST,
    'New password must differ from the current password',
  ],
  RESET_TOKEN_MISMATCH: [
    HttpStatus.BAD_REQUEST,
    'Reset token in the request body must match the URL',
  ],
  INVALID_RESET_TOKEN: [
    HttpStatus.BAD_REQUEST,
    'Password reset link is invalid; request a new link',
  ],
  RESET_TOKEN_USED: [
    HttpStatus.CONFLICT,
    'Password reset link has already been used; request a new link',
  ],
  RESET_TOKEN_EXPIRED: [HttpStatus.GONE, 'Password reset link has expired; request a new link'],
} as const;

export const authError = (code: keyof typeof authErrors) => {
  const [status, message] = authErrors[code];

  return httpError(status, code, message);
};
