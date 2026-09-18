# FINANCIAL_RULES.md

## Regras Financeiras Oficiais da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define todas as regras financeiras da plataforma TechDriver.

Nenhum módulo financeiro poderá operar fora das regras aqui estabelecidas.

---

## 2. PRINCÍPIOS FINANCEIROS

A TechDriver foi projetada para suportar múltiplos modelos de monetização.

Princípios:

- Rastreabilidade
- Auditoria
- Conciliação
- Multi-Tenant
- Automação
- Escalabilidade

---

## 3. REGRA FUNDAMENTAL

**MATRIZ**

A Matriz NÃO participa dos ganhos operacionais das corridas.

A remuneração da Matriz ocorre através de:

- Mensalidade da Franquia
- Licenciamento
- White Label
- Serviços Corporativos

A Matriz não recebe:

- Percentual de Corridas
- Percentual de Serviços
- Percentual do Marketplace

---

## 4. MODELOS DE COBRANÇA DOS MOTORISTAS

A cobrança é definida durante o cadastro da franquia.

### ASSINATURA

Motorista paga valor mensal.

Exemplo: R$ 199/mês

Recebe: 100% das corridas

Receita da Franquia: Mensalidade

### PERCENTUAL

Modelo tradicional.

Exemplo: 20%

- Corrida: R$ 100
- Motorista: R$ 80
- Franquia: R$ 20

### DIÁRIA

Motorista paga diária.

Exemplo: R$ 25/dia

Recebe: 100% das corridas

### HÍBRIDO

Combinação de:

- Diária
- Percentual

Exemplo:

- Diária: R$ 15
- Percentual: 5%

---

## 5. SERVIÇOS PERSONALIZADOS

Cada franquia configura:

- Preço
- Modelo Financeiro
- Distribuição

**Distribuição**

Participantes:

- Motorista
- Franquia

A Matriz: Não participa

**Exemplo**

Serviço: Pet — Valor: R$ 10

Distribuição:

- Motorista 80%
- Franquia 20%

---

## 6. DISTRIBUIÇÃO FINANCEIRA POR MODELO

**ASSINATURA**

- Motorista recebe: 100%
- Franquia recebe: 0% na corrida
- Receita da franquia: Mensalidade

**DIÁRIA**

- Motorista recebe: 100%
- Receita da franquia: Diária

**PERCENTUAL**

Divisão configurável.

**HÍBRIDO**

Combina:

- Diária
- Percentual

**REGRA OBRIGATÓRIA**

A tela de Distribuição Financeira deve adaptar-se automaticamente ao modelo operacional da franquia.

---

## 7. CORRIDAS

Toda corrida gera:

- Receita
- Registro Financeiro
- Evento Contábil
- Analytics

---

## 8. FORMAS DE PAGAMENTO

Suportadas:

- PIX
- Cartão
- Boleto
- Link de Pagamento

---

## 9. MÚLTIPLOS GATEWAYS

A plataforma suporta vários gateways simultaneamente.

Exemplo:

- Gateway A → PIX
- Gateway B → Cartão
- Gateway C → Boleto

---

## 10. CONCILIAÇÃO

Toda transação deve possuir:

- Status
- Gateway
- Valor
- Data
- Comprovante

**Status**

- Pendente
- Aprovado
- Recusado
- Estornado

---

## 11. ESTORNOS

Toda devolução gera:

- Movimento Financeiro
- Log
- Evento
- Auditoria

---

## 12. MARKETPLACE

Receitas:

- Produtos
- Serviços
- Parceiros

A franquia define:

- Percentual
- Comissão
- Repasse

---

## 13. CORPORATIVO

Empresas podem operar:

- Pré-pago
- Pós-pago
- Faturado

**Centros de Custos**

Cada corrida pode ser vinculada a:

- Departamento
- Projeto
- Funcionário

---

## 14. FLUXO DE CAIXA

Registra:

- Entradas
- Saídas
- Transferências
- Estornos

---

## 15. DRE

**Estrutura Oficial**

**Receitas**

- Corridas
- Serviços
- Marketplace
- Corporativo

**Custos**

- Gateway
- Marketing
- Infraestrutura
- Equipe

**Resultado**

- Lucro
- Prejuízo

---

## 15.1. CONTROLADORIA — ESCOPO DO V1 (decisão formal, 2026-09)

O motor de Controladoria implementado (`backend/src/controladoria` —
agregação SQL server-side, DRE gerencial, fluxo de caixa, indicadores,
consolidação Matriz↔Franquias com eliminações intercompany, reconciliação
com a origem, períodos contábeis com fechamento/reabertura auditados) cobre
integralmente a "Estrutura Oficial" da DRE descrita na seção 15.

As seguintes construções contábeis **NÃO fazem parte do V1** e sua ausência
**não compromete** a integridade da DRE, do fluxo de caixa, da reconciliação
nem do fechamento (todos reconciliam contra os módulos de origem sem elas):

| Feature | Situação | Justificativa |
|---|---|---|
| Plano de contas hierárquico | Fora do V1 | A DRE gerencial usa linhas fixas rastreáveis à origem; não há requisito de razão contábil formal / partidas dobradas no modelo de negócio atual. |
| Contas a receber (aging) | Fora do V1 | A receita da plataforma é reconhecida quando a liquidação ocorre na carteira (evento real); não há venda a prazo com carteira de recebíveis. |
| Provisões / competência de provisão | Fora do V1 | Não há passivos provisionáveis modelados (13º, férias, contingências) no domínio atual. |
| Rateio avançado de centro de custo (por % / direcionador) | Fora do V1 | Centro de custo é atribuído 1:1 por lançamento; rateio proporcional pode entrar quando houver demanda real. |

Se qualquer uma passar a ser necessária, deve ser modelada com migration +
teste de reconciliação, **nunca** improvisada no frontend.

## 16. FECHAMENTO FINANCEIRO

Períodos:

- Diário
- Semanal
- Mensal
- Anual

---

## 17. AUDITORIA FINANCEIRA

Toda movimentação gera:

- Usuário
- Data
- Hora
- IP
- Tenant
- Antes
- Depois

---

## 18. ANALYTICS FINANCEIRO

Indicadores:

- Receita
- Ticket Médio
- Corridas
- Serviços
- Marketplace
- Corporativo

---

## 19. IA & INSIGHTS

Consome:

- Receitas
- Custos
- Margens
- DRE
- Fluxo de Caixa

Gera:

- Previsões
- Alertas
- Recomendações

---

## 20. SEGURANÇA FINANCEIRA

Operações críticas exigem:

- MFA
- Permissão Específica
- Auditoria
- Logs

---

## 21. REGRA OFICIAL

Toda movimentação financeira deve obrigatoriamente gerar:

- Registro Financeiro
- Evento
- Analytics
- Auditoria
- Histórico

---

## 22. PREPARAÇÃO PARA PRODUÇÃO

O sistema financeiro deve suportar:

- Milhões de transações
- Múltiplos Gateways
- Múltiplas Franquias
- Múltiplos White Labels
- Conciliação Automática
