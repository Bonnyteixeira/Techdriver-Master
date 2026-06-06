# 🗄 BANCO_DADOS.md

# Modelagem de Banco de Dados - TechDriver

Versão: 1.0

Status: Planejamento

---

# Objetivo

Definir a estrutura principal do banco de dados da plataforma TechDriver.

A modelagem deve suportar:

* Multi-Tenant
* Franquias
* White Label
* Aplicativo Unificado
* Operações próprias
* Escalabilidade nacional
* Escalabilidade internacional

---

# Estratégia

Banco único com isolamento por:

```sql
tenant_id
```

Todas as tabelas operacionais devem possuir referência ao tenant.

---

# Entidade: Tenants

Representa uma operação.

Tipos:

* Própria
* Franquia
* White Label

Campos:

```text
id
uuid
name
slug
tenant_type
status
created_at
updated_at
```

---

# Entidade: Cities

Representa uma cidade operacional.

Campos:

```text
id
tenant_id
name
state
country
active
created_at
updated_at
```

Regras:

* Uma cidade pertence a um tenant.
* Um tenant pode possuir múltiplas cidades.

---

# Entidade: Users

Tabela principal de autenticação.

Campos:

```text
id
tenant_id
name
email
phone
password_hash
status
created_at
updated_at
```

---

# Entidade: Roles

Perfis de acesso.

Campos:

```text
id
name
description
```

Perfis padrão:

```text
MASTER_ADMIN
TENANT_ADMIN
MANAGER
DRIVER
PASSENGER
```

---

# Entidade: UserRoles

Relacionamento.

Campos:

```text
id
user_id
role_id
```

Permite múltiplos perfis por usuário.

---

# Entidade: Passengers

Dados específicos do passageiro.

Campos:

```text
id
tenant_id
user_id
cpf
birth_date
rating
status
created_at
updated_at
```

---

# Entidade: Drivers

Dados específicos dos motoristas.

Campos:

```text
id
tenant_id
user_id
cpf
rg
cnh_number
cnh_category
cnh_expiration
rating
status
online
created_at
updated_at
```

---

# Entidade: DriverDocuments

Documentos enviados.

Campos:

```text
id
driver_id
document_type
file_url
status
created_at
updated_at
```

Tipos:

```text
CNH
RG
CPF
CRLV
COMPROVANTE_RESIDENCIA
```

---

# Entidade: Vehicles

Veículos dos motoristas.

Campos:

```text
id
tenant_id
driver_id
plate
brand
model
year
color
status
created_at
updated_at
```

---

# Entidade: DriverWallets

Carteira do motorista.

Campos:

```text
id
tenant_id
driver_id
available_balance
pending_balance
blocked_balance
created_at
updated_at
```

---

# Entidade: WalletTransactions

Movimentações financeiras.

Campos:

```text
id
wallet_id
transaction_type
amount
description
created_at
```

---

# Entidade: Rides

Corridas.

Campos:

```text
id
tenant_id
passenger_id
driver_id
origin_address
destination_address
origin_lat
origin_lng
destination_lat
destination_lng
distance
duration
fare
status
requested_at
started_at
finished_at
created_at
updated_at
```

---

# Status das Corridas

```text
REQUESTED
SEARCHING_DRIVER
DRIVER_ASSIGNED
DRIVER_ARRIVING
IN_PROGRESS
COMPLETED
CANCELLED
```

---

# Entidade: RideTracking

Rastreamento da corrida.

Campos:

```text
id
ride_id
latitude
longitude
recorded_at
```

---

# Entidade: RideRatings

Avaliações.

Campos:

```text
id
ride_id
passenger_id
driver_id
score
comment
created_at
```

Escala:

```text
1 a 5 estrelas
```

---

# Entidade: PaymentMethods

Métodos cadastrados.

Campos:

```text
id
passenger_id
type
token
status
created_at
```

Tipos:

```text
PIX
CREDIT_CARD
DEBIT_CARD
```

---

# Entidade: Payments

Pagamentos.

Campos:

```text
id
tenant_id
ride_id
passenger_id
amount
payment_method
status
created_at
updated_at
```

---

# Entidade: WithdrawRequests

Solicitações de saque.

Campos:

```text
id
driver_id
amount
status
requested_at
processed_at
```

Status:

```text
PENDING
APPROVED
REJECTED
PAID
```

---

# Entidade: PricingRules

Regras de tarifação.

Campos:

```text
id
tenant_id
base_fare
price_per_km
price_per_minute
minimum_fare
active
created_at
updated_at
```

---

# Entidade: DriverBillingPlans

Planos financeiros dos motoristas.

Campos:

```text
id
tenant_id
name
billing_type
value
active
created_at
updated_at
```

Tipos:

```text
COMMISSION
DAILY_FEE
MONTHLY_SUBSCRIPTION
HYBRID
```

---

# Entidade: DriverSubscriptions

Assinaturas dos motoristas.

Campos:

```text
id
driver_id
plan_id
started_at
expires_at
status
```

---

# Entidade: Franchisees

Franqueados.

Campos:

```text
id
tenant_id
company_name
document
contact_name
phone
email
status
created_at
updated_at
```

---

# Entidade: WhiteLabels

Operações White Label.

Campos:

```text
id
tenant_id
company_name
domain
primary_color
secondary_color
logo_url
status
created_at
updated_at
```

---

# Entidade: Notifications

Notificações.

Campos:

```text
id
tenant_id
user_id
title
message
read
created_at
```

---

# Entidade: AuditLogs

Auditoria.

Campos:

```text
id
tenant_id
user_id
action
resource
resource_id
ip
created_at
```

---

# Entidade: Settings

Configurações por tenant.

Campos:

```text
id
tenant_id
key
value
created_at
updated_at
```

---

# Relacionamentos Principais

```text
Tenant
 ├── Cities
 ├── Users
 ├── Drivers
 ├── Passengers
 ├── Vehicles
 ├── Rides
 ├── Payments
 ├── Settings
 ├── Notifications
 └── AuditLogs
```

---

# Regras de Banco

RN-BD-001

Toda tabela operacional deve possuir tenant_id.

---

RN-BD-002

Nenhuma consulta pode retornar dados de outro tenant.

---

RN-BD-003

Toda movimentação financeira deve gerar registro de auditoria.

---

RN-BD-004

Toda corrida deve possuir histórico completo.

---

RN-BD-005

Todo motorista deve possuir ao menos um veículo aprovado.

---

RN-BD-006

Todo documento enviado deve ser versionado.

---

# Objetivo Final

Fornecer uma estrutura de banco de dados robusta, escalável e preparada para suportar centenas de cidades, franquias e operações White Label dentro do ecossistema TechDriver.
