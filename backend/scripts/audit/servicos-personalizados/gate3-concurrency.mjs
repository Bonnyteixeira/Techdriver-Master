// AUDITORIA INDEPENDENTE — FASE 14 — GATE 3 — FASE 6 (JSONB concorrência) + FASE 7 (concorrência geral)
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET; if (!SECRET) throw new Error('JWT_SECRET ausente');
const BASE = 'http://127.0.0.1:3001/api/v1';
const T1 = FIX.tenants.T1;
const tok = (k) => { const u = FIX.users[k]; return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '30m' }); };
const t1AdminTok = tok('T1_TENANT_ADMIN');
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`); };
async function req(method, urlPath, { token, body } = {}) {
  const res = await fetch(BASE + urlPath, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  let json = null; try { json = await res.json(); } catch { /* */ }
  return { status: res.status, json };
}

async function main() {
  // ── 1) Criação concorrente — N criações simultâneas, todas devem persistir sem perda ──
  for (const N of [50, 150, 300]) {
    const t0 = Date.now();
    const promises = Array.from({ length: N }, (_, i) => req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: `Concorrencia-${N}-${i}`, config: { precificacao: { tipo: 'FIXO', valor: i } } } }));
    const resp = await Promise.all(promises);
    const ms = Date.now() - t0;
    const ok201 = resp.filter((r) => r.status === 201).length;
    const ids = new Set(resp.map((r) => r.json?.data?.id).filter(Boolean));
    const statusCount = {};
    resp.forEach((r) => { statusCount[r.status] = (statusCount[r.status] || 0) + 1; });
    check(`Concorrência criação N=${N}: todas persistem sem duplicar id / sem perda`, ok201 === N && ids.size === N, `criadas=${ok201}/${N} idsUnicos=${ids.size} tempo=${ms}ms (${(ms / N).toFixed(1)}ms/req) statusCount=${JSON.stringify(statusCount)} amostraErro=${JSON.stringify(resp.find((r) => r.status !== 201)?.json)}`);
  }

  // ── 2) Lost update — N updates concorrentes no MESMO serviço, campos DIFERENTES do config (sub-chaves distintas) ──
  const base = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: 'Lost Update Test', config: { precificacao: { tipo: 'FIXO', valor: 1 }, compatibilidade: { aceitaPet: false }, distribuicao: { motorista: 50, franquia: 50, matriz: 0 }, regras: { exigirConfirmacaoMotorista: false } } } });
  const svcId = base.json?.data?.id;
  const CONC = 30;
  const patches = Array.from({ length: CONC }, (_, i) => {
    if (i % 4 === 0) return { config: { precificacao: { valor: 100 + i } } };
    if (i % 4 === 1) return { config: { compatibilidade: { avaliacaoMinima: i } } };
    if (i % 4 === 2) return { config: { distribuicao: { motorista: 50 + (i % 5) } } };
    return { config: { regras: { solicitarObservacao: true } } };
  });
  const patchResp = await Promise.all(patches.map((p) => req('PATCH', `/custom-services/${svcId}`, { token: t1AdminTok, body: p })));
  const okPatches = patchResp.filter((r) => r.status === 200).length;
  const final = await req('GET', `/custom-services/${svcId}`, { token: t1AdminTok });
  const cfg = final.json?.data?.config;
  check(`Concorrência update (${CONC} PATCHes simultâneos em sub-chaves distintas): todos aplicados sem 500/erro`, okPatches === CONC, `ok=${okPatches}/${CONC}`);
  // Como todos tocam sub-chaves DIFERENTES do JSONB, esperamos que os blocos não-tocados por um patch específico não regridam ao valor original (nome ainda existe, tipo ainda FIXO)
  check('Concorrência update: JSONB final ainda contém todos os 4 blocos (nenhum apagado por lost update entre sub-chaves)',
    !!cfg?.precificacao && !!cfg?.compatibilidade && !!cfg?.distribuicao && !!cfg?.regras, JSON.stringify(cfg));
  check('Concorrência update: nome do serviço não foi corrompido pelas 30 escritas concorrentes', final.json?.data?.nome === 'Lost Update Test', final.json?.data?.nome);

  // ── 3) Duplicação concorrente — N duplicações simultâneas do MESMO serviço original ──
  const DUP = 20;
  const dupResp = await Promise.all(Array.from({ length: DUP }, () => req('POST', `/custom-services/${svcId}/duplicate`, { token: t1AdminTok })));
  const dupIds = new Set(dupResp.map((r) => r.json?.data?.id).filter(Boolean));
  check(`Concorrência duplicação: ${DUP} duplicações simultâneas geram ${DUP} registros distintos (sem colisão de id)`, dupIds.size === DUP, `idsUnicos=${dupIds.size}/${DUP}`);

  // ── 4) Mudança de status concorrente — ATIVO/INATIVO alternando, estado final deve ser determinístico (última escrita ganha, sem 500) ──
  const statusResp = await Promise.all(
    Array.from({ length: 20 }, (_, i) => req('PATCH', `/custom-services/${svcId}/status`, { token: t1AdminTok, body: { status: i % 2 === 0 ? 'ATIVO' : 'INATIVO' } })),
  );
  const okStatus = statusResp.filter((r) => r.status === 200).length;
  check('Concorrência status: 20 mudanças simultâneas de status sem erro 500', okStatus === 20, `ok=${okStatus}/20`);

  // ── 5) Exclusão concorrente — N deletes simultâneos do MESMO id: só 1 deve ter sucesso real, resto NotFound (idempotência) ──
  const delTarget = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: 'Delete Race' } });
  const delId = delTarget.json?.data?.id;
  const delResp = await Promise.all(Array.from({ length: 10 }, () => req('DELETE', `/custom-services/${delId}`, { token: t1AdminTok })));
  const okDel = delResp.filter((r) => r.status === 200).length;
  const notFoundDel = delResp.filter((r) => r.status === 404).length;
  check('Concorrência exclusão: sem 500 em nenhuma das 10 chamadas simultâneas de DELETE', delResp.every((r) => r.status === 200 || r.status === 404), `200=${okDel} 404=${notFoundDel} outros=${10 - okDel - notFoundDel}`);

  fs.writeFileSync(path.join(__dirname, 'gate3-concurrency-results.json'), JSON.stringify(results, null, 2));
  const falhas = results.filter((r) => !r.ok);
  console.log(`\nRESULTADO: ${results.length - falhas.length}/${results.length} OK`);
  if (falhas.length) console.log('FALHAS:\n' + falhas.map((f) => ' - ' + f.name).join('\n'));
}
main().catch((e) => { console.error('ERRO CONCURRENCY:', e); process.exit(1); });
