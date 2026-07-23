# PERMISSIONS.md

## Sistema Oficial de Permissões e Controle de Acesso (ACL/RBAC)

### TechDriver Mobility Platform

---

## 1. OBJETIVO

Este documento define toda a estrutura de permissões da plataforma TechDriver.

Nenhum usuário poderá acessar módulos, páginas ou funcionalidades sem permissão explícita.

---

## 2. PRINCÍPIOS DE SEGURANÇA

A plataforma segue:

- Least Privilege
- Zero Trust
- ACL (Access Control List)
- RBAC (Role Based Access Control)
- Multi-Tenant Security

---

## 3. HIERARQUIA OFICIAL

```text
Super Admin
│
├── Administrador Matriz
│
├── Diretor Operacional
│
├── Diretor Financeiro
│
├── Diretor Comercial
│
├── Diretor Tecnologia
│
├── Jurídico
│
├── RH
│
├── Contabilidade
│
├── Suporte Corporativo
│
└── Franquias
     │
     ├── Administrador Franquia
     ├── Gestor Operacional
     ├── Gestor Financeiro
     ├── Operador
     ├── Atendimento
     └── Suporte Local
```

---

## 4. SUPER ADMIN

**Escopo**

Acesso total.

Pode:

- Visualizar tudo
- Criar tudo
- Editar tudo
- Excluir tudo
- Configurar tudo
- Acessar todos os tenants

---

## 5. ADMINISTRADOR MATRIZ

Pode acessar:

- Todos os módulos
- Todas as franquias
- Toda a rede

Não pode:

- Alterar permissões do Super Admin

---

## 6. DIRETOR OPERACIONAL

Pode acessar:

- Dashboard
- Franquias
- Motoristas
- Passageiros
- Veículos
- Corridas
- Despacho
- Operação Live
- Mapa de Calor
- Analytics Operacional

Não pode:

- Financeiro
- Contabilidade
- Integrações

---

## 7. DIRETOR FINANCEIRO

Pode acessar:

- Financeiro
- Pagamentos
- Controladoria
- Contabilidade
- Analytics Financeiro

Não pode:

- Alterar integrações
- Alterar módulos

---

## 8. DIRETOR COMERCIAL

Pode acessar:

- Franquias
- Marketplace
- Marketing & Promoções
- Corporativo
- Analytics Comercial

---

## 9. DIRETOR DE TECNOLOGIA

Pode acessar:

- Plataforma & Integrações
- Analytics
- IA & Insights
- Segurança
- Logs
- Monitoramento

---

## 10. JURÍDICO

Pode acessar:

- Jurídico & Contratos
- Franquias
- Documentos
- Licenças
- Auditoria Jurídica

Não pode:

- Financeiro
- Pagamentos

---

## 11. RH

Pode acessar:

- Recursos Humanos
- Funcionários
- Permissões
- Auditoria de Usuários

Não pode:

- Financeiro
- Pagamentos
- Integrações

---

## 12. CONTABILIDADE

Pode acessar:

- Contabilidade
- Financeiro
- Controladoria

Somente leitura em:

- Franquias
- Corporativo

---

## 13. SUPORTE CORPORATIVO

Pode acessar:

- Central de Suporte
- Central de Atendimento
- Central de Comunicação
- Central de Notificações

Não pode:

- Excluir dados
- Alterar financeiro

---

## 14. ADMINISTRADOR DE FRANQUIA

Maior nível dentro da franquia.

Pode acessar:

- Todos os módulos liberados para a franquia

Não pode acessar:

- Dados de outras franquias
- Configurações globais da plataforma

---

## 15. GESTOR OPERACIONAL

Pode acessar:

- Motoristas
- Passageiros
- Veículos
- Corridas
- Despacho
- Mapa de Calor
- Operação Live

---

## 16. GESTOR FINANCEIRO

Pode acessar:

- Financeiro
- Pagamentos
- Controladoria

---

## 17. OPERADOR

Pode acessar:

- Corridas
- Motoristas
- Passageiros
- Atendimento

Não pode:

- Excluir registros
- Configurar sistema

---

## 18. ATENDIMENTO

Pode acessar:

- Central de Atendimento
- Passageiros
- Chamados

---

## 19. SUPORTE LOCAL

Pode acessar:

- Central de Suporte
- Central de Atendimento

---

## 20. PERMISSÕES POR AÇÃO

Cada módulo deve possuir:

- Visualizar
- Criar
- Editar
- Excluir
- Exportar
- Importar
- Aprovar
- Bloquear
- Auditar

**Exemplo — Motoristas**

- Visualizar Motoristas
- Criar Motoristas
- Editar Motoristas
- Excluir Motoristas
- Aprovar Motoristas
- Suspender Motoristas

---

## 21. LIBERAÇÃO DE MÓDULOS PARA FRANQUIAS

Durante o Wizard de Cadastro da Franquia, a Matriz define quais módulos estarão disponíveis.

Exemplo:

- ☑ Motoristas
- ☑ Corridas
- ☑ Financeiro
- ☑ Marketplace
- ☒ Corporativo
- ☒ IA & Insights

A franquia só visualizará módulos liberados.

---

## 22. REGRAS DE TENANT

Nenhum usuário poderá acessar:

- Outro tenant
- Outra franquia
- Outro White Label

Mesmo que tente acessar via URL.

---

## 23. AUDITORIA DE PERMISSÕES

Toda alteração gera log:

- Quem alterou
- Data
- Hora
- Perfil
- Permissão
- IP

---

## 24. PERMISSÕES ESPECIAIS

Exigem MFA obrigatório:

- Financeiro
- Pagamentos
- Integrações
- Jurídico
- Super Admin

---

## 25. REGRA OFICIAL

Toda nova funcionalidade criada para a TechDriver deve obrigatoriamente:

- Possuir permissão
- Possuir auditoria
- Possuir validação de tenant
- Possuir registro de acesso
