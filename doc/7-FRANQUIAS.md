# 🏢 FRANQUIAS.md

# Sistema de Franquias TechDriver

Versão: 1.0

Status: Oficial

---

# Visão Geral

O módulo de franquias permite que empreendedores operem cidades e regiões utilizando a marca TechDriver, através de uma infraestrutura tecnológica centralizada.

Cada franquia opera de forma independente, porém conectada ao ecossistema global da TechDriver.

---

# Objetivos

* Expansão nacional acelerada
* Padronização operacional
* Crescimento escalável
* Receita recorrente para a franqueadora
* Autonomia operacional para o franqueado

---

# Estrutura Hierárquica

```text
TechDriver Holding
        │
        ├── Franquia Catanduva/SP
        ├── Franquia Araraquara/SP
        ├── Franquia Ribeirão Preto/SP
        └── Franquia N
```

---

# Conceito Operacional

Cada franquia representa uma operação independente dentro do ecossistema TechDriver.

Cada franquia possuirá:

* Motoristas próprios
* Passageiros próprios
* Administradores próprios
* Financeiro próprio
* Relatórios próprios
* Configurações próprias

---

# Criação de Franquia

A criação será realizada exclusivamente pelo Painel Master.

---

# Processo de Criação

Ao aprovar uma nova franquia o sistema deverá:

## Criar Tenant

Gerar ambiente isolado.

---

## Criar Cidade

Associar cidade principal.

---

## Criar Administrador Inicial

Gerar acesso administrativo.

---

## Criar Configurações Padrão

Aplicar parâmetros iniciais.

---

## Criar Estrutura Financeira

Configurar cobrança e repasses.

---

# Dados da Franquia

Campos obrigatórios:

```text
Razão Social
Nome Fantasia
CNPJ
Responsável
Telefone
E-mail
Cidade Principal
Estado
País
```

---

# Status da Franquia

O status da franquia é controlado pelo campo `status` da entidade `Tenant` (TenantStatus):

```text
PENDENTE    — recém criada, aguardando aprovação
EM_ANALISE  — documentação em análise
ATIVO       — operando normalmente
SUSPENSO    — operação temporariamente suspensa (motivo registrado em suspension_reason)
BLOQUEADO   — bloqueada por descumprimento contratual
ENCERRADO   — contrato encerrado (dados preservados, soft delete)
```

---

# Território Operacional

Cada franquia poderá possuir:

* Uma cidade
* Múltiplas cidades
* Região exclusiva

Configurável pela franqueadora.

---

# Administradores da Franquia

Perfis disponíveis (implementados no sistema):

```text
TENANT_ADMIN  — administrador principal da franquia
MANAGER       — gerente operacional
FRANCHISEE    — acesso ao portal do franqueado (dashboard + royalties)
```

---

# Permissões do Franqueado

O franqueado poderá:

* Aprovar motoristas
* Bloquear motoristas
* Configurar tarifas
* Criar promoções
* Visualizar relatórios
* Gerenciar equipe

---

# Limitações do Franqueado

O franqueado NÃO poderá:

* Alterar arquitetura do sistema
* Criar novos tenants
* Acessar outras franquias
* Acessar White Labels
* Acessar Painel Master

---

# Gestão de Motoristas

Cada franquia poderá:

* Aprovar cadastros
* Solicitar documentos
* Bloquear motoristas
* Suspender motoristas

---

# Gestão de Passageiros

A franquia poderá:

* Consultar passageiros locais
* Bloquear usuários
* Analisar avaliações
* Gerenciar suporte

---

# Gestão de Corridas

A franquia poderá:

* Monitorar corridas
* Visualizar mapas
* Analisar cancelamentos
* Gerenciar ocorrências

---

# Gestão Financeira

A franquia possuirá:

* Fluxo de caixa
* Relatórios financeiros
* Controle de comissões
* Controle de assinaturas
* Controle de diárias

---

# Modelos de Cobrança do Motorista

Cada franquia poderá escolher:

## Comissão

Percentual por corrida.

---

## Diária

Valor fixo por dia.

---

## Assinatura

Plano mensal.

---

## Híbrido

Combinação dos modelos.

---

# Royalties

Implementado no módulo `franchisees` + `royalties`.

A TechDriver cobra via endpoints:

```http
GET   /franchisees/royalty/:tenantId           → ver configuração
PATCH /franchisees/royalty/:tenantId           → atualizar %
POST  /franchisees/royalty/:tenantId/calculate → calcular e registrar royalties do período
GET   /franchisees/:tenantId/royalties         → histórico de cobranças
```

Modelos disponíveis:

* Percentual sobre faturamento
* Taxa fixa mensal
* Modelo híbrido

Configuração realizada pelo Painel Master.

---

# Marketing Local

A franquia poderá:

* Criar campanhas
* Distribuir cupons
* Gerenciar promoções

---

# Indicadores da Franquia

Dashboard com:

* Corridas realizadas
* Motoristas ativos
* Passageiros ativos
* Receita
* Ticket médio
* Cancelamentos

---

# Auditoria

Todas as ações da franquia deverão ser registradas.

Exemplos:

* Aprovação de motoristas
* Alteração de tarifas
* Bloqueios
* Pagamentos

---

# Segurança

A franquia acessará apenas:

* Dados próprios
* Usuários próprios
* Corridas próprias

---

# Regras de Negócio

## RN-FRQ-001

Toda franquia deve possuir um tenant ativo.

---

## RN-FRQ-002

Toda franquia deve possuir ao menos uma cidade vinculada.

---

## RN-FRQ-003

Nenhuma franquia poderá acessar dados de outra franquia.

---

## RN-FRQ-004

Toda movimentação financeira deverá ser auditável.

---

## RN-FRQ-005

A TechDriver poderá suspender uma franquia a qualquer momento.

---

## RN-FRQ-006

A suspensão de uma franquia não remove seus dados.

---

## RN-FRQ-007

Toda franquia deverá operar dentro das políticas definidas pela TechDriver.

---

# Expansão

A arquitetura deverá suportar:

* Centenas de franquias
* Milhares de motoristas
* Milhões de passageiros

Sem necessidade de alteração estrutural.

---

# Objetivo Estratégico

Criar uma rede nacional de franquias TechDriver, permitindo crescimento acelerado através de parceiros regionais, mantendo governança centralizada, padronização operacional e escalabilidade tecnológica.
