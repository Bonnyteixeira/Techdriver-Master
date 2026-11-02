# SECURITY.md

## Política Oficial de Segurança da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define todas as políticas de segurança da TechDriver.

Nenhum componente da plataforma poderá ser implementado fora destas diretrizes.

---

## 2. FILOSOFIA DE SEGURANÇA

A TechDriver adota:

- Zero Trust Security

Princípio: Nunca confiar. Sempre verificar.

---

## 3. PILARES DE SEGURANÇA

A plataforma é baseada em:

- Confidencialidade
- Integridade
- Disponibilidade
- Rastreabilidade
- Auditabilidade

---

## 4. SEGURANÇA MULTI-TENANT

**Regra Principal**

Todo acesso deve validar:

- tenant_id

**Proibido**

- Acesso cruzado entre franquias
- Consulta de dados de outro tenant
- Manipulação de dados externos

**Obrigatório**

- Filtro por tenant
- Validação por tenant
- Logs por tenant

---

## 5. AUTENTICAÇÃO

**Obrigatório**

Todos os usuários devem autenticar utilizando:

- Login
- Senha

**MFA**

Obrigatório para:

- Super Admin
- Administrador Matriz
- Financeiro
- Pagamentos
- Integrações
- Jurídico
- Contabilidade
- Administradores de franquia (TENANT_ADMIN, MANAGER e FRANCHISEE)

No primeiro acesso, esses perfis precisam cadastrar um aplicativo autenticador
e confirmar um código TOTP antes de receber uma sessão. A política do tenant
“Autenticação em 2 Fatores” pode ampliar a exigência para os demais usuários.

Métodos suportados:

- Aplicativo autenticador (TOTP)

---

## 6. SENHAS

**Regras**

Mínimo: 12 caracteres

Obrigatório:

- Maiúscula
- Minúscula
- Número
- Caractere Especial

**Armazenamento**

Nunca armazenar: Senha em texto puro

Utilizar: Argon2 (preferencialmente)

Alternativa: bcrypt

---

## 7. CONTROLE DE ACESSO

Modelo: RBAC + ACL

Todo acesso exige:

- Usuário
- Perfil
- Permissão
- Tenant

---

## 8. SESSÕES

Toda sessão deve possuir:

- JWT
- Refresh Token
- Expiração
- Revogação

Expiração padrão: 8 horas

---

## 9. APIs

Toda API deve possuir:

- Autenticação
- Autorização
- Rate Limit
- Logs
- Auditoria

Nunca permitir: Endpoints públicos sensíveis

---

## 10. RATE LIMIT

Obrigatório.

Exemplo: 100 requisições/minuto

Protege contra:

- Brute Force
- Flood
- DoS

---

## 11. CRIPTOGRAFIA

**Em trânsito**

Obrigatório:

- HTTPS
- TLS 1.3

**Em repouso**

Criptografar:

- Documentos
- Tokens
- Chaves
- Dados sensíveis

---

## 12. SEGREDOS

Nunca armazenar:

- API Keys
- Tokens
- Senhas

em:

- Frontend
- Aplicativo
- GitHub

Utilizar:

- Vault
- Secrets Manager
- Environment Variables

---

## 13. LOGS

Toda ação deve registrar:

- Usuário
- IP
- Tenant
- Dispositivo
- Data
- Hora

---

## 14. AUDITORIA

Eventos auditáveis:

- Login
- Logout
- Alteração
- Exclusão
- Pagamento
- Permissões
- Integrações

---

## 15. UPLOAD DE ARQUIVOS

**Tipos Permitidos**

- PDF
- JPG
- JPEG
- PNG

**Tipos Bloqueados**

- EXE
- BAT
- CMD
- APK
- JS
- DLL

**Verificações**

- Extensão
- MIME Type
- Tamanho
- Antivírus

---

## 16. PROTEÇÃO CONTRA FRAUDES

Monitorar:

- Múltiplos Logins
- IP Suspeito
- Mudança de Dispositivo
- Corridas Anormais
- Pagamentos Anormais

Gerar: Fraud Events

---

## 17. SEGURANÇA DO MOTORISTA

Detectar:

- Fake GPS
- Mock Location
- Root
- Jailbreak

Ações:

- Bloqueio
- Alerta
- Auditoria

---

## 18. SEGURANÇA DO PASSAGEIRO

Monitorar:

- Fraudes
- Chargebacks
- Uso Indevido

---

## 19. SEGURANÇA FINANCEIRA

Toda operação financeira exige:

- Permissão
- Auditoria
- Logs
- Validação

Operações críticas:

- Estorno
- Transferência
- Alteração de Gateway

Exigem: MFA

---

## 20. SEGURANÇA DAS INTEGRAÇÕES

Integrações devem possuir:

- Logs
- Timeout
- Retry
- Monitoramento

Toda API Key deve ser: Criptografada

---

## 21. SEGURANÇA MOBILE

Aplicativos devem possuir:

- Certificate Pinning
- Token Seguro
- Armazenamento Seguro

Nunca armazenar em armazenamento inseguro:

- Senha
- Token Sensível

---

## 22. SEGURANÇA WEB

Proteções obrigatórias:

- CORS
- CSP
- XSS Protection
- CSRF Protection
- SameSite Cookies

---

## 23. LGPD

Dados pessoais devem seguir a Lei Geral de Proteção de Dados.

Permitir:

- Exportação
- Anonimização
- Exclusão

---

## 24. BACKUPS

Obrigatórios:

- Diário
- Semanal
- Mensal

Backups devem ser: Criptografados

---

## 25. DISASTER RECOVERY

Plano obrigatório.

Objetivos:

- RPO ≤ 15 minutos
- RTO ≤ 1 hora

---

## 26. MONITORAMENTO

Monitorar:

- Erros
- Ataques
- Performance
- Disponibilidade
- Integrações

---

## 27. OWASP

A plataforma deve seguir: OWASP Top 10

Proteções contra:

- Injection
- Broken Authentication
- Sensitive Data Exposure
- XSS
- CSRF
- SSRF
- RCE

---

## 28. PRODUÇÃO

Checklist obrigatório:

- HTTPS
- WAF
- Rate Limit
- MFA
- Backups
- Logs
- Auditoria
- Monitoramento
- Segredos Seguros

---

## 29. INCIDENT RESPONSE

Todo incidente deve possuir:

- Registro
- Classificação
- Responsável
- Mitigação
- Relatório

---

## 30. REGRA OFICIAL

Nenhuma funcionalidade poderá entrar em produção sem:

- Validação de Segurança
- Auditoria
- Logs
- Permissões
- Testes
