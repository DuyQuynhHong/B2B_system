export const appRoutes = {
  login: '/',
  dashboard: '/dashboard',
  accountSecurity: '/account/security',
  crmCustomers: '/crm/customers',
  crmCustomer: (id: string) => `/crm/customers/${encodeURIComponent(id)}`,
  crmCustomerGroups: '/crm/customer-groups',
  crmPositions: '/crm/positions',
  forgotPassword: '/forgot-password',
  resetPassword: (token: string) => `/reset-password/${encodeURIComponent(token)}`,
} as const;
