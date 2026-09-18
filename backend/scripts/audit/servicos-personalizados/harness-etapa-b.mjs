// Harness de REVALIDAÇÃO — Serviços Personalizados (ETAPA B, correção).
// Reproduz os 3 achados críticos da Etapa A e confirma o resultado correto
// após o fix. Node 18+ nativo (fetch global). Roda contra a stack real já
// em pé (backend em http://127.0.0.1:3001/api/v1).
const BASE = 'http://127.0.0.1:3001/api/v1';
const out = { startedAt: new Date().toISOString(), steps: [] };
function log(label, data) { out.steps.push({ label, at: new Date().toISOString(), data }); console.log('== ' + label + ' =='); console.log(JSON.stringify(data).slice(0, 2500)); }

async function req(method, path, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json };
}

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
  // 0) Login MASTER_ADMIN de auditoria (mfa foi resetado antes deste run —
  // setup obrigatório de novo, RN-SEC-005).
  const login = await req('POST', '/auth/login', null, { email: 'audit-gate6-servicos-personalizados@x.test', password: 'AuditGate6#2026Forte' });
  let masterToken = login.json?.data?.access_token;
  if (!masterToken && login.json?.data?.mfaSetupRequired && login.json?.data?.tempToken) {
    const setupStart = await req('POST', '/auth/mfa/setup-token', null, { tempToken: login.json.data.tempToken });
    const secret = setupStart.json?.data?.secret;
    if (secret) {
      const code = await totp(secret);
      const setupVerify = await req('POST', '/auth/mfa/verify-setup-token', null, { tempToken: login.json.data.tempToken, code });
      masterToken = setupVerify.json?.data?.access_token;
    }
  }
  log('login-master', { gotToken: !!masterToken });
  if (!masterToken) { log('ABORT', { reason: 'sem token master', login }); console.log(JSON.stringify(out)); return; }

  // Tenant seed (docker-compose seed padrão) — motorista+veículo ATIVOS,
  // categoria "Econômico" (baseFare 4.50, pricePerKm 1.80, minimumFare 8.00),
  // sem DriverBillingPlan próprio (cai no fallback DEFAULT 20%).
  const tenantId = '35d572e1-4df6-47b8-96fd-75c5db78b58a';
  const motoristaId = 'e1111111-1111-4111-8111-111111111111';
  const veiculoId = 'e2222222-2222-4222-8222-222222222222';
  const categoriaId = '7a4937b4-a72a-4ef4-b93e-9dde89ceaf43';

  const passageiros = await req('GET', `/passageiros?tenantId=${tenantId}&limit=1`, masterToken);
  const passageiroId = passageiros.json?.data?.[0]?.id ?? passageiros.json?.data?.data?.[0]?.id;
  log('passageiro-seed', { status: passageiros.status, passageiroId });

  // ── ACHADO 1 (revalidação) — merge JSONB profundo ──────────────────────
  const svc1 = await req('POST', `/custom-services/${tenantId}`, masterToken, {
    nome: 'Correcao Merge JSONB', icone: 'PawPrint', cor: '#10B981', ordem: 0, disponibilidade: 'AMBOS',
    config: { precificacao: { tipo: 'FIXO', valor: 8, faixas: [{ ateKm: 5, valor: 10 }], dinamica: { horario: true, demanda: false, regiao: false, categoria: false } } },
  });
  const svc1Id = svc1.json?.data?.id;
  log('achado1-create', { status: svc1.status, id: svc1Id, precificacao: svc1.json?.data?.config?.precificacao });
  if (svc1Id) {
    const patch = await req('PATCH', `/custom-services/${svc1Id}`, masterToken, { config: { precificacao: { valor: 99 } } });
    const p = patch.json?.data?.config?.precificacao;
    log('achado1-patch-parcial-valor-apenas', {
      status: patch.status, precificacaoApos: p,
      valorAtualizou: p?.valor === 99,
      tipoSobreviveu: p?.tipo === 'FIXO',
      faixasSobreviveram: Array.isArray(p?.faixas) && p.faixas.length === 1 && p.faixas[0].ateKm === 5,
      dinamicaSobreviveu: p?.dinamica?.horario === true,
    });
    // patch aninhado só em dinamica.demanda — horario não pode desaparecer
    const patch2 = await req('PATCH', `/custom-services/${svc1Id}`, masterToken, { config: { precificacao: { dinamica: { demanda: true } } } });
    const p2 = patch2.json?.data?.config?.precificacao?.dinamica;
    log('achado1-patch-aninhado-dinamica-parcial', { status: patch2.status, dinamicaApos: p2, horarioSobreviveu: p2?.horario === true, demandaAtualizou: p2?.demanda === true });
  }

  // ── ACHADO 2 (revalidação) — precificação real por tipo ────────────────
  // Corrida de referência: mesma origem/destino usados pela Etapa A (~13-15km reais em SP).
  const origemLat = -23.55052, origemLng = -46.633308, destinoLat = -23.6821, destinoLng = -46.7327;

  const svcKm = await req('POST', `/custom-services/${tenantId}`, masterToken, {
    nome: 'Bagagem por KM (revalidacao)', icone: 'Luggage', cor: '#8B5CF6', ordem: 1, disponibilidade: 'AMBOS',
    config: { precificacao: { tipo: 'KM', valor: 2, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } } },
  });
  const svcKmId = svcKm.json?.data?.id;
  const estimarKm = await req('POST', '/corridas/estimar', masterToken, { tenantId, origemLat, origemLng, destinoLat, destinoLng, categoriaId, serviceOptionIds: [svcKmId] });
  const distanciaKmEstim = estimarKm.json?.data?.distanciaKm;
  log('achado2-KM', {
    status: estimarKm.status, distanciaKm: distanciaKmEstim, totalServicos: estimarKm.json?.data?.totalServicos,
    esperado: distanciaKmEstim != null ? +(2 * distanciaKmEstim).toFixed(2) : null,
    correto: distanciaKmEstim != null && estimarKm.json?.data?.totalServicos === +(2 * distanciaKmEstim).toFixed(2),
  });

  const svcPct = await req('POST', `/custom-services/${tenantId}`, masterToken, {
    nome: 'Executivo Percentual (revalidacao)', icone: 'Crown', cor: '#0055FF', ordem: 2, disponibilidade: 'AMBOS',
    config: { precificacao: { tipo: 'PERCENTUAL', valor: 20, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } } },
  });
  const svcPctId = svcPct.json?.data?.id;
  const estimarPct = await req('POST', '/corridas/estimar', masterToken, { tenantId, origemLat, origemLng, destinoLat, destinoLng, categoriaId, serviceOptionIds: [svcPctId] });
  const tarifaBasePct = estimarPct.json?.data?.tarifaBase;
  log('achado2-PERCENTUAL', {
    status: estimarPct.status, tarifaBase: tarifaBasePct, totalServicos: estimarPct.json?.data?.totalServicos,
    esperado: tarifaBasePct != null ? +(tarifaBasePct * 0.2).toFixed(2) : null,
    correto: tarifaBasePct != null && estimarPct.json?.data?.totalServicos === +(tarifaBasePct * 0.2).toFixed(2),
  });

  const svcFaixa = await req('POST', `/custom-services/${tenantId}`, masterToken, {
    nome: 'Faixa (revalidacao)', icone: 'MapPin', cor: '#F59E0B', ordem: 3, disponibilidade: 'AMBOS',
    config: { precificacao: { tipo: 'FAIXA', valor: 0, faixas: [{ ateKm: 5, valor: 5 }, { ateKm: 20, valor: 15 }], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } } },
  });
  const svcFaixaId = svcFaixa.json?.data?.id;
  const estimarFaixa = await req('POST', '/corridas/estimar', masterToken, { tenantId, origemLat, origemLng, destinoLat, destinoLng, categoriaId, serviceOptionIds: [svcFaixaId] });
  log('achado2-FAIXA', { status: estimarFaixa.status, distanciaKm: estimarFaixa.json?.data?.distanciaKm, totalServicos: estimarFaixa.json?.data?.totalServicos, esperado: 15, correto: estimarFaixa.json?.data?.totalServicos === 15 });

  if (!passageiroId) { log('ABORT-FINANCEIRO', { reason: 'sem passageiro seed disponível' }); console.log(JSON.stringify(out)); return; }

  // ── ACHADO 3 (revalidação) — settlement real ponta-a-ponta ─────────────
  // Serviço KM valor=2, distribuicao manual 90/10 (herdarSplitPadrao=false)
  // — split explícito, independente do plano de cobrança do motorista.
  const svcSettlement = await req('POST', `/custom-services/${tenantId}`, masterToken, {
    nome: 'Settlement E2E (revalidacao)', icone: 'Luggage', cor: '#8B5CF6', ordem: 4, disponibilidade: 'AMBOS',
    config: {
      precificacao: { tipo: 'KM', valor: 2, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } },
      distribuicao: { modo: 'PERCENTUAL', motorista: 90, franquia: 10, matriz: 0, herdarSplitPadrao: false },
    },
  });
  const svcSettlementId = svcSettlement.json?.data?.id;
  log('achado3-create-service', { status: svcSettlement.status, id: svcSettlementId, distribuicao: svcSettlement.json?.data?.config?.distribuicao });

  const create = await req('POST', '/corridas', masterToken, {
    tenantId, passageiroId, origemEndereco: 'Origem Auditoria E2E', origemLat, origemLng,
    destinoEndereco: 'Destino Auditoria E2E', destinoLat, destinoLng,
    categoriaId, serviceOptionIds: [svcSettlementId], pagamentoMetodo: 'DINHEIRO',
  });
  const corridaId = create.json?.data?.id;
  log('achado3-create-corrida', { status: create.status, id: corridaId, err: create.status >= 400 ? create.json : undefined });
  if (!corridaId) { log('ABORT-FINANCEIRO', { reason: 'falha ao criar corrida', create }); console.log(JSON.stringify(out)); return; }

  const aceitar = await req('PATCH', `/corridas/${corridaId}/aceitar`, masterToken, { motoristaId, veiculoId, latitude: origemLat, longitude: origemLng });
  log('achado3-aceitar', { status: aceitar.status, statusCorrida: aceitar.json?.data?.status, err: aceitar.status >= 400 ? aceitar.json : undefined });

  const aCaminho = await req('PATCH', `/corridas/${corridaId}/status`, masterToken, { status: 'MOTORISTA_A_CAMINHO' });
  log('achado3-status-a-caminho', { status: aCaminho.status, statusCorrida: aCaminho.json?.data?.status, err: aCaminho.status >= 400 ? aCaminho.json : undefined });
  const chegou = await req('PATCH', `/corridas/${corridaId}/status`, masterToken, { status: 'MOTORISTA_CHEGOU' });
  log('achado3-status-chegou', { status: chegou.status, statusCorrida: chegou.json?.data?.status, err: chegou.status >= 400 ? chegou.json : undefined });

  const iniciar = await req('PATCH', `/corridas/${corridaId}/iniciar`, masterToken, {});
  log('achado3-iniciar', { status: iniciar.status, statusCorrida: iniciar.json?.data?.status, err: iniciar.status >= 400 ? iniciar.json : undefined });

  // Distância/tempo controlados explicitamente — 10km, 20min — pra tornar o
  // valor do serviço KM (R$2/km) e a comissão previsíveis e verificáveis.
  const DISTANCIA_KM = 10;
  const DURACAO_MIN = 20;
  const finalizar = await req('PATCH', `/corridas/${corridaId}/finalizar`, masterToken, { distanciaKm: DISTANCIA_KM, duracaoMinutos: DURACAO_MIN, pedagios: 0, taxaEspera: 0 });
  log('achado3-finalizar', {
    status: finalizar.status, err: finalizar.status >= 400 ? finalizar.json : undefined,
    valorTotal: finalizar.json?.data?.valorTotal, tarifaBase: finalizar.json?.data?.tarifaBase,
    valorMotorista: finalizar.json?.data?.valorMotorista, comissaoPlataforma: finalizar.json?.data?.comissaoPlataforma,
  });

  // Cálculo esperado (categoria Econômico: baseFare 4.50 + pricePerKm 1.80*10=18.00 = 22.50,
  // acima do minimumFare 8.00 -> tarifaBase=22.50; sem PricingRule/dinâmica no tenant seed).
  const tarifaBaseEsperada = 22.5;
  const valorServicoEsperado = +(2 * DISTANCIA_KM).toFixed(2); // 20.00
  const valorCorridaSemServicosEsperado = +(tarifaBaseEsperada).toFixed(2); // sem pedágio/espera/dinâmica
  const comissaoRideEsperada = +(valorCorridaSemServicosEsperado * 0.2).toFixed(2); // DEFAULT 20%
  const valorMotoristaRideEsperado = +(valorCorridaSemServicosEsperado - comissaoRideEsperada).toFixed(2);
  const valorMotoristaServicoEsperado = +(valorServicoEsperado * 0.9).toFixed(2); // 18.00
  const valorFranquiaServicoEsperado = +(valorServicoEsperado * 0.1).toFixed(2); // 2.00
  const valorMotoristaTotalEsperado = +(valorMotoristaRideEsperado + valorMotoristaServicoEsperado).toFixed(2);
  const comissaoTotalEsperada = +(comissaoRideEsperada + valorFranquiaServicoEsperado).toFixed(2);

  log('achado3-expectativa-calculada', {
    tarifaBaseEsperada, valorServicoEsperado, comissaoRideEsperada, valorMotoristaRideEsperado,
    valorMotoristaServicoEsperado, valorFranquiaServicoEsperado, valorMotoristaTotalEsperado, comissaoTotalEsperada,
  });
}

main().then(() => {
  console.log('===JSON_OUT_START===');
  console.log(JSON.stringify(out));
  console.log('===JSON_OUT_END===');
}).catch((e) => { console.log('FATAL_ERROR', e?.message, e?.stack); console.log(JSON.stringify(out)); });
