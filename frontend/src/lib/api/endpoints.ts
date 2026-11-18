export const apiEndpoints = {
  auth: {
    login: '/auth/login',
    me: '/auth/me',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    changePassword: '/auth/change-password',
    forgotPassword: '/auth/forgot-password',
    resetPassword: (token: string) => `/auth/reset-password/${encodeURIComponent(token)}`,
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
    positions: '/positions',
    position: (id: string) => `/positions/${encodeURIComponent(id)}`,
  },
} as const;
