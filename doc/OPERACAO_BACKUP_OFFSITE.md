# Backup Offsite — como ativar

> Status em 2026-09-25: **código pronto e testado** (ver "Evidência" no fim). Falta só
> criar o bucket e as credenciais — nada neste documento exige mudar código.

O container `backup` já faz, no próprio servidor: base backup físico + dump lógico
diário, WAL contínuo (PITR), verificação semanal por restauração e alerta de backup
parado. O que faltava era uma **cópia fora do servidor**: se a VPS for perdida
(disco, conta suspensa, ransomware), hoje o backup morre junto.

`scripts/backup/td-offsite.sh` resolve isso:

| O quê | Quando | Destino no bucket |
|---|---|---|
| `base_*`, `dump_*.dump` + `.sha256`, `retention/` | logo após cada full (03:00) | `<prefixo>/snapshots` |
| segmentos de WAL | de hora em hora (`:05`) | `<prefixo>/wal` |

- **Criptografia no cliente, obrigatória** (rclone crypt, AES-256 + nomes de arquivo
  cifrados). O provedor do bucket nunca vê CPF, endereço ou nome de tabela. Sem
  `OFFSITE_CRYPT_PASSWORD` o script **se recusa** a enviar e alerta.
- **Retry** do comando inteiro (3×, espera crescente) além dos retries internos do rclone.
- **Conferência pós-upload**: `rclone cryptcheck` compara o dump mais recente com o
  objeto no bucket — "subiu" só conta se o conteúdo confere.
- **Alerta** em qualquer falha (mesmo `ALERT_WEBHOOK_URL` do backup) + métricas
  Prometheus + regras `BackupOffsiteStale` (26 h) e `BackupOffsiteWalStale` (2 h).
- **Falha do offsite não derruba o full local**: o backup no servidor continua
  válido; o offsite tem alerta próprio.

---

## 1. O que você precisa criar (checklist)

Recomendação: **Cloudflare R2** (sem custo de saída — restaurar não gera fatura
surpresa). Funciona igual com AWS S3, Backblaze B2 ou Wasabi.

- [ ] **Bucket** dedicado, ex.: `techdriver-backups-prod`, na região mais próxima da VPS
      *diferente* do provedor da VPS (outro provedor = outro domínio de falha).
- [ ] **Versionamento** ligado no bucket.
- [ ] **Object Lock / retenção** (proteção contra ransomware — nem quem tem a chave apaga):
  - AWS S3: Object Lock em modo *Compliance*, 35 dias (tem que ser ativado na criação do bucket).
  - R2: *Bucket lock rule* de 35 dias no prefixo `techdriver/`.
- [ ] **Regra de ciclo de vida**: expirar objetos com mais de **35 dias**
      (mesma janela de `RETAIN_WAL_DAYS`; o script nunca apaga nada remoto).
- [ ] **Chave de acesso de privilégio mínimo** — só este bucket, **sem Delete**:
  - AWS (política IAM do usuário `techdriver-backup`):
    ```json
    {
      "Version": "2012-10-17",
      "Statement": [
        { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::techdriver-backups-prod" },
        { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::techdriver-backups-prod/*" }
      ]
    }
    ```
  - R2: *Manage R2 API Tokens* → *Object Read & Write* → restrito ao bucket.
- [ ] **Duas senhas de criptografia** (geradas localmente, nunca reutilizadas):
      ```bash
      openssl rand -base64 36   # OFFSITE_CRYPT_PASSWORD
      openssl rand -base64 36   # OFFSITE_CRYPT_SALT
      ```
      ⚠️ **Sem essas duas senhas o backup offsite é irrecuperável.** Guarde-as no
      secret manager (ver `doc/SEGREDOS_PRODUCAO.md`) **e** numa cópia offline
      (cofre de senhas pessoal). Nunca só na VPS.

## 2. Configurar na VPS

No `.env` da raiz (o mesmo que o compose lê — gerado por `scripts/secrets/`):

```bash
OFFSITE_S3_BUCKET=techdriver-backups-prod
OFFSITE_S3_PROVIDER=Cloudflare            # AWS | Cloudflare | Backblaze | Wasabi | Other
OFFSITE_S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com   # vazio para AWS
OFFSITE_S3_REGION=auto                    # AWS: a região do bucket
OFFSITE_S3_PREFIX=techdriver
OFFSITE_S3_ACCESS_KEY_ID=...
OFFSITE_S3_SECRET_ACCESS_KEY=...
OFFSITE_CRYPT_PASSWORD=...
OFFSITE_CRYPT_SALT=...
# Opcional no 1º envio, se o WAL local for enorme: só o que tem menos de 72h
# OFFSITE_MAX_AGE=72h
```

Recriar só o serviço de backup (não derruba banco nem API):

```bash
docker compose -f docker-compose.yml -f docker-compose.gate6.yml up -d backup
```

## 3. Validar (5 minutos)

```bash
# 1º envio completo agora (não espera o cron das 03:00)
docker exec techdriver_backup /scripts/td-offsite.sh full
docker exec techdriver_backup /scripts/td-offsite.sh wal

# Ensaio de DR: baixa o dump mais recente DO BUCKET e confere o sha256
docker exec techdriver_backup /scripts/td-offsite.sh restore-test /tmp/restore-test

# O status horário passa a exigir o offsite em dia
docker exec techdriver_backup /scripts/td-backup.sh status
```

Esperado: `OK — snapshots enviados e conferidos`, `restore-test OK … sha256 confere`,
`status OK`. No Grafana/Prometheus: `td_backup_offsite_enabled 1`.

> ⚠️ Faça esta validação **antes do próximo deploy**: com `OFFSITE_S3_BUCKET`
> definido, o `td-backup.sh status` que o deploy roda no final passa a exigir um
> envio offsite concluído (snapshot < 26 h e WAL < 2 h). Sem o 1º envio, o deploy
> termina com erro de backup (a aplicação sobe, mas o workflow fica vermelho).

## 4. Restaurar a partir do bucket (servidor novo)

```bash
# Em qualquer máquina com rclone e as MESMAS variáveis OFFSITE_* exportadas:
BACKUP_DIR=/restore WAL_ARCHIVE_DIR=/restore-wal scripts/backup/td-offsite.sh restore-test /restore
# Base + WAL completos para PITR:
#   rclone copy tdcrypt:snapshots/base_<TS> /restore/base_<TS>
#   rclone copy tdcrypt:wal /restore-wal
# e seguir scripts/backup/td-pitr-restore.sh.
```

## 5. Rotação

| Segredo | Como rotacionar | Impacto |
|---|---|---|
| Chave S3 (`ACCESS_KEY_ID/SECRET`) | criar chave nova → trocar no `.env` → `up -d backup` → revogar a antiga | nenhum |
| `OFFSITE_CRYPT_PASSWORD/SALT` | **não rotacionar em uso**: objetos antigos só abrem com a senha antiga. Para trocar: novo `OFFSITE_S3_PREFIX` (ex.: `techdriver-2027`) + senhas novas; o prefixo antigo expira sozinho em 35 dias pelo ciclo de vida. Manter as senhas antigas guardadas até lá. | nenhum |

---

## Evidência — 2026-09-25 (bucket S3 local, SeaweedFS)

MinIO deixou de publicar imagens Docker públicas; o teste usou SeaweedFS (servidor
S3-compatível), com uma identidade restrita a Read/Write/List, dentro da rede do
container `backup` real, com os backups reais do ambiente.

| # | Cenário | Resultado |
|---|---|---|
| A | `full` — 2,49 GB (3 bases + dumps das últimas 30 h) | ✅ enviado em 535 s; `cryptcheck`: **0 diferenças** |
| B | `wal` — segmentos das últimas 2 h | ✅ 53 s |
| C | Conteúdo cru do bucket (79 objetos) | ✅ 0 nomes em claro; conteúdo começa com cabeçalho `RCLONE` (cifrado) |
| D | `restore-test` — baixar do bucket e conferir | ✅ dump volta com magic `PGDMP`, sha256 confere |
| E | S3 fora do ar | ✅ 3 tentativas com espera crescente → exit 1 → alerta recebido pelo alert-inbox |
| F | Credencial errada | ✅ exit 1 → alerta recebido |
| G | Sem senha de criptografia | ✅ **recusa enviar** → exit 1 → alerta recebido |
| H | Sem bucket configurado | ✅ no-op, exit 0 (ambientes sem offsite não mudam) |
| I | Integrado: `td-backup.sh full` → offsite automático → `status` | ✅ full 609 MB publicado e conferido no bucket; `status OK`; métricas `td_backup_offsite_*` expostas |
| J | Regras `BackupOffsiteStale`/`BackupOffsiteWalStale` | ✅ `promtool test rules` SUCCESS (dispara quando configurado e parado; silencioso quando desligado) |
