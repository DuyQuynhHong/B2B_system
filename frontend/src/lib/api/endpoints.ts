export const apiEndpoints = {
  auth: {
    login: '/auth/login',
    googleLogin: '/auth/google-login',
    verifyLoginOtp: '/auth/login/verify-otp',
    resendLoginOtp: '/auth/resend-otp',
    register: '/auth/register-business',
    verifyRegistrationOtp: '/auth/register/verify-otp',
    me: '/auth/me',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    changePassword: '/auth/change-password',
    forgotPassword: '/auth/forgot-password',
    resetPassword: (_token?: string) => '/auth/reset-password',
  },
  crm: {
    customers: '/customers',
    customer: (id: string) => `/customers/${encodeURIComponent(id)}`,
    customerStatus: (id: string) => `/customers/${encodeURIComponent(id)}/status`,
    customerReceivables: (id: string) => `/customers/${encodeURIComponent(id)}/receivables`,
    customerContacts: (customerId: string) =>
      `/customers/${encodeURIComponent(customerId)}/contacts`,
    customerContact: (customerId: string, id: string) =>
      `/customers/${encodeURIComponent(customerId)}/contacts/${encodeURIComponent(id)}`,
    customerAddresses: (customerId: string) =>
      `/customers/${encodeURIComponent(customerId)}/addresses`,
    customerAddress: (customerId: string, id: string) =>
      `/customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(id)}`,
    customerGroups: '/customer-groups',
    customerGroup: (id: string) => `/customer-groups/${encodeURIComponent(id)}`,
    groupMembers: (id: string) => `/customer-groups/${encodeURIComponent(id)}/members`,
    groupMember: (id: string, customerId: string) =>
      `/customer-groups/${encodeURIComponent(id)}/members/${encodeURIComponent(customerId)}`,
    positions: '/positions',
    position: (id: string) => `/positions/${encodeURIComponent(id)}`,
  },
  dashboard: {
    overview: '/dashboard/overview',
  },
  reports: {
    sales: '/reports/sales',
  },
  cashbook: {
    summary: '/cashbook/summary',
  },
  users: {
    list: '/users',
  },
  deliveries: {
    shippers: (id: string) => `/deliveries/${encodeURIComponent(id)}/shippers`,
    branchShippers: (branchId: string) => `/deliveries/shippers/${encodeURIComponent(branchId)}`,
  },
  workspace: {
    module: (resource: string) =>
      ({
        deliveries: '/deliveries',
        inventory: '/inventory',
        products: '/products',
        'purchase-orders': '/purchases',
        quotations: '/quotations',
        'sales-orders': '/orders',
        'sales-requests': '/orders',
        suppliers: '/suppliers',
      })[resource as string] ?? '/orders',
  },
} as const;
