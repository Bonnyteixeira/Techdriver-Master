# EVENTS_AND_WORKFLOWS.md

## Fluxos Operacionais Oficiais da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define todos os fluxos operacionais da plataforma TechDriver.

Cada fluxo descreve:

- Evento Inicial
- Processamento
- Integrações
- Regras
- Auditoria
- Evento Final

---

## 2. PADRÃO OFICIAL

Todo workflow segue:

```text
Ação
→ Evento
→ Validação
→ Processamento
→ Auditoria
→ Analytics
→ Notificação
→ Encerramento
```

---

## 3. WORKFLOW DE CADASTRO DE FRANQUIA

**Etapa 1**

Matriz cria franquia. Evento: `franchise.created`

**Etapa 2**

Sistema gera:

- Tenant
- Administrador
- Permissões
- Configurações

**Etapa 3**

Administrador recebe:

- Email
- Senha temporária

**Etapa 4**

Franquia acessa sistema. Evento: `franchise.first_access`

**Etapa 5**

Configura:

- Modelo Operacional
- Integrações
- Gateways
- Módulos Liberados

**Encerramento**

`franchise.activated`

---

## 4. WORKFLOW DE CADASTRO DE MOTORISTA

**Etapa 1**

Motorista cria conta. Evento: `driver.registered`

**Etapa 2**

Sistema solicita:

- Documentos
- Foto
- CNH
- CRLV

**Etapa 3**

Validação documental. Evento: `driver.validation_pending`

**Etapa 4**

Aprovação. Evento: `driver.approved`

**Etapa 5**

Motorista entra na operação. Evento: `driver.active`

---

## 5. WORKFLOW DE CADASTRO DE PASSAGEIRO

**Etapa 1**

Passageiro cria conta. Evento: `passenger.registered`

**Etapa 2**

Validação:

- Telefone
- Email

**Encerramento**

`passenger.active`

---

## 6. WORKFLOW DE SOLICITAÇÃO DE CORRIDA

**Etapa 1**

Passageiro solicita corrida. Evento: `ride.requested`

**Etapa 2**

Sistema calcula:

- Categoria
- Tarifa
- Serviços
- Promoções

**Etapa 3**

Despacho é acionado. Evento: `dispatch.started`

---

## 7. WORKFLOW DE MATCHING

Sistema consulta:

- Motoristas Online
- Categoria
- Geofence
- Distância

Evento: `ride.matching`

---

## 8. WORKFLOW DE DESPACHO

Motorista recebe:

- Push
- Alarme Sonoro

Evento: `ride.offered`

---

## 9. WORKFLOW DE ACEITE

Motorista aceita. Evento: `ride.accepted`

Atualizações:

- Passageiro
- Mapa
- Operação Live

---

## 10. WORKFLOW DE CHEGADA

Motorista chega. Evento: `driver.arrived`

Notificação enviada.

---

## 11. WORKFLOW DE INÍCIO

Motorista inicia corrida. Evento: `ride.started`

Tracking ativado.

---

## 12. WORKFLOW DE TRACKING

Atualizações:

- GPS
- Velocidade
- Posição

Evento: `tracking.updated`

---

## 13. WORKFLOW DE FINALIZAÇÃO

Motorista encerra corrida. Evento: `ride.finished`

Sistema calcula:

- Valor
- Tempo
- Distância
- Serviços

---

## 14. WORKFLOW DE PAGAMENTO

Métodos:

- PIX
- Cartão
- Dinheiro
- Carteira

Evento: `payment.created`

---

## 15. PAGAMENTO APROVADO

Evento: `payment.approved`

Atualiza:

- Financeiro
- Analytics
- Relatórios

---

## 16. PAGAMENTO RECUSADO

Evento: `payment.failed`

Sistema:

- Notifica usuário
- Tenta novamente

---

## 17. WORKFLOW DE CANCELAMENTO

Pode ser cancelada por:

- Passageiro
- Motorista
- Sistema

Evento: `ride.cancelled`

---

## 18. WORKFLOW DE SERVIÇOS PERSONALIZADOS

Passageiro seleciona:

- Pet
- Wi-Fi
- Mercado
- Ar Condicionado
- Bagagem

Evento: `service.added`

Atualiza: Valor Corrida (soma o preço fixo de cada serviço)

Do lado do motorista: ao criar ou reativar um serviço, a franquia avisa os motoristas que ainda não o oferecem — notificação in-app + push com `type: SERVICO_PERSONALIZADO`, que abre a tela "Meus serviços" do app.

---

## 19. WORKFLOW DE CUPOM

Passageiro aplica cupom. Evento: `promotion.applied`

Valida:

- Período
- Categoria
- Franquia

---

## 20. WORKFLOW DE MARKETPLACE

Cliente compra produto. Evento: `marketplace.order_created`

Pagamento: `marketplace.payment_approved`

Entrega: `marketplace.order_finished`

---

## 21. WORKFLOW CORPORATIVO

Funcionário solicita corrida. Evento: `corporate.ride_created`

Centro de custo vinculado.

---

## 22. WORKFLOW DE SUPORTE

Usuário abre chamado. Evento: `ticket.created`

Atendimento: `ticket.in_progress`

Encerramento: `ticket.closed`

---

## 23. WORKFLOW DE NOTIFICAÇÕES

Origem: Todos os módulos

Canais:

- Push
- WhatsApp
- SMS
- Email

Evento: `notification.sent`

---

## 24. WORKFLOW DE SEGURANÇA

Detecção:

- Fake GPS
- Root
- Fraude
- Brute Force

Evento: `security.alert`

Ações:

- Bloqueio
- Suspensão
- Auditoria

---

## 25. WORKFLOW FINANCEIRO

Toda movimentação gera: `financial.transaction_created`

Atualiza:

- Financeiro
- Controladoria
- Analytics

---

## 26. WORKFLOW DE AUDITORIA

Toda ação relevante gera: `audit.created`

Campos:

- Usuário
- IP
- Tenant
- Data
- Ação

---

## 27. WORKFLOW DE ANALYTICS

Todos os módulos enviam eventos. Evento: `analytics.event_received`

Atualiza:

- Dashboards
- Indicadores
- KPIs

---

## 28. WORKFLOW DE IA & INSIGHTS

Consome:

- Corridas
- Financeiro
- Marketplace
- Corporativo
- Analytics

Produz:

- Anomalias
- Previsões
- Recomendações

Evento: `insight.generated`

---

## 29. WORKFLOW DE BACKUP

Execução:

- Diária
- Semanal
- Mensal

Evento: `backup.completed`

---

## 30. WORKFLOW DE RECUPERAÇÃO

Disparo: Disaster Recovery

Evento: `recovery.started`

Finalização: `recovery.completed`

---

## 31. EVENTOS GLOBAIS OFICIAIS

- franchise.created
- driver.registered
- driver.approved
- passenger.registered
- ride.requested
- ride.accepted
- ride.started
- ride.finished
- ride.cancelled
- payment.created
- payment.approved
- payment.failed
- service.added
- promotion.applied
- marketplace.order_created
- marketplace.order_finished
- ticket.created
- ticket.closed
- security.alert
- analytics.event_received
- insight.generated

---

## 32. REGRA OFICIAL

Todo workflow da TechDriver obrigatoriamente deve gerar:

- Evento
- Auditoria
- Analytics
- Logs
- Observabilidade

E respeitar:

- Multi-Tenant
- Permissões
- Segurança
- LGPD
