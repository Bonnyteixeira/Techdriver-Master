// AUDITORIA INDEPENDENTE — FASE 14 — GATE 3 — FASE FINANCEIRA EXTRA + cross-tenant exploit.
// HTTP real, JWT mintado localmente (mesmo secret do container).
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('defina JWT_SECRET');
const BASE = 'http://127.0.0.1:3001/api/v1';

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`); };
const tok = (k) => { const u = FIX.users[k]; return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '30m' }); };

async function req(method, urlPath, { token, body } = {}) {
  const res = await fetch(BASE + urlPath, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null; try { json = await res.json(); } catch { /* */ }
  return { status: res.status, json };
}

async function main() {
  const T1 = FIX.tenants.T1, T2 = FIX.tenants.T2;
  const masterTok = tok('MASTER_ADMIN');
  const t1AdminTok = tok('T1_TENANT_ADMIN');
  const t2AdminTok = tok('T2_TENANT_ADMIN');
  const t1PassengerTok = tok('T1_PASSENGER');

  // ── 1) 6 tipos de precificação — cria os 6 serviços com split MANUAL (não herdado) 70/30 ──
  const tipos = [
    { tipo: 'FIXO', valor: 12 },
    { tipo: 'PERCENTUAL', valor: 10 }, // 10% da tarifa base
    { tipo: 'KM', valor: 1.5 },
    { tipo: 'MINUTO', valor: 0.8 },
    { tipo: 'FAIXA', faixas: [{ ateKm: 5, valor: 10 }, { ateKm: 999, valor: 25 }] },
    { tipo: 'DINAMICA', valor: 6 }, // limitação conhecida: tratado como FIXO
  ];
  const servicoIds = {};
  for (const t of tipos) {
    const r = await req('POST', `/custom-services/${T1}`, {
      token: t1AdminTok,
      body: {
        nome: `Gate3 Fin ${t.tipo}`,
        config: {
          precificacao: { tipo: t.tipo, valor: t.valor ?? 0, faixas: t.faixas ?? [] },
          distribuicao: { modo: 'PERCENTUAL', motorista: 70, franquia: 30, matriz: 0, herdarSplitPadrao: false },
        },
      },
    });
    check(`Setup: serviço financeiro ${t.tipo} criado`, r.status === 201, `status=${r.status}`);
    servicoIds[t.tipo] = r.json?.data?.id;
  }
  // 7º serviço: FIXO com herdarSplitPadrao=true (herda do DriverBillingPlan MONTHLY_SUBSCRIPTION -> 100/0)
  {
    const r = await req('POST', `/custom-services/${T1}`, {
      token: t1AdminTok,
      body: { nome: 'Gate3 Fin Herdado', config: { precificacao: { tipo: 'FIXO', valor: 20 }, distribuicao: { herdarSplitPadrao: true } } },
    });
    servicoIds.HERDADO = r.json?.data?.id;
    check('Setup: serviço com herdarSplitPadrao=true criado', r.status === 201, `status=${r.status}`);
  }

  // ── 2) Cria a corrida real (categoria com baseFare=10, pricePerKm=2.5, pricePerMinute=0.5) ──
  const create = await req('POST', '/corridas', {
    token: masterTok,
    body: {
      tenantId: T1, passageiroId: FIX.T1.passageiroId,
      origemEndereco: 'Rua Gate3, 1', origemLat: -23.55, origemLng: -46.63,
      destinoEndereco: 'Rua Gate3, 2', destinoLat: -23.58, destinoLng: -46.66,
      categoriaId: FIX.T1.categoriaId,
      serviceOptionIds: Object.values(servicoIds),
      pagamentoMetodo: 'DINHEIRO',
    },
  });
  check('Corrida criada com os 7 serviços personalizados anexados', create.status === 201, `status=${create.status} body=${JSON.stringify(create.json)}`);
  const corridaId = create.json?.data?.id;

  const aceitar = await req('PATCH', `/corridas/${corridaId}/aceitar`, { token: masterTok, body: { motoristaId: FIX.T1.motoristaId, veiculoId: FIX.T1.veiculoId } });
  check('Corrida aceita pelo motorista real', aceitar.status === 200, `status=${aceitar.status} body=${JSON.stringify(aceitar.json)}`);

  const st1 = await req('PATCH', `/corridas/${corridaId}/status`, { token: masterTok, body: { status: 'MOTORISTA_A_CAMINHO' } });
  check('Transição MOTORISTA_A_CAMINHO', st1.status === 200, `status=${st1.status} ${JSON.stringify(st1.json)}`);
  const st2 = await req('PATCH', `/corridas/${corridaId}/status`, { token: masterTok, body: { status: 'MOTORISTA_CHEGOU' } });
  check('Transição MOTORISTA_CHEGOU', st2.status === 200, `status=${st2.status} ${JSON.stringify(st2.json)}`);
  const iniciar = await req('PATCH', `/corridas/${corridaId}/iniciar`, { token: masterTok, body: {} });
  check('Corrida iniciada (EM_ANDAMENTO)', iniciar.status === 200, `status=${iniciar.status} ${JSON.stringify(iniciar.json)}`);

  // distância/duração conhecidas p/ cálculo determinístico
  const distanciaKm = 10, duracaoMinutos = 20;
  const finalizar = await req('PATCH', `/corridas/${corridaId}/finalizar`, { token: masterTok, body: { distanciaKm, duracaoMinutos, pedagios: 0, taxaEspera: 0 } });
  check('Corrida finalizada', finalizar.status === 200, `status=${finalizar.status} body=${JSON.stringify(finalizar.json)}`);

  const corridaData = finalizar.json?.data;
  const totalServicosCobrado = corridaData ? +(Number(corridaData.valorTotal) - Number(corridaData.tarifaBase)).toFixed(2) : undefined;
  console.log('corrida finalizada — tarifaBase/valorTotal/comissaoPlataforma/valorMotorista:', corridaData?.tarifaBase, corridaData?.valorTotal, corridaData?.comissaoPlataforma, corridaData?.valorMotorista);

  // ── 3) Calcula o esperado E COMPARA (0 divergência) ──
  const tarifaBase = Math.max(10 + distanciaKm * 2.5 + duracaoMinutos * 0.5, 10); // baseFare/pricePerKm/pricePerMinute/minimumFare da categoria Gate3 Econômico
  const esperado = {
    FIXO: 12,
    PERCENTUAL: +(tarifaBase * 0.10).toFixed(2),
    KM: +(1.5 * distanciaKm).toFixed(2),
    MINUTO: +(0.8 * duracaoMinutos).toFixed(2),
    FAIXA: 25, // 10km > 5km -> segunda faixa
    DINAMICA: 6, // tratado como FIXO (limitação declarada)
    HERDADO: 20,
  };
  const totalServicosEsperado = +(Object.values(esperado).reduce((a, b) => a + b, 0)).toFixed(2);
  check('Total de serviços cobrados (valorTotal - tarifaBase) bate com a soma esperada dos 6 tipos + herdado (0 divergência)',
    Math.abs(totalServicosCobrado - totalServicosEsperado) < 0.01,
    `esperado=${totalServicosEsperado} obtido=${totalServicosCobrado} tarifaBase=${tarifaBase} valorTotal=${corridaData?.valorTotal}`);

  // ── 4) Consulta o SALDO REAL via SQL. liquidarRepasses() é fire-and-forget
  //      (`void this.liquidarRepasses(...)` em corridas.service.ts) — poll com
  //      timeout até a transação aparecer, em vez de assumir 0 imediatamente. ──
  const { Client } = await import('pg');
  const client = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.DB_PASSWORD, database: 'techdriver_db' });
  await client.connect();

  async function pollWalletTx(ownerId, ownerType, predicateSql, params, timeoutMs = 5000) {
    const start = Date.now();
    let rows = [];
    while (Date.now() - start < timeoutMs) {
      const r = await client.query(
        `SELECT wt.amount, wt.type, wt.description, wt.reference_id, wt.reference_type FROM wallet_transactions wt
         JOIN wallets w ON w.id = wt.wallet_id WHERE w.owner_id=$1 AND w.owner_type=$2 AND ${predicateSql}`,
        [ownerId, ownerType, ...params],
      );
      rows = r.rows;
      if (rows.length > 0) return { rows, waitedMs: Date.now() - start };
      await new Promise((res) => setTimeout(res, 250));
    }
    return { rows, waitedMs: Date.now() - start };
  }

  const walletMotorista = await client.query(`SELECT w.balance FROM wallets w WHERE w.owner_id=$1 AND w.owner_type='DRIVER'`, [FIX.T1.motoristaId]);
  const { rows: txCustomServiceSplitRows, waitedMs } = await pollWalletTx(T1, 'TENANT', `wt.description LIKE $3`, ['%serviços personalizados%']);
  const walletFranquia = await client.query(`SELECT w.balance FROM wallets w WHERE w.owner_id=$1 AND w.owner_type='TENANT'`, [T1]);
  const txMatrizRoyalty = await client.query(
    `SELECT wt.amount, wt.reference_type FROM wallet_transactions wt
     JOIN wallets w ON w.id = wt.wallet_id WHERE w.owner_id=$1 AND w.owner_type='TENANT' AND wt.type='ROYALTY'`,
    [T1],
  );

  check('Liquidação (fire-and-forget void liquidarRepasses) completa dentro do timeout de poll',
    txCustomServiceSplitRows.length > 0, `esperou ${waitedMs}ms para a transação da franquia aparecer`);
  console.log('saldo motorista (wallet):', walletMotorista.rows[0]);
  console.log('saldo franquia (wallet):', walletFranquia.rows[0]);
  console.log('tx custom-service-split franquia:', txCustomServiceSplitRows);
  console.log('tx ROYALTY (matriz) da mesma corrida:', txMatrizRoyalty.rows);
  const txCustomServiceSplit = { rows: txCustomServiceSplitRows };

  // Motorista: HERDADO usa split herdado (MONTHLY_SUBSCRIPTION -> 100/0motorista/franquia);
  // os outros 6 usam split manual 70/30. valorMotoristaServicos = 0.7*(soma dos 6 manuais) + 1.0*HERDADO
  const somaManual = totalServicosEsperado - esperado.HERDADO;
  const valorMotoristaServicosEsperado = +(somaManual * 0.7 + esperado.HERDADO * 1.0).toFixed(2);
  const valorFranquiaServicosEsperado = +(somaManual * 0.3 + esperado.HERDADO * 0.0).toFixed(2);
  // Base da corrida (sem serviços): plano MONTHLY_SUBSCRIPTION -> motorista recebe 100% da tarifa base, comissaoPlataforma=0
  const valorMotoristaTotalEsperado = +(tarifaBase + valorMotoristaServicosEsperado).toFixed(2);

  check('Split MANUAL (70/30) do total dos 6 serviços não-herdados bate com o crédito à franquia',
    txCustomServiceSplit.rows.length > 0 && Math.abs(Number(txCustomServiceSplit.rows[0].amount) - valorFranquiaServicosEsperado) < 0.02,
    `esperado=${valorFranquiaServicosEsperado} obtido=${txCustomServiceSplit.rows[0]?.amount}`);

  check('REGRA "MATRIZ = 0 SEMPRE": nenhuma transação ROYALTY foi gerada pela receita de Serviços Personalizados (plano da corrida-base zera comissão)',
    txMatrizRoyalty.rows.length === 0, `linhas encontradas=${txMatrizRoyalty.rows.length} ${JSON.stringify(txMatrizRoyalty.rows)}`);

  check('Saldo real do motorista na carteira bate com tarifaBase(100%, plano assinatura) + split dos serviços',
    Math.abs(Number(walletMotorista.rows[0]?.balance) - valorMotoristaTotalEsperado) < 0.02,
    `esperado=${valorMotoristaTotalEsperado} obtido=${walletMotorista.rows[0]?.balance}`);

  // ── 5) EXPLOIT cross-tenant: cria serviço ATIVO no T2, confirma leak via
  //      available-services do passageiro do T1, e tenta faturar contra T2
  //      dentro de uma corrida do T1 ──
  const svcT2 = await req('POST', `/custom-services/${T2}`, {
    token: t2AdminTok,
    body: { nome: 'SERVICO_SECRETO_T2', config: { precificacao: { tipo: 'FIXO', valor: 777 }, distribuicao: { modo: 'PERCENTUAL', motorista: 1, franquia: 99, matriz: 0, herdarSplitPadrao: false } } },
  });
  const svcT2Id = svcT2.json?.data?.id;
  check('Setup exploit: serviço ATIVO criado no T2', svcT2.status === 201, `status=${svcT2.status}`);

  const leak = await req('GET', `/passengers/me/available-services?tenantId=${T2}`, { token: t1PassengerTok });
  const vazou = (leak.json?.data ?? []).some((s) => s.id === svcT2Id);
  check('CRÍTICO — Cross-tenant leak: passageiro do T1 vê o catálogo (nome+preço) do T2 via ?tenantId= forjado',
    vazou, `status=${leak.status} ids=${JSON.stringify((leak.json?.data ?? []).map((s) => s.id))}`);

  const corridaExploit = await req('POST', '/corridas', {
    token: masterTok,
    body: {
      tenantId: T1, passageiroId: FIX.T1.passageiroId,
      origemEndereco: 'Rua Exploit, 1', origemLat: -23.55, origemLng: -46.63,
      destinoEndereco: 'Rua Exploit, 2', destinoLat: -23.56, destinoLng: -46.64,
      categoriaId: FIX.T1.categoriaId,
      serviceOptionIds: [svcT2Id],
      pagamentoMetodo: 'DINHEIRO',
    },
  });
  check('Exploit setup: corrida do T1 criada com serviceOptionId pertencente ao T2 (sem erro de validação)',
    corridaExploit.status === 201, `status=${corridaExploit.status} body=${JSON.stringify(corridaExploit.json)}`);
  const corridaExploitId = corridaExploit.json?.data?.id;

  if (corridaExploitId) {
    await req('PATCH', `/corridas/${corridaExploitId}/aceitar`, { token: masterTok, body: { motoristaId: FIX.T1.motoristaId, veiculoId: FIX.T1.veiculoId } });
    await req('PATCH', `/corridas/${corridaExploitId}/status`, { token: masterTok, body: { status: 'MOTORISTA_A_CAMINHO' } });
    await req('PATCH', `/corridas/${corridaExploitId}/status`, { token: masterTok, body: { status: 'MOTORISTA_CHEGOU' } });
    await req('PATCH', `/corridas/${corridaExploitId}/iniciar`, { token: masterTok, body: {} });
    const finExploit = await req('PATCH', `/corridas/${corridaExploitId}/finalizar`, { token: masterTok, body: { distanciaKm: 1, duracaoMinutos: 1 } });
    const dExploit = finExploit.json?.data;
    const totalServicosExploit = dExploit ? +(Number(dExploit.valorTotal) - Number(dExploit.tarifaBase)).toFixed(2) : undefined;
    check('CRÍTICO — Exploit: corrida do T1 cobrou R$777 do serviço do T2 (config de OUTRO tenant aplicada)',
      totalServicosExploit >= 777, `totalServicos=${totalServicosExploit} valorTotal=${dExploit?.valorTotal} tarifaBase=${dExploit?.tarifaBase}`);

    async function pollTxByRef(ownerId, ownerType, refIdExpr, timeoutMs = 5000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const r = await client.query(
          `SELECT wt.amount FROM wallet_transactions wt JOIN wallets w ON w.id=wt.wallet_id
           WHERE w.owner_id=$1 AND w.owner_type=$2 AND wt.reference_id = ${refIdExpr}`,
          [ownerId, ownerType],
        );
        if (r.rows.length > 0) return r;
        await new Promise((res) => setTimeout(res, 250));
      }
      return { rows: [] };
    }

    const walletFranquiaT1Depois = await client.query(`SELECT w.balance FROM wallets w WHERE w.owner_id=$1 AND w.owner_type='TENANT'`, [T1]);
    const txExploit = await pollTxByRef(T1, 'TENANT', `md5('custom-service-split-' || '${corridaExploitId}')::uuid`);
    check('CRÍTICO — Exploit: a franquia T1 foi creditada usando o split (motorista1%/franquia99%) configurado pelo T2, não o seu próprio',
      txExploit.rows.length > 0 && Math.abs(Number(txExploit.rows[0]?.amount) - 777 * 0.99) < 0.5,
      `esperado~=${(777 * 0.99).toFixed(2)} obtido=${txExploit.rows[0]?.amount} saldoFranquiaT1Depois=${walletFranquiaT1Depois.rows[0]?.balance}`);
  }

  await client.end();
  fs.writeFileSync(path.join(__dirname, 'gate3-financeiro-results.json'), JSON.stringify({ results, corridaId, servicoIds, tarifaBase, esperado }, null, 2));
  const falhas = results.filter((r) => !r.ok);
  console.log(`\nRESULTADO: ${results.length - falhas.length}/${results.length} OK`);
  if (falhas.length) console.log('FALHAS:\n' + falhas.map((f) => ' - ' + f.name).join('\n'));
}
main().catch((e) => { console.error('ERRO HARNESS FINANCEIRO:', e); process.exit(1); });
