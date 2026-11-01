# Auditoria completa — Fluxo de mobilidade urbana (app mobile TechDriver)

- **Data:** 2026-11-01
- **Escopo:** app único passageiro/motorista (`mobile/src`, React Native + Expo) e backend relacionado (`backend/src`, NestJS)
- **Tipo:** somente leitura. Nenhum arquivo de código foi alterado.
- **Método:** 5 agentes especialistas em paralelo, cada um com um bloco de fases:
  - Fases 0 e 8
  - Fases 1 e 2
  - Fase 3
  - Fases 4 e 5
  - Fases 6 e 7, mais as verificações transversais

  Cada item foi classificado com evidência `arquivo:linha`. Abreviações usadas nas tabelas:

  | Abreviação | Caminho |
  |---|---|
  | `m/` | `mobile/src/` |
  | `b/` | `backend/src/` |
  | `svc` | `backend/src/corridas/corridas.service.ts` |
  | `ctl` | `backend/src/corridas/corridas.controller.ts` |
  | `disp` | `backend/src/dispatch/dispatch.service.ts` |
  | `pay` | `backend/src/payments/payments.service.ts` |

## Premissas do pedido corrigidas pelo código

Quando código e documentação divergem, vale o código.

| Premissa do pedido | O que o código faz |
|---|---|
| Prisma | **TypeORM** (`b/database/typeorm.config.ts`) |
| PostgreSQL schema-per-tenant | **Coluna `tenant_id`** em cada tabela, mais RLS no banco |
| Dispatch com PostGIS `ST_DWithin` | **Haversine em JS** por motorista (`disp:476-485`; `b/common/geo/geo.util.ts:7` "Sem PostGIS") |
| Lock por Redis `SETNX` | **UPDATE condicional no Postgres** (`svc:1765-1776`). Redis só para filas BullMQ |
| Raio 5→10→15 km | Padrão de **3 km, +1 km a cada 10 s, até 10 km** (`disp:39-53`). Proximidade: 2 km → 8 km |
| Modos leilão / mais próximo / híbrido | Mapeados como `OFERTA_ABERTA`, `PROXIMIDADE` e `INTELIGENTE` (0,6 distância + 0,4 nota). Há também `FILA_ROTATIVA` (`disp:262-313`) |
| RN-027 / 409 `TENANT_NOT_PRODUCTION_READY` | **Não existe.** O equivalente é `getActivationReadiness` + `activate()`, que retorna 400 (`b/tenants/tenants.service.ts:271-306`), mais o filtro de status ATIVO em `/public/franchise-locations` |
| RN-001 (modelo de cobrança) | **Não existe no `doc/BUSINESS_RULES.md`.** O código cita RN-MON-001/002, que não estão documentadas |

---

## 1. Resumo executivo

### Cobertura por fase

Cálculo: ✅ vale 1, 🟡 vale 0,5 e ❌ vale 0.

| Fase | Itens | ✅ | 🟡 | ❌ | Cobertura |
|---|---:|---:|---:|---:|---:|
| 0 — Acesso e pré-requisitos | 18 | 7 | 8 | 3 | **61%** |
| 1 — Solicitação | 10 | 6 | 2 | 2 | **70%** |
| 2 — Cálculo e cotação | 17 | 6 | 8 | 3 | **59%** |
| 3 — Aceite e pagamento | 25 | 8 | 11 | 6 | **54%** |
| 4 — Busca de motorista (dispatch) | 18 | 7 | 9 | 2 | **64%** |
| 5 — Corrida em andamento | 23 | 1 | 11 | 11 | **28%** |
| 6 — Finalização | 9 | 2 | 5 | 2 | **50%** |
| 7 — Pós-corrida | 10 | 0 | 6 | 4 | **30%** |
| 8 — Telas de apoio | 17 | 12 | 4 | 1 | **82%** |
| Transversais | 15 | 5 | 7 | 3 | **57%** |
| **Total** | **162** | **54** | **71** | **37** | **55%** |

**Leitura geral.** Ponta a ponta, o fluxo já é real e não usa mock: estimativa, criação, despacho, oferta, aceite, ciclo de status, finalização, carteira e avaliação. Nenhuma tela do escopo está mockada. A cobrança é sempre recalculada no backend.

As lacunas se concentram em três frentes:

1. **Dinheiro:** cartão, Pix, estorno e valor final.
2. **Tempo real:** rastreamento do passageiro, operação em segundo plano e retomada ao reabrir o app.
3. **Fluxos de exceção:** recusa, sem motorista, cancelamento e no-show.

O app **não está pronto para go-live comercial**. Há **24 itens P0**.

### Top 10 lacunas críticas

| # | Lacuna | Fase | Evidência |
|---|---|---|---|
| 1 | **PCI:** número do cartão e CVV trafegam pelo backend próprio (`POST /passengers/me/cards`) antes de chegar ao gateway | 3 | `b/passenger-payment-methods/dto/tokenize-card.dto.ts:8-16`; `m/modules/passenger/payments/AddCardSheet.tsx:72-93` |
| 2 | **Cartão aprovado sem cobrança real** quando não há gateway ou chave (cai em sandbox ou dry-run); `reprocess()` marca APROVADO sem chamar o gateway | 3/6 | `pay:263-267,286-287,561-562` |
| 3 | **Recusa real do cartão não cancela a corrida.** O erro 4xx do Asaas vira `Error` genérico; a corrida fica SOLICITADA e o app segue para "Procurando", com "Pagamento validado" | 3 | `svc:1270-1281`; `b/payment-providers/adapters/asaas.adapter.ts:31-34` |
| 4 | **Valor final calculado sobre estimativa.** O motorista envia a distância em linha reta e o tempo estimado do aceite; a estimativa é haversine a 30 km/h; não há `quote_id`; cartão e Pix cobram a estimativa sem ajuste no gateway | 2/6 | `m/modules/driver/rides/RideLifecycleContainer.tsx:192-193`; `svc:63-64,2901-2905,2939-2944`; `pay:346-354` |
| 5 | **Janela de busca contada desde `created_at`.** Pix pago depois de 15 s cancela a corrida no primeiro tick; com o padrão de 15 s, a expansão de raio fica inviável | 4 | `svc:1394-1405,1660-1667,1753,3021` |
| 6 | **Pix sem expiração no servidor.** O cancelamento automático do app nunca dispara (estado React desatualizado) e o passageiro fica preso com 409. Pix pago depois do cancelamento não é devolvido | 3 | `m/.../ConfirmPaymentScreen.tsx:122`; `b/webhooks/webhooks.service.ts:48-52` |
| 7 | **Motorista sem GPS e sem alerta em segundo plano.** Só `whenInUse`, sem foreground service; o push de oferta toca uma vez | 0/4/T | `mobile/app.config.js:73-75`; `m/modules/driver/services/driverLocation.service.ts:5-8` |
| 8 | **Passageiro não vê o motorista em tempo real** (mapa decorativo, WS não ligado) e **não há retomada da corrida ativa** ao reabrir o app nos dois perfis | 5 | `m/modules/passenger/rides/RideActiveScreen.tsx:23-41`; `b/events/events.gateway.ts:232-269`; `RideTrackingScreen.tsx:94-97` |
| 9 | **Acesso quebrado.** Login não trata MFA (quem ativa 2FA fica trancado fora); motorista PENDENTE, REPROVADO ou BLOQUEADO entra no modo operacional; `isOnline` começa `true` | 0 | `m/core/auth/auth.service.ts:51-53`; `b/auth/auth.service.ts:136-177`; `m/store/app.store.ts:50`; `m/modules/driver/home/HomeScreen.tsx:590-595` |
| 10 | **Integridade financeira no fechamento.** A trava FINALIZADA roda fora da transação (corrida sem valor e sem repasse em caso de erro); estorno que falhou fica gravado como ESTORNADO; `aceitar()` não exige pagamento aprovado | 6/3/4 | `svc:2004-2010` × `svc:2221-2247`; `pay:412-418`; `svc:1719-1723` |

**Outros P0 de correção rápida:**
- Corrida com parada falha por divergência de contrato (`address` × `endereco`).
- Notificações de corrida do passageiro gravadas com o ID errado.
- Consentimento LGPD do motorista do app não é gravado.
- PIN de embarque inviável e exposto ao motorista.
- Certificate pinning com valores provisórios.

---

## 2. Tabela por fase

### FASE 0 — Acesso e pré-requisitos

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Onboarding (Splash → Boas-vindas → Localização → Perfil) | P/M | ✅ | `m/navigation/OnboardingNavigator.tsx:13-18`; `m/modules/onboarding/location/CountryScreen.tsx:84-85` | Detecção de cidade por GPS (PRD) |
| Cadastro do passageiro (wizard de 7 etapas) | P | ✅ | `m/navigation/AuthNavigator.tsx:25-31`; `b/passenger-registration/passenger-registration.service.ts:86` | Nasce ATIVO, sem verificação |
| Cadastro do motorista (wizard de 10 etapas) | M | ✅ | `m/navigation/AuthNavigator.tsx:34-44`; `b/driver-registration/driver-registration.controller.ts:76` | — |
| Login com e-mail e senha + recuperar senha | P/M | 🟡 | `m/core/auth/auth.service.ts:45-56`; `m/modules/auth/login/LoginScreen.tsx:188-198` | Tratar `mfaRequired`, `mfaSetupRequired` e `passwordChangeRequired` (`b/auth/auth.service.ts:136-177`). Hoje grava `undefined` como token |
| Login biométrico | P/M | ✅ | `m/modules/auth/biometric/BiometricGateScreen.tsx`; `m/core/auth/auth.service.ts:127-160` | — |
| Verificação de telefone por OTP | P/M | ❌ | Só existe OTP de **troca** de telefone, enviado por e-mail (`m/core/api/endpoints.ts:42-51`) | Tela, endpoint e provedor de SMS no cadastro |
| Alternar passageiro ↔ motorista | P/M | ❌ | Papel fixo por usuário (`m/navigation/AppNavigator.tsx:68-71`); `devHomeRole` só em `__DEV__` (`:48-53`) | Modelo de conta com dois papéis + troca de contexto |
| Autocadastro do motorista (selfie, veículo, documentos, banco, contrato, modalidade) | M/B | 🟡 | `m/navigation/routes.ts:325-335`; `b/driver-registration/driver-registration.service.ts:205,255,298,349,361,388` | CNH (número, categoria, validade) não é coletada, mas `assertDriverEligibility` exige (`b/motoristas/motoristas.service.ts:435-440`). Sem coluna `origem`; fotos em base64 no JSON; sem fotos do veículo |
| Status "pendente de aprovação" | M | 🟡 | `m/modules/driver-registration/screens/RegistrationSuccessScreen.tsx:73-76` | **Sem bloqueio por status:** o motorista não ATIVO cai na Home com o botão Online; o 403 é engolido (`m/modules/driver/home/HomeScreen.tsx:590-595`) |
| Fallback de tenant no cadastro | P/M | 🟡 | `m/modules/driver-registration/hooks/useTenantId.ts:33`; `b/driver-registration/driver-registration.service.ts:83` | Usa o tenant ATIVO mais antigo, que pode ser a Holding. Remover |
| Bloqueio de tenant sem prontidão (o pedido cita "RN-027") | B | 🟡 | `b/tenants/tenants.service.ts:271-306` (400); `b/public-locations/public-locations.service.ts:24-26` | Checklist raso. Criação de corrida imediata não verifica `tenant.status` (`svc:1021+`). Sem código 409 padronizado |
| App trata franquia indisponível | M | 🟡 | `LoginScreen.tsx:198` (mensagem crua); `m/store/app.store.ts:81` | Tela "serviço indisponível" com troca de cidade |
| Permissão de localização em primeiro plano | P/M | ✅ | `m/modules/passenger/home/HomeMap.tsx:204`; `m/modules/driver/services/driverLocation.service.ts:17-22` | — |
| Permissão de localização em segundo plano | M | ❌ | `mobile/app.config.js:73-75`; `mobile/android/app/src/main/AndroidManifest.xml:2-12` | TaskManager, foreground service, `ACCESS_BACKGROUND_LOCATION`, `UIBackgroundModes: location` |
| Permissão de notificações | P/M | ✅ | `m/modules/shared/notifications/usePushNotifications.ts:77-95` | Tela explicativa antes do pedido |
| Permissão de câmera e galeria | P/M | ✅ | `m/modules/driver-registration/hooks/useImagePicker.ts:25,41`; `mobile/app.config.js:110-115` | — |
| Termos e consentimento LGPD do passageiro | P/B | 🟡 | `m/modules/passenger-registration/screens/TermsScreen.tsx:162-189`; `b/passenger-registration/passenger-registration.service.ts:183-194` | Texto fixo no app; versão `'1.0'` fixa; sem novo aceite ao mudar a versão |
| Termos e consentimento LGPD do motorista | M/B | 🟡 | `m/modules/driver-registration/screens/ContractScreen.tsx:122-129` | **Consentimento LGPD não é gravado** no autocadastro (`recordConsent` só existe no cadastro pelo admin, `b/motoristas/motoristas.service.ts:341`) |

### FASE 1 — Solicitação (passageiro)

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Home com mapa | P | ✅ | `m/modules/passenger/home/HomeScreen.tsx:332`; `HomeMap.tsx:291-303` | — |
| Localização atual (GPS + reverse geocode) | P/B | ✅ | `HomeMap.tsx:199-222`; `b/tracking/tracking.controller.ts:56-62` | `showsUserLocation={false}` (`HomeMap.tsx:300`) |
| Campo "Para onde?" | P | ✅ | `HomeScreen.tsx:409-425` | Atalhos Casa/Trabalho na Home |
| Places Autocomplete | P/B | ✅ | `m/modules/passenger/rides/RideRequestScreen.tsx:250-261`; `b/tracking/maps.service.ts:196-206` | Não restringe a busca à área da franquia |
| Favoritos (Casa/Trabalho/Outro) | P/B | ✅ | `RideRequestScreen.tsx:545-563`; `b/passenger-favorites/passenger-favorites.service.ts:10-11,37` | — |
| Destinos recentes | P/B | ✅ | `RideRequestScreen.tsx:564-580`; `b/passageiros/passenger-profile.controller.ts:51` | — |
| Paradas intermediárias | P/B | 🟡 **quebrado** | App envia `address` (`ConfirmPaymentScreen.tsx:148`); DTO exige `endereco` (`b/corridas/dto/create-corrida.dto.ts:9-21`); `forbidNonWhitelisted` (`b/main.ts:206-207`) | Corrigir o contrato. Validar no backend o máximo de 3 paradas. Incluir as paradas na polyline |
| Ajuste do embarque (pin arrastável) | P | ❌ | Não há `draggable`/`onDragEnd` em `m/` | Tela com pin + reverse geocode |
| Agendamento de corrida | P | ❌ | Não há rota em `m/navigation/routes.ts:46-77` | Telas de agendar e de agendadas |
| Agendamento de corrida | B | 🟡 | `b/corridas/corridas-agendadas.controller.ts:16,21,40` (só admin) | Liberar PASSENGER; validar `allowsScheduling` e antecedência |

### FASE 2 — Cálculo e cotação

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Rota (distância e tempo) usada no preço | B | 🟡 | `svc:2939-2944` (haversine), `svc:63-64` (30 km/h) | Usar `MapsService.getRoute` (`b/tracking/maps.service.ts:69-99`) no preço |
| Rota desenhada no mapa | P/B | ✅ | `RideRequestScreen.tsx:334-344`; `b/tracking/tracking.controller.ts:184-199` | A distância exibida e a polyline vêm de fontes diferentes |
| Motor único de tarifa | B | ✅ | `b/pricing-engine/category-pricing.engine.ts:71-156` | — |
| Bandeirada, km, minuto e mínimo | B | 🟡 | `category-pricing.engine.ts:111-120` | `includedDistanceKm`/`includedTimeMinutes` são ignorados |
| Tarifa por categoria | B | 🟡 | `category-pricing.engine.ts:100,108-110` | Uma `PricingRule` ativa iguala o preço de todas as categorias do tenant |
| Tarifa dinâmica | B | 🟡 | `b/dynamic-fares/dynamic-fares.service.ts:342-440` | Regra geográfica fora da estimativa (`svc:2959`); sem dinâmica por demanda; `Geofence.multiplicadorTarifa` não é usado |
| Taxas (pedágio, espera, serviços, cupom) | B | ✅ | `category-pricing.engine.ts:125-130`; `svc:2966-2979` | — |
| Cálculo no backend | B | ✅ | `POST /corridas/estimar` (`ctl:469-489` → `svc:2924-2995`) | — |
| Criação recalcula o valor (não confia no app) | B | ✅ | `create-corrida.dto.ts` sem campo de valor; `svc:1292-1310` | — |
| Cotação com ID e validade | B | ❌ | `svc:2989-2994` sem ID; `corrida.entity.ts:159` | `quote_id` + TTL + preço travado |
| Tela com todas as categorias ativas | P | 🟡 | `RideRequestScreen.tsx:716-750`; `ride-request.service.ts:60-63` | Não filtra `serviceType` (DELIVERY/SCHEDULED aparecem). Faz N chamadas `/estimar` (limite de 60/min) |
| ETA por categoria | P | 🟡 | `RideRequestScreen.tsx:740` (mostra a duração da viagem) | ETA de chegada do motorista |
| Capacidade, pet e bagagem | B/P | ❌ | `b/service-categories/entities/service-category.entity.ts:21-121` | Campos na categoria + exibição |
| Nenhuma categoria disponível | P | 🟡 | `RideRequestScreen.tsx:718-719` | Erro de estimativa ignorado em silêncio (`:277,320`) |
| Fora da área de cobertura | B | 🟡 | `b/geofences/geofence-rules.service.ts:207-243` (opcional, só na criação) | Validar "dentro da cidade/cerca da franquia" já no `/estimar` |
| Fora da área de cobertura | P | ❌ | — | Estado "serviço indisponível nesta região" |
| Categoria validada (tenant e ativa) | B | ✅ | `svc:1054-1065,2949-2956` | `requiresManualApproval`/`allowsIntercity` não aplicados |

### FASE 3 — Aceite e pagamento

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Confirmar categoria e valor | P | 🟡 | `RideRequestScreen.tsx:264-281,440-473`; `ConfirmPaymentScreen.tsx:186-188` | Total com cupom calculado no app; sem cotação travada |
| Categoria validada | B | ✅ | `svc:1056-1065` | — |
| Seleção da forma de pagamento | P | 🟡 | `ConfirmPaymentScreen.tsx:73-79` | Cartão habilitado sem cartão cadastrado; não dá para escolher qual cartão |
| Métodos configurados por franquia | B/P | ❌ | `b/tenants/entities/tenant.entity.ts:114-115` (só lido no onboarding) | Validar `enabledPaymentMethods` e `aceitaDinheiro` em `svc` create |
| Cadastro e gestão de cartões (interface) | P | 🟡 | `m/modules/passenger/payments/AddCardSheet.tsx`; `PaymentsScreen.tsx` | Listar, excluir e definir principal funcionam; falta a tokenização segura (linha abaixo) |
| Tokenização no gateway (PCI) | P/B | ❌ | `tokenize-card.dto.ts:8-16` (`number`, `ccv`); `asaas.adapter.ts:125-160` | Tokenizar no aparelho (SDK ou chave pública) e mandar só o token |
| Pix: QR Code e copia-e-cola | P/B | ✅ | `pay:194-244`; `ConfirmPaymentScreen.tsx:156-162,279-291` | Em dry-run o QR sai quebrado |
| Pix: webhook de confirmação | B | ✅ | `b/webhooks/webhooks.service.ts:122-136,256-262` → `svc:1494-1499` | — |
| Pix: polling no app | P | ✅ | `ConfirmPaymentScreen.tsx:102-117` | — |
| Pix: expiração | P/B | ❌ | Só um timer no app (`ConfirmPaymentScreen.tsx:118-123`, com bug na `:122`); nada no backend | `pixExpiraEm` + job de expiração |
| Cartão: pré-autorização e captura | B | ❌ | `pay:246-300`; `b/payment-providers/interfaces/payment-provider.interface.ts:95-115` | `authorize`/`capture` ou política de diferença |
| Cartão usado na cobrança | B | 🟡 | `pay:256` (sempre o principal) | Coerência entre crédito e débito |
| Recusa cancela a corrida | B | 🟡 **quebrado** | `svc:1248-1251,1270-1281` | Recusa 4xx vira `Error` e a corrida fica parada |
| Gateway não configurado em produção | B | ❌ | `pay:263-267,286-287` | Proibir dry-run e sandbox fora de homologação |
| Pagamento confirmado antes do despacho | B | 🟡 | Ordem correta (`svc:1225-1269` → `1319-1370`) | `aceitar()` sem verificar pagamento (`svc:1719-1723`); `PATCH /:id/status` pula o pagamento (`svc:180`) |
| Dinheiro vai direto ao despacho | B | ✅ | `svc:1266-1268` | Não valida `aceitaDinheiro` nem a configuração da franquia |
| Carteira: reserva antes do despacho | B | ✅ | `svc:1227-1239`; captura em `svc:2303-2315` | Carteira inexistente gera erro engolido |
| Tela de falha ou recusa | P | 🟡 | `ConfirmPaymentScreen.tsx:166-168,293` (texto na própria tela) | Tela com ações (trocar cartão, usar Pix, tentar de novo) |
| Timeout | P/B | 🟡 | `m/core/api/axios.ts:7`; `asaas.adapter.ts:26-30` (sem AbortSignal) | Timeout nas chamadas ao gateway |
| Nova tentativa | P | 🟡 | `ConfirmPaymentScreen.tsx:296-307` | Retry na mesma corrida (hoje cria outra) |
| Reprocessamento pelo admin | B | ❌ **bug** | `pay:552-563` | Chamar o gateway de verdade |
| Cupom: validação | B | 🟡 | `svc:1102-1114,2160-2198`; `b/cupons/cupons.service.ts:148-198,324-370` | A prévia não confere categoria nem limite por usuário |
| Cupom: interface | P | ✅ | `RideRequestScreen.tsx:422-434` | — |
| Etapa "Pagamento validado" | P | 🟡 | `m/modules/passenger/rides/RideTrackingScreen.tsx:182` (fixa) | Refletir o status real do pagamento |
| Forma de pagamento na oferta | M | ✅ | `b/corridas/dto/ride-offer.dto.ts:103` | — |

### FASE 4 — Busca de motorista (dispatch)

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Tela "Procurando motorista" com animação | P | ✅ | `RideTrackingScreen.tsx:48-54,165-189` | — |
| Cancelar durante a busca | P | 🟡 | `RideTrackingScreen.tsx:125-136` | Confirmação, motivo e tratamento de erro |
| Expansão de raio | B | 🟡 | `svc:1319-1469`; `b/corridas/dispatch-followup.processor.ts:16-33` | A janela total é igual a `tempoAceiteSeg` desde `created_at`: cabe no máximo uma expansão |
| Modos leilão, mais próximo e híbrido | B | 🟡 | `disp:262-313,330-504` | VIP, Favorito e Específico não existem de fato; sem oferta sequencial |
| Filtro de elegibilidade | B | ✅ | `disp:350-371,465-485` | Ignora `online_status` |
| Trava contra aceite duplo | B | ✅ | `svc:1765-1782` | — |
| Idempotência do aceite | B/M | 🟡 | `svc:1778-1781`; `RideOfferScreen.tsx:286-293,329` | Retry vira 400; `recusar()` sem guarda deixa a corrida órfã (`svc:3306-3318`) |
| Motorista ocupado não aceita outra | B | ❌ | `svc:1684-1808`; `svc:3002-3013` | Verificar `OCUPADO_STATUSES` |
| Sem motorista: cancelamento e estorno | B | ✅ | `svc:1397-1418,1524-1539` | Estorno que falha fica ESTORNADO |
| Sem motorista: aviso ao passageiro | P | 🟡 | `RideTrackingScreen.tsx:80-84,96-97` | Tela "nenhum motorista" e push |
| Pix ou aprovação operacional dentro da janela | B | ❌ **bug** | `svc:1256-1265,1494-1499,2605-2611` | Janela a partir do início do despacho |
| Online e offline | M | 🟡 | `HomeScreen.tsx:590-595,785-787`; `m/store/app.store.ts:50,81` | Estado vindo do servidor; despacho ignorar OFFLINE |
| Oferta com som (app aberto) | M | ✅ | `m/modules/driver/home/DriverRideOfferOverlay.tsx:22-56`; `useNewOfferChime.ts:79-105` | Descoberta por polling a cada 5 s (sem WS) |
| Oferta em segundo plano | M/B | 🟡 | Push FCM de alta prioridade (`svc:1553-1567`; `b/notifications/fcm.service.ts:140-147`) | Full-screen intent, som em loop, abrir direto na oferta |
| Card da oferta (origem, destino, valor, pagamento) | M | ✅ | `RideOfferScreen.tsx:418-435,458,498-514,524` | — |
| Card da oferta: categoria | M | 🟡 | DTO envia (`svc:3071-3074`) | Mostrar o nome da categoria |
| Contador, aceitar e recusar | M/B | ✅ | `RideOfferScreen.tsx:247,280-301,338-351`; `svc:1751-1763` | — |
| Recusa ou timeout passa ao próximo | B | 🟡 | `svc:3306-3318,1430-1442` | Repasse imediato; excluir quem recusou; `recusar()` atômico |

### FASE 5 — Corrida em andamento

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Dados do motorista | P | 🟡 | `svc:3205-3271`; `RideActiveScreen.tsx:209-219` | Foto (o DTO traz), marca do veículo |
| ETA | P | ❌ | — | ETA real via Directions |
| Rastreamento em tempo real (WS) | P | ❌ | Gateway pronto (`b/events/events.gateway.ts:232-269`); app não emite nem escuta | Emitir `driver.location.update` e escutar `driver.location` |
| Navegação até o embarque | M | 🟡 | `m/modules/driver/rides/useRideQuickActions.ts:37-52` | Navegação até paradas e destino; rota no mapa |
| Botão "Cheguei" | M/B | 🟡 | `EnRouteCard.tsx:35`; `svc:2799-2805` | Validar proximidade (`readyForArrivalAt`) |
| Contador de espera e tolerância | M | 🟡 | `WaitingPassengerCard.tsx:49-50,92`; `svc:285-301` | Taxa de espera calculada no servidor; contador visível ao passageiro |
| Chat | P/M | ❌ | Só mensagens rápidas do motorista (`svc:3276-3294`) | Chat por corrida nos dois sentidos |
| Ligação mascarada | P/M | 🟡 | `tel:` direto (`useRideQuickActions.ts:18-21`); telefone real (`svc:3169,3241`) | Proxy de voz; botão para o passageiro |
| PIN de embarque | B | 🟡 | `svc:1191-1194,1836-1845` | O motorista lê o PIN em `GET /corridas/:id` (`svc:440-449`) |
| PIN de embarque | P/M | ❌ | `rideLifecycle.service.ts:54-57` não envia o PIN | Mostrar ao passageiro e digitar no app do motorista |
| Mapa em tela cheia (PRD mobile §14.3) | M | 🟡 | `RideLifecycleContainer.tsx:4,257-263` | Cards ocupam o rodapé |
| Mapa em tela cheia | P | ❌ | `RideActiveScreen.tsx:197-206` (grade decorativa) | Mapa real |
| Rastreamento durante a viagem | M/B | 🟡 | `driverLocation.service.ts:84-94`; `b/tracking/tracking.service.ts:129-179` | Só com o app aberto; o trajeto real não entra no preço |
| Alterar destino com recálculo | P/M/B | ❌ | — | Endpoint, preço, aceite do motorista e interface |
| Compartilhar viagem | P | ❌ | Só a coordenada no SOS (`m/modules/shared/sos/SOSScreen.tsx:155-165`) | Link público com token |
| Botão SOS | P/M | ✅ | `RideActiveScreen.tsx:261-268`; `b/security/security.service.ts:326,497` | Botão flutuante (PRD §16) |
| Cancelamento pelo passageiro | P/B | 🟡 | `svc:2624-2727`; `RideActiveScreen.tsx:149-160` | Motivo e confirmação. O motivo vem do cliente sem validação (`ctl:72-75`) |
| Taxa de cancelamento por categoria | B | ❌ | `cancellationFee`/`freeCancellationMinutes` sem uso (`service-category.entity.ts:88,91`); o app chama uma rota que não existe (`m/core/api/endpoints.ts:242`) | Cálculo + endpoint |
| Cancelamento pelo motorista | M/B | ❌ | O backend aceita (`svc:2645-2650`), mas não há interface | Botão com motivos + redespacho |
| Passageiro não compareceu (no-show) | M/B | 🟡 | `WaitingPassengerCard.tsx:85-92`; `rideLifecycle.service.ts:78-80` | Validar a tolerância no servidor; taxa e compensação |
| Retomada ao reabrir (motorista) | M | 🟡 | `GET /corridas/aceita-atual` (`ctl:327-330`) | Gate de boot que leve até a corrida |
| Retomada ao reabrir (passageiro) | P | ❌ | `RidesScreen.tsx:47,119`; `RideTrackingScreen.tsx:94-97` | Retomada automática; tratar EM_ANDAMENTO |
| Perda de conexão (socket) | P/M | ❌ | `m/core/api/socket.ts` sem handler de reconexão | Voltar às salas `ride:<id>`; polling de fallback |

### FASE 6 — Finalização

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Motorista finaliza (backend) | B | ✅ | `ctl:631-641`; `svc:1974-1994` | — |
| Motorista finaliza (app) | M | 🟡 | `RideLifecycleContainer.tsx:187-211` | Tratar o 409 do retry como sucesso; recuperar o resumo depois de reabrir |
| Recálculo do valor final (backend) | B | 🟡 | `svc:2054-2063,2020-2038` | Rota real (tracking); espera e pedágio digitados (`svc:2087-2090`); trava fora da transação (`svc:2004` × `2221-2247`) |
| Recálculo do valor final (app) | M | ❌ | `RideLifecycleContainer.tsx:192-193` envia a estimativa do aceite | Medir distância e tempo reais |
| Captura e conciliação | B | 🟡 | `svc:1241-1265`; `pay:329-362` | Ajuste no gateway (complemento ou estorno parcial); carteira sem retry |
| Dinheiro: confirmação de recebimento e troco | M/B | ❌ | `RideRatingScreen.tsx:66-69` mostra "Você recebeu" com o valor líquido | Tela de recebimento e troco; "passageiro não pagou" |
| Crédito ao motorista pelo modelo de cobrança | B | 🟡 | `b/billing-plans/billing-plans.service.ts:128-200`; `svc:2119-2158,2405-2410` | Diária e Assinatura sem checar pagamento em dia; `registrarDiaria` usa o plano do tenant; fallback de 20% sem documentação |
| Idempotência (finalizar duas vezes) | B | ✅ | `svc:2004-2010`; migration `1700000047000` (índice único) | — |
| Resumo para o motorista | M | 🟡 | `RideRatingScreen.tsx:133-160` | Linhas que não somam o total; sem cupom e sem percentual do modelo |

### FASE 7 — Pós-corrida

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Recibo no app | P | 🟡 | `RideCompletedScreen.tsx:125-172`; `RideDetailScreen.tsx:272-281` | Detalhamento; recibo gerado pelo servidor |
| Recibo por e-mail | B | ❌ | `b/email/email.service.ts:70-83` (só para o motorista) | Template e envio ao passageiro |
| Avaliação do motorista pelo passageiro | P/B | 🟡 | `RideCompletedScreen.tsx:71-83`; `b/ratings/ratings.service.ts:45-112` | Aceita corrida não finalizada; sem índice único; falso "enviada" quando falha; `rating_motorista` nunca gravado |
| Tags na avaliação | — | ❌ | `b/ratings/entities/rating.entity.ts:8-36` | Modelo, DTO e interface |
| Gorjeta | — | ❌ | Removida (`RideCompletedScreen.tsx:21-23`) | Modelo, cobrança e repasse de 100% |
| Avaliação do passageiro pelo motorista | M/B | 🟡 | `ctl:667-677`; `svc:3338-3368`; `ratings.service.ts:103-108` | Duas fontes de nota que se sobrescrevem |
| Avaliação obrigatória ou pulável | P/M | 🟡 | Pulável (`RideCompletedScreen.tsx:219-226`) | Política definida; o motorista não pode avaliar depois |
| Relatar problema | P/M | 🟡 | `RideDetailScreen.tsx:97-106`; `b/support/support.service.ts:465-491` | O motorista não vincula a corrida; categoria sem escopo de tenant |
| Objeto esquecido | P/M | 🟡 | `support.service.ts:521-606` | Taxa de devolução; consulta sem paginação |
| Contestação de valor | — | ❌ | Só estorno feito pelo admin (`pay:451`) | Fluxo completo |

### FASE 8 — Telas de apoio

| Etapa | Lado | Status | Evidência | O que falta |
|---|---|---|---|---|
| Histórico de corridas | P | ✅ | `m/modules/passenger/history/HistoryScreen.tsx:101,118,151` | — |
| Detalhe da corrida | P | ✅ | `RideDetailScreen.tsx:70-87,184-199` | — |
| Formas de pagamento | P | ✅ | `m/modules/passenger/payments/PaymentsScreen.tsx:69,131-189` | — |
| Perfil | P | ✅ | `m/modules/passenger/account/ProfileScreen.tsx:83-176` | — |
| Notificações | P | 🟡 | `m/modules/shared/notifications/NotificationsScreen.tsx:124,173` | **Bug:** gravadas com `passageiro.id` em vez de `userId` (`svc:1625,1632,1638,1645`) |
| Central de ajuda | P | ✅ | `m/modules/shared/faq/help.service.ts`; `m/modules/passenger/complaints/*` | Chat com o suporte |
| Ganhos (dia, semana, mês) | M | ✅ | `m/modules/driver/earnings/EarningsScreen.tsx:57`; `ctl:398` | — |
| Extrato | M | ✅ | `m/modules/driver/wallet/WalletScreen.tsx:106-127` | Erro aparece como estado vazio |
| Saque e repasse | M | ✅ | `m/modules/driver/banking/WithdrawScreen.tsx:40,59`; `b/withdrawals/withdrawals.controller.ts:67,91` | Push de saque |
| Documentos e vencimentos | M | 🟡 | `m/modules/driver/documents/DocumentsScreen.tsx:11-16,56-57` | Job de vencimento; reenvio não reabre a análise |
| Veículo | M | ✅ | `m/modules/driver/vehicle/VehicleInfoScreen.tsx:78-125` | Fotos do veículo |
| Histórico do motorista | M | ✅ | `m/modules/driver/history/HistoryScreen.tsx` | — |
| Nota média | M | ✅ | `m/modules/driver/account/ProfileScreen.tsx:120` | — |
| Taxa de aceitação | M | ❌ | Só no analytics do admin (`b/analytics/analytics.service.ts:165,291`) | Endpoint + card no app |
| Status da conta | M | 🟡 | `m/modules/driver/account/EditProfileScreen.tsx:344` | Tela ou banner com motivo; o rótulo "Documentos: Aprovado" vem do status do veículo |
| Notificações do motorista | M | ✅ | `svc:1563-1565,2416,2766` | — |
| Push em todas as transições | B | 🟡 | Ver a matriz abaixo | 7 transições sem push |

**Matriz de push (FCM)**

| Evento | Destinatário | Push? |
|---|---|---|
| Nova oferta de corrida | Motorista | ✅ |
| Motorista aceitou | Passageiro | ✅ (in-app com ID errado) |
| Motorista a caminho | Passageiro | ❌ |
| Motorista chegou | Passageiro | ✅ (in-app com ID errado) |
| Corrida iniciada | Passageiro | ✅ (in-app com ID errado) |
| Corrida finalizada | Passageiro | ✅ (in-app com ID errado) |
| Ganho creditado | Motorista | ✅ (exceto corrida em dinheiro) |
| Cancelada pelo passageiro ou pelo sistema | Motorista | ✅ |
| Cancelada pelo motorista | Passageiro | ❌ |
| Nenhum motorista encontrado | Passageiro | ❌ |
| Pagamento recusado ou estornado | Passageiro | ❌ |
| Cadastro aprovado, reprovado ou bloqueado | Motorista | ❌ (só in-app) |
| Documento aprovado ou reprovado | Motorista | ❌ (só in-app) |
| Saque processado | Motorista | ❌ (só in-app) |
| SOS | Contatos | ✅ |
| Campanhas | Segmento | ✅ |

### Verificações transversais

| Item | Status | Evidência | O que falta |
|---|---|---|---|
| Tenant nas chamadas do app | ✅ | O app não envia tenant; o backend deriva do JWT (`m/core/api/interceptors.ts:19-23`) | — |
| Escopo de DRIVER/PASSENGER pelo JWT | 🟡 | `ctl:343-370,436-451`; `svc:567-580`; `b/ratings/ratings.service.ts:116-133` | Categorias de suporte e plano de cobrança sem checagem de tenant (`support.service.ts:393,476,523`) |
| Erros, estado vazio e carregamento | 🟡 | Bons: `RideDetailScreen.tsx:158-182`. Mascarados: `driver/wallet/WalletScreen.tsx:132-133`, `RideLifecycleContainer.tsx:122-174` | Separar erro de vazio; dar retorno nas ações da corrida |
| Offline (NetInfo, fila, retry) | ❌ | Não usa NetInfo | Detectar conectividade; fila idempotente para chegar, iniciar e finalizar |
| Idempotência da criação de corrida | 🟡 | Lock pessimista (`svc:1162-1176`) | `Idempotency-Key` |
| Um Payment por corrida | ✅ | `ride_id` UNIQUE (`b/payments/entities/payment.entity.ts:34-35`) | — |
| Idempotência no gateway | ❌ | Failover sem chave de idempotência (`pay:217-241,271-297`) | Risco de cobrança dupla |
| Webhooks duplicados | 🟡 | Máquina de estados (`b/webhooks/webhooks.service.ts:44-53`) | Tabela `webhook_events`; despacho condicional |
| Valores nunca calculados no cliente | 🟡 | Valor recalculado no servidor (`ctl:64-67`) | Distância, duração, pedágio e espera ainda vêm do cliente |
| Tokens (SecureStore) | ✅ | `m/core/storage/secureStore.ts:115-136` | — |
| Refresh token | ✅ | `m/core/api/interceptors.ts:38-97` | — |
| Dados sensíveis em logs | ✅ | 2 `console.warn` sem dados sensíveis | — |
| Certificate pinning | 🟡 | `mobile/config/api-pins.json` com valores provisórios; cleartext liberado na configuração base | Pins reais; cleartext só em debug |
| Chaves expostas | 🟡 | `EXPO_PUBLIC_MAPS_API_KEY` no bundle; `allowBackup="true"` | Restringir a chave por pacote e SHA-1 |
| GPS do motorista em segundo plano | ❌ | Só `whenInUse` | Ver Fase 0 |

---

## 3. Máquina de estados

**Backend** (`b/corridas/entities/corrida.entity.ts:4-13`): `SOLICITADA`, `BUSCANDO_MOTORISTA`, `MOTORISTA_ACEITO`, `MOTORISTA_A_CAMINHO`, `MOTORISTA_CHEGOU`, `EM_ANDAMENTO`, `FINALIZADA`, `CANCELADA`. Os subestados ficam em colunas: `waitingStartedAt`, `paradas[]`, `destinoReadyAt` e `aprovacaoOperacionalStatus`.

**Status que o app trata hoje:**
- **Busca do passageiro** (`RideTrackingScreen`): até `MOTORISTA_A_CAMINHO` e `CANCELADA`. Ignora `MOTORISTA_CHEGOU`, `EM_ANDAMENTO` e `FINALIZADA`, e fica preso nesses casos.
- **Corrida ativa do passageiro** (`RideActiveScreen`): `MOTORISTA_ACEITO` até `EM_ANDAMENTO`, mais `FINALIZADA` e `CANCELADA`. Atualiza por polling a cada 4 s; só o cancelamento chega por WS.
- **Motorista** (`phaseFromRide`): `MOTORISTA_ACEITO` até `EM_ANDAMENTO`. `CANCELADA` chega só por WS. `FINALIZADA` chega pela resposta do REST.

### Atual (só transições comprovadas no código)

```mermaid
stateDiagram-v2
    [*] --> SOLICITADA: create()
    SOLICITADA --> BUSCANDO_MOTORISTA: iniciarDespacho / onda / PATCH status
    BUSCANDO_MOTORISTA --> SOLICITADA: recusar() esvazia convocados
    SOLICITADA --> MOTORISTA_ACEITO: aceitar() UPDATE condicional
    BUSCANDO_MOTORISTA --> MOTORISTA_ACEITO: aceitar() UPDATE condicional
    MOTORISTA_ACEITO --> MOTORISTA_A_CAMINHO: PATCH status
    MOTORISTA_A_CAMINHO --> MOTORISTA_CHEGOU: PATCH status (Cheguei)
    MOTORISTA_CHEGOU --> EM_ANDAMENTO: iniciar() [PIN em área de risco]
    EM_ANDAMENTO --> FINALIZADA: finalizar()
    SOLICITADA --> CANCELADA: cancelar / timeout / pagamento inválido
    BUSCANDO_MOTORISTA --> CANCELADA: cancelar / timeout
    MOTORISTA_ACEITO --> CANCELADA: cancelar()
    MOTORISTA_A_CAMINHO --> CANCELADA: cancelar()
    MOTORISTA_CHEGOU --> CANCELADA: cancelar() / PASSAGEIRO_AUSENTE
    FINALIZADA --> [*]
    CANCELADA --> [*]
```

### Esperada

O que muda em relação ao atual:
- `AGUARDANDO_PAGAMENTO` passa a ser estado explícito.
- A busca e o despacho ficam num estado único, com janela própria.
- Cancelamento pelo motorista leva a redespacho.
- `SEM_MOTORISTA` passa a ser um motivo visível no app.
- Passa a existir interrupção em `EM_ANDAMENTO` (SOS ou emergência).

```mermaid
stateDiagram-v2
    [*] --> AGUARDANDO_PAGAMENTO: create() [PIX/cartão]
    [*] --> BUSCANDO_MOTORISTA: create() [dinheiro/carteira reservada]
    AGUARDANDO_PAGAMENTO --> BUSCANDO_MOTORISTA: pagamento aprovado (janela inicia aqui)
    AGUARDANDO_PAGAMENTO --> CANCELADA: recusa / PIX expirado
    BUSCANDO_MOTORISTA --> MOTORISTA_ACEITO: aceitar() [motorista livre, pagamento ok]
    BUSCANDO_MOTORISTA --> CANCELADA: SEM_MOTORISTA (estorno + push) / passageiro cancela
    MOTORISTA_ACEITO --> MOTORISTA_A_CAMINHO
    MOTORISTA_A_CAMINHO --> MOTORISTA_CHEGOU: [dentro do raio de embarque]
    MOTORISTA_ACEITO --> BUSCANDO_MOTORISTA: motorista cancela (redespacho)
    MOTORISTA_A_CAMINHO --> BUSCANDO_MOTORISTA: motorista cancela (redespacho)
    MOTORISTA_ACEITO --> CANCELADA: passageiro cancela (taxa por categoria)
    MOTORISTA_A_CAMINHO --> CANCELADA: passageiro cancela (taxa por categoria)
    MOTORISTA_CHEGOU --> EM_ANDAMENTO: iniciar() [PIN do passageiro]
    MOTORISTA_CHEGOU --> CANCELADA: NO_SHOW [tolerância validada no servidor, taxa]
    EM_ANDAMENTO --> FINALIZADA: finalizar() [trajeto real, ajuste no gateway, transação única]
    EM_ANDAMENTO --> INTERROMPIDA: SOS / emergência
    INTERROMPIDA --> FINALIZADA: fechamento proporcional
    FINALIZADA --> [*]
    CANCELADA --> [*]
```

**Transições faltantes ou inconsistentes:**
1. Não dá para cancelar em `EM_ANDAMENTO`, embora `doc/BUSINESS_RULES.md:127` e o PRD mobile §14.1 prevejam isso.
2. A regra "não pular estados" (`BUSINESS_RULES.md:131`) é violada: o aceite pode vir direto de `SOLICITADA`, e há a volta `BUSCANDO→SOLICITADA`.
3. O app não diferencia `MOTORISTA_NAO_ENCONTRADO` de outros cancelamentos.
4. Quando o motorista cancela, a corrida não é redespachada.
5. `recusar()` não tem guarda de status.
6. O passageiro fica preso em `RideTrackingScreen` quando o status já é `MOTORISTA_CHEGOU` ou `EM_ANDAMENTO`.

---

## 4. Telas faltantes (rotas sugeridas no padrão de `m/navigation/routes.ts`)

| Rota | Perfil | Finalidade |
|---|---|---|
| `MFA_VERIFY` / `PASSWORD_CHANGE_REQUIRED` | Auth | Código TOTP e troca obrigatória de senha no login |
| `PASSENGER_REG_PHONE_OTP` / `DRIVER_REG_PHONE_OTP` | Auth | Verificação do telefone no cadastro |
| `DRIVER_ACCOUNT_STATUS` | Motorista | Em análise, documentação pendente, reprovado, suspenso ou bloqueado, com motivo e próximos passos |
| `PERMISSIONS_PRIMER` / `DRIVER_BACKGROUND_LOCATION` | Ambos | Explicar e pedir localização "sempre" e notificações |
| `TERMS_RECONSENT` | Ambos | Novo aceite quando os termos mudam de versão |
| `SERVICE_UNAVAILABLE` / `CHANGE_CITY` | Passageiro | Franquia indisponível ou fora da cobertura |
| `SWITCH_PROFILE` | Ambos | Alternar entre passageiro e motorista |
| `PASSENGER_PICKUP_ADJUST` | Passageiro | Pin de embarque arrastável |
| `PASSENGER_SCHEDULE_RIDE` / `PASSENGER_SCHEDULED_RIDES` | Passageiro | Agendar e listar agendamentos |
| `PASSENGER_CATEGORY_DETAIL` | Passageiro | Detalhe da categoria (preço, capacidade, pet, bagagem) |
| `PASSENGER_SELECT_CARD` / `PASSENGER_ADD_CARD_SECURE` | Passageiro | Escolher o cartão; tokenização segura no aparelho |
| `PASSENGER_PIX_PAYMENT` / `PASSENGER_PIX_EXPIRED` | Passageiro | Pix com contagem do servidor e retomada; Pix expirado |
| `PASSENGER_PAYMENT_FAILED` | Passageiro | Recusa ou erro, com ações |
| `PASSENGER_NO_DRIVER_FOUND` | Passageiro | Nenhum motorista: pagamento estornado e opção de tentar de novo |
| `PASSENGER_RIDE_MAP_LIVE` | Passageiro | Mapa real em tela cheia com motorista ao vivo e ETA |
| `PASSENGER_CANCEL_RIDE_SHEET` / `DRIVER_CANCEL_RIDE_SHEET` | Ambos | Motivo, taxa vinda da API e confirmação |
| `RIDE_CHAT` | Ambos | Chat da corrida |
| `PASSENGER_BOARDING_PIN` / `DRIVER_BOARDING_PIN_INPUT` | Ambos | PIN de embarque |
| `PASSENGER_CHANGE_DESTINATION` | Passageiro | Alterar destino com novo preço |
| `PASSENGER_SHARE_TRIP` | Passageiro | Link público de acompanhamento |
| `ActiveRideResumeGate` (fluxo de boot) | Ambos | Retomar a corrida ativa ao abrir o app |
| `DRIVER_CASH_COLLECTION` | Motorista | Recebimento em dinheiro, troco e "não pagou" |
| `DRIVER_RIDE_SUMMARY` | Motorista | Resumo final que pode ser reaberto |
| `PASSENGER_RIDE_RECEIPT` | Passageiro | Recibo detalhado do servidor, com e-mail e PDF |
| `PASSENGER_FARE_DISPUTE` (+ `_DETAIL`) | Passageiro | Contestação de valor |
| `PASSENGER_TIP` | Passageiro | Gorjeta |
| `DRIVER_RATE_PASSENGER_LATER` / `DRIVER_COMPLAINTS` (vinculado à corrida) | Motorista | Avaliar depois; reclamação ligada à corrida |
| `DRIVER_PERFORMANCE` / `DRIVER_VEHICLE_PHOTOS` | Motorista | Nota, aceitação e cancelamento; fotos do veículo |

---

## 5. Regras de negócio faltantes (novos números RN)

O código cita RN-002, RN-004, RN-020 e RN-035, mais as famílias RN-MON e RN-IA. **Não existe um catálogo RN consolidado em `doc/BUSINESS_RULES.md`.** A proposta abaixo continua a partir do maior número em uso (RN-035) e convém consolidar tudo num catálogo único.

| RN | Regra |
|---|---|
| RN-036 | **Prontidão do tenant:** checklist ampliado (tarifa, gateway, contrato do motorista, tipos de documento, FCM e modalidade) e erro 409 `TENANT_NOT_PRODUCTION_READY` em cadastro, login e criação de corrida |
| RN-037 | **Bloqueio por status do motorista:** só ATIVO acessa o modo operacional; o estado online vem sempre do servidor |
| RN-038 | **Verificação de telefone (OTP por SMS)** obrigatória no cadastro, com telefone único por tenant |
| RN-039 | **CNH obrigatória no autocadastro:** número, categoria e validade |
| RN-040 | **Termos versionados** servidos pelo backend; novo aceite a cada versão; consentimento LGPD gravado em todos os cadastros |
| RN-041 | **Cotação travada:** `quote_id` com validade de 2 a 5 min; o create consome o quote; quote expirado ou de outro passageiro é rejeitado |
| RN-042 | **Distância e tempo por rota real** (Directions/Routes) na estimativa e no fechamento, com fallback documentado |
| RN-043 | **Cobertura obrigatória:** origem dentro da cidade ou cerca da franquia, validada já na estimativa |
| RN-044 | **Precedência de tarifa:** categoria × PricingRule; aplicar franquia de km/min incluída e multiplicador da cerca |
| RN-045 | **Métodos de pagamento por franquia** (`enabledPaymentMethods`) e `aceitaDinheiro` validados no backend |
| RN-046 | **Pix com expiração no servidor** (`pix_expira_em`), job de cancelamento e devolução automática de Pix pago depois do cancelamento |
| RN-047 | **Classificação de recusa e erro do gateway:** recusa definitiva → RECUSADO e cancelamento; erro incerto → conciliação, sem failover |
| RN-048 | **Pré-autorização e captura do cartão** pelo valor final, ou política explícita de complemento ou estorno parcial com tolerância |
| RN-049 | **Proibido dry-run ou sandbox em produção:** sem credencial, a operação falha |
| RN-050 | **Gate de pagamento:** `aceitar()` e transições de status exigem pagamento aprovado (exceto dinheiro) |
| RN-051 | **Idempotência de ponta a ponta:** `Idempotency-Key` na criação, chave no gateway e tabela `webhook_events(provider, event_id)` |
| RN-052 | **Estorno garantido:** falha vira "estorno pendente" com retry, nunca ESTORNADO falso; `corrida.pagamentoStatus` sincronizado |
| RN-053 | **Janela de busca** contada a partir do início do despacho; timer por oferta; repasse imediato ao próximo; exclusão de quem recusou |
| RN-054 | **Motorista ocupado** não recebe nem aceita outra oferta |
| RN-055 | **Taxa de cancelamento por categoria** (`cancellationFee`, `freeCancellationMinutes`) conforme status e tempo, com endpoint de consulta |
| RN-056 | **Motivo de cancelamento validado por papel;** cancelamento do motorista dispara redespacho |
| RN-057 | **No-show validado no servidor** (status MOTORISTA_CHEGOU + tolerância), com taxa para o passageiro e compensação ao motorista |
| RN-058 | **Taxa de espera calculada no servidor** a partir de `waitingStartedAt`, tempo grátis e valor por minuto da categoria |
| RN-059 | **"Cheguei" e "Iniciar"** só dentro do raio de embarque |
| RN-060 | **PIN de embarque:** visível só ao passageiro e digitado pelo motorista; nunca exposto em DTO do motorista |
| RN-061 | **Privacidade de contato:** telefone mascarado (proxy) entre passageiro e motorista |
| RN-062 | **Alteração de destino** com novo preço e aceite do motorista |
| RN-063 | **Fechamento atômico:** trava FINALIZADA, valores e outbox na mesma transação |
| RN-064 | **Corrida em dinheiro:** confirmação de recebimento, limite de dívida do motorista e bloqueio ao ultrapassar |
| RN-065 | **Diária e Assinatura:** 100% para o motorista só com pagamento em dia |
| RN-066 | **Avaliação:** só depois de FINALIZADA, com prazo de 7 dias, unicidade no banco, fonte única de nota e tags |
| RN-067 | **Gorjeta:** 100% ao motorista, fora da comissão |
| RN-068 | **Contestação de valor:** prazo, estados, efeito financeiro e reversão proporcional entre motorista, franquia e Matriz |
| RN-069 | **Recibo por e-mail** ao passageiro, gerado pelo servidor |
| RN-070 | **Push obrigatório** em todas as transições relevantes (ver a matriz da Fase 8) e notificações gravadas com o `userId` |
| RN-071 | **Vencimento de documentos:** avisos com 30, 7 e 1 dia; mudança automática de status; reenvio reabre a análise |
| RN-072 | **Localização em segundo plano** obrigatória para o motorista online; parada automática ao ficar offline |
| RN-073 | **Retomada da corrida ativa** ao abrir o app e reconexão do socket com retorno às salas |
| RN-074 | **Taxa de aceitação do motorista:** fórmula definida e exibida ao motorista |
| RN-075 | **Alternância de perfil:** política para o mesmo CPF ou e-mail como passageiro e motorista |
| RN-076 | **Política de avaliação pendente:** obrigatória, pulável ou com lembrete |
| RN-077 | **Atributos da categoria:** capacidade, pet e bagagem; filtro por `serviceType` no fluxo de corrida |
| RN-078 | **Agendamento:** antecedência mínima e máxima, `allowsScheduling`, travamento do preço |

**Decisão de produto pendente:** `doc/FINANCIAL_RULES.md:30-47` diz que a Matriz não recebe percentual de corridas. O código divide a comissão entre franquia e Matriz e cobra royalty por corrida (`ROYALTY_RIDE_SPLIT`, `svc:2447-2480`). É preciso confirmar qual das duas regras vale e alinhar a documentação.

---

## 6. Plano de ação priorizado

Complexidade: **P** até 1 dia; **M** de 2 a 5 dias; **G** de 1 a 2 semanas.

### P0 — bloqueia o go-live (24 itens)

| # | Ação | Fase | Complexidade |
|---|---|---|---|
| 1 | Tokenizar o cartão no aparelho (SDK ou chave pública do gateway); remover PAN e CVV do backend | 3 | M |
| 2 | Proibir dry-run e sandbox em produção (aprovação sem cobrança) | 3/6 | P |
| 3 | Corrigir `reprocess()`, que marca APROVADO sem chamar o gateway | 3 | P |
| 4 | Recusa do gateway → RECUSADO + cancelamento + tela de falha | 3 | P |
| 5 | Estorno que falhou deixa de virar ESTORNADO; fica pendente com retry | 3 | P |
| 6 | Gate de pagamento em `aceitar()` e nas transições de status | 3/4 | P |
| 7 | Pix: expiração no servidor + corrigir o bug da `ConfirmPaymentScreen.tsx:122` + devolver Pix pago depois do cancelamento | 3 | M |
| 8 | Janela de busca a partir do início do despacho (Pix e aprovação operacional) | 4 | M |
| 9 | Fechamento atômico: trava, valores e outbox na mesma transação | 6 | M |
| 10 | Valor final pelo trajeto real (tracking) em vez da estimativa | 6 | M |
| 11 | Ajuste estimativa → final no gateway (complemento ou estorno parcial) | 3/6 | G |
| 12 | Cotação com `quote_id` e preço travado + rota real (Directions) no preço | 2 | G |
| 13 | Cobertura obrigatória na estimativa + estado "fora da área" no app | 2 | M |
| 14 | Corrigir o contrato de paradas (`address` × `endereco`) e validar o máximo no backend | 1 | P |
| 15 | Tratar MFA e troca obrigatória de senha no login do app | 0 | P |
| 16 | Bloqueio do app por status do motorista + estado online vindo do servidor | 0/4 | M |
| 17 | GPS e alerta de oferta em segundo plano (TaskManager, foreground service, full-screen intent) | 0/4 | G |
| 18 | Rastreamento ao vivo do motorista para o passageiro (WS) + mapa real | 5 | M |
| 19 | Retomada da corrida ativa ao abrir o app + reconexão do socket | 5 | M |
| 20 | PIN de embarque: mostrar ao passageiro, pedir no app do motorista, esconder do DTO do motorista | 5 | P |
| 21 | Notificações do passageiro gravadas com `userId` | 8 | P |
| 22 | Push ao passageiro em cancelamento e "sem motorista" + tela `PASSENGER_NO_DRIVER_FOUND` | 4/8 | P |
| 23 | Gravar o consentimento LGPD no autocadastro do motorista | 0 | P |
| 24 | Certificate pinning com valores reais; cleartext só em debug | T | P |

### P1 — necessário para operar com qualidade

| Ação | Fase | Complexidade |
|---|---|---|
| Motorista ocupado não aceita nem vê outra oferta; aceite idempotente; guarda no `recusar()` | 4 | P |
| Repasse imediato ao próximo motorista e exclusão de quem recusou | 4 | M |
| Taxa de cancelamento por categoria + motivo validado por papel + cancelamento e redespacho do motorista | 5 | M |
| No-show e taxa de espera validados e calculados no servidor; "Cheguei" por proximidade | 5 | M |
| Tela e fluxo de recebimento em dinheiro e troco; corrigir "Você recebeu" | 6 | M |
| Captura da carteira com retry; Diária e Assinatura condicionadas a pagamento em dia | 6 | M |
| Avaliação só depois de FINALIZADA, com índice único e sem falso "enviada" | 7 | P |
| Recibo detalhado do servidor + e-mail ao passageiro | 7 | M |
| Contestação de valor | 7 | G |
| Métodos por franquia e `aceitaDinheiro` no backend; escolha de cartão; telas de falha e Pix expirado | 3 | M |
| Idempotência: `Idempotency-Key`, deduplicação de webhook, timeout no gateway, failover seguro | 3/T | M |
| CNH no autocadastro; OTP de telefone; termos versionados; remover o tenant padrão no cadastro | 0 | G |
| Prontidão do tenant (RN-036); corrida imediata verifica `tenant.status`; tela "serviço indisponível" | 0 | M |
| Push de aprovação, documentos e saque; job de vencimento; reenvio reabre a análise | 8 | M |
| Pin de embarque arrastável; agendamento pelo passageiro; ETA real por categoria | 1/2 | G |
| Dinâmica geográfica na estimativa; filtro `serviceType`; erros de estimativa visíveis | 2 | P |
| Modo offline (NetInfo, fila para chegar, iniciar e finalizar; 409 de finalizar tratado como sucesso) | T | M |

### P2 — evolução

| Ação | Complexidade |
|---|---|
| Chat da corrida nos dois sentidos e ligação mascarada | G |
| Alteração de destino com novo preço | G |
| Compartilhar viagem (link público) | M |
| Gorjeta e tags de avaliação; fonte única da nota do passageiro | M |
| Capacidade, pet e bagagem na categoria; `includedDistanceKm`/`includedTimeMinutes`; dinâmica por demanda | M |
| Alternância de perfil passageiro ↔ motorista | G |
| Taxa de aceitação e desempenho no app; fotos do veículo; detecção de cidade por GPS | M |
| Endpoint de estimativa em lote; esconder campos de preço em `GET /service-categories` | P |
| Restringir a chave do Maps; revisar `allowBackup`; categorias de suporte com escopo de tenant | P |

---

## Anexo — Divergências entre documentação e código

1. `mobile/docs/FLOW.md` descreve fluxos mockados (timers, "MOCK_REQUEST", sem mapas, sem push). **Está desatualizado:** o app usa REST, WS, push real e `react-native-maps`.
2. `mobile/docs/API.md` cita `/rides/*`, `/drivers/me*`, além de cadastro em multipart. O real é `/corridas/*`, `/motoristas/me`, com cadastro em JSON + base64. `m/modules/driver/services/driver.service.ts` ainda referencia rotas inexistentes.
3. `doc/BUSINESS_RULES.md` tem estas diferenças com o código:
   - Dinâmica por **Demanda**: não existe no código.
   - Modos VIP, Específico e Favorito: não existem de fato.
   - Cancelar "em qualquer estado": bloqueado em EM_ANDAMENTO.
   - "Não pular estados": violado no aceite.
4. `doc/FINANCIAL_RULES.md`:
   - A Matriz recebe royalty por corrida no código; o documento diz que não.
   - O documento cita Boleto e Link de Pagamento; o código usa Dinheiro e Carteira.
   - Não há comprovante por transação.
5. `mobile/docs/PRD .md`:
   - Motorista "não escolhe" o modelo de cobrança; no código ele escolhe.
   - Status "Aprovado" não existe; o equivalente é ATIVO.
   - Push de aprovação: só in-app.
   - Cidade por GPS: não implementada.
   - Indicador de fora da área: não implementado.
6. `doc/REALTIME_ENGINE.md` e `doc/EVENTS.md` usam nomes de eventos diferentes dos emitidos (`driver.location`, `ride.accepted`, `DRIVER_EN_ROUTE`, etc.). Os handlers legados `ride.arrived`, `ride.complete` e `ride.cancel` não são usados.
7. Comentários desatualizados no código:
   - "Passageiro não tem app" (`svc:3330-3332`).
   - "sem push" (`useIncomingRideOffer.ts:8-12`).
   - "dados vão direto pro gateway" (`AddCardSheet.tsx:48-52`).
   - "Nenhum fluxo do passageiro envia paradas" (`create-corrida.dto.ts:6-8`).
