# PROGRESSO — Programa de correção do fluxo de mobilidade

- **Fonte única:** `docs/auditoria/AUDITORIA-FLUXO-MOBILIDADE.md` (2026-11-01, cobertura 55%, 162 itens, 24 P0).
- **Criado na Etapa 0** (agente-arquiteto, 2026-11-01). Cada agente atualiza este arquivo **após cada item** (status, commit, teste).
- **Legenda de status:** ⬜ pendente · 🔄 em andamento · ✅ concluído · ⏸ BLOQUEADO (motivo na coluna Rel. e em "Bloqueios conhecidos").
- **Legenda de tipo (para não contar duas vezes):**
  - **C** — item canônico: é ele que recebe commit e teste. Só os C entram na contagem.
  - **A** — agrupador: junta vários itens C (ex.: uma linha do plano P1 que reúne três regras). Fecha sozinho quando todos os filhos citados em "Rel." fecham.
  - **D** — duplicata: mesmo escopo de outro item (↪ em "Rel."). Fecha junto com ele.
- **Etapas:** 1 acesso-seguranca · 2 pagamentos · 3 precificacao · 4 dispatch · 5 mobile-tempo-real · 6 fechamento-financeiro · 7 pos-corrida-suporte · 8 documentacao · 9 qa-revisor.
- Abreviações de caminho iguais às da auditoria: `m/` = `mobile/src/`, `b/` = `backend/src/`, `svc` = `b/corridas/corridas.service.ts`, `ctl` = `b/corridas/corridas.controller.ts`, `disp` = `b/dispatch/dispatch.service.ts`, `pay` = `b/payments/payments.service.ts`.

## Contagem (só itens C)

| Etapa | P0 | P1 | P2 | Total C |
|---|---:|---:|---:|---:|
| 1 — acesso-seguranca | 4 | 14 | 3 | 21 |
| 2 — pagamentos | 16 | 26 | 6 | 48 |
| 3 — precificacao | 3 | 9 | 7 | 19 |
| 4 — dispatch | 4 | 8 | 1 | 13 |
| 5 — mobile-tempo-real | 5 | 15 | 8 | 28 |
| 6 — fechamento-financeiro | 5 | 6 | 0 | 11 |
| 7 — pos-corrida-suporte | 1 | 11 | 7 | 19 |
| 8 — documentacao | 0 | 4 | 17 | 21 |
| **Total** | **38** | **93** | **49** | **180** |

A coluna P0 conta todo item C com prioridade P0 — os **24 P0 do plano** (P0-01..P0-24, todos C) mais 14 itens C de prioridade P0 herdada (linhas de fase, CAP-xx e MEN-02, que complementam um P0 sem ser duplicata). Item com etapa composta (ex.: `7/1`) conta na primeira.

Total de linhas no arquivo: **332** (180 C + 23 A + 129 D). Itens C ⏸ hoje: 8 (P0-24, RN-061, GAP-01..06); os itens marcados "e2e ⏸ B-01" estão ⬜, mas a validação e2e real deles depende das chaves de teste. Recalcule com o script do "Log de portões" sempre que acrescentar item.

---

## Decisões D1–D9 (respondidas pelo dono)

| ID | Decisão | Validação na Etapa 0 | Etapa | Status |
|---|---|---|---|---|
| D1 | **Matriz NÃO recebe por corrida.** Remover `ROYALTY_RIDE_SPLIT` (`svc:2447-2480`); Matriz só recebe mensalidade/taxas fixas; alinhar docs | Coerente com `doc/FINANCIAL_RULES.md:30-47`; o código é que diverge. Atenção: `liquidacao`, `operational-rules` (percentual matriz que soma 100%) e Controladoria/DRE leem esse split. O agente-fechamento-financeiro deve varrer `ROYALTY_RIDE_SPLIT`, `percentualMatriz` e `TransactionType.ROYALTY` antes de remover | 6 (código) / 8 (docs) | ✅ código (DEC-01, b22f706); docs na Etapa 8 (DOC-06) |
| D2 | **Revisada pelo usuário em 2026-11-01** (substitui "Asaas" e a versão intermediária "só Stripe"): o pagamento **não é amarrado a um gateway**. Todo fluxo de corrida (cadastro/tokenização de cartão, pré-autorização, captura, estorno, webhook, idempotência) passa **sempre** pelo Motor de Roteamento existente (`b/payment-providers`: `PaymentRouterService.resolveChain`, `PaymentProviderRegistry`, `payment_routing_rules`, `tenant_payment_providers`) + interface `IPaymentProvider` — nunca chamada direta a SDK/classe de gateway. Capacidade que falta entra na **interface comum** e é implementada por adapter; adapter sem a capacidade a declara ausente e o roteador faz fallback ou recusa explícita. **Stripe = primeiro adapter de cartão completo e validado ponta a ponta.** No app, a tokenização segue o provider resolvido para o tenant (endpoint que informa provider + chave pública) | Análise da interface atual e lacunas: seção "Motor de roteamento — capacidades para o fluxo de corrida" (CAP-xx) e "Lacunas por adapter" (GAP-xx). Achados: a interface não tem tokenização, autorização/captura, estorno parcial, idempotência nem erro tipado; cartão hoje fura o roteador (`instanceof AsaasAdapter` em `payments.service.ts:272` e Asaas fixo em `passenger-payment-methods.service.ts:185-190`); o `StripeAdapter` existe (Pix/boleto via PaymentIntent, webhook `Stripe-Signature` com HMAC + tolerância de 5 min sobre `rawBody`, refund total, cancel) mas `createCreditCard`/`createDebitCard` lançam erro. Histórico: o Asaas não tem tokenização client-side com chave pública (`POST /v3/creditCard/tokenizeCreditCard` exige `access_token` secreto) — por isso não serve como primeiro adapter de cartão | 2 | ⬜ (chaves ⏸ B-01) |
| D3 | **Revisada em 2026-11-01:** Pix também passa pelo roteador, por método (`PaymentRoutingRule.metodoPagamento = PIX`); o gateway é o que a regra do tenant definir. **Fluxo Pix da corrida passa a ser pós-pago:** cobrança gerada **no fim da corrida** pelo valor final validado no servidor, QR/copia-e-cola no app, confirmação **só por webhook assinado** (nunca pelo cliente), expiração + idempotência | Adapters com Pix implementado: Asaas, Efí, Mercado Pago, Pagar.me, PagBank, Stripe. **Mais completo para ser o primeiro validado: Mercado Pago** — único com webhook realmente assinado (HMAC `x-signature` sobre `id;request-id;ts`) **e** confirmação por consulta ao gateway (`webhooks.service.ts:221-222` faz `getStatus` antes de aprovar), QR base64 + copia-e-cola, `refund`. Lacunas dele: expiração só por dia (`date_of_expiration` = fim do `dueDate`), sem tolerância de timestamp no webhook (replay), sem `X-Idempotency-Key`. Asaas (o mais exercitado) e Efí **não** atendem "webhook assinado" (token estático no header / hmac fixo na query). Stripe Pix tem HMAC + expiração em segundos, mas depende de conta Stripe Brasil com Pix habilitado (GAP-06). Mudança de modelo: P0-07, P0-08 e EST-07 foram reescopados (Pix deixa de ser pré-pago) | 2 | ⬜ (chaves ⏸ B-01) |
| D4 | **Revisada pelo dono em 2026-11-01:** o OTP do cadastro sai por **WhatsApp (canal padrão)**, pela integração WhatsApp já configurada no painel (Evolution API / Z-API / Meta Cloud API — `b/integrations`); SMS só opcional (`OTP_CHANNEL=sms`, interface `SmsProvider` + adapter de log em dev; adapter SMS real ⏸). Sem integração conectada: erro claro, nunca simula envio | Nenhuma variável/setting de SMS existe (backend/.env.example nem `settings`); a integração WhatsApp já existe em `settings` (`WHATSAPP_*`, por tenant e global) | 1 | ✅ WhatsApp (5fbe2f7, a234d27, 56ec338) + interface SMS e adapter de log (17a40fc) / ⏸ só o e2e real de entrega (sem instância conectada) e o adapter SMS real (opcional) |
| D5 | Proxy de voz: interface + pendência | Nada de telefonia no código; hoje é `tel:` direto | 5 | ⏸ adapter real (B-04) |
| D6 | Pins reais de certificate pinning: bloqueado | `mobile/config/api-pins.json` só tem placeholders (`AAAA…=` e `////…8=`); build de produção já é barrado por `pins.mjs checar-build` | 1 | ⏸ (B-05) |
| D7 | Avaliação pulável, com lembrete na próxima abertura | — | 7 | ✅ (RN-076, 343e566) |
| D8 | Mesma conta com dois papéis (passageiro e motorista) | Hoje `users.role` é único (enum). Exige modelo de papéis múltiplos ou contexto ativo + migration; impacta JwtStrategy (revalida `payload.role === user.role`), RLS e `RolesGuard` | 1 | ✅ Etapa 1 (0999ebd): users.perfis_app + users.role como papel ativo; JwtStrategy/RolesGuard/RLS sem mudança |
| D9 | TypeORM + `tenant_id` + RLS; dispatch migra para PostGIS `ST_DWithin` com índice GIST | **PostGIS NÃO está disponível** na imagem atual (`postgres:16-alpine`; `pg_available_extensions` só tem `cube`, `earthdistance`, `btree_gist` entre as geográficas). Mudança de infra necessária: ver B-06 | 4 (infra+código) / 8 (docs) | ⏸ parcial (B-06) |

### Itens gerados pelas decisões

| ID | Tipo | Descrição | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| DEC-01 | C | **D1 no código:** remover a parte da Matriz por corrida (`ROYALTY_RIDE_SPLIT`, `svc:2447-2480`) e o percentual Matriz das regras de repasse por corrida; conferir reflexos em `liquidacao`, `operational-rules` (soma 100%), `wallets` (`resumoMatriz`) e Controladoria/DRE; testes cobrindo que nenhuma corrida gera crédito/débito para a Matriz | P1 | 6 | ✅ | D1, DOC-06 | b22f706 | backend/src/corridas/corridas.service.spec.ts › DEC-01 / D1 — credita o motorista e a comissão INTEIRA à franquia; a Matriz não recebe nada; operational-rules.service.spec.ts › DEC-01 (3); test/e2e/etapa6-fechamento-pg.e2e-spec.ts › DEC-01 / conservação (Postgres real, ⏸ portão de integração) |

---

## Bloqueios conhecidos

| ID | Bloqueio | Itens afetados | O que destrava | Status |
|---|---|---|---|---|
| B-01 | **Chaves de teste dos gateways ausentes** (único bloqueio externo de pagamentos). Stripe: `pk_test_…`, `sk_test_…` e `whsec_…`; Pix: credencial de teste do adapter escolhido pela regra do tenant (recomendado Mercado Pago — access token de teste + secret do webhook). Hoje `tenant_payment_providers` só tem um ASAAS Sandbox **INATIVO** sem `secret_key`. **Nunca inventar credencial**: o usuário cadastra as chaves pelo painel (Plataforma & Integrações → gateways) e cria a regra de roteamento CORRIDA/CARTAO_CREDITO → Stripe e CORRIDA/PIX → gateway Pix. Até lá, tudo é implementado e testado com unitários/mocks do adapter; os e2e reais ficam ⏸ | P0-01..07, P0-11, RN-047, RN-051, CAP-xx (validação e2e real), RN-067 (gorjeta por Pix/cartão; também depende de CAP-01/03/04/08) | Usuário cadastrar as chaves de teste no painel | ⏸ |
| B-02 | Substituído pela revisão de D2 (motor de roteamento + Stripe primeiro). Registro histórico: Asaas não oferece tokenização client-side com chave pública (`POST /v3/creditCard/tokenizeCreditCard` exige `access_token` secreto e `remoteIp` do comprador; produção depende de habilitação comercial); a única via PCI-segura com Asaas seria o checkout hospedado (`POST /v3/checkouts`). Fica como GAP-01 | GAP-01 | — | ✅ resolvido pela decisão |
| B-03 | **D4 revisada — OTP por WhatsApp**: código pronto (5fbe2f7) usando a integração do painel (franquia → Matriz). Falta só **instância WhatsApp conectada** (Evolution/Z-API pareada, ou Meta com template de autenticação aprovado) para validar a entrega real; o e2e só exercita o 503 quando nenhum escopo tem `WHATSAPP_PROVIDER` (não verificável nesta sessão: Docker engine respondendo 500). SMS real deixou de ser bloqueio (canal opcional) | RN-038 (entrega real ponta a ponta), AN-08 | Dono conectar a instância WhatsApp no painel (Plataforma & Integrações → WhatsApp, ou wizard da franquia); para Meta, cadastrar Phone Number ID + template | ⏸ parcial (código ✅) |
| B-04 | **D5 — proxy de voz real** inexistente | RN-061 (adapter real) | Dono escolher provedor | ⏸ |
| B-05 | **D6 — pins reais** de certificate pinning (cadeia real de `api.techdriver.com.br` em produção) | P0-24 (parte pins) | Domínio de produção servindo TLS + `npm run pins:aplicar` | ⏸ |
| B-06 | **D9 — PostGIS indisponível.** Imagem `postgres:16-alpine` em `docker-compose.yml:16`, `docker-compose.gate6.yml:42,118`, `docker-compose.replica.yml:36`, `docker-compose.backup-observability.yml:85`. Precisa: trocar para `postgis/postgis:16-3.5-alpine` (mesmo major 16 e mesma libc musl → o volume de dados existente continua compatível; validar antes com backup), conferir o provedor gerenciado de produção (`infra/`) quanto à extensão `postgis`, e migration `CREATE EXTENSION IF NOT EXISTS postgis` rodando com o papel migrator (exige privilégio de criar extensão). **Fallback sem trocar imagem:** `cube` + `earthdistance` (já disponíveis) com índice GIST em `ll_to_earth(lat,lng)` e `earth_box` + `earth_distance` — mesma semântica de `ST_DWithin` para raio em metros | P0-08 (parte PostGIS), item D9 | Troca de imagem aprovada pelo orquestrador (mudança de infra) — o agente-dispatch implementa atrás de interface e escolhe o fallback se a troca não for aprovada | ⏸ parcial — Etapa 4 (ffbd5e3): interface `BuscaProximidade` com PostGIS (`ST_DWithin` + GIST) e fallback `cube`+`earthdistance` (padrão, migration 1700000241000 com GIST em `ll_to_earth`); `DESPACHO_BUSCA_PROXIMIDADE=postgis` só depois da troca de imagem (não feita) |
| B-07 | **Google Directions/Routes:** existe `GOOGLE_MAPS_API_KEY` (global e por tenant) em `settings` e `EXPO_PUBLIC_MAPS_API_KEY` no `mobile/.env`, mas não foi verificado se a API Directions/Routes está habilitada nessa chave (testar exige chamada paga) | P0-12, RN-042, P0-10, F5-02 (ETA) | Agente-precificacao testa uma rota; se a API não estiver habilitada, implementa com fallback documentado e marca ⏸ | ✅ verificado em 2026-11-03 (Etapa 3): uma chamada a `routes.googleapis.com/directions/v2:computeRoutes` com a chave do projeto (`EXPO_PUBLIC_MAPS_API_KEY`) devolveu rota real (5,2 km / 733 s); a Directions legada também responde `OK`. A chave em `settings` (global/tenant) não pôde ser conferida no dia (Postgres local em recuperação) — se ela não tiver a Routes habilitada, a estimativa cai no fallback declarado em `fonteRota` |
| B-08 | **Sem usuários PASSENGER/DRIVER no banco de dev** (só 2 MASTER_ADMIN e 1 TENANT_ADMIN). Os e2e de corrida precisam criar fixtures (tenant ATIVO, categoria, motorista ATIVO com veículo, passageiro) via API/banco | Etapas 2–7 e 9 (e2e) | Primeiro agente que precisar cria um helper de fixtures em `backend/test/e2e/helpers/` | ⬜ |

---

### Contrato da trilha GPS (Etapa 5 → Etapa 6, P0-10)

Fonte do trajeto real da corrida: tabela `tracking_locations` (RLS `tenant_id`, posse `driver_id` para DRIVER — migration 1700000180000). Gravada por `POST /tracking/location` (o mesmo ping alimenta o mapa do passageiro via WS `driver.location`, P0-18).

| Coluna | Significado |
|---|---|
| `ride_id` | `corridas.id` — só preenchido quando a corrida é **do motorista do JWT** (`TrackingService.updateLocation` descarta rideId alheio); ping fora de corrida tem `ride_id` NULL |
| `driver_id` | `motoristas.id` (nunca `users.id`), resolvido pelo JWT |
| `tenant_id` | tenant do cadastro do motorista (nunca do corpo) |
| `latitude`/`longitude` | graus decimais (validados −90..90/−180..180) |
| `speed` | m/s do GPS (pode ser NULL) · `heading` 0..360 (pode ser NULL) |
| `recorded_at` | **hora do fix do GPS** no aparelho (timestamptz) — é a ordem do trajeto; `created_at` é a chegada no servidor |

Leitura pela Etapa 6: `WHERE ride_id = :corridaId AND tenant_id = :tenantId ORDER BY recorded_at`, entre `iniciado_at` e `finalizado_at` da corrida. Pings podem chegar **fora de ordem e em rajada** (envio em segundo plano e fila offline, P0-17/T-03) e podem repetir o mesmo `recorded_at` em reenvio — deduplicar por `(ride_id, recorded_at)` e descartar saltos impossíveis (velocidade implícita > ~200 km/h) antes de somar a distância. Com menos de 2 pontos no trecho, cair no fallback já existente (estimativa).

---

## P0 — bloqueia o go-live (24)

| ID | Tipo | Descrição | Fase | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|---|
| P0-01 | C | Tokenizar cartão no aparelho conforme o provider resolvido para o tenant (Stripe primeiro: `@stripe/stripe-react-native` com SetupIntent/PaymentSheet); remover PAN e CVV do backend (`tokenize-card.dto.ts:8-16`, `AddCardSheet.tsx:72-93`) | 3 | P0 | 2 | ✅ (cartão no SDK do Stripe — PaymentSheet/SetupIntent com a chave pública do servidor; backend só recebe o setupId; e2e ⏸ B-01) | D2, CAP-02, CAP-03, CAP-10, F3-06, TELA-17, DOC-16 | 489ac82, 67267ab | mobile/src/modules/passenger/payments/cadastroCartao.test.ts › P0-01 — cadastro do cartão no aparelho (6); backend/src/passenger-payment-methods/passenger-payment-methods.service.spec.ts › PCI — o DTO de confirmação recusa PAN/CVV; asaas.adapter.spec.ts › P0-01 — não existe mais tokenização com PAN no backend |
| P0-02 | C | Proibir dry-run e sandbox em produção (`pay:263-267,286-287`) | 3/6 | P0 | 2 | ✅ (sem credencial em produção = GatewayConfiguracaoError; Sandbox/`*_test_` pulado no roteador salvo `PAGAMENTOS_PERMITIR_SANDBOX`) | RN-049, F3-14, COMP-F3-01 | 489ac82 | backend/src/payment-providers/payment-router.service.spec.ts › RN-049 — em produção, gateway Sandbox/credencial de teste é pulado; backend/src/payment-providers/adapters/mercado-pago.adapter.spec.ts › P0-02 — sem credencial em produção recusa (dry-run proibido); stripe.adapter.spec.ts › P0-02 — sem secretKey em produção não devolve id fictício; P0-02 — com credencial real, resposta sem QR não inventa QR |
| P0-03 | C | `reprocess()` deve chamar o gateway de verdade (`pay:552-563`) | 3 | P0 | 2 | ✅ (reenvia ao gateway pelo roteador com nova Idempotency-Key; dinheiro/carteira recusados) | F3-17 | 489ac82 | backend/src/payments/payments.service.spec.ts › reprocess (P0-03) |
| P0-04 | C | Recusa do gateway → RECUSADO + cancelamento da corrida + tela de falha (`svc:1270-1281`, `asaas.adapter.ts:31-34`) | 3 | P0 | 2 | ✅ (RECUSADO + push + tela de falha; sem nova tentativa na janela → CANCELADA/PAGAMENTO_RECUSADO) | RN-047, F3-09, TELA-20, PUSH-04 | 489ac82, dc9aca4, 665b7b6, 4aeea6c | backend/src/corridas/corridas.service.spec.ts › P0-04 — cartão RECUSADO…; EST-07 › cartão recusado: fica em AGUARDANDO_PAGAMENTO com pagamento RECUSADO; F3-13 — recusa sem nova tentativa na janela cancela; mobile/src/modules/passenger/payments/ridePayment.service.test.ts › P0-04 / TELA-20 |
| P0-05 | C | Estorno que falhou não vira ESTORNADO; fica pendente com retry (`pay:412-418`) | 3 | P0 | 2 | ✅ (ESTORNO_PENDENTE + retry com recuo no PagamentosWorker; `corrida.pagamentoStatus` sincronizado pelo efeito) | RN-052, COMP-F4-02 | 489ac82, c8500fa | backend/src/payments/payments.service.spec.ts › reverterPorCancelamentoCorrida (P0-05) › estorno que FALHA no gateway fica ESTORNO_PENDENTE com retry agendado — nunca ESTORNADO falso; corridas.service.spec.ts › efeitos de pagamento (webhook / worker) |
| P0-06 | C | Gate de pagamento em `aceitar()` (`svc:1719-1723`) e em `PATCH /:id/status` (`svc:180`) | 3/4 | P0 | 2 | ✅ (`assertPagamentoGarantido` em aceitar() e no PATCH genérico; dinheiro e Pix pós-pago isentos) | RN-050, F3-10 | 489ac82, dc9aca4, 665b7b6 | backend/src/corridas/corridas.service.spec.ts › Etapa 2 — pagamento da corrida › P0-06 / RN-050 — gate de pagamento |
| P0-07 | C | **Reescopado por D3 (Pix pós-pago):** Pix gerado no fim da corrida pelo valor final validado no servidor, via roteador; expiração no servidor (`pix_expira_em` + job); confirmação só por webhook assinado (ou consulta ao gateway quando o webhook não é assinado); idempotência; devolução de Pix pago em duplicidade/após cancelamento (`webhooks.service.ts:48-52`); remover o fluxo Pix pré-pago e o bug do timer `ConfirmPaymentScreen.tsx:122` | 3 | P0 | 2 | ✅ (Pix pós-pago no fechamento pelo valor final; validade no servidor + worker; confirmação só webhook assinado/consulta; tela TELA-18; e2e ⏸ B-01) | D3, RN-046, CAP-11, CAP-12, F3-08, TELA-18, TELA-19 | 489ac82, c8500fa, e8e33b9 | backend/src/payments/payments.service.spec.ts › P0-07 — Pix pós-pago é GERADO no fechamento pelo valor final; CAP-12 — antes de expirar consulta o gateway; webhooks.service.spec.ts › P0-07 (2); mobile/src/modules/passenger/payments/ridePayment.service.test.ts › TELA-18 / TELA-19 |
| P0-08 | C | Janela de busca a partir do início do despacho, inclusive Pix e aprovação operacional (`svc:1394-1405,1660-1667,1753,3021`); PostGIS `ST_DWithin` + GIST (D9) | 4 | P0 | 4 | ✅ janela/timer + proximidade no Postgres com GIST (fallback cube+earthdistance; PostGIS atrás da interface, ⏸ B-06) | RN-053, F4-02, F4-06, EST-07, D9 | 699a07e, ffbd5e3 | backend/src/corridas/despacho-janela.spec.ts › despacho-janela (6); corridas.service.spec.ts › P0-08 / RN-053 — janela desde o início do despacho e timer por oferta; backend/src/dispatch/dispatch.service.spec.ts › D9 filtro de proximidade no Postgres (3) |
| P0-09 | C | Fechamento atômico: trava FINALIZADA, valores e outbox na mesma transação (`svc:2004` × `svc:2221-2247`) | 6 | P0 | 6 | ✅ | RN-063, F6-02 | b26237e | backend/src/corridas/corridas.service.spec.ts › P0-09 — fechamento atômico (4); cupons.service.spec.ts › P0-09 — dentro da transação do fechamento (2); test/e2e/etapa6-fechamento-pg.e2e-spec.ts › P0-09 concorrência 5x + falha no INSERT do outbox (Postgres real, rodar no portão de integração) |
| P0-10 | C | Valor final pelo trajeto real (tracking) em vez da estimativa (`RideLifecycleContainer.tsx:192-193`) | 6 | P0 | 6 | ✅ | RN-042, F6-02, F6-03, T-05 | 28b914c | backend/src/corridas/corridas.service.spec.ts › P0-10 / T-05 — valor final pelo trajeto real (7); corridas/fechamento/fechamento.spec.ts (15); cotacao.service.spec.ts › P0-10 (2); mobile/src/modules/driver/services/rideLifecycle.service.test.ts › P0-10 / F6-03 (2) |
| P0-11 | C | Ajuste estimativa → final no gateway (pré-autorização/captura ou complemento/estorno parcial) (`pay:346-354`) | 3/6 | P0 | 6 | ✅ (e2e real ⏸ B-01) | RN-048, F3-07, F6-04 | 94fe2f4 | backend/src/payments/payments.service.spec.ts › P0-11 — ajuste estimativa → final no gateway (7) |
| P0-12 | C | Cotação com `quote_id`, TTL e preço travado + rota real (Directions) no preço (`svc:2939-2944`, `svc:63-64`, `svc:2989-2994`) | 2 | P0 | 3 | ✅ | RN-041, RN-042, F2-01, F2-09, F3-01 | 3a322bc | backend/src/corridas/cotacao/cotacao.service.spec.ts › CotacaoService (RN-041) (9); cotacao.controller.spec.ts › POST /corridas/estimar (4); rota-estimativa.service.spec.ts › RN-042 (5); tracking/maps.service.spec.ts › computeRoute (4); corridas.service.spec.ts › create — cotação travada (6); mobile/src/modules/passenger/rides/rideQuote.test.ts › RN-041 (6) |
| P0-13 | C | Cobertura obrigatória já na estimativa + estado "fora da área" no app | 2 | P0 | 3 | ✅ | RN-043, F2-10, F2-11 | c1c4911 | backend/src/geofences/geofence-cobertura.spec.ts › RN-043 (5); corridas.service.spec.ts › estimarCorrida — cobertura obrigatória (4); mobile/src/modules/passenger/rides/estimateError.test.ts › P0-13 (4) |
| P0-14 | C | Contrato de paradas (`address` × `endereco`) + máximo de 3 paradas validado no backend + paradas na polyline | 1 | P0 | 3 | ✅ | F1-01, DOC-23 | fc326ff | backend/src/corridas/dto/paradas-contrato.spec.ts › P0-14 (5); mobile/src/modules/passenger/rides/rideRoute.test.ts › P0-14 (6) |
| P0-15 | C | Tratar `mfaRequired`, `mfaSetupRequired` e `passwordChangeRequired` no login do app (hoje grava `undefined` como token) | 0 | P0 | 1 | ✅ | F0-01, TELA-01, TELA-02 | f32e7b9 | mobile/src/core/auth/auth.service.test.ts › P0-15 — etapas do login (8) |
| P0-16 | C | Bloqueio do app por status do motorista + estado online vindo do servidor (`app.store.ts:50`, `HomeScreen.tsx:590-595`) | 0/4 | P0 | 1 | ✅ | RN-037, F0-05, F4-07, TELA-05 | f33531f | backend/src/motoristas/motoristas.service.spec.ts › P0-16 (saída forçada do ar, getAccountStatus); mobile/src/modules/driver/account-status/driverAccountStatus.test.ts; backend/test/e2e/etapa1-acesso.e2e-spec.ts › motorista não ATIVO não fica online |
| P0-17 | C | GPS e alerta de oferta em segundo plano (TaskManager, foreground service, `ACCESS_BACKGROUND_LOCATION`, full-screen intent, som em loop) | 0/4 | P0 | 5 | ✅ | RN-072, F0-09, F4-08, T-10, TELA-07 | c610d7b | `b/tracking/tracking.service.spec.ts` › P0-17 (2 casos: ping sem rideId vai para a corrida ao vivo do JWT, sem corrida fica sem); `m/modules/driver/services/gpsSegundoPlano.test.ts` › 6 casos (tarefa registrada, pings, envio sem rideId, alerta de oferta, permissão "sempre" + foreground service, offline para). Full-screen intent nativo não existe no expo-notifications: alerta MAX repetido (AN-51) |
| P0-18 | C | Rastreamento ao vivo do motorista para o passageiro (WS `driver.location.update` → `driver.location`) + mapa real | 5 | P0 | 5 | ✅ | F5-12, F5-14, TELA-22 | e6f7db0 | `b/tracking/tracking.service.spec.ts` › P0-18 (2 casos); `b/corridas/corrida-ao-vivo.service.spec.ts` › 4 casos; `m/modules/passenger/rides/posicaoAoVivo.test.ts` › 5 casos |
| P0-19 | C | Retomada da corrida ativa ao abrir o app (passageiro e motorista) + reconexão do socket com volta às salas | 5 | P0 | 5 | ✅ | RN-073, F5-11, F5-21, F5-22, TELA-30, EST-06 | ecb0c48, 0c5e7182 | `b/corridas/corrida-ao-vivo.service.spec.ts` › P0-19 (4 casos: motorista/passageiro pelo JWT, busca abandonada, sem cadastro); `m/modules/shared/ride-resume/retomada.test.ts` › 6 casos (rota por status, decisão da retomada, salas após reconexão) |
| P0-20 | C | PIN de embarque: mostrar ao passageiro, digitar no app do motorista, esconder do DTO do motorista (`svc:440-449`) | 5 | P0 | 5 | ✅ | RN-060, F5-06, F5-15, TELA-26, TELA-27 | aa9401e | `b/corridas/embarque-pin.spec.ts` › 10 casos (interceptor DRIVER, findOneComoMotorista sem PIN, regeneração no limite); `m/modules/driver/rides/embarque.test.ts` › 4 casos |
| P0-21 | C | Notificações do passageiro gravadas com `userId` em vez de `passageiro.id` (`svc:1625,1632,1638,1645`) | 8 | P0 | 7 | ✅ | F8-01, RN-070 | 9a5d347 | backend/src/corridas/corridas.service.spec.ts › P0-21 — notificação do passageiro vai pelo users.id; passageiro sem conta não é notificado |
| P0-22 | C | Push ao passageiro em cancelamento e "sem motorista" + tela `PASSENGER_NO_DRIVER_FOUND` | 4/8 | P0 | 4 | ✅ | F4-05, PUSH-02, PUSH-03, TELA-21, EST-03 | cd40324 | backend/src/corridas/corridas.service.spec.ts › P0-22 / PUSH-02 — push ao passageiro em cancelamento (3); processarDispatchFollowUp › P0-22 / PUSH-03; mobile/src/modules/passenger/rides/rideCancelOutcome.test.ts (7) |
| P0-23 | C | Gravar consentimento LGPD no autocadastro do motorista (`recordConsent` só no cadastro admin, `b/motoristas/motoristas.service.ts:341`) | 0 | P0 | 1 | ✅ | F0-11, RN-040 | d3054f3 | backend/src/driver-registration/driver-registration.service.spec.ts › P0-23 (3); mobile/src/modules/driver-registration/services/driverRegistration.service.test.ts; backend/test/e2e/etapa1-acesso.e2e-spec.ts › consentimentos contrato + LGPD |
| P0-24 | C | Certificate pinning com valores reais; cleartext só em debug (`network_security_config.xml`) | T | P0 | 1 | ⏸ parcial — cleartext só em debug ✅ (b7c2619); pins reais ⏸ B-05 | D6, T-06 | b7c2619 | mobile/src/core/security/nativeSecurityConfig.test.ts › P0-24 |

## P1 — necessário para operar com qualidade (17 linhas do plano)

| ID | Tipo | Descrição | Fase | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|---|
| P1-01 | A | Motorista ocupado não aceita nem vê outra oferta; aceite idempotente; guarda no `recusar()` | 4 | P1 | 4 | ✅ (filhos RN-054, F4-04, EST-05) | RN-054, F4-04, EST-05 | aa4f278, a56adb9 | ↪ RN-054, F4-04, EST-05 |
| P1-02 | C | Repasse imediato ao próximo motorista na recusa/timeout e exclusão de quem recusou (`svc:3306-3318,1430-1442`) | 4 | P1 | 4 | ✅ | RN-053, F4-09 | aa4f278, 1e6271e | backend/src/corridas/corridas.service.spec.ts › recusar / recusarComoMotorista — Split 2 + P1-02/EST-05 (6); processarDispatchFollowUp › RN-053: exclui SEMPRE quem já recusou; backend/test/e2e/etapa4-despacho-pg.e2e-spec.ts › P1-02 / EST-05 (Postgres real) |
| P1-03 | A | Taxa de cancelamento por categoria + motivo validado por papel + cancelamento e redespacho do motorista | 5 | P1 | 5 | ✅ | RN-055, RN-056 | dbab933, 009ec6a | filhos RN-055, RN-056 ✅ |
| P1-04 | A | No-show e taxa de espera validados/calculados no servidor; "Cheguei" por proximidade | 5 | P1 | 5 | ✅ | RN-057, RN-058, RN-059 | 3af8d86, 03b7506, 2d2c68c | filhos RN-057, RN-058, RN-059 ✅ |
| P1-05 | A | Tela e fluxo de recebimento em dinheiro e troco; corrigir "Você recebeu" | 6 | P1 | 6 | ✅ (filhos RN-064, TELA-31) | RN-064, TELA-31 | 2c21125, c807cd4 | ↪ RN-064, TELA-31 |
| P1-06 | A | Captura da carteira com retry; Diária e Assinatura condicionadas a pagamento em dia | 6 | P1 | 6 | ✅ (filhos F6-04, RN-065) | F6-04, RN-065 | 967743d, aed04ed | ↪ F6-04, RN-065 |
| P1-07 | C | Avaliação só depois de FINALIZADA, prazo de 7 dias, índice único no banco, sem falso "enviada" (`ratings.service.ts:45-112`) | 7 | P1 | 7 | ✅ | RN-066, F7-02 | bd32fa9, 2b919f7 (migration 1700000270000) | backend/src/ratings/ratings.service.spec.ts › P1-07 (5); mobile/src/modules/passenger/services/ratings.service.test.ts › P1-07 — envio da avaliação (3) |
| P1-08 | C | Recibo detalhado gerado pelo servidor + e-mail ao passageiro | 7 | P1 | 7 | ✅ | RN-069, F7-01, F7-07, TELA-33 | 9f0a033 | backend/src/corridas/recibo-corrida.service.spec.ts (P1-08 / RN-069); backend/src/email/email.templates.spec.ts › P1-08 — templateReciboCorrida (2); backend/src/corridas/corridas.service.spec.ts › P1-08 — dispara o recibo por e-mail; mobile/src/modules/passenger/history/receipt.service.test.ts (3) |
| P1-09 | C | Contestação de valor (prazo, estados, efeito financeiro, reversão proporcional motorista/franquia — sem Matriz por corrida, D1) | 7 | P1 | 7 | ✅ | RN-068, F7-10, TELA-34, TELA-35 | cecddc8 (migration 1700000273000) | backend/src/contestacoes/contestacoes.service.spec.ts › P1-09 / RN-068 (abrir, repartirReembolso, decidir/efeito); backend/src/wallets/wallets.service.spec.ts › P1-09 — lancarContestacao; mobile/src/modules/passenger/disputes/fareDispute.service.test.ts (3) |
| P1-10 | A | Métodos por franquia e `aceitaDinheiro` no backend; escolha de cartão; telas de falha e Pix expirado | 3 | P1 | 2 | ✅ (todos os filhos fechados) | RN-045, F3-02, TELA-16, TELA-19, TELA-20 | 7e92c24, 4aeea6c, e8e33b9 | ver RN-045, F3-02, TELA-16, TELA-19, TELA-20 |
| P1-11 | A | Idempotência: `Idempotency-Key`, deduplicação de webhook, timeout no gateway, failover seguro | 3/T | P1 | 2 | ✅ (todos os filhos fechados) | RN-051, RN-047, F3-12 | 489ac82, c8500fa | ver RN-051, RN-047, F3-12 |
| P1-12 | A | CNH no autocadastro; OTP de telefone; termos versionados; remover tenant padrão no cadastro | 0 | P1 | 1 | ✅ (OTP WhatsApp pronto; entrega real ⏸ B-03) | RN-038, RN-039, RN-040, F0-06 | — | filhos |
| P1-13 | A | Prontidão do tenant (RN-036); corrida imediata verifica `tenant.status`; tela "serviço indisponível" | 0 | P1 | 1 | ✅ | RN-036, F0-08, TELA-09, TELA-10 | — | filhos |
| P1-14 | A | Push de aprovação, documentos e saque; job de vencimento; reenvio reabre a análise | 8 | P1 | 7 | ✅ | RN-071, PUSH-05, PUSH-06, PUSH-07 | 2aeb1c0, d3c0dc4, 8474266, aec2440 | filhos RN-071, PUSH-05, PUSH-06, PUSH-07 ✅ |
| P1-15 | A | Pin de embarque arrastável; agendamento pelo passageiro; ETA real por categoria | 1/2 | P1 | 3 | ✅ | TELA-12, RN-078, F2-07 | ↪ filhos | ↪ TELA-12, RN-078, F2-07 |
| P1-16 | A | Dinâmica geográfica na estimativa; filtro `serviceType`; erros de estimativa visíveis | 2 | P1 | 3 | ✅ | F2-05, F2-06, F2-08 | ↪ filhos | ↪ F2-05, F2-06, F2-08 |
| P1-17 | A | Modo offline (NetInfo, fila para chegar/iniciar/finalizar; 409 de finalizar tratado como sucesso) | T | P1 | 5 | 🔄 T-03 ✅ (inclui 409 do retry = sucesso); falta F6-01 (resumo ao reabrir — Etapa 6) | T-03, F6-01 | d78e1a78 | filho T-03 ✅; F6-01 é da Etapa 6 |

## P2 — evolução (9 linhas do plano)

| ID | Tipo | Descrição | Fase | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|---|
| P2-01 | A | Chat da corrida nos dois sentidos e ligação mascarada | 5 | P2 | 5 | ✅ (chat; ligação com interface + Noop, adapter real ⏸ B-04) | F5-05, RN-061 | 7847930a, 2628bf44 | ver F5-05 e RN-061 |
| P2-02 | D | Alteração de destino com novo preço | 5 | P2 | 5 | ⬜ | ↪ RN-062 | | |
| P2-03 | C | Compartilhar viagem (link público com token, sem PII além do necessário, expira no fim da corrida) | 5 | P2 | 5 | ⬜ | F5-16, TELA-29 | | |
| P2-04 | A | Gorjeta e tags de avaliação; fonte única da nota do passageiro | 7 | P2 | 7 | ⏸ | RN-067, F7-03, F7-05 | 108f971, 5dd6b64, 4bd824a | filhos F7-03 ✅, F7-05 ✅, RN-067 ⏸ (Pix/cartão da gorjeta) |
| P2-05 | A | Capacidade, pet e bagagem na categoria; `includedDistanceKm`/`includedTimeMinutes`; dinâmica por demanda | 2 | P2 | 3 | ✅ | RN-077, F2-03, F2-12 | ↪ filhos | ↪ RN-077, F2-03, F2-12 |
| P2-06 | D | Alternância de perfil passageiro ↔ motorista | 0 | P2 | 1 | ✅ (↪ RN-075) | ↪ RN-075 | 0999ebd | ↪ |
| P2-07 | A | Taxa de aceitação e desempenho no app; fotos do veículo; detecção de cidade por GPS | 8/0 | P2 | 7/1 | ✅ | RN-074, TELA-40, COMP-F0-01 | ff2e236, daa0466, 868ca85 | filhos RN-074, TELA-40, COMP-F0-01 ✅ |
| P2-08 | C | Endpoint de estimativa em lote (substitui N chamadas a `/estimar`); esconder campos de preço em `GET /service-categories` para papéis de app | 2 | P2 | 3 | ✅ | F2-06 | 49bca19 | backend/src/corridas/cotacao/cotacao.controller.spec.ts › POST /corridas/estimar/lote (4); service-categories.controller.spec.ts › P2-08 — papéis do app não recebem a fórmula de preço (3); mobile/src/modules/passenger/rides/categoryEstimates.test.ts › P2-08 (2) |
| P2-09 | A | Restringir a chave do Maps; revisar `allowBackup`; categorias de suporte com escopo de tenant | T | P2 | 1 | ✅ código / ⏸ console Google (T-07) | T-07, T-01 | — | filhos |

## Regras de negócio novas RN-036..RN-078 (43)

Toda RN, ao fechar, também precisa estar em `doc/BUSINESS_RULES.md` (a consolidação final é DOC-01, Etapa 8).

| ID | Tipo | Regra | Fase | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|---|
| RN-036 | C | Prontidão do tenant: checklist ampliado (tarifa, gateway, contrato do motorista, tipos de documento, FCM, modalidade) + 409 `TENANT_NOT_PRODUCTION_READY` em cadastro, login e criação de corrida | 0 | P1 | 1 | ✅ | P1-13, F0-07 | 41abc4f | backend/src/tenants/tenant-readiness.service.spec.ts (8); backend/src/auth/auth.service.spec.ts › RN-036; backend/src/corridas/corridas.service.spec.ts › RN-036; backend/test/e2e/etapa1-acesso.e2e-spec.ts › login 409 TENANT_NOT_PRODUCTION_READY |
| RN-037 | D | Bloqueio por status do motorista; online vem do servidor | 0 | P0 | 1 | ✅ (↪ P0-16) | ↪ P0-16 | f33531f | ↪ |
| RN-038 | C | OTP de telefone obrigatório no cadastro — **WhatsApp por padrão** (D4 revisada), SMS opcional; telefone único por tenant; `SmsProvider` + adapter de log em dev | 0 | P1 | 1 | ✅ (entrega real ⏸ B-03: sem instância WhatsApp conectada) | P1-12, F0-02, TELA-03, TELA-04 | 17a40fc, 5fbe2f7, a234d27, 56ec338 | backend/src/phone-verification/phone-verification.service.spec.ts › D4 revisada sem integração 503 / falha do provedor descarta o código; backend/src/phone-verification/canal/otp-canal.spec.ts (Evolution/Z-API/Meta, escopo franquia→Matriz, código fora do log); mobile/src/modules/shared/phone-otp/phoneOtp.test.ts › canal WhatsApp; backend/test/e2e/etapa1-acesso.e2e-spec.ts › 503 OTP_CHANNEL_NOT_CONFIGURED |
| RN-039 | C | CNH obrigatória no autocadastro (número, categoria, validade) — hoje `assertDriverEligibility` exige e o cadastro não coleta | 0 | P1 | 1 | ✅ | P1-12, F0-04 | 5b94429 | backend/src/driver-registration/driver-registration.service.spec.ts › RN-039 (4); mobile/src/modules/driver-registration/validations/cnh.test.ts; backend/test/e2e/etapa1-acesso.e2e-spec.ts › CNH vencida / CNH gravada |
| RN-040 | C | Termos versionados servidos pelo backend; novo aceite a cada versão; consentimento LGPD em todos os cadastros | 0 | P1 | 1 | ✅ | P0-23, F0-10, TELA-08 | 7fdca06 | backend/src/legal-terms/legal-terms.service.spec.ts (12); mobile/src/modules/shared/legal-terms/legalTerms.service.test.ts; backend/test/e2e/etapa1-acesso.e2e-spec.ts › termos versionados / reaceite |
| RN-041 | D | Cotação travada `quote_id` (2–5 min), consumida no create, rejeita expirada ou de outro passageiro | 2 | P0 | 3 | ✅ | ↪ P0-12 | ↪ | ↪ |
| RN-042 | A | Distância e tempo por rota real na estimativa e no fechamento, com fallback documentado | 2/6 | P0 | 3/6 | ✅ estimativa (P0-12, Etapa 3) + fechamento (P0-10, Etapa 6) | P0-12 (estimativa), P0-10 (fechamento) | 3a322bc, 28b914c | ↪ P0-12, P0-10 |
| RN-043 | D | Cobertura obrigatória validada já na estimativa | 2 | P0 | 3 | ✅ | ↪ P0-13 | ↪ | ↪ |
| RN-044 | C | Precedência de tarifa categoria × PricingRule (`category-pricing.engine.ts:100,108-110`); franquia de km/min incluída; multiplicador da cerca (`Geofence.multiplicadorTarifa`) | 2 | P1 | 3 | ✅ | F2-03, F2-04, F2-05 | 74eec3e | backend/src/pricing-engine/category-pricing.engine.spec.ts › RN-044 (6); backend/src/geofences/geofence-multiplicador.spec.ts › RN-044 (5); corridas.service.spec.ts (mock do motor alinhado à nova precedência) |
| RN-045 | C | Métodos de pagamento por franquia (`enabledPaymentMethods`) e `aceitaDinheiro` validados no create | 3 | P1 | 2 | ✅ (MetodosCorridaService: `enabledPaymentMethods` ∩ regra ativa com gateway capaz; `aceitaDinheiro` no dinheiro; recusa antes de gravar a corrida) | P1-10, F3-03, COMP-F3-02 | 489ac82, dc9aca4 | backend/src/payment-providers/metodos-corrida.service.spec.ts › MetodosCorridaService (CAP-02 / RN-045); corridas.service.spec.ts › RN-045 — método não liberado pela franquia/roteador é recusado antes de gravar a corrida |
| RN-046 | D | Pix com expiração no servidor, job e devolução automática | 3 | P0 | 2 | ✅ (↪ P0-07) | ↪ P0-07 | 489ac82 | ↪ |
| RN-047 | C | Classificação de erro do gateway: recusa definitiva → RECUSADO (P0-04); erro incerto → conciliação, **sem failover** | 3 | P1 | 2 | ✅ (recusa → PagamentoRecusadoError/RECUSADO; incerto → PROCESSANDO + conciliação, sem failover; e2e ⏸ B-01) | P0-04, P1-11 | 489ac82, dc9aca4 | backend/src/payments/payments.service.spec.ts › RN-047 / CAP-07 — erro INCERTO (timeout/5xx) NUNCA tenta o próximo gateway; RN-047 — failover só para erro de configuração; RN-047 — resultado incerto → PROCESSANDO com conciliação agendada; stripe.adapter.spec.ts › RN-047 — cartão recusado (402 card_error) vira PagamentoRecusadoError |
| RN-048 | D | Pré-autorização/captura pelo valor final ou política de complemento/estorno parcial com tolerância | 3/6 | P0 | 6 | ✅ | ↪ P0-11 | 94fe2f4 | ↪ P0-11 |
| RN-049 | D | Proibido dry-run/sandbox em produção | 3 | P0 | 2 | ✅ (↪ P0-02) | ↪ P0-02 | 489ac82 | ↪ |
| RN-050 | D | `aceitar()` e transições exigem pagamento aprovado (exceto dinheiro) | 3 | P0 | 2 | ✅ (↪ P0-06) | ↪ P0-06 | 489ac82 | ↪ |
| RN-051 | C | Idempotência de ponta a ponta: `Idempotency-Key` na criação, chave no gateway, tabela `webhook_events(provider, event_id)` | 3/T | P1 | 2 | ✅ (Idempotency-Key na criação da corrida gravada na mesma transação; chave determinística `<payment>:<operação>:<tentativa>` no gateway; `webhook_events(provider,event_id)`; e2e ⏸ B-01) | P1-11, T-04, T-08, T-09 | 489ac82, c8500fa, dc9aca4 | backend/src/webhooks/webhooks.service.spec.ts › RN-051 / T-08 — webhook duplicado (mesmo evento) não reaplica efeito; corridas.service.spec.ts › T-04 — retry com a mesma Idempotency-Key devolve a MESMA corrida; stripe.adapter.spec.ts › CAP-04 — autorizar usa capture_method=manual, off_session e Idempotency-Key; mercado-pago.adapter.spec.ts › CAP-06/CAP-14 |
| RN-052 | D | Estorno garantido (pendente com retry, nunca ESTORNADO falso; `corrida.pagamentoStatus` sincronizado) | 3 | P0 | 2 | ✅ (↪ P0-05) | ↪ P0-05 | 489ac82 | ↪ |
| RN-053 | A | Janela de busca desde o início do despacho; timer por oferta; repasse imediato; exclusão de quem recusou | 4 | P0 | 4 | ✅ (filhos P0-08 janela/timer + P1-02) | P0-08, P1-02 | 699a07e, aa4f278 | ↪ P0-08, P1-02 |
| RN-054 | C | Motorista ocupado (`OCUPADO_STATUSES`) não recebe nem aceita outra oferta (`svc:1684-1808`, `svc:3002-3013`) | 4 | P1 | 4 | ✅ | P1-01, F4-10 | a56adb9, 1e6271e | backend/src/corridas/corridas.service.spec.ts › aceitar › RN-054: motorista já em outra corrida… 409 DRIVER_BUSY; getOfertaPendente › RN-054; backend/test/e2e/etapa4-despacho-pg.e2e-spec.ts › RN-054 (2, Postgres real) |
| RN-055 | C | Taxa de cancelamento por categoria (`cancellationFee`, `freeCancellationMinutes`) conforme status e tempo + endpoint de consulta (o app já chama rota inexistente, `m/core/api/endpoints.ts:242`) | 5 | P1 | 5 | ✅ (cobrança no cartão → AN-52) | P1-03, F5-18, TELA-23 | 6fe1732, dbab933 | `b/corridas/cancelamento-politica.spec.ts` › RN-055 (4 casos: grátis sem motorista/na janela/sem taxa; cobra fora da janela e com motorista no local; cancelar grava, debita e repassa; consulta com posse); `m/modules/shared/ride-cancel/cancelamentoCorrida.test.ts` › RN-055 (4) |
| RN-056 | C | Motivo de cancelamento validado por papel (`ctl:72-75`); cancelamento do motorista dispara redespacho | 5 | P1 | 5 | ✅ | P1-03, F5-17, F5-19, TELA-24, EST-04, PUSH-02 | 009ec6a, 311116e (merge: redespacho sobre o tempoDoDespacho) | `b/corridas/cancelamento-politica.spec.ts` › RN-056 (4 casos: motivo por papel, só desistência antes do embarque redespacha, passageiro com MOTORISTA_CANCELOU → 400, motorista desiste → volta à busca sem ele); `b/corridas/corridas.service.spec.ts` › P0-22 motorista desiste → push de redespacho |
| RN-057 | C | No-show validado no servidor (MOTORISTA_CHEGOU + tolerância), taxa ao passageiro e compensação ao motorista | 5 | P1 | 5 | ✅ | P1-04, F5-20 | 3af8d86 | `b/corridas/cancelamento-politica.spec.ts` › RN-057 (4 casos: antes da tolerância → 400, fora do local/sem espera → 400, vencida cobra taxa e compensa, card usa a tolerância da categoria) |
| RN-058 | C | Taxa de espera calculada no servidor (`waitingStartedAt`, tempo grátis, valor/min da categoria); contador visível ao passageiro | 5 | P1 | 5 | ✅ | P1-04, F5-04 | 03b7506 | `b/corridas/cancelamento-politica.spec.ts` › RN-058 (2: minutos além da tolerância com teto; iniciar grava a taxa); `b/corridas/corridas.service.spec.ts` › taxa de espera do servidor (999 do app ignorado); `m/modules/shared/ride-wait/esperaCorrida.test.ts` › RN-058 (3) |
| RN-059 | C | "Cheguei" e "Iniciar" só dentro do raio de embarque (`readyForArrivalAt`) | 5 | P1 | 5 | ✅ | P1-04, F5-03 | 2d2c68c | `b/corridas/cancelamento-politica.spec.ts` › RN-059 (3: regra pura, longe → 400, perto marca chegada) |
| RN-060 | D | PIN de embarque visível só ao passageiro, digitado pelo motorista | 5 | P0 | 5 | ✅ (↪ P0-20) | ↪ P0-20 | aa9401e | |
| RN-061 | C | Privacidade de contato: telefone mascarado (proxy) — interface `VoiceProxyProvider` + pendência (D5); até lá, não expor telefone real em DTO | 5 | P2 | 5 | ✅ (interface + Noop + `POST /corridas/:id/ligar`, telefone fora dos DTOs; adapter real ⏸ B-04) | P2-01, F5-07 | 2628bf44 | `b/corridas/corrida-ao-vivo.service.spec.ts` › RN-061 (2); `b/corridas/corridas.service.spec.ts` › getCorridaAceita sem `phone` |
| RN-062 | C | Alteração de destino com novo preço e aceite do motorista (endpoint, preço, interface) | 5 | P2 | 5 | ⬜ | P2-02, F5-13, TELA-28 | | |
| RN-063 | D | Fechamento atômico | 6 | P0 | 6 | ✅ | ↪ P0-09 | b26237e | ↪ P0-09 |
| RN-064 | C | Corrida em dinheiro: confirmação de recebimento, troco, "não pagou", limite de dívida do motorista e bloqueio | 6 | P1 | 6 | ✅ | P1-05, F6-05, TELA-31 | 2c21125 | backend/src/corridas/corridas.service.spec.ts › RN-064 — corrida em dinheiro (11); motoristas.service.spec.ts › RN-064 (2); mobile/.../rideLifecycle.service.test.ts › RN-064 / TELA-31 (3) |
| RN-065 | C | Diária e Assinatura: 100% ao motorista só com pagamento em dia; `registrarDiaria` usa o plano do motorista; documentar/remover fallback de 20% | 6 | P1 | 6 | ✅ | P1-06, F6-06, D1 | aed04ed | backend/src/billing-plans/comissao-fechamento.spec.ts › RN-065 (8); corridas.service.spec.ts › RN-065 — comissão pela modalidade EM DIA |
| RN-066 | A | Avaliação: só após FINALIZADA, prazo 7 dias, unicidade, fonte única de nota, tags | 7 | P1 | 7 | ⏸ | P1-07, P2-04 | bd32fa9, 108f971, 5dd6b64 | filhos P1-07 ✅; P2-04 ⏸ (só pela gorjeta Pix/cartão) |
| RN-067 | C | Gorjeta: 100% ao motorista, fora da comissão (modelo, cobrança, repasse) | 7 | P2 | 7 | ⏸ BLOQUEADO (parcial) | P2-04, F7-04, TELA-36 | 4bd824a (migration 1700000275000) | backend/src/gorjetas/gorjetas.service.spec.ts › RN-067 — gorjeta (8); backend/src/wallets/wallets.service.spec.ts › RN-067 — transferirGorjeta (5); mobile/src/modules/passenger/tips/tip.service.test.ts (3). Feito: modelo, regras, carteira (débito+crédito 100% numa transação), push, TELA-36. Pendente: cobrança Pix/cartão pelo roteador — depende de CAP-01/03/04/08 (Etapa 2) e B-01; hoje 409 explícito |
| RN-068 | D | Contestação de valor | 7 | P1 | 7 | ✅ (↪ P1-09) | ↪ P1-09 | cecddc8 | ver P1-09 |
| RN-069 | D | Recibo por e-mail ao passageiro gerado pelo servidor | 7 | P1 | 7 | ✅ (↪ P1-08) | ↪ P1-08 | 9f0a033 | ver P1-08 |
| RN-070 | A | Push obrigatório em todas as transições + notificações gravadas com `userId` | 8 | P1 | 7 | ✅ (filhos P0-21, PUSH-01..07 ✅) | P0-21, PUSH-01..07 | 9a5d347, 2aeb1c0, d3c0dc4, 8474266, 78f35b7 | filhos ✅ |
| RN-071 | C | Vencimento de documentos: avisos 30/7/1 dia, mudança automática de status, reenvio reabre análise | 8 | P1 | 7 | ✅ | P1-14, F8-02 | aec2440 (migration 1700000274000) | backend/src/motoristas/driver-documents.service.spec.ts › RN-071 — vencimento de documentos (13); backend/src/motoristas/motoristas.service.spec.ts › RN-071 — suspenderPorDocumentoVencido (2) |
| RN-072 | D | Localização em segundo plano obrigatória para motorista online; para ao ficar offline | 0 | P0 | 5 | ✅ (↪ P0-17) | ↪ P0-17 | c610d7b | |
| RN-073 | D | Retomada da corrida ativa + reconexão do socket | 5 | P0 | 5 | ✅ (↪ P0-19) | ↪ P0-19 | ecb0c48 | |
| RN-074 | C | Taxa de aceitação do motorista: fórmula definida, endpoint e card no app | 8 | P2 | 7 | ✅ | P2-07, F8-05, TELA-39 | daa0466 | backend/src/corridas/corridas.service.spec.ts › RN-074 — desempenho do motorista (getDesempenhoComoMotorista); mobile/src/modules/driver/performance/performance.service.test.ts › RN-074 |
| RN-075 | C | Alternância de perfil: mesma conta com dois papéis (D8) + troca de contexto | 0 | P2 | 1 | ✅ | D8, P2-06, F0-03, TELA-11 | 0999ebd | backend/src/auth/perfis.service.spec.ts (6); backend/src/driver-registration/driver-registration.service.spec.ts › RN-075 (3); mobile/src/modules/shared/profiles/profiles.service.test.ts; backend/test/e2e/etapa1-acesso.e2e-spec.ts › RN-075 troca de perfil |
| RN-076 | C | Avaliação pendente: pulável com lembrete na próxima abertura (D7); motorista pode avaliar depois | 7 | P1 | 7 | ✅ | D7, F7-06, TELA-37 | 343e566 | backend/src/ratings/ratings.service.spec.ts › RN-076 / D7 — avaliações pendentes (3); mobile/src/modules/shared/ratings/pendingRatings.test.ts (3) |
| RN-077 | C | Atributos da categoria (capacidade, pet, bagagem) + filtro `serviceType` no fluxo de corrida | 2 | P2 | 3 | ✅ | P2-05, F2-06, F2-12, TELA-15 | 57d376d | backend/src/service-categories/dto/create-service-category.dto.spec.ts › RN-077 (2); service-categories.controller.spec.ts › RN-077 (1); mobile/src/modules/passenger/rides/categoryAttributes.test.ts › RN-077 (2) |
| RN-078 | C | Agendamento: antecedência mín./máx., `allowsScheduling`, preço travado, PASSENGER liberado em `corridas-agendadas.controller.ts` | 1 | P1 | 3 | ✅ | P1-15, F1-03, F1-04, TELA-13, TELA-14 | 4803a46, 66c6e44 | backend/src/corridas/agendamento-regras.spec.ts › RN-078 (4); corridas.service.spec.ts › estimarCorrida — agendamento (RN-078); corridas-agendadas.service.spec.ts › RN-078; corridas-agendadas.controller.spec.ts › RN-078; mobile/src/modules/passenger/scheduling/agendamento.test.ts › RN-078 (6) |

## Telas faltantes (40 rotas)

| ID | Tipo | Rota | Perfil | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|---|
| TELA-01 | D | `MFA_VERIFY` | Auth | P0 | 1 | ✅ (↪ P0-15) | ↪ P0-15 | f32e7b9 | ↪ |
| TELA-02 | D | `PASSWORD_CHANGE_REQUIRED` | Auth | P0 | 1 | ✅ (↪ P0-15) | ↪ P0-15 | f32e7b9 | ↪ |
| TELA-03 | D | `PASSENGER_REG_PHONE_OTP` | Auth | P1 | 1 | ✅ (↪ RN-038) | ↪ RN-038 | 17a40fc | ↪ |
| TELA-04 | D | `DRIVER_REG_PHONE_OTP` | Auth | P1 | 1 | ✅ (↪ RN-038) | ↪ RN-038 | 17a40fc | ↪ |
| TELA-05 | C | `DRIVER_ACCOUNT_STATUS` (em análise, doc. pendente, reprovado, suspenso, bloqueado — motivo e próximos passos) | Motorista | P1 | 1 | ✅ | P0-16, F8-03 | f33531f | mobile/src/modules/driver/account-status/driverAccountStatus.test.ts › TELA-05 |
| TELA-06 | C | `PERMISSIONS_PRIMER` (explicar antes de pedir localização e notificações) | Ambos | P1 | 1 | ✅ | COMP-F0-03 | 7d9ede8 | mobile/src/modules/shared/permissions/permissionsPrimer.test.ts (4) |
| TELA-07 | D | `DRIVER_BACKGROUND_LOCATION` | Motorista | P0 | 5 | ✅ (↪ P0-17) | ↪ P0-17 | c610d7b | |
| TELA-08 | D | `TERMS_RECONSENT` | Ambos | P1 | 1 | ✅ (↪ RN-040) | ↪ RN-040 | 7fdca06 | ↪ |
| TELA-09 | C | `SERVICE_UNAVAILABLE` (franquia indisponível) | Passageiro | P1 | 1 | ✅ | P1-13, F0-08 | c849a02 | mobile/src/modules/shared/service-unavailable/serviceAvailability.test.ts |
| TELA-10 | C | `CHANGE_CITY` | Passageiro | P1 | 1 | ✅ | P1-13, F0-08 | c849a02 | mobile/src/modules/shared/service-unavailable/serviceAvailability.test.ts; mobile/src/modules/onboarding/location/cityByGps.test.ts |
| TELA-11 | D | `SWITCH_PROFILE` | Ambos | P2 | 1 | ✅ (↪ RN-075) | ↪ RN-075 | 0999ebd | ↪ |
| TELA-12 | C | `PASSENGER_PICKUP_ADJUST` (pin arrastável + reverse geocode) | Passageiro | P1 | 3 | ✅ | P1-15, F1-02 | 8ca5bb3 | mobile/src/modules/passenger/rides/pickupAdjust.test.ts › TELA-12 (4) |
| TELA-13 | D | `PASSENGER_SCHEDULE_RIDE` | Passageiro | P1 | 3 | ✅ | ↪ RN-078 | ↪ | ↪ |
| TELA-14 | D | `PASSENGER_SCHEDULED_RIDES` | Passageiro | P1 | 3 | ✅ | ↪ RN-078 | ↪ | ↪ |
| TELA-15 | D | `PASSENGER_CATEGORY_DETAIL` | Passageiro | P2 | 3 | ✅ | ↪ RN-077 | ↪ | ↪ |
| TELA-16 | C | `PASSENGER_SELECT_CARD` (escolher qual cartão) | Passageiro | P1 | 2 | ✅ (seletor de cartão na confirmação — só cartões do tipo do método, principal pré-selecionado) | P1-10, F3-02 | 7e92c24 | mobile/src/modules/passenger/payments/ridePayment.service.test.ts › TELA-16 / F3-02 — escolha do cartão (2) |
| TELA-17 | D | `PASSENGER_ADD_CARD_SECURE` | Passageiro | P0 | 2 | ✅ (↪ P0-01) | ↪ P0-01 | 67267ab | ↪ |
| TELA-18 | D | `PASSENGER_PIX_PAYMENT` (contagem do servidor e retomada) | Passageiro | P0 | 2 | ✅ (↪ P0-07) | ↪ P0-07 | e8e33b9 | ↪ |
| TELA-19 | C | `PASSENGER_PIX_EXPIRED` | Passageiro | P1 | 2 | ✅ (PASSENGER_PIX_EXPIRED — mesmo componente, estado vencido, gera novo Pix) | P0-07, P1-10 | e8e33b9 | mobile/src/modules/passenger/payments/ridePayment.service.test.ts › TELA-18 / TELA-19 — estados; backend payments.service.spec.ts › CAP-11 — reemitir Pix vencido |
| TELA-20 | C | `PASSENGER_PAYMENT_FAILED` (trocar cartão, usar Pix, tentar de novo) | Passageiro | P1 | 2 | ✅ (PASSENGER_PAYMENT_FAILED: mesmo cartão, outro, novo, Pix ou cancelar) | P0-04, P1-10, F3-11 | 4aeea6c | mobile/src/modules/passenger/payments/ridePayment.service.test.ts › P0-04 / TELA-20 (2) |
| TELA-21 | D | `PASSENGER_NO_DRIVER_FOUND` | Passageiro | P0 | 4 | ✅ | ↪ P0-22 | cd40324 | ↪ |
| TELA-22 | D | `PASSENGER_RIDE_MAP_LIVE` | Passageiro | P0 | 5 | ✅ (↪ P0-18) | ↪ P0-18 | e6f7db0 | |
| TELA-23 | C | `PASSENGER_CANCEL_RIDE_SHEET` (motivo, taxa da API, confirmação) | Passageiro | P1 | 5 | ✅ | RN-055, RN-056, F5-17 | 903d0d5 | `m/modules/shared/ride-cancel/CancelarCorridaModal.test.tsx` › passageiro vê a taxa do servidor e cancela com o motivo |
| TELA-24 | C | `DRIVER_CANCEL_RIDE_SHEET` | Motorista | P1 | 5 | ✅ | RN-056, F5-19 | 7dc61e1 | `m/modules/shared/ride-cancel/CancelarCorridaModal.test.tsx` › falha do servidor fica visível (papel MOTORISTA, texto de redespacho) |
| TELA-25 | D | `RIDE_CHAT` | Ambos | P2 | 5 | ✅ (↪ F5-05) | ↪ F5-05 | 7847930a | ↪ |
| TELA-26 | D | `PASSENGER_BOARDING_PIN` | Passageiro | P0 | 5 | ✅ (↪ P0-20) | ↪ P0-20 | aa9401e | |
| TELA-27 | D | `DRIVER_BOARDING_PIN_INPUT` | Motorista | P0 | 5 | ✅ (↪ P0-20) | ↪ P0-20 | aa9401e | |
| TELA-28 | D | `PASSENGER_CHANGE_DESTINATION` | Passageiro | P2 | 5 | ⬜ | ↪ RN-062 | | |
| TELA-29 | D | `PASSENGER_SHARE_TRIP` | Passageiro | P2 | 5 | ⬜ | ↪ P2-03 | | |
| TELA-30 | D | `ActiveRideResumeGate` (boot) | Ambos | P0 | 5 | ✅ (↪ P0-19) | ↪ P0-19 | ecb0c48 | |
| TELA-31 | D | `DRIVER_CASH_COLLECTION` | Motorista | P1 | 6 | ✅ | ↪ RN-064 | 2c21125 | ↪ RN-064 |
| TELA-32 | C | `DRIVER_RIDE_SUMMARY` (resumo reabrível, linhas que somam o total, cupom e % do modelo) | Motorista | P1 | 6 | ✅ | F6-07 | c807cd4 | backend/src/corridas/fechamento/resumo-motorista.spec.ts (3); corridas.service.spec.ts › TELA-32 — resumo reabrível; F6-01 — 409 CORRIDA_JA_FINALIZADA; mobile/.../rideLifecycle.service.test.ts › TELA-32 / F6-01 (4) |
| TELA-33 | D | `PASSENGER_RIDE_RECEIPT` | Passageiro | P1 | 7 | ✅ (↪ P1-08) | ↪ P1-08 | 9f0a033 | ver P1-08 (tela `RideReceiptScreen`) |
| TELA-34 | D | `PASSENGER_FARE_DISPUTE` | Passageiro | P1 | 7 | ✅ (↪ P1-09) | ↪ P1-09 | cecddc8 | ver P1-09 (tela `FareDisputeScreen`) |
| TELA-35 | D | `PASSENGER_FARE_DISPUTE_DETAIL` | Passageiro | P1 | 7 | ✅ (↪ P1-09) | ↪ P1-09 | cecddc8 | ver P1-09 (tela `FareDisputeDetailScreen`) |
| TELA-36 | D | `PASSENGER_TIP` | Passageiro | P2 | 7 | ⏸ (↪ RN-067) | ↪ RN-067 | 4bd824a | ver RN-067 (tela `TipScreen`) |
| TELA-37 | D | `DRIVER_RATE_PASSENGER_LATER` | Motorista | P1 | 7 | ✅ (↪ RN-076) | ↪ RN-076 | 343e566 | ver RN-076 (tela `RatePassengerLaterScreen`) |
| TELA-38 | C | `DRIVER_COMPLAINTS` vinculado à corrida | Motorista | P1 | 7 | ✅ | F7-08 | 0320da9 | ver F7-08 (botão no histórico do motorista + prefillCorridaId em ComplaintsScreen) |
| TELA-39 | D | `DRIVER_PERFORMANCE` (nota, aceitação, cancelamento) | Motorista | P2 | 7 | ✅ (↪ RN-074) | ↪ RN-074 | daa0466 | ver RN-074 (tela `PerformanceScreen`) |
| TELA-40 | C | `DRIVER_VEHICLE_PHOTOS` | Motorista | P2 | 7 | ✅ | P2-07, F0-04, COMP-F8-04 | 868ca85 | backend/src/veiculos/veiculo-fotos.service.spec.ts › TELA-40 — fotos pelo app do motorista (4); backend/src/veiculos/veiculos.service.spec.ts › TELA-40: idDoVeiculoDoMotorista; mobile/src/modules/driver/vehicle/vehiclePhotos.service.test.ts (3) |
| TELA-41 | D | `DRIVER_PLAN_AND_PAYMENTS` ("Meu Plano e Pagamentos": contratar/trocar modalidade, boletos em aberto, faturas do cartão, Pix da diária com QR, histórico; background padrão do app) | Motorista | P1 | 2 | ✅ (↪ MEN-11) | ↪ MEN-11 | ad112a0 | ↪ |

## Máquina de estados — transições faltantes/inconsistentes

| ID | Tipo | Descrição | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| EST-01 | C | Cancelar em `EM_ANDAMENTO` (previsto em `BUSINESS_RULES.md:127` e PRD §14.1) — decidir política e implementar ou corrigir a doc | P1 | 5 | ✅ (decisão: sem cancelamento após o embarque; doc corrigida) | DOC-04 | 921bf11 | `b/corridas/cancelamento-politica.spec.ts` › EST-01 — EM_ANDAMENTO → 400 apontando o fechamento ou o SOS |
| EST-02 | C | "Não pular estados": aceite direto de `SOLICITADA` e volta `BUSCANDO→SOLICITADA` (`recusar()`) | P1 | 4 | ✅ | DOC-05 | aa4f278, a56adb9 | backend/src/corridas/corridas.service.spec.ts › aceitar › EST-02; atualizarStatus › EST-02; recusar › P1-02/EST-05 |
| EST-03 | D | App distinguir `MOTORISTA_NAO_ENCONTRADO` dos demais cancelamentos | P0 | 4 | ✅ | ↪ P0-22 | cd40324 | ↪ |
| EST-04 | D | Cancelamento do motorista → redespacho (`MOTORISTA_ACEITO/A_CAMINHO → BUSCANDO_MOTORISTA`) | P1 | 5 | ⬜ | ↪ RN-056 | | |
| EST-05 | C | `recusar()` sem guarda de status (`svc:3306-3318`) — atômico e com guarda | P1 | 4 | ✅ | P1-01, F4-04 | aa4f278, 1e6271e | backend/src/corridas/corridas.service.spec.ts › recusar / recusarComoMotorista — Split 2 + P1-02/EST-05 (6); backend/test/e2e/etapa4-despacho-pg.e2e-spec.ts › EST-05 recusa em dobro + P1-02 recusa × aceite (Postgres real) |
| EST-06 | D | Passageiro preso em `RideTrackingScreen` com `MOTORISTA_CHEGOU`/`EM_ANDAMENTO`/`FINALIZADA` | P0 | 5 | ✅ (↪ P0-19) | ↪ P0-19 | ecb0c48 | |
| EST-07 | C | Estado explícito `AGUARDANDO_PAGAMENTO` (pré-autorização do cartão; com D3 o Pix é pós-pago e vai direto ao despacho) antes de `BUSCANDO_MOTORISTA`; janela começa na aprovação (migration de enum) | P0 | 4 | ✅ | P0-08, D3 | 6f4d1dd | backend/src/corridas/corridas.service.spec.ts › create › EST-07 — AGUARDANDO_PAGAMENTO na pré-autorização do cartão (4); migration 1700000242000 run/revert/run |
| EST-08 | C | Estado `INTERROMPIDA` (SOS/emergência em `EM_ANDAMENTO`) com fechamento proporcional | P2 | 5 | ⬜ | COMP-F5-01 | | |

## Push (matriz FCM — linhas ❌)

| ID | Tipo | Evento → destinatário | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| PUSH-01 | C | Motorista a caminho → passageiro | P1 | 5 | ✅ | RN-070 | 78f35b7 | `b/corridas/corridas.service.spec.ts` › PUSH-01 — motorista a caminho avisa o passageiro |
| PUSH-02 | D | Cancelada pelo motorista → passageiro | P0 | 4 | ✅ | ↪ P0-22 | cd40324 | ↪ |
| PUSH-03 | D | Nenhum motorista encontrado → passageiro | P0 | 4 | ✅ | ↪ P0-22 | cd40324 | ↪ |
| PUSH-04 | C | Pagamento recusado ou estornado → passageiro | P1 | 2 | ✅ (recusado, estornado, estorno pendente, Pix gerado/vencido/pago) | P0-04, P0-05, RN-070 | 489ac82, dc9aca4 | backend/src/corridas/corridas.service.spec.ts › P0-04 — cartão RECUSADO: … o passageiro recebe push (PUSH-04); efeitos de pagamento › push de estorno |
| PUSH-05 | C | Cadastro aprovado/reprovado/bloqueado → motorista (hoje só in-app) | P1 | 7 | ✅ | P1-14 | 2aeb1c0 | backend/src/motoristas/motoristas.service.spec.ts › PUSH-05; backend/src/notifications/notifications.service.spec.ts › notifyWithPush (3) |
| PUSH-06 | C | Documento aprovado/reprovado → motorista | P1 | 7 | ✅ | P1-14 | d3c0dc4 | backend/src/motoristas/driver-documents.service.spec.ts › PUSH-06 — decidir(APROVADO/REPROVADO) notifica o motorista por push |
| PUSH-07 | C | Saque processado → motorista | P1 | 7 | ✅ | P1-14, COMP-F8-03 | 8474266 | backend/src/withdrawals/withdrawals.service.spec.ts › PUSH-07; backend/src/withdrawals/saque-automatico.service.spec.ts › PUSH-07 — claim perdido não notifica |

## Motor de roteamento — capacidades para o fluxo de corrida (D2/D3, Etapa 2)

**Desenho final do usuário (2026-11-01):** um gateway por método, tudo pelo motor. Regra = tenant + contexto + método, com cadeia de até 4 gateways (`gateway_prioridade_1..4`) e failover; `tenant_id NULL` = padrão da Matriz herdado pela franquia.

| Método | Gateway | Onde se usa |
|---|---|---|
| Cartão (crédito/débito) | **Stripe** (primeiro adapter completo) | Corrida no app |
| Pix | Gateway escolhido na regra do tenant (Asaas, Efí ou Mercado Pago; recomendado validar primeiro o Mercado Pago, ver D3) | Corrida no app (pós-pago, fim da corrida) |
| Boleto | Outro gateway, escolhido na regra `MENSALIDADE`/`BOLETO` | **Nunca na corrida** (não é pagamento imediato). Uso decidido pelo usuário: **o motorista paga a mensalidade do plano de cobrança** (`b/billing-plans`) por boleto (MEN-01..05). Outros contextos recorrentes/B2B do enum (`ASSINATURA`, `ROYALTY`, corporativo) seguem como estão |
| Dinheiro | Sem gateway (`svc:1266-1268`) | Corrida, se a franquia aceitar (RN-045) |
| Carteira | Sem gateway (reserva interna) | Corrida |

**Interface atual** (`b/payment-providers/interfaces/payment-provider.interface.ts`): `createPix`, `createCreditCard`, `createDebitCard`, `createBoleto`, `createSubscription`, `getStatus`, `refund` (total), `cancel`, `validateWebhook`, `processWebhook` + transferência opcional (`podeTransferir`/`transfer`/`getTransfer`/`processTransferWebhook`). O roteador (`payment-router.service.ts:42-96`) só resolve a cadeia e pula provedor sem adapter. Faltam para a corrida:

| ID | Tipo | Capacidade / lacuna | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| CAP-01 | C | **Capacidades declaradas por adapter** (ex.: `capacidades(): { tokenizacaoCliente, preAutorizacao, captura, estornoParcial, pix, webhookAssinado, idempotencia }`) e roteador que pula (failover) ou **recusa explicitamente** quando nenhum gateway da cadeia tem a capacidade — hoje adapter sem cartão lança `Error` genérico (`stripe.adapter.ts:71-78`, `mercado-pago.adapter.ts:72-76`, etc.) | P0 | 2 | ✅ (`capacidades()` em todos os adapters; `resolverCadeiaObrigatoria(capacidade)` pula ou recusa explicitamente) | D2, P0-01, P0-11 | 489ac82 | backend/src/payment-providers/payment-router.service.spec.ts › CAP-01 — pula gateway sem a capacidade e recusa explicitamente se nenhum tiver; metodos-corrida.service.spec.ts › só o Stripe tem cartão pelo SDK + pré-autorização; GAP-01..05 declaram ausente |
| CAP-02 | C | **Endpoint de configuração de pagamento para o app** (ex.: `GET /passengers/me/payment-config`): métodos disponíveis no contexto CORRIDA para o tenant do JWT (regras ativas com adapter capaz ∩ `enabledPaymentMethods`/`aceitaDinheiro`), provider de cartão resolvido, **chave pública** (nunca a secreta) e `client_secret` do SetupIntent quando o provider for Stripe | P0 | 2 | ✅ (`GET /passengers/me/payment-config`: métodos, provider de cartão + chave PÚBLICA, Pix e validade) | P0-01, RN-045 | 489ac82, d419b15 | backend/src/payment-providers/metodos-corrida.service.spec.ts › CAP-02 — devolve o provider de cartão e só a chave PÚBLICA (nunca a secreta); sem regra de roteamento (MEN-02) o método aparece indisponível |
| CAP-03 | C | **Cadastro de cartão pela interface** (ex.: `prepararCadastroCartao` → SetupIntent; `confirmarCadastroCartao` → anexa o PaymentMethod ao Customer e guarda só id/últimos 4/bandeira), substituindo o `tokenizeCard` exclusivo do Asaas e os desvios do roteador: `instanceof AsaasAdapter` em `payments.service.ts:272` e Asaas fixo em `passenger-payment-methods.service.ts:185-190` | P0 | 2 | ✅ (backend: `prepararCadastroCartao`/`confirmarCadastroCartao`/`removerCartao` na interface, Stripe SetupIntent; app em P0-01) | P0-01 | 489ac82 | backend/src/payment-providers/adapters/stripe.adapter.spec.ts › CAP-03 (3); passenger-payment-methods.service.spec.ts › cartão pelo Motor de Roteamento (P0-01 / CAP-03); adapter sem a capacidade de cadastro → CapacidadeAusenteError |
| CAP-04 | C | **Pré-autorização e captura na interface**: `autorizar` (Stripe: PaymentIntent `capture_method=manual` com o PaymentMethod salvo, `off_session`/`confirm`), `capturar(valorFinal ≤ autorizado)`, `cancelarAutorizacao`. Política para valor final > autorizado (complemento) decidida em P0-11 (Etapa 6) | P0 | 2 | ✅ (`autorizar` capture_method=manual/off_session, `capturar(valor ≤ autorizado)`, `cancelarAutorizacao`; política de complemento é P0-11/Etapa 6) | P0-11, RN-048, EST-07 | 489ac82 | backend/src/payment-providers/adapters/stripe.adapter.spec.ts › CAP-04 — autorizar…; CAP-04 — capturar valor menor que o autorizado; payments.service.spec.ts › CAP-04 — cartão AUTORIZADO é capturado pelo valor final |
| CAP-05 | C | **Estorno parcial**: `refund(externalId, valor?)` — hoje só total (Stripe `POST /refunds` sem `amount`). Status distinto para estorno parcial | P0 | 2 | ✅ (`refund(externalId, { valor })` + status ESTORNADO_PARCIAL) | P0-05, P0-11 | 489ac82 | backend/src/payment-providers/adapters/stripe.adapter.spec.ts › CAP-05 — estorno parcial manda amount…; payments.service.spec.ts › CAP-05 — estorno parcial registra o valor estornado sem reverter a liquidação inteira |
| CAP-06 | D | Idempotency key determinística repassada ao gateway em toda operação mutável (Stripe header `Idempotency-Key`; Mercado Pago `X-Idempotency-Key`; PagBank hoje usa `randomUUID()` a cada chamada, `pagbank.adapter.ts:134`, o que anula a idempotência) | P1 | 2 | ✅ (↪ RN-051) | ↪ RN-051 | 489ac82 | ↪ |
| CAP-07 | D | Erro tipado de pagamento (`PagamentoRecusadoError` definitivo × erro incerto), no molde de `TransferenciaRecusadaError`. **Failover da cadeia só em erro anterior ao envio ou recusa definitiva de configuração — nunca em erro incerto** (timeout/5xx), para não cobrar duas vezes | P0 | 2 | ✅ (↪ RN-047) | ↪ RN-047 (+ P0-04) | 489ac82 | ↪ |
| CAP-08 | C | Webhook Stripe completo: mapear `payment_intent.amount_capturable_updated` (autorizado), captura, `setup_intent.succeeded`, `charge.refunded` parcial × total; **não** mapear `charge.dispute.created` como ESTORNADO (disputa ≠ estorno — hoje mapeia, `stripe.adapter.ts:151`) | P1 | 2 | ✅ (amount_capturable_updated=AUTORIZADO, refunded parcial × total, disputa = IGNORAR) | CAP-04, CAP-05 | 489ac82 | backend/src/payment-providers/adapters/stripe.adapter.spec.ts › CAP-08 (3); webhooks.service.spec.ts › evento IGNORAR (ex.: disputa do Stripe, CAP-08) não muda nada |
| CAP-09 | D | Dry-run do Stripe devolve id/QR falsos sem credencial (`stripe.adapter.ts:19-22,57-58`) | P0 | 2 | ✅ (↪ P0-02) | ↪ P0-02 | 489ac82 | ↪ |
| CAP-10 | D | App: `@stripe/stripe-react-native` (versão do Expo SDK 54 via `npx expo install`; tem config plugin → mudança nativa → portão G9) com PaymentSheet/SetupIntent, escolhido conforme CAP-02 | P0 | 2 | ✅ (↪ P0-01; G9: prebuild Android com/sem plugin = diff vazio) | ↪ P0-01 | 67267ab | ↪ |
| CAP-11 | C | **Pix pós-pago não pago:** passageiro que encerra a corrida sem pagar o Pix → pendência registrada, bloqueio de nova solicitação até quitar, regra de reemissão/expiração. Propor RN-079 | P1 | 2 | ✅ (Pix em aberto bloqueia nova corrida com 409 PIX_PENDENTE; reemissão do vencido; pago após cancelamento é devolvido). Propõe RN-079 | D3, P0-07 | 489ac82, c8500fa | backend/src/corridas/corridas.service.spec.ts › CAP-11 — Pix pós-pago de corrida anterior em aberto bloqueia nova solicitação (409 PIX_PENDENTE); payments.service.spec.ts › CAP-11 — reemitir Pix vencido…; CAP-11 — só reemite Pix EXPIRADO e só do próprio passageiro |
| CAP-12 | C | **Confirmação do Pix só por fonte confiável:** adapter cujo webhook não é assinado (Asaas: token estático no header, `asaas.adapter.ts:272-274`; Efí: hmac fixo na query, `efi.adapter.ts:272-274`) confirma via `getStatus` no gateway antes de aprovar (como já se faz no Mercado Pago, `webhooks.service.ts:221-222`); webhook do Mercado Pago ganha tolerância de timestamp (anti-replay) | P0 | 2 | ✅ (Asaas/Efí `webhookAssinado=false` → status só por `getStatus`; Mercado Pago HMAC com janela anti-replay) | D3, P0-07, RN-051 | c8500fa | backend/src/webhooks/webhooks.service.spec.ts › CAP-12 — adapter com webhook NÃO assinado confirma por getStatus antes de aprovar; handleAsaas (token estático) — CAP-12; mercado-pago.adapter.spec.ts › CAP-12 — rejeita assinatura válida com ts fora da janela (replay) |
| CAP-13 | C | **Validação método × contexto no roteador:** `CORRIDA` aceita só `CARTAO_CREDITO`, `CARTAO_DEBITO` e `PIX` (dinheiro e carteira não passam por gateway); `MENSALIDADE` aceita `BOLETO` e `PIX` (se a regra tiver); `BOLETO`/`TRANSFERENCIA` em `CORRIDA` → erro explícito, tanto em `resolveChain` quanto no CRUD de regras (`payment-routing-rules.service.ts`) | P1 | 2 | ✅ (`METODOS_POR_CONTEXTO` no roteador e no upsert da regra) | D2, MEN-01 | 489ac82 | backend/src/payment-providers/payment-router.service.spec.ts › CAP-13 — BOLETO em CORRIDA é recusado explicitamente (D3); CAP-13 — MENSALIDADE aceita BOLETO e PIX, recusa cartão; payment-routing-rules.service.spec.ts › CAP-13 — recusa regra CORRIDA/BOLETO |
| CAP-14 | C | Expiração do Pix em minutos (não por dia) na interface: `CreateChargeParams` só tem `dueDate` (dia); Mercado Pago usa fim do dia (`mercado-pago.adapter.ts:42`), Asaas idem; Stripe/Efí/Pagar.me fixam 3600 s | P0 | 2 | ✅ (`expiraEmMinutos` na interface; `pix_expira_em` no servidor + worker de expiração com consulta antes de expirar) | P0-07 | 489ac82 | backend/src/payment-providers/adapters/mercado-pago.adapter.spec.ts › CAP-06/CAP-14 — envia X-Idempotency-Key e expiração em minutos; payments.service.spec.ts › CAP-12 — antes de expirar consulta o gateway |

### Mensalidade do motorista por boleto (decisão do usuário, 2026-11-01)

| ID | Tipo | Lacuna | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| MEN-01 | C | **Contexto vem do tipo de cobrança:** `processarCobranca` resolve a cadeia sempre com `ContextoNegocio.CORRIDA` (`payments.service.ts:196`), inclusive para boleto → receber o contexto (CORRIDA × MENSALIDADE) de quem cobra | P1 | 2 | ✅ (`processarCobranca(…, contexto)` recebe o contexto de quem cobra) | CAP-13 | 489ac82 | backend/src/payments/payments.service.spec.ts › MEN-01 — POST /payments resolve a cadeia com o contexto CORRIDA e a capacidade do método |
| MEN-02 | C | **Sem fallback de gateway fixo:** sem regra, cai num Asaas Sandbox hardcoded (`payments.service.ts:197-201`) → remover; sem regra = erro explícito "nenhum gateway configurado para <contexto>/<método>" (nunca cobrar por gateway que o tenant não escolheu) | P0 | 2 | ✅ (fallback Asaas Sandbox removido; NenhumGatewayConfiguradoError) | P0-02, RN-049 | 489ac82 | backend/src/payment-providers/payment-router.service.spec.ts › MEN-02 — sem regra, resolverCadeiaObrigatoria lança "nenhum gateway configurado para <contexto>/<método>"; payments.service.spec.ts › MEN-02 — PIX sem regra de roteamento: erro explícito |
| MEN-03 | C | **`billing-plans` gera cobrança pelo motor:** hoje não chama `PaymentsService` em lugar nenhum. Mensalidade do motorista → boleto via roteador (`MENSALIDADE`/`BOLETO`), com vencimento, linha digitável e URL salvos nas colunas `boleto_*` já existentes em `payments` (`payment.entity.ts:82-89`) | P1 | 2 | ✅ (cobrança da parcela pelo roteador MENSALIDADE/BOLETO, boleto_* em payments; e2e ⏸ B-01) | RN-065 | c3106b9 | backend/src/cobrancas-motorista/cobrancas-motorista.service.spec.ts › MEN-03 / MEN-08 (6) |
| MEN-04 | C | **Baixa da mensalidade só por webhook assinado** (ou consulta ao gateway, CAP-12), atualizando o status do plano (`DiariaStatus.ATRASADA`, `SubscriptionStatus.INADIMPLENTE` já existem) — e é esse status que RN-065 usa para liberar 100% ao motorista | P1 | 2 | ✅ (baixa só pelo efeito do webhook assinado/consulta; ATRASADA/INADIMPLENTE/volta a ATIVO) | CAP-12, RN-065 | c3106b9 | backend/src/cobrancas-motorista/cobrancas-motorista.service.spec.ts › MEN-04 — baixa só pelo webhook assinado / consulta ao gateway (6) |
| MEN-05 | C | **App do motorista:** tela/aba da mensalidade com linha digitável copiável e link do boleto (padrão visual do app; ScreenHeader + LOGO_SAFE_TOP) | P1 | 2 | ✅ (seção da mensalidade na tela Meu Plano e Pagamentos: linha digitável copiável e link) | MEN-03, MEN-10 | 57a850e, ad112a0 | mobile/src/modules/driver/plano/plano.service.test.ts › MEN-10 (4) |

**Boleto parcelado da mensalidade** (regra já existente no wizard): nos planos `MONTHLY_SUBSCRIPTION` e `HYBRID` a mensalidade pode ser paga em boleto parcelado conforme `DriverBillingPlan.paymentConfig` (gravado por `frontend/src/modules/franquias/pages/Cadastro.tsx:908-950`: `meios`, `maxParcelas`, `creditoMaxParcelas`, `creditoJurosMotorista`, `boletoMaxParcelas` 1–4, `boletoRepasseCustos`).

| ID | Tipo | Lacuna | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| MEN-06 | C | **Separar meio de parcelamento:** `DriverSubscription.paymentMethod` (`A_VISTA`/`DEBITO`/`CREDITO`/`PARCELADO`, `driver-subscription.entity.ts:12-38`) não diz o meio do parcelado → meio (`BOLETO`/`PIX`/`CREDITO`/`DEBITO`) separado do nº de parcelas; migration reversível nova (sem editar migration antiga) com conversão dos registros existentes | P1 | 2 | ✅ (migration 1700000204000; G7 ⏸ — Docker indisponível nesta sessão) | MEN-07 | 8f44ece | backend/src/billing-plans/assinatura-mensalidade.spec.ts › MEN-06 (3) |
| MEN-07 | C | **Validar parcelamento no servidor:** `createSubscription` (`billing-plans.service.ts:280-315`) aceita `installments` 1–4 sem consultar o plano → meio precisa estar em `paymentConfig.meios`; `installments ≤ boletoMaxParcelas` (boleto) ou `≤ creditoMaxParcelas` (crédito); planos `COMMISSION`/`DAILY_FEE` não parcelam | P1 | 2 | ✅ | MEN-06 | 3a347b5 | backend/src/billing-plans/assinatura-mensalidade.spec.ts › MEN-07 (7) |
| MEN-08 | C | **Um boleto por parcela pelo roteador** (`MENSALIDADE`/`BOLETO`), vencimentos escalonados, valor da parcela calculado no servidor; com `boletoRepasseCustos=true`, custo do boleto do gateway somado à parcela (valor do servidor/config, nunca do cliente). Baixa de cada parcela só por webhook assinado (ou consulta ao gateway, CAP-12); parcela vencida → `ATRASADA`; regra de `INADIMPLENTE` no plano (propor RN) | P1 | 2 | ✅ (parcelas no servidor, custo do boleto do gateway, INADIMPLENTE após 5 dias — RN-080; migration 1700000205000, G7 ⏸) | MEN-03, MEN-04, CAP-12 | c3106b9 | backend/src/billing-plans/assinatura-mensalidade.spec.ts › MEN-08 (6); cobrancas-motorista.service.spec.ts › MEN-03 / MEN-08 |
| MEN-09 | C | **Wizard `OPERACOES_FINANCEIRAS`** (`Cadastro.tsx:52-59`): falta o combo "Mensalidade — Boleto" e existe "Corrida — Boleto", que contraria D3 (corrida não aceita boleto) → adicionar mensalidade-boleto e remover corrida-boleto (alinhado a CAP-13) | P1 | 2 | ✅ (wizard + tela de Roteamento só oferecem métodos válidos no contexto) | CAP-13 | d377486 | backend/src/payment-providers/payment-routing-rules.service.spec.ts › CAP-13 — recusa regra CORRIDA/BOLETO (o painel não tem runner de teste; tsc do painel 0 erro) |
| MEN-10 | C | **App do motorista: parcelas** — lista com status, vencimento, linha digitável copiável e link do boleto de cada parcela | P1 | 2 | ✅ | MEN-05, MEN-08 | 57a850e, ad112a0 | mobile/src/modules/driver/plano/plano.service.test.ts › MEN-10 (4) |
| MEN-11 | C | **Tela única "Meu Plano e Pagamentos" no app do motorista** (pedido do usuário em 2026-11-05; item do menu lateral do motorista). Uma tela, com abas ou seções, que reúne: (a) **trocar a modalidade** (assinatura, diária, híbrido, comissão). Regra do usuário (2026-11-05): **quem define as modalidades é a franquia** — ela ativa e configura no painel quais modalidades oferece; no autocadastro o motorista escolhe entre elas (fluxo que já existe, `OperationalModalityScreen`); nesta tela ele pode trocar depois. Aparecem **só as modalidades que a franquia ativou e configurou**, automaticamente, sem novo build do app (valor, meios e parcelas vindos do servidor), e a troca é gravada no servidor (`motorista.billingPlanId`, validada contra o tenant). Conferir: hoje `listBillingModalities` devolve todas as `driver_billing_plans` do tenant e o wizard cria uma linha por modalidade — se não houver como distinguir modalidade desativada, criar o flag de ativação (independente de `active`, que marca o plano principal) e aplicar o mesmo filtro no autocadastro e nesta tela; (b) **boletos em aberto** da mensalidade, com status, vencimento, linha digitável copiável e link do boleto, incluindo cada parcela (MEN-05/MEN-10); (c) **faturas do cartão** da mensalidade paga no crédito (status, valor, vencimento, parcela x/n); (d) **Pix da diária** com QR Code e copia-e-cola, status ao vivo e liberação automática (DIA-01); (e) **histórico** de boletos/faturas/diárias pagos. O CTA "Pagar diária via Pix" do DIA-02 passa a abrir esta tela (hoje leva à Carteira). **Visual: segue exatamente o padrão do app, com o background padrão das telas (ScreenHeader + LOGO_SAFE_TOP, sem header opaco cobrindo a logo), igual às telas existentes do motorista.** Sem valor, meio ou gateway hardcoded: sem configuração no painel, estado vazio explicativo | P1 | 2 | ✅ (a modalidades + troca no servidor; b boletos; c cartão ⏸ sem cartão do motorista; d Pix da diária; e histórico). Sem flag de modalidade desativada — ver AN-12 | MEN-05, MEN-08, MEN-10, DIA-01, DIA-02, TELA-41 | 747f186, ad112a0 | backend/src/cobrancas-motorista/cobrancas-motorista.service.spec.ts › MEN-11 (4); mobile/src/modules/driver/plano/plano.service.test.ts › MEN-11 |

**Diária por Pix com liberação automática** (regra do usuário): motorista no plano `DAILY_FEE` paga a diária por Pix; com `paymentConfig.liberacaoAutomatica=true` (gravado pelo wizard, `Cadastro.tsx:928`) o sistema confirma o Pix e libera o motorista para receber corridas no mesmo instante. Hoje a diária é só registro manual (`billing-plans.service.ts:319-321`) e `liberacaoAutomatica` não é lido por nenhum código do backend.

| ID | Tipo | Lacuna | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| DIA-01 | C | **Cobrança Pix da diária pelo roteador:** app do motorista gera a cobrança Pix da diária do dia (valor = `plan.value` do servidor; contexto `MENSALIDADE`/`PIX` ou novo `DIARIA` no enum `ContextoNegocio` — coluna varchar, sem migration de enum), QR/copia-e-cola no app; webhook assinado (ou consulta, CAP-12) → `DriverDailyPayment` PAGA (idempotente pelo `UNIQUE (driver_id, reference_date)` da migration `1700000016000`); com `liberacaoAutomatica=true` emite evento WS ao app do motorista ("diária confirmada, você está liberado") sem ação humana; com `false` fica aguardando aprovação manual no painel (fluxo atual) | P1 | 2 | ✅ (Pix da diária pelo roteador, liberação automática por WS; e2e ⏸ B-01) | DIA-02, CAP-12, RN-065 | 57a850e, ad112a0 | backend/src/cobrancas-motorista/cobrancas-motorista.service.spec.ts › DIA-01 (7); mobile/src/modules/driver/plano/plano.service.test.ts › DIA-01 (2) |
| DIA-02 | C | **Despacho exige diária paga:** hoje o motor de despacho não verifica diária (sem ocorrência em `b/dispatch`/`b/corridas`). Motorista em plano `DAILY_FEE` só fica online e elegível com `DriverDailyPayment` PAGA para a data de hoje (fuso do tenant); senão o app bloqueia "ficar online" com CTA "Pagar diária via Pix" **e o servidor recusa** (online e elegibilidade). Teste: sem diária paga → não recebe oferta; webhook Pix chega → passa a receber | P1 | 4 | ✅ (servidor: online + despacho; CTA do app leva à Carteira — a tela de cobrança Pix da diária é do DIA-01, Etapa 2) | DIA-01, P0-16, COMP-F4-01 | ce98194, 1e6271e | backend/test/e2e/etapa4-despacho-pg.e2e-spec.ts › DIA-02 (2, Postgres real: sem diária → fora; PENDENTE não libera; PAGA libera; ontem não vale); backend/src/dispatch/dispatch.service.spec.ts › DIA-02 (2); backend/src/motoristas/motoristas.service.spec.ts › setOnlineStatus › DIA-02 (2); mobile/src/modules/driver/home/onlineToggleErro.test.ts (3) |

## Lacunas por adapter (fora do primeiro adapter completo)

Registradas por capacidade; cada uma fica ⏸ até o usuário pedir aquele gateway. Enquanto isso o adapter declara a capacidade como ausente (CAP-01) e o roteador faz fallback ou recusa.

| ID | Tipo | Adapter — capacidade ausente | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| GAP-01 | C | **Asaas** — cartão sem tokenização client-side com chave pública (só `access_token` secreto; via PCI-segura seria o checkout hospedado `/v3/checkouts`); pré-autorização/captura não implementadas; webhook não assinado (CAP-12) | P2 | 2 | ⏸ lacuna de capacidade (declarada ausente em `capacidades()`; roteador pula/recusa) | B-02 |  | backend/src/payment-providers/adapters/asaas.adapter.spec.ts › GAP-01 / CAP-01 |
| GAP-02 | C | **Efí** — cartão (exige SDK Efí client-side); pré-autorização; devolução Pix parcial; webhook não assinado (CAP-12); exige certificado mTLS | P2 | 2 | ⏸ lacuna de capacidade | — |  | backend/src/payment-providers/metodos-corrida.service.spec.ts › só o Stripe tem cartão pelo SDK + pré-autorização; GAP-01..05 declaram ausente |
| GAP-03 | C | **Mercado Pago** — cartão (exige Card Payment Brick/SDK client-side); pré-autorização (`capture=false`); idempotência | P2 | 2 | ⏸ lacuna de capacidade (Pix dele é o recomendado — CAP-12/CAP-14 cobrem o Pix) | D3 |  | backend/src/payment-providers/adapters/mercado-pago.adapter.spec.ts › CAP-01 — declara Pix assinado e cartão ausente (GAP-03) |
| GAP-04 | C | **Pagar.me** — cartão (tokenização com chave pública `tokenizecard.js`); pré-autorização (`auth_only`) | P2 | 2 | ⏸ lacuna de capacidade | — |  | backend/src/payment-providers/metodos-corrida.service.spec.ts › GAP-01..05 declaram ausente |
| GAP-05 | C | **PagBank** — cartão (encriptação com chave pública); pré-autorização; idempotency key aleatória (CAP-06) | P2 | 2 | ⏸ lacuna de capacidade | — |  | backend/src/payment-providers/metodos-corrida.service.spec.ts › GAP-01..05 declaram ausente |
| GAP-06 | C | **Stripe Pix** — implementado (`stripe.adapter.ts:37-63`), mas depende de conta Stripe Brasil com Pix habilitado; validar com as chaves de teste antes de usar como gateway Pix | P2 | 2 | ⏸ conta/chaves (B-01) | D3 | | |

---

## Linhas 🟡/❌ das tabelas por fase (108)

Rastreabilidade linha a linha da auditoria (seção 2). Linha totalmente coberta por outro item = D.

### Fase 0 — Acesso e pré-requisitos (8 🟡 + 3 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F0-01 | D | Login e-mail/senha (🟡): tratar MFA/troca de senha | P0 | 1 | ✅ (↪ P0-15) | ↪ P0-15 | f32e7b9 | ↪ |
| F0-02 | D | OTP de telefone (❌) | P1 | 1 | ✅ (↪ RN-038) | ↪ RN-038 | 17a40fc | ↪ |
| F0-03 | D | Alternar passageiro ↔ motorista (❌) | P2 | 1 | ✅ (↪ RN-075) | ↪ RN-075 | 0999ebd | ↪ |
| F0-04 | C | Autocadastro do motorista (🟡): além da CNH (RN-039) — coluna `origem`, fotos em base64 no JSON → storage, fotos do veículo | P1 | 1 | ✅ (documentos do motorista em storage → AN-06) | RN-039, TELA-40 | e122e4c | backend/src/driver-registration/driver-registration.service.spec.ts › F0-04 (5); backend/src/motoristas/motoristas.service.spec.ts › F0-04; backend/test/e2e/etapa1-acesso.e2e-spec.ts › origem/fotos do veículo |
| F0-05 | D | Status "pendente de aprovação" (🟡): motorista não ATIVO entra no modo operacional; 403 engolido | P0 | 1 | ✅ (↪ P0-16) | ↪ P0-16 | f33531f | ↪ |
| F0-06 | C | Fallback de tenant no cadastro (🟡): remover "tenant ATIVO mais antigo" (pode ser a Holding) (`useTenantId.ts:33`, `driver-registration.service.ts:83`) | P1 | 1 | ✅ | P1-12 | a921f62 | backend/src/driver-registration/driver-registration.controller.spec.ts › F0-06 (3); backend/src/driver-registration/driver-registration.service.spec.ts › F0-06; mobile/src/modules/driver-registration/hooks/useTenantId.test.ts; backend/test/e2e/etapa1-acesso.e2e-spec.ts › F0-06 |
| F0-07 | D | Bloqueio de tenant sem prontidão (🟡): checklist raso, create imediato não checa `tenant.status`, sem 409 | P1 | 1 | ✅ (↪ RN-036) | ↪ RN-036 | 41abc4f | ↪ |
| F0-08 | D | App trata franquia indisponível (🟡): mensagem crua | P1 | 1 | ✅ (↪ TELA-09/10) | ↪ TELA-09, TELA-10 | c849a02 | ↪ |
| F0-09 | D | Localização em segundo plano (❌) | P0 | 5 | ✅ (↪ P0-17) | ↪ P0-17 | c610d7b | |
| F0-10 | C | Termos do passageiro (🟡): texto fixo no app, versão `'1.0'` fixa, sem reaceite | P1 | 1 | ✅ | RN-040 | 7fdca06 | backend/src/passenger-registration/passenger-registration.service.spec.ts › RN-040 (3) |
| F0-11 | D | Termos do motorista (🟡): LGPD não gravado no autocadastro | P0 | 1 | ✅ (↪ P0-23) | ↪ P0-23 | d3054f3 | ↪ |

### Fase 1 — Solicitação (2 🟡 + 2 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F1-01 | D | Paradas intermediárias (🟡 quebrado) | P0 | 3 | ✅ | ↪ P0-14 | ↪ | ↪ |
| F1-02 | D | Ajuste do embarque, pin arrastável (❌) | P1 | 3 | ✅ | ↪ TELA-12 | ↪ | ↪ |
| F1-03 | D | Agendamento, app (❌) | P1 | 3 | ✅ | ↪ RN-078 | ↪ | ↪ |
| F1-04 | D | Agendamento, backend (🟡): liberar PASSENGER, `allowsScheduling`, antecedência | P1 | 3 | ✅ | ↪ RN-078 | ↪ | ↪ |

### Fase 2 — Cálculo e cotação (8 🟡 + 3 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F2-01 | D | Rota usada no preço (🟡): haversine a 30 km/h → `MapsService.getRoute` | P0 | 3 | ✅ | ↪ P0-12 | ↪ | ↪ |
| F2-02 | D | Bandeirada/km/min/mínimo (🟡): `includedDistanceKm`/`includedTimeMinutes` ignorados | P2 | 3 | ✅ (franquia de km/min no motor, junto com RN-044) | ↪ F2-12 | ↪ RN-044 | ↪ RN-044 |
| F2-03 | D | Tarifa por categoria (🟡): uma `PricingRule` ativa iguala todas as categorias | P1 | 3 | ✅ | ↪ RN-044 | ↪ | ↪ |
| F2-04 | D | Tarifa dinâmica (🟡) — parte multiplicador da cerca | P1 | 3 | ✅ | ↪ RN-044 | ↪ | ↪ |
| F2-05 | C | Tarifa dinâmica (🟡): regra geográfica fora da estimativa (`svc:2959`) | P1 | 3 | ✅ | P1-16 | 06d4aec | backend/src/corridas/corridas.service.spec.ts › estimarCorrida — dinâmica geográfica (F2-05) (1) |
| F2-06 | C | Tela de categorias (🟡): não filtra `serviceType` (DELIVERY/SCHEDULED aparecem) | P1 | 3 | ✅ | P1-16, RN-077, P2-08 | a1bdcf2 | backend/src/service-categories/service-categories.controller.spec.ts › F2-06 — filtro serviceType do fluxo de corrida (2) |
| F2-07 | C | ETA por categoria (🟡): mostra duração da viagem, não chegada do motorista | P1 | 3 | ✅ | P1-15, B-07 | a223eee | backend/src/dispatch/dispatch.service.spec.ts › motoristaMaisProximoPorCategoria (F2-07) (3); corridas/cotacao/cotacao.controller.spec.ts › F2-07 (2); corridas/cotacao/rota-estimativa.service.spec.ts › etaChegadaMotorista (F2-07) (2); mobile/src/modules/passenger/rides/categoryEstimates.test.ts › F2-07 (1) |
| F2-08 | C | Nenhuma categoria disponível (🟡): erro de estimativa ignorado (`RideRequestScreen.tsx:277,320`) | P1 | 3 | ✅ | P1-16 | efa1bfd | mobile/src/modules/passenger/rides/categoryEstimates.test.ts › F2-08 — erro de estimativa por categoria visível (1); estimateError.test.ts › P0-13 (4) (parte :277) |
| F2-09 | D | Cotação com ID e validade (❌) | P0 | 3 | ✅ | ↪ P0-12 | ↪ | ↪ |
| F2-10 | D | Fora da cobertura, backend (🟡) | P0 | 3 | ✅ | ↪ P0-13 | ↪ | ↪ |
| F2-11 | D | Fora da cobertura, app (❌) | P0 | 3 | ✅ | ↪ P0-13 | ↪ | ↪ |
| F2-12 | C | Capacidade, pet e bagagem (❌) + franquia de km/min incluída + dinâmica por demanda | P2 | 3 | ✅ | RN-077, P2-05, DOC-02 | 3fd1b78 (demanda); capacidade/pet/bagagem ↪ RN-077; franquia km/min ↪ RN-044 | backend/src/dynamic-fares/dynamic-fares.service.spec.ts › F2-12 dinâmica por demanda (5) |

### Fase 3 — Aceite e pagamento (11 🟡 + 6 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F3-01 | C | Confirmar categoria e valor (🟡): total com cupom calculado no app → usar o total do servidor/quote | P1 | 3 | ✅ | P0-12 | 1b9a0f8 | mobile/src/modules/passenger/rides/rideQuote.test.ts › F3-01 — total com cupom vem do servidor (3) |
| F3-02 | C | Seleção da forma de pagamento (🟡): cartão habilitado sem cartão; escolher qual cartão; cobrança usa sempre o principal (`pay:256`) | P1 | 2 | ✅ (cartão escolhido vai na cobrança; método só se disponível) | P1-10, TELA-16 | 489ac82, 7e92c24 | backend/src/corridas/corridas.service.spec.ts › F3-02 — o cartão escolhido no app vai para a cobrança; F3-02 — cartão escolhido que não é do passageiro é recusado; mobile ridePayment.service.test.ts › TELA-16 / F3-02 |
| F3-03 | D | Métodos configurados por franquia (❌) | P1 | 2 | ✅ (↪ RN-045) | ↪ RN-045 | 489ac82 | ↪ |
| F3-04 | C | Cadastro/gestão de cartões, interface (🟡): listar, excluir e definir principal sobre o cartão salvo pelo provider resolvido (CAP-03) | P0 | 2 | ✅ (listar/excluir/principal sobre o cartão salvo pelo provider resolvido; cadastro pelo SDK) | P0-01 | 489ac82, 67267ab | backend/src/passenger-payment-methods/passenger-payment-methods.service.spec.ts › cartão pelo Motor de Roteamento (P0-01 / CAP-03); mobile/src/modules/passenger/payments/cadastroCartao.test.ts |
| F3-05 | D | Cartão usado na cobrança (🟡): coerência crédito × débito | P1 | 2 | ✅ (↪ F3-02) | ↪ F3-02 | 489ac82 | ↪ |
| F3-06 | D | Tokenização PCI (❌) | P0 | 2 | ✅ (↪ P0-01) | ↪ P0-01 | 67267ab | ↪ |
| F3-07 | D | Cartão: pré-autorização e captura (❌) | P0 | 6 | ✅ | ↪ P0-11 | 94fe2f4 | ↪ P0-11 |
| F3-08 | D | Pix: expiração (❌) | P0 | 2 | ✅ (↪ P0-07) | ↪ P0-07 | 489ac82 | ↪ |
| F3-09 | D | Recusa cancela a corrida (🟡 quebrado) | P0 | 2 | ✅ (↪ P0-04) | ↪ P0-04 | 489ac82 | ↪ |
| F3-10 | D | Pagamento confirmado antes do despacho (🟡) | P0 | 2 | ✅ (↪ P0-06) | ↪ P0-06 | 489ac82 | ↪ |
| F3-11 | D | Tela de falha ou recusa (🟡) | P1 | 2 | ✅ (↪ TELA-20) | ↪ TELA-20 | 4aeea6c | ↪ |
| F3-12 | C | Timeout (🟡): `AbortSignal`/timeout nas chamadas ao gateway (`asaas.adapter.ts:26-30`) | P1 | 2 | ✅ (`fetchGateway` com `AbortSignal.timeout(20s)` em todos os adapters; timeout = incerto) | P1-11 | 489ac82 | backend/src/payment-providers/adapters/mercado-pago.adapter.spec.ts › F3-12 — timeout/rede vira PagamentoIncertoError (nunca failover) |
| F3-13 | C | Nova tentativa (🟡): retry na mesma corrida (hoje cria outra) | P1 | 2 | ✅ (nova tentativa na MESMA corrida, nova Idempotency-Key) | TELA-20 | 489ac82, 665b7b6, 4aeea6c | backend/src/payments/payments.service.spec.ts › F3-13 — nova tentativa na MESMA corrida…; corridas.service.spec.ts › F3-13 — nova tentativa com Pix a partir de AGUARDANDO_PAGAMENTO… |
| F3-14 | D | Gateway não configurado em produção (❌) | P0 | 2 | ✅ (↪ P0-02) | ↪ P0-02 | 489ac82 | ↪ |
| F3-15 | C | Cupom: validação (🟡): prévia não confere categoria nem limite por usuário (`cupons.service.ts:148-198`) | P1 | 2 | ✅ | — | 02cb044 | backend/src/cupons/cupons.service.spec.ts › F3-15 — cupom de outra categoria…; F3-15 — limite por usuário conferido pelo passageiro do JWT; mobile/src/modules/passenger/services/ride-request.service.test.ts › F3-15 |
| F3-16 | C | Etapa "Pagamento validado" (🟡): fixa em `RideTrackingScreen.tsx:182` → refletir status real | P1 | 2 | ✅ | — | d1a2718 | mobile/src/modules/passenger/payments/ridePayment.service.test.ts › F3-16 — etapa "Pagamento validado" com o status real (2) |
| F3-17 | D | Reprocessamento pelo admin (❌ bug) | P0 | 2 | ✅ (↪ P0-03) | ↪ P0-03 | 489ac82 | ↪ |

### Fase 4 — Busca de motorista (9 🟡 + 2 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F4-01 | C | Cancelar durante a busca (🟡): confirmação, motivo, tratamento de erro | P1 | 4 | ✅ | RN-056 | d00b444 | mobile/src/modules/passenger/rides/cancelamentoBusca.test.ts › F4-01 (3) |
| F4-02 | D | Expansão de raio (🟡): cabe no máximo uma expansão | P0 | 4 | ✅ | ↪ P0-08 | 699a07e | ↪ |
| F4-03 | C | Modos VIP, Favorito e Específico inexistentes; sem oferta sequencial — implementar ou retirar da doc (decisão registrada) | P2 | 4 | ✅ decisão registrada (doc/BUSINESS_RULES.md §32; DOC-03 na Etapa 8) | DOC-03 | 9e1a6be | backend/src/dispatch/dispatch.service.spec.ts › F4-03: ESPECIFICO … cai em PROXIMIDADE; FAVORITO: … fallback configurado |
| F4-04 | C | Idempotência do aceite (🟡): retry vira 400 → mesmo motorista recebe sucesso | P1 | 4 | ✅ | P1-01 | a56adb9, 1e6271e | backend/src/corridas/corridas.service.spec.ts › aceitar › F4-04 (3 casos); backend/test/e2e/etapa4-despacho-pg.e2e-spec.ts › F4-04 (Postgres real) |
| F4-05 | D | Sem motorista: aviso ao passageiro (🟡) | P0 | 4 | ✅ | ↪ P0-22 | cd40324 | ↪ |
| F4-06 | D | Pix/aprovação operacional dentro da janela (❌ bug) | P0 | 4 | ✅ | ↪ P0-08 | 699a07e | ↪ |
| F4-07 | D | Online e offline (🟡): estado do servidor; despacho ignorar OFFLINE | P0 | 1 | ✅ lado app/servidor (↪ P0-16); filtro OFFLINE no despacho = COMP-F4-01 (Etapa 4) | ↪ P0-16 (+ COMP-F4-01 no despacho) | f33531f | ↪ |
| F4-08 | D | Oferta em segundo plano (🟡) | P0 | 5 | ✅ (↪ P0-17) | ↪ P0-17 | c610d7b | |
| F4-09 | D | Recusa/timeout passa ao próximo (🟡) | P1 | 4 | ✅ | ↪ P1-02 | aa4f278 | ↪ |
| F4-10 | D | Motorista ocupado não aceita outra (❌) | P1 | 4 | ✅ | ↪ RN-054 | a56adb9 | ↪ |
| F4-11 | C | Card da oferta: mostrar o nome da categoria (🟡) | P1 | 4 | ✅ | — | 8a4075c | mobile/src/modules/driver/components/offerCategoria.test.ts › F4-11 (2) |

### Fase 5 — Corrida em andamento (11 🟡 + 11 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F5-01 | C | Dados do motorista (🟡): foto (o DTO traz) e marca do veículo | P1 | 5 | ✅ | — | f6cd53c | `m/modules/passenger/rides/dadosMotorista.test.ts` › F5-01 (2) |
| F5-02 | C | ETA (❌): ETA real via Directions | P1 | 5 | ✅ (rota real depende da chave habilitada — B-07; fallback declarado em fonte) | B-07 | 4d0ce25, 5889b69 | `b/corridas/corrida-ao-vivo.service.spec.ts` › F5-02 (2: embarque pela rota real; parada/destino/no local); `m/modules/passenger/rides/etaCorrida.test.ts` › F5-02 (2) |
| F5-03 | D | Botão "Cheguei" (🟡): validar proximidade | P1 | 5 | ⬜ | ↪ RN-059 | | |
| F5-04 | D | Contador de espera (🟡) | P1 | 5 | ⬜ | ↪ RN-058 | | |
| F5-05 | C | Chat por corrida nos dois sentidos (❌) | P2 | 5 | ✅ (migration 1700000262000) | P2-01, TELA-25 | 7847930a | `b/corridas/corrida-ao-vivo.service.spec.ts` › F5-05 (3: duas partes escrevem + WS, admin/fora do trecho/vazio recusados, lista por tenant); `m/modules/shared/ride-chat/chatCorrida.test.ts` › F5-05 (2) |
| F5-06 | D | PIN de embarque, backend (🟡): exposto ao motorista | P0 | 5 | ✅ (↪ P0-20) | ↪ P0-20 | aa9401e | |
| F5-07 | D | Ligação mascarada (🟡) | P2 | 5 | ⏸ (B-04) | ↪ RN-061 | | |
| F5-08 | C | Navegação até embarque (🟡): navegação até paradas e destino; rota no mapa | P1 | 5 | ✅ | — | 309b93d5 | `m/modules/driver/rides/navegacao.test.ts` › F5-08 (3: alvo por fase, URLs, decodificação da polyline); `b/corridas/corrida-ao-vivo.service.spec.ts` › F5-02 (polyline no ETA) |
| F5-09 | C | Mapa em tela cheia, motorista (🟡): cards ocupam o rodapé (PRD §14.3) | P2 | 5 | ⬜ | — | | |
| F5-10 | C | Rastreamento durante a viagem (🟡): só com app aberto; trajeto real persistido para o preço | P0 | 5 | ✅ | P0-17, P0-10 | c610d7b | `b/tracking/tracking.service.spec.ts` › P0-17 (ping de segundo plano entra na trilha da corrida ao vivo); o uso da trilha no preço é o P0-10 (Etapa 6) |
| F5-11 | D | Retomada ao reabrir, motorista (🟡) | P0 | 5 | ✅ (↪ P0-19) | ↪ P0-19 | ecb0c48 | |
| F5-12 | D | Rastreamento em tempo real WS (❌) | P0 | 5 | ✅ (↪ P0-18) | ↪ P0-18 | e6f7db0 | |
| F5-13 | D | Alterar destino com recálculo (❌) | P2 | 5 | ⬜ | ↪ RN-062 | | |
| F5-14 | D | Mapa em tela cheia, passageiro (❌) | P0 | 5 | ✅ (↪ P0-18) | ↪ P0-18 | e6f7db0 | |
| F5-15 | D | PIN de embarque, app (❌) | P0 | 5 | ✅ (↪ P0-20) | ↪ P0-20 | aa9401e | |
| F5-16 | D | Compartilhar viagem (❌) | P2 | 5 | ⬜ | ↪ P2-03 | | |
| F5-17 | D | Cancelamento pelo passageiro (🟡): motivo e confirmação; motivo sem validação | P1 | 5 | ⬜ | ↪ RN-056, TELA-23 | | |
| F5-18 | D | Taxa de cancelamento por categoria (❌) | P1 | 5 | ⬜ | ↪ RN-055 | | |
| F5-19 | D | Cancelamento pelo motorista (❌) | P1 | 5 | ⬜ | ↪ RN-056, TELA-24 | | |
| F5-20 | D | No-show (🟡) | P1 | 5 | ⬜ | ↪ RN-057 | | |
| F5-21 | D | Retomada ao reabrir, passageiro (❌) | P0 | 5 | ✅ (↪ P0-19) | ↪ P0-19 | ecb0c48 | |
| F5-22 | D | Perda de conexão do socket (❌) | P0 | 5 | ✅ (↪ P0-19) | ↪ P0-19 | ecb0c48 | |

### Fase 6 — Finalização (5 🟡 + 2 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F6-01 | C | Motorista finaliza, app (🟡): 409 do retry = sucesso; recuperar o resumo após reabrir | P1 | 6 | ✅ (409 do retry = sucesso + resumo reabrível; fila offline completa é P1-17/T-03, Etapa 5) | P1-17, TELA-32 | c807cd4 | backend/src/corridas/fechamento/resumo-motorista.spec.ts (3); corridas.service.spec.ts › TELA-32 — resumo reabrível; F6-01 — 409 CORRIDA_JA_FINALIZADA; mobile/.../rideLifecycle.service.test.ts › TELA-32 / F6-01 (4) |
| F6-02 | C | Recálculo do valor final, backend (🟡): espera e pedágio digitados (`svc:2087-2090`) validados no servidor | P0 | 6 | ✅ | P0-09, P0-10, RN-058 | 28b914c | backend/src/corridas/corridas.service.spec.ts › P0-10 / T-05 — valor final pelo trajeto real (7); corridas/fechamento/fechamento.spec.ts (15); cotacao.service.spec.ts › P0-10 (2); mobile/src/modules/driver/services/rideLifecycle.service.test.ts › P0-10 / F6-03 (2) |
| F6-03 | D | Recálculo do valor final, app (❌) | P0 | 6 | ✅ | ↪ P0-10 | 28b914c | ↪ P0-10 |
| F6-04 | C | Captura e conciliação (🟡): carteira sem retry | P1 | 6 | ✅ | P1-06, P0-11 | 967743d, 94fe2f4 | backend/src/wallets/wallets.service.spec.ts › capturarReservaCorrida — F6-04 (4); corridas.service.spec.ts › F6-04 (2) |
| F6-05 | D | Dinheiro: recebimento e troco (❌) | P1 | 6 | ✅ | ↪ RN-064 | 2c21125 | ↪ RN-064 |
| F6-06 | D | Crédito pelo modelo de cobrança (🟡) | P1 | 6 | ✅ | ↪ RN-065 | aed04ed | ↪ RN-065 |
| F6-07 | D | Resumo para o motorista (🟡): linhas não somam; sem cupom e % | P1 | 6 | ✅ | ↪ TELA-32 | c807cd4 | ↪ TELA-32 |

### Fase 7 — Pós-corrida (6 🟡 + 4 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F7-01 | D | Recibo no app (🟡) | P1 | 7 | ✅ (↪ P1-08) | ↪ P1-08 | 9f0a033 | ver P1-08 |
| F7-02 | C | Avaliação do motorista pelo passageiro (🟡): `rating_motorista` nunca gravado | P1 | 7 | ✅ | P1-07 | bd32fa9 | backend/src/ratings/ratings.service.spec.ts › P1-07 › grava corridas.rating_motorista quando o passageiro avalia o motorista |
| F7-03 | C | Tags na avaliação (❌) | P2 | 7 | ✅ | P2-04 | 108f971 (migration 1700000272000) | backend/src/ratings/ratings.service.spec.ts › F7-03 — tags da avaliação (4); mobile/src/modules/shared/ratings/ratingTags.test.ts (4); mobile/src/modules/passenger/services/ratings.service.test.ts › F7-03 |
| F7-04 | D | Gorjeta (❌) | P2 | 7 | ⏸ (↪ RN-067) | ↪ RN-067 | 4bd824a | ver RN-067 |
| F7-05 | C | Avaliação do passageiro pelo motorista (🟡): duas fontes de nota que se sobrescrevem → fonte única | P2 | 7 | ✅ | P2-04 | 5dd6b64, 2b919f7 (migration 1700000271000) | backend/src/ratings/ratings.service.spec.ts › F7-05 — fonte única da nota do passageiro (3); backend/src/corridas/corridas.controller.spec.ts › F7-05 |
| F7-06 | D | Avaliação obrigatória ou pulável (🟡) | P1 | 7 | ✅ (↪ RN-076) | ↪ RN-076 | 343e566 | ver RN-076 |
| F7-07 | D | Recibo por e-mail (❌) | P1 | 7 | ✅ (↪ P1-08) | ↪ P1-08 | 9f0a033 | ver P1-08 |
| F7-08 | C | Relatar problema (🟡): motorista vincula a corrida; categoria com escopo de tenant | P1 | 7 | ✅ | TELA-38, T-01 | 0320da9 (categoria por tenant: 609ed42/T-01) | backend/src/support/support.service.spec.ts › F7-08 — reclamação do motorista ligada à corrida (3) |
| F7-09 | C | Objeto esquecido (🟡): taxa de devolução; consulta paginada | P2 | 7 | ✅ | — | 3da6825 | backend/src/support/support.service.spec.ts › F7-09 — taxa de devolução e consulta paginada (6) + F7-09: listLostItemsForDriver() pagina com EXISTS (1); mobile/src/modules/shared/lost-found/lostFound.utils.test.ts (3) |
| F7-10 | D | Contestação de valor (❌) | P1 | 7 | ✅ (↪ P1-09) | ↪ P1-09 | cecddc8 | ver P1-09 |

### Fase 8 — Telas de apoio (4 🟡 + 1 ❌)

| ID | Tipo | Etapa (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| F8-01 | D | Notificações (🟡 bug ID) | P0 | 7 | ✅ (↪ P0-21) | ↪ P0-21 | 9a5d347 | ver P0-21 |
| F8-02 | D | Documentos e vencimentos (🟡) | P1 | 7 | ✅ (↪ RN-071) | ↪ RN-071 | aec2440 | ver RN-071 |
| F8-03 | C | Status da conta (🟡): rótulo "Documentos: Aprovado" vem do status do veículo (`EditProfileScreen.tsx:344`) | P1 | 1 | ✅ | TELA-05 | 7117e84 | mobile/src/modules/driver/account-status/driverAccountStatus.test.ts › F8-03 (5) |
| F8-04 | A | Push em todas as transições (🟡): 7 sem push | P1 | 7 | 🔄 PUSH-05..07 ✅ (Etapa 7); falta PUSH-01..04 (Etapas 2/4/5) | PUSH-01..07 | 2aeb1c0, d3c0dc4, 8474266 | fecha com PUSH-01..04 |
| F8-05 | D | Taxa de aceitação (❌) | P2 | 7 | ✅ (↪ RN-074) | ↪ RN-074 | daa0466 | ver RN-074 |

### Transversais (7 🟡 + 3 ❌)

| ID | Tipo | Item (status auditoria) — o que falta | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| T-01 | C | Escopo DRIVER/PASSENGER pelo JWT (🟡): categorias de suporte e plano de cobrança sem checagem de tenant (`support.service.ts:393,476,523`) | P1 | 1 | ✅ | P2-09, F7-08 | 609ed42 | backend/src/support/support.service.spec.ts › T-01 (3); backend/src/billing-plans/billing-plans.service.spec.ts › T-01; backend/test/e2e/etapa1-acesso.e2e-spec.ts › T-01 |
| T-02 | C | Erros, estado vazio e carregamento (🟡): separar erro de vazio (`driver/wallet/WalletScreen.tsx:132-133`, `RideLifecycleContainer.tsx:122-174`) | P1 | 5 | ✅ | COMP-F8-02 | 2421690b | `m/shared/utils/falhaDeCarga.test.ts` › T-02 (2) |
| T-03 | C | Offline (❌): NetInfo, fila idempotente para chegar/iniciar/finalizar | P1 | 5 | ✅ | P1-17 | d78e1a78 | `m/modules/driver/offline/filaAcoesCorrida.test.ts` › T-03 (4: classificação, sem duplicar, ordem/409/para no sem rede, recusa sai da fila) |
| T-04 | D | Idempotência da criação de corrida (🟡): `Idempotency-Key` | P1 | 2 | ✅ (↪ RN-051) | ↪ RN-051 | 489ac82 | ↪ |
| T-05 | C | Valores nunca do cliente (🟡): distância, duração, pedágio e espera ainda vêm do cliente | P0 | 6 | ✅ | P0-10, F6-02, RN-058 | 28b914c | backend/src/corridas/corridas.service.spec.ts › P0-10 / T-05 — valor final pelo trajeto real (7); corridas/fechamento/fechamento.spec.ts (15); cotacao.service.spec.ts › P0-10 (2); mobile/src/modules/driver/services/rideLifecycle.service.test.ts › P0-10 / F6-03 (2) |
| T-09 | D | Idempotência no gateway (❌): failover sem chave → cobrança dupla | P1 | 2 | ✅ (↪ RN-051) | ↪ RN-051 | 489ac82 | ↪ |
| T-06 | D | Certificate pinning (🟡) | P0 | 1 | ⏸ (↪ P0-24, pins reais B-05) | ↪ P0-24 | b7c2619 | ↪ |
| T-07 | C | Chaves expostas (🟡): restringir `EXPO_PUBLIC_MAPS_API_KEY` por pacote+SHA-1 (console Google — documentar passo, credencial do dono); `allowBackup="true"` revisar | P2 | 1 | ✅ código (allowBackup=false) / ⏸ restrição da chave no console Google (credencial do dono) | P2-09 | b7c2619 | mobile/src/core/security/nativeSecurityConfig.test.ts › T-07 |
| T-08 | D | Webhooks duplicados (🟡): tabela `webhook_events`; despacho condicional | P1 | 2 | ✅ (↪ RN-051) | ↪ RN-051 | c8500fa | ↪ |
| T-10 | D | GPS do motorista em segundo plano (❌) | P0 | 5 | ✅ (↪ P0-17) | ↪ P0-17 | c610d7b | |

## Complementos — linhas ✅ com "o que falta" preenchido

| ID | Tipo | Descrição | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| COMP-F0-01 | C | Detecção de cidade por GPS no onboarding (PRD) | P2 | 1 | ✅ | P2-07, DOC-14 | ff2e236 | mobile/src/modules/onboarding/location/cityByGps.test.ts (6) |
| COMP-F0-02 | C | Passageiro nasce ATIVO sem verificação (resolver junto com OTP) | P1 | 1 | ✅ | RN-038 | 17a40fc | backend/src/passenger-registration/passenger-registration.service.spec.ts › RN-038 (2) |
| COMP-F0-03 | D | Tela explicativa antes do pedido de notificações | P1 | 1 | ✅ (↪ TELA-06) | ↪ TELA-06 | 7d9ede8 | ↪ |
| COMP-F1-01 | C | `showsUserLocation={false}` (`HomeMap.tsx:300`) | P2 | 3 | ✅ | — | 76bb5df | mobile/src/modules/passenger/home/userLocation.test.ts › COMP-F1-01 (2) |
| COMP-F1-02 | C | Atalhos Casa/Trabalho na Home | P2 | 3 | ✅ | — | 688fe35 | mobile/src/modules/passenger/home/homeShortcuts.test.ts › COMP-F1-02 (2) |
| COMP-F1-03 | C | Places Autocomplete restrito à área da franquia | P2 | 3 | ✅ | P0-13 | 4911e24 | backend/src/tracking/maps.service.spec.ts › placesAutocomplete — COMP-F1-03 (2); common/geo/geo.util.spec.ts › retanguloDasCercas (COMP-F1-03) (3) |
| COMP-F2-01 | C | Distância exibida e polyline de fontes diferentes | P1 | 3 | ✅ | P0-12 | 86f7fdc | mobile/src/modules/passenger/rides/rideRoute.test.ts › COMP-F2-01 — linha do mapa e distância da mesma fonte (2) |
| COMP-F2-02 | C | `requiresManualApproval`/`allowsIntercity` não aplicados na validação da categoria | P2 | 3 | ✅ | — | f0a17c7 | backend/src/corridas/corridas.service.spec.ts › COMP-F2-02 (4) |
| COMP-F3-01 | D | Pix em dry-run gera QR quebrado | P0 | 2 | ✅ (↪ P0-02) | ↪ P0-02 | 489ac82 | ↪ |
| COMP-F3-02 | D | Dinheiro não valida `aceitaDinheiro` | P1 | 2 | ✅ (↪ RN-045) | ↪ RN-045 | 489ac82 | ↪ |
| COMP-F3-03 | C | Carteira inexistente gera erro engolido na reserva | P1 | 2 | ✅ | — | dc9aca4 | backend/src/corridas/corridas.service.spec.ts › COMP-F3-03 — carteira inexistente não é engolida: recusa clara e a corrida é cancelada |
| COMP-F4-01 | C | Filtro de elegibilidade ignora `online_status` | P0 | 4 | ✅ | P0-16 | 115ebf0 | backend/src/dispatch/dispatch.service.spec.ts › COMP-F4-01 — estado online do servidor (motoristas.online_status) (4) |
| COMP-F4-02 | D | Sem motorista: estorno que falha fica ESTORNADO | P0 | 2 | ✅ (↪ P0-05) | ↪ P0-05 | 489ac82 | ↪ |
| COMP-F4-03 | C | Descoberta da oferta por polling a cada 5 s (sem WS) | P1 | 5 | ✅ | P0-17 | b74dec50 | `b/corridas/corridas.service.spec.ts` › COMP-F4-03 — avisa cada convocado por WS; `m/modules/driver/home/ofertaTempoReal.test.ts` › COMP-F4-03 |
| COMP-F5-01 | C | Botão SOS flutuante (PRD §16) | P2 | 5 | ✅ (botão; a interrupção da viagem é o EST-08) | EST-08 | 0fdbde07 | `m/modules/shared/sos/sosFlutuante.test.ts` › COMP-F5-01 |
| COMP-F8-01 | C | Central de ajuda: chat com o suporte | P2 | 7 | ✅ | — | d49b6c3 | backend/src/support/support.service.spec.ts › COMP-F8-01 — chat com o suporte (5); mobile/src/modules/shared/faq/supportChat.service.test.ts (3) |
| COMP-F8-02 | D | Extrato: erro aparece como vazio | P1 | 5 | ⬜ | ↪ T-02 | | |
| COMP-F8-03 | D | Push de saque | P1 | 7 | ✅ (↪ PUSH-07) | ↪ PUSH-07 | 8474266 | ver PUSH-07 |
| COMP-F8-04 | D | Fotos do veículo | P2 | 7 | ✅ (↪ TELA-40) | ↪ TELA-40 | 868ca85 | ver TELA-40 |

## Divergências doc × código e comentários (Anexo + premissas + §5)

| ID | Tipo | Descrição | Prior. | Etapa | Status | Rel. | Commit | Teste |
|---|---|---|---|---|---|---|---|---|
| DOC-01 | C | Catálogo RN consolidado em `doc/BUSINESS_RULES.md` (RN-001..035 citadas no código, famílias RN-MON e RN-IA, RN-036..078); RN-MON-001/002 documentadas | P1 | 8 | ✅ | todas as RN | d5061ca | n/a (doc) — doc/BUSINESS_RULES.md §38 conferido contra `grep -rhoE "RN-…" backend/src mobile/src frontend/src` (todo RN citado no código está no catálogo); RN-061 §35 e RN-070 §37 novas |
| DOC-02 | C | `BUSINESS_RULES.md`: dinâmica por **Demanda** não existe no código | P2 | 8 | ✅ | F2-12 | f857eb0 | n/a (doc) — §13 conferido contra `b/dynamic-fares/entities` (demanda_minima, geo_escopo, modo_combinacao) |
| DOC-03 | C | `BUSINESS_RULES.md`: modos VIP, Específico e Favorito não existem | P2 | 8 | ✅ | F4-03 | f857eb0 | n/a (doc) — §9/§10 conferidos contra `METODOS_VALIDOS` e `DispatchService` (INTELIGENTE 0,6/0,4; FAVORITO/ESPECIFICO sem fluxo); comportamento coberto por dispatch.service.spec.ts › F4-03 |
| DOC-04 | C | `BUSINESS_RULES.md`: cancelar "em qualquer estado" × bloqueio em EM_ANDAMENTO | P2 | 8 | ✅ | EST-01 | f857eb0 | n/a (doc) — §8; comportamento coberto por `b/corridas/cancelamento-politica.spec.ts` › EST-01 |
| DOC-05 | C | `BUSINESS_RULES.md`: "não pular estados" × aceite | P2 | 8 | ✅ | EST-02 | f857eb0 | n/a (doc) — §8; comportamento coberto por corridas.service.spec.ts › aceitar › EST-02 |
| DOC-06 | C | `FINANCIAL_RULES.md`: Matriz e royalty por corrida — alinhar a D1 | P1 | 8 | ⬜ | D1 | | |
| DOC-07 | C | `FINANCIAL_RULES.md`: cita Boleto e Link de Pagamento; código usa Dinheiro e Carteira | P2 | 8 | ⬜ | — | | |
| DOC-08 | C | `FINANCIAL_RULES.md`: sem comprovante por transação | P2 | 8 | ⬜ | P1-08 | | |
| DOC-09 | C | `mobile/docs/FLOW.md` descreve fluxos mockados | P2 | 8 | ⬜ | — | | |
| DOC-10 | C | `mobile/docs/API.md` cita `/rides/*`, `/drivers/me*`, cadastro multipart | P2 | 8 | ⬜ | DOC-11 | | |
| DOC-11 | C | Código: `m/modules/driver/services/driver.service.ts` referencia rotas inexistentes (remover/corrigir) | P2 | 5 | ✅ | DOC-10 | 4166d626 | `m/modules/driver/services/driver.service.test.ts` › DOC-11 |
| DOC-12 | C | PRD mobile: motorista "não escolhe" modelo de cobrança (no código escolhe) | P2 | 8 | ⬜ | — | | |
| DOC-13 | C | PRD mobile: status "Aprovado" não existe (= ATIVO) | P2 | 8 | ⬜ | — | | |
| DOC-14 | C | PRD mobile: push de aprovação só in-app; cidade por GPS e indicador "fora da área" não implementados (atualizar após Etapas 1, 3, 7) | P2 | 8 | ⬜ | PUSH-05, COMP-F0-01, P0-13 | | |
| DOC-15 | C | `doc/REALTIME_ENGINE.md` e `doc/EVENTS.md`: nomes de eventos divergentes; handlers legados `ride.arrived`, `ride.complete`, `ride.cancel` sem uso | P2 | 8 | ⬜ | P0-18 | | |
| DOC-16 | C | Comentário desatualizado "dados vão direto pro gateway" (`AddCardSheet.tsx:48-52`) | P2 | 8 | ⬜ | P0-01 | | |
| DOC-17 | C | Comentário "Passageiro não tem app" (`svc:3330-3332`) | P2 | 8 | ⬜ | — | | |
| DOC-18 | C | Comentário "sem push" (`useIncomingRideOffer.ts:8-12`) | P2 | 8 | ⬜ | — | | |
| DOC-19 | C | Premissa "RN-027 / 409 `TENANT_NOT_PRODUCTION_READY`" não existe — documentar o equivalente real (RN-036) | P2 | 8 | ✅ | RN-036 | d5061ca | n/a (doc) — §38.1 (RN-027 não existe → RN-036; homologação continua em getActivationReadiness/activate 400) |
| DOC-20 | C | Premissa "RN-001 (modelo de cobrança)" inexistente no doc; código cita RN-MON-001/002 | P2 | 8 | ✅ | DOC-01 | d5061ca | n/a (doc) — §38.1/§38.2 (RN-001 não existe; RN-MON-001/002/004/007 documentadas) |
| DOC-21 | C | D9: documentar arquitetura oficial (TypeORM + `tenant_id` + RLS, dispatch PostGIS/fallback) em `doc/` e corrigir menções a Prisma / schema-per-tenant / Redis SETNX / raio 5→10→15 | P1 | 8 | ⬜ | D9, B-06 | | |
| DOC-22 | C | Novos `FLOW`/`API`/`FINANCIAL`/`REALTIME`/`EVENTS` refletindo o estado pós-Etapas 1–7 | P1 | 8 | ⬜ | — | | |
| DOC-23 | D | Comentário "Nenhum fluxo do passageiro envia paradas" (`create-corrida.dto.ts:6-8`) | P0 | 3 | ✅ | ↪ P0-14 | ↪ | ↪ |

---

## Achados novos

Problemas encontrados durante o programa e fora do escopo do item em curso. Formato: ID, data, etapa que achou, descrição, evidência, etapa sugerida.

| ID | Data | Achado por | Descrição | Evidência | Etapa sugerida | Status |
|---|---|---|---|---|---|---|
| AN-01 | 2026-11-01 | Etapa 0 | Teste instável sob carga: `rate-limit-rotas-sensiveis.spec.ts` › "PATCH /auth/change-password aceita 5 trocas…" estoura o timeout de 5 s na suíte completa; passa isolado (15/15 em 31 s) | Log de portões, L0 | 9 (ou quem tocar auth) | ⬜ |
| AN-02 | 2026-11-01 | Etapa 0 | Mobile já tinha drift `expo-asset@12.0.13` (esperado `~12.0.14`) em `npx expo install --check` — pré-existente, não causado pela infra de teste | `npx expo install --check` | 5 (antes de build nativo) | ⬜ |
| AN-03 | 2026-11-01 | Etapa 0 | Mobile sem ESLint configurado (nem script `lint`) — portão do mobile usa só `tsc` + jest | `mobile/package.json` | 9 (decidir) | ⬜ |
| AN-04 | 2026-11-01 | Etapa 0 | `npm run lint` do backend: 19 warnings pré-existentes (imports não usados), 0 erros | Log de portões, L0 | — (baseline) | ⬜ |
| AN-05 | 2026-11-01 | Etapa 0 | `mobile/android/` é mantido à mão e o prebuild do Android é pulado (comentários em `app.config.js`; memória do projeto "EAS Build: prebuild/.easignore"). `npx expo prebuild --clean` dentro de `mobile/` **destruiria** customizações nativas (sons em `res/raw`, `network_security_config.xml`, regras de backup do SecureStore). Ver procedimento seguro no portão | `app.config.js:9-12,28-36` | todos | ⬜ |
| AN-06 | 2026-11-01 | Etapa 1 | Documentos do motorista (`driver_documents.arquivo_base64`) continuam em base64 na coluna; a selfie e as fotos do veículo do autocadastro já passam pelo `StorageService` (F0-04). Migrar documentos exige colunas url/storage_key e ajustar a análise no painel (motoristas) | `b/motoristas/entities/driver-document.entity.ts:30` | 7 (ou 9) | ⬜ |
| AN-07 | 2026-11-01 | Etapa 1 | Painel sem tela para a Matriz publicar nova versão dos termos (RN-040): a API existe (`GET/POST /legal-terms`, MASTER_ROLES), a publicação hoje é por API | `b/legal-terms/legal-terms.controller.ts` | 8 | ⬜ |
| AN-08 | 2026-11-01 | Etapa 1 | Ambiente local (Docker, NODE_ENV=production) não envia SMS: sem provedor o OTP responde 503 e com `SMS_PROVIDER=log` o código não vai ao log em produção — cadastro pelo app no stack local exige provedor real (B-03) ou rodar o backend fora do Docker (NODE_ENV=development, código no log). **B-03 (2026-11-02):** com o canal WhatsApp, o stack local envia de verdade assim que houver instância WhatsApp conectada no painel (franquia ou Matriz); sem ela continua 503 `OTP_CHANNEL_NOT_CONFIGURED` em produção (o código **nunca** vai ao log com NODE_ENV=production — por desenho); fora do Docker (development) o código vai ao log marcado `(WHATSAPP)` | `b/phone-verification/canal/otp-canal.service.ts` | 1 (B-03) | ⏸ (depende de instância conectada) |
| AN-09 | 2026-11-02 | B-03 | Wizard de franquia não tem os campos do template de autenticação da Meta (`WHATSAPP_META_PHONE_NUMBER_ID`, `WHATSAPP_OTP_TEMPLATE*`) — franquia com Meta Cloud API própria cai no WhatsApp da Matriz para o OTP (escopo incompleto nunca é misturado). Só a tela da Matriz (Plataforma & Integrações → WhatsApp) tem os campos | `frontend/src/modules/franquias/pages/Cadastro.tsx:971-977` | 8 | ⬜ |
| AN-10 | 2026-11-02 | B-03 | Jest do mobile não acha testes quando o repositório está sob um diretório com ponto (`.claude/worktrees/...`): o glob do `testMatch` (`src/**/*.test.ts?(x)`) não casa segmentos com ponto. Na worktree o G6 rodou com config temporária usando `testRegex` (mesmo conjunto de testes); na raiz do repo não afeta | `mobile/package.json` (`jest.testMatch`) | 9 | ⬜ |
| AN-11 | 2026-11-04 | Etapa 4 | Banco de dev compartilhado: o índice `idx_tracking_earth_gist` existia sem migration registrada (sobra da 1ª tentativa da Etapa 4, worktree `fix/etapa-4-dispatch`, migration 1700000204100 nunca mergeada). A 1700000241000 (`CREATE INDEX IF NOT EXISTS`) passou a ser dona dele; o `down` o remove. Também: no banco compartilhado, `migration:revert` desfaz a ÚLTIMA executada (por id) — se outro agente aplicar migration depois da etapa, o revert do G7 desfaria a dele | `SELECT … FROM pg_indexes WHERE tablename='tracking_locations'`; `node_modules/typeorm/migration/MigrationExecutor.js` (`getLatestExecutedMigration`) | orquestrador (rodar G7 de cada etapa em sequência) | ⬜ |
| AN-12 | 2026-11-05 | Etapa 2 | MEN-11 pede esconder modalidade desativada pela franquia, mas não existe UI no painel para desativar uma modalidade depois do wizard (o wizard só cria as escolhidas; `active` marca o plano principal). Sem UI, um flag novo ficaria inerte — não foi criado. A tela do motorista e o autocadastro listam as `driver_billing_plans` do tenant | `driver-registration.service.ts:191-210`, `cobrancas-motorista.service.ts` (`meuPlano`) | painel (Franquias/Financeiro) | ⬜ |
| AN-13 | 2026-11-05 | Etapa 2 | Plano `HYBRID`: o wizard grava `value` = "valor mensal" (`Cadastro.tsx` `hibridoValorMensal`), mas o DIA-02 (Etapa 4) e `registrarDiaria` tratam o fixo do híbrido como diária. O DIA-01 seguiu a convenção do backend (Pix da diária = `plan.value` também no HYBRID) e a mensalidade do HYBRID (MEN-08) usa o mesmo `value` — decidir se o híbrido é diária ou mensalidade e alinhar DIA-02/DIA-01/MEN-08 | `diaria-elegibilidade.service.ts`, `Cadastro.tsx:938-948` | decisão de produto + Etapa 4 | ⬜ |
| AN-15 | 2026-11-05 | Etapa 6 (DEC-01) | D1 — dependências de `ROYALTY_RIDE_SPLIT`/`percentualMatriz` varridas antes da remoção: **leitores que continuam funcionando só com histórico** (nenhuma corrida nova gera o lançamento): `WalletsService.resumoMatriz` (receitaPlataforma) e `somaRoyaltyRideSplit`, `RoyaltiesSchedulerService` (abatimento do royalty mensal), `ControladoriaAggregationService.dreMatriz` + rollup (linha "Fatia da plataforma por corrida"), `liquidacao.service.ts:75` (soma ROYALTY), harnesses `scripts/audit/*` (chaos7, f1f2f3, f2-concurrency, fase4-conservacao, controladoria gate4/motor — esperam a fatia da Matriz e precisam ser revistos se reexecutados). **Ponto para decisão do dono:** o royalty contratual MENSAL (`FranchiseeRoyalty`, % sobre o faturamento bruto da franquia) continua existindo — D1 fala em "mensalidade/taxas fixas"; confirmar se o royalty percentual mensal permanece ou vira taxa fixa | `wallets.service.ts`, `royalties-scheduler.service.ts`, `controladoria-aggregation.service.ts:255-320,529`, `liquidacao.service.ts:75` | decisão de produto + Etapa 8 (DOC-06) | ⬜ |
| AN-16 | 2026-11-05 | Etapa 6 | Cupom: a estimativa/cotação aplica o desconto inteiro (`estimarCorrida`), mas o fechamento capa o desconto na comissão da franquia (regra certificada "motorista nunca paga o cupom"). Com desconto maior que a comissão (ex.: Diária/Assinatura, comissão 0) o valor final fica acima do cotado e o cartão recebe complemento (P0-11). Decidir: a franquia absorve o desconto inteiro (comissão negativa) ou a estimativa passa a mostrar o desconto já capado | `corridas.service.ts` (`estimarCorrida` × `finalizar`) | decisão de produto | ⬜ |
| AN-17 | 2026-11-05 | Etapa 6 | G7 (migrations 1700000290000–294000) e o e2e `test/e2e/etapa6-fechamento-pg.e2e-spec.ts` (concorrência 5× do finalizar, falha no meio da transação via trigger no `settlement_outbox`, conservação motorista + franquia) **não rodaram**: regra da rodada — não usar o Postgres do Docker compartilhado. Rodar no portão de integração (`npm run migration:docker -- run/revert/run` e `npm run test:e2e -- -t "Etapa 6"`) | sessão de 2026-11-05 | orquestrador | ⬜ |
| AN-18 | 2026-11-05 | Etapa 6 | RN-065 vale para a comissão da corrida-base; o split HERDADO dos serviços personalizados (`resolveSplitHerdadoServico`) ainda usa a modalidade sem conferir pagamento em dia (Diária/Assinatura → 100% motorista mesmo atrasado). Valor pequeno; alinhar se o produto quiser a mesma regra | `billing-plans.service.ts` (`resolveSplitHerdadoServico`) | Etapa 6 (2ª rodada) / produto | ⬜ |
| AN-19 | 2026-11-05 | Etapa 6 | Merge com a Etapa 5 (paralela): a Etapa 6 reescreveu o miolo de `CorridasService.finalizar()` (cálculo só-leitura + transação única) e trocou o DTO de `PATCH /corridas/:id/finalizar` (distância/duração/espera opcionais e ignorados). Se a Etapa 5 mexer em `finalizar`, destino alterado ou trilha (`tracking_locations`), conferir no merge que a medição continua lendo `tracking_locations.ride_id` e que a troca de destino recalcula a rota do fallback | `corridas.service.ts` (`finalizar`, `medirTrajetoFechamento`) | orquestrador (merge E5 × E6) | ⬜ |
| AN-14 | 2026-11-05 | Etapa 2 | Docker Desktop não subiu nesta sessão (`docker daemon did not become ready`): G7 (migrations 1700000204000/205000) e G8 (e2e) não rodaram; validar `migration:docker run → revert → run` antes do merge | sessão de 2026-11-05 | orquestrador | ⬜ |
| AN-51 | 2026-11-03 | Etapa 5 | Full-screen intent da oferta (P0-17/RN-072) não tem API no `expo-notifications`: hoje a oferta em segundo plano toca como notificação MAX repetida (heads-up + tela bloqueada). Tela cheia sobre o bloqueio exige módulo nativo (`USE_FULL_SCREEN_INTENT` + `setFullScreenIntent`) — numeração AN-5x para não colidir com outras etapas em paralelo | `m/modules/driver/services/gpsSegundoPlano.ts` | 9 (nativo) | ⬜ |
| AN-52 | 2026-11-05 | Etapa 5 | Taxa de cancelamento/no-show (RN-055/RN-057) é cobrada só do saldo da carteira do passageiro (`debitarSaldoInterno`, sem saldo negativo). Corrida paga com cartão/Pix: a reserva/pré-autorização é liberada e a taxa fica registrada como devida (`taxa_cancelamento` > `taxa_cancelamento_cobrada`). Capturar a taxa no cartão pelo Motor de Roteamento (D2) precisa de uma captura parcial no `IPaymentProvider` — fica para a etapa de pagamentos/fechamento | `b/corridas/corridas.service.ts` › cobrarTaxaCancelamento | 2/6 | ⬜ |

---

## Log de portões de qualidade

### Comandos exatos do portão

Rodar na raiz do repositório (`C:\Users\Usuario\TechDriver-Master`), Git Bash.

| # | Verificação | Comando | Critério |
|---|---|---|---|
| G1 | Typecheck backend | `cd backend && npx tsc --noEmit -p tsconfig.json` | 0 erros (baseline 0) |
| G2 | Lint backend | `cd backend && npm run lint` | 0 erros; warnings ≤ 19 (baseline), sem warning novo em arquivo tocado |
| G3 | Jest backend completo | `cd backend && node_modules/.bin/jest --config jest.config.ts --silent` (**nunca** `npx jest` da raiz; nunca junto com e2e/carga) | Tudo verde, exceto a flaky AN-01 — se ela falhar, rodar isolada: `node_modules/.bin/jest --config jest.config.ts src/common/guards/rate-limit-rotas-sensiveis.spec.ts` |
| G4 | Build backend | `cd backend && npm run build` | ok |
| G5 | Typecheck mobile | `cd mobile && npx tsc --noEmit` | 0 erros (baseline 0) |
| G6 | Testes mobile | `cd mobile && npx jest` (preset `jest-expo`, arquivos `src/**/*.test.ts(x)`) | Tudo verde |
| G7 | Migrations sobem e descem | `cd backend && npm run migration:docker -- show` → `npm run migration:docker -- run` → `npm run migration:docker -- revert` → `npm run migration:docker -- run` (script `scripts/db/migracao-docker.sh`: ts-node no host contra o Postgres direto `127.0.0.1:5434` com o papel migrator lido do container, sem imprimir segredo). **Só reverter a migration que a própria etapa criou** — nunca uma anterior (ex.: `UserAvatar1700000191000` apaga dados) | `run` aplica, `revert` desfaz a da etapa, `run` reaplica, `show` com tudo `[X]` |
| G8 | E2E contra a stack real | `cd backend && npm run test:e2e` (= `sh test/e2e/run-e2e.sh`; ver `backend/test/e2e/README.md`). O container roda o `dist/` da imagem → antes: `docker compose up -d --build backend` | Tudo verde |
| G9 | Nativo (só se houve mudança nativa) | **Não** rodar `npx expo prebuild --clean` em `mobile/` (AN-05). Procedimento seguro: copiar `mobile/` (sem `node_modules`, `android/build`) para o scratchpad, rodar lá `npx expo prebuild --platform android --clean --no-install` e `--platform ios --no-install`, comparar o `android/` gerado com o versionado (`git diff --no-index`) e portar à mão só o que a mudança exige (permissões, services, meta-data). Depois `cd mobile && node scripts/check-android-resources.js` e `npx expo install --check` | Config válida nos dois prebuilds temporários; nenhum arquivo nativo versionado apagado; diff explicado no commit |
| G10 | PROGRESSO.md | Status, commit e teste de cada item da etapa preenchidos; contagem recalculada | — |

Script de contagem (recalcula a tabela "Contagem"):

```bash
node docs/auditoria/contar-progresso.mjs
```

### L0 — Linha de base (Etapa 0, 2026-11-01, main @ 05cde75)

| Verificação | Resultado |
|---|---|
| G1 tsc backend | **0 erros** (exit 0) |
| G2 lint backend | **0 erros, 19 warnings** (todos `no-unused-vars`, pré-existentes) |
| G3 jest backend | **244 suítes / 3575 testes — 243 suítes e 3574 testes passando, 1 falha** (`rate-limit-rotas-sensiveis.spec.ts` › "PATCH /auth/change-password aceita 5 trocas de senha por minuto e devolve 429 na 6ª" — timeout de 5 s sob carga; **passa isolada, 15/15**). Tempo: 500 s |
| G4 build backend | não rodado na L0 (tsc limpo); primeira etapa registra |
| G5 tsc mobile | **0 erros** (exit 0) |
| G6 jest mobile | Infra criada nesta etapa: `jest@~29.7.0`, `jest-expo@~54.0.18`, `@types/jest@29.5.14` (devDependencies, versões do Expo SDK 54 via `npx expo install`; lockfile só **adicionou** 254 pacotes, 0 versões existentes alteradas). Fumaça `src/shared/utils/utils.smoke.test.ts`: **1 suíte / 1 teste passando** |
| Lint mobile | não existe (AN-03) |
| G7 migrations | 193 arquivos, 193 aplicadas; `npm run migration:docker -- show` todas `[X]`; `-- run` → "No migrations are pending". Revert não exercitado na L0 (a última migration apaga dados) |
| G8 e2e | Infra criada: `backend/test/e2e/` (`jest-e2e.config.ts`, `helpers/api.ts`, `run-e2e.sh`, `smoke.e2e-spec.ts`). **1 suíte / 3 testes passando** (`/health/live` 200, `/auth/me` sem token 401, `/auth/me` com JWT mintado de MASTER_ADMIN real 200) |
| `npx expo install --check` | drift pré-existente `expo-asset` (AN-02) |
| PostGIS | **indisponível** (B-06) |

### Registro por etapa

| Etapa | Data | Branch / merge | G1 | G2 | G3 | G4 | G5 | G6 | G7 | G8 | G9 | Observações |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 2026-11-01 | main | 0 err | 0 err/19 warn | 3574/3575 (AN-01) | — | 0 err | 1/1 | ok (show/run) | 3/3 | n/a | linha de base |
| 1 | 2026-11-01 | fix/etapa-1-acesso-seguranca → main (merge --no-ff) | 0 err | 0 err/19 warn | **3673/3673** (248 suítes; AN-01 passou na suíte completa) | ok | 0 err | **66/66** (13 suítes) | 4 migrations (192000–195000): run → revert ×4 → run, show 197 [X] | **22/22** (2 suítes; 19 novos da Etapa 1) | prebuild Android temporário ok (allowBackup=false); iOS não roda em Windows; check-android-resources ok; expo install --check só AN-02 | 20/21 C ✅, P0-24 ⏸ parcial (pins B-05); RN-038 adapter SMS real ⏸ B-03; T-07 console Google ⏸; AN-06..08 |
| 3 | 2026-11-05 | fix/etapa-3-precificacao-r2 (worktree; main aeee300 mergeada na branch; **sem merge na main/push**, aguardando o orquestrador) | 0 err | 0 err/19 warn | **3953/3953** (262 suítes, `--maxWorkers=2`) | ok | 0 err | **156/156** (36 suítes) | não rodado | não rodado | n/a | Fecha a Etapa 3: P0-12/13/14, RN-041..044, RN-077, RN-078 (backend+app), TELA-12..15, F2-05..08, F2-12 (dinâmica por demanda), F3-01, COMP-F1-01..03, COMP-F2-01/02, P2-08; RN-042 só a parte do fechamento fica para a Etapa 6 (P0-10). G7 (migrations 1700000230000–233000) e G8 (e2e) não rodados nesta rodada: Postgres do Docker compartilhado com outro agente em paralelo — rodar no portão de integração. Sem mudança nativa (G9 n/a). Lint do painel nos arquivos tocados: 0 erros (warnings pré-existentes). |
| 4 | 2026-11-05 | fix/etapa-4-dispatch-v2 (sem merge/push — aguardando o orquestrador) | 0 err | 0 err/19 warn | **3722/3722** (249 suítes, `--maxWorkers=2`) | ok | 0 err | **81/81** (17 suítes) | ok — 1700000240000/241000/242000 run, revert só da 242000, run, `show` [X] | parcial: `test/e2e/etapa4-despacho-pg.e2e-spec.ts` **7/7** (Postgres real, CorridasService real); e2e via API não rodado — exigiria rebuild do `techdriver_backend` compartilhado com outras etapas | n/a (sem mudança nativa) | painel `tsc` 0 err (status AGUARDANDO_PAGAMENTO nos mapas); PostGIS ⏸ B-06 (fallback cube+earthdistance ativo); AN-11 (era AN-09 na branch; renumerado no merge) |
| 7 | 2026-11-05 | fix/etapa-7-pos-corrida (worktree; **sem merge**, aguardando o orquestrador) | 0 err | 0 err/19 warn | **3783/3783** (251 suítes, `--maxWorkers=2`) | não rodado | 0 err | **98/98** (23 suítes; na worktree sob `.claude/` o jest do mobile precisa de `--testMatch="**/src/**/*.test.ts?(x)"` — o glob padrão ignora diretório com ponto) | não rodado: banco compartilhado com worktrees paralelas (migrations 1700000272000–275000 pendentes; aplicar/reverter só na hora do merge) | não rodado | n/a (sem mudança nativa) | C da etapa ✅, exceto RN-067 ⏸ parcial (gorjeta Pix/cartão depende de CAP-01/03/04/08 + B-01); RN-070/F8-04 aguardam PUSH-01..04 de outras etapas |
| 2 | 2026-11-05 | fix/etapa-2-pagamentos-wt (worktree; main aeee300 mergeada em 8bf0853; **sem merge/push**, aguardando o orquestrador) | 0 err | 0 err/17 warn (nenhum novo em arquivo tocado) | **3977/3977** (256 suítes, `--maxWorkers=2`) | ok | 0 err | **140/140** (31 suítes; config `testRegex` por causa do AN-10) | ⏸ AN-14 (Docker indisponível) — 1700000200000–205000 | ⏸ AN-14 / B-01 | Stripe RN 0.50.3 + plugin: prebuild Android com × sem plugin = diff vazio, nada portado; iOS não versionado (CNG, prebuild iOS não roda no Windows); `check-android-resources` ok; `expo install --check` só o drift `expo-asset` (AN-02) | e2e reais (cartão aprovado/recusado, Pix pago/expirado, estorno, webhook duplicado, retry com a mesma chave, boleto baixado por webhook) ⏸ B-01 (chaves de teste) |
