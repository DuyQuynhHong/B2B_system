import type { approval_requests } from '../../../generated/prisma/client.js';
import type { ApprovalRequestResponseModel } from './approval-request.response.js';

export const mapApprovalRequest = (
  row: approval_requests,
): ApprovalRequestResponseModel => ({
  id: row.id,
  type: row.type,
  referenceId: row.reference_id,
  status: row.status,
  reason: row.reason,
  requestedBy: row.requested_by,
  processedBy: row.processed_by,
  createdAt: row.created_at,
  processedAt: row.processed_at,
});
