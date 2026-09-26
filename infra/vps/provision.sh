#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — provisiona uma VPS do ZERO, de forma reproduzível e idempotente
#  (rodar 2× não quebra nem duplica nada).
#
#  Alvo: Ubuntu 22.04 / 24.04 LTS ou Debian 12, recém-criada, acesso root por chave.
#
#  Uso (do seu computador, 1 comando):
#    ssh root@IP 'bash -s' -- \
#      --dominios "painel.seudominio.com.br,api.seudominio.com.br" \
#      --email-acme ops@seudominio.com.br \
#      --chave-deploy "$(cat ~/.ssh/techdriver_deploy.pub)" \
#      --repo git@github.com:SUA_ORG/TechDriver-Master.git \
#      < infra/vps/provision.sh
#
#  Opções:
#    --dominios LISTA     domínios do Caddy (TLS Let's Encrypt automático)
#    --email-acme EMAIL   e-mail da conta ACME (avisos de expiração)
#    --tls-interno        CA interna do Caddy em vez de Let's Encrypt (staging/teste sem DNS)
#    --chave-deploy CHAVE chave PÚBLICA SSH do usuário `deploy` (obrigatória)
#    --porta-ssh N        porta do sshd (default 22)
#    --repo URL           clona o repositório em --dir (opcional)
#    --branch NOME        default main
#    --dir CAMINHO        default /opt/techdriver
#    --swap GB            cria swapfile se a máquina tiver < 4 GB de RAM (default 2; 0 = não)
#
#  O que faz (cada etapa verificada no fim — exit ≠ 0 se algum controle falhar):
#    1. pacotes + atualizações automáticas de segurança (unattended-upgrades)
#    2. usuário `deploy` sem senha, só chave SSH, no grupo docker, SEM sudo
#    3. SSH endurecido: sem root, sem senha, AllowUsers deploy, MaxAuthTries 3
#    4. firewall UFW: nega tudo que entra, exceto SSH (com limite de taxa), 80, 443
#       + regras DOCKER-USER: porta publicada por container NÃO fura o firewall
#    5. fail2ban: sshd + reincidentes
#    6. Docker Engine + Compose (repositório oficial), log com rotação, live-restore
#    7. relógio (America/Sao_Paulo, NTP), swap, sysctl
#    8. diretório da aplicação, clone do repo, .env com TD_DOMINIOS/TD_TLS para o Caddy
#
#  Segredos NÃO são tratados aqui: ver doc/SEGREDOS_PRODUCAO.md (enviar o .env
#  pronto por scp/vault-pull). Runbook completo: infra/README.md
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

DOMINIOS=""; EMAIL_ACME=""; TLS_INTERNO=0; CHAVE_DEPLOY=""; PORTA_SSH=22
REPO=""; BRANCH=main; APP_DIR=/opt/techdriver; SWAP_GB=2
while [ $# -gt 0 ]; do
  case "$1" in
    --dominios) DOMINIOS="$2"; shift 2 ;;
    --email-acme) EMAIL_ACME="$2"; shift 2 ;;
    --tls-interno) TLS_INTERNO=1; shift ;;
    --chave-deploy) CHAVE_DEPLOY="$2"; shift 2 ;;
    --porta-ssh) PORTA_SSH="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    --dir) APP_DIR="$2"; shift 2 ;;
    --swap) SWAP_GB="$2"; shift 2 ;;
    *) echo "opção desconhecida: $1" >&2; exit 2 ;;
  esac
done

passo() { echo -e "\n\033[1;34m▶ $*\033[0m"; }
ok() { echo "  ✔ $*"; }
morrer() { echo "  ✖ $*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || morrer "rode como root"
. /etc/os-release
case "$ID:$VERSION_ID" in ubuntu:22.04|ubuntu:24.04|debian:12) ;; *) morrer "SO não suportado: $PRETTY_NAME (use Ubuntu 22.04/24.04 ou Debian 12)";; esac
[[ "$CHAVE_DEPLOY" =~ ^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256|sk-ssh-ed25519@openssh.com)\ [A-Za-z0-9+/=]+ ]] || morrer "--chave-deploy ausente ou não é uma chave pública SSH"
[[ "$PORTA_SSH" =~ ^[0-9]+$ ]] || morrer "--porta-ssh inválida"
if [ "$TLS_INTERNO" = 0 ]; then
  [ -n "$DOMINIOS" ] || morrer "--dominios obrigatório (ou --tls-interno para staging/teste)"
  [[ "$EMAIL_ACME" == *@* ]] || morrer "--email-acme obrigatório com Let's Encrypt"
fi
export DEBIAN_FRONTEND=noninteractive

# ── 1. pacotes base + atualizações automáticas de segurança ──────────────────
passo "1/8 pacotes e atualizações automáticas"
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg ufw fail2ban unattended-upgrades \
  openssh-server git jq chrony iproute2 iptables sudo >/dev/null
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
ok "unattended-upgrades ligado (patches de segurança diários)"

# ── 2. usuário deploy ────────────────────────────────────────────────────────
passo "2/8 usuário deploy (sem root, sem senha, só chave)"
getent group docker >/dev/null || groupadd docker
if ! id deploy >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash --groups docker deploy
fi
usermod -aG docker deploy
passwd -l deploy >/dev/null 2>&1 || true                      # sem login por senha
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
AK=/home/deploy/.ssh/authorized_keys
touch "$AK"; grep -qxF "$CHAVE_DEPLOY" "$AK" || echo "$CHAVE_DEPLOY" >> "$AK"
chown deploy:deploy "$AK"; chmod 600 "$AK"
rm -f /etc/sudoers.d/deploy                                    # deploy NÃO tem sudo
ok "deploy: grupo docker, chave instalada, senha travada, sem sudo"

# ── 3. SSH endurecido ────────────────────────────────────────────────────────
passo "3/8 SSH endurecido"
mkdir -p /etc/ssh/sshd_config.d
cat > /etc/ssh/sshd_config.d/10-techdriver.conf <<EOF
# Gerado por infra/vps/provision.sh — não editar à mão.
Port $PORTA_SSH
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PubkeyAuthentication yes
AuthenticationMethods publickey
MaxAuthTries 3
LoginGraceTime 20
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding local
ClientAliveInterval 300
ClientAliveCountMax 2
AllowUsers deploy
EOF
# Garante que o arquivo principal inclui o diretório (Debian 12/Ubuntu já incluem).
grep -q '^Include /etc/ssh/sshd_config.d/\*.conf' /etc/ssh/sshd_config || \
  sed -i '1i Include /etc/ssh/sshd_config.d/*.conf' /etc/ssh/sshd_config
mkdir -p /run/sshd
sshd -t || morrer "configuração do sshd inválida — nada recarregado"
systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || systemctl restart ssh
ok "root e senha desligados; só 'deploy' por chave (sua sessão root atual continua aberta)"

# ── 4. firewall ──────────────────────────────────────────────────────────────
passo "4/8 firewall (UFW + DOCKER-USER)"
IF_EXT="$(ip -o -4 route show to default | awk '{print $5; exit}')"
[ -n "$IF_EXT" ] || morrer "não achei a interface de saída padrão"
# Docker publica portas por DNAT na cadeia FORWARD, ANTES das regras do UFW —
# `ports: '3000:80'` ficaria aberto para a internet mesmo com `ufw deny`. A
# cadeia DOCKER-USER roda antes das regras do Docker: aqui só passa conexão
# NOVA vinda de fora se o destino ORIGINAL for 80/443 (o Caddy). Todo o resto
# publicado (frontend :3000, Grafana, backend, banco) fica só local.
MARCA_INI="# BEGIN techdriver DOCKER-USER"; MARCA_FIM="# END techdriver DOCKER-USER"
sed -i "/$MARCA_INI/,/$MARCA_FIM/d" /etc/ufw/after.rules
cat >> /etc/ufw/after.rules <<EOF
$MARCA_INI
*filter
:DOCKER-USER - [0:0]
-A DOCKER-USER -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN
-A DOCKER-USER ! -i $IF_EXT -j RETURN
-A DOCKER-USER -p tcp -m conntrack --ctorigdstport 80 --ctdir ORIGINAL -j RETURN
-A DOCKER-USER -p tcp -m conntrack --ctorigdstport 443 --ctdir ORIGINAL -j RETURN
-A DOCKER-USER -p udp -m conntrack --ctorigdstport 443 --ctdir ORIGINAL -j RETURN
-A DOCKER-USER -j DROP
COMMIT
$MARCA_FIM
EOF
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw limit "$PORTA_SSH/tcp" comment 'ssh (limite de taxa)' >/dev/null
ufw allow 80/tcp comment 'http → redirect https' >/dev/null
ufw allow 443/tcp comment 'https' >/dev/null
ufw allow 443/udp comment 'http/3' >/dev/null
ufw --force enable >/dev/null
ufw reload >/dev/null
ok "entrada: só $PORTA_SSH (limitado), 80, 443 — portas de container bloqueadas para fora (interface $IF_EXT)"

# ── 5. fail2ban ──────────────────────────────────────────────────────────────
passo "5/8 fail2ban"
cat > /etc/fail2ban/jail.d/techdriver.local <<EOF
[DEFAULT]
bantime  = 1h
findtime = 10m
maxretry = 5
backend  = systemd
banaction = ufw

[sshd]
enabled = true
port    = $PORTA_SSH

[recidive]
enabled  = true
bantime  = 1w
findtime = 1d
maxretry = 3
EOF
systemctl enable fail2ban >/dev/null 2>&1
systemctl restart fail2ban
ok "sshd: 5 falhas em 10 min → 1 h de ban; reincidente (3 bans/dia) → 1 semana"

# ── 6. Docker Engine + Compose ───────────────────────────────────────────────
passo "6/8 Docker Engine + Compose (repositório oficial)"
if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/$ID/gpg" | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/$ID $VERSION_CODENAME stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
fi
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "20m", "max-file": "5" },
  "live-restore": true,
  "userland-proxy": false
}
EOF
systemctl enable docker >/dev/null 2>&1
systemctl restart docker
# Docker recria a cadeia DOCKER-USER vazia no start — recarrega o UFW depois.
ufw reload >/dev/null
ok "$(docker --version | cut -d, -f1) · $(docker compose version --short) · logs com rotação 5×20 MB"

# ── 7. relógio, swap, sysctl ─────────────────────────────────────────────────
passo "7/8 relógio, swap, kernel"
timedatectl set-timezone America/Sao_Paulo 2>/dev/null || ln -sf /usr/share/zoneinfo/America/Sao_Paulo /etc/localtime
systemctl enable --now chrony >/dev/null 2>&1 || true
MEM_GB=$(awk '/MemTotal/{printf "%d", $2/1024/1024}' /proc/meminfo)
if [ "$SWAP_GB" -gt 0 ] && [ "$MEM_GB" -lt 4 ] && ! swapon --show | grep -q /swapfile; then
  fallocate -l "${SWAP_GB}G" /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  ok "swap de ${SWAP_GB} GB criado (RAM: ${MEM_GB} GB)"
fi
cat > /etc/sysctl.d/90-techdriver.conf <<'EOF'
vm.swappiness = 10
vm.overcommit_memory = 1
net.core.somaxconn = 4096
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
EOF
sysctl --system >/dev/null 2>&1 || true
ok "fuso America/Sao_Paulo + NTP, sysctl aplicado"

# ── 8. aplicação ─────────────────────────────────────────────────────────────
passo "8/8 diretório da aplicação"
install -d -m 750 -o deploy -g deploy "$APP_DIR"
if [ -n "$REPO" ] && [ ! -d "$APP_DIR/.git" ]; then
  # Repo privado: a chave de LEITURA do repositório (deploy key do GitHub) vai
  # em /home/deploy/.ssh/id_ed25519 — ver infra/README.md.
  sudo -u deploy -H git clone --branch "$BRANCH" "$REPO" "$APP_DIR" || \
    echo "  ⚠ clone falhou (repo privado sem deploy key?) — clonar depois como deploy"
fi
ENV_FILE="$APP_DIR/.env"
touch "$ENV_FILE"; chown deploy:deploy "$ENV_FILE"; chmod 600 "$ENV_FILE"
if [ "$TLS_INTERNO" = 1 ]; then SITE="${DOMINIOS:-localhost}"; TLS=internal; else SITE="$DOMINIOS"; TLS="$EMAIL_ACME"; fi
# Só as chaves do edge; o resto do .env (segredos) vem de doc/SEGREDOS_PRODUCAO.md.
for kv in "TD_DOMINIOS=${SITE//,/, }" "TD_TLS=$TLS" "ACME_EMAIL=${EMAIL_ACME:-ops@localhost}"; do
  k="${kv%%=*}"
  if grep -q "^$k=" "$ENV_FILE"; then sed -i "s|^$k=.*|$kv|" "$ENV_FILE"; else echo "$kv" >> "$ENV_FILE"; fi
done
ok "$APP_DIR (dono deploy, 750) · .env 600 com TD_DOMINIOS/TD_TLS para o Caddy"

# ── verificação final ────────────────────────────────────────────────────────
passo "verificação"
FALHAS=0
checar() { if eval "$2" >/dev/null 2>&1; then echo "  ✅ $1"; else echo "  ❌ $1"; FALHAS=$((FALHAS + 1)); fi; }
SSHD_T="$(sshd -T 2>/dev/null)"
checar "sshd: PermitRootLogin no"            "grep -qx 'permitrootlogin no' <<<\"\$SSHD_T\""
checar "sshd: PasswordAuthentication no"     "grep -qx 'passwordauthentication no' <<<\"\$SSHD_T\""
checar "sshd: AllowUsers deploy"             "grep -qx 'allowusers deploy' <<<\"\$SSHD_T\""
checar "sshd: porta $PORTA_SSH"              "grep -qx 'port $PORTA_SSH' <<<\"\$SSHD_T\""
checar "deploy sem senha utilizável"         "passwd -S deploy | awk '{print \$2}' | grep -qE '^(L|LK)$'"
checar "deploy sem sudo"                     "! sudo -l -U deploy 2>/dev/null | grep -q '(ALL'"
checar "deploy no grupo docker"              "id -nG deploy | grep -qw docker"
checar "UFW ativo, entrada negada por padrão" "ufw status verbose | grep -q 'Status: active' && ufw status verbose | grep -q 'deny (incoming)'"
regras_extras() { ufw status | awk '/ALLOW|LIMIT/{print $1}' | sort -u | grep -vxE "($PORTA_SSH/tcp|80/tcp|443/tcp|443/udp)" || true; }
checar "UFW: só $PORTA_SSH/80/443 liberados"   "[ -z \"\$(regras_extras)\" ]"
checar "DOCKER-USER com DROP final"          "iptables -S DOCKER-USER | tail -1 | grep -q -- '-j DROP'"
checar "fail2ban: jail sshd ativa"           "fail2ban-client status sshd"
checar "Docker rodando"                       "docker info"
checar "Compose v2"                           "docker compose version"
checar "atualizações automáticas ligadas"    "grep -q 'Unattended-Upgrade \"1\"' /etc/apt/apt.conf.d/20auto-upgrades"
checar ".env com permissão 600"              "[ \"\$(stat -c %a $ENV_FILE)\" = 600 ]"
[ "$FALHAS" = 0 ] || morrer "$FALHAS controle(s) falharam"
echo -e "\n\033[1;32m✔ VPS pronta.\033[0m Próximos passos (infra/README.md):"
echo "  1. enviar o .env de produção (doc/SEGREDOS_PRODUCAO.md) — as chaves TD_* já estão lá"
echo "  2. ssh deploy@<host> -p $PORTA_SSH → cd $APP_DIR → docker compose -f docker-compose.yml -f docker-compose.gate6.yml up -d"
echo "  3. GitHub → Secrets: PRODUCTION_HOST, PRODUCTION_USER=deploy, PRODUCTION_SSH_KEY, PRODUCTION_PORT=$PORTA_SSH"
