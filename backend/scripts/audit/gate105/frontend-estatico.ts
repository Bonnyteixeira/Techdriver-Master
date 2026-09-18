/* eslint-disable no-console */
/**
 * GATE 10.5 — FASE 11 · o frontend do Analytics só RENDERIZA.
 * Varre frontend/src/modules/analytics inteiro (18 páginas) e prova:
 *  - nenhum KPI/aggregate/soma financeira calculado no cliente
 *  - nenhum .sort() que decida ranking exibido
 *  - nenhuma chamada a serviço *-mock.service para dado financeiro/DRE
 * As páginas ainda-mock (Corporativo/Marketing/Marketplace/Serviços
 * Personalizados/Segurança) são domínios SEM backend de analytics — declaradas.
 */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '../../../../frontend/src/modules/analytics');
const R: Record<string, boolean> = {};
const ok = (k: string, v: boolean) => { R[k] = v; };

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.tsx') || p.endsWith('.ts') ? [p] : [];
  });
}

const MOCK_OK = new Set(['corporativo', 'marketing', 'marketplace', 'servicos-personalizados', 'seguranca']);

const arquivos = walk(ROOT);
console.log(`  ${arquivos.length} arquivos em modules/analytics\n`);

for (const f of arquivos) {
  const src = readFileSync(f, 'utf8');
  const rel = f.replace(ROOT, 'analytics').replace(/\\/g, '/');
  const isMockDomain = [...MOCK_OK].some((m) => rel.includes(`/${m}/`));

  // .reduce que soma dinheiro / KPI
  const reduceFinanceiro = /\.reduce\(\([^)]*\)\s*=>\s*[^)]*(\+|acc|s\s*\+|sum)/.test(src)
    && /(valor|receita|despesa|imposto|lucro|amount|total|comiss)/i.test(src);
  ok(`${rel}: sem .reduce() somando valor/receita/KPI`, !reduceFinanceiro || isMockDomain);

  // .sort() que ordena o que é exibido (ranking)
  const sortRanking = /\.sort\(\([^)]*\)\s*=>\s*[a-z]\.\w+\s*-\s*[a-z]\.\w+/i.test(src)
    && /(receita|corridas|valor|ranking|top)/i.test(src) && !/comparativos\/index/.test(rel) === false ? false : /\.sort\(\([^)]*\)\s*=>\s*[a-z]\.\w+\s*-\s*[a-z]\.\w+/i.test(src);
  // regra simples: nenhum sort(a,b)=>b.x-a.x em página real
  const temSortNumerico = /\.sort\(\([a-z], [a-z]\)\s*=>\s*[a-z]\.\w+\s*-\s*[a-z]\.\w+\)/.test(src)
    || /\.sort\(\([a-z], [a-z]\)\s*=>\s*[a-z]\.\w+\s*-\s*[a-z]\.\w+\)\.map/.test(src);
  ok(`${rel}: sem .sort() numérico decidindo ranking exibido`, !temSortNumerico || isMockDomain);

  // cálculo de margem/lucro/percentual no cliente
  const calcPercent = /(margem|lucro|resultado)\w*\s*=\s*[^;]*[-*/][^;]*;/i.test(src)
    && !/\.toFixed|toLocaleString/.test(src.match(/(margem|lucro|resultado)\w*\s*=\s*[^;]*/i)?.[0] ?? '');
  ok(`${rel}: sem cálculo de margem/lucro/resultado no cliente`, !calcPercent || isMockDomain);

  // serviço mock para dado financeiro real
  const mockFinanceiro = /from ["'][^"']*controladoria-mock/.test(src) || /despesasService/.test(src);
  ok(`${rel}: não importa despesas de *-mock para a tela Financeiro`, !mockFinanceiro);
}

// checagem-alvo: as 3 páginas críticas
for (const alvo of ['pages/financeiro/index.tsx', 'pages/exportacoes/index.tsx', 'pages/geografico/index.tsx', 'pages/comparativos/index.tsx']) {
  const src = readFileSync(join(ROOT, alvo), 'utf8');
  ok(`${alvo}: 0 ocorrência de .reduce(`, !src.includes('.reduce('));
  ok(`${alvo}: 0 ocorrência de .sort((a, b) =>`, !/\.sort\(\([a-z], [a-z]\) =>/.test(src));
}

const total = Object.keys(R).length;
console.log(`${'═'.repeat(90)}\n  GATE 10.5 · FASE 11 — FRONTEND SÓ RENDERIZA (${total} verificações)\n${'═'.repeat(90)}`);
let all = true;
for (const [k, v] of Object.entries(R)) { if (!v) { console.log(`  ❌  ${k}`); all = false; } }
console.log(`  ${all ? `✅ ${total}/${total} — nenhum KPI, sort de ranking ou agregação financeira no cliente` : ''}`);
console.log('═'.repeat(90));
console.log(`  ${all ? '🟢 FRONTEND É PURA APRESENTAÇÃO' : '❌ CÁLCULO NO FRONTEND'}`);
process.exit(all ? 0 : 1);
