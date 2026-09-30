#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Passo 1 — provisiona a VPS (1 comando, idempotente).
#
#    bash scripts/golive/01-provisionar.sh
#
#  Pré-requisitos: VPS Ubuntu 24.04 com root por chave, DNS de DOMINIO_PAINEL e
#  DOMINIO_API apontando para VPS_IP, par de chaves CHAVE_DEPLOY(.pub).
#  Roda infra/vps/provision.sh (15 controles auto-verificados) e confere o DNS antes.
# ─────────────────────────────────────────────────────────────────────────────
source "$(dirname "$0")/_comum.sh"
carregar_conf VPS_IP DOMINIO_PAINEL DOMINIO_API EMAIL_ACME CHAVE_DEPLOY

[ -f "$CHAVE_DEPLOY.pub" ] || morrer "chave pública $CHAVE_DEPLOY.pub não existe — ssh-keygen -t ed25519 -f $CHAVE_DEPLOY -C deploy"

passo "DNS aponta para a VPS? (Let's Encrypt falha sem isso)"
for d in "$DOMINIO_PAINEL" "$DOMINIO_API"; do
  ip=$(getent hosts "$d" 2>/dev/null | awk '{print $1}' | head -1 || true)
  [ -z "$ip" ] && ip=$(nslookup "$d" 2>/dev/null | awk '/^Address: /{print $2}' | tail -1 || true)
  [ "$ip" = "$VPS_IP" ] || morrer "$d resolve para '${ip:-nada}', esperado $VPS_IP — crie/aguarde o registro A"
  ok "$d → $ip"
done

passo "Provisionando $VPS_IP (infra/vps/provision.sh)"
ssh -p "$PORTA_SSH" -o StrictHostKeyChecking=accept-new "root@$VPS_IP" 'bash -s' -- \
  --dominios "$DOMINIO_PAINEL,$DOMINIO_API" \
  --email-acme "$EMAIL_ACME" \
  --chave-deploy "$(cat "$CHAVE_DEPLOY.pub")" \
  --porta-ssh "$PORTA_SSH" \
  --dir "$APP_DIR" \
  ${REPO:+--repo "$REPO"} ${BRANCH:+--branch "$BRANCH"} \
  < "$RAIZ/infra/vps/provision.sh"

passo "Acesso como deploy (root não entra mais por SSH)"
ssh_deploy 'docker version --format "Docker {{.Server.Version}}" && ls -d '"$APP_DIR"
ok "VPS pronta — próximo: bash scripts/golive/02-primeiro-deploy.sh"
