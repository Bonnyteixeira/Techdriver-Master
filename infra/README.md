# Infraestrutura como código — VPS de produção

Subir uma VPS nova é **1 comando** (`infra/vps/provision.sh`), idempotente
(rodar de novo não muda nada) e auto-verificado (termina com 15 controles
✅/❌ e sai ≠ 0 se algum falhar).

## Pré-requisitos (ações suas)

- [ ] VPS **Ubuntu 24.04 LTS** (ou 22.04 / Debian 12), ≥ 4 vCPU / 8 GB RAM / 160 GB SSD
      para a stack completa (Postgres + réplica, 2 backends, Redis, observabilidade, backup).
- [ ] Acesso root por chave SSH (padrão dos provedores).
- [ ] DNS: registros `A` de `painel.<dominio>` e `api.<dominio>` apontando para o IP.
- [ ] Um par de chaves só para deploy: `ssh-keygen -t ed25519 -f ~/.ssh/techdriver_deploy -C deploy`.

## 1. Provisionar

```bash
ssh root@IP 'bash -s' -- \
  --dominios "painel.seudominio.com.br,api.seudominio.com.br" \
  --email-acme ops@seudominio.com.br \
  --chave-deploy "$(cat ~/.ssh/techdriver_deploy.pub)" \
  --repo git@github.com:SUA_ORG/TechDriver-Master.git \
  < infra/vps/provision.sh
```

| Etapa | O que fica configurado |
|---|---|
| Pacotes | atualizações de segurança automáticas (`unattended-upgrades`) |
| Usuário | `deploy`: só chave SSH, senha travada, grupo `docker`, **sem sudo** |
| SSH | sem root, sem senha, `AllowUsers deploy`, `MaxAuthTries 3`, sem X11/agent forwarding |
| Firewall | UFW nega tudo que entra exceto SSH (com limite de taxa), 80 e 443 |
| Docker × firewall | regras na cadeia `DOCKER-USER`: porta publicada por container **não fura o UFW** (só 80/443 do Caddy passam) |
| fail2ban | sshd: 5 falhas/10 min → ban 1 h; reincidente → 1 semana (via UFW) |
| Docker | Engine + Compose v2 oficiais, logs com rotação (5×20 MB), `live-restore` |
| Sistema | fuso America/Sao_Paulo + NTP, swap se RAM < 4 GB, sysctl de rede |
| TLS | `.env` recebe `TD_DOMINIOS`/`TD_TLS` → o Caddy (`docker/Caddyfile`) tira certificado Let's Encrypt sozinho (ZeroSSL de reserva) |

Repositório privado: antes do clone, crie uma *deploy key* de **leitura** no GitHub
e coloque a privada em `/home/deploy/.ssh/id_ed25519` (ou rode o provisionamento sem
`--repo` e clone depois como `deploy`).

## 2. Segredos e primeira subida

```bash
# Do seu computador — .env de produção pronto (doc/SEGREDOS_PRODUCAO.md), sem arquivo temporário no servidor:
ssh deploy@IP 'umask 077; cat >> /opt/techdriver/.env' < ~/.techdriver-secrets/production.env

ssh deploy@IP
cd /opt/techdriver
docker compose -f docker-compose.yml -f docker-compose.gate6.yml up -d --build
docker compose -f docker-compose.yml -f docker-compose.gate6.yml exec backup /scripts/td-backup.sh status
```

O `.env` precisa também das variáveis **não secretas** de `.env.production.example`
(`FRONTEND_URL`, `API_PUBLIC_URL`, `WEBSITE_URL`…).

## 3. Deploy contínuo (GitHub Actions)

`Settings → Secrets and variables → Actions`:

| Secret | Valor |
|---|---|
| `PRODUCTION_HOST` | IP ou hostname da VPS |
| `PRODUCTION_USER` | `deploy` |
| `PRODUCTION_SSH_KEY` | conteúdo de `~/.ssh/techdriver_deploy` (privada) |
| `PRODUCTION_PORT` | `22` (ou o `--porta-ssh` usado) |
| `PRODUCTION_APP_DIR` | `/opt/techdriver` |

Sem esses secrets o workflow `deploy-production.yml` roda testes e build e **pula** o
deploy com aviso — nada quebra.

## Evidência — 2026-09-25

Ubuntu 24.04.4 limpa (container privilegiado com systemd), atacado a partir de
outro host da mesma rede:

| # | Teste | Resultado |
|---|---|---|
| 1 | 1ª execução em máquina zerada | ✅ exit 0, 15/15 controles, 5 min 36 s |
| 2 | 2ª execução (idempotência) | ✅ exit 0 em 26 s, arquivos/chaves/regras **byte a byte iguais**, 1 único bloco DOCKER-USER |
| 3 | Container publicado em `0.0.0.0:3000`, acessado de fora | ✅ bloqueado |
| 4 | **Baseline**: mesma coisa sem a regra DOCKER-USER, UFW ativo com `deny incoming` | ✅ HTTP 200 — prova que o Docker fura o UFW e que a regra é necessária |
| 5 | Porta 443 (edge) de fora | ✅ HTTP 200 |
| 6 | Regras após `systemctl restart docker` e após **reboot** (+ container novo publicado depois do reboot) | ✅ continuam bloqueando |
| 7 | SSH `deploy` + chave | ✅ entra, usa `docker` sem sudo; `sudo` exige senha que não existe |
| 8 | SSH `root` com a mesma chave | ✅ `Permission denied (publickey)` |
| 9 | Métodos de autenticação oferecidos | ✅ só `publickey` |
| 10 | Força bruta (7 tentativas espaçadas) | ✅ fail2ban bane o IP após 5 falhas; nem chave válida entra; `unbanip` libera |
| 11 | Força bruta rápida (> 6 conexões / 30 s) | ✅ `ufw limit` recusa antes mesmo do fail2ban |

Observação do teste: a imagem de container usada deixa `/run/nologin` após o boot
(o `systemd-user-sessions` não roda nela), o que bloqueia logins não-root até ser
removido. Numa VPS real esse arquivo só existe durante boot/desligamento.
