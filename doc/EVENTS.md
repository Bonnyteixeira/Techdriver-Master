# EVENTS.md

## Catálogo Oficial de Eventos da Plataforma TechDriver

---

## OBJETIVO

Este documento define todos os eventos oficiais da plataforma TechDriver.

Os eventos são responsáveis pela comunicação entre módulos, sincronização de dados, atualização de dashboards, auditoria e automações.

---

## 1. PRINCÍPIOS GERAIS

Todo evento deve:

- Possuir ID único
- Possuir Timestamp
- Possuir Tenant
- Possuir Usuário Responsável
- Ser Auditável
- Ser Registrado em Log

**Estrutura Padrão**

```json
{
  "event_id": "uuid",
  "event_name": "ride.created",
  "tenant_id": "uuid",
  "user_id": "uuid",
  "timestamp": "2026-01-01T12:00:00",
  "payload": {}
}
```

---

## 1.1 EVENTOS IMPLEMENTADOS (nomes reais — DOC-15)

As seções 2 a 19 são o catálogo **conceitual** (eventos de domínio que o produto quer). Os nomes abaixo são os que o código **emite de fato** (`backend/src/events/events.gateway.ts`, Socket.IO, namespace padrão; o app e o painel conectam pelo mesmo `/socket.io` com o JWT). Quando divergirem, vale esta seção.

**Salas.** Ao conectar com JWT válido o socket entra em `user:<users.id>` (notificações dirigidas), `tenant:<tenantId>` (avisos de rede — cercas, SOS) e, se for papel de painel, `tenant:<tenantId>:ops` (espelho operacional dos eventos de corrida, com posição). Papéis da Matriz entram também na sala da Matriz (novos cadastros). A sala `ride:<corridaId>` só aceita, por `ride.join`, o motorista e o passageiro da corrida ou um papel de painel do mesmo tenant (Matriz: qualquer); o app volta às salas das corridas acompanhadas ao reconectar (RN-073).

**Fonte do estado.** Toda mudança de estado da corrida é REST (`CorridasService`); o WS só avisa. Eventos de ciclo de vida passam por `RideEventsService.registrar`, que **persiste** em `ride_events` e emite na sala `ride:<id>` e na `tenant:<id>:ops` — nunca um sem o outro.

### Cliente → servidor

| Evento | Quem | Efeito |
|---|---|---|
| `ride.join` / `ride.leave` | participante da corrida, painel do tenant | Entra/sai da sala `ride:<id>`; responde `ride.joined` |
| `ride.request`, `ride.accept`, `ride.arrived`, `ride.complete`, `ride.cancel`, `driver.location.update` | — | **Legados, sem consumidor nos apps.** Só espelham na sala (com a mesma checagem de participação e rate limit); não mudam estado nem valor. A posição do motorista vai por `POST /tracking/location` (P0-18) e o resto pelas rotas REST da corrida |

### Servidor → cliente: corrida (sala `ride:<id>`)

| Evento | Quando | Consumidor |
|---|---|---|
| `ride.accepted` | Aceite gravado (`aceitar()`) | App do passageiro (sai da busca) |
| `driver.location` | Cada ping do motorista da corrida em `POST /tracking/location` | Mapa do passageiro (P0-18) |
| `driver.near_pickup` / `driver.near_stop` | Motorista entrou na zona de chegada (100 m) do embarque / de uma parada (persistidos em `ride_events`) | App do motorista (libera "Cheguei") |
| `ride.pin_regenerated` | PIN regenerado após tentativas erradas (RN-060) | App do passageiro |
| `ride.cancelled` | Cancelamento (qualquer papel), `MOTORISTA_NAO_ENCONTRADO` no fim da janela, `PAGAMENTO_RECUSADO` sem nova tentativa | Apps do passageiro e do motorista |
| `ride.redispatched` | Motorista desistiu antes do embarque; corrida voltou à busca (RN-056) | App do passageiro (volta à tela de busca) |
| `ride.payment.updated` | Pagamento da corrida mudou (recusado, Pix gerado/pago/vencido, estornado) | Tela do Pix e de pagamento do passageiro |
| `ride.chat` | Mensagem nova no chat da corrida (F5-05) | Chat dos dois apps |
| `ride.driver_message` | Mensagem rápida pré-definida do motorista ("Estou chegando"…) | Sem consumidor nos apps hoje (a conversa usa `ride.chat`) |
| `RIDE_ACCEPTED`, `DRIVER_EN_ROUTE`, `DRIVER_ARRIVED`, `WAITING_PASSENGER`, `RIDE_STARTED`, `RIDE_IN_PROGRESS`, `STOP_ARRIVED`, `STOP_COMPLETED`, `RIDE_FINISHING`, `RIDE_COMPLETED`, `RIDE_CANCELLED`, `RIDE_REDISPATCHED`, `DISPATCH_WAVE_EXPANDED`, `OFFER_EXPIRED_ACCEPT_ATTEMPT`, `PAYMENT_CONFIRMED`, `PAYMENT_CASH_CONFIRMED`, `TRANSFER_DONE`, `SECURITY_EVENT` | Linha do tempo da corrida (`ride_events`), emitida junto com a persistência | Painel (Corridas em Tempo Real, Central Operacional — sala `:ops`); o app do motorista usa `RIDE_FINISHING` |

### Servidor → cliente: dirigidos ao usuário (sala `user:<id>`)

| Evento | Quando |
|---|---|
| `ride.offer` | Motorista convocado pelo despacho (payload só com `corridaId`; o app busca a oferta em `GET /corridas/oferta-pendente`, que é a fonte da janela e da posse — polling de 15 s como rede de segurança; com o app em segundo plano vai também por push — RN-072) |
| `notification.new` | Toda notificação gravada em `notifications` (RN-070) |
| `driver.diaria.confirmada` | Pix da diária confirmado pelo gateway (RN-081) |

### Servidor → cliente: tenant e rede

| Evento | Sala | Quando |
|---|---|---|
| `urban.updated` | `tenant:<id>` (ou global, para cerca de rede) | Cerca/Central Urbana alterada — o app recarrega |
| `sos.triggered`, `sos.updated`, `sos.location` | `tenant:<id>` | Botão de pânico acionado, reconhecido/encerrado, posição durante o SOS |
| `ride.requested` | `tenant:<id>:ops` | Espelho do `ride.request` legado |
| `cadastro.novo` | sala da Matriz e `tenant:<id>:ops` | Novo cadastro (alertas da Sidebar) |

O chat da Central de Comunicação (`chat.*`, `presence.*`) é outro gateway e não faz parte do fluxo da corrida.

**Equivalência com o catálogo conceitual (seção 6/8/9):** `ride.created` → não há evento WS (a corrida é criada por REST; o despacho convoca por `ride.offer`); `ride.dispatched` → `ride.offer` + `DISPATCH_WAVE_EXPANDED`; `ride.accepted` → `ride.accepted` + `RIDE_ACCEPTED`; `ride.driver_arrived` → `DRIVER_ARRIVED` (o `ride.driver_arrived` só sai do handler legado); `ride.started` → `RIDE_STARTED`; `ride.finished` → `RIDE_COMPLETED` (o `ride.completed` só sai do handler legado); `ride.cancelled` → `ride.cancelled` + `RIDE_CANCELLED`; `dispatch.timeout` → `ride.cancelled` com `MOTORISTA_NAO_ENCONTRADO`; `dispatch.reassigned` → `ride.redispatched`; `payment.*` → `ride.payment.updated` + `PAYMENT_CONFIRMED`.

---

## 2. EVENTOS DE FRANQUIA

**franchise.created**

Disparado quando: Nova franquia criada

Atualiza:

- Dashboard Corporativo
- Analytics
- Financeiro
- Jurídico
- RH

**franchise.activated**

Atualiza:

- Dashboard
- Analytics
- Financeiro

**franchise.blocked**

Atualiza:

- Segurança
- Analytics
- Financeiro

**franchise.deleted**

Atualiza:

- Auditoria
- Analytics

---

## 3. EVENTOS DE MOTORISTA

**driver.created**

Atualiza:

- Motoristas
- Analytics
- RH

**driver.approved**

Atualiza:

- Central de Despacho
- Corridas
- Analytics

**driver.rejected**

Atualiza:

- Analytics
- Segurança

**driver.suspended**

Atualiza:

- Segurança
- Corridas
- Analytics

**driver.online**

Atualiza:

- Operação Live
- Despacho
- Mapa de Calor

**driver.offline**

Atualiza:

- Operação Live
- Despacho

---

## 4. EVENTOS DE VEÍCULOS

**vehicle.created**

Atualiza:

- Veículos
- Analytics

**vehicle.approved**

Atualiza:

- Motoristas
- Despacho

**vehicle.blocked**

Atualiza:

- Segurança
- Despacho

---

## 5. EVENTOS DE PASSAGEIROS

**passenger.created**

Atualiza:

- Passageiros
- Analytics

**passenger.blocked**

Atualiza:

- Segurança
- Analytics

---

## 6. EVENTOS DE CORRIDAS

**ride.created**

Atualiza:

- Despacho
- Operação Live
- Analytics
- Financeiro

**ride.dispatched**

Atualiza:

- Operação Live
- Analytics

**ride.accepted**

Atualiza:

- Operação Live
- Analytics

**ride.driver_arrived**

Atualiza:

- Operação Live

**ride.started**

Atualiza:

- Operação Live
- Analytics

**ride.finished**

Atualiza:

- Financeiro
- Pagamentos
- Controladoria
- Analytics
- IA & Insights
- Marketplace

**ride.cancelled**

Atualiza:

- Analytics
- Financeiro
- Segurança

---

## 7. EVENTOS DE SERVIÇOS PERSONALIZADOS

> Implementado hoje: criar ou reativar um serviço gera notificação in-app + push `SERVICO_PERSONALIZADO` aos motoristas da franquia que ainda não o oferecem; toda mutação é auditada (`resource: custom_service`). Os nomes de evento abaixo são o alvo do catálogo, não tópicos de fila existentes.

**service.created**

Atualiza:

- Serviços Personalizados
- Analytics

**service.updated**

Atualiza:

- Analytics

**service.deleted**

Atualiza:

- Analytics
- Auditoria

**service.attached_to_ride**

Atualiza:

- Corridas
- Financeiro
- Analytics

---

## 8. EVENTOS DE DESPACHO

**dispatch.started**

Atualiza:

- Operação Live
- Analytics

**dispatch.timeout**

Atualiza:

- Analytics

**dispatch.reassigned**

Atualiza:

- Operação Live
- Analytics

---

## 9. EVENTOS FINANCEIROS

**payment.created**

Atualiza:

- Financeiro
- Pagamentos

**payment.approved**

Atualiza:

- Financeiro
- Controladoria
- Analytics

**payment.rejected**

Atualiza:

- Financeiro
- Analytics

**payment.refunded**

Atualiza:

- Financeiro
- Controladoria
- Auditoria

---

## 10. EVENTOS DE ASSINATURA

**subscription.created**

Atualiza:

- Financeiro
- Analytics

**subscription.paid**

Atualiza:

- Financeiro
- Analytics

**subscription.overdue**

Atualiza:

- Financeiro
- Notificações

---

## 11. EVENTOS DE DIÁRIA

**daily_fee.paid**

Atualiza:

- Financeiro
- Analytics

---

## 12. EVENTOS DO MARKETPLACE

**order.created**

Atualiza:

- Marketplace
- Financeiro

**order.paid**

Atualiza:

- Marketplace
- Financeiro
- Analytics

**order.completed**

Atualiza:

- Marketplace
- Analytics

---

## 13. EVENTOS CORPORATIVOS

**corporate.created**

Atualiza:

- Corporativo
- Analytics

**corporate.user.created**

Atualiza:

- Corporativo

**corporate.ride.finished**

Atualiza:

- Financeiro
- Controladoria
- Corporativo

---

## 14. EVENTOS DE NOTIFICAÇÕES

**notification.sent**

Atualiza:

- Central de Notificações
- Analytics

**notification.delivered**

Atualiza:

- Analytics

**notification.failed**

Atualiza:

- Analytics
- Suporte

---

## 15. EVENTOS DE SUPORTE

**ticket.created**

Atualiza:

- Central de Suporte
- Analytics

**ticket.closed**

Atualiza:

- Analytics

---

## 16. EVENTOS DE SEGURANÇA

**fraud.detected**

Atualiza:

- Segurança
- Analytics
- Auditoria

**suspicious_login**

Atualiza:

- Segurança
- RH
- Auditoria

---

## 17. EVENTOS DE IA

**ai.insight.generated**

Atualiza:

- IA & Insights
- Analytics

**ai.alert.generated**

Atualiza:

- Dashboard Corporativo
- Analytics

---

## 18. EVENTOS DE AUDITORIA

Toda ação relevante gera:

- audit.created

Campos obrigatórios:

- Usuário
- Data
- Hora
- IP
- Tenant
- Módulo
- Operação
- Antes
- Depois

---

## 19. EVENTOS DE SISTEMA

- system.backup.completed
- system.backup.failed
- system.integration.failed
- system.integration.restored
- system.maintenance.started
- system.maintenance.finished

---

## 20. REGRA OFICIAL

Todos os módulos da TechDriver devem reagir através de eventos.

Nenhum módulo poderá depender exclusivamente de atualizações manuais para manter consistência dos dados.
