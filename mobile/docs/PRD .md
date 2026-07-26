# PRD.md — TechDriver Mobile

**Product Requirements Document**
**Versão:** 2.0
**Status:** Aprovado para Desenvolvimento

> **Nota de rastreabilidade (julho/2026):** este documento é a especificação de produto e não foi alterado nesta atualização de documentação técnica. A implementação atual já diverge dele em alguns pontos (ex.: cadastro de motorista tem 6 etapas, não 5 — inclui uma etapa de Credenciais; os menus ganharam o item "Aparência" para troca de tema). Essas divergências estão detalhadas em [`ARCHITECTURE.md`](./ARCHITECTURE.md) e [`FLOW.md`](./FLOW.md); avaliar se devem virar uma revisão v2.1 deste PRD.

---

## Changelog v1.0 → v2.0

| # | Mudança | Motivo |
|---|---------|--------|
| 1 | Hierarquia de configuração definida: **franquia = unidade operacional por cidade** | v1.0 não distinguia cidade de operador; uma cidade pode ter apenas uma franquia ativa, mas a franquia é a entidade que carrega a configuração |
| 2 | Modelo de cobrança do motorista deixa de ser escolha do motorista | É definido e pode ser alterado exclusivamente pela franquia daquela cidade |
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
- Toda configuração relevante para o app — documentos exigidos no cadastro de motorista, modelo de cobrança vigente — é definida **pela franquia**, nunca pelo usuário final.
- O motorista **não escolhe** seu modelo de cobrança. Ele opera sob a configuração vigente da franquia à qual está vinculado.
- Se a franquia alterar a configuração (ex.: trocar de comissão para assinatura), a mudança é refletida no app do motorista na próxima sincronização, sem ação do usuário.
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

**Status possíveis:**
- `Em análise`
- `Aprovado` → vinculado à franquia da cidade selecionada, opera sob a configuração vigente dela (Seção 9)
- `Reprovado` → ver fluxo de reenvio abaixo

### Fluxo de Reenvio (Reprovação)

Quando o status é `Reprovado`, o app exibe:
- O(s) motivo(s) da reprovação, por documento (campo retornado pela API, não inferido pelo client)
- Opção de reenviar **apenas os documentos reprovados** (não é necessário refazer o cadastro completo)
- Após reenvio, o status volta para `Em análise`
- Não há limite de tentativas definido neste documento — a regra de bloqueio após N reprovações, se existir, é responsabilidade do backend/Painel Master e é apenas refletida pelo app (ex.: mensagem de "cadastro bloqueado, contate o suporte").

---

## 9. Modelo de Cobrança do Motorista

Esta seção substitui a antiga "Regras de Operação por Cidade" da v1.0.

- A franquia escolhe, para sua cidade, um entre três modelos: **Comissão**, **Assinatura** ou **Híbrido** (mensalidade reduzida + comissão reduzida).
- **O motorista não escolhe e não troca seu modelo.** O app exibe o modelo vigente, mas o controle de qual modelo está ativo pertence exclusivamente à franquia.
- Se a franquia alterar o modelo, o app reflete a mudança a partir da próxima sincronização — o motorista é notificado (Seção 17).
- O app exibe, na Carteira/Ganhos do motorista, o modelo vigente e o detalhamento correspondente (percentual de comissão, valor de mensalidade, ou ambos no caso híbrido), sempre como dado vindo da API.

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
- Indicador de "fora de área de cobertura", se aplicável

---

## 11. Home Motorista

Tela principal operacional, baseada em mapa (mesmo comportamento de exclusividade da Seção 10 — full-screen apenas durante corrida ativa).

**Funcionalidades:**
- Ficar Online / Ficar Offline
- Receber corridas
- Navegação
- Status operacional
- Indicador do modelo de cobrança vigente (somente leitura)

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
Motorista a Caminho ──► [Cancelar] (pré-match: sem custo)
   ↓
Em Viagem ──► [Cancelar] (pós-match: sujeito a cancellation_fee_brl, se aplicável)
   ↓
Finalizada
   ↓
Mapa sai do modo full-screen
   ↓
Avaliação
```

**Escolha de forma de pagamento:** ocorre **antes** de solicitar a corrida, não depois. O passageiro confirma a forma de pagamento (cartão salvo, PIX, carteira) na tela de confirmação, antes do botão "Solicitar".

**Estado "Nenhum motorista disponível":** se a busca expirar sem aceite, o app exibe tela dedicada com opção de tentar novamente ou cancelar a solicitação. Esse estado não é um erro — é um resultado esperado do fluxo.

**Cancelamento — dois fluxos distintos:**
- **Pré-match** (durante "Buscar Motorista" ou "Motorista a Caminho" antes do motorista chegar): cancelamento livre, sem taxa.
- **Pós-match com regra de taxa** (a partir do momento definido pela API como sujeito a taxa): exibe valor de `cancellation_fee_brl`, se configurado pela franquia, antes de confirmar o cancelamento.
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

**Passageiro:** Cartões, PIX, Carteira.
**Motorista:** Ganhos, Extrato, Repasses, Saques — todos exibindo o modelo de cobrança vigente da franquia (Seção 9) como contexto, nunca editável pelo motorista.

---

## 16. SOS

Disponível para Passageiros e Motoristas.

**Funções:** Contato Emergencial, Compartilhar Localização, Acionamento Rápido.

**Comportamento durante corrida ativa (mapa full-screen):**
O botão SOS permanece acessível como **overlay flutuante persistente**, sobreposto ao mapa full-screen, em posição fixa e de fácil alcance. Ele nunca é ocultado pelo modo full-screen — segurança tem prioridade visual sobre a imersão do mapa.

---

## 17. Notificações

**Eventos:** Corridas, Pagamentos, Aprovações de cadastro/documentos, Mudança de modelo de cobrança (motorista), Promoções, Alertas de Segurança.

Push em tempo real.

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
| Decidir se motorista pode trocar modelo de cobrança | App nem exibe essa opção — não existe no client |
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
