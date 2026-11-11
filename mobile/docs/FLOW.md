# FLOW.md — TechDriver Mobile

> Atualizado em novembro/2026 (Etapa 8 da auditoria do fluxo de mobilidade, DOC-09/DOC-22) a partir do código real, depois das Etapas 1–7. Os fluxos abaixo falam com o backend de verdade (`EXPO_PUBLIC_API_URL`) — a versão anterior deste arquivo (julho/2026) descrevia telas com dados mockados e timers locais, que não existem mais. Regras de negócio citadas como RN-0XX estão em `doc/BUSINESS_RULES.md` (catálogo na §38); rotas em `mobile/docs/API.md`; eventos de tempo real em `doc/EVENTS.md` §1.1.

Rotas de tela: `src/navigation/routes.ts`. Regra visual do projeto: nenhuma tela cobre a logo (`ScreenHeader` + `LOGO_SAFE_TOP`).

---

## 1. Inicialização do app

```
App.tsx
  └── AuthProvider — token no SecureStore? → GET /auth/me (401 → limpa a sessão)
        └── AppNavigator (espera o auth e a reidratação do app.store)
              1. __DEV__ && devHomeRole           → atalho de dev direto para a Home
              2. !onboardingDone                   → OnboardingNavigator
              3. !isAuthenticated                  → AuthNavigator
              4. biometria ligada e não confirmada → BiometricGate
              5. consulta de boot                  → AppBootGate (termos pendentes + primer)
              6. termos com versão nova            → TermsReconsent (RN-040)
              7. primer de permissões pendente     → PermissionsPrimer (TELA-06, uma vez por aparelho e perfil)
              8. perfil ativo da sessão            → DriverNavigator | PassengerNavigator
```

- **Prontidão da cidade (RN-036).** Login, cadastro e criação de corrida numa operação não pronta respondem 409 `TENANT_NOT_PRODUCTION_READY`; o app abre `ServiceUnavailable` com atalho para `ChangeCity`.
- **Retomada (RN-073).** Ao abrir, o app consulta `GET /corridas/minha-ativa` e reabre a tela da corrida em curso conforme o status; o socket, ao reconectar, volta às salas `ride:<id>`.
- **Lembrete de avaliação (RN-076).** O passageiro com corrida finalizada sem avaliação recebe um lembrete na próxima abertura (uma vez por corrida).

---

## 2. Onboarding

```
Splash → Welcome → Country → ProfileSelection
```

- `Country`: país → estado → cidade vindos de `GET /public/franchise-locations` (só cidades com franquia `ATIVO`), já com o `tenantId` de cada cidade. A cidade pode ser sugerida pelo GPS (`cityByGps.ts`, COMP-F0-01); o usuário confirma ou troca.
- `ProfileSelection`: passageiro ou motorista → `pendingRole` + `onboardingDone` → AuthNavigator (login ou cadastro do perfil escolhido).

---

## 3. Autenticação e cadastro

**Login** (`POST /auth/login`): pode devolver tokens ou uma etapa intermediária com `tempToken` — MFA (`MfaVerify`), configuração obrigatória de MFA ou troca de senha obrigatória (`PasswordChangeRequired`) (P0-15). Recuperação de senha em `ForgotPassword`. Biometria opcional por aparelho.

**Cadastro de passageiro** (wizard, sai `ATIVO`):

```
Selfie → Dados pessoais → Código do telefone (OTP) → Endereço → Credenciais → Contato de emergência → Pagamento → Termos
```

**Cadastro de motorista** (wizard, sai `PENDENTE`/`EM_ANALISE`):

```
Foto → Dados pessoais (com CNH — RN-039) → Código do telefone (OTP) → Endereço → Veículo e categoria
  → Documentos → Serviços → Dados bancários → Credenciais → Contrato → Modalidade de cobrança → Conclusão
```

- **OTP (RN-038):** `POST /public/phone-verification/send` e `/verify`; o código sai por **WhatsApp** (padrão) ou SMS, e a tela mostra o canal informado pela resposta. O token do telefone verificado é consumido no cadastro.
- **Envio:** JSON (`POST /passengers/register`, `POST /drivers/register`), com selfie e fotos em base64 — não é multipart. Tipos de documento, categorias, serviços, contrato e modalidades vêm do tenant (`/drivers/registration/*`), nada fixo no app.
- **Termos (RN-040):** a versão vigente vem de `GET /public/legal-terms` e é aceita no cadastro, com o consentimento LGPD.
- **Modalidade:** o motorista **escolhe** a modalidade de cobrança entre as oferecidas pela franquia (comissão, diária, assinatura, híbrido).
- **Mesma conta, dois perfis (RN-075):** passageiro vira motorista pelo mesmo autocadastro (`POST /drivers/register/existing-account`); motorista cria o perfil de passageiro aceitando os termos; `SwitchProfile` troca o perfil ativo (reemite a sessão).

---

## 4. Corrida — passageiro

```
PassengerHome
  └── destino → PassengerRideRequest
        ├── busca de endereço (Places), embarque ajustável (PassengerPickupAdjust), até 3 paradas
        ├── categorias com preço: POST /corridas/estimar/lote (servidor; fora da área → estado "Fora da área", RN-043)
        ├── detalhe da categoria (PassengerCategoryDetail — capacidade, bagagem, pet, RN-077)
        ├── agendar → PassengerScheduleRide (RN-078) · lista em PassengerScheduledRides
        └── escolhe categoria → POST /corridas/estimar → cotação travada (quoteId, 300 s — RN-041)
              └── PassengerRideConfirmPayment
                    ├── formas liberadas: GET /passengers/me/payment-config (RN-045)
                    ├── POST /corridas com quoteId + Idempotency-Key (RN-051)
                    ├── cartão: AGUARDANDO_PAGAMENTO (pré-autorização) → recusado → PassengerPaymentFailed
                    │     (nova tentativa na mesma corrida, outro cartão ou Pix)
                    └── PassengerRideTracking (busca de motorista)
                          ├── WS ride.accepted → PassengerRideActive
                          ├── fim da janela sem aceite → PassengerNoDriverFound (RN-053)
                          └── cancelar: taxa mostrada antes (GET /corridas/:id/taxa-cancelamento, RN-055)

PassengerRideActive (MOTORISTA_ACEITO → A_CAMINHO → CHEGOU → EM_ANDAMENTO)
  ├── mapa ao vivo: WS driver.location + GET /corridas/:id/motorista/posicao (P0-18); ETA real (F5-02)
  ├── dados do motorista e do veículo; PIN de embarque visível só aqui (RN-060)
  ├── contador de espera com a mesma conta do servidor (RN-058)
  ├── chat da corrida (PassengerRideChat, F5-05) e ligação mascarada (POST /corridas/:id/ligar — 503 até B-04, RN-061)
  ├── WS ride.redispatched → volta à busca (motorista desistiu, RN-056) · ride.cancelled → Home
  └── SOS sempre visível → PassengerSOS
        └── FINALIZADA → PassengerRideCompleted
              ├── Pix (pós-pago, D3) → PassengerPixPayment (QR do valor final, validade do servidor;
              │     confirmação por WS ride.payment.updated; vencido → reemitir — RN-079)
              ├── avaliação pulável com tags (RN-066/RN-076) · gorjeta (PassengerTip, RN-067)
              └── recibo do servidor (PassengerRideReceipt, RN-069) · contestação (PassengerFareDispute, RN-068)
```

Histórico (`PassengerHistory` → `PassengerRideDetail`): recibo, contestação, objeto esquecido (`PassengerLostFound`, F7-09).

---

## 5. Corrida — motorista

```
DriverHome
  ├── conta não ATIVA → DriverAccountStatus (situação, motivo e pendências — RN-037)
  ├── Online/Offline: POST /motoristas/:id/status — o servidor decide
  │     (403 DIARIA_PENDENTE → CTA "Pagar diária via Pix"; 403 DIVIDA_LIMITE — RN-064/065)
  ├── online: GPS também em segundo plano (POST /tracking/location, foreground service — RN-072)
  └── oferta: WS ride.offer (+ polling de 15 s) → GET /corridas/oferta-pendente
        → DriverRideOfferOverlay (timer próprio da oferta, som; em segundo plano, alerta MAX repetido)
              ├── recusar → PATCH /corridas/:id/recusar
              └── aceitar → PATCH /corridas/:id/aceitar (409 DRIVER_BUSY se já estiver em outra — RN-054)
                    └── DriverRideActive
                          ├── a caminho → "Cheguei" só perto do embarque (RN-059; WS driver.near_pickup)
                          ├── chegou → espera ao vivo; no-show depois da tolerância (RN-057)
                          ├── PIN digitado pelo motorista → PATCH /corridas/:id/iniciar (RN-060)
                          ├── paradas: chegar/concluir; chat e ligação mascarada; desistir antes do embarque = redespacho
                          └── finalizar → PATCH /corridas/:id/finalizar (servidor mede o trajeto — RN-042/RN-063)
                                ├── dinheiro → "Receba em dinheiro" (recebi + troco | não pagou — RN-064)
                                └── DriverRideSummary — "Seu ganho nesta corrida" (TELA-32)
```

Depois: avaliar o passageiro agora ou em `DriverRatePassengerLater` (RN-076). Histórico e ganhos (`DriverHistory`, `DriverEarnings`) reabrem o resumo da corrida; `DriverPerformance` mostra aceitação, cancelamento e nota com a fórmula (RN-074).

`DriverRides` é só o simulador de oferta de desenvolvimento (`__DEV__`, `MOCK_RIDE_OFFERS`); a oferta real é o overlay.

---

## 6. Carteira, plano e recebimentos — motorista

```
DriverWallet — saldo e extrato reais (GET /wallets/me, /wallets/me/transactions), regra de repasse (GET /operational-rules/me)
  └── DriverWithdraw — saque (POST /withdrawal-requests/minha; o valor fica bloqueado até PAGO)
DriverPaymentMethods — contas bancárias e chaves Pix (uma principal de cada)
DriverPlanAndPayments — modalidade, parcelas da mensalidade (boleto/Pix/cartão — RN-080) e Pix da diária de hoje
  (WS driver.diaria.confirmada libera na hora com liberação automática — RN-081)
```

---

## 7. Veículo e documentos — motorista

- `DriverVehicle`: dados do veículo vinculado (`GET /veiculos/me`); `DriverVehiclePhotos`: fotos por posição definida pela plataforma (TELA-40).
- `DriverDocuments` → `DriverDocumentDetails` / `DriverUploadDocument` / `DriverDocumentStatus`: lista dinâmica por tenant (`/motoristas/documentos/minhas`). Avisos de vencimento por push a 30/7/1 dia; documento obrigatório vencido tira o motorista de operação; o reenvio reabre a análise (RN-071).

---

## 8. Pagamentos — passageiro

`PassengerPayments`: cartões cadastrados no **SDK do gateway** (Stripe PaymentSheet/SetupIntent com a chave pública do tenant — o app nunca vê PAN/CVV, P0-01), chaves Pix, preferência de dinheiro e forma padrão. `PassengerWallet`: saldo, extrato, recarga por Pix e cupons.

---

## 9. Tema

`ThemeProvider` aplica o tema salvo (`light` | `dark` | `gold`; padrão `dark`). Em Aparência o usuário escolhe e confirma; a escolha vale na hora, fica no AsyncStorage e vai ao servidor (`PATCH /users/me/theme`, best-effort). "Seguir o aparelho" acompanha o esquema do sistema.

---

## 10. SOS, ajuda e suporte

- **SOS** (`modules/shared/sos`): acionar (`POST /<perfil>/me/panic`), posição durante o alerta, contatos de emergência, ocorrências e dicas — a Central de Segurança do painel recebe em tempo real (`sos.*`). Durante a corrida o botão fica sempre visível.
- **Central de Ajuda**: artigos e FAQ editados no painel; "Falar com o suporte" abre um protocolo da Central de Suporte (`/<perfil>/me/support-chat`, COMP-F8-01). Reclamações e objetos perdidos usam o mesmo motor de protocolos.

---

## 11. Notificações

Push real: o app registra o token FCM (`POST /notifications/push-token`) e trata a notificação em primeiro e segundo plano; a lista (`/notifications`) atualiza também por WS `notification.new`. Toda transição relevante da corrida, do pagamento, do cadastro, dos documentos e do saque gera push (RN-070).

---

## 12. Idioma

A lista de idiomas vem de `GET /languages/active` (cadastrados no painel) e a escolha é salva em `/users/me/language`. As traduções ficam embarcadas (`src/core/localization`, pt-BR como fonte das chaves e fallback); hoje só algumas telas (menu, Aparência, Idioma) usam o dicionário — o resto dos textos ainda é fixo em pt-BR.
