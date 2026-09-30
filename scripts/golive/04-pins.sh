#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Passo 4 — certificate pinning do app com o certificado REAL de produção
#  (1 comando). Só depois que https://DOMINIO_API responde com Let's Encrypt.
#
#    bash scripts/golive/04-pins.sh
#
#  aplicar → grava mobile/config/api-pins.json + network_security_config.xml
#  verificar → exit ≠ 0 se o app NÃO conectaria com os pins gravados
#  O hook eas-build-pre-install (pins.mjs checar-build) já bloqueia build de
#  produção com placeholder — este passo é o que o destrava.
# ─────────────────────────────────────────────────────────────────────────────
source "$(dirname "$0")/_comum.sh"
carregar_conf DOMINIO_API

passo "Certificado de https://$DOMINIO_API é público (não a CA interna do Caddy)?"
node -e '
const tls = require("tls");
const s = tls.connect(443, process.argv[1], { servername: process.argv[1] }, () => {
  const c = s.getPeerCertificate(true); s.end();
  if (!s.authorized) { console.error("✖ cadeia NÃO confiável:", s.authorizationError); process.exit(1); }
  console.log("✔ emissor:", c.issuer.O, c.issuer.CN, "· válido até", c.valid_to);
});
s.on("error", (e) => { console.error("✖", e.message); process.exit(1); });' "$DOMINIO_API"

cd "$RAIZ/mobile"
passo "pins:aplicar"
npm run -s pins:aplicar -- --host "$DOMINIO_API"
passo "pins:verificar"
npm run -s pins:verificar -- --host "$DOMINIO_API"
ok "pins gravados e verificados — commitar mobile/config/api-pins.json e o network_security_config.xml, depois gerar o build EAS"
