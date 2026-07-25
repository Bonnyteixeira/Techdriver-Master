# PERMISSIONS_MATRIX.md

## Matriz Oficial de Permissões e Controle de Acesso da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define todas as permissões da plataforma TechDriver.

> **Reconciliação (`doc/ROADMAP.md` Fase 0)**: os "Perfis" desta matriz (DIRETORIA, GERENTE_FRANQUIA, DESPACHADOR, ATENDENTE, RH, JURÍDICO, CONTABILIDADE, ANALISTA...) não são valores de `role` de autenticação — são exemplos de **Cargo** (`backend/src/admin-cargos`), a camada de permissão granular por módulo/subpágina atribuída por cima do `role` base de um usuário. O enum de `role` canônico, usado pelos guards reais (`RolesGuard`, `@Roles()`), é `backend/src/roles/roles.enum.ts`: `MASTER_ADMIN`, `SUPER_ADMIN`, `FINANCIAL_ADMIN`, `SUPPORT_ADMIN`, `AUDITOR_ADMIN`, `TENANT_ADMIN`, `MANAGER`, `FRANCHISEE`, `DRIVER`, `PASSENGER`. Ver `doc/PERMISSIONS.md` para a explicação completa da reconciliação `role` × `Cargo`.

Objetivos:

- Controle de acesso
- Segurança
- Governança
- Segregação de funções
- Proteção Multi-Tenant
- Conformidade LGPD

---

## 2. MODELO DE CONTROLE

A plataforma utiliza: RBAC (Role Based Access Control)

Cada usuário recebe:

- Perfil
- Permissões
- Escopo

---

## 3. PERFIS OFICIAIS

- MASTER
- DIRETORIA
- FRANQUEADO
- GERENTE_FRANQUIA
- OPERADOR
- FINANCEIRO
- CONTABILIDADE
- RH
- JURIDICO
- SUPORTE
- ANALISTA
- ATENDENTE
- DESPACHADOR

---

## 4. NÍVEIS DE PERMISSÃO

Cada módulo possui:

- VIEW
- CREATE
- EDIT
- DELETE
- EXPORT
- APPROVE
- CONFIGURE

---

## 5. PERFIL MASTER

**Escopo**

Toda Plataforma

**Permissões**

100% Total

**Pode**

- Criar Franquias
- Excluir Franquias
- Gerenciar Tenant
- Gerenciar Módulos
- Gerenciar Integrações
- Visualizar Rede Completa
- Visualizar Financeiro Global
- Visualizar Analytics Global
- Gerenciar Usuários

---

## 6. PERFIL DIRETORIA

**Escopo**

Toda Rede

**Pode**

- Visualizar Tudo
- Exportar Tudo
- Analytics Global
- DRE Global

**Não pode**

- Excluir Franquias
- Alterar Estrutura Técnica

---

## 7. PERFIL FRANQUEADO

**Escopo**

Próprio Tenant

**Pode**

- Gerenciar Operação
- Motoristas
- Passageiros
- Corridas
- Marketplace
- Financeiro

**Não pode**

- Visualizar Outros Tenants
- Alterar Sistema Global

---

## 8. PERFIL GERENTE_FRANQUIA

**Escopo**

Própria Franquia

**Pode**

- Operação
- RH
- Atendimento
- Corridas

**Não pode**

- Integrações
- Financeiro Estratégico
- Configuração Global

---

## 9. PERFIL OPERADOR

**Escopo**

Operação Diária

**Pode**

- Ver Corridas
- Ver Motoristas
- Ver Passageiros
- Ver Atendimento

**Não pode**

- Excluir
- Financeiro
- Configurações

---

## 10. PERFIL DESPACHADOR

**Pode**

- Central de Despacho
- Corridas
- Matching
- Motoristas

**Não pode**

- Financeiro
- Marketplace
- Configurações

---

## 11. PERFIL ATENDENTE

**Pode**

- Central de Atendimento
- Central de Suporte
- Passageiros
- Solicitações

**Não pode**

- Financeiro
- Integrações
- Analytics

---

## 12. PERFIL SUPORTE

**Pode**

- Tickets
- Ocorrências
- Monitoramento
- Logs Operacionais

**Não pode**

- Dados Financeiros
- Configurações Críticas

---

## 13. PERFIL RH

**Pode**

- Funcionários
- Cargos
- Permissões
- Documentação

**Não pode**

- Financeiro
- Integrações
- Pagamentos

---

## 14. PERFIL JURÍDICO

**Pode**

- Contratos
- Documentos
- Licenças
- Compliance

**Não pode**

- Financeiro
- Corridas
- Marketplace

---

## 15. PERFIL FINANCEIRO

**Pode**

- Financeiro
- Pagamentos
- Receitas
- Despesas
- Fluxo de Caixa

**Não pode**

- Configurações Técnicas
- Integrações

---

## 16. PERFIL CONTABILIDADE

**Pode**

- DRE
- Tributos
- Relatórios
- Exportações

**Não pode**

- Corridas
- Motoristas
- Marketplace

---

## 17. PERFIL ANALISTA

**Pode**

- Analytics
- BI
- Dashboards
- Indicadores

**Não pode**

- Excluir Registros
- Configurações

---

## 18. MÓDULO DASHBOARD CORPORATIVO

| Perfil     | Acesso  |
| ---------- | ------- |
| Master     | Total   |
| Diretoria  | Total   |
| Franqueado | Tenant  |
| Gerente    | Tenant  |
| Operador   | Leitura |

---

## 19. MÓDULO FRANQUIAS

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| Diretoria  | Leitura   |
| Franqueado | Própria   |
| Demais     | Nenhuma   |

---

## 20. MÓDULO MOTORISTAS

| Perfil      | Permissão    |
| ----------- | ------------ |
| Master      | Total        |
| Franqueado  | Total Tenant |
| Gerente     | Total Tenant |
| Operador    | Leitura      |
| Atendimento | Leitura      |

---

## 21. MÓDULO PASSAGEIROS

| Perfil      | Permissão    |
| ----------- | ------------ |
| Master      | Total        |
| Franqueado  | Total Tenant |
| Operador    | Leitura      |
| Atendimento | Leitura      |

---

## 22. MÓDULO VEÍCULOS

| Perfil     | Permissão    |
| ---------- | ------------ |
| Master     | Total        |
| Franqueado | Total Tenant |
| Operador   | Leitura      |

---

## 23. MÓDULO CORRIDAS

| Perfil      | Permissão |
| ----------- | --------- |
| Master      | Total     |
| Franqueado  | Total     |
| Despachador | Total     |
| Operador    | Leitura   |

---

## 24. MÓDULO FINANCEIRO

| Perfil        | Permissão |
| ------------- | --------- |
| Master        | Total     |
| Diretoria     | Total     |
| Financeiro    | Total     |
| Contabilidade | Leitura   |

---

## 25. MÓDULO PAGAMENTOS

| Perfil        | Permissão |
| ------------- | --------- |
| Master        | Total     |
| Financeiro    | Total     |
| Contabilidade | Leitura   |

---

## 26. MÓDULO CONTROLADORIA

| Perfil        | Permissão |
| ------------- | --------- |
| Master        | Total     |
| Diretoria     | Total     |
| Financeiro    | Total     |
| Contabilidade | Total     |

---

## 27. MÓDULO MARKETPLACE

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| Franqueado | Total     |
| Gerente    | Total     |

---

## 28. MÓDULO ANALYTICS

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| Diretoria  | Total     |
| Analista   | Total     |
| Franqueado | Tenant    |

---

## 29. MÓDULO IA & INSIGHTS

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| Diretoria  | Total     |
| Franqueado | Tenant    |

---

## 30. MÓDULO SEGURANÇA

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| Suporte    | Leitura   |
| Franqueado | Tenant    |

---

## 31. MÓDULO RH

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| RH         | Total     |
| Franqueado | Leitura   |

---

## 32. MÓDULO JURÍDICO

| Perfil    | Permissão |
| --------- | --------- |
| Master    | Total     |
| Jurídico  | Total     |
| Diretoria | Leitura   |

---

## 33. MÓDULO CENTRAL DE DESPACHO

| Perfil      | Permissão |
| ----------- | --------- |
| Master      | Total     |
| Despachador | Total     |
| Operador    | Leitura   |

---

## 34. MÓDULO CENTRAL DE ATENDIMENTO

| Perfil      | Permissão |
| ----------- | --------- |
| Atendimento | Total     |
| Operador    | Leitura   |
| Franqueado  | Leitura   |

---

## 35. MÓDULO CENTRAL DE SUPORTE

| Perfil      | Permissão |
| ----------- | --------- |
| Suporte     | Total     |
| Atendimento | Parcial   |

---

## 36. MÓDULO CENTRAL OPERAÇÃO LIVE

| Perfil      | Permissão |
| ----------- | --------- |
| Master      | Total     |
| Operador    | Total     |
| Despachador | Total     |

---

## 37. MÓDULO MARKETING & PROMOÇÕES

| Perfil     | Permissão |
| ---------- | --------- |
| Master     | Total     |
| Franqueado | Total     |
| Gerente    | Total     |

---

## 38. MÓDULO PLATAFORMA & INTEGRAÇÕES

| Perfil    | Permissão |
| --------- | --------- |
| Master    | Total     |
| Diretoria | Leitura   |

---

## 39. REGRA MULTI-TENANT

Usuários de franquia nunca podem visualizar dados de outro tenant.

Obrigatório em:

- API
- Frontend
- Banco
- Analytics
- Relatórios

---

## 40. AUDITORIA DE PERMISSÕES

Toda ação deve registrar:

- Usuário
- Perfil
- Permissão
- Módulo
- Data
- Hora
- IP

---

## 41. HERANÇA DE PERMISSÕES

```text
Master
↓
Diretoria
↓
Franqueado
↓
Gerente
↓
Operacional
```

Permissões superiores não podem ser removidas por perfis inferiores.

---

## 42. REGRA DE SEGURANÇA

Nenhum usuário poderá:

- Acessar módulo não liberado
- Acessar tenant diferente
- Executar ação sem permissão
- Alterar permissões próprias

---

## 43. WIZARD DE FRANQUIA

No cadastro de franquia deverá existir:

- Seleção de módulos
- Seleção de permissões
- Seleção de usuários iniciais
- Plano contratado

---

## 44. META OFICIAL

- 100% RBAC
- 100% Auditável
- 100% Multi-Tenant
- 100% Seguro
- 100% Escalável
