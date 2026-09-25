# ADR-0003 — Tokens e códigos em repouso sempre como hash

- **Status**: Aceito · **Decidido**: 2026-08/09 (remediação go-live, Contabilidade 7.2, login biométrico, LGPD) · **Registrado**: 2026-09-25

## Contexto

Achado real: o token de redefinição de senha era gravado **em texto puro** em
`users.reset_password_token`. Quem lesse a tabela (dump de backup, réplica mal
exposta, SQL injection em outro módulo) tinha um token **pronto para uso** para
qualquer conta com reset pendente — inclusive `MASTER_ADMIN`. A senha já era
hasheada; o token que a substitui temporariamente não era.

## Decisão

Nenhum segredo de uso único ou de sessão é persistido em claro:

| Segredo | Armazenado como |
|---|---|
| Token de reset de senha | SHA-256 (o e-mail leva o token cru) |
| Refresh token | bcrypt |
| Segredo do login biométrico (256 bits por aparelho) | SHA-256; o cru só no SecureStore do aparelho |
| OTP de troca de telefone/e-mail | SHA-256 |
| Convite B2B da Contabilidade | `token_hash` SHA-256 |
| Código de 2º fator do export LGPD | HMAC-SHA256 ligado ao id do desafio |
| Segredo MFA (precisa ser lido) | cifrado com AES-GCM (`encryptedColumn`), não hash |

**Por que SHA-256 e não Argon2 para tokens**: o token tem ≥ 128 bits de entropia
aleatória — não há dicionário para atacar; hash rápido basta e permite busca por
igualdade. Senha (baixa entropia, escolhida por humano) é outro caso — ADR-0004.
Códigos de 6 dígitos são a exceção de baixa entropia: por isso o HMAC com segredo
do servidor, validade curta e limite de tentativas.

## Consequências

- ✅ Dump do banco não entrega credencial utilizável.
- ⚠️ Token perdido não pode ser "reenviado" — só um novo gerado. Aceitável.
- ✅ Comparação sempre com `timingSafeEqual` onde o valor é comparado em memória.
