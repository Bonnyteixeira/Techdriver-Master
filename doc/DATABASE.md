# DATABASE.md

## Especificação Oficial do Banco de Dados TechDriver

---

## 1. OBJETIVO

Este documento define a estrutura lógica do banco de dados da plataforma TechDriver.

Todas as entidades, relacionamentos, padrões e regras devem seguir este documento.

---

## 2. PRINCÍPIOS DO BANCO

A arquitetura foi construída para suportar:

- Multi-Tenant
- Franquias
- White Labels
- Escalabilidade
- Auditoria
- Histórico
- Alta Disponibilidade

---

## 3. REGRA PRINCIPAL

Todas as tabelas operacionais devem possuir:

```sql
tenant_id
```

Exceções:

- Países
- Estados
- Configurações Globais
- Logs Globais

**Implementação real (D9).** Schema único (não há schema por tenant), acesso por **TypeORM** com migrations versionadas (`synchronize: false`) e isolamento em duas camadas: escopo por `tenant_id` no código e **Row-Level Security** no Postgres pelas GUCs da transação (`app.current_tenant` e afins). Concorrência resolvida no Postgres (UPDATE condicional, advisory lock, `SKIP LOCKED`), sem trava em Redis. Detalhes, incluindo a busca de proximidade com GIST (fallback `cube`+`earthdistance` enquanto não houver PostGIS — B-06): `doc/ARCHITECTURE.md` §4.1 e ADR-0001.

---

## 4. PADRÕES OBRIGATÓRIOS

Todas as tabelas devem possuir:

```sql
id UUID PRIMARY KEY
created_at TIMESTAMP
updated_at TIMESTAMP
deleted_at TIMESTAMP NULL
created_by UUID NULL
updated_by UUID NULL
```

---

## 5. SOFT DELETE

Nenhum registro operacional poderá ser removido fisicamente.

Utilizar:

```sql
deleted_at
```

Exemplo:

```sql
deleted_at = NULL
```

Registro ativo.

---

## 6. AUDITORIA

Toda alteração deve ser registrada.

Tabela:

- audit_logs

Campos:

```sql
id
tenant_id
user_id
entity
entity_id
action
old_values
new_values
ip_address
created_at
```

---

## 7. ESTRUTURA MULTI-TENANT

### MATRIZ

Tabela:

- companies

### FRANQUIAS

Tabela:

- tenants

Campos:

```sql
id
name
city_id
state_id
status
business_model
monthly_fee
created_at
```

---

## 8. USUÁRIOS

Tabela:

- users

Campos:

```sql
id
tenant_id
name
email
password_hash
role_id
status
last_login
```

---

## 9. PERFIS

Tabela:

- roles

Tabela:

- permissions

Tabela:

- role_permissions

---

## 10. FRANQUIAS

Tabela:

- franchises

Campos:

```sql
id
tenant_id
corporate_name
trade_name
document
city_id
status
```

---

## 11. MOTORISTAS

Tabela:

- drivers

Campos:

```sql
id
tenant_id
name
cpf
phone
email
status
rating
driver_model
```

---

## 12. VEÍCULOS

Tabela:

- vehicles

Campos:

```sql
id
tenant_id
driver_id
category_id
plate
brand
model
year
```

---

## 13. PASSAGEIROS

Tabela:

- passengers

Campos:

```sql
id
name
phone
email
status
rating
```

---

## 14. CATEGORIAS

Tabela:

- categories

Campos:

```sql
id
tenant_id
name
base_fare
price_per_km
price_per_minute
```

---

## 15. CORRIDAS

Tabela:

- rides

Campos:

```sql
id
tenant_id
passenger_id
driver_id
vehicle_id
category_id
status
origin
destination
distance
duration
total_amount
```

---

## 16. TARIFAS DINÂMICAS

Tabela:

- dynamic_pricing_rules

---

## 17. CERCAS GEOGRÁFICAS

Tabela:

- geofences

---

## 18. SERVIÇOS PERSONALIZADOS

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

Não existe tabela `ride_services`: o vínculo é a coluna `corridas.service_option_ids`.

---

## 19. FINANCEIRO

Tabela:

- financial_transactions

Tipos:

- Receita
- Despesa
- Estorno

---

## 20. PAGAMENTOS

Tabela:

- payments

Campos:

```sql
id
tenant_id
ride_id
gateway_id
amount
status
```

---

## 21. GATEWAYS

Tabela:

- payment_gateways

Permite múltiplos gateways simultaneamente.

---

## 22. MARKETPLACE

Tabela:

- marketplace_products

Tabela:

- marketplace_orders

---

## 23. CORPORATIVO

Tabela:

- companies_corporate

Tabela:

- corporate_users

Tabela:

- cost_centers

---

## 24. NOTIFICAÇÕES

Tabela:

- notifications

Tabela:

- notification_logs

---

## 25. ANALYTICS

Tabela:

- analytics_snapshots

Tabela:

- analytics_metrics

---

## 26. IA

Tabela:

- ai_insights

Tabela:

- ai_predictions

---

## 27. SUPORTE

Tabela:

- support_tickets

Tabela:

- ticket_messages

---

## 28. JURÍDICO

Tabela:

- contracts

Tabela:

- licenses

Tabela:

- legal_documents

---

## 29. RH

Tabela:

- employees

Tabela:

- employee_permissions

---

## 30. LOGS DE SEGURANÇA

Tabela:

- security_logs

Tabela:

- login_attempts

Tabela:

- fraud_events

---

## 31. EVENT STORE

Tabela:

- system_events

Todos os eventos da plataforma devem ser registrados.

---

## 32. RELACIONAMENTOS CRÍTICOS

```text
Tenant
 ├─ Drivers
 ├─ Vehicles
 ├─ Categories
 ├─ Services
 ├─ Payments
 ├─ Financial
 ├─ Analytics
 ├─ Marketplace
 └─ Corporate
```

---

## 33. REGRAS DE PERFORMANCE

Criar índices obrigatórios para:

```sql
tenant_id
driver_id
passenger_id
ride_id
status
created_at
```

---

## 34. SEGURANÇA DOS DADOS

Nunca armazenar:

- Senhas em texto puro

Utilizar:

- Argon2

ou

- bcrypt

---

## 35. PREPARAÇÃO PARA PRODUÇÃO

O banco deve suportar:

- Milhões de corridas
- Centenas de franquias
- Milhares de motoristas simultâneos
- Alta disponibilidade
- Backups automáticos
