# API_SPECIFICATION.md

## Especificação Oficial de APIs da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define o padrão oficial das APIs da plataforma TechDriver.

Toda comunicação entre:

- Frontend
- Aplicativos Mobile
- Painel Administrativo
- Integrações
- Marketplace
- Corporativo
- IA

ocorre através da API Oficial TechDriver.

---

## 2. PADRÃO OFICIAL

Arquitetura: REST API

Formato: application/json

Versão: /api/v1

Exemplo:

```http
https://api.techdriver.com.br/api/v1
```

---

## 3. AUTENTICAÇÃO

Método: JWT Bearer Token

Header obrigatório:

```http
Authorization: Bearer TOKEN
```

---

## 4. MULTI-TENANT

Toda requisição autenticada deve possuir:

```json
{
  "tenant_id": "uuid"
}
```

Nenhuma API poderá acessar dados de outro tenant.

---

## 5. PADRÃO DE RESPOSTA

**Sucesso**

```json
{
  "success": true,
  "data": {}
}
```

**Erro**

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Descrição"
  }
}
```

---

## 6. STATUS HTTP

- 200 OK
- 201 Created
- 400 Bad Request
- 401 Unauthorized
- 403 Forbidden
- 404 Not Found
- 409 Conflict
- 422 Validation Error
- 500 Internal Error

---

## 7. MÓDULO AUTH

**Login**

```http
POST /auth/login
```

**Logout**

```http
POST /auth/logout
```

**Refresh Token**

```http
POST /auth/refresh
```

**Recuperar Senha**

```http
POST /auth/forgot-password
```

**Redefinir Senha**

```http
POST /auth/reset-password
```

---

## 8. MÓDULO USUÁRIOS

**Listar**

```http
GET /users
```

**Buscar**

```http
GET /users/:id
```

**Criar**

```http
POST /users
```

**Atualizar**

```http
PUT /users/:id
```

**Excluir**

```http
DELETE /users/:id
```

---

## 9. MÓDULO FRANQUIAS

**Listar Franquias**

```http
GET /franchises
```

**Criar Franquia**

```http
POST /franchises
```

**Atualizar**

```http
PUT /franchises/:id
```

**Módulos Liberados**

```http
GET /franchises/:id/modules
```

**Atualizar Módulos**

```http
PUT /franchises/:id/modules
```

---

## 10. MÓDULO MOTORISTAS

**Listar**

```http
GET /drivers
```

**Criar**

```http
POST /drivers
```

**Aprovar**

```http
POST /drivers/:id/approve
```

**Suspender**

```http
POST /drivers/:id/suspend
```

**Documentos**

```http
GET /drivers/:id/documents
```

---

## 11. MÓDULO PASSAGEIROS

**Listar**

```http
GET /passengers
```

**Buscar**

```http
GET /passengers/:id
```

**Bloquear**

```http
POST /passengers/:id/block
```

---

## 12. MÓDULO VEÍCULOS

**Listar**

```http
GET /vehicles
```

**Criar**

```http
POST /vehicles
```

**Aprovar**

```http
POST /vehicles/:id/approve
```

---

## 13. MÓDULO CORRIDAS

**Solicitar Corrida**

```http
POST /rides
```

**Buscar Corrida**

```http
GET /rides/:id
```

**Cancelar**

```http
POST /rides/:id/cancel
```

**Iniciar**

```http
POST /rides/:id/start
```

**Finalizar**

```http
POST /rides/:id/finish
```

---

## 14. MÓDULO MATCHING

**Buscar Motoristas**

```http
POST /matching/search
```

**Despachar Corrida**

```http
POST /matching/dispatch
```

---

## 15. MÓDULO TRACKING

**Atualizar GPS**

```http
POST /tracking/location
```

**Buscar Tracking**

```http
GET /tracking/:rideId
```

---

## 16. MÓDULO CATEGORIAS

**Listar**

```http
GET /categories
```

**Criar**

```http
POST /categories
```

**Atualizar**

```http
PUT /categories/:id
```

---

## 17. MÓDULO SERVIÇOS PERSONALIZADOS

Prefixo `/api/v1`. Painel: papéis Matriz escolhem a franquia por `?tenantId=` / `:tenantId`; papéis de franquia ficam sempre travados no próprio tenant do JWT.

**Painel — serviços**

```http
GET    /custom-services?tenantId=          # lista + motoristasAceitaram, corridas30d, receita30d, ultimoUso
POST   /custom-services/:tenantId          # { nome, descricao?, icone?, cor?, valor, status? }
PATCH  /custom-services/:id                # mesmos campos, todos opcionais
PATCH  /custom-services/:id/status         # { status: ATIVO | INATIVO | ARQUIVADO }  (ARQUIVADO = excluir)
```

`valor` é o preço fixo em R$ (0,01 a 999,99). Criar ativo ou reativar um serviço avisa os motoristas da franquia (notificação + push `SERVICO_PERSONALIZADO`).

**Painel — dashboard**

```http
GET /custom-services/dashboard?tenantId=&de=AAAA-MM-DD&ate=AAAA-MM-DD
```

Padrão: últimos 30 dias; máximo 1 ano (400 se inválido). Devolve receita, divisão motoristas × franquia, corridas com serviço, ticket médio, variação contra o período anterior de mesmo tamanho, adesão de motoristas, evolução (`serie`, por dia/semana/mês conforme o tamanho do período), desempenho por serviço e — só na visão de rede da Matriz — o ranking das franquias.

**App do passageiro**

```http
GET /passengers/me/available-services      # serviços ativos da franquia, para escolher na corrida
```

**App do motorista**

```http
GET /drivers/registration/service-options                  # etapa de serviços do cadastro
GET /motoristas/me/servicos-personalizados/disponiveis     # "Meus serviços": todos os ativos + aceito
PUT /motoristas/me/servicos-personalizados                 # { servicoIds: string[] } — lista completa aceita
```

---

## 18. MÓDULO PAGAMENTOS

**Criar Cobrança**

```http
POST /payments
```

**Buscar Pagamento**

```http
GET /payments/:id
```

**Estornar**

```http
POST /payments/:id/refund
```

---

## 19. MÓDULO FINANCEIRO

**Receitas**

```http
GET /financial/revenue
```

**Despesas**

```http
GET /financial/expenses
```

**Fluxo de Caixa**

```http
GET /financial/cashflow
```

---

## 20. MÓDULO MARKETPLACE

**Produtos**

```http
GET /marketplace/products
```

**Criar Produto**

```http
POST /marketplace/products
```

**Pedidos**

```http
GET /marketplace/orders
```

---

## 21. MÓDULO CORPORATIVO

**Empresas**

```http
GET /corporate/companies
```

**Funcionários**

```http
GET /corporate/employees
```

**Centros de Custo**

```http
GET /corporate/cost-centers
```

---

## 22. MÓDULO PROMOÇÕES

**Cupons**

```http
GET /promotions/coupons
```

**Criar Cupom**

```http
POST /promotions/coupons
```

**Aplicar Cupom**

```http
POST /promotions/apply
```

---

## 23. MÓDULO SUPORTE

**Tickets**

```http
GET /tickets
```

**Criar Ticket**

```http
POST /tickets
```

**Atualizar Ticket**

```http
PUT /tickets/:id
```

---

## 24. MÓDULO NOTIFICAÇÕES

**Enviar**

```http
POST /notifications
```

**Histórico**

```http
GET /notifications
```

---

## 25. MÓDULO ANALYTICS

**Dashboard**

```http
GET /analytics/dashboard
```

**Indicadores**

```http
GET /analytics/kpis
```

---

## 26. MÓDULO IA

**Gerar Insight**

```http
POST /ai/insights
```

**Listar Insights**

```http
GET /ai/insights
```

---

## 27. WEBHOOKS

**Pagamentos**

```http
POST /webhooks/payments
```

**WhatsApp**

```http
POST /webhooks/whatsapp
```

**Marketplace**

```http
POST /webhooks/marketplace
```

---

## 28. HEALTH CHECK

```http
GET /health
```

---

## 29. AUDITORIA

Todos os endpoints devem registrar:

- Usuário
- Tenant
- IP
- Data
- Hora
- Endpoint
- Ação

---

## 30. SEGURANÇA OBRIGATÓRIA

Toda API deve possuir:

- JWT
- RBAC
- Rate Limit
- Logs
- Auditoria
- Validação
- Tenant Isolation

---

## 31. META OFICIAL

- 100% REST
- 100% Multi-Tenant
- 100% Auditável
- 100% Segura
- 100% Escalável
