# PRD.md — TechDriver Mobile

**Product Requirements Document**
**Versão:** 2.1
**Status:** Aprovado para Desenvolvimento

> **Revisão v2.1 (novembro/2026 — Etapa 8 da auditoria do fluxo de mobilidade, DOC-12/13/14).** Alinhada ao app implementado nas Etapas 1–7; quando este PRD e o código divergirem, vale o código (`CLAUDE.md`). Fluxos reais em [`FLOW.md`](./FLOW.md), rotas em [`API.md`](./API.md), regras em `doc/BUSINESS_RULES.md` (§38).

---

## Changelog v2.0 → v2.1

| # | Mudança | Motivo |
|---|---------|--------|
| 1 | O motorista **escolhe** a modalidade de cobrança entre as que a franquia oferece (Seções 4, 9, 20) | É o que o produto implementou: a franquia define as modalidades e os valores; o motorista escolhe a sua no cadastro e ela rege a comissão (`motoristas.billing_plan_id`) |
| 2 | Status do motorista são os reais do sistema; "Aprovado" = `ATIVO` (Seção 8) | Não existe status "Aprovado" |
| 3 | Push de cadastro/documentos aprovado ou reprovado é real; cidade sugerida por GPS no onboarding; estado "fora da área" na solicitação (Seções 5, 10, 17) | Implementados nas Etapas 1, 3 e 7 (PUSH-05/06, COMP-F0-01, RN-043) |
| 4 | Não há cancelamento depois do embarque (Seção 14.1) | Decisão EST-01: EM_ANDAMENTO termina pelo fechamento ou pelo SOS |
| 5 | Cadastros com etapas de OTP do telefone, endereço, credenciais e (motorista) CNH, veículo, serviços e modalidade (Seções 7 e 8) | Wizards reais (RN-038, RN-039) |
| 6 | Forma de pagamento: Pix é pós-pago (gerado no fim da corrida) e há Dinheiro (Seção 14.1/15) | Decisões D2/D3 e RN-064 |

---

## Changelog v1.0 → v2.0

| # | Mudança | Motivo |
|---|---------|--------|
| 1 | Hierarquia de configuração definida: **franquia = unidade operacional por cidade** | v1.0 não distinguia cidade de operador; uma cidade pode ter apenas uma franquia ativa, mas a franquia é a entidade que carrega a configuração |
| 2 | Modelo de cobrança do motorista deixa de ser escolha do motorista (**revertido na v2.1** — o motorista escolhe entre as modalidades da franquia) | É definido e pode ser alterado exclusivamente pela franquia daquela cidade |
| 3 | Detecção automática de cidade por geolocalização | App nunca trava por o passageiro estar fora da cidade selecionada no onboarding |
| 4 | Adicionado estado de "nenhum motorista disponível" | Lacuna do fluxo de corrida |
| 5 | Cancelamento dividido em pré-match e pós-match | `cancellation_fee_brl` só se aplica pós-match |
| 6 | Adicionado fluxo de reenvio de documentos reprovados | v1.0 não definia o que acontece após reprovação |
| 7 | Momento da escolha de forma de pagamento explicitado no fluxo de corrida | v1.0 tratava financeiro isolado da jornada de corrida |
| 8 | Comportamento do SOS durante mapa full-screen detalhado | v1.0 descrevia SOS e mapa full-screen em seções separadas sem conexão |
| 9 | Restrição "zero lógica de negócio no client" tornada explícita e operacional | Risco de implementação vazar regra pro client por falta de exemplos concretos |

---

## Sumário

1. Visão Geral
2. Objetivo do Produto
3. Escopo do Aplicativo
4. Modelo de Operação — Franquia por Cidade
5. Fluxo Oficial de Entrada
6. Módulo de Autenticação
7. Cadastro de Passageiro
8. Cadastro de Motorista
9. Modelo de Cobrança do Motorista
10. Home Passageiro
11. Home Motorista
12. Menu Passageiro
13. Menu Motorista
14. Módulo de Corridas
15. Módulo Financeiro
16. SOS
17. Notificações
18. Idiomas
19. Segurança
20. Integração e Restrições de Lógica no Client
21. Critérios de Sucesso
22. Fora do Escopo

---

## 1. Visão Geral

**Nome do Produto:** TechDriver Mobile
**Slogan:** Mobilidade e Confiança

O TechDriver Mobile é o aplicativo oficial da plataforma TechDriver, utilizado por **Passageiros** e **Motoristas** em um único binário.

A plataforma opera por meio de um backend centralizado e multi-tenant. Cada **franquia** opera em uma cidade e define sua própria configuração operacional (documentos exigidos, modelo de cobrança). Esse modelo permite expansão multi-cidade e multi-país sob uma infraestrutura tecnológica única, com suporte a operações White Label.

---

## 2. Objetivo do Produto

Disponibilizar uma solução completa de mobilidade urbana, permitindo:

- Solicitação de corridas
- Gestão de motoristas
- Operação multi-cidade e multi-país via franquias
- Pagamentos digitais entre passageiro e motorista
- Segurança ativa para passageiros e motoristas
- Configuração dinâmica por franquia

---

## 3. Escopo do Aplicativo

O aplicativo será **único**. Não existirão aplicativos separados para passageiro e motorista — a diferenciação ocorre após a escolha de perfil no onboarding.

---

## 4. Modelo de Operação — Franquia por Cidade

Este é o conceito estrutural central do produto e substitui a ambiguidade da v1.0.

- A **franquia** é a entidade operacional. Cada franquia atua em uma cidade.
- Toda configuração relevante para o app — documentos exigidos no cadastro de motorista, modalidades de cobrança oferecidas e seus valores, tarifas, formas de pagamento — é definida **pela franquia**.
- O motorista **escolhe**, no cadastro, uma das modalidades de cobrança que a franquia oferece (comissão, diária, assinatura ou híbrido); é essa escolha que rege a comissão das corridas dele. Valores e regras da modalidade são sempre os do servidor.
- Se a franquia alterar a configuração, a mudança é refletida no app do motorista na próxima sincronização, sem ação do usuário.
- O app nunca armazena ou decide essas regras localmente — apenas exibe o que a API retorna para aquele contexto de franquia.

---

## 5. Fluxo Oficial de Entrada

### Tela 01 — Splash Screen
**Objetivo:** Exibir identidade da marca.
**Elementos:** Logo oficial (gota GPS com volante), nome TechDriver, slogan.
**Tempo:** 3 segundos.

### Tela 02 — Boas-vindas
**Objetivo:** Apresentar a plataforma.
**Elementos:** Logo oficial, mensagem de boas-vindas, benefícios, botão "Começar Agora", botão "Entrar".

### Tela 03 — Seleção de Localização
**Objetivo:** Definir a franquia/cidade de operação do usuário no primeiro acesso.

**Campos:** País → Estado → Cidade (dados carregados via API).

**Regra de detecção automática:**
Após o onboarding, a cidade ativa do passageiro **não é fixa**. O app utiliza a geolocalização do dispositivo para detectar automaticamente em qual cidade (e, portanto, qual franquia) o passageiro está, e atualiza o contexto operacional sem exigir reconfiguração manual.

- Se o passageiro estiver em uma cidade sem franquia ativa, o app exibe estado de "serviço indisponível nesta região" — não bloqueia o app, apenas a solicitação de corrida.
- A seleção manual da Tela 03 serve apenas como contexto inicial (ex.: para pré-carregar idioma/moeda); a cidade operacional real é sempre a detectada por GPS quando disponível.
- Motorista **não** tem detecção automática de cidade — seu vínculo de franquia é fixo, definido na aprovação do cadastro (Seção 8).

> **Implementado (v2.1):** a lista vem de `GET /public/franchise-locations` (só cidades com franquia `ATIVO`) e a cidade é **sugerida pelo GPS** no onboarding (COMP-F0-01), com confirmação do usuário. Depois do onboarding a troca de cidade é manual (`ChangeCity`) — não há troca automática de franquia pelo GPS em segundo plano. Cidade cuja operação não está pronta responde 409 `TENANT_NOT_PRODUCTION_READY` e o app mostra "serviço indisponível" com atalho para trocar de cidade (RN-036).

### Tela 04 — Escolha de Perfil
**Objetivo:** Definir tipo de usuário.
**Opções:** Passageiro (solicitar corridas) / Motorista (receber corridas).

---

## 6. Módulo de Autenticação

**Login:** E-mail, Senha. Funções: Entrar, Recuperar Senha, Criar Conta.

**Cadastro:** Fluxo dividido por perfil (Seções 7 e 8).

---

## 7. Cadastro de Passageiro

| Etapa | Conteúdo |
|---|---|
| 1 — Selfie | Obrigatória |
| 2 — Dados Pessoais | Nome, Sobrenome, CPF, Data de Nascimento, Telefone, E-mail |
| 3 — Segurança | Senha, Confirmar Senha |
| 4 — Termos de Uso | Aceite obrigatório |

**Resultado:** Conta criada, acesso imediato.

> **Implementado (v2.1):** Selfie → Dados pessoais → Código do telefone (OTP por WhatsApp, SMS opcional — RN-038) → Endereço → Credenciais → Contato de emergência → Pagamento → Termos versionados com consentimento LGPD (RN-040). O passageiro sai `ATIVO`.

---

## 8. Cadastro de Motorista

**Regra Principal:** Toda documentação exigida é definida pela franquia daquela cidade, via Painel Master. Não existem documentos fixos no aplicativo — a lista é consumida dinamicamente da API conforme a franquia à qual o cadastro será vinculado.

| Etapa | Conteúdo |
|---|---|
| 1 — Selfie | Obrigatória, sempre primeiro item |
| 2 — Dados Pessoais | Nome, Sobrenome, CPF, Data de Nascimento, Telefone, E-mail |
| 3 — Documentos | Lista dinâmica por franquia (ex.: CNH, CRLV, Comprovante de Endereço, Certificados, Antecedentes) |
| 4 — Informações Bancárias | Banco, Agência, Conta, PIX |
| 5 — Aceite Contratual | Conforme contrato vigente da franquia |

**Resultado:** Conta enviada para análise.

> **Implementado (v2.1):** Foto → Dados pessoais e CNH (número, categoria compatível com o veículo e validade — RN-039) → Código do telefone (OTP) → Endereço → Veículo e categoria → Documentos (lista da franquia) → Serviços → Dados bancários → Credenciais → Contrato → Modalidade de cobrança → Conclusão.

**Status reais** (`MotoristaSatus`; não existe status "Aprovado" — o aprovado é `ATIVO`):
- `PENDENTE` / `EM_ANALISE` — cadastro enviado, aguardando a franquia
- `DOCUMENTACAO_PENDENTE` / `AGUARDANDO_CORRECAO` — falta ou precisa corrigir documento (inclusive documento obrigatório vencido — RN-071)
- `ATIVO` → aprovado: vinculado à franquia da cidade, entra no modo operacional (Online e ofertas — RN-037), sob a modalidade que escolheu (Seção 9)
- `REPROVADO` → ver fluxo de reenvio abaixo
- `SUSPENSO` / `BLOQUEADO` / `INATIVO` — fora de operação por decisão da franquia

Todo status diferente de `ATIVO` abre a tela de situação da conta, com o motivo e as pendências vindos da API (`GET /motoristas/me/account-status`). Aprovação, reprovação e bloqueio chegam por **push** (PUSH-05), além da notificação in-app; documento aprovado/reprovado também (PUSH-06).

### Fluxo de Reenvio (Reprovação)

Quando o status é `Reprovado`, o app exibe:
- O(s) motivo(s) da reprovação, por documento (campo retornado pela API, não inferido pelo client)
- Opção de reenviar **apenas os documentos reprovados** (não é necessário refazer o cadastro completo)
- Após reenvio, o status volta para `EM_ANALISE`
- Não há limite de tentativas definido neste documento — a regra de bloqueio após N reprovações, se existir, é responsabilidade do backend/Painel Master e é apenas refletida pelo app (ex.: mensagem de "cadastro bloqueado, contate o suporte").

---

## 9. Modelo de Cobrança do Motorista

Esta seção substitui a antiga "Regras de Operação por Cidade" da v1.0.

- A franquia define, para sua cidade, quais modalidades oferece e com que valores: **Comissão**, **Diária**, **Assinatura** e **Híbrido** (parte fixa + comissão).
- **O motorista escolhe a modalidade no cadastro**, entre as oferecidas (etapa "Modalidade"). A escolha fica no cadastro dele e rege a comissão das corridas; sem escolha, vale o plano principal da franquia.
- Diária e Assinatura só dão 100% da corrida ao motorista **em dia** (diária paga hoje, assinatura sem parcela atrasada — RN-065); motorista de Diária/Híbrido sem a diária paga não fica online. A diária é paga por Pix no app (RN-081); a mensalidade, por parcela em boleto, Pix ou cartão (RN-080).
- O app exibe, em "Meu plano e pagamentos", na Carteira e no resumo de cada corrida, a modalidade e o detalhamento (percentual aplicado, valores, parcelas), sempre como dado vindo da API.

---

## 10. Home Passageiro

Tela principal operacional, baseada em mapa.

**Comportamento do mapa:** Mapa ocupa a maior parte da tela mas **não é full-screen exclusivo** nesta etapa — coexiste com barra de busca de destino, categorias e acesso ao menu. O modo full-screen exclusivo é reservado para corrida ativa (Seção 14).

**Funcionalidades:**
- Localização atual (atualizada automaticamente, ver Seção 5)
- Selecionar destino
- Categorias de veículo
- Solicitar corrida
- Histórico recente
- Indicador de "fora de área de cobertura", se aplicável — implementado na solicitação: embarque fora da área da franquia mostra "Fora da área de atendimento", com atalho para trocar o embarque, e não segue para a confirmação (RN-043)

---

## 11. Home Motorista

Tela principal operacional, baseada em mapa (mesmo comportamento de exclusividade da Seção 10 — full-screen apenas durante corrida ativa).

**Funcionalidades:**
- Ficar Online / Ficar Offline
- Receber corridas
- Navegação
- Status operacional
- Indicador da modalidade de cobrança (a escolhida no cadastro; valores somente leitura)

---

## 12. Menu Passageiro

Notificações, Histórico, Carteira, Formas de Pagamento, Indicação, Favoritos, FAQ, SOS, Alterar Idioma, Reclamações, Sobre, Excluir Conta, Sair.

---

## 13. Menu Motorista

Notificações, Histórico, Carteira, Cartões, Indicação, Informações do Veículo, Ganhos, Gerenciar Documentos, FAQ, SOS, Alterar Idioma, Informações Bancárias, Reclamações, Sobre, Excluir Conta, Sair.

---

## 14. Módulo de Corridas

### 14.1 Fluxo do Passageiro

```
Selecionar Destino
   ↓
Escolher Forma de Pagamento  ← momento explícito, antes da confirmação da corrida
   ↓
Solicitar Corrida
   ↓
Buscar Motorista ────────► [Nenhum motorista disponível]
   ↓                              ↓
Motorista Aceita              Exibir estado de indisponibilidade
   ↓                          + opção de tentar novamente
Mapa entra em modo full-screen exclusivo (a partir daqui)
   ↓
Motorista a Caminho / Chegou ──► [Cancelar] (taxa da categoria fora da janela grátis — RN-055)
   ↓
Em Viagem (sem cancelamento — termina no destino ou pelo SOS)
   ↓
Finalizada
   ↓
Mapa sai do modo full-screen
   ↓
Avaliação
```

**Escolha de forma de pagamento:** ocorre **antes** de solicitar a corrida, não depois. O passageiro confirma a forma de pagamento (cartão salvo, Pix, carteira ou dinheiro — as que a franquia liberou) na tela de confirmação, antes do botão "Solicitar". O cartão é pré-autorizado pelo valor cotado; o **Pix é pós-pago**: o QR é gerado no fim da corrida pelo valor final do servidor (D3).

**Estado "Nenhum motorista disponível":** se a busca expirar sem aceite, o app exibe tela dedicada com opção de tentar novamente ou cancelar a solicitação. Esse estado não é um erro — é um resultado esperado do fluxo.

**Cancelamento — dois fluxos distintos:**
- **Pré-match** (durante "Buscar Motorista"): cancelamento livre, sem taxa.
- **Pós-match** (motorista aceito, a caminho ou no local): grátis dentro da janela da categoria contada do aceite; fora dela, ou com o motorista no local, a taxa de cancelamento da categoria. O app mostra o valor de `GET /corridas/:id/taxa-cancelamento` antes de confirmar (RN-055).
- **Depois do embarque não há cancelamento** (EST-01).
- O app nunca calcula a taxa — apenas exibe o valor retornado pela API para aquele estado da corrida.

### 14.2 Fluxo do Motorista

```
Receber Corrida
   ↓
Aceitar
   ↓
Mapa entra em modo full-screen exclusivo (a partir daqui)
   ↓
Chegar ao Local
   ↓
Iniciar Corrida
   ↓
Finalizar
   ↓
Mapa sai do modo full-screen
   ↓
Receber Valor
```

### 14.3 Mapa Full-Screen — Regra Geral

O mapa ocupa 100% da tela **exclusivamente** durante corrida ativa (do momento do match até a finalização), para ambos os perfis. Fora desse intervalo (Home, busca de destino, telas de espera antes do match), o mapa coexiste com outros elementos de UI.

---

## 15. Módulo Financeiro

**Passageiro:** Cartões (cadastrados pelo SDK do gateway — o app nunca vê número nem CVV), Pix, Carteira, Dinheiro.
**Motorista:** Ganhos, Extrato, Repasses, Saques, Meu plano (mensalidade/diária) — todos exibindo a modalidade de cobrança do motorista (Seção 9) como contexto; valores e regras nunca editáveis pelo motorista.

---

## 16. SOS

Disponível para Passageiros e Motoristas.

**Funções:** Contato Emergencial, Compartilhar Localização, Acionamento Rápido.

**Comportamento durante corrida ativa (mapa full-screen):**
O botão SOS permanece acessível como **overlay flutuante persistente**, sobreposto ao mapa full-screen, em posição fixa e de fácil alcance. Ele nunca é ocultado pelo modo full-screen — segurança tem prioridade visual sobre a imersão do mapa.

---

## 17. Notificações

**Eventos:** Corridas, Pagamentos, Aprovações de cadastro/documentos, Mudança de modelo de cobrança (motorista), Promoções, Alertas de Segurança.

Push em tempo real. **Implementado (v2.1):** push FCM real para as transições da corrida e do pagamento, cadastro aprovado/reprovado/bloqueado (PUSH-05), documento aprovado/reprovado e vencimento (PUSH-06, RN-071), saque processado (PUSH-07) e gorjeta — toda notificação também fica na lista do app (RN-070).

---

## 18. Idiomas

Multi-idioma. Inicialmente: Português, Inglês, Espanhol.

---

## 19. Segurança

Obrigatória em todo o sistema: JWT, Refresh Token, TLS 1.3, Certificate Pinning, Expo Secure Store, Device Binding, Biometria, Auditoria, Rate Limit, Proteção Root/Jailbreak.

---

## 20. Integração e Restrições de Lógica no Client

O aplicativo consome uma única API central. **Nenhuma regra de negócio é processada localmente.** Para evitar implementação incorreta, seguem exemplos explícitos do que isso significa na prática:

| Proibido no client | Correto |
|---|---|
| Calcular valor de corrida ou tarifa | Exibir valor retornado pela API |
| Calcular `cancellation_fee_brl` | Exibir valor retornado pela API para o estado atual da corrida |
| Decidir quais modalidades de cobrança existem e seus valores | Exibir as modalidades da API (`/drivers/registration/billing-modalities`); o motorista só escolhe uma delas no cadastro |
| Validar se documento enviado é o exigido | Exibir lista de documentos exigidos vinda da API; validação de conteúdo é 100% backend |
| Decidir se franquia está ativa na cidade detectada | Consultar API a cada mudança relevante de localização |
| Persistir regra de negócio em cache local além do necessário para UX offline-first | Cache apenas para leitura/exibição; toda escrita é validada pela API |

---

## 21. Critérios de Sucesso

- Cadastro concluído acima de 90%
- Login abaixo de 2 segundos
- Corridas em tempo real
- Disponibilidade superior a 99,9%
- Operação multi-cidade via franquias
- Operação multi-país
- Escalabilidade White Label

---

## 22. Fora do Escopo

Não fazem parte deste documento:

- Painel Master
- Painel Administrativo
- Backend
- Website Institucional
- Marketplace Público

Este documento contempla exclusivamente o aplicativo mobile TechDriver.
