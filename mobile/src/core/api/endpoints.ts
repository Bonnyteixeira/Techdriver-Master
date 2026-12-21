export type ActorBase = 'motoristas' | 'passengers';

export const Endpoints = {
  // Auth
  AUTH_LOGIN: '/auth/login',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_REFRESH: '/auth/refresh',
  AUTH_ME: '/auth/me',
  AUTH_FORGOT_PASSWORD: '/auth/forgot-password',
  AUTH_RESET_PASSWORD: '/auth/reset-password',
  AUTH_CHANGE_PASSWORD: '/auth/change-password',
  AUTH_MY_ACCESS_HISTORY: '/auth/my-access-history',
  AUTH_MY_DEVICES: '/auth/my-devices',
  AUTH_LOGOUT_ALL: '/auth/logout-all',
  AUTH_MFA_SETUP: '/auth/mfa/setup',
  AUTH_MFA_VERIFY_SETUP: '/auth/mfa/verify-setup',
  AUTH_MFA_DISABLE: '/auth/mfa/disable',
  AUTH_VERIFY_PASSWORD: '/auth/verify-password',
  // P0-15 — etapas intermediárias do login (tempToken de login()).
  AUTH_MFA_VALIDATE: '/auth/mfa/validate',
  AUTH_MFA_SETUP_TOKEN: '/auth/mfa/setup-token',
  AUTH_MFA_VERIFY_SETUP_TOKEN: '/auth/mfa/verify-setup-token',
  AUTH_COMPLETE_PASSWORD_CHANGE: '/auth/complete-password-change',

  // RN-040 — termos versionados (vigentes, pendências e reaceite).
  LEGAL_TERMS_PUBLIC: '/public/legal-terms',
  LEGAL_TERMS_ME_PENDING: '/legal-terms/me/pending',
  LEGAL_TERMS_ME_ACCEPT: '/legal-terms/me/accept',

  // RN-038 — OTP de telefone no cadastro.
  PHONE_OTP_SEND: '/public/phone-verification/send',
  PHONE_OTP_VERIFY: '/public/phone-verification/verify',

  // RN-075 — perfis da mesma conta (passageiro ↔ motorista).
  AUTH_PROFILES: '/auth/profiles',
  AUTH_PROFILES_SWITCH: '/auth/profiles/switch',
  AUTH_PROFILES_PASSENGER: '/auth/profiles/passenger',
  DRIVER_REGISTER_EXISTING: '/drivers/register/existing-account',
  // Cadastro feito pelo painel: o motorista/passageiro completa pelo app o que faltou.
  DRIVER_REGISTER_COMPLETAR: '/drivers/register/completar',
  PASSENGER_REGISTER_COMPLETAR: '/passengers/register/completar',

  // Excluir Conta — App Motorista
  ACCOUNT_DELETION_REASONS: '/motoristas/me/account-deletion/reasons',
  ACCOUNT_DELETION_CREATE: '/motoristas/me/account-deletion',

  // Excluir Conta — App Passageiro (backend/src/lgpd/account-deletion-passenger.controller.ts,
  // espelha o bloco acima 1:1 sobre o MESMO motor de LGPD)
  PASSENGER_ACCOUNT_DELETION_REASONS: '/passengers/me/account-deletion/reasons',
  PASSENGER_ACCOUNT_DELETION_CREATE: '/passengers/me/account-deletion',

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

  // "Meu Perfil" (ver backend/src/passageiros/passenger-profile.controller.ts) —
  // perfil completo/foto/estatísticas/troca de telefone e e-mail (OTP por
  // e-mail, sem infra de SMS)/solicitação LGPD. Distinto de PASSENGER_PROFILE
  // acima, que só devolve o perfil MÍNIMO (id/tenantId/name/profilePhotoUrl).
  PASSENGER_ME_PROFILE: '/passengers/me/profile',
  PASSENGER_ME_PROFILE_PHOTO: '/passengers/me/profile/photo',
  PASSENGER_ME_STATS: '/passengers/me/stats',
  PASSENGER_ME_PHONE_REQUEST_OTP: '/passengers/me/profile/phone/request-otp',
  PASSENGER_ME_PHONE_CONFIRM_OTP: '/passengers/me/profile/phone/confirm-otp',
  PASSENGER_ME_EMAIL_REQUEST_OTP: '/passengers/me/profile/email/request-otp',
  PASSENGER_ME_EMAIL_CONFIRM_OTP: '/passengers/me/profile/email/confirm-otp',
  PASSENGER_ME_LGPD_DATA_REQUEST: '/passengers/me/lgpd/data-request',

  // Formas de Pagamento do passageiro (backend real — ver
  // backend/src/passenger-payment-methods/passenger-payment-methods.controller.ts).
  // Cartão tokenizado só é salvo aqui (autenticado), nunca no cadastro público.
  PASSENGER_PAYMENT_METHODS: '/passengers/me/payment-methods',
  PASSENGER_WALLET: '/passengers/me/wallet',
  PASSENGER_WALLET_TRANSACTIONS: '/passengers/me/wallet/transactions',
  PASSENGER_WALLET_TOPUP_PIX: '/passengers/me/wallet/topup-pix',
  PASSENGER_WALLET_AUTO_USE: '/passengers/me/wallet/auto-use',
  PASSENGER_WALLET_COUPONS: '/passengers/me/wallet/coupons',
  PASSENGER_CASH_PREFERENCE: '/passengers/me/cash',
  PASSENGER_DEFAULT_PAYMENT_METHOD: '/passengers/me/default-payment-method',
  PASSENGER_PIX_KEYS: '/passengers/me/pix-keys',
  PASSENGER_PIX_KEY_BY_ID: (id: string) => `/passengers/me/pix-keys/${id}`,
  PASSENGER_PIX_KEY_PRINCIPAL: (id: string) => `/passengers/me/pix-keys/${id}/principal`,
  PASSENGER_CARDS: '/passengers/me/cards',
  PASSENGER_CARD_BY_ID: (id: string) => `/passengers/me/cards/${id}`,
  PASSENGER_CARD_PRINCIPAL: (id: string) => `/passengers/me/cards/${id}/principal`,
  // P0-01 / CAP-03 — cartão cadastrado no SDK do gateway (SetupIntent).
  PASSENGER_CARD_SETUP: '/passengers/me/cards/setup',
  // CAP-02 — formas de pagamento da corrida disponíveis no tenant + chave pública.
  PASSENGER_PAYMENT_CONFIG: '/passengers/me/payment-config',
  // TELA-18/19/20 · F3-13 · F3-16 — pagamento da própria corrida.
  CORRIDA_PAGAMENTO: (id: string) => `/corridas/${id}/pagamento`,
  CORRIDA_PAGAMENTO_NOVA_TENTATIVA: (id: string) => `/corridas/${id}/pagamento/nova-tentativa`,
  CORRIDA_PAGAMENTO_PIX_REEMITIR: (id: string) => `/corridas/${id}/pagamento/pix/reemitir`,

  // Motorista — mensalidade (parcelas) e diária por Pix (MEN-05/10/11, DIA-01).
  DRIVER_MENSALIDADE_PARCELAS: '/motoristas/me/mensalidade/parcelas',
  DRIVER_MENSALIDADE_PARCELA_COBRANCA: (id: string) => `/motoristas/me/mensalidade/parcelas/${id}/cobranca`,
  DRIVER_DIARIA: '/motoristas/me/diaria',
  DRIVER_DIARIA_PIX: '/motoristas/me/diaria/pix',
  DRIVER_PLANO: '/motoristas/me/plano',

  // Carrinhos de motoristas próximos na Home (decorativo — ver
  // backend/src/passageiros/passenger-profile.controller.ts, reaproveita
  // TrackingService.getDriverPositions, nunca posição/identidade inventada).
  PASSENGER_NEARBY_DRIVERS: '/passengers/me/nearby-drivers',

  // Driver — Autocadastro (wizard, público/pré-login)
  DRIVER_REGISTER: '/drivers/register',
  DRIVER_REGISTRATION_DOCUMENT_TYPES: '/drivers/registration/document-types',
  DRIVER_REGISTRATION_VEHICLE_CATEGORIES: '/drivers/registration/vehicle-categories',
  DRIVER_REGISTRATION_SERVICE_OPTIONS: '/drivers/registration/service-options',
  DRIVER_REGISTRATION_CONTRACT: '/drivers/registration/contract',
  DRIVER_REGISTRATION_MODALITIES: '/drivers/registration/billing-modalities',

  // Driver
  DRIVER_PROFILE: '/drivers/me',
  DRIVER_STATUS: '/drivers/me/status',

  // Motoristas (backend real — ver backend/src/motoristas/motoristas.controller.ts;
  // prefixo /motoristas, distinto do bloco "Driver" acima que aponta pra
  // /drivers/me/* — scaffold antigo, sem rota real correspondente hoje).
  MOTORISTA_ME: '/motoristas/me',
  // P0-16 / TELA-05 — situação da conta (só ATIVO opera).
  MOTORISTA_ME_ACCOUNT_STATUS: '/motoristas/me/account-status',
  // Tela "Informações do Veículo" — Central de Consulta/Documentação real
  // (ver backend/src/veiculos/veiculos.controller.ts GET /veiculos/me e
  // backend/src/motoristas/driver-documents.controller.ts GET/POST
  // /motoristas/documentos/minhas*) — tudo dinâmico por tenant, nada fixo.
  VEICULO_ME: '/veiculos/me',
  // TELA-40 — fotos do veículo do motorista logado.
  VEICULO_FOTOS_POSICOES: '/veiculos/fotos/posicoes',
  VEICULO_ME_FOTOS: '/veiculos/me/fotos',
  VEICULO_ME_FOTO: (fotoId: string) => `/veiculos/me/fotos/${fotoId}`,
  VEICULO_ME_FOTO_TIPO: (tipo: string) => `/veiculos/me/fotos/${encodeURIComponent(tipo)}`,
  MOTORISTA_ME_SERVICOS: '/motoristas/me/servicos-personalizados',
  // "Meus serviços": todos os serviços ativos da franquia + o que o motorista aceita (GET); salvar = PUT em MOTORISTA_ME_SERVICOS.
  MOTORISTA_ME_SERVICOS_DISPONIVEIS: '/motoristas/me/servicos-personalizados/disponiveis',
  MOTORISTA_ME_ATIVIDADES: '/motoristas/me/atividades',
  MOTORISTA_ME_PROFILE: '/motoristas/me/profile',
  MOTORISTA_ME_PROFILE_PHOTO: '/motoristas/me/profile/photo',
  // Troca de telefone/e-mail com OTP por e-mail (BR-PERFIL-004/005, achado de
  // auditoria — espelha PASSENGER_ME_PHONE_*/PASSENGER_ME_EMAIL_* abaixo).
  MOTORISTA_ME_PHONE_REQUEST_OTP: '/motoristas/me/profile/phone/request-otp',
  MOTORISTA_ME_PHONE_CONFIRM_OTP: '/motoristas/me/profile/phone/confirm-otp',
  MOTORISTA_ME_EMAIL_REQUEST_OTP: '/motoristas/me/profile/email/request-otp',
  MOTORISTA_ME_EMAIL_CONFIRM_OTP: '/motoristas/me/profile/email/confirm-otp',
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
  // Solicitar Corrida (app passageiro) — backend real, ver
  // backend/src/corridas/corridas.controller.ts.
  CORRIDAS: '/corridas',
  CORRIDA_ESTIMAR: '/corridas/estimar',
  CORRIDA_ESTIMAR_LOTE: '/corridas/estimar/lote',
  // RN-078 — agendamentos do próprio passageiro (corridas-agendadas.controller.ts).
  CORRIDAS_AGENDADAS_MINHAS: '/corridas/agendadas/minhas',
  CORRIDA_AGENDADA_MINHA: (id: string) => `/corridas/agendadas/minhas/${id}`,
  SERVICE_CATEGORIES: '/service-categories',
  PASSENGER_AVAILABLE_SERVICES: '/passengers/me/available-services',
  PASSENGER_FAVORITE_PLACES: '/passengers/me/favorite-places',
  PASSENGER_FAVORITE_PLACE_BY_ID: (id: string) => `/passengers/me/favorite-places/${id}`,
  PASSENGER_FAVORITE_PLACE_USAR: (id: string) => `/passengers/me/favorite-places/${id}/usar`,
  PASSENGER_RECENT_DESTINATIONS: '/passengers/me/recent-destinations',
  CUPOM_VALIDAR: '/cupons/validar',
  TRACKING_REVERSE_GEOCODE: '/tracking/reverse-geocode',
  TRACKING_PLACES_AUTOCOMPLETE: '/tracking/places/autocomplete',
  TRACKING_PLACES_DETAILS: '/tracking/places/details',
  TRACKING_ROUTE_CALCULATE: '/tracking/route/calculate',

  CORRIDAS_OFERTA_PENDENTE: '/corridas/oferta-pendente',
  // Mapa de Calor real (backend/src/corridas/corridas.controller.ts —
  // GET /corridas/heatmap, sempre travado no próprio tenant pra quem não é
  // Matriz) — pontos de origem de corridas recentes, usados pro overlay de
  // zonas de maior demanda no mapa do motorista.
  CORRIDA_HEATMAP: '/corridas/heatmap',
  // Centro Operacional Inteligente — nível agregado de movimento
  // (verde/amarelo/vermelho), nunca posição de terceiros.
  CORRIDA_STATUS_OPERACIONAL: '/corridas/status-operacional',
  CORRIDA_ACEITAR: (id: string) => `/corridas/${id}/aceitar`,
  CORRIDA_RECUSAR: (id: string) => `/corridas/${id}/recusar`,
  // Card 02 — Corrida Aceita
  CORRIDA_ACEITA_ATUAL: '/corridas/aceita-atual',
  // P0-19 — retomada da corrida em curso ao abrir o app (passageiro e motorista).
  CORRIDA_MINHA_ATIVA: '/corridas/minha-ativa',
  // Menu do Motorista — Histórico/Ganhos (ver findMinhas/getResumoFiltradoComoMotorista
  // em corridas.service.ts — únicas rotas seguras pro motorista ver as PRÓPRIAS
  // corridas; GET /corridas/:id também é seguro pra DRIVER, mas via findOneComoMotorista)
  CORRIDA_MINHAS: '/corridas/minhas',
  // Resumo financeiro do Histórico (Corridas/Ganhos/Km/Tempo Online) — aceita
  // os MESMOS filtros de CORRIDA_MINHAS (ver history.service.ts).
  CORRIDA_MINHAS_RESUMO: '/corridas/minhas/resumo-periodo',
  CORRIDA_MINHAS_GANHOS: '/corridas/minhas/ganhos',
  CORRIDA_MINHAS_DESEMPENHO: '/corridas/minhas/desempenho', // RN-074
  // Progressão de motoristas — "Minha evolução" (categorias por desempenho + níveis).
  PROGRESSAO_ME: '/progressao/me',
  PROGRESSAO_ME_CATEGORIA: (categoriaId: string) => `/progressao/me/categorias/${categoriaId}`,
  CORRIDA_DETALHE: (id: string) => `/corridas/${id}`,
  CORRIDA_MOTORISTA: (id: string) => `/corridas/${id}/motorista`,
  // P0-18 — última posição do motorista (o resto chega por WS `driver.location`).
  CORRIDA_MOTORISTA_POSICAO: (id: string) => `/corridas/${id}/motorista/posicao`,
  // F5-02 — ETA real (rota) até embarque / parada / destino.
  CORRIDA_ETA: (id: string) => `/corridas/${id}/eta`,
  // RN-061 — ligação mascarada (o telefone real da outra parte nunca vem ao app).
  CORRIDA_LIGAR: (id: string) => `/corridas/${id}/ligar`,
  // F5-05 — chat da corrida (passageiro ↔ motorista).
  CORRIDA_CHAT: (id: string) => `/corridas/${id}/chat`,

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
  // RN-064 / TELA-31 — recebimento em dinheiro (recebi/troco ou não pagou).
  CORRIDA_DINHEIRO: (id: string) => `/corridas/${id}/dinheiro`,
  // TELA-32 / F6-01 — resumo reabrível da corrida finalizada (motorista).
  CORRIDA_RESUMO_MOTORISTA: (id: string) => `/corridas/${id}/resumo-motorista`,
  CORRIDA_CANCELAR: (id: string) => `/corridas/${id}/cancelar`,
  // RN-055 — taxa que o cancelamento cobraria agora (status, aceite, categoria).
  CORRIDA_TAXA_CANCELAMENTO: (id: string) => `/corridas/${id}/taxa-cancelamento`,
  // Histórico do Passageiro — "excluir" é soft-hide (some só da PRÓPRIA
  // listagem, nunca apaga o registro real — ver corridas.service.ts).
  CORRIDA_OCULTAR_HISTORICO: (id: string) => `/corridas/${id}/ocultar-historico`,
  CORRIDA_AVALIAR: (id: string) => `/corridas/${id}/avaliar`,
  // P1-08 / RN-069 — recibo detalhado gerado pelo servidor (+ reenvio por e-mail).
  CORRIDA_RECIBO: (id: string) => `/corridas/${id}/recibo`,
  CORRIDA_RECIBO_EMAIL: (id: string) => `/corridas/${id}/recibo/email`,
  // P1-09 / RN-068 — contestação de valor (GET = a da corrida ou null; POST = abrir).
  CONTESTACAO_CORRIDA: (corridaId: string) => `/contestacoes/corrida/${corridaId}`,
  // RN-067 / TELA-36 — gorjeta ao motorista.
  GORJETA_CORRIDA: (corridaId: string) => `/gorjetas/corrida/${corridaId}`,
  // Missão Enterprise Gold Final (achado M) — Regra Operacional
  // `exigirConfirmacaoPassageiro`: sem isto, `iniciar()` (Estado 04) fica
  // bloqueado pra sempre (ver corridas.service.ts).
  CORRIDA_CONFIRMAR_SERVICO_PASSAGEIRO: (id: string) => `/corridas/${id}/confirmar-servico-passageiro`,
  // Dinâmica de paradas — sub-estado de EM_ANDAMENTO (ver corrida.entity.ts)
  CORRIDA_PARADA_CHEGAR: (id: string, index: number) => `/corridas/${id}/paradas/${index}/chegar`,
  CORRIDA_PARADA_CONCLUIR: (id: string, index: number) => `/corridas/${id}/paradas/${index}/concluir`,

  // Tracking (backend real — ver backend/src/tracking/tracking.controller.ts)
  TRACKING_LOCATION: '/tracking/location',
  // Centro Operacional Inteligente (Home do motorista) — geocode pra
  // centralizar o mapa na cidade da franquia, limite de velocidade via Roads
  // API (pode vir null fora da cobertura do Google, não é bug).
  TRACKING_GEOCODE: '/tracking/geocode',
  TRACKING_SPEED_LIMIT: '/tracking/speed-limit',
  TRACKING_GAS_STATIONS: '/tracking/gas-stations',

  // Cercas Geográficas (backend/src/geofences/geofences.controller.ts) —
  // leitura aberta pro DRIVER (escopada ao próprio tenant no backend), usada
  // pro overlay "Região da Franquia" na Home. `categoriaUrbana` filtra pra
  // Zonas Urbanas/Áreas Operacionais (Central da Cidade, passageiro) sem
  // trazer as cercas de despacho tradicionais junto.
  GEOFENCES_LIST: '/geofences',

  // Central da Cidade (app passageiro) — backend/src/urban-intelligence.
  // Leitura aberta a PASSENGER/DRIVER (ModuleAccessGuard libera esses papéis
  // por padrão, ver module-access.guard.ts).
  URBAN_WEATHER: '/urban-intelligence/weather',
  URBAN_MOBILIDADE: '/urban-intelligence/mobilidade',
  URBAN_STRATEGIC_POINTS: '/urban-intelligence/strategic-points',
  URBAN_EVENTS: '/urban-intelligence/urban-events',
  URBAN_ZONAS_MOVIMENTO: '/urban-intelligence/zonas-movimento',

  // AN-53 — chaves /rides/* removidas: o backend não tem essas rotas e nada
  // mais as usava. O fluxo de corrida real usa CORRIDA_* (/corridas/*).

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

  // Central de Ajuda (FAQ) — conteúdo 100% editorial (Painel Master), nunca
  // hardcoded no app. Tela compartilhada entre motorista e passageiro
  // (mobile/src/modules/shared/faq) — backend tem um controller espelhado
  // por perfil (help-articles-driver.controller.ts /
  // help-articles-passenger.controller.ts), por isso o `base` aqui.
  // COMP-F8-01 — chat com o suporte (Central de Ajuda).
  SUPPORT_CHAT: (base: ActorBase) => `/${base}/me/support-chat`,
  SUPPORT_CHAT_MESSAGES: (base: ActorBase) => `/${base}/me/support-chat/messages`,
  HELP_CATEGORIES: (base: ActorBase) => `/${base}/me/help/categories`,
  HELP_ARTICLES: (base: ActorBase) => `/${base}/me/help/articles`,
  HELP_ARTICLES_POPULAR: (base: ActorBase) => `/${base}/me/help/articles/popular`,
  HELP_ARTICLE_BY_ID: (base: ActorBase, id: string) => `/${base}/me/help/articles/${id}`,
  HELP_ARTICLE_FEEDBACK: (base: ActorBase, id: string) => `/${base}/me/help/articles/${id}/feedback`,
  HELP_ARTICLE_FAVORITE: (base: ActorBase, id: string) => `/${base}/me/help/articles/${id}/favorite`,
  HELP_FAVORITES: (base: ActorBase) => `/${base}/me/help/favorites`,
  HELP_FAQ: (base: ActorBase) => `/${base}/me/help/faq`,
  HELP_SEARCH: (base: ActorBase) => `/${base}/me/help/search`,

  // Sobre o TechDriver — conteúdo institucional do Painel Master (nada fixo
  // no app). Tela compartilhada entre motorista e passageiro
  // (mobile/src/modules/shared/about) — backend tem um controller espelhado
  // por perfil (company-driver.controller.ts / company-passenger.controller.ts),
  // por isso o `base` aqui, mesmo padrão de HELP_*/SOS_* acima.
  ABOUT: (base: ActorBase) => `/${base}/me/about`,
  ABOUT_POLICY: (base: ActorBase, id: string) => `/${base}/me/about/policies/${id}`,

  // Central SOS — tela compartilhada entre motorista e passageiro
  // (mobile/src/modules/shared/sos). Backend tem um controller espelhado por
  // perfil na mesma base (security-driver.controller.ts em `motoristas/me`,
  // security-passenger.controller.ts em `passengers/me`).
  SOS_TRIGGER: (base: ActorBase) => `/${base}/me/panic`,
  SOS_UPDATE_LOCATION: (base: ActorBase, id: string) => `/${base}/me/panic/${id}/location`,
  SOS_ACTIVE: (base: ActorBase) => `/${base}/me/panic/active`,
  SOS_HISTORY: (base: ActorBase) => `/${base}/me/panic/history`,
  SOS_CONFIG: (base: ActorBase) => `/${base}/me/sos-config`,
  SOS_OCCURRENCES: (base: ActorBase) => `/${base}/me/occurrences`,
  SOS_CONTACTS: (base: ActorBase) => `/${base}/me/emergency-contacts`,
  SOS_CONTACT_BY_ID: (base: ActorBase, id: string) => `/${base}/me/emergency-contacts/${id}`,
  SOS_SECURITY_TIPS: (base: ActorBase) => `/${base}/me/security-tips`,

  // Cidades — usado pela Central da Cidade (app passageiro) pra achar o
  // nome/UF real da cidade do tenant a partir do estado (fallback de
  // exibição quando `city` não veio junto do onboarding).
  CITIES_BY_STATE: (uf: string) => `/cities/state/${uf}`,

  // Idiomas
  LANGUAGES_ACTIVE: '/languages/active',
  USER_LANGUAGE: '/users/me/language',

  // Aparência
  USER_THEME: '/users/me/theme',

  // Som de Notificação
  USER_NOTIFICATION_PREFERENCES: '/users/me/notification-preferences',

  // Fazer uma Reclamação — App Motorista
  COMPLAINT_CATEGORIES: '/motoristas/me/complaint-categories',
  COMPLAINTS: '/motoristas/me/complaints',
  COMPLAINT_BY_ID: (id: string) => `/motoristas/me/complaints/${id}`,
  COMPLAINT_MESSAGES: (id: string) => `/motoristas/me/complaints/${id}/messages`,

  // Fazer uma Reclamação — App Passageiro (ver
  // backend/src/support/support-passenger.controller.ts, espelha o bloco
  // acima 1:1 sobre o mesmo motor de tickets)
  PASSENGER_COMPLAINT_CATEGORIES: '/passengers/me/complaint-categories',
  PASSENGER_COMPLAINTS: '/passengers/me/complaints',
  PASSENGER_COMPLAINT_BY_ID: (id: string) => `/passengers/me/complaints/${id}`,
  PASSENGER_COMPLAINT_MESSAGES: (id: string) => `/passengers/me/complaints/${id}/messages`,

  // Objetos Perdidos — App Passageiro (ver
  // backend/src/support/support-passenger.controller.ts, mesmo motor de
  // tickets, tipo=OBJETO_PERDIDO)
  PASSENGER_LOST_ITEM_CATEGORIES: '/passengers/me/lost-item-categories',
  PASSENGER_LOST_ITEMS: '/passengers/me/lost-items',
  PASSENGER_LOST_ITEM_BY_ID: (id: string) => `/passengers/me/lost-items/${id}`,
  PASSENGER_LOST_ITEM_MESSAGES: (id: string) => `/passengers/me/lost-items/${id}/messages`,
  PASSENGER_LOST_ITEM_DELIVERY: (id: string) => `/passengers/me/lost-items/${id}/entrega`,

  // Objetos Perdidos — App Motorista (notificação quando um passageiro
  // registra um objeto esquecido numa corrida deste motorista, ver
  // backend/src/support/support-driver.controller.ts)
  DRIVER_LOST_ITEMS: '/motoristas/me/lost-items',
  DRIVER_LOST_ITEM_BY_ID: (id: string) => `/motoristas/me/lost-items/${id}`,
  DRIVER_LOST_ITEM_RESPOND: (id: string) => `/motoristas/me/lost-items/${id}/responder`,
  DRIVER_LOST_ITEM_MESSAGES: (id: string) => `/motoristas/me/lost-items/${id}/messages`,

  // Avaliações (backend real — ver backend/src/ratings/ratings.controller.ts)
  RATINGS: '/ratings',
  // RN-076 / D7 — corridas ainda avaliáveis que o próprio usuário não avaliou.
  RATINGS_PENDENTES: '/ratings/pendentes',

  // Profile
  PROFILE: '/users/me',
  PROFILE_AVATAR: '/users/me/avatar',
  DELETE_ACCOUNT: '/users/me',

} as const;
