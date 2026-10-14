import type { user_role, user_status } from '../../../../../generated/prisma/enums.js';

// Identity's verified principal attached to request.user by the auth guard.
export interface CatalogPrincipal {
  id: string;
  role: user_role;
  status: user_status;
}
