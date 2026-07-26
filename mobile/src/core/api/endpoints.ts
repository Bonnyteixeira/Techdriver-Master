export const Endpoints = {
  // Auth
  AUTH_LOGIN: '/auth/login',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_REFRESH: '/auth/refresh',
  AUTH_ME: '/auth/me',
  AUTH_FORGOT_PASSWORD: '/auth/forgot-password',
  AUTH_RESET_PASSWORD: '/auth/reset-password',

  // Onboarding
  FRANCHISE_BY_CITY: '/franchises/by-city',
  FRANCHISE_DETECT: '/franchises/detect',
  COUNTRIES: '/geo/countries',
  STATES: (countryId: string) => `/geo/countries/${countryId}/states`,
  CITIES: (stateId: string) => `/geo/states/${stateId}/cities`,

  // Passenger
  PASSENGER_REGISTER: '/passengers/register',
  PASSENGER_PROFILE: '/passengers/me',

  // Driver
  DRIVER_REGISTER: '/drivers/register',
  DRIVER_PROFILE: '/drivers/me',
  DRIVER_DOCUMENTS: '/drivers/me/documents',
  DRIVER_STATUS: '/drivers/me/status',
  DRIVER_CHARGING_MODEL: '/drivers/me/charging-model',
  DRIVER_ONLINE: '/drivers/me/online',

  // Rides
  RIDES: '/rides',
  RIDE_BY_ID: (id: string) => `/rides/${id}`,
  RIDE_REQUEST: '/rides/request',
  RIDE_ACCEPT: (id: string) => `/rides/${id}/accept`,
  RIDE_START: (id: string) => `/rides/${id}/start`,
  RIDE_COMPLETE: (id: string) => `/rides/${id}/complete`,
  RIDE_CANCEL: (id: string) => `/rides/${id}/cancel`,
  RIDE_RATE: (id: string) => `/rides/${id}/rate`,
  RIDE_CANCELLATION_FEE: (id: string) => `/rides/${id}/cancellation-fee`,

  // Payments
  PAYMENT_METHODS: '/payments/methods',
  PAYMENT_METHOD_BY_ID: (id: string) => `/payments/methods/${id}`,
  WALLET: '/payments/wallet',
  PAYMENT_HISTORY: '/payments/history',
  DRIVER_EARNINGS: '/payments/earnings',

  // Notifications
  NOTIFICATIONS: '/notifications',
  NOTIFICATION_BY_ID: (id: string) => `/notifications/${id}`,
  PUSH_TOKEN: '/notifications/push-token',

  // Profile
  PROFILE: '/users/me',
  PROFILE_AVATAR: '/users/me/avatar',
  DELETE_ACCOUNT: '/users/me',

  // SOS
  SOS_ALERT: '/sos/alert',
  SOS_CONTACTS: '/sos/contacts',
} as const;
