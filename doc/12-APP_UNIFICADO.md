# 📱 12-APP_UNIFICADO.md

# Aplicativo Unificado TechDriver

Versão: 3.0

Status: Oficial — planejado, implementação não iniciada (scaffold anterior em `mobile/` foi removido)

Documento Classificado: Produto

---

# Visão Geral

O TechDriver utilizará um único aplicativo para Android e iOS.

Não existirão aplicativos separados para:

* Passageiro
* Motorista
* Franquias
* White Labels

Toda a operação será realizada através de um único aplicativo inteligente.

---

# Objetivos

* Simplificar a experiência do usuário
* Reduzir custos de manutenção
* Facilitar atualizações
* Centralizar operações
* Escalar para milhares de cidades

---

# Conceito de Aplicativo Unificado

Ao instalar o aplicativo, o usuário poderá escolher:

```text id="a1x2y3"
Tela de boas vindas
Entrar
Criar Conta
País
selecionar Estado
Selecionar Cidade
```

Após autenticação, poderá utilizar:

```text id="b4c5d6"
Modo Passageiro
Modo Motorista
```

Na mesma conta.

---

# Plataformas Suportadas

## Android

Versão mínima:

```text id="e7f8g9"
Android 10+
```

---

## iOS

Versão mínima:

```text id="h1i2j3"
iOS 14+
```

---

# Tecnologia Planejada

```text
Expo (versão a definir)
React Native
TypeScript
Expo Router (navegação file-based)
```

Dependências principais previstas:

```text
expo-location        — geolocalização em tempo real
expo-notifications   — push notifications (FCM)
expo-secure-store    — armazenamento seguro de tokens
expo-image-picker    — upload de documentos/fotos
react-native-maps    — mapa e rastreamento
socket.io-client 4   — comunicação em tempo real
axios                — HTTP client (API REST)
```

---

# Arquitetura Mobile

```text
App (Expo Router)
 ↓
axios → /api/v1 (REST)
 ↓ ou
socket.io-client → WebSocket
 ↓
Backend NestJS (porta 3001)
 ↓
PostgreSQL + Redis
```

---

# Primeiro Acesso

Fluxo:

```text id="q1r2s3"
Abrir App
↓
Selecionar Cidade
↓
Login ou Cadastro
↓
Escolher Perfil
↓
Acessar Plataforma
```

---

# Seleção de Cidade

O usuário deverá escolher a cidade onde deseja operar.

Exemplo:

```text id="t4u5v6"
Catanduva/SP
Araraquara/SP
Ribeirão Preto/SP
São José do Rio Preto/SP
```

---

# Regra

A cidade exibida será vinculada automaticamente ao tenant correspondente.

O usuário nunca visualizará:

* Tenant
* Franquia
* White Label

---

# Cadastro Único

Uma única conta para:

* Passageiro
* Motorista

---

# Campos Obrigatórios

```text id="w7x8y9"
Nome
CPF
Telefone
E-mail
Senha
```

---

# Alternância de Perfil

O usuário poderá alternar entre:

```text id="z1a2b3"
Modo Passageiro
Modo Motorista
```

Sem realizar novo login.

---

# Fluxo Passageiro

---

## Dashboard

Exibir:

* Solicitar Corrida
* Histórico
* Carteira
* Promoções
* Perfil

---

## Solicitação de Corrida

Campos:

```text id="c4d5e6"
Origem
Destino
Categoria
Forma de Pagamento
```

---

## Estimativa

Antes da confirmação:

* Distância
* Tempo
* Valor estimado

---

## Acompanhamento

Tempo real.

Visualizar:

* Motorista
* Veículo
* Mapa
* Tempo estimado

---

# Histórico de Corridas

Informações:

* Data
* Origem
* Destino
* Valor
* Avaliação

---

# Fluxo Motorista

---

## Solicitação de Cadastro

Informações adicionais:

```text id="f7g8h9"
CNH
RG
CRLV
Foto
Dados Bancários
PIX
```

---

## Aprovação

Status:

```text id="i1j2k3"
Pendente
Em Análise
Aprovado
Rejeitado
```

---

## Dashboard Motorista

Exibir:

* Status Online
* Ganhos
* Corridas
* Carteira
* Avaliações

---

## Status Operacional

```text id="l4m5n6"
ONLINE
OFFLINE
OCUPADO
```

---

# Recebimento de Corridas

Critérios:

* Proximidade
* Disponibilidade
* Categoria
* Avaliação

---

# Fluxo de Corrida

```text id="o7p8q9"
Receber Corrida
↓
Aceitar
↓
Ir até Passageiro
↓
Iniciar Corrida
↓
Finalizar Corrida
↓
Receber Avaliação
```

---

# Carteira Digital

Motorista possuirá:

* Saldo disponível
* Histórico
* Extrato
* Solicitação de saque

---

# Sistema de Avaliações

---

## Passageiro → Motorista

Escala:

```text id="r1s2t3"
1 a 5 estrelas
```

---

## Motorista → Passageiro

Escala:

```text id="u4v5w6"
1 a 5 estrelas
```

---

# Notificações Push

Tipos:

* Corridas
* Promoções
* Aprovações
* Pagamentos
* Avisos

---

# Geolocalização

Utilização obrigatória.

---

## Passageiro

Durante solicitação.

---

## Motorista

Enquanto estiver online.

---

# Modo Offline

Recursos mínimos:

* Visualização de histórico
* Perfil
* Configurações

---

# Pagamentos

Métodos suportados:

```text id="x7y8z9"
PIX
Cartão de Crédito
Cartão de Débito
```

---

# Promoções

O aplicativo deverá exibir:

* Cupons
* Campanhas
* Benefícios

---

# White Label

O aplicativo deverá suportar personalização dinâmica.

---

## Elementos Personalizáveis

* Logo
* Nome
* Cores
* Splash Screen

---

# Estratégia White Label

Mesmo aplicativo.

Identidade visual carregada conforme a cidade selecionada.

---

# Segurança Mobile

Obrigatório:

* HTTPS
* JWT
* Refresh Token
* MFA (quando aplicável)
* Certificate Pinning

---

# Proteção de Dados

Não armazenar:

* Senhas
* Tokens sensíveis
* Dados financeiros

Em texto puro.

---

# Acessibilidade

Atender requisitos de acessibilidade.

---

## Recursos

* Leitor de tela
* Contraste adequado
* Fontes escaláveis

---

# Internacionalização

Preparar suporte para:

```text id="aa1bb2"
Português
Inglês
Espanhol
```

---

# Métricas Mobile

Monitorar:

* Instalações
* Usuários ativos
* Corridas
* Conversão
* Retenção

---

# Analytics

Eventos obrigatórios:

* Login
* Cadastro
* Solicitação de corrida
* Corrida concluída
* Pagamento

---

# Regras de Negócio

## RN-APP-001

O aplicativo deverá ser único para Android e iOS.

---

## RN-APP-002

O usuário poderá possuir perfil de motorista e passageiro simultaneamente.

---

## RN-APP-003

A troca de perfil não exigirá novo login.

---

## RN-APP-004

Toda cidade deverá estar vinculada a um tenant.

---

## RN-APP-005

O usuário nunca visualizará conceitos internos como tenant, franquia ou White Label.

---

## RN-APP-006

Somente motoristas aprovados poderão receber corridas.

---

## RN-APP-007

Toda corrida deverá possuir rastreamento em tempo real.

---

## RN-APP-008

Toda movimentação financeira deverá ser registrada e auditada.

---

# Roadmap Mobile 

## Fase 2

* Chat passageiro ↔ motorista
* Compartilhamento de viagem
* Corridas agendadas

---

## Fase 3

* Entregas
* Mototáxi
* Caronas corporativas

---

## Fase 4

* IA para previsão de demanda
* IA para precificação dinâmica
* Assistente virtual

---

# Objetivo Estratégico

Disponibilizar um aplicativo único, moderno, seguro e altamente escalável, permitindo que passageiros e motoristas utilizem a plataforma TechDriver em qualquer cidade atendida, independentemente de a operação ser própria, franquia ou White Label, mantendo uma experiência simples, consistente e profissional.



# modelo de menu lateral

![alt text](image.png)

![alt text](image-1.png)


# cores padrão 

Sistema visual branco gel + roxo brilhante, 


# tela de splach 

![alt text](image-2.png)

![alt text](image-4.png)

que posa ser editado

usar as skill frontend designer para desenvolver o melhor 
designer de frontend do mundo