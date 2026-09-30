# Primeiro deploy real — runbook

> Pressupõe que **já existem**: a VPS (Ubuntu 24.04, root por chave), o DNS de
> `painel.` e `api.` apontando para ela, o bucket offsite (ex.: Cloudflare R2 com
> versionamento + object lock) e os segredos em `~/.techdriver-secrets/production.env`.
> Cada passo é **um comando**, idempotente, e para com erro explícito se algo faltar.
> Nada aqui precisa ser reconstruído de cabeça: os scripts estão em `scripts/golive/`.

| Perfil | Quando | O que é dispensado |
|---|---|---|
| `homologacao` | ambiente de teste, **sem usuários reais** | Sentry, alerta externo, e-mail (Resend), storage S3, FCM, lojas |
| `producao` | usuários reais | nada |

Homologação exige só VPS + DNS + bucket. O resto (lojas, biometria, Sentry,
secret manager) é para produção pública.

---

## 0. Uma vez, no seu computador (≈ 15 min)

```bash
# chave SÓ de deploy
ssh-keygen -t ed25519 -f ~/.ssh/techdriver_deploy -C deploy

# segredos (gera os geráveis; nenhum valor é impresso)
node scripts/secrets/td-secrets.mjs init
# externos — cada um lido do stdin
node scripts/secrets/td-secrets.mjs definir RESEND_API_KEY        # só produção (homologação sobe sem e-mail)
node scripts/secrets/td-secrets.mjs definir MASTER_ADMIN_EMAIL
node scripts/secrets/td-secrets.mjs definir OFFSITE_S3_BUCKET
node scripts/secrets/td-secrets.mjs definir OFFSITE_S3_ENDPOINT        # https://<account>.r2.cloudflarestorage.com
node scripts/secrets/td-secrets.mjs definir OFFSITE_S3_ACCESS_KEY_ID   # token R2 com Put/Get/List, SEM Delete
node scripts/secrets/td-secrets.mjs definir OFFSITE_S3_SECRET_ACCESS_KEY
node scripts/secrets/td-secrets.mjs verificar

# backup cifrado dos segredos em 2 destinos (pede a frase-senha)
TD_SECRETS_BACKUP_DIRS="D:\\td-secrets;C:\\Users\\voce\\OneDrive\\td-secrets" \
  node scripts/secrets/td-secrets.mjs backup

# configuração do go-live (sem segredos)
cp scripts/golive/golive.conf.example scripts/golive/golive.conf   # preencher IP, domínios, e-mail ACME, PERFIL

# ensaio sem servidor: monta e valida o .env final
bash scripts/golive/02-primeiro-deploy.sh --so-validar
```

`OFFSITE_CRYPT_PASSWORD`/`_SALT` são gerados pelo `init`. **Sem eles não há como
ler o backup** — o backup dos segredos em 2 destinos é o que os protege.

## 1. Provisionar a VPS (≈ 6 min)

```bash
bash scripts/golive/01-provisionar.sh
```

Confere o DNS antes (Let's Encrypt falha sem ele), roda `infra/vps/provision.sh`
(15 controles: SSH endurecido, UFW + DOCKER-USER, fail2ban, Docker, usuário
`deploy` sem sudo) e termina entrando como `deploy`. Repositório privado: crie
antes uma *deploy key* de **leitura** no GitHub (ver `infra/README.md`).

## 2. Primeiro deploy (≈ 10 min)

```bash
bash scripts/golive/02-primeiro-deploy.sh
```

1. `td-secrets verificar` + monta o `.env` final (exemplo + domínios + segredos)
2. `validar-env.mjs` — **para aqui** se houver variável vazia, placeholder,
   escape de teste, RLS desligado ou observabilidade que impediria o boot
3. envia o `.env` por SSH (0600, sem arquivo temporário no servidor)
4. no servidor: valida de novo → build → migrations → seed do 1º admin → sobe tudo
5. confere `https://api…/api/v1/health/live` e o painel **com o TLS real**, e o
   container de backup de pé

Primeiro login: `MASTER_ADMIN_EMAIL` + a senha em `production.env`. Troque a
senha e cadastre o MFA no primeiro acesso.

## 3. Backup offsite + ensaio de restauração (≈ 10 min)

```bash
bash scripts/golive/03-offsite-ensaio.sh
```

`td-backup.sh full` → `td-offsite.sh full` (cifrado + cryptcheck) → `td-offsite.sh wal`
→ `td-offsite.sh restore-test` (baixa do **bucket** e confere sha256) →
`pg_restore --list` (dump legível). Qualquer falha → exit ≠ 0. Daí em diante o
cron do container `backup` faz o offsite sozinho; o alerta `BackupOffsite*` avisa se parar.

## 4. Deploy contínuo

GitHub → *Settings → Environments → production → Secrets*: `PRODUCTION_HOST`,
`PRODUCTION_USER=deploy`, `PRODUCTION_SSH_KEY` (privada de `~/.ssh/techdriver_deploy`),
`PRODUCTION_PORT`, `PRODUCTION_APP_DIR=/opt/techdriver`. A partir daí cada push em
`main`: testes → build → **validação do `.env` no servidor** → snapshot → migrations
→ verificação da cadeia de auditoria → rolling update → backup de pé.

## 5. App móvel — só para produção pública

```bash
bash scripts/golive/04-pins.sh      # pins SPKI do certificado REAL (CA, nunca a folha)
git add mobile/config/api-pins.json mobile/android/app/src/main/res/xml/network_security_config.xml
git commit -m "chore(mobile): pins do certificado de produção"
cd mobile && eas build --profile production --platform all
```

O hook `eas-build-pre-install` bloqueia build de produção enquanto os pins forem
placeholder. Antes de publicar: testar o login biométrico em aparelho real.

## 6. Antes de abrir para usuários reais (não bloqueia homologação)

- [ ] `PERFIL=producao` no `golive.conf` e `02-primeiro-deploy.sh` de novo (exige Sentry, alerta, S3, FCM)
- [ ] Observar `techdriver_rls_queries_sem_contexto_total` em **zero** por um período em
      produção e só então o corte do bypass (`ALTER ROLE techdriver_app RESET app.bypass_rls` — ADR-0001)
- [ ] Chave FCM: gerar uma nova no projeto Firebase **do app** e aposentar a de
      `plataforma-techdriver-d9530` (ver relatório de 2026-09-30)
- [ ] Decidir a regra de cobrança do cartão (estimativa × valor final) — ver
      `backend/scripts/audit/e2e-corrida-rls/README.md`
- [ ] Caixa `security@`, Sentry, Play Console / Apple Developer

## Se algo der errado

| Sintoma | Onde olhar |
|---|---|
| `01` para no DNS | registro A ainda não propagou: `nslookup api.seudominio…` |
| `02` para na validação | a mensagem nomeia cada variável; corrija em `production.env` (`definir`) ou `golive.conf` |
| `02` para no `/health` | `ssh deploy@IP 'cd /opt/techdriver && docker compose -f docker-compose.yml -f docker-compose.gate6.yml logs --tail=200 backend caddy'` |
| certificado não sai | Caddy precisa das portas 80/443 livres e do DNS certo; `logs caddy` |
| `03` diz "offsite DESLIGADO" | `OFFSITE_*` não chegaram ao container: `… up -d backup` depois de corrigir o `.env` |
| rollback | o deploy imprime `PREV_SHA`; `git reset --hard $PREV_SHA` + restore do snapshot (`doc/OPERACAO_BACKUP_OFFSITE.md`) |
