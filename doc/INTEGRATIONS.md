# INTEGRATIONS.md

## Integrações Oficiais da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define todas as integrações suportadas oficialmente pela plataforma TechDriver.

A arquitetura foi projetada para permitir múltiplas integrações simultâneas, garantindo flexibilidade para diferentes franquias, cidades e operações White Label.

> **Escopo do MVP (v1)** (`doc/ROADMAP.md` Fase 0): dos 20+ provedores citados abaixo, os que têm teste de conectividade real implementado em `backend/src/integrations/integrations.service.ts` — chamada de verdade à API do provedor, não simulação — são: **Google Maps** (chave global), **gateways de pagamento** Asaas / Mercado Pago / Pagar.me / Stripe (seção 9), **IA** OpenAI / Anthropic / Google Gemini / OpenRouter (seção 11), **WhatsApp** Evolution API / Z-API / Meta Cloud API (seção 5 — Evolution API e Z-API também têm pareamento por QR code real). Isso já é mais amplo do que a sugestão original deste roadmap ("1 gateway só"); a decisão tomada foi manter todos esses provedores como v1 já que o custo de suportar múltiplos dentro de cada categoria era baixo (mesma interface `IntegrationsService`, credenciais diferentes). **Fora do v1** (citados nas seções abaixo mas sem implementação de backend ainda): SMS (seção 7), Push Notifications como provedor externo dedicado (seção 8 — hoje é Firebase, ver `.env.example`), Webhooks configuráveis (seção 15), Marketplace/Corporativo como integrações externas (seções 12-13 são módulos internos, não integrações de terceiro). E-mail (seção 6) usa Resend via `RESEND_API_KEY`, fora do padrão `IntegrationsService` desta central.

---

## 2. PRINCÍPIOS DE INTEGRAÇÃO

Toda integração deve obedecer:

- Segurança
- Auditoria
- Logs
- Failover
- Monitoramento
- Multi-Tenant

Toda integração deve possuir:

- Status
- Data da última sincronização
- Logs
- Validação
- Teste de conexão

---

## 3. CENTRAL DE INTEGRAÇÕES

Localização:

- Plataforma & Integrações

Apenas usuários autorizados da Matriz podem configurar integrações globais.

---

## 4. GOOGLE MAPS PLATFORM

**Objetivo**

Serviços de geolocalização.

**Recursos Utilizados**

- Maps — Renderização de mapas
- Directions API — Rotas
- Distance Matrix — Cálculo de distância
- Geocoding — Conversão de endereço
- Reverse Geocoding — Conversão de coordenadas
- Places API — Busca de locais

**Configuração — Campos**

- Nome
- API Key
- Projeto Google
- Status
- Ambiente

---

## 5. WHATSAPP

A plataforma suporta dois modelos.

### WhatsApp API Oficial

Campos:

- Nome da Integração
- Número
- Token
- Webhook
- Status

Utilizado para:

- Notificações
- Atendimento
- Marketing
- Suporte

### WhatsApp QR Code

Campos:

- Sessão
- QR Code
- Status
- Reconexão Automática

---

## 6. E-MAIL

### SMTP

Campos:

- Servidor
- Porta
- Usuário
- Senha
- SSL/TLS

Utilizado para:

- Recuperação de Senha
- Boletins
- Notificações
- Relatórios

---

## 7. SMS

Campos:

- Provedor
- Token
- Remetente

Utilizado para:

- OTP
- MFA
- Notificações Críticas

---

## 8. PUSH NOTIFICATIONS

**Android**

- Firebase Cloud Messaging

**iOS**

- Apple Push Notification Service

Utilizado para:

- Corridas
- Financeiro
- Marketplace
- Promoções
- Alertas

---

## 9. GATEWAYS DE PAGAMENTO

A plataforma suporta múltiplos gateways simultaneamente.

**REGRA OFICIAL**

A franquia poderá utilizar vários gateways ao mesmo tempo.

Exemplo:

- Gateway A → PIX
- Gateway B → Boleto
- Gateway C → Cartão

**Cadastro de Gateway — Campos**

- Nome
- Tipo
- Token
- Secret
- Webhook
- Status

**Serviços Suportados**

- PIX
- Cartão
- Boleto
- Link de Pagamento
- Split
- Recorrência

---

## 10. SPLIT DE PAGAMENTOS

A plataforma suporta:

- Split Automático
- Split Manual
- Split por Regra

---

## 11. IA

A plataforma suporta múltiplos provedores.

**OpenAI**

Campos:

- API Key
- Modelo
- Limites

**Anthropic**

Campos:

- API Key
- Modelo

**Google Gemini**

Campos:

- API Key
- Modelo

**REGRA OFICIAL**

A IA da TechDriver é utilizada como:

- Ferramenta Operacional

Nunca como:

- Tomadora de decisão automática

---

## 12. MARKETPLACE

Integrações possíveis:

- ERP
- Estoque
- Parceiros

---

## 13. CORPORATIVO

Integrações possíveis:

- ERP
- Faturamento
- RH

---

## 14. ANALYTICS

Integrações futuras:

- Power BI
- Looker
- Metabase
- Tableau

---

## 15. WEBHOOKS

A plataforma deve possuir motor de webhooks.

Eventos disponíveis:

- Corrida Criada
- Corrida Aceita
- Corrida Finalizada
- Pagamento Aprovado
- Motorista Aprovado
- Franquia Criada

---

## 16. MONITORAMENTO DAS INTEGRAÇÕES

Toda integração deve exibir:

- Status
- Última Sincronização
- Tempo de Resposta
- Logs
- Erros

---

## 17. LOGS

Toda integração deve registrar:

- Requisição
- Resposta
- Erro
- Tentativa
- IP
- Timestamp

---

## 18. SEGURANÇA

Nenhuma chave poderá ser exposta:

- Frontend
- Aplicativos
- URLs Públicas

Armazenamento:

- Backend
- Secrets Manager
- Vault

---

## 19. FAILOVER

Quando suportado:

- Gateway Principal
- Gateway Secundário
- Gateway Reserva

---

## 20. REGRA OFICIAL

Toda nova integração adicionada à TechDriver deve obrigatoriamente possuir:

- Configuração
- Teste de Conexão
- Logs
- Auditoria
- Monitoramento
- Permissões
- Segurança
