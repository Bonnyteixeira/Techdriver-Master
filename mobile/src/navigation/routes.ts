export const Routes = {
  // Roots
  ONBOARDING: 'Onboarding',
  AUTH: 'Auth',
  PASSENGER_ROOT: 'PassengerRoot',
  DRIVER_ROOT: 'DriverRoot',

  // Onboarding
  SPLASH: 'Splash',
  WELCOME: 'Welcome',
  COUNTRY: 'Country',
  PROFILE_SELECTION: 'ProfileSelection',

  // Auth — Login
  LOGIN: 'Login',
  FORGOT_PASSWORD: 'ForgotPassword',
  BIOMETRIC_GATE: 'BiometricGate',
  // P0-15 — etapas intermediárias do login (tempToken do backend).
  MFA_VERIFY: 'MfaVerify',
  PASSWORD_CHANGE_REQUIRED: 'PasswordChangeRequired',
  // RN-040 / TELA-08 — reaceite de termos com versão nova.
  TERMS_RECONSENT: 'TermsReconsent',
  // RN-036 / TELA-09 e TELA-10 — operação da cidade indisponível + troca de cidade.
  SERVICE_UNAVAILABLE: 'ServiceUnavailable',
  CHANGE_CITY: 'ChangeCity',
  // TELA-06 — explicação antes de pedir localização e notificações.
  PERMISSIONS_PRIMER: 'PermissionsPrimer',
  // Espera curta das consultas de boot (termos/primer) antes da Home.
  APP_BOOT_GATE: 'AppBootGate',
  // RN-075 / TELA-11 — troca de perfil na mesma conta.
  SWITCH_PROFILE: 'SwitchProfile',

  // Auth — Passenger Register (wizard dinâmico, 7 etapas + conclusão)
  PASSENGER_REG_SELFIE: 'PassengerRegSelfie',
  PASSENGER_REG_PERSONAL: 'PassengerRegPersonal',
  // RN-038 / TELA-03 — confirmação do telefone por código (WhatsApp; SMS opcional).
  PASSENGER_REG_PHONE_OTP: 'PassengerRegPhoneOtp',
  PASSENGER_REG_ADDRESS: 'PassengerRegAddress',
  PASSENGER_REG_CREDENTIALS: 'PassengerRegCredentials',
  PASSENGER_REG_EMERGENCY_CONTACT: 'PassengerRegEmergencyContact',
  PASSENGER_REG_PAYMENT: 'PassengerRegPayment',
  // Sem PASSENGER_REG_SUCCESS de propósito — diferente do motorista (que tem
  // status PENDENTE/EM_ANALISE e por isso precisa de uma tela de conclusão
  // própria), o passageiro já sai ATIVO: TermsScreen conclui o cadastro e
  // deixa o AppNavigator trocar sozinho pra Home real assim que a sessão
  // autentica, sem interstitial nenhum.
  PASSENGER_REG_TERMS: 'PassengerRegTerms',

  // Auth — Driver Register (wizard dinâmico, 10 etapas)
  DRIVER_REG_PHOTO: 'DriverRegPhoto',
  DRIVER_REG_PERSONAL: 'DriverRegPersonal',
  // RN-038 / TELA-04 — confirmação do telefone por código (WhatsApp; SMS opcional).
  DRIVER_REG_PHONE_OTP: 'DriverRegPhoneOtp',
  DRIVER_REG_ADDRESS: 'DriverRegAddress',
  DRIVER_REG_VEHICLE: 'DriverRegVehicle',
  DRIVER_REG_DOCUMENTS: 'DriverRegDocuments',
  DRIVER_REG_SERVICES: 'DriverRegServices',
  DRIVER_REG_BANKING: 'DriverRegBanking',
  DRIVER_REG_CREDENTIALS: 'DriverRegCredentials',
  DRIVER_REG_CONTRACT: 'DriverRegContract',
  DRIVER_REG_MODALITY: 'DriverRegModality',
  DRIVER_REG_SUCCESS: 'DriverRegSuccess',

  // Passenger — Core
  PASSENGER_HOME: 'PassengerHome',
  PASSENGER_RIDES: 'PassengerRides',
  PASSENGER_RIDE_REQUEST: 'PassengerRideRequest',
  PASSENGER_RIDE_CONFIRM_PAYMENT: 'PassengerRideConfirmPayment',
  PASSENGER_RIDE_TRACKING: 'PassengerRideTracking',
  PASSENGER_RIDE_ACTIVE: 'PassengerRideActive',
  PASSENGER_RIDE_COMPLETED: 'PassengerRideCompleted',
  // P0-22 / TELA-21 — fim da janela de despacho sem aceite.
  PASSENGER_NO_DRIVER_FOUND: 'PassengerNoDriverFound',
  // TELA-15 / RN-077 — detalhe da categoria (capacidade, bagagem, pet).
  PASSENGER_CATEGORY_DETAIL: 'PassengerCategoryDetail',
  // TELA-12 — ajuste do ponto de embarque (pin arrastável + reverse geocode).
  PASSENGER_PICKUP_ADJUST: 'PassengerPickupAdjust',
  // RN-078 / TELA-13 e TELA-14 — agendar corrida e corridas agendadas.
  PASSENGER_SCHEDULE_RIDE: 'PassengerScheduleRide',
  PASSENGER_SCHEDULED_RIDES: 'PassengerScheduledRides',
  PASSENGER_NOTIFICATIONS: 'PassengerNotifications',
  PASSENGER_NOTIFICATION_DETAIL: 'PassengerNotificationDetail',
  PASSENGER_HISTORY: 'PassengerHistory',
  PASSENGER_RIDE_DETAIL: 'PassengerRideDetail',
  // P1-08 / TELA-33 — recibo detalhado (composição do valor vinda do servidor).
  PASSENGER_RIDE_RECEIPT: 'PassengerRideReceipt',
  // P1-09 / TELA-34, TELA-35 — contestação de valor (abrir e acompanhar).
  PASSENGER_FARE_DISPUTE: 'PassengerFareDispute',
  PASSENGER_FARE_DISPUTE_DETAIL: 'PassengerFareDisputeDetail',
  PASSENGER_TIP: 'PassengerTip', // RN-067 / TELA-36
  // Etapa 2 — pagamento da corrida.
  PASSENGER_PAYMENT_FAILED: 'PassengerPaymentFailed', // TELA-20
  PASSENGER_PIX_PAYMENT: 'PassengerPixPayment', // TELA-18
  PASSENGER_PIX_EXPIRED: 'PassengerPixExpired', // TELA-19 (mesma tela, estado vencido)
  PASSENGER_WALLET: 'PassengerWallet',
  PASSENGER_PAYMENTS: 'PassengerPayments',
  PASSENGER_REFERRALS: 'PassengerReferrals',
  PASSENGER_FAVORITES: 'PassengerFavorites',
  PASSENGER_FAVORITE_DETAIL: 'PassengerFavoriteDetail',
  PASSENGER_FAQ: 'PassengerFAQ',
  PASSENGER_FAQ_ARTICLE: 'PassengerFAQArticle',
  PASSENGER_FAQ_FAVORITES: 'PassengerFAQFavorites',
  PASSENGER_SUPPORT_CHAT: 'PassengerSupportChat', // COMP-F8-01
  PASSENGER_SOS: 'PassengerSOS',
  PASSENGER_RIDE_CHAT: 'PassengerRideChat', // TELA-25 / F5-05
  PASSENGER_SOS_CONTACTS: 'PassengerSOSContacts',
  PASSENGER_SOS_REPORT: 'PassengerSOSReport',
  PASSENGER_SOS_HISTORY: 'PassengerSOSHistory',
  PASSENGER_LANGUAGE: 'PassengerLanguage',
  PASSENGER_COMPLAINTS: 'PassengerComplaints',
  PASSENGER_COMPLAINT_DETAIL: 'PassengerComplaintDetail',
  PASSENGER_LOST_FOUND: 'PassengerLostFound',
  PASSENGER_LOST_ITEM_DETAIL: 'PassengerLostItemDetail',
  PASSENGER_CITY_CENTER: 'PassengerCityCenter',
  PASSENGER_ABOUT: 'PassengerAbout',
  PASSENGER_ABOUT_POLICY: 'PassengerAboutPolicy',

  // Passenger — Account
  PASSENGER_PROFILE: 'PassengerProfile',
  PASSENGER_EDIT_PROFILE: 'PassengerEditProfile',
  PASSENGER_DELETE_ACCOUNT: 'PassengerDeleteAccount',
  PASSENGER_LOGOUT: 'PassengerLogout',

  // Driver — Core
  DRIVER_HOME: 'DriverHome',
  DRIVER_RIDES: 'DriverRides',
  DRIVER_SOUND_GALLERY: 'DriverSoundGallery',
  DRIVER_RIDE_ACTIVE: 'DriverRideActive',
  DRIVER_RIDE_SUMMARY: 'DriverRideSummary', // TELA-32 — resumo reabrível da corrida finalizada
  DRIVER_NOTIFICATIONS: 'DriverNotifications',
  DRIVER_NOTIFICATION_DETAIL: 'DriverNotificationDetail',
  DRIVER_HISTORY: 'DriverHistory',
  DRIVER_WALLET: 'DriverWallet',
  // MEN-11 / TELA-41 — Meu Plano e Pagamentos (modalidade, boletos, Pix da diária).
  DRIVER_PLAN_AND_PAYMENTS: 'DriverPlanAndPayments',
  // "Meus serviços": o motorista ativa os serviços personalizados que oferece (destino do push SERVICO_PERSONALIZADO).
  DRIVER_MY_SERVICES: 'DriverMyServices',
  DRIVER_REFERRALS: 'DriverReferrals',
  DRIVER_EARNINGS: 'DriverEarnings',
  DRIVER_FAQ: 'DriverFAQ',
  DRIVER_FAQ_ARTICLE: 'DriverFAQArticle',
  DRIVER_FAQ_FAVORITES: 'DriverFAQFavorites',
  DRIVER_SUPPORT_CHAT: 'DriverSupportChat', // COMP-F8-01
  DRIVER_SOS: 'DriverSOS',
  DRIVER_RIDE_CHAT: 'DriverRideChat', // TELA-25 / F5-05
  DRIVER_SOS_CONTACTS: 'DriverSOSContacts',
  DRIVER_SOS_REPORT: 'DriverSOSReport',
  DRIVER_SOS_HISTORY: 'DriverSOSHistory',
  DRIVER_LANGUAGE: 'DriverLanguage',
  DRIVER_COMPLAINTS: 'DriverComplaints',
  DRIVER_COMPLAINT_DETAIL: 'DriverComplaintDetail',
  DRIVER_LOST_ITEMS: 'DriverLostItems',
  DRIVER_LOST_ITEM_DETAIL: 'DriverLostItemDetail',
  // RN-076 / TELA-37 — avaliar o passageiro depois (corridas dos últimos 7 dias).
  DRIVER_RATE_PASSENGER_LATER: 'DriverRatePassengerLater',
  DRIVER_PERFORMANCE: 'DriverPerformance', // RN-074 / TELA-39
  DRIVER_PROGRESSION: 'DriverProgression', // Progressão: categorias por desempenho + níveis
  DRIVER_ABOUT: 'DriverAbout',
  // Leitura de um termo/política vigente aberto a partir da tela Sobre.
  DRIVER_ABOUT_POLICY: 'DriverAboutPolicy',

  // Driver — Vehicle (tudo consolidado numa tela só, ver VehicleInfoScreen)
  DRIVER_VEHICLE: 'DriverVehicle',
  DRIVER_VEHICLE_PHOTOS: 'DriverVehiclePhotos', // TELA-40

  // Driver — Documents
  DRIVER_DOCUMENTS: 'DriverDocuments',
  // P0-16 / TELA-05 — conta não ATIVA (em análise, pendente, reprovada, suspensa, bloqueada).
  DRIVER_ACCOUNT_STATUS: 'DriverAccountStatus',
  // Cadastro feito pelo painel — "Completar cadastro" do passageiro.
  PASSENGER_COMPLETE_REGISTRATION: 'PassengerCompleteRegistration',
  DRIVER_UPLOAD_DOCUMENT: 'DriverUploadDocument',
  DRIVER_DOCUMENT_DETAILS: 'DriverDocumentDetails',
  DRIVER_DOCUMENT_STATUS: 'DriverDocumentStatus',

  // Driver — Banking
  DRIVER_PAYMENT_METHODS: 'DriverPaymentMethods',
  DRIVER_WITHDRAW: 'DriverWithdraw',

  // Driver — Account
  DRIVER_PROFILE: 'DriverProfile',
  DRIVER_EDIT_PROFILE: 'DriverEditProfile',
  DRIVER_DELETE_ACCOUNT: 'DriverDeleteAccount',
  DRIVER_LOGOUT: 'DriverLogout',

  // Settings (shared)
  THEME_SETTINGS: 'ThemeSettings',
  SECURITY_SETTINGS: 'SecuritySettings',
  CHANGE_PASSWORD: 'ChangePassword',
  TWO_FACTOR_SETUP: 'TwoFactorSetup',
} as const;

export type RouteName = (typeof Routes)[keyof typeof Routes];
