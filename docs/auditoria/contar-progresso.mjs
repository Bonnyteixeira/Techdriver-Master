// Recalcula a tabela "Contagem" do PROGRESSO.md (itens C por etapa e prioridade).
//   node docs/auditoria/contar-progresso.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const arquivo = join(dirname(fileURLToPath(import.meta.url)), 'PROGRESSO.md');
const linhas = readFileSync(arquivo, 'utf8')
  .split(/\r?\n/)
  .filter((l) => /^\| (P0|P1|P2|RN|TELA|EST|PUSH|F\d|T|COMP|DOC|CAP|GAP|MEN|DEC|DIA)-/.test(l))
  .map((l) => l.split('|').map((c) => c.trim()));

const tipos = {};
const porEtapa = {};
const status = {};
for (const r of linhas) {
  const [, , tipo] = r;
  tipos[tipo] = (tipos[tipo] ?? 0) + 1;
  if (tipo !== 'C') continue;
  const ip = r.findIndex((x, i) => i > 2 && /^P[012]$/.test(x));
  const etapa = r[ip + 1].split('/')[0];
  porEtapa[etapa] ??= { P0: 0, P1: 0, P2: 0 };
  porEtapa[etapa][r[ip]]++;
  const s = r[ip + 2].split(' ')[0];
  status[s] = (status[s] ?? 0) + 1;
}

console.log('linhas', linhas.length, tipos);
console.log('status dos itens C', status);
const total = { P0: 0, P1: 0, P2: 0 };
for (const e of Object.keys(porEtapa).sort()) {
  const v = porEtapa[e];
  console.log(`etapa ${e}: P0=${v.P0} P1=${v.P1} P2=${v.P2} total=${v.P0 + v.P1 + v.P2}`);
  for (const p of Object.keys(total)) total[p] += v[p];
}
console.log(`TOTAL: P0=${total.P0} P1=${total.P1} P2=${total.P2} total=${total.P0 + total.P1 + total.P2}`);
