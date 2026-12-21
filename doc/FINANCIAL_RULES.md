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

**Decisão D1 (2026-11, implementada em DEC-01 — `b22f706`).** O código chegou a dar à Matriz uma fatia de cada corrida (lançamento `ROYALTY_RIDE_SPLIT` e "percentual Matriz" nas Regras Operacionais). Isso foi removido; vale o texto acima:

- a comissão da corrida (definida pela modalidade do motorista, seção 4) fica **inteira com a franquia**; nenhuma corrida gera crédito ou débito em carteira que não seja do motorista, da franquia ou do passageiro;
- nas Regras Operacionais (Gestão Operacional › Repasses) o rateio é motorista + franquia = 100% (padrão de fábrica 80/20); percentual da Matriz diferente de 0 é recusado (400). As regras gravadas antes da decisão tiveram a fatia da Matriz somada à da franquia (migration `1700000290000`);
- gorjeta (100% do motorista), taxa de devolução de objeto esquecido (100% do motorista), serviços personalizados (motorista + franquia) e contestação procedente (estorno de motorista e franquia) também não envolvem a Matriz;
- a Matriz recebe da franquia o **royalty mensal** (RN-MON-004: percentual sobre o faturamento do mês, valor fixo ou os dois — Franquias › Detalhes), a mensalidade e as taxas fixas — cobranças da relação franquia × Matriz, nunca um corte descontado da corrida;
- lançamentos `ROYALTY_RIDE_SPLIT` antigos continuam no razão como histórico: Carteira Matriz, DRE da Matriz e o abatimento do royalty mensal (`RoyaltiesSchedulerService`) seguem lendo o que já aconteceu, mas nenhuma corrida nova gera esse lançamento.

---

## 4. MODELOS DE COBRANÇA DOS MOTORISTAS

As modalidades oferecidas são criadas no cadastro da franquia (`driver_billing_plans`); o motorista **escolhe** a sua no autocadastro e pode consultá-la em "Meu plano" (`motoristas.billing_plan_id`). É essa escolha que rege a comissão; sem ela, vale o plano principal da franquia.

**Em dia (RN-065).** Assinatura e Diária só dão 100% ao motorista com o pagamento em dia: diária `PAGA` para a data do início da viagem (fuso do tenant) e assinatura `ATIVO`, não vencida e sem parcela vencida há mais de 5 dias. Fora disso, e sem plano, a comissão da corrida é o percentual da franquia na Regra Operacional (padrão 20%), registrado na corrida (`comissao_percentual`, `modelo_cobranca`). Motorista de Diária/Híbrido sem a diária do dia paga nem fica online (403 `DIARIA_PENDENTE`).

**Como o motorista paga a franquia.** Diária por Pix gerado no app (RN-081); mensalidade por parcela, em boleto, Pix, crédito ou débito conforme o plano (RN-080 — contexto `MENSALIDADE` do roteador); comissão da corrida em dinheiro debitada da carteira do motorista, com limite de dívida (RN-064).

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

A franquia configura **só o preço**, sempre fixo em reais por corrida. O valor é somado à corrida quando o passageiro escolhe o serviço.

**Distribuição** — segue a modalidade de cobrança do motorista (regra única do sistema; não existe divisão por serviço):

| Modalidade do motorista | Franquia | Motorista |
|---|---|---|
| Comissão (porcentagem) | % acordado no plano do motorista | o restante |
| Híbrido | % acordado no plano (a parte percentual) | o restante |
| Mensalista | 0% | 100% |
| Diarista | 0% | 100% |

A Matriz: **não participa** em nenhuma modalidade.

**Exemplos** — serviço Pet, R$ 10,00:

- Motorista em comissão de 20%: franquia R$ 2,00 · motorista R$ 8,00
- Motorista híbrido com 10%: franquia R$ 1,00 · motorista R$ 9,00
- Motorista mensalista ou diarista: motorista R$ 10,00

**Implementação:** no fechamento da corrida (`CorridasService`), cada serviço usa `BillingPlansService.resolveSplitHerdadoServico` (plano do motorista; sem plano, o plano ativo da franquia; sem nenhum, 100% motorista). O rateio de cada corrida fica gravado em `settlement_outbox.payload.splitsServicosPersonalizados`, que também alimenta o Dashboard do módulo.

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

**Fechamento (RN-063, RN-042, RN-048).** O valor final é calculado só no servidor, pelo trajeto real (trilha de GPS; sem trilha útil, rota real; sem rota, linha reta × 1,3) ou pelo preço travado da cotação quando o trajeto fica dentro da tolerância. Taxa de espera = a fechada no embarque (RN-058); pedágio declarado pelo motorista, limitado ao teto da franquia. A corrida vira `FINALIZADA`, grava os valores e o evento de liquidação (`settlement_outbox`) numa transação única; o repasse motorista/franquia e a cobrança/ajuste no meio de pagamento rodam depois do commit, com retry pelo worker.

---

## 8. FORMAS DE PAGAMENTO

Da **corrida** (`PaymentMethod`, filtradas por `Tenant.enabledPaymentMethods` e pelo que o roteador consegue cobrar — RN-045):

| Método | Como funciona |
|---|---|
| Cartão de crédito / débito | Cadastrado no aparelho pelo SDK do gateway (Stripe é o primeiro adapter completo: SetupIntent/PaymentSheet); o backend guarda só id, bandeira e 4 últimos — PAN e CVV nunca chegam. Pré-autorização pelo valor cotado na solicitação (`AGUARDANDO_PAGAMENTO`), captura no fechamento; diferença por captura parcial, complemento ou estorno parcial (RN-048) |
| Pix | **Pós-pago** (D3): gerado no fechamento pelo valor final, pelo gateway que a regra do tenant definir; validade no servidor (`pix_expira_em`, padrão 15 min); confirmação só por webhook assinado ou consulta ao gateway. Pix vencido em aberto bloqueia nova corrida (RN-079) |
| Dinheiro | Só com "aceito pagar em dinheiro" do passageiro. O motorista confirma o recebimento (troco calculado no servidor) ou registra "não pagou" (RN-064) |
| Carteira | Saldo do passageiro reservado na confirmação e debitado pelo valor final na liquidação (F6-04) |

**Boleto não existe na corrida** (CAP-13 — erro explícito). Boleto só na **mensalidade do motorista** (contexto `MENSALIDADE`, RN-080), junto com Pix, crédito e débito. **Link de pagamento não existe** no código.

---

## 9. MÚLTIPLOS GATEWAYS

A plataforma suporta vários gateways simultaneamente, sempre pelo **Motor de Roteamento** (D2 — `PaymentRouterService` + `IPaymentProvider`; nenhum código de negócio chama um gateway direto). A regra de roteamento é por tenant + contexto (`CORRIDA`; `MENSALIDADE`, que cobre também a diária por Pix; `SAQUE` para o repasse ao motorista) + método, com cadeia de até 4 gateways; `tenant_id NULL` é o padrão da Matriz. Sem regra para o par contexto/método a operação é recusada ("nenhum gateway configurado"), nunca cai num gateway fixo.

Exemplo:

- CORRIDA / CARTAO_CREDITO → Stripe
- CORRIDA / PIX → gateway Pix da regra (Mercado Pago, Asaas, Efí, Pagar.me, PagBank ou Stripe)
- MENSALIDADE / BOLETO → gateway com boleto

Falha do gateway segue RN-047: recusa do meio de pagamento → `RECUSADO`, sem tentar outro; erro de configuração anterior ao envio → próximo da cadeia; resultado incerto → `PROCESSANDO` + conciliação, nunca failover. Em produção, sem credencial ou com gateway de sandbox a operação é recusada (RN-049). Toda operação leva chave de idempotência e todo webhook é deduplicado (`webhook_events`, RN-051).

---

## 10. CONCILIAÇÃO

Toda transação deve possuir:

- Status
- Gateway
- Valor
- Data
- Comprovante

**Status reais** (`payments.status`): `PENDENTE`, `PROCESSANDO` (resultado incerto, em conciliação), `AUTORIZADO` (cartão pré-autorizado), `APROVADO`, `RECUSADO`, `CANCELADO`, `ESTORNADO`, `ESTORNADO_PARCIAL`, `ESTORNO_PENDENTE` (estorno com retry) e `EXPIRADO` (Pix vencido).

**Comprovante (DOC-08).** Não existe arquivo de comprovante por transação de pagamento. O que comprova cada transação é o registro em `payments`: gateway usado (`tenant_payment_provider_id`), id da cobrança no gateway (`external_id`, mais `external_ids_anteriores` nas novas tentativas), valores autorizado/capturado/estornado e o ajuste do fechamento (`ajuste_*`), consultáveis no painel (Pagamentos) e conciliáveis contra o gateway. Para o passageiro, o comprovante da corrida é o **recibo gerado pelo servidor** (RN-069 — `GET /corridas/:id/recibo`, enviado por e-mail no fechamento, composição que fecha com o total). Saque do motorista guarda o comprovante da transferência (`withdrawal_requests.comprovante_url`) quando o gateway devolve um.

---

## 11. ESTORNOS

Toda devolução gera:

- Movimento Financeiro
- Log
- Evento
- Auditoria

Estorno que falha no gateway fica `ESTORNO_PENDENTE` com retry e recuo, nunca `ESTORNADO` sem confirmação (RN-052); disputa (chargeback) não é estorno. Pix pago depois do cancelamento ou em duplicidade é devolvido automaticamente. Contestação procedente (RN-068) reembolsa na carteira do passageiro, debitando motorista e franquia na proporção do que cada um recebeu.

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
