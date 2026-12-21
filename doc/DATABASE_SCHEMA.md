# DATABASE_SCHEMA.md

## Esquema Oficial de Banco de Dados da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define a estrutura oficial do banco de dados da plataforma TechDriver.

Banco oficial: PostgreSQL

ORM oficial: **TypeORM** (`synchronize: false`, schema evolui só por migrations versionadas em `backend/src/database/migrations/`). Este documento citava Prisma como oficial na versão original — decisão revista em `doc/ROADMAP.md` Fase 0: o código real usa TypeORM desde o início do projeto, e é ele que fica canônico daqui pra frente. O restante deste documento (modelagem, tabelas, relações) permanece válido — só a camada de acesso a dados mudou de nome.

Arquitetura: Multi-Tenant

---

## 2. REGRA FUNDAMENTAL

Toda tabela operacional deverá possuir:

```sql
id UUID PRIMARY KEY
tenant_id UUID NOT NULL
created_at TIMESTAMP
updated_at TIMESTAMP
deleted_at TIMESTAMP NULL
```

---

## 3. TENANTS

Tabela: `tenants`

Objetivo: representa cada operação independente da plataforma.

Campos:

```sql
id UUID PK
name VARCHAR(255)
type VARCHAR(50) -- FRANQUIA, MATRIZ, WHITE_LABEL
status VARCHAR(50)
created_at
updated_at
```

---

## 4. FRANQUIAS

Tabela: `franchises`

Campos:

```sql
id UUID PK
tenant_id UUID FK
name
corporate_name
document
phone
email
country
state
city
zip_code
status
```

---

## 5. USUÁRIOS

Tabela: `users`

Campos:

```sql
id UUID PK
tenant_id UUID FK
name
email
phone
password_hash
role
status
last_login
```

Role: enum canônico é `backend/src/roles/roles.enum.ts` (não a lista abaixo — ver reconciliação em `doc/ROADMAP.md` Fase 0):

- MASTER_ADMIN
- SUPER_ADMIN
- FINANCIAL_ADMIN
- SUPPORT_ADMIN
- AUDITOR_ADMIN
- TENANT_ADMIN
- MANAGER
- FRANCHISEE
- DRIVER
- PASSENGER

A lista original deste documento (MASTER, FRANQUEADO, OPERADOR, SUPORTE, RH, FINANCEIRO, CONTABILIDADE, JURIDICO) descrevia cargos de negócio, não valores de enum de autenticação — hoje isso é modelado como **Cargo** (`backend/src/admin-cargos`), uma camada de permissão granular por módulo/subpágina que qualquer usuário `TENANT_ADMIN`/franquia pode ter atribuída por cima do `role` base. Ver `doc/PERMISSIONS.md` para o mapeamento completo.

---

## 6. PERMISSÕES

Tabela: `permissions`

Campos:

```sql
id
module
action
```

---

## 7. USER_PERMISSIONS

Tabela: `user_permissions`

Relacionamento:

```sql
user_id
permission_id
```

---

## 8. MOTORISTAS

Tabela: `drivers`

Campos:

```sql
id
tenant_id
name
cpf
birth_date
phone
email
rating
status
```

Status:

- PENDENTE
- APROVADO
- SUSPENSO
- BLOQUEADO

---

## 9. DOCUMENTOS MOTORISTA

Tabela: `driver_documents`

Campos:

```sql
driver_id
document_type
file_url
expiration_date
status
```

---

## 10. VEÍCULOS

Tabela: `vehicles`

Campos:

```sql
id
tenant_id
driver_id
plate
brand
model
year
color
category_id
status
```

---

## 11. PASSAGEIROS

Tabela: `passengers`

Campos:

```sql
id
tenant_id
name
phone
email
rating
status
```

---

## 12. CATEGORIAS

Tabela: `categories`

Campos:

```sql
id
tenant_id
name
description
base_fare
km_rate
minute_rate
active
```

---

## 13. SERVIÇOS PERSONALIZADOS

Tabela: `custom_services` (um serviço por franquia)

```sql
id
tenant_id
nome
descricao
icone            -- nome do ícone (o mesmo usado no app)
cor
ordem
status           -- ATIVO | INATIVO | ARQUIVADO (excluir = arquivar)
disponibilidade  -- sempre AMBOS (passageiro escolhe, motorista aceita)
config           -- JSONB: { "precificacao": { "tipo": "FIXO", "valor": 8.00 } }
created_at
updated_at
```

Colunas legadas, não usadas pelo modelo atual: `nome_interno`, `codigo`, `categoria_id`, `utilizacao`, `receita`. As métricas reais vêm do fechamento das corridas.

Tabela: `driver_service_options` — serviços que cada motorista aceitou oferecer

```sql
id
tenant_id
driver_id
service_option_id   -- custom_services.id
active
```

Vínculo com a corrida: `corridas.service_option_ids` (JSONB, ids escolhidos pelo passageiro). O rateio cobrado de cada serviço fica em `settlement_outbox.payload.splitsServicosPersonalizados`.

---

## 14. CORRIDAS

Tabela: `rides`

Campos:

```sql
id
tenant_id
passenger_id
driver_id
vehicle_id
category_id
status
origin_lat
origin_lng
destination_lat
destination_lng
distance
duration
estimated_price
final_price
```

Status: enum canônico é `backend/src/corridas/entities/corrida.entity.ts` (não a lista abaixo — ver reconciliação em `doc/ROADMAP.md` Fase 0):

- SOLICITADA
- BUSCANDO_MOTORISTA
- MOTORISTA_ACEITO
- MOTORISTA_A_CAMINHO
- MOTORISTA_CHEGOU
- EM_ANDAMENTO
- FINALIZADA
- CANCELADA (pode ocorrer a partir de qualquer estado anterior à finalização)

---

## 15. RIDE_SERVICES

Tabela: `ride_services` — **não existe na implementação.** A corrida guarda os serviços escolhidos em `corridas.service_option_ids` (ver §13).

Relaciona: corrida e serviços personalizados

---

## 16. RIDE_TRACKING

Tabela: `ride_tracking`

Campos:

```sql
ride_id
lat
lng
speed
heading
timestamp
```

---

## 17. AVALIAÇÕES

Tabela: `ratings`

Campos:

```sql
ride_id
passenger_id
driver_id
score
comment
```

---

## 18. PAGAMENTOS

Tabela: `payments`

Campos:

```sql
id
tenant_id
ride_id
amount
method
status
gateway_reference
```

Métodos:

- PIX
- CARD
- CASH
- WALLET

---

## 19. ESTORNOS

Tabela: `refunds`

Campos:

```sql
payment_id
amount
reason
status
```

---

## 20. CARTEIRA PASSAGEIRO

Tabela: `wallets`

Campos:

```sql
owner_id
owner_type
balance
```

---

## 21. MOVIMENTAÇÕES

Tabela: `wallet_transactions`

Campos:

```sql
wallet_id
type
amount
description
```

---

## 22. CUPONS

Tabela: `coupons`

Campos:

```sql
id
tenant_id
code
discount_type
discount_value
start_date
end_date
active
```

---

## 23. CASHBACK

Tabela: `cashbacks`

Campos:

```sql
passenger_id
amount
source
```

---

## 24. MARKETPLACE_PRODUTOS

Tabela: `marketplace_products`

Campos:

```sql
id
tenant_id
name
description
price
stock
active
```

---

## 25. MARKETPLACE_PEDIDOS

Tabela: `marketplace_orders`

Campos:

```sql
id
tenant_id
customer_id
status
total
```

---

## 26. CORPORATIVO_EMPRESAS

Tabela: `corporate_companies`

Campos:

```sql
id
tenant_id
name
document
contract_status
```

---

## 27. CORPORATIVO_FUNCIONARIOS

Tabela: `corporate_employees`

Campos:

```sql
company_id
name
email
cost_center
```

---

## 28. CENTROS DE CUSTO

Tabela: `cost_centers`

Campos:

```sql
id
company_id
name
code
```

---

## 29. TICKETS

Tabela: `support_tickets`

Campos:

```sql
id
tenant_id
opened_by
assigned_to
status
priority
```

---

## 30. MENSAGENS DE TICKET

Tabela: `ticket_messages`

Campos:

```sql
ticket_id
sender_id
message
```

---

## 31. NOTIFICAÇÕES

Tabela: `notifications`

Campos:

```sql
id
tenant_id
user_id
type
title
message
read
```

---

## 32. AUDITORIA

Tabela: `audit_logs`

Campos:

```sql
id
tenant_id
user_id
module
action
record_id
ip
user_agent
timestamp
```

---

## 33. FRAUDES

Tabela: `fraud_events`

Campos:

```sql
id
tenant_id
user_id
event_type
severity
details
```

---

## 34. CONFIGURAÇÕES

Tabela: `settings`

Campos:

```sql
tenant_id
key
value
```

---

## 35. INTEGRAÇÕES

Tabela: `integrations`

Campos:

```sql
tenant_id
provider
api_key
active
```

---

## 36. IA INSIGHTS

Tabela: `ai_insights`

Campos:

```sql
tenant_id
title
description
severity
generated_at
```

---

## 37. ANALYTICS SNAPSHOTS

Tabela: `analytics_snapshots`

Objetivo: histórico de indicadores para dashboards.

---

## 38. ÍNDICES OBRIGATÓRIOS

Todas as tabelas operacionais:

```sql
INDEX tenant_id
INDEX created_at
```

Corridas:

```sql
INDEX status
INDEX driver_id
INDEX passenger_id
```

Pagamentos:

```sql
INDEX ride_id
INDEX status
```

---

## 39. SOFT DELETE

Padrão oficial:

```sql
deleted_at TIMESTAMP NULL
```

Nenhum registro deverá ser removido fisicamente.

---

## 40. REGRA OFICIAL

Todos os relacionamentos devem respeitar:

- Tenant Isolation
- Integridade Referencial
- Auditoria
- LGPD
- Escalabilidade

---

## 41. META OFICIAL TECHDRIVER

- 100% Multi-Tenant
- 100% Auditável
- 100% Escalável
- 100% Compatível com TypeORM
- 100% Compatível com PostgreSQL

---

Documento concluído — DATABASE_SCHEMA.md

Próximo documento recomendado: **PERMISSIONS_MATRIX.md** — matriz completa de permissões dos perfis (Master, Franqueado, Operador, RH, Financeiro, Jurídico, Contabilidade, Suporte etc.), definindo exatamente quem pode visualizar, criar, editar e excluir em cada um dos 30 módulos da TechDriver. Isso fecha o modelo de segurança e governança da plataforma.
