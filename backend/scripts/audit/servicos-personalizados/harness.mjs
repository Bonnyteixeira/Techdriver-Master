// Harness de auditoria adversarial — Serviços Personalizados (ETAPA A).
// Node 18+ nativo (fetch global). Roda contra a stack real já em pé
// (backend em http://127.0.0.1:3001/api/v1). Não corrige nada — só produz
// evidência (requests/responses reais) em JSON pra alimentar o relatório HTML.
const BASE = 'http://127.0.0.1:3001/api/v1';
const out = { startedAt: new Date().toISOString(), steps: [] };

function log(label, data) { out.steps.push({ label, at: new Date().toISOString(), data }); console.log('== ' + label + ' =='); console.log(JSON.stringify(data).slice(0, 2000)); }

async function req(method, path, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json };
}

// RFC 6238 TOTP (HMAC-SHA1, 6 dígitos, passo 30s) — implementação mínima sem
// dependências externas, só pra completar o setup obrigatório de MFA do
// admin criado por este harness.
async function totp(base32Secret, stepOffset = 0) {
  const crypto = await import('node:crypto');
  const base32ToBuf = (b32) => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = '';
    for (const c of b32.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
    return Buffer.from(bytes);
  };
  const key = base32ToBuf(base32Secret);
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24 | (hmac[offset + 1] & 0xff) << 16 | (hmac[offset + 2] & 0xff) << 8 | (hmac[offset + 3] & 0xff)) % 1_000_000;
  return String(code).padStart(6, '0');
}

async function main() {
  // 1) Login MASTER_ADMIN (+ setup obrigatório de MFA no 1º login, RN-SEC-005)
  const login = await req('POST', '/auth/login', null, { email: 'audit-gate6-servicos-personalizados@x.test', password: 'AuditGate6#2026Forte' });
  log('login-master', { status: login.status, mfaSetupRequired: login.json?.data?.mfaSetupRequired ?? null });
  let masterToken = login.json?.data?.access_token;

  if (!masterToken && login.json?.data?.mfaSetupRequired && login.json?.data?.tempToken) {
    const setupStart = await req('POST', '/auth/mfa/setup-token', null, { tempToken: login.json.data.tempToken });
    const secret = setupStart.json?.data?.secret;
    log('mfa-setup-start', { status: setupStart.status, hasSecret: !!secret });
    if (secret) {
      const code = await totp(secret);
      const setupVerify = await req('POST', '/auth/mfa/verify-setup-token', null, { tempToken: login.json.data.tempToken, code });
      log('mfa-setup-verify', { status: setupVerify.status, hasToken: !!setupVerify.json?.data?.access_token, err: setupVerify.status >= 400 ? setupVerify.json : undefined });
      masterToken = setupVerify.json?.data?.access_token;
    }
  }
  if (!masterToken) { log('ABORT', { reason: 'sem token master', login }); console.log(JSON.stringify(out)); return; }

  // 2) Cria 2 tenants reais (Fase 3 — multi-tenant)
  const ts = Date.now();
  const tA = await req('POST', '/tenants', masterToken, { name: `Auditoria SP ${ts}`, contactEmail: `auditoria.sp.${ts}@techdriver.com.br`, tenantType: 'FRANQUIA', city: `AuditCidadeA${ts}`, state: 'SP' });
  const tB = await req('POST', '/tenants', masterToken, { name: `Auditoria RJ ${ts}`, contactEmail: `auditoria.rj.${ts}@techdriver.com.br`, tenantType: 'FRANQUIA', city: `AuditCidadeB${ts}`, state: 'RJ' });
  log('create-tenants', { tA: { status: tA.status, id: tA.json?.data?.id, err: tA.status >= 400 ? tA.json : undefined }, tB: { status: tB.status, id: tB.json?.data?.id, err: tB.status >= 400 ? tB.json : undefined } });
  const tenantAId = tA.json?.data?.id, tenantBId = tB.json?.data?.id;
  if (!tenantAId || !tenantBId) { log('ABORT', { reason: 'falha ao criar tenants' }); console.log(JSON.stringify(out)); return; }

  // 3) Cria usuários FRANCHISEE em cada tenant
  const uA = await req('POST', '/users', masterToken, { name: 'Franqueado SP', email: `franqueado.sp.${ts}@techdriver.com.br`, password: 'Auditoria$2026Forte', role: 'TENANT_ADMIN', tenantId: tenantAId });
  const uB = await req('POST', '/users', masterToken, { name: 'Franqueado RJ', email: `franqueado.rj.${ts}@techdriver.com.br`, password: 'Auditoria$2026Forte', role: 'TENANT_ADMIN', tenantId: tenantBId });
  log('create-franchisees', { uA: { status: uA.status, err: uA.status >= 400 ? uA.json : undefined }, uB: { status: uB.status, err: uB.status >= 400 ? uB.json : undefined } });

  const loginA = await req('POST', '/auth/login', null, { email: `franqueado.sp.${ts}@techdriver.com.br`, password: 'Auditoria$2026Forte' });
  const loginB = await req('POST', '/auth/login', null, { email: `franqueado.rj.${ts}@techdriver.com.br`, password: 'Auditoria$2026Forte' });
  log('login-franchisees', { A: { status: loginA.status, hasToken: !!loginA.json?.data?.access_token }, B: { status: loginB.status, hasToken: !!loginB.json?.data?.access_token } });
  const tokenA = loginA.json?.data?.access_token, tokenB = loginB.json?.data?.access_token;
  if (!tokenA || !tokenB) { log('ABORT', { reason: 'falha login franqueados', loginA, loginB }); console.log(JSON.stringify(out)); return; }

  // 4) FASE 6 — cria serviço FIXO em A e verifica merge de config JSONB
  const svcCreate = await req('POST', `/custom-services/${tenantAId}`, tokenA, {
    nome: 'Pet Auditoria', nomeInterno: 'pet_audit', codigo: 'PETAUD', descricao: 'seed auditoria', categoriaId: null,
    icone: 'PawPrint', cor: '#10B981', ordem: 0, disponibilidade: 'AMBOS',
    config: { precificacao: { tipo: 'FIXO', valor: 8, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } }, compatibilidade: { categoriasPermitidas: [] } },
  });
  log('create-service-fixo', { status: svcCreate.status, id: svcCreate.json?.data?.id, config: svcCreate.json?.data?.config, err: svcCreate.status >= 400 ? svcCreate.json : undefined });
  const svcId = svcCreate.json?.data?.id;

  if (svcId) {
    // patch parcial só mudando 'regras' — 'precificacao' não deve ser perdida (merge JSONB)
    const patch1 = await req('PATCH', `/custom-services/${svcId}`, tokenA, { config: { regras: { exigirConfirmacaoMotorista: true, permitirAgendamento: true } } });
    log('patch-merge-regras', { status: patch1.status, configAfter: patch1.json?.data?.config });

    // FASE 6 — merge JSONB ANINHADO: patch parcial só com 'precificacao.valor',
    // sem 'tipo'/'faixas'/'dinamica'. O merge do backend é raso em 1 nível
    // (config: {...svc.config, ...dto.config}) — se substituir a chave
    // 'precificacao' inteira em vez de mesclar por dentro, 'tipo'/'dinamica'
    // somem silenciosamente.
    const patchNested = await req('PATCH', `/custom-services/${svcId}`, tokenA, { config: { precificacao: { valor: 99 } } });
    log('patch-merge-aninhado-precificacao-parcial', { status: patchNested.status, precificacaoAfter: patchNested.json?.data?.config?.precificacao, tipoSobreviveu: patchNested.json?.data?.config?.precificacao?.tipo === 'FIXO' });

    // FASE 5/3 — IDOR: franqueado B tenta ler/editar/excluir o serviço do tenant A
    const idorGet = await req('GET', `/custom-services/${svcId}`, tokenB);
    const idorPatch = await req('PATCH', `/custom-services/${svcId}`, tokenB, { nome: 'HACKED_BY_B' });
    const idorDelete = await req('DELETE', `/custom-services/${svcId}`, tokenB);
    log('idor-cross-tenant-B-on-A-service', { get: idorGet.status, patch: idorPatch.status, delete: idorDelete.status, getBody: idorGet.json, patchBody: idorPatch.json, deleteBody: idorDelete.json });

    // FASE 3 — leitura sem tenantId: A não deve ver o serviço de B nem vice-versa; lista de A deve conter só o próprio
    const listA = await req('GET', '/custom-services', tokenA);
    const listB = await req('GET', '/custom-services', tokenB);
    log('list-scoped', { listA_ids: (listA.json?.data ?? []).map(s => s.id), listA_tenants: [...new Set((listA.json?.data ?? []).map(s => s.tenantId))], listB_ids: (listB.json?.data ?? []).map(s => s.id), listB_tenants: [...new Set((listB.json?.data ?? []).map(s => s.tenantId))] });

    // FASE 3 — B tenta ler lista de A via ?tenantId= forjado
    const forjado = await req('GET', `/custom-services?tenantId=${tenantAId}`, tokenB);
    log('idor-forged-tenantId-query', { status: forjado.status, ids: (forjado.json?.data ?? []).map(s => s.id), leakedTenantA: (forjado.json?.data ?? []).some(s => s.tenantId === tenantAId) });

    // FASE 5 — mass assignment: A tenta criar serviço em tenantB via path param mas token de A (deve ser bloqueado por assertTenantAccess)
    const massAssign = await req('POST', `/custom-services/${tenantBId}`, tokenA, { nome: 'Invasão via path', icone: 'Gift', cor: '#000', ordem: 0, disponibilidade: 'AMBOS' });
    log('mass-assignment-create-in-other-tenant', { status: massAssign.status, body: massAssign.json });

    // FASE 5 — Stored XSS: nome com payload de script — a API deve aceitar (a sanitização real é no render do frontend), documentamos o dado bruto salvo
    const xss = await req('POST', `/custom-services/${tenantAId}`, tokenA, { nome: '<script>alert(1)</script>', icone: 'Gift', cor: '#000', ordem: 0, disponibilidade: 'AMBOS' });
    log('xss-payload-stored-raw', { status: xss.status, nomeSalvoComo: xss.json?.data?.nome });

    // FASE 4 — RBAC: PASSENGER/DRIVER não devem conseguir nem listar
    // (não temos usuário PASSENGER/DRIVER criado ainda — pulamos por ora, documentado como pendente)

    // FASE 2/Financeira — Precificação KM: cria serviço tipo KM valor=2 (deveria ser R$2/km) e mede o totalServicos que o motor realmente calcula via /corridas/estimar
    const svcKm = await req('POST', `/custom-services/${tenantAId}`, tokenA, {
      nome: 'Bagagem por KM', icone: 'Luggage', cor: '#8B5CF6', ordem: 1, disponibilidade: 'AMBOS',
      config: { precificacao: { tipo: 'KM', valor: 2, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } } },
    });
    const svcKmId = svcKm.json?.data?.id;
    log('create-service-km', { status: svcKm.status, id: svcKmId, precificacao: svcKm.json?.data?.config?.precificacao });

    if (svcKmId) {
      // estimar corrida de 10km com esse serviço anexado — esperado: totalServicos = 2*10 = 20 SE o motor multiplicasse por km; vamos ver o que ele realmente retorna
      const estimar = await req('POST', '/corridas/estimar', tokenA, {
        tenantId: tenantAId, origemLat: -23.55052, origemLng: -46.633308, destinoLat: -23.6821, destinoLng: -46.7327, // ~ 13-15km reais SP
        serviceOptionIds: [svcKmId],
      });
      log('estimar-corrida-com-servico-KM', { status: estimar.status, distanciaKm: estimar.json?.data?.distanciaKm, totalServicos: estimar.json?.data?.totalServicos, tarifaBase: estimar.json?.data?.tarifaBase, total: estimar.json?.data?.total, raw: estimar.json?.data });
    }

    // Percentual: cria serviço tipo PERCENTUAL valor=20 (deveria cobrar 20% da tarifa) e mede
    const svcPct = await req('POST', `/custom-services/${tenantAId}`, tokenA, {
      nome: 'Executivo Percentual', icone: 'Crown', cor: '#0055FF', ordem: 2, disponibilidade: 'AMBOS',
      config: { precificacao: { tipo: 'PERCENTUAL', valor: 20, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } } },
    });
    const svcPctId = svcPct.json?.data?.id;
    log('create-service-percentual', { status: svcPct.status, id: svcPctId });
    if (svcPctId) {
      const estimarPct = await req('POST', '/corridas/estimar', tokenA, {
        tenantId: tenantAId, origemLat: -23.55052, origemLng: -46.633308, destinoLat: -23.6821, destinoLng: -46.7327,
        serviceOptionIds: [svcPctId],
      });
      log('estimar-corrida-com-servico-PERCENTUAL', { status: estimarPct.status, tarifaBase: estimarPct.json?.data?.tarifaBase, totalServicos: estimarPct.json?.data?.totalServicos, esperadoSeFosse20pctDaTarifa: estimarPct.json?.data?.tarifaBase ? +(estimarPct.json.data.tarifaBase * 0.2).toFixed(2) : null, total: estimarPct.json?.data?.total });
    }

    // Distribuição Financeira: seta split manual 90/10 (herdarSplitPadrao=false) e confirma que fica salvo — a ausência de qualquer leitura em payments/wallets já foi confirmada por leitura de código, aqui só provamos que o valor É salvo (ou seja, é 100% decorativo, nunca aplicado)
    const distPatch = await req('PATCH', `/custom-services/${svcId}`, tokenA, { config: { distribuicao: { modo: 'PERCENTUAL', motorista: 90, franquia: 10, matriz: 0, herdarSplitPadrao: false } } });
    log('set-distribuicao-manual-90-10', { status: distPatch.status, distribuicaoSalva: distPatch.json?.data?.config?.distribuicao });
  }

  log('DONE', { ok: true });
  console.log('===JSON_OUT_START===');
  console.log(JSON.stringify(out));
  console.log('===JSON_OUT_END===');
}

main().catch((e) => { console.log('FATAL_ERROR', e?.message, e?.stack); console.log(JSON.stringify(out)); });
