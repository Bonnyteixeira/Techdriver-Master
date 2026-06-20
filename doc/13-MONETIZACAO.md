# 💰 13-MONETIZACAO.md

# Estratégia de Monetização – TechDriver

Versão: 2.1

Status: Oficial — modelos implementados no backend (billing-plans, royalties)

Documento Classificado: Estratégico

---

# Visão Geral

O modelo de monetização do TechDriver foi projetado para permitir múltiplas fontes de receita recorrente, reduzindo dependência de um único canal financeiro.

A plataforma deverá gerar receita através de:

* Motoristas
* Franquias
* White Labels
* Operações próprias
* Serviços adicionais
* Recursos Premium

---

# Objetivos

* Construir receita recorrente previsível
* Aumentar escalabilidade financeira
* Diversificar fontes de faturamento
* Reduzir riscos operacionais
* Maximizar retenção de motoristas

---

# Modelo Principal

O TechDriver permitirá que cada operação escolha como deseja monetizar seus motoristas.

---

# Modalidade 1 — Comissão por Corrida

Modelo tradicional.

---

## Funcionamento

A operação recebe um percentual sobre cada corrida concluída.

Exemplo:

```text id="m1a2b3"
Corrida: R$ 20,00

Comissão: 10%

Receita Operação: R$ 2,00

Motorista Recebe: R$ 18,00
```

---

## Vantagens

* Fácil entendimento
* Baixa barreira de entrada
* Escalável

---

# Modalidade 2 — Taxa Diária

Motorista paga valor fixo diário.

---

## Exemplo

```text id="m4c5d6"
Taxa diária: R$ 20,00

Corridas ilimitadas durante o dia
```

---

## Benefícios

* Receita previsível
* Maior retenção de motoristas

---

# Modalidade 3 — Assinatura Mensal

Modelo SaaS para motoristas.

---

## Exemplo

```text id="m7e8f9"
Plano Básico
Plano Profissional
Plano Premium
```

---

## Benefícios

* Receita recorrente
* Menor dependência de volume

---

# Modalidade 4 — Modelo Híbrido

Combinação de modelos.

---

## Exemplo

```text id="m0g1h2"
Assinatura Mensal
+
Comissão Reduzida
```

---

## Exemplo 2

```text id="m3i4j5"
Taxa Diária
+
Comissão Reduzida
```

---

# Configuração por Operação

Cada tenant poderá escolher:

```text id="m6k7l8"
Comissão
Diária
Assinatura
Híbrido
```

Sem impactar outras operações.

---

# Monetização de Franquias

A TechDriver poderá gerar receita através de franquias.

---

# Taxa de Implantação

Cobrada na entrada da franquia.

---

## Inclui

* Treinamento
* Configuração inicial
* Suporte de implantação

---

# Royalties

Implementado via módulo `franchisees` + `royalties`.

Cálculo automático via endpoint `POST /franchisees/royalty/:tenantId/calculate`.

## Modelos

### Percentual

Baseado no faturamento da franquia.

---

### Valor Fixo

Mensal.

---

### Híbrido

Combinação dos dois.

---

# Fundo de Expansão

Opcional.

Destinado a:

* Marketing nacional
* Campanhas institucionais
* Crescimento da marca

---

# Monetização White Label

Clientes White Label utilizarão a infraestrutura TechDriver.

---

# Licença Mensal

Valor recorrente.

---

## Inclui

* Backend
* Aplicativo
* Painel Administrativo
* Infraestrutura

---

# Licença Anual

Plano com desconto.

---

# Receita por Uso

Modelo opcional.

Baseado em:

* Usuários
* Corridas
* Transações

---

# Receita Híbrida White Label

```text id="m9n0o1"
Licença Mensal
+
Percentual de Operação
```

---

# Operações Próprias

A TechDriver poderá operar cidades diretamente.

---

## Fontes de Receita

* Comissão
* Diária
* Assinatura
* Híbrido

---

# Gateway de Pagamento

Implementado com **Asaas** (integração via módulo `webhooks`).

Webhooks recebidos em `POST /webhooks`:

* Pagamento aprovado
* Pagamento recusado
* Saque processado

---

# Receitas Financeiras

Receitas relacionadas aos pagamentos.

## Implementado

* Carteira digital do motorista (módulo `wallets`)
* Saque via PIX (solicitação registrada, processamento via Asaas)

## Possibilidades Futuras

* Intermediação financeira
* Antecipação de recebíveis

---

# Marketplace Futuro

Expansão da plataforma.

---

## Possibilidades

* Oficinas
* Lava-rápidos
* Seguradoras
* Rastreadores
* Peças automotivas

---

# Publicidade

Modelo opcional.

---

## Espaços

* Aplicativo
* Painel do Motorista
* Painel Administrativo

---

# Recursos Premium para Motoristas

---

## Destaque de Perfil

Maior visibilidade.

---

## Relatórios Avançados

Indicadores extras.

---

## Benefícios Exclusivos

Campanhas especiais.

---

# Recursos Premium para Operações

---

## Analytics Avançado

Dashboards estratégicos.

---

## IA Avançada

Relatórios inteligentes.

---

## APIs Premium

Integrações adicionais.

---

# Programa de Indicação

---

## Motoristas

Bonificação por indicação aprovada.

---

## Passageiros

Benefícios por indicação.

---

## Franquias

Comissões por expansão.

---

# Receita Internacional

Preparar modelo para:

* América Latina
* Europa
* América do Norte

---

# Estrutura Financeira SaaS

Receitas classificadas em:

---

## MRR

Receita Recorrente Mensal.

---

## ARR

Receita Recorrente Anual.

---

## Receita Transacional

Corridas.

---

## Receita de Licenciamento

White Labels.

---

## Receita de Franquias

Royalties.

---

# Indicadores Financeiros

Monitorar:

```text id="m2p3q4"
MRR
ARR
LTV
CAC
Churn
Receita Média
Ticket Médio
```

---

# Estratégia de Crescimento

Fase inicial:

```text id="m5r6s7"
Operações Próprias
```

---

Fase intermediária:

```text id="m8t9u0"
Franquias
```

---

Fase avançada:

```text id="m1v2w3"
White Label
```

---

Fase internacional:

```text id="m4x5y6"
Licenciamento Global
```

---

# Regras de Negócio

## RN-MON-001

Toda operação deverá possuir ao menos um modelo de monetização ativo.

---

## RN-MON-002

Cada tenant poderá configurar sua própria estratégia financeira.

---

## RN-MON-003

Toda movimentação financeira deverá ser auditada.

---

## RN-MON-004

Royalties deverão ser calculados automaticamente.

---

## RN-MON-005

Clientes White Label poderão possuir modelos de cobrança distintos.

---

## RN-MON-006

Toda receita deverá ser rastreável.

---

## RN-MON-007

Nenhuma configuração financeira poderá impactar outros tenants.

---

# Objetivo Estratégico

Construir um ecossistema financeiro sustentável e escalável, permitindo que o TechDriver gere receita através de operações próprias, franquias, White Labels e serviços complementares, criando múltiplas fontes de faturamento recorrente e preparando a empresa para expansão nacional e internacional.
