import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  Site Institucional — prova de ponta a ponta contra API + Postgres REAIS.
//
//  Uso (pasta backend/, backend com o código novo rodando):
//    API=http://127.0.0.1:3011/api/v1 node scripts/audit/site-institucional/e2e.mjs
//
//  Usa um MASTER_ADMIN e um TENANT_ADMIN já existentes (JWT assinado
//  localmente, mesmo segredo do backend — nunca loga em massa via HTTP).
//  No fim apaga TUDO que criou nas 4 tabelas do módulo (as linhas de
//  audit_logs ficam: a trilha é imutável por trigger, por desenho).
// ─────────────────────────────────────────────────────────────────────────────
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(aqui, '../../../package.json'));
const jwt = req('jsonwebtoken');
const { Client } = req('pg');

const API = process.env.API || 'http://127.0.0.1:3011/api/v1';
const envFile = fs.readFileSync(path.join(aqui, '../../../.env'), 'utf8');
const env = (k) => (envFile.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim();

const resultados = [];
const registrar = (teste, ok, detalhe) => {
  resultados.push({ teste, ok, detalhe });
  console.log(`${ok ? '✅' : '❌'} ${teste}${detalhe !== undefined ? ` — ${typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe)}` : ''}`);
};

async function http(method, rota, token, body) {
  const r = await fetch(`${API}${rota}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const tipo = r.headers.get('content-type') ?? '';
  const json = tipo.includes('json') ? await r.json().catch(() => null) : null;
  return { status: r.status, json, headers: r.headers };
}

const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const SVG = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`;

async function main() {
  const db = new Client({
    host: env('DB_HOST') || 'localhost', port: Number(env('DB_PORT') || 5432),
    user: env('DB_USERNAME'), password: env('DB_PASSWORD'), database: env('DB_NAME'),
  });
  await db.connect();
  const q = async (sql, p = []) => (await db.query(sql, p)).rows;
  const inicio = new Date();

  // ── Fixture: contas reais ────────────────────────────────────────────────
  const [master] = await q(`SELECT id, role FROM users WHERE role::text = 'MASTER_ADMIN' AND status::text = 'ATIVO' ORDER BY created_at LIMIT 1`);
  const [franquia] = await q(`
    SELECT u.id, u.role FROM users u JOIN tenants t ON t.id = u.tenant_id
     WHERE u.role::text = 'TENANT_ADMIN' AND u.status::text = 'ATIVO' AND t.status::text = 'ATIVO'
     ORDER BY u.created_at LIMIT 1`).catch(() => []);
  if (!master) throw new Error('Nenhum MASTER_ADMIN ativo no banco.');
  const assinar = (u) => jwt.sign({ sub: u.id, role: u.role }, env('JWT_SECRET'), { expiresIn: '15m' });
  const tMaster = assinar(master);
  const tFranquia = franquia ? assinar(franquia) : null;

  // ── Público ──────────────────────────────────────────────────────────────
  let r = await http('GET', '/public/site-content');
  const conteudo = r.json?.data?.conteudo ?? {};
  registrar('público: GET /public/site-content sem login → 200 com todas as seções', r.status === 200 && Object.keys(conteudo).length === 49, { status: r.status, secoes: Object.keys(conteudo).length });
  const telefoneOriginal = conteudo['global.contato']?.telefone;
  registrar('público: nunca expõe rascunho/metadados internos', !JSON.stringify(r.json).includes('rascunho'));

  // ── RBAC ─────────────────────────────────────────────────────────────────
  r = await http('GET', '/site-content');
  registrar('RBAC: sem token → 401', r.status === 401, r.status);
  if (tFranquia) {
    r = await http('GET', '/site-content', tFranquia);
    registrar('RBAC: TENANT_ADMIN (franquia) → 403 em ler', r.status === 403, r.status);
    r = await http('POST', '/site-content/publicar', tFranquia, {});
    registrar('RBAC: TENANT_ADMIN → 403 em publicar', r.status === 403, r.status);
    r = await http('GET', '/site-content/leads', tFranquia);
    registrar('RBAC: TENANT_ADMIN → 403 nos leads (dados pessoais)', r.status === 403, r.status);
  } else {
    registrar('RBAC: TENANT_ADMIN ativo não encontrado — teste de 403 pulado', true, 'sem fixture');
  }
  r = await http('GET', '/site-content', tMaster);
  registrar('RBAC: MASTER_ADMIN → 200', r.status === 200 && r.json?.data?.length === 49, r.status);
  const contatoAtual = r.json.data.find((e) => e.chave === 'global.contato').conteudo;

  // ── Validação ────────────────────────────────────────────────────────────
  r = await http('PUT', '/site-content/secoes/global.lojas', tMaster, { conteudo: { googlePlay: 'javascript:alert(1)', appStore: '' } });
  registrar('validação: link javascript: → 400 com motivo', r.status === 400 && /https/.test(JSON.stringify(r.json)), { status: r.status, errors: r.json?.errors });
  r = await http('PUT', '/site-content/secoes/global.contato', tMaster, { conteudo: { ...contatoAtual, extra: 'x' } });
  registrar('validação: campo desconhecido → 400', r.status === 400, r.status);
  r = await http('PUT', '/site-content/secoes/nao.existe', tMaster, { conteudo: {} });
  registrar('validação: seção inexistente → 404', r.status === 404, r.status);

  // ── Rascunho → publicar ──────────────────────────────────────────────────
  const novoTelefone = '(11) 4000-0000';
  r = await http('PUT', '/site-content/secoes/global.contato', tMaster, { conteudo: { ...contatoAtual, telefone: novoTelefone } });
  registrar('rascunho salvo → temRascunho', r.status === 200 && r.json?.data?.temRascunho === true, r.status);
  r = await http('GET', '/public/site-content');
  registrar('rascunho NÃO aparece no site público', r.json.data.conteudo['global.contato'].telefone === telefoneOriginal, r.json.data.conteudo['global.contato'].telefone);

  r = await http('POST', '/site-content/publicar', tMaster, {});
  const v1 = r.json?.data;
  registrar('publicar → nova versão', r.status === 201 && v1?.numero >= 1 && v1.chaves.includes('global.contato'), v1);
  r = await http('GET', '/public/site-content');
  registrar('após publicar, o site público mostra o novo telefone', r.json.data.conteudo['global.contato'].telefone === novoTelefone);

  // ── Concorrência: dois "Publicar" ao mesmo tempo ─────────────────────────
  await http('PUT', '/site-content/secoes/global.contato', tMaster, { conteudo: { ...contatoAtual, telefone: '(11) 4000-0001' } });
  const antes = Number((await q(`SELECT count(*) FROM site_content_versions`))[0].count);
  const [p1, p2] = await Promise.all([http('POST', '/site-content/publicar', tMaster, {}), http('POST', '/site-content/publicar', tMaster, {})]);
  const depois = Number((await q(`SELECT count(*) FROM site_content_versions`))[0].count);
  registrar('concorrência: 2 publicações simultâneas geram exatamente 1 versão', depois - antes === 1 && [p1, p2].filter((x) => x.json?.data).length === 1,
    { novasVersoes: depois - antes, respostas: [p1.json?.message, p2.json?.message] });

  // ── Restaurar ────────────────────────────────────────────────────────────
  r = await http('POST', `/site-content/versoes/${v1.id}/restaurar`, tMaster);
  registrar('restaurar versão → vira rascunho (lista as seções diferentes)', r.status === 201 && r.json?.data?.secoesAlteradas?.includes('global.contato'), r.json?.data);
  r = await http('GET', '/public/site-content');
  registrar('restaurar NÃO muda o site até publicar', r.json.data.conteudo['global.contato'].telefone === '(11) 4000-0001');
  r = await http('DELETE', '/site-content/secoes/global.contato/rascunho', tMaster);
  registrar('descartar rascunho → 200', r.status === 200, r.status);

  // ── Leads ────────────────────────────────────────────────────────────────
  r = await http('POST', '/public/site-leads', null, { tipo: 'FRANQUIA', nome: 'Teste E2E Site', email: 'e2e-site@exemplo.com', telefone: '(17) 99999-0000', estado: 'sp', cidadeInteresse: 'Catanduva', estadoInteresse: 'SP', dados: { capital: '50-100k' } });
  registrar('lead público (formulário de franquia) → 201', r.status === 201, r.status);
  r = await http('POST', '/public/site-leads', null, { tipo: 'CONTATO', nome: 'Robô', website: 'http://spam.exemplo' });
  const robos = await q(`SELECT count(*) FROM site_leads WHERE nome = 'Robô'`);
  registrar('campo-isca: robô recebe 201 mas nada é gravado', r.status === 201 && robos[0].count === '0', { status: r.status, gravados: robos[0].count });
  r = await http('POST', '/public/site-leads', null, { tipo: 'CONTATO', nome: 'X', email: 'nao-e-email' });
  registrar('lead inválido (e-mail, nome curto) → 400', r.status === 400, r.status);
  r = await http('POST', '/public/site-leads', null, { tipo: 'ADMIN', nome: 'Teste' });
  registrar('lead com tipo fora do enum → 400', r.status === 400, r.status);
  // 3 envios já contaram na janela de 1 min; o limite é 5/min por IP.
  const rajada = [];
  for (let i = 0; i < 4; i++) rajada.push((await http('POST', '/public/site-leads', null, { tipo: 'CONTATO', nome: `Rajada ${i}` })).status);
  registrar('limite de envio: 6º envio no mesmo minuto → 429', rajada.includes(429), rajada);

  r = await http('GET', '/site-content/leads?tipo=FRANQUIA', tMaster);
  const lead = r.json?.data?.find((l) => l.nome === 'Teste E2E Site');
  registrar('Master vê o lead na caixa, com UF normalizada', !!lead && lead.estado === 'SP' && lead.status === 'NOVO', lead && { estado: lead.estado, status: lead.status });
  r = await http('PATCH', `/site-content/leads/${lead.id}`, tMaster, { status: 'EM_CONTATO', lido: true });
  registrar('atualizar situação do lead → 200', r.status === 200 && r.json?.data?.status === 'EM_CONTATO', r.status);
  r = await http('PATCH', `/site-content/leads/${lead.id}`, tMaster, { status: 'HACKEADO' });
  registrar('situação fora do enum → 400', r.status === 400, r.status);
  r = await http('DELETE', `/site-content/leads/${lead.id}`, tMaster);
  const restou = await q(`SELECT count(*) FROM site_leads WHERE id = $1`, [lead.id]);
  registrar('exclusão LGPD apaga o lead de verdade', r.status === 200 && restou[0].count === '0', r.status);

  // ── Mídia ────────────────────────────────────────────────────────────────
  r = await http('POST', '/site-content/midia', tMaster, { dataUrl: SVG, nome: 'x.svg' });
  registrar('mídia: SVG (documento ativo) recusado → 400', r.status === 400, r.json?.message);
  r = await http('POST', '/site-content/midia', tMaster, { dataUrl: PNG_1x1, nome: 'e2e.png' });
  const midia = r.json?.data;
  registrar('mídia: PNG real aceito, devolve URL pública (sem base64)', r.status === 201 && /^\/api\/v1\/public\/site-media\//.test(midia?.url) && !JSON.stringify(r.json).includes('base64'), midia?.url);
  const img = await fetch(`${API.replace('/api/v1', '')}${midia.url}`);
  registrar('mídia: servida publicamente como image/png com cache imutável', img.status === 200 && img.headers.get('content-type')?.startsWith('image/png') && /immutable/.test(img.headers.get('cache-control') ?? ''),
    { status: img.status, tipo: img.headers.get('content-type'), cache: img.headers.get('cache-control') });

  const sobre = (await http('GET', '/site-content', tMaster)).json.data.find((e) => e.chave === 'inicio.sobre').conteudo;
  await http('PUT', '/site-content/secoes/inicio.sobre', tMaster, { conteudo: { ...sobre, imagem: midia.url } });
  r = await http('DELETE', `/site-content/midia/${midia.id}`, tMaster);
  registrar('mídia em uso numa seção não pode ser apagada → 409', r.status === 409, r.json?.message);
  await http('DELETE', '/site-content/secoes/inicio.sobre/rascunho', tMaster);
  r = await http('DELETE', `/site-content/midia/${midia.id}`, tMaster);
  registrar('mídia sem uso → apagada', r.status === 200, r.status);

  // ── Limpeza: deixa o módulo como estava antes do teste ───────────────────
  await q(`DELETE FROM site_leads WHERE created_at >= $1`, [inicio]);
  await q(`DELETE FROM site_media WHERE created_at >= $1`, [inicio]);
  await q(`DELETE FROM site_content_versions WHERE created_at >= $1`, [inicio]);
  await q(`DELETE FROM site_content WHERE created_at >= $1`, [inicio]);
  r = await http('GET', '/public/site-content');
  registrar('limpeza: site público voltou ao conteúdo original', r.json.data.conteudo['global.contato'].telefone === telefoneOriginal);

  await db.end();
  const falhas = resultados.filter((x) => !x.ok).length;
  fs.writeFileSync(path.join(aqui, 'evidencia.json'), JSON.stringify({ quando: new Date().toISOString(), api: API, total: resultados.length, falhas, resultados }, null, 2));
  console.log(`\n${resultados.length - falhas}/${resultados.length} OK`);
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
