# 🔐 10-SEGURANCA.md

# Política de Segurança da Informação – TechDriver

Versão: 2.0

Status: Oficial

Documento Classificado: Interno

---

# Visão Geral

A segurança da informação é um dos pilares estratégicos da plataforma TechDriver.

Toda arquitetura, infraestrutura, aplicação, banco de dados, APIs, aplicativos móveis e painéis administrativos deverão ser desenvolvidos seguindo o conceito de:

* Security First
* Security by Design
* Privacy by Design
* Zero Trust Architecture

---

# Objetivos

Garantir:

* Confidencialidade
* Integridade
* Disponibilidade
* Rastreabilidade
* Privacidade
* Continuidade Operacional

---

# Princípios Fundamentais

## Zero Trust

Nenhum usuário, sistema ou dispositivo será considerado confiável por padrão.

Toda solicitação deverá ser validada.

---

## Least Privilege

Todo usuário receberá apenas as permissões estritamente necessárias.

---

## Defense in Depth

Implementar múltiplas camadas de proteção.

Exemplo:

```text
Usuário
↓
Firewall
↓
WAF
↓
API Gateway
↓
Autenticação
↓
Controle de Permissões
↓
Validação Tenant
↓
Banco de Dados
```

---

# Classificação dos Dados

## Público

Informações institucionais.

---

## Interno

Informações operacionais.

---

## Confidencial

Dados de usuários.

Exemplos:

* CPF
* RG
* CNH
* Endereço
* Telefone

---

## Crítico

Dados financeiros e credenciais.

Exemplos:

* Tokens
* Chaves API
* Senhas
* Configurações sensíveis

---

# Segurança Multi-Tenant

Toda operação deverá possuir isolamento absoluto.

---

## Regra Obrigatória

Toda consulta deverá validar:

```sql
tenant_id
```

---

## Proibição

Jamais permitir:

* Vazamento entre franquias
* Vazamento entre White Labels
* Vazamento entre operações próprias

---

# Autenticação

Modelo:

```text
JWT + Refresh Token
```

---

## Access Token

Validade:

```text
15 minutos
```

---

## Refresh Token

Validade:

```text
7 dias
```

Configurável.

---

# MFA

Implementado com TOTP via **speakeasy** + QR Code via **qrcode**.

Obrigatório para (sistema emite aviso `mfaSetupRequired` no login):

```text
MASTER_ADMIN
SUPER_ADMIN
FINANCIAL_ADMIN
```

Opcional para os demais roles. O login de `MASTER_ADMIN` sem MFA configurado é permitido (não bloqueia o acesso, apenas sinaliza que o setup é necessário).

---

# Senhas

Requisitos mínimos:

```text
8 caracteres
1 letra maiúscula
1 letra minúscula
1 número
1 símbolo
```

---

# Hash de Senhas

Implementado com **bcryptjs** (fator de custo 12):

```text
bcryptjs — cost factor 12
```

> Argon2id está no roadmap para versões futuras mas não está implementado.

---

# Gestão de Sessões

Permitir:

* Encerrar sessões remotas
* Revogar dispositivos
* Histórico de acessos

---

# RBAC

Controle de acesso baseado em papéis. Implementado via `RolesGuard` + decorator `@Roles()` em cada endpoint.

Perfis:

```text
MASTER_ADMIN     — acesso total global, sem restrição de tenant
SUPER_ADMIN      — acesso global com restrições configuráveis
FINANCIAL_ADMIN  — módulos financeiros globais
SUPPORT_ADMIN    — operacional e suporte
AUDITOR_ADMIN    — somente leitura e auditoria
TENANT_ADMIN     — administração completa do próprio tenant
MANAGER          — gerência dentro do tenant
FRANCHISEE       — portal do franqueado (dados do próprio tenant)
DRIVER           — motorista no app mobile
PASSENGER        — passageiro no app mobile
```

Constantes auxiliares disponíveis em `roles.enum.ts`:

```typescript
MASTER_ROLES = [MASTER_ADMIN, SUPER_ADMIN]
ADMIN_ROLES  = [MASTER_ADMIN, SUPER_ADMIN, FINANCIAL_ADMIN, SUPPORT_ADMIN, AUDITOR_ADMIN]
```

---

# ABAC

Permissões adicionais baseadas em:

* Tenant
* Cidade
* Horário
* Contexto operacional

---

# Segurança das APIs

Todas as APIs deverão possuir:

---

## HTTPS Obrigatório

TLS 1.3

---

## Rate Limiting

Exemplo:

```text
100 req/min
```

---

## Anti Brute Force

Bloqueio automático.

---

## Anti Enumeration

Não informar:

* Usuário existe
* E-mail existe
* Telefone existe

---

## Validação de Payload

100% obrigatória.

---

# Segurança Mobile

Aplicável aos apps Android e iOS.

---

## Proteções

* Certificate Pinning
* Criptografia local
* Armazenamento seguro de tokens
* Proteção contra engenharia reversa

---

# Segurança Financeira

Toda movimentação financeira deverá:

* Ser auditada
* Ser rastreável
* Ser imutável

---

# Operações Auditáveis

Registrar:

* Corridas
* Pagamentos
* Saques
* Repasses
* Royalties

---

# Segurança dos Arquivos

Documentos enviados:

* CNH
* RG
* CPF
* CRLV

Devem ser criptografados.

---

# Upload Seguro

Validar:

* Extensão
* MIME Type
* Tamanho
* Malware

---

# Geolocalização

Dados de localização são classificados como sensíveis.

---

## Regras

Acesso restrito.

Auditoria obrigatória.

Retenção controlada.

---

# Logs

Registrar:

* Login
* Logout
* Alterações
* Aprovações
* Corridas
* Pagamentos

---

# Dados do Log

```text
Usuário
IP
Data
Hora
Dispositivo
Tenant
Ação
```

---

# Monitoramento de Segurança

Monitorar:

* Tentativas de invasão
* Picos anormais
* Comportamentos suspeitos
* Falhas de autenticação

---

# SIEM

Módulo SIEM implementado (`/api/v1/siem`) com exportação de eventos de segurança em formato CEF.

Integração futura planejada com:

```text
Wazuh
Elastic SIEM
Microsoft Sentinel
Splunk
```

---

# OWASP Top 10

O sistema deverá ser protegido contra:

* Injection
* Broken Authentication
* Sensitive Data Exposure
* Security Misconfiguration
* XSS
* CSRF
* SSRF
* Broken Access Control

---

# Hardening

Aplicar hardening em:

* VPS
* Containers
* Banco de Dados
* Sistema Operacional

---

# Gestão de Vulnerabilidades

Processo contínuo.

---

## Fluxo

```text
Detecção
↓
Classificação
↓
Correção
↓
Validação
↓
Encerramento
```

---

# Backup

Obrigatório.

---

## Banco

Diário.

---

## Arquivos

Diário.

---

## Completo

Semanal.

---

# Disaster Recovery

## RPO

```text
15 minutos
```

---

## RTO

```text
2 horas
```

---

# Resposta a Incidentes

Fluxo:

```text
Detecção
↓
Análise
↓
Contenção
↓
Correção
↓
Recuperação
↓
Relatório Final
```

---

# Segurança do Painel Master

Proteções adicionais.

---

## Obrigatório

* MFA
* Auditoria completa
* Histórico de sessões
* Monitoramento contínuo

---

# Segurança White Label

Personalização visual não poderá comprometer:

* APIs
* Banco
* Autenticação
* Auditoria

---

# Segurança das Franquias

Cada franquia deverá possuir:

* Ambiente lógico isolado
* Dados isolados
* Auditoria própria

---

# Regras de Negócio

## RN-SEC-001

Toda ação administrativa deverá ser auditada.

---

## RN-SEC-002

Nenhuma senha poderá ser armazenada em texto puro.

---

## RN-SEC-003

Toda consulta deverá validar tenant_id.

---

## RN-SEC-004

Toda movimentação financeira deverá ser rastreável.

---

## RN-SEC-005

MFA obrigatório para administradores globais.

---

## RN-SEC-006

Nenhum dado sensível poderá aparecer em logs.

---

## RN-SEC-007

Toda comunicação deverá utilizar HTTPS.

---

## RN-SEC-008

Nenhum usuário poderá acessar recursos fora de sua permissão.

---

# Objetivo Estratégico

Transformar a segurança em um diferencial competitivo do TechDriver, garantindo proteção máxima para passageiros, motoristas, franqueados, clientes White Label e administradores da plataforma.
