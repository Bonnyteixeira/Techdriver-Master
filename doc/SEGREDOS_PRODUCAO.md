# Segredos de Produção — geração, guarda, distribuição e rotação

> Ferramenta: `scripts/secrets/td-secrets.mjs` (versionada; **nunca** os valores).
> Node ≥ 18, sem dependências, roda igual no Windows e na VPS. Nenhum comando
> imprime um valor — só nomes, idade e um hash truncado (`sha256 1a2b3c4d…`)
> para você conferir que duas cópias são iguais sem expor o segredo.

## Onde os segredos vivem

```
                         ┌────────────────────────────┐
  td-secrets init/       │ ~/.techdriver-secrets/     │  fonte de trabalho (ACL/0600 só do dono)
  rotacionar/definir ──▶ │   production.env (+ .meta) │
                         └──────┬───────────┬─────────┘
                    backup      │           │  vault-push (confere lendo de volta)
          (AES-256-GCM, scrypt) │           ▼
         ┌──────────────────────┴──┐   ┌──────────────────────┐   vault-pull   ┌──────────────┐
         │ destino 1 (disco externo)│   │ Vault / OpenBao KV v2 │ ─────────────▶ │ VPS .env 0600│
         │ destino 2 (nuvem pessoal)│   │ (histórico de versões)│                └──────────────┘
         └──────────────────────────┘   └──────────────────────┘
```

- **Backup cifrado em ≥ 2 destinos** (`backup`): o script recusa rodar com menos de
  dois. Cada cópia é **relida do disco e decifrada** antes de ser dada como boa.
  Formato `.tdsec` = AES-256-GCM com chave derivada por scrypt (N=2¹⁷); frase errada
  ou 1 byte adulterado = erro, nunca lixo silencioso. Mantém as 20 mais recentes.
- **Secret manager** (`vault-push` / `vault-pull`): API KV v2 do HashiCorp Vault —
  funciona com Vault (HCP ou self-hosted) e **OpenBao** (fork open-source). O push
  recusa um arquivo que não passa em `verificar`; o pull também valida antes de gravar.
- **Nunca** no git, em issue, em chat ou em variável de CI que não seja *secret*.

## Primeiro uso (o que falta você fazer)

Hoje existe `C:\Users\Usuario\.techdriver-secrets\production.env` com 8 segredos,
**cópia única**. Para sair disso:

```powershell
# 1. Completa o que falta (gera ASAAS_WEBHOOK_TOKEN, senhas de seed, senhas do offsite)
node scripts/secrets/td-secrets.mjs completar

# 2. Segredos EXTERNOS (vêm do painel do provedor) — valor pelo stdin, nunca como argumento
node scripts/secrets/td-secrets.mjs definir RESEND_API_KEY      # cole o valor + Enter, depois Ctrl+Z Enter

# 3. Confere as regras de produção
node scripts/secrets/td-secrets.mjs verificar

# 4. Backup cifrado em 2 lugares (ex.: pendrive + OneDrive). A frase-senha é pedida sem eco;
#    GUARDE-A no seu gerenciador de senhas pessoal — sem ela os backups não abrem.
$env:TD_SECRETS_BACKUP_DIRS = "E:\techdriver-secrets;C:\Users\Usuario\OneDrive\techdriver-secrets"
node scripts/secrets/td-secrets.mjs backup

# 5. (Opcional, recomendado) secret manager
$env:VAULT_ADDR = "https://vault.seu-dominio:8200"; $env:VAULT_TOKEN = "<token com policy só neste path>"
node scripts/secrets/td-secrets.mjs vault-push
```

Na VPS (feito pelo provisionamento, `infra/`), o `.env` vem de `vault-pull` **ou**
é enviado por `scp` a partir do notebook — nunca digitado à mão no servidor.

## Catálogo e rotação

`node scripts/secrets/td-secrets.mjs status` mostra a idade de cada um e marca
**⚠ VENCIDO** quando passa da política. Rotacionar = `rotacionar NOME` (faz backup
cifrado ANTES, gera o valor novo e imprime o runbook) → `backup` → `vault-push` →
aplicar o runbook no servidor.

| Segredo | Origem | Política | Como aplicar a rotação no servidor | Impacto |
|---|---|---|---|---|
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | gerado | 180 d | trocar no `.env` → `up -d backend` (rolling) | todos fazem login de novo |
| `ENCRYPTION_KEY` | gerado | 365 d | o script move a atual para `ENCRYPTION_KEY_PREVIOUS`; deploy → `backend/scripts/reencrypt-secrets.ts` → deploy sem `_PREVIOUS` | nenhum (chave dupla durante a transição) |
| `POSTGRES_PASSWORD` (papel migrator) | gerado | 180 d | `ALTER ROLE techdriver PASSWORD '…'` → `.env` → `up -d backup pg_exporter pgbouncer backend` | segundos |
| `APP_DB_PASSWORD` (papel da aplicação) | gerado | 180 d | `ALTER ROLE techdriver_app PASSWORD '…'` → `.env` → `up -d pgbouncer backend` | segundos |
| `REDIS_PASSWORD` | gerado | 180 d | `.env` → `up -d redis redis_exporter backend` | sockets reconectam |
| `METRICS_TOKEN` | gerado | 180 d | `.env` → `up -d prometheus backend` | lacuna de 1 scrape |
| `GRAFANA_ADMIN_PASSWORD` | gerado | 180 d | `grafana-cli admin reset-admin-password` + `.env` | nenhum |
| `ASAAS_WEBHOOK_TOKEN` | gerado | 365 d | trocar no painel Asaas e no `.env` juntos → `up -d backend` | webhooks recusados na janela da troca |
| `MASTER_ADMIN_PASSWORD` / `SUPER_ADMIN_PASSWORD` | gerado | só no 1º seed | depois do 1º login a troca é pela própria conta | — |
| `OFFSITE_CRYPT_PASSWORD` / `_SALT` | gerado | **não rotacionar em uso** | ver `doc/OPERACAO_BACKUP_OFFSITE.md` §5 | — |
| `OFFSITE_S3_*`, `STORAGE_S3_*` | externo | 365 d | chave nova no provedor → `definir` → `up -d` → revogar a antiga | nenhum |
| `RESEND_API_KEY`, `FCM_PRIVATE_KEY`, `SENTRY_DSN` | externo | 365 d | idem | nenhum |
| Chaves de gateway de pagamento / Google Maps | **no banco** (por franquia), cifradas com `ENCRYPTION_KEY` | pelo provedor | trocar na tela de Integrações do Painel | nenhum |

**Vazamento suspeito** (notebook perdido, `.env` colado em algum lugar): rotacionar
**todos** os gerados de uma vez (`rotacionar JWT_SECRET JWT_REFRESH_SECRET ENCRYPTION_KEY POSTGRES_PASSWORD APP_DB_PASSWORD REDIS_PASSWORD METRICS_TOKEN GRAFANA_ADMIN_PASSWORD`),
aplicar os runbooks acima e revogar as chaves externas no provedor. Valores já
publicados um dia vão para `KNOWN_PUBLIC_SECRET_SHA256` em
`backend/src/common/config/production-secrets.ts` — o boot em produção os recusa.

## Evidência — 2026-09-25

Rodado contra arquivo de teste (o arquivo real não foi tocado) + OpenBao dev em Docker:

| # | Teste | Resultado |
|---|---|---|
| 1 | `init` gera 13 segredos; 2º `init` recusa sobrescrever | ✅ |
| 2 | `verificar` acusa externo obrigatório ausente; passa após `definir` (valor via stdin) | ✅ |
| 3 | `backup` com 1 destino → recusado; com 2 → gravado, relido e conferido nos 2 | ✅ |
| 4 | `restaurar` com frase errada → erro; certa → arquivo **byte a byte idêntico** | ✅ |
| 5 | `.tdsec` com 1 byte adulterado → GCM recusa | ✅ |
| 6 | 29 valores procurados em claro nos `.tdsec` e em toda saída de terminal | ✅ 0 encontrados |
| 7 | `rotacionar ENCRYPTION_KEY JWT_SECRET` → backup pré-rotação nos 2 destinos, `_PREVIOUS` = chave antiga | ✅ |
| 8 | `rotacionar` de segredo externo → recusado | ✅ |
| 9 | `vault-push` (confere lendo de volta) → `vault-pull` em outro arquivo = mesmo conteúdo | ✅ |
| 10 | Token errado → HTTP 403 tratado; push de arquivo com placeholder → recusado | ✅ |
| 11 | Arquivo gerado no Windows: ACL = só o usuário dono (`icacls`) | ✅ |
