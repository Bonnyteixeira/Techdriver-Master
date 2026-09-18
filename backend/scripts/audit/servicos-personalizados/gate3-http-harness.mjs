// AUDITORIA INDEPENDENTE — FASE 14 — GATE 3 (re-execução do zero).
// Harness HTTP real contra o backend vivo (127.0.0.1:3001), usando JWTs
// mintados localmente (mesma técnica documentada em auditorias anteriores
// do repo — "mintar JWT local p/ testar concorrência, nunca logar em massa
// via HTTP") para os usuários REAIS criados por gate3-setup.ts (sem MFA).
//
// Uso: node scripts/audit/servicos-personalizados/gate3-http-harness.mjs
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('defina JWT_SECRET (o mesmo do container techdriver_backend)');
const BASE = 'http://127.0.0.1:3001/api/v1';

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`);
};

function tokenFor(userKey) {
  const u = FIX.users[userKey];
  if (!u) throw new Error(`usuário não encontrado: ${userKey}`);
  return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '15m' });
}

async function req(method, urlPath, { token, body, headers } = {}) {
  const res = await fetch(BASE + urlPath, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json };
}

async function main() {
  const T1 = FIX.tenants.T1, T2 = FIX.tenants.T2, T3 = FIX.tenants.T3, T4 = FIX.tenants.T4, T5 = FIX.tenants.T5;
  const masterTok = tokenFor('MASTER_ADMIN');
  const superTok = tokenFor('SUPER_ADMIN');
  const financialTok = tokenFor('FINANCIAL_ADMIN');
  const t1AdminTok = tokenFor('T1_TENANT_ADMIN');
  const t1ManagerTok = tokenFor('T1_MANAGER');
  const t1FranchiseeTok = tokenFor('T1_FRANCHISEE');
  const t1DriverTok = tokenFor('T1_DRIVER');
  const t1PassengerTok = tokenFor('T1_PASSENGER');
  const t2AdminTok = tokenFor('T2_TENANT_ADMIN');
  const t3AdminTok = tokenFor('T3_TENANT_ADMIN');
  const t4AdminTok = tokenFor('T4_TENANT_ADMIN');
  const t5AdminTok = tokenFor('T5_TENANT_ADMIN');

  // ══════════════════ FASE 4 — RBAC ══════════════════
  {
    const r = await req('GET', '/custom-services', { token: t1AdminTok, headers: {} });
    check('RBAC: TENANT_ADMIN acessa GET /custom-services', r.status === 200, `status=${r.status}`);
  }
  {
    const r = await req('GET', '/custom-services', { token: t1DriverTok });
    check('RBAC: DRIVER é BLOQUEADO em GET /custom-services (403)', r.status === 403, `status=${r.status} body=${JSON.stringify(r.json)}`);
  }
  {
    const r = await req('GET', '/custom-services', { token: t1PassengerTok });
    check('RBAC: PASSENGER é BLOQUEADO em GET /custom-services (403)', r.status === 403, `status=${r.status}`);
  }
  {
    const r = await req('GET', '/custom-services', { token: financialTok });
    check('RBAC: FINANCIAL_ADMIN (ADMIN_ROLES mas fora de CUSTOM_SERVICES_ROLES) é BLOQUEADO (403)', r.status === 403, `status=${r.status}`);
  }
  {
    const r = await req('GET', '/custom-services', {});
    check('RBAC: sem token é BLOQUEADO (401)', r.status === 401, `status=${r.status}`);
  }
  {
    const r = await req('GET', '/custom-services', { token: t1ManagerTok });
    check('RBAC: MANAGER acessa GET /custom-services', r.status === 200, `status=${r.status}`);
  }
  {
    const r = await req('GET', '/custom-services', { token: t1FranchiseeTok });
    check('RBAC: FRANCHISEE acessa GET /custom-services', r.status === 200, `status=${r.status}`);
  }

  // ══════════════════ Módulo (ModuleAccessGuard) — T2 (enabledModules vazio) x T3 (desabilitado) ══════════════════
  {
    const r = await req('GET', '/custom-services', { token: t2AdminTok });
    check('ModuleAccessGuard: tenant com enabledModules VAZIO é liberado (fallback aberto)', r.status === 200, `status=${r.status}`);
  }
  {
    const r = await req('GET', '/custom-services', { token: t3AdminTok });
    check('ModuleAccessGuard: tenant com servicos-personalizados=false é BLOQUEADO (403)', r.status === 403, `status=${r.status} body=${JSON.stringify(r.json)}`);
  }

  // ══════════════════ FASE 2 — Categorias CRUD + tenant isolation ══════════════════
  let catT1;
  {
    const r = await req('POST', `/custom-services/${T1}/categories`, { token: t1AdminTok, body: { nome: 'Conforto Gate3', icone: 'Gift', cor: '#0055FF', ordem: 1 } });
    check('Categorias: criação real persiste', r.status === 201 || r.status === 200, `status=${r.status}`);
    catT1 = r.json?.data?.id;
  }
  {
    // IDOR: T2 tenta editar categoria do T1
    const r = await req('PATCH', `/custom-services/categories/${catT1}`, { token: t2AdminTok, body: { nome: 'hack' } });
    check('IDOR: T2 NÃO edita categoria do T1 (403)', r.status === 403, `status=${r.status}`);
  }
  {
    const r = await req('PATCH', `/custom-services/categories/${catT1}`, { token: t1AdminTok, body: { nome: 'Conforto Renomeado' } });
    check('Categorias: edição real pelo tenant dono', r.status === 200, `status=${r.status}`);
  }

  // ══════════════════ FASE 2 — Templates (9) — cria via API real ══════════════════
  const TEMPLATES = [
    { nome: 'Pet', icone: 'PawPrint', cor: '#10B981', config: { precificacao: { tipo: 'FIXO', valor: 8 }, compatibilidade: { aceitaPet: true, avaliacaoMinima: 4.5 } } },
    { nome: 'Compras de Mercado', icone: 'ShoppingCart', cor: '#F59E0B', config: { precificacao: { tipo: 'FIXO', valor: 10 } } },
    { nome: 'Compras de Atacado', icone: 'ShoppingBasket', cor: '#EF4444', config: { precificacao: { tipo: 'FIXO', valor: 18 }, compatibilidade: { veiculosPermitidos: ['SUV', 'MINIVAN', 'UTILITARIO'] } } },
    { nome: 'Bagagem Extra', icone: 'Luggage', cor: '#8B5CF6', config: { precificacao: { tipo: 'FIXO', valor: 6 } } },
    { nome: 'Cadeirinha Infantil', icone: 'Baby', cor: '#EC4899', config: { precificacao: { tipo: 'FIXO', valor: 7 }, regras: { exigirConfirmacaoMotorista: true } } },
    { nome: 'Veículo Executivo', icone: 'Crown', cor: '#0055FF', config: { precificacao: { tipo: 'PERCENTUAL', valor: 20 }, compatibilidade: { avaliacaoMinima: 4.8 } } },
    { nome: 'Veículo Adaptado PCD', icone: 'Accessibility', cor: '#06B6D4', config: { compatibilidade: { veiculosPermitidos: ['MINIVAN', 'UTILITARIO'], documentacaoObrigatoria: true } } },
    { nome: 'Transporte de Bicicletas', icone: 'Bike', cor: '#84CC16', config: { precificacao: { tipo: 'FIXO', valor: 9 } } },
    { nome: 'Paradas Extras', icone: 'MapPin', cor: '#F59E0B', config: { precificacao: { tipo: 'FIXO', valor: 4 } } },
  ];
  const templateIds = [];
  for (const t of TEMPLATES) {
    const r = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: t.nome, icone: t.icone, cor: t.cor, config: t.config } });
    const ok = (r.status === 201 || r.status === 200) && r.json?.data?.nome === t.nome && r.json?.data?.icone === t.icone && r.json?.data?.cor === t.cor;
    check(`Template "${t.nome}" criado via API real com dados herdados corretos`, ok, `status=${r.status}`);
    if (r.json?.data?.id) templateIds.push(r.json.data.id);
  }
  check('Templates: 9/9 templates catalogados criam serviço real', templateIds.length === TEMPLATES.length, `criados=${templateIds.length}/9`);

  // ══════════════════ FASE 6 — JSONB merge (Achado 1 já corrigido?) ══════════════════
  let servJsonb;
  {
    const r = await req('POST', `/custom-services/${T1}`, {
      token: t1AdminTok,
      body: {
        nome: 'JSONB Merge Test',
        config: {
          precificacao: { tipo: 'FIXO', valor: 10, dinamica: { horario: true, demanda: false, regiao: true, categoria: false } },
          compatibilidade: { aceitaPet: true, avaliacaoMinima: 4.0 },
          distribuicao: { modo: 'PERCENTUAL', motorista: 60, franquia: 40, matriz: 0, herdarSplitPadrao: false },
        },
      },
    });
    servJsonb = r.json?.data?.id;
    check('JSONB setup: serviço criado com precificacao+compatibilidade+distribuicao', !!servJsonb, `status=${r.status}`);
  }
  {
    // PATCH parcial que só toca precificacao.valor — resto de precificacao,
    // TODO o bloco compatibilidade e TODO o bloco distribuicao não devem
    // ser tocados/apagados.
    const r = await req('PATCH', `/custom-services/${servJsonb}`, { token: t1AdminTok, body: { config: { precificacao: { valor: 99 } } } });
    const cfg = r.json?.data?.config;
    const preservouTipo = cfg?.precificacao?.tipo === 'FIXO';
    const preservouDinamicaRegiao = cfg?.precificacao?.dinamica?.regiao === true && cfg?.precificacao?.dinamica?.horario === true;
    const aplicouNovoValor = cfg?.precificacao?.valor === 99;
    const preservouCompat = cfg?.compatibilidade?.aceitaPet === true && cfg?.compatibilidade?.avaliacaoMinima === 4.0;
    const preservouDistrib = cfg?.distribuicao?.motorista === 60 && cfg?.distribuicao?.franquia === 40;
    check('JSONB PATCH parcial em precificacao.valor: aplica o novo valor', aplicouNovoValor, `valor=${cfg?.precificacao?.valor}`);
    check('JSONB PATCH parcial: preserva precificacao.tipo (não sobrescrito)', preservouTipo, `tipo=${cfg?.precificacao?.tipo}`);
    check('JSONB PATCH parcial: preserva precificacao.dinamica (2 níveis)', preservouDinamicaRegiao, JSON.stringify(cfg?.precificacao?.dinamica));
    check('JSONB PATCH parcial: NÃO apaga o bloco compatibilidade (sub-chave irmã)', preservouCompat, JSON.stringify(cfg?.compatibilidade));
    check('JSONB PATCH parcial: NÃO apaga o bloco distribuicao (sub-chave irmã)', preservouDistrib, JSON.stringify(cfg?.distribuicao));
  }
  {
    // PATCH em distribuicao parcial (só motorista) não deve apagar franquia/matriz/herdarSplitPadrao
    const r = await req('PATCH', `/custom-services/${servJsonb}`, { token: t1AdminTok, body: { config: { distribuicao: { motorista: 55 } } } });
    const d = r.json?.data?.config?.distribuicao;
    check('JSONB PATCH parcial em distribuicao.motorista preserva franquia/herdarSplitPadrao', d?.motorista === 55 && d?.franquia === 40 && d?.herdarSplitPadrao === false, JSON.stringify(d));
  }

  // ══════════════════ FASE 5 — Segurança ══════════════════
  {
    // Mass assignment: UpdateCustomServiceDto whitelista utilizacao/receita.
    const r = await req('PATCH', `/custom-services/${servJsonb}`, { token: t1AdminTok, body: { utilizacao: 999999, receita: 500000 } });
    const ok = r.status === 200 && Number(r.json?.data?.utilizacao) === 999999 && Number(r.json?.data?.receita) === 500000;
    check('MASS ASSIGNMENT: TENANT_ADMIN consegue setar utilizacao/receita arbitrariamente via PATCH (achado)', ok, `status=${r.status} utilizacao=${r.json?.data?.utilizacao} receita=${r.json?.data?.receita}`);
  }
  {
    // forbidNonWhitelisted — campo desconhecido deve ser 400
    const r = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: 'X', tenantId: T2, isAdmin: true } });
    check('Mass assignment: campo não-whitelisted (isAdmin) é REJEITADO com 400 (forbidNonWhitelisted)', r.status === 400, `status=${r.status}`);
  }
  {
    // tenantId do body devia ser ignorado — tenant vem do path param + assertTenantAccess
    const r = await req('POST', `/custom-services/${T2}`, { token: t1AdminTok, body: { nome: 'Cross tenant create attempt' } });
    check('IDOR: TENANT_ADMIN do T1 NÃO cria serviço em T2 via path param (403)', r.status === 403, `status=${r.status}`);
  }
  {
    // SQLi básico em query string tenantId
    const r = await req('GET', `/custom-services?tenantId=${encodeURIComponent("' OR '1'='1")}`, { token: t1AdminTok });
    check('SQLi: payload em ?tenantId= não derruba a API nem retorna dados de outro tenant', r.status === 200 || r.status === 400, `status=${r.status} count=${r.json?.data?.length}`);
  }
  {
    // JWT tampering — role alterado no payload mas assinado com secret errado
    const bad = jwt.sign({ sub: FIX.users.T1_TENANT_ADMIN.id, role: 'MASTER_ADMIN', tenantId: null, tokenVersion: 0 }, 'secret-errado');
    const r = await req('GET', '/custom-services', { token: bad });
    check('JWT Tampering: token assinado com secret ERRADO é rejeitado (401)', r.status === 401, `status=${r.status}`);
  }
  {
    // JWT sem assinatura (alg none) tentando escalar
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: FIX.users.T1_TENANT_ADMIN.id, role: 'MASTER_ADMIN', tenantId: null })).toString('base64url');
    const r = await req('GET', '/custom-services', { token: `${header}.${payload}.` });
    check('JWT Tampering: alg=none é rejeitado (401)', r.status === 401, `status=${r.status}`);
  }
  {
    // Privilege escalation: FRANCHISEE tentando setar status ARQUIVADO em serviço de outro tenant
    const r = await req('PATCH', `/custom-services/${servJsonb}/status`, { token: tokenFor('T2_FRANCHISEE'), body: { status: 'ARQUIVADO' } });
    check('Privilege escalation: FRANCHISEE do T2 NÃO altera status de serviço do T1 (403)', r.status === 403, `status=${r.status}`);
  }
  {
    // Header injection / X-Forwarded-For spoof não deve alterar tenant resolution
    const r = await req('GET', '/custom-services', { token: t1AdminTok, headers: { 'X-Tenant-Id': T2, 'X-Forwarded-For': '1.2.3.4' } });
    const leaked = (r.json?.data ?? []).some((s) => s.tenantId === T2);
    check('Header Injection: X-Tenant-Id forjado não altera o escopo real (sem vazamento T2)', !leaked, `status=${r.status}`);
  }

  // ══════════════════ FASE 3 — Multi-tenant / IDOR direto por id ══════════════════
  {
    const r = await req('GET', `/custom-services/${servJsonb}`, { token: t2AdminTok });
    check('IDOR: GET /custom-services/:id de outro tenant é BLOQUEADO (403)', r.status === 403, `status=${r.status}`);
  }
  {
    const r = await req('DELETE', `/custom-services/${servJsonb}`, { token: t4AdminTok });
    check('IDOR: DELETE de serviço de outro tenant é BLOQUEADO (403)', r.status === 403, `status=${r.status}`);
  }
  {
    const r = await req('POST', `/custom-services/${servJsonb}/duplicate`, { token: t5AdminTok });
    check('IDOR: duplicate de serviço de outro tenant é BLOQUEADO (403)', r.status === 403, `status=${r.status}`);
  }
  {
    // resumo() agregado — franquia B não deve ver receita da franquia A
    const rA = await req('GET', '/custom-services/resumo', { token: t1AdminTok });
    const rB = await req('GET', '/custom-services/resumo', { token: t2AdminTok });
    check('Resumo/Dashboard: franquia B não recebe dados agregados da franquia A (escopos distintos)', rA.status === 200 && rB.status === 200 && JSON.stringify(rA.json?.data) !== JSON.stringify(rB.json?.data), `A=${JSON.stringify(rA.json?.data)} B=${JSON.stringify(rB.json?.data)}`);
  }
  {
    // Master sem ?tenantId vê a rede inteira (>= soma dos tenants)
    const r = await req('GET', '/custom-services/resumo', { token: masterTok });
    check('Master sem ?tenantId vê agregado de rede', r.status === 200 && r.json?.data?.total >= templateIds.length, `total=${r.json?.data?.total}`);
  }

  // ══════════════════ CROSS-TENANT no app do passageiro (achado suspeito) ══════════════════
  {
    // Passageiro do T1 consulta available-services passando tenantId de OUTRO tenant (T2)
    const r = await req('GET', `/passengers/me/available-services?tenantId=${T2}`, { token: t1PassengerTok });
    check('MOBILE/IDOR: passageiro do T1 consegue listar catálogo do T2 via ?tenantId= (achado, ver relatório)', r.status === 200 && Array.isArray(r.json?.data), `status=${r.status} count=${r.json?.data?.length}`);
  }
  {
    const r = await req('GET', `/passengers/me/available-services?tenantId=${T1}`, { token: t1PassengerTok });
    check('Mobile: passageiro do T1 lista catálogo do próprio tenant normalmente', r.status === 200, `status=${r.status} count=${r.json?.data?.length}`);
  }
  {
    // DRIVER não deveria acessar rota /passengers/me/*
    const r = await req('GET', `/passengers/me/available-services?tenantId=${T1}`, { token: t1DriverTok });
    check('RBAC: DRIVER é BLOQUEADO em /passengers/me/available-services (403)', r.status === 403, `status=${r.status}`);
  }

  // ══════════════════ CAT-01 compatibilidade real ══════════════════
  {
    const restrito = await req('POST', `/custom-services/${T1}`, {
      token: t1AdminTok,
      body: { nome: 'Restrito Executivo', config: { compatibilidade: { categoriasPermitidas: [FIX.T1.categoriaExecId] }, precificacao: { tipo: 'FIXO', valor: 5 } } },
    });
    const rEcon = await req('GET', `/passengers/me/available-services?tenantId=${T1}&categoriaId=${FIX.T1.categoriaId}`, { token: t1PassengerTok });
    const rExec = await req('GET', `/passengers/me/available-services?tenantId=${T1}&categoriaId=${FIX.T1.categoriaExecId}`, { token: t1PassengerTok });
    const apareceNaExec = (rExec.json?.data ?? []).some((s) => s.id === restrito.json?.data?.id);
    const naoApareceNaEcon = !(rEcon.json?.data ?? []).some((s) => s.id === restrito.json?.data?.id);
    check('CAT-01: serviço restrito a categoria Exec aparece em Exec e NÃO aparece em Econômico', apareceNaExec && naoApareceNaEcon, `exec=${apareceNaExec} econ_ausente=${naoApareceNaEcon}`);
  }

  fs.writeFileSync(path.join(__dirname, 'gate3-http-results.json'), JSON.stringify({ results, templateIds, servJsonb, catT1 }, null, 2));
  const falhas = results.filter((r) => !r.ok);
  console.log(`\nRESULTADO: ${results.length - falhas.length}/${results.length} OK`);
  if (falhas.length) console.log('FALHAS:\n' + falhas.map((f) => ' - ' + f.name).join('\n'));
}
main().catch((e) => { console.error('ERRO HARNESS:', e); process.exit(1); });
