# API.md — TechDriver Mobile

Referência das rotas que o app **consome de fato** (constantes em `src/core/api/endpoints.ts`, controllers em `backend/src`). Base: `EXPO_PUBLIC_API_URL` (ex.: `https://api.techdriver.com.br/api/v1`). Atualizado em novembro/2026 (DOC-10/DOC-22), depois das Etapas 1–7 da auditoria do fluxo de mobilidade — a versão anterior citava `/rides/*`, `/drivers/me*` e cadastro multipart, que não existem no backend.

Regras citadas (RN-0XX) estão em `doc/BUSINESS_RULES.md` §38. Eventos de tempo real: `doc/EVENTS.md` §1.1.

---

## Convenções

- **Autenticação:** `Authorization: Bearer <accessToken>` (15 min) + refresh (`POST /auth/refresh`, 7 dias). O app tenta o refresh automático no 401.
- **Identidade sempre do JWT:** rotas `/me` e de corrida resolvem passageiro, motorista e tenant pelo token — o app nunca manda id de outra pessoa nem valor monetário, distância, duração, espera ou pedágio que o servidor aceite como verdade.
- **Resposta:** `{ "success": true, "data": … }`; erro: `{ "success": false, "message": "…", "code": "CODIGO" }` (códigos abaixo).
- **Idempotência:** `POST /corridas` exige `Idempotency-Key` (RN-051).
- **Prontidão:** login, cadastro e criação de corrida numa operação não pronta → 409 `TENANT_NOT_PRODUCTION_READY` com `details.pendencias` (RN-036).

---

## Acesso, sessão e perfis

| Método | Rota | Uso |
|---|---|---|
| POST | `/auth/login` | Tokens, ou `tempToken` com `mfaRequired` / `mfaSetupRequired` / `passwordChangeRequired` |
| POST | `/auth/mfa/validate`, `/auth/mfa/setup-token`, `/auth/mfa/verify-setup-token`, `/auth/complete-password-change` | Etapas intermediárias do login (P0-15) |
| POST | `/auth/refresh`, `/auth/logout`, `/auth/logout-all` | Sessão |
| GET | `/auth/me` | Usuário da sessão (perfil ativo em `role`) |
| POST | `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` | Senha |
| GET | `/auth/my-devices`, `/auth/my-access-history` | Segurança da conta |
| GET/POST | `/auth/profiles`, `/auth/profiles/switch`, `/auth/profiles/passenger` | Perfis da mesma conta e troca (RN-075) |
| GET | `/public/franchise-locations` | Países/estados/cidades com franquia ATIVO, com `tenantId` |
| GET | `/public/legal-terms` · `/legal-terms/me/pending` · POST `/legal-terms/me/accept` | Termos versionados (RN-040) |
| POST | `/public/phone-verification/send` · `/verify` | OTP do telefone (WhatsApp padrão; resposta traz `canal` — RN-038) |

## Cadastro

| Método | Rota | Uso |
|---|---|---|
| POST | `/passengers/register` | Cadastro do passageiro (JSON; selfie em base64; token do telefone verificado) |
| GET | `/drivers/registration/document-types`, `/vehicle-categories`, `/service-options`, `/contract`, `/billing-modalities` | Dados do wizard do motorista, por tenant |
| POST | `/drivers/register` | Autocadastro do motorista (JSON; documentos e fotos em base64; CNH obrigatória — RN-039; modalidade escolhida) |
| POST | `/drivers/register/existing-account` | Conta existente vira também motorista (RN-075) |

## Passageiro

| Método | Rota | Uso |
|---|---|---|
| GET | `/passengers/me` · `/passengers/me/profile` · `/passengers/me/stats` | Perfil mínimo, completo e estatísticas |
| POST/PATCH | `/passengers/me/profile/photo`, `/profile/phone/*-otp`, `/profile/email/*-otp` | Foto, troca de telefone/e-mail com código |
| GET | `/passengers/me/payment-config` | Formas de pagamento da corrida liberadas na cidade + chave pública do gateway (RN-045) |
| GET/POST/DELETE | `/passengers/me/cards`, `/cards/setup`, `/cards/:id`, `/cards/:id/principal` | Cartões — cadastro pelo SDK do gateway (SetupIntent; nunca PAN/CVV — P0-01) |
| GET/POST/DELETE | `/passengers/me/pix-keys…`, `/passengers/me/cash`, `/passengers/me/default-payment-method` | Chaves Pix, "aceito pagar em dinheiro", forma padrão |
| GET/POST | `/passengers/me/wallet`, `/wallet/transactions`, `/wallet/topup-pix`, `/wallet/auto-use`, `/wallet/coupons` | Carteira e cupons |
| GET/POST/DELETE | `/passengers/me/favorite-places…`, `/passengers/me/recent-destinations` | Locais favoritos e recentes |
| GET | `/passengers/me/available-services`, `/passengers/me/nearby-drivers` | Serviços adicionais e carrinhos próximos na Home |
| POST | `/passengers/me/account-deletion` (+ `/reasons`), `/passengers/me/lgpd/data-request` | Exclusão de conta e direitos LGPD |

## Motorista

| Método | Rota | Uso |
|---|---|---|
| GET | `/motoristas/me` · `/motoristas/me/profile` · `/motoristas/me/account-status` | Perfil e situação da conta (status, motivo, pendências — RN-037) |
| POST | `/motoristas/:id/status` | Online/Offline (id do próprio perfil). 403 `DIARIA_PENDENTE` (RN-065) e `DIVIDA_LIMITE` (RN-064) |
| GET/POST | `/motoristas/documentos/minhas`, `/minhas/:id/arquivo` | Documentos (lista dinâmica por tenant; reenvio reabre análise — RN-071) |
| GET/PUT | `/veiculos/me`, `/veiculos/fotos/posicoes`, `/veiculos/me/fotos…` | Veículo vinculado e fotos (TELA-40) |
| GET | `/motoristas/me/plano`, `/motoristas/me/mensalidade/parcelas` · POST `/parcelas/:id/cobranca` | Modalidade e parcelas da mensalidade (RN-080) |
| GET/POST | `/motoristas/me/diaria`, `/motoristas/me/diaria/pix` | Diária de hoje e Pix da diária (RN-081) |
| GET | `/wallets/me`, `/wallets/me/transactions`, `/operational-rules/me` | Carteira, extrato e regra de repasse |
| POST/GET | `/withdrawal-requests/minha` · `/withdrawal-requests/minhas` | Saque |
| GET/POST/DELETE | `/motoristas/me/bank-accounts…`, `/motoristas/me/pix-keys…` | Formas de recebimento |
| GET | `/motoristas/me/servicos-personalizados`, `/motoristas/me/atividades`, `/referrals/me…` | Serviços, atividades, indicações |
| POST | `/motoristas/me/account-deletion` (+ `/reasons`) | Exclusão de conta |

## Corrida — solicitação e pagamento (passageiro)

| Método | Rota | Uso |
|---|---|---|
| GET | `/service-categories` | Categorias da cidade (sem fórmula de preço; capacidade/bagagem/pet — RN-077) |
| POST | `/corridas/estimar/lote` | Preço de todas as categorias de uma vez, calculado no servidor |
| POST | `/corridas/estimar` | Cotação travada: `quoteId`, `expiraEm` (300 s), `polyline`, `fonteRota`, `cobertura` (RN-041/042/043). 422 `FORA_DA_AREA_DE_COBERTURA` |
| POST | `/corridas` | Cria a corrida com `quoteId` + `Idempotency-Key`. Recusas: `COTACAO_*`, `PIX_PENDENTE` (RN-079), `DIVIDA_CORRIDA_DINHEIRO` (RN-064), forma de pagamento não liberada (RN-045) |
| GET/POST/DELETE | `/corridas/agendadas/minhas`, `/corridas/agendadas/minhas/:id` | Agendamento (RN-078) |
| GET | `/corridas/:id/pagamento` · POST `/pagamento/nova-tentativa` · POST `/pagamento/pix/reemitir` | Pagamento da corrida: estado, nova tentativa após recusa, novo Pix (D3) |
| POST | `/cupons/validar` | Validação do cupom (o desconto vale só pela cotação) |
| GET | `/tracking/places/autocomplete`, `/tracking/places/details`, `/tracking/reverse-geocode`, `/tracking/route/calculate` | Endereços e rota para o mapa |

## Corrida — ciclo de vida

| Método | Rota | Quem | Uso |
|---|---|---|---|
| GET | `/corridas/minha-ativa` | ambos | Corrida em curso para retomada (RN-073) |
| GET | `/corridas/oferta-pendente` | DRIVER | Oferta atual (avisada por WS `ride.offer`) |
| PATCH | `/corridas/:id/aceitar` · `/recusar` | DRIVER | Aceite (409 `DRIVER_BUSY` — RN-054) e recusa |
| GET | `/corridas/aceita-atual` | DRIVER | Card da corrida aceita |
| PATCH | `/corridas/:id/status` | DRIVER | A caminho / Cheguei (com posição — RN-059) |
| PATCH | `/corridas/:id/iniciar` | DRIVER | Início com o PIN (RN-060; tentativas limitadas) |
| PATCH | `/corridas/:id/paradas/:index/chegar` · `/concluir` | DRIVER | Paradas |
| PATCH | `/corridas/:id/finalizar` | DRIVER | Fechamento: o servidor mede trajeto, espera e valor; o app só declara o pedágio (RN-042/058/063). 409 `CORRIDA_JA_FINALIZADA` = já fechada |
| PATCH | `/corridas/:id/dinheiro` | DRIVER | Recebi (valor entregue, troco no servidor) ou não pagou (RN-064) |
| GET | `/corridas/:id/resumo-motorista` | DRIVER | Resumo do ganho da corrida finalizada (TELA-32) |
| GET | `/corridas/:id/taxa-cancelamento` · PATCH `/corridas/:id/cancelar` | ambos | Taxa antes de confirmar e cancelamento com motivo do papel (RN-055/056). EM_ANDAMENTO → 400 |
| GET | `/corridas/:id`, `/corridas/:id/motorista`, `/corridas/:id/motorista/posicao`, `/corridas/:id/eta` | ambos | Detalhe, motorista, última posição e ETA real (P0-18, F5-02) |
| GET/POST | `/corridas/:id/chat` | ambos | Chat da corrida (F5-05; WS `ride.chat`) |
| POST | `/corridas/:id/ligar` | ambos | Ligação mascarada (RN-061; 503 até haver provedor de voz — B-04) |
| PATCH | `/corridas/:id/confirmar-servico-passageiro` | PASSENGER | Confirmação exigida por serviço adicional antes do início |

## Pós-corrida

| Método | Rota | Uso |
|---|---|---|
| POST | `/ratings` · PATCH `/corridas/:id/avaliar` · GET `/ratings/pendentes` | Avaliação (1–5, tags, 7 dias, uma por corrida — RN-066) e pendências (RN-076) |
| GET | `/corridas/:id/recibo` · POST `/corridas/:id/recibo/email` | Recibo do servidor e reenvio por e-mail (RN-069) |
| GET/POST | `/contestacoes/corrida/:corridaId` | Contestação de valor (RN-068) |
| GET/POST | `/gorjetas/corrida/:corridaId` | Gorjeta (RN-067 — hoje só pela carteira) |
| GET | `/corridas/minhas`, `/corridas/minhas/resumo-periodo`, `/corridas/minhas/ganhos`, `/corridas/minhas/desempenho` | Histórico, ganhos e desempenho do motorista (RN-074) |
| PATCH | `/corridas/:id/ocultar-historico` | Passageiro esconde uma corrida da própria lista |
| … | `/passengers/me/lost-items…`, `/motoristas/me/lost-items…` | Objeto esquecido (F7-09) |

## Tempo real, notificações e apoio

| Método | Rota | Uso |
|---|---|---|
| POST | `/tracking/location` | Posição do motorista online (também em segundo plano — RN-072); alimenta `driver.location` e a trilha do fechamento |
| GET | `/notifications` · POST `/notifications/:id/read` · POST `/notifications/read-all` · DELETE `/notifications/:id` e `/notifications/read` | Notificações (RN-070) |
| POST | `/notifications/push-token` | Token FCM |
| GET/POST | `/<perfil>/me/support-chat`, `/support-chat/messages` | Chat com o suporte (COMP-F8-01); `<perfil>` = `passengers` ou `motoristas` |
| GET | `/<perfil>/me/help/…`, `/<perfil>/me/about…` | Central de Ajuda e Sobre (conteúdo do painel) |
| GET/POST | `/<perfil>/me/panic…`, `/<perfil>/me/emergency-contacts…`, `/<perfil>/me/sos-config`, `/<perfil>/me/occurrences` | SOS |
| GET/POST | `/<perfil>/me/complaints…` | Reclamações |
| GET | `/urban-intelligence/*`, `/geofences`, `/corridas/heatmap`, `/corridas/status-operacional` | Central da Cidade e mapa do motorista |
| GET/PATCH | `/languages/active`, `/users/me/language`, `/users/me/theme`, `/users/me/notification-preferences` | Preferências |

Socket.IO no mesmo host (`/socket.io`, JWT no handshake): o app usa `ride.join`/`ride.leave` e escuta os eventos de `doc/EVENTS.md` §1.1.

---

## Códigos de erro mais usados pelo app

| HTTP / código | Significado |
|---|---|
| 401 | Token expirado (refresh automático) |
| 403 `DIARIA_PENDENTE` / `DIVIDA_LIMITE` | Motorista não pode ficar online (RN-065 / RN-064) |
| 409 `TENANT_NOT_PRODUCTION_READY` | Cidade sem operação pronta (RN-036) |
| 409 `TERMS_VERSION_OUTDATED` | Termos com versão nova (RN-040) |
| 409 `DRIVER_BUSY` / `OFFER_EXPIRED` | Motorista já em corrida / oferta vencida |
| 409 `PIX_PENDENTE` / `DIVIDA_CORRIDA_DINHEIRO` | Pendência financeira do passageiro (RN-079 / RN-064) |
| 409 `COTACAO_JA_USADA`; 400 `COTACAO_*` | Cotação inválida, vencida, divergente ou já usada (RN-041) |
| 409 `CORRIDA_JA_FINALIZADA` | Retry de finalizar — o app reabre o resumo |
| 422 `FORA_DA_AREA_DE_COBERTURA` | Embarque fora da área da franquia (RN-043) |
| 503 `OTP_CHANNEL_NOT_CONFIGURED` / `OTP_SEND_FAILED` | Sem canal ou falha no envio do código (RN-038) |
| 429 | Rate limit |

> Constantes ainda presentes em `endpoints.ts` sem rota no backend (`RIDES`, `RIDE_REQUEST`, `RIDE_RATE`, `PAYMENT_*`, `WALLET`, `DRIVER_PROFILE`, `DRIVER_STATUS`, `PROFILE*`) são restos do scaffold e não são chamadas por nenhuma tela (AN-53).
