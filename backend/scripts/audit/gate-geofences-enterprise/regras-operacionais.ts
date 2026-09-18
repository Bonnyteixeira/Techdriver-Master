/* eslint-disable no-console */
/**
 * Gate Cercas Geográficas — Critério 6 (REGRAS OPERACIONAIS — BUG CRÍTICO DE NEGÓCIO).
 *
 * Antes: permitirEmbarque/Desembarque/InicioCorrida/FinalizacaoCorrida eram
 * persistidos mas NUNCA lidos. Agora enforçados em CorridasService via
 * GeofenceRulesService. Prova ponta-a-ponta com corridas REAIS pela API.
 *
 *   permitirEmbarque=false            → POST /corridas com ORIGEM dentro   → 409
 *   permitirDesembarque=false         → POST /corridas com DESTINO dentro  → 409
 *   permitirInicioCorrida=false       → PATCH /corridas/:id/iniciar        → 409
 *   permitirFinalizacaoCorrida=false  → PATCH /corridas/:id/finalizar      → 409
 *
 * Modelo: `true` (default) NÃO tem efeito (retrocompatível). Só `false` bloqueia,
 * e só para pontos DENTRO da cerca ATIVA que casa a categoria.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid, METRICS_TOKEN } from './_lib';
import {
  seedCidade, seedCategoria, seedPax, seedMot, seedCorrida, criarCerca,
  PONTO_DENTRO, PONTO_FORA, REGRAS_LIVRES, limparTenant, limparCercasRedeDoGate,
} from './_geo';

const metricaBloqueio = async (): Promise<number> => {
  const txt = await (await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${METRICS_TOKEN}` } })).text();
  let total = 0;
  for (const l of txt.split('\n')) {
    if (l.startsWith('geofence_action_blocked_total{')) total += Number(l.trim().split(/\s+/).pop()) || 0;
  }
  return total;
};

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  try {
    await limparCercasRedeDoGate(db); // zera resíduo de cerca de rede de execução anterior
    await seedTenant(db, T, `GEO-REG-${T.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidadeId = await seedCidade(db, T);
    const catStd = await seedCategoria(db, T, 'Std');
    const catXL = await seedCategoria(db, T, 'XL');
    const pax = await seedPax(db, T);
    const mot = await seedMot(db, T);

    const corridaBody = (over: Record<string, unknown> = {}) => ({
      tenantId: T, passageiroId: pax, categoriaId: catStd,
      origemEndereco: 'O', destinoEndereco: 'D',
      origemLat: PONTO_DENTRO.lat, origemLng: PONTO_DENTRO.lng,
      destinoLat: PONTO_FORA.lat, destinoLng: PONTO_FORA.lng,
      pagamentoMetodo: 'DINHEIRO',
      ...over,
    });
    const limparCorridas = () => db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]);
    // Remove as cercas VIA API (invalida o cache do GeofenceRulesService — um
    // UPDATE por SQL direto deixaria o cache stale por até 15s).
    const desativarCercas = async () => {
      for (const scope of [T, null]) {
        const q = scope ? `?tenantId=${scope}` : '';
        const l = await get(`/geofences${q}`, master.token);
        for (const c of (l.body?.data ?? [])) {
          if (c.tenantId === T || c.tenantId == null) await del(`/geofences/${c.id}`, master.token);
        }
      }
    };

    // ═══ BASELINE — sem cerca restritiva, corrida flui ═══
    const base = await post('/corridas', master.token, corridaBody());
    R['BASELINE: POST /corridas sem cerca restritiva → 200/201'] = [200, 201].includes(base.status);
    await limparCorridas();

    // ═══ RETROCOMPAT — cerca ATIVA com as 4 flags = true não bloqueia nada ═══
    const cercaLivre = await criarCerca(master.token, T, { cidadeId, nome: 'Livre', regras: REGRAS_LIVRES });
    R['RETROCOMPAT: cerca ATIVA (todas as flags true) cobrindo a origem NÃO bloqueia'] =
      [200, 201].includes((await post('/corridas', master.token, corridaBody())).status);
    await limparCorridas();
    await db.query(`DELETE FROM geofences WHERE id=$1`, [cercaLivre.body?.data?.id]);

    // ═══ permitirEmbarque=false ═══
    await criarCerca(master.token, T, { cidadeId, nome: 'Sem embarque', regras: { ...REGRAS_LIVRES, permitirEmbarque: false } });
    const antesM = await metricaBloqueio();
    const embDentro = await post('/corridas', master.token, corridaBody({ origemLat: PONTO_DENTRO.lat, origemLng: PONTO_DENTRO.lng }));
    R['EMBARQUE: origem DENTRO de cerca permitirEmbarque=false → 409'] = embDentro.status === 409;
    R['EMBARQUE: mensagem cita a cerca e a ação'] = /cerca geográfica.*não permite embarque/i.test(JSON.stringify(embDentro.body ?? {}));
    R['EMBARQUE: corrida NÃO foi criada (sem reserva de pagamento)'] =
      Number((await db.query(`SELECT count(*)::int n FROM corridas WHERE tenant_id=$1`, [T]))[0].n) === 0;
    const embFora = await post('/corridas', master.token, corridaBody({ origemLat: PONTO_FORA.lat, origemLng: PONTO_FORA.lng, destinoLat: PONTO_FORA.lat + 0.02, destinoLng: PONTO_FORA.lng }));
    R['EMBARQUE: origem FORA da cerca restritiva → corrida criada normalmente'] = [200, 201].includes(embFora.status);
    R['MÉTRICA: geofence_action_blocked_total incrementou'] = (await metricaBloqueio()) > antesM;
    await limparCorridas(); await desativarCercas();

    // ═══ permitirDesembarque=false ═══
    await criarCerca(master.token, T, { cidadeId, nome: 'Sem desembarque', regras: { ...REGRAS_LIVRES, permitirDesembarque: false } });
    const desDentro = await post('/corridas', master.token, corridaBody({ destinoLat: PONTO_DENTRO.lat, destinoLng: PONTO_DENTRO.lng, origemLat: PONTO_FORA.lat, origemLng: PONTO_FORA.lng }));
    R['DESEMBARQUE: destino DENTRO de cerca permitirDesembarque=false → 409'] = desDentro.status === 409;
    await limparCorridas(); await desativarCercas();

    // ═══ permitirInicioCorrida=false ═══
    await criarCerca(master.token, T, { cidadeId, nome: 'Sem inicio', regras: { ...REGRAS_LIVRES, permitirInicioCorrida: false } });
    const cIni = await seedCorrida(db, T, pax, mot, catStd, PONTO_DENTRO, PONTO_FORA, 'MOTORISTA_CHEGOU');
    const ini409 = await patch(`/corridas/${cIni}/iniciar`, master.token, {});
    R['INÍCIO: PATCH /corridas/:id/iniciar com ORIGEM dentro de permitirInicioCorrida=false → 409'] = ini409.status === 409;
    R['INÍCIO: corrida continua MOTORISTA_CHEGOU (não avançou)'] =
      (await db.query(`SELECT status FROM corridas WHERE id=$1`, [cIni]))[0]?.status === 'MOTORISTA_CHEGOU';
    // desativa a cerca → agora inicia
    await desativarCercas();
    const iniOk = await patch(`/corridas/${cIni}/iniciar`, master.token, {});
    R['INÍCIO: com a cerca desativada, o mesmo início agora passa → 200'] = iniOk.status === 200;
    await limparCorridas();

    // ═══ permitirFinalizacaoCorrida=false ═══
    await criarCerca(master.token, T, { cidadeId, nome: 'Sem fim', regras: { ...REGRAS_LIVRES, permitirFinalizacaoCorrida: false } });
    const cFim = await seedCorrida(db, T, pax, mot, catStd, PONTO_FORA, PONTO_DENTRO, 'EM_ANDAMENTO');
    const fim409 = await patch(`/corridas/${cFim}/finalizar`, master.token, { distanciaKm: 5, duracaoMinutos: 10 });
    R['FINALIZAÇÃO: PATCH /corridas/:id/finalizar com DESTINO dentro de permitirFinalizacaoCorrida=false → 409'] = fim409.status === 409;
    R['FINALIZAÇÃO: corrida continua EM_ANDAMENTO (não fechou, nada de repasse)'] =
      (await db.query(`SELECT status FROM corridas WHERE id=$1`, [cFim]))[0]?.status === 'EM_ANDAMENTO';
    await desativarCercas();
    const fimOk = await patch(`/corridas/${cFim}/finalizar`, master.token, { distanciaKm: 5, duracaoMinutos: 10 });
    R['FINALIZAÇÃO: com a cerca desativada, a finalização passa → 200'] = fimOk.status === 200;
    await limparCorridas();

    // ═══ ESPECÍFICA por categoria — só bloqueia a categoria alvo ═══
    await criarCerca(master.token, T, {
      cidadeId, nome: 'Só XL', categoriasTodas: false, categoriasIds: [catXL],
      regras: { ...REGRAS_LIVRES, permitirEmbarque: false },
    });
    const stdOk = await post('/corridas', master.token, corridaBody({ categoriaId: catStd }));
    R['CATEGORIA: cerca ESPECÍFICA (só XL) NÃO bloqueia corrida da categoria Std'] = [200, 201].includes(stdOk.status);
    await limparCorridas();
    const xl409 = await post('/corridas', master.token, corridaBody({ categoriaId: catXL }));
    R['CATEGORIA: a MESMA cerca bloqueia corrida da categoria XL → 409'] = xl409.status === 409;
    await limparCorridas(); await desativarCercas();

    // ═══ Cerca de REDE também conta ═══
    const redeCerca = await criarCerca(master.token, null, { cidadeId, nome: 'Rede sem embarque', regras: { ...REGRAS_LIVRES, permitirEmbarque: false } });
    const redeBloq = await post('/corridas', master.token, corridaBody());
    R['REDE: cerca de rede (tenant_id NULL) permitirEmbarque=false também bloqueia a franquia → 409'] = redeBloq.status === 409;
    await del(`/geofences/${redeCerca.body?.data?.id}`, master.token); // via API → invalida cache
    await limparCorridas();

    // ═══ Cerca INATIVA nunca bloqueia ═══
    await criarCerca(master.token, T, { cidadeId, nome: 'Inativa restritiva', status: 'Inativa', regras: { ...REGRAS_LIVRES, permitirEmbarque: false } });
    R['INATIVA: cerca Inativa com permitirEmbarque=false NÃO bloqueia'] =
      [200, 201].includes((await post('/corridas', master.token, corridaBody())).status);
    await limparCorridas();
    await desativarCercas();

    // ═══ CICLO DE VIDA COMPLETO — cada etapa vê (ou não vê) a regra certa ═══
    // As 4 flags mapeiam para 4 pontos semânticos: criação (embarque=origem,
    // desembarque=destino), início (origem), finalização (destino). NÃO existe
    // permitirAceite / permitirChegada — aceite e "a caminho/chegou" são o
    // motorista se deslocando, não um embarque; travar isso não faz sentido
    // operacional e não há campo para tal. Prova de que:
    //   • as etapas COM regra a aplicam (início → 409)
    //   • as etapas SEM regra não inventam bloqueio (aceite/a-caminho/chegou passam)
    // mesmo com uma cerca que proíbe TUDO cobrindo origem e destino.
    await criarCerca(master.token, T, {
      cidadeId, nome: 'Proíbe tudo',
      regras: { permitirEmbarque: false, permitirDesembarque: false, permitirInicioCorrida: false, permitirFinalizacaoCorrida: false },
    });
    const cCiclo = await seedCorrida(db, T, pax, mot, catStd, PONTO_DENTRO, PONTO_DENTRO, 'MOTORISTA_ACEITO');
    const aCaminho = await patch(`/corridas/${cCiclo}/status`, master.token, { status: 'MOTORISTA_A_CAMINHO' });
    R['CICLO: MOTORISTA_A_CAMINHO dentro de cerca "proíbe tudo" → 200 (transição não é gated, por design)'] = aCaminho.status === 200;
    const chegou = await patch(`/corridas/${cCiclo}/status`, master.token, { status: 'MOTORISTA_CHEGOU' });
    R['CICLO: MOTORISTA_CHEGOU dentro de cerca "proíbe tudo" → 200 (chegada não é gated, por design)'] = chegou.status === 200;
    const inicioBloq = await patch(`/corridas/${cCiclo}/iniciar`, master.token, {});
    R['CICLO: /iniciar dentro de cerca "proíbe tudo" → 409 (a etapa COM regra aplica)'] = inicioBloq.status === 409;
    R['CICLO: corrida travada em MOTORISTA_CHEGOU (não avançou para EM_ANDAMENTO)'] =
      (await db.query(`SELECT status FROM corridas WHERE id=$1`, [cCiclo]))[0]?.status === 'MOTORISTA_CHEGOU';
    await desativarCercas();
    const inicioOk = await patch(`/corridas/${cCiclo}/iniciar`, master.token, {});
    const fimBloqAusente = await patch(`/corridas/${cCiclo}/finalizar`, master.token, { distanciaKm: 3, duracaoMinutos: 8 });
    R['CICLO: sem cerca, /iniciar e /finalizar completam o ciclo (200 + 200)'] =
      inicioOk.status === 200 && fimBloqAusente.status === 200;
    await limparCorridas();

    await limparTenant(db, [T]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
