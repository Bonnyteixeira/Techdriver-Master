# 🗄 BANCO_DADOS.md

# Modelagem de Banco de Dados - TechDriver

Versão: 2.0

Status: Implementado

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

# Roles (enum na tabela users)

Não existe tabela separada de roles. O campo `role` é um enum direto na entidade `users`.

Cada usuário possui exatamente **um** role:

```text
MASTER_ADMIN     — controle total global (sem tenant_id)
SUPER_ADMIN      — acesso global com restrições configuráveis (sem tenant_id)
FINANCIAL_ADMIN  — acesso apenas ao financeiro global (sem tenant_id)
SUPPORT_ADMIN    — acesso operacional e suporte (sem tenant_id)
AUDITOR_ADMIN    — leitura e auditoria global (sem tenant_id)
TENANT_ADMIN     — administrador de uma operação/franquia/white-label
MANAGER          — gerente dentro de um tenant
FRANCHISEE       — portal do franqueado
DRIVER           — motorista (app mobile)
PASSENGER        — passageiro (app mobile)
```

Roles de nível global (`MASTER_ADMIN`, `SUPER_ADMIN`, `FINANCIAL_ADMIN`, `SUPPORT_ADMIN`, `AUDITOR_ADMIN`) têm `tenant_id = null`.

> **Nota sobre multi-perfil (RN-006):** O app mobile suporta que o mesmo e-mail atue como passageiro e motorista, porém através de dois registros separados: a entidade `passageiros` e a entidade `motoristas`, ambas referenciando o mesmo `user_id`. A troca de perfil no app alterna a visão, não o role do usuário.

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

# Entidade: Corridas

Tabela: `corridas`

Campos:

```text
id                          uuid PK
tenant_id                   uuid — isolamento por operação
passageiro_id               uuid
motorista_id                uuid (nullable — ainda não atribuído)
veiculo_id                  uuid (nullable)
status                      enum CorridaStatus
origem_endereco             text
origem_lat / origem_lng     decimal(10,7)
destino_endereco            text
destino_lat / destino_lng   decimal(10,7)
distancia_km                decimal(8,2)
duracao_minutos             int
tarifa_base                 decimal(10,2)
tarifa_dinamica_multiplicador decimal(4,2) default 1
valor_total                 decimal(10,2)
comissao_plataforma         decimal(10,2)
valor_motorista             decimal(10,2)
pagamento_metodo            enum PagamentoMetodo
pagamento_status            enum PagamentoStatus
rating_passageiro           decimal(2,1)
rating_motorista            decimal(2,1)
comentario_passageiro       text
cancelamento_motivo         enum CancelamentoMotivo
cancelamento_descricao      text
aceito_at / iniciado_at / finalizado_at / cancelado_at  timestamps
created_at / updated_at
```

Enums relacionados:

```text
PagamentoMetodo: PIX | CARTAO_CREDITO | CARTAO_DEBITO | CARTEIRA_DIGITAL | DINHEIRO
PagamentoStatus: PENDENTE | APROVADO | RECUSADO | ESTORNADO
CancelamentoMotivo: PASSAGEIRO_CANCELOU | MOTORISTA_CANCELOU | TEMPO_ESGOTADO |
                    PROBLEMA_TECNICO | MOTORISTA_NAO_ENCONTRADO
```

---

# Status das Corridas

```text
SOLICITADA          — corrida criada pelo passageiro
BUSCANDO_MOTORISTA  — sistema procurando motorista disponível
MOTORISTA_ACEITO    — motorista aceitou a corrida
MOTORISTA_A_CAMINHO — motorista se deslocando até o passageiro
MOTORISTA_CHEGOU    — motorista chegou ao ponto de embarque
EM_ANDAMENTO        — corrida em execução
FINALIZADA          — corrida concluída com sucesso
CANCELADA           — cancelada pelo passageiro, motorista ou sistema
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
