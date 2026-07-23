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
