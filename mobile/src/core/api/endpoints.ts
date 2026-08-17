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

  // Motoristas (backend real — ver backend/src/motoristas/motoristas.controller.ts;
  // prefixo /motoristas, distinto do bloco "Driver" acima que aponta pra
  // /drivers/me/* — scaffold antigo, sem rota real correspondente hoje).
  MOTORISTA_ME: '/motoristas/me',
  // Tela "Informações do Veículo" — Central de Consulta/Documentação real
  // (ver backend/src/veiculos/veiculos.controller.ts GET /veiculos/me e
  // backend/src/motoristas/driver-documents.controller.ts GET/POST
  // /motoristas/documentos/minhas*) — tudo dinâmico por tenant, nada fixo.
  VEICULO_ME: '/veiculos/me',
  MOTORISTA_ME_SERVICOS: '/motoristas/me/servicos-personalizados',
  MOTORISTA_ME_ATIVIDADES: '/motoristas/me/atividades',
  DOCUMENTOS_MINHAS: '/motoristas/documentos/minhas',
  DOCUMENTO_MEU_ARQUIVO: (id: string) => `/motoristas/documentos/minhas/${id}/arquivo`,
  // Toggle Online/Offline/Busy real (POST /motoristas/:id/status) — grava
  // motoristas.online_status E abre/fecha DriverOnlineSession (ver
  // MotoristasService.setOnlineStatus), fonte real do card "Tempo Online" do
  // Histórico. Precisa do id do PRÓPRIO motorista (de MOTORISTA_ME), não de
  // outra rota — @Roles(DRIVER) não restringe :id ao próprio motorista no
  // backend, então nunca chamar com um id que não veio do perfil carregado.
  MOTORISTA_STATUS: (id: string) => `/motoristas/${id}/status`,

  // Formas de Recebimento (backend real — ver
  // backend/src/motoristas/driver-payment-methods.controller.ts) — várias
  // contas bancárias e chaves Pix, uma marcada Principal de cada tipo.
  DRIVER_BANK_ACCOUNTS: '/motoristas/me/bank-accounts',
  DRIVER_BANK_ACCOUNT_BY_ID: (id: string) => `/motoristas/me/bank-accounts/${id}`,
  DRIVER_BANK_ACCOUNT_PRINCIPAL: (id: string) => `/motoristas/me/bank-accounts/${id}/principal`,
  DRIVER_PIX_KEYS: '/motoristas/me/pix-keys',
  DRIVER_PIX_KEY_BY_ID: (id: string) => `/motoristas/me/pix-keys/${id}`,
  DRIVER_PIX_KEY_PRINCIPAL: (id: string) => `/motoristas/me/pix-keys/${id}/principal`,

  // Corridas (backend real — ver backend/src/corridas/corridas.controller.ts;
  // distinto do bloco "Rides" abaixo, que aponta pra rotas /rides/* que não
  // existem no backend real ainda)
  CORRIDAS_OFERTA_PENDENTE: '/corridas/oferta-pendente',
  // Mapa de Calor real (backend/src/corridas/corridas.controller.ts —
  // GET /corridas/heatmap, sempre travado no próprio tenant pra quem não é
  // Matriz) — pontos de origem de corridas recentes, usados pro overlay de
  // zonas de maior demanda no mapa do motorista.
  CORRIDA_HEATMAP: '/corridas/heatmap',
  CORRIDA_ACEITAR: (id: string) => `/corridas/${id}/aceitar`,
  CORRIDA_RECUSAR: (id: string) => `/corridas/${id}/recusar`,
  // Card 02 — Corrida Aceita
  CORRIDA_ACEITA_ATUAL: '/corridas/aceita-atual',
  // Menu do Motorista — Histórico/Ganhos (ver findMinhas/getResumoFiltradoComoMotorista
  // em corridas.service.ts — únicas rotas seguras pro motorista ver as PRÓPRIAS
  // corridas; GET /corridas/:id também é seguro pra DRIVER, mas via findOneComoMotorista)
  CORRIDA_MINHAS: '/corridas/minhas',
  // Resumo financeiro do Histórico (Corridas/Ganhos/Km/Tempo Online) — aceita
  // os MESMOS filtros de CORRIDA_MINHAS (ver history.service.ts).
  CORRIDA_MINHAS_RESUMO: '/corridas/minhas/resumo-periodo',
  CORRIDA_MINHAS_GANHOS: '/corridas/minhas/ganhos',
  CORRIDA_DETALHE: (id: string) => `/corridas/${id}`,

  // Menu do Motorista — Carteira (ver GET /wallets/me* e POST/GET
  // /withdrawal-requests/minha(s) em wallets.controller.ts/withdrawals.controller.ts
  // — únicas rotas seguras pro motorista ver/mexer na PRÓPRIA carteira)
  WALLET_ME: '/wallets/me',
  WALLET_ME_TRANSACTIONS: '/wallets/me/transactions',
  WALLET_ME_PIX_KEY: '/wallets/me/pix-key',
  WALLET_ME_WITHDRAW: '/withdrawal-requests/minha',
  WALLET_ME_WITHDRAWALS: '/withdrawal-requests/minhas',
  // Menu do Motorista — Carteira ("Modalidade Operacional" / "Repasse
  // Programado"), ver backend/src/operational-rules/operational-rules.controller.ts.
  OPERATIONAL_RULES_ME: '/operational-rules/me',
  // Menu do Motorista — Centro de Indicações (ver backend/src/referrals/referrals.controller.ts
  // — únicas rotas seguras pro motorista ver/mexer nas PRÓPRIAS indicações).
  REFERRALS_ME: '/referrals/me',
  REFERRALS_ME_HISTORICO: '/referrals/me/historico',
  REFERRALS_ME_COMPARTILHAR: '/referrals/me/compartilhar',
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

  // Notifications
  NOTIFICATIONS: '/notifications',
  NOTIFICATION_BY_ID: (id: string) => `/notifications/${id}`,
  NOTIFICATION_READ: (id: string) => `/notifications/${id}/read`,
  NOTIFICATION_DELETE: (id: string) => `/notifications/${id}`,
  NOTIFICATIONS_READ_ALL: '/notifications/read-all',
  NOTIFICATIONS_DELETE_READ: '/notifications/read',
  PUSH_TOKEN: '/notifications/push-token',

  // Profile
  PROFILE: '/users/me',
  PROFILE_AVATAR: '/users/me/avatar',
  DELETE_ACCOUNT: '/users/me',

  // SOS
  SOS_ALERT: '/sos/alert',
  SOS_CONTACTS: '/sos/contacts',
} as const;
