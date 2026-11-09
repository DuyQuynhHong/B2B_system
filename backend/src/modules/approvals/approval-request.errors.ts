import { HttpStatus } from '@nestjs/common';
import { httpError } from '../../common/http-errors.js';

const approvalRequestErrors = {
  APPROVAL_REQUEST_NOT_FOUND: [
    HttpStatus.NOT_FOUND,
    'APPROVAL_REQUEST_NOT_FOUND',
    'Approval request not found',
  ],
  APPROVAL_REQUEST_CANCEL_FORBIDDEN: [
    HttpStatus.FORBIDDEN,
    'APPROVAL_REQUEST_FORBIDDEN',
    'Only the requester or a manager may cancel',
  ],
  APPROVAL_REQUEST_VIEW_FORBIDDEN: [
    HttpStatus.FORBIDDEN,
    'APPROVAL_REQUEST_FORBIDDEN',
    'This approval request is not visible to you',
  ],
  APPROVAL_REQUEST_INVALID_STATUS: [
    HttpStatus.CONFLICT,
    'APPROVAL_REQUEST_INVALID_STATUS',
    'Only pending requests can be processed',
  ],
  APPROVAL_REFERENCE_INVALID_STATUS: [
    HttpStatus.CONFLICT,
    'APPROVAL_REFERENCE_INVALID_STATUS',
    'The referenced entity is missing or no longer awaiting this approval',
  ],
  APPROVAL_REFERENCE_NOT_FOUND: [
    HttpStatus.CONFLICT,
    'APPROVAL_REFERENCE_NOT_FOUND',
    'The referenced entity no longer exists',
  ],
} as const;

export const approvalRequestError = (code: keyof typeof approvalRequestErrors) => {
  const [status, errorCode, message] = approvalRequestErrors[code];

  return httpError(status, errorCode, message);
};
