'use strict';
// Import de efeito colateral — DEVE ser o PRIMEIRO import de todo script de
// auditoria/seed de fixture que cria contas:
//   .ts : import '../_guard/assert-not-production.cjs';
//   .mjs: import '../_guard/assert-not-production.cjs';
// Roda antes de qualquer outro módulo do script ser avaliado, portanto antes
// de qualquer conexão com banco/API. Em ambiente de produção (ou host
// não-local) aborta com exit 78 (EX_CONFIG) e mensagem explícita.
const path = require('path');
const { evaluate, effectiveEnv, defaultEnvFiles } = require('./production-guard.cjs');

const script = path.relative(process.cwd(), process.argv[1] || '<desconhecido>');
const { ok, reasons } = evaluate(effectiveEnv(process.env, defaultEnvFiles()));

if (!ok) {
  process.stderr.write(
    '\n⛔ ABORTADO — script de auditoria/fixture recusado neste ambiente.\n' +
    `   script: ${script}\n` +
    reasons.map((r) => `   motivo: ${r}\n`).join('') +
    '   Este script cria contas com senha de FIXTURE conhecida (ex.: MASTER_ADMIN g3-*)\n' +
    '   e nunca pode rodar contra produção. Nenhuma conexão foi aberta.\n\n',
  );
  process.exit(78);
}
