# 🖥 PAINEL_MASTER.md

# Painel Master Global - TechDriver

Versão: 2.0

Status: Oficial — implementado em React/Vite (frontend/src/modules/)

---

# Visão Geral

O Painel Master é o centro de controle global do ecossistema TechDriver.

Através dele, a TechDriver Holding administra:

* Operações próprias
* Franquias
* White Labels
* Usuários administrativos
* Financeiro global
* Expansão da rede
* Auditoria
* Configurações globais

Nenhuma operação local terá acesso a este painel.

---

# Objetivos

* Centralizar a gestão da plataforma
* Controlar expansão nacional
* Monitorar indicadores globais
* Administrar franquias
* Administrar White Labels
* Garantir governança do ecossistema

---

# Perfil de Acesso

## MASTER_ADMIN

Acesso total.

---

## SUPER_ADMIN

Acesso total com restrições configuráveis.

---

## FINANCIAL_ADMIN

Acesso apenas aos módulos financeiros.

---

## SUPPORT_ADMIN

Acesso operacional e suporte.

---

## AUDITOR_ADMIN

Acesso somente leitura e auditoria.

---

# Dashboard Global

O dashboard deverá apresentar indicadores em tempo real.

---

## Indicadores Operacionais

```text
Total de Operações
Total de Franquias
Total de White Labels
Total de Cidades Ativas
Total de Motoristas
Total de Passageiros
Corridas Hoje
Corridas Mês
```

---

## Indicadores Financeiros

```text
Receita Total
Receita Mensal
Royalties Recebidos
Assinaturas Ativas
Comissões Recebidas
Ticket Médio
```

---

## Indicadores de Crescimento

```text
Novas Cidades
Novas Franquias
Novos White Labels
Novos Motoristas
Novos Passageiros
```

---

# Módulo Operações

Responsável por gerenciar todos os tenants.

---

## Funcionalidades

* Criar operação
* Editar operação
* Suspender operação
* Bloquear operação
* Encerrar operação
* Consultar indicadores

---

# Tipos de Operação

```text
PROPRIA
FRANQUIA
WHITE_LABEL
```

---

# Módulo Franquias

Gestão completa das franquias.

---

## Cadastro

Campos:

```text
Razão Social
Nome Fantasia
CNPJ
Responsável
Telefone
E-mail
Cidade
Estado
```

---

## Gestão

Permitir:

* Aprovar franquia
* Suspender franquia
* Bloquear franquia
* Encerrar franquia
* Alterar contratos

---

## Indicadores

```text
Motoristas
Passageiros
Corridas
Receita
Royalties
```

---

# Módulo White Label

Gestão completa dos clientes White Label.

---

## Funcionalidades

* Criar White Label
* Configurar marca
* Configurar domínio
* Configurar planos
* Monitorar operação

---

## Indicadores

```text
Receita
Usuários
Motoristas
Corridas
Performance
```

---

# Módulo Cidades

Gestão territorial da plataforma.

---

## Funcionalidades

* Criar cidade
* Editar cidade
* Ativar cidade
* Desativar cidade
* Transferir cidade

---

# Regra

Toda cidade deverá estar vinculada a um tenant.

---

# Módulo Financeiro Global

Responsável pelo controle financeiro da TechDriver.

---

## Receitas

```text
Royalties
Licenças
Assinaturas
Comissões
Taxas
```

---

## Relatórios

```text
Receita Diária
Receita Mensal
Receita Anual
Comparativos
```

---

# Módulo Contratos

Gerenciamento contratual.

---

## Tipos

```text
FRANQUIA
WHITE_LABEL
PARCERIA
```

---

## Funcionalidades

* Upload
* Assinatura
* Renovação
* Histórico

---

# Módulo Usuários Administrativos

Gestão dos usuários do Painel Master.

---

## Funcionalidades

* Criar usuário
* Editar usuário
* Bloquear usuário
* Resetar senha

---

## Controle de Permissões

RBAC obrigatório.

---

# Módulo Auditoria

Registro completo das ações.

---

## Auditoria de Login

Registrar:

* Usuário
* Data
* Hora
* IP

---

## Auditoria Operacional

Registrar:

* Alterações
* Aprovações
* Exclusões lógicas
* Configurações

---

## Auditoria Financeira

Registrar:

* Pagamentos
* Saques
* Comissões
* Royalties

---

# Módulo Monitoramento

Visão em tempo real da plataforma.

---

## Indicadores

```text
Usuários Online
Motoristas Online
Corridas Ativas
API Status
Banco de Dados
WebSocket
```

---

# Módulo Expansão & Vendas (expansao-vendas)

Ferramenta para crescimento da rede. Módulo implementado no frontend.

Sub-páginas:

* `franquias/` — cadastro, cobranças, performance, pipeline de vendas
* `white-label/` — clientes ativos, planos, suporte dedicado
* `marketing-corporativo/` — campanhas nacionais
* `prospeccao-corporativa/` — leads e CRM

## CRM de Expansão

Etapas:

```text
Lead → Contato → Apresentação → Negociação → Contrato → Ativação
```

Backend: módulo `/api/v1/leads` e `/api/v1/contracts`.

---

# Módulo Marketing

Gestão de campanhas nacionais.

---

## Funcionalidades

* Cupons globais
* Promoções globais
* Campanhas regionais

---

# Módulo Configurações Globais

Configurações que afetam toda a plataforma.

---

## Tarifação Base

Valores mínimos.

---

## Políticas

* Cadastro
* Segurança
* Auditoria

---

## IA

Parâmetros globais.

---

# Módulo Inteligência Artificial

Módulo backend implementado em `/api/v1/ai`. Fase inicial — estrutura criada, lógica em desenvolvimento.

Recursos planejados:

* Previsão de crescimento e demanda
* Detecção de fraudes
* Relatórios inteligentes com insights operacionais
* Precificação dinâmica (multiplicador já implementado no campo `tarifa_dinamica_multiplicador` da corrida)

---

# Central de Suporte

Atendimento às operações.

---

## Funcionalidades

* Chamados
* Tickets
* Base de conhecimento
* SLA

---

# Sistema de Notificações

Envio de mensagens para:

* Franqueados
* White Labels
* Administradores

---

# Logs do Sistema

Todos os eventos deverão ser registrados.

---

## Eventos Obrigatórios

```text
Login
Logout
Alterações
Pagamentos
Corridas
Criação de Tenant
Criação de Cidade
```

---

# Segurança

Obrigatório:

* JWT
* MFA para administradores
* Logs de auditoria
* Controle granular de permissões
* Rate Limiting

---

# Backup e Recuperação

Funcionalidades:

* Backup manual
* Backup automático
* Histórico de backups
* Recuperação controlada

---

# Regras de Negócio

## RN-PM-001

Somente usuários MASTER_ADMIN podem criar operações.

---

## RN-PM-002

Toda operação deve possuir um tenant.

---

## RN-PM-003

Toda cidade deve estar vinculada a uma operação.

---

## RN-PM-004

Toda movimentação financeira deve gerar auditoria.

---

## RN-PM-005

Nenhuma operação pode alterar configurações globais.

---

## RN-PM-006

Toda suspensão deve ser registrada com motivo.

---

## RN-PM-007

Nenhum dado operacional poderá ser excluído fisicamente.

---

## RN-PM-008

Todas as ações administrativas deverão gerar logs.

---

# Escalabilidade

O Painel Master deverá suportar:

```text
1000+ Operações
5000+ Cidades
100.000+ Motoristas
Milhões de Usuários
```

Sem necessidade de reestruturação.

---

# Objetivo Estratégico

O Painel Master deve ser o cérebro operacional da TechDriver, permitindo controlar toda a rede de franquias, operações próprias e White Labels através de uma única interface centralizada, segura, auditável e preparada para expansão internacional.
