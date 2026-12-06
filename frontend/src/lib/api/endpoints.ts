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
} as const;
