# scripts/golive — do zero ao ar em 4 comandos

Runbook completo: [`doc/PRIMEIRO_DEPLOY_REAL.md`](../../doc/PRIMEIRO_DEPLOY_REAL.md).

```bash
cp scripts/golive/golive.conf.example scripts/golive/golive.conf   # preencher (sem segredos)
bash scripts/golive/02-primeiro-deploy.sh --so-validar             # ensaio: monta e valida o .env, sem servidor
bash scripts/golive/01-provisionar.sh                              # VPS (quando existir)
bash scripts/golive/02-primeiro-deploy.sh                          # 1º deploy
bash scripts/golive/03-offsite-ensaio.sh                           # full + wal + restore-test no bucket (quando existir)
bash scripts/golive/04-pins.sh                                     # pins do app (quando o certificado real existir)
```

| Arquivo | Papel |
|---|---|
| `validar-env.mjs` | valida o `.env` inteiro; exit 1 listando cada problema. Também roda no servidor em todo deploy (`deploy-production.yml`) |
| `golive.conf.example` | IP, domínios, e-mail ACME, perfil — o único arquivo a preencher |
| `_comum.sh` | funções compartilhadas (carregar conf, ssh como `deploy`) |

Na VPS não há Node: o workflow roda o validador em `node:20-alpine` descartável.

## Evidência (2026-09-30)

| Teste | Resultado |
|---|---|
| `validar-env.mjs` contra `.env.production.example` | ✖ 31 problemas, exit 1 (bloqueia) |
| `02 --so-validar`, perfil homologação, segredos gerados pelo `td-secrets init` num arquivo descartável | ✔ exit 0, escape de observabilidade ligado com aviso |
| mesmo arquivo, perfil produção | ✖ 9 problemas (Sentry, alerta, S3, FCM, storage), exit 1 |
| homologação **sem** `RESEND_API_KEY` | ✔ exit 0 (e-mails desligados, com aviso) |
| produção sem `RESEND_API_KEY` · homologação com `JWT_SECRET` fraco | ✖ exit 1 · ✖ exit 1 |
| `.env` com `DB_RLS_ENFORCED=false` | ✖ bloqueado |
| homologação sem Sentry e sem o escape | ✖ "backend não sobe" (espelha `main.ts`) |
| `03` na stack local sem bucket | ✖ "offsite DESLIGADO", exit 1 |
| `bash -n` nos 5 scripts | ✔ |

Não executado aqui (depende de infraestrutura que não existe): `01` contra VPS
real, `02` com envio, caminho de sucesso do `03` (os comandos que ele encadeia —
`td-offsite.sh full/wal/restore-test` — foram provados contra S3 compatível em
2026-09-25) e `04` com certificado Let's Encrypt real.
