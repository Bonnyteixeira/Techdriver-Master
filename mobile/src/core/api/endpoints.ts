export const Endpoints = {
  // Auth
  AUTH_LOGIN: '/auth/login',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_REFRESH: '/auth/refresh',
  AUTH_ME: '/auth/me',
  AUTH_FORGOT_PASSWORD: '/auth/forgot-password',
  AUTH_RESET_PASSWORD: '/auth/reset-password',

  // Onboarding — Localização: única fonte de país/estado/cidade da tela,
  // já retorna o tenantId de cada cidade com franquia ATIVO (ver app.store.ts).
  PUBLIC_FRANCHISE_LOCATIONS: '/public/franchise-locations',
  // Fallback de último recurso quando não há tenantId resolvido pela tela de
  // Localização (ex.: entradas de dev que pulam o onboarding) — nunca deve
  // ser o caminho normal depois que o usuário passa pela Localização.
  TENANT_PUBLIC_DEFAULT: '/tenants/public/default',

  // Passenger
  PASSENGER_REGISTER: '/passengers/register',
  PASSENGER_PROFILE: '/passengers/me',

  // Driver — Autocadastro (wizard, público/pré-login)
  DRIVER_REGISTER: '/drivers/register',
  DRIVER_REGISTRATION_DOCUMENT_TYPES: '/drivers/registration/document-types',
  DRIVER_REGISTRATION_VEHICLE_CATEGORIES: '/drivers/registration/vehicle-categories',
  DRIVER_REGISTRATION_SERVICE_OPTIONS: '/drivers/registration/service-options',
  DRIVER_REGISTRATION_CONTRACT: '/drivers/registration/contract',
  DRIVER_REGISTRATION_MODALITIES: '/drivers/registration/billing-modalities',

  // Driver
  DRIVER_PROFILE: '/drivers/me',
  DRIVER_DOCUMENTS: '/drivers/me/documents',
  DRIVER_STATUS: '/drivers/me/status',
  DRIVER_CHARGING_MODEL: '/drivers/me/charging-model',
  DRIVER_ONLINE: '/drivers/me/online',

  // Motoristas (backend real — ver backend/src/motoristas/motoristas.controller.ts;
  // prefixo /motoristas, distinto do bloco "Driver" acima que aponta pra
  // /drivers/me/* — scaffold antigo, sem rota real correspondente hoje).
  MOTORISTA_ME: '/motoristas/me',

  // Corridas (backend real — ver backend/src/corridas/corridas.controller.ts;
  // distinto do bloco "Rides" abaixo, que aponta pra rotas /rides/* que não
  // existem no backend real ainda)
  CORRIDAS_OFERTA_PENDENTE: '/corridas/oferta-pendente',
  CORRIDA_ACEITAR: (id: string) => `/corridas/${id}/aceitar`,
  CORRIDA_RECUSAR: (id: string) => `/corridas/${id}/recusar`,
  // Card 02 — Corrida Aceita
  CORRIDA_ACEITA_ATUAL: '/corridas/aceita-atual',
  CORRIDA_MENSAGEM_RAPIDA: (id: string) => `/corridas/${id}/mensagem-rapida`,

  // Ciclo operacional completo (Estados 03–10, ver backend/src/corridas/corridas.controller.ts)
  CORRIDA_STATUS: (id: string) => `/corridas/${id}/status`,
  CORRIDA_INICIAR: (id: string) => `/corridas/${id}/iniciar`,
  CORRIDA_FINALIZAR: (id: string) => `/corridas/${id}/finalizar`,
  CORRIDA_CANCELAR: (id: string) => `/corridas/${id}/cancelar`,
  CORRIDA_AVALIAR: (id: string) => `/corridas/${id}/avaliar`,
  // Dinâmica de paradas — sub-estado de EM_ANDAMENTO (ver corrida.entity.ts)
  CORRIDA_PARADA_CHEGAR: (id: string, index: number) => `/corridas/${id}/paradas/${index}/chegar`,
  CORRIDA_PARADA_CONCLUIR: (id: string, index: number) => `/corridas/${id}/paradas/${index}/concluir`,

  // Tracking (backend real — ver backend/src/tracking/tracking.controller.ts)
  TRACKING_LOCATION: '/tracking/location',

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
  NOTIFICATION_READ: (id: string) => `/notifications/${id}/read`,
  NOTIFICATIONS_READ_ALL: '/notifications/read-all',
  PUSH_TOKEN: '/notifications/push-token',

  // Profile
  PROFILE: '/users/me',
  PROFILE_AVATAR: '/users/me/avatar',
  DELETE_ACCOUNT: '/users/me',

  // SOS
  SOS_ALERT: '/sos/alert',
  SOS_CONTACTS: '/sos/contacts',
} as const;
