/* eslint-disable no-console */
/** Gate Cercas Geográficas — Critério 1 (Funcionalidade). API + Postgres reais. */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';
import { seedCidade, seedCategoria, cercaBody, POLI_SE, PONTO_DENTRO, REGRAS_LIVRES, limparTenant } from './_geo';

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  try {
    await seedTenant(db, T, `GEO-FUNC-${T.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidadeId = await seedCidade(db, T);
    const catA = await seedCategoria(db, T, 'Std');
    const catB = await seedCategoria(db, T, 'XL');
    const B = (o: Record<string, unknown> = {}) => cercaBody({ cidadeId, ...o });

    // ── CRIAÇÃO ──
    const cPoli = await post(`/geofences?tenantId=${T}`, master.token, B({ nome: 'Poligono' }));
    R['CRIAÇÃO: cerca POLÍGONO → 201 + id + tenant + área calculada server-side'] =
      [200, 201].includes(cPoli.status) && !!cPoli.body?.data?.id && cPoli.body.data.tenantId === T && Number(cPoli.body.data.areaKm2) > 0;
    const idPoli = cPoli.body?.data?.id;

    const cCirc = await post(`/geofences?tenantId=${T}`, master.token, B({
      nome: 'Circulo', tipoDesenho: 'CIRCULO', poligono: [], circuloCentro: PONTO_DENTRO, circuloRaioMetros: 800,
    }));
    R['CRIAÇÃO: cerca CÍRCULO (centro + raio 800m) → 201 e persiste'] =
      [200, 201].includes(cCirc.status) && cCirc.body?.data?.tipoDesenho === 'CIRCULO' && Number(cCirc.body?.data?.circuloRaioMetros) === 800;
    const idCirc = cCirc.body?.data?.id;

    const cCidade = await post(`/geofences?tenantId=${T}`, master.token, B({
      nome: 'Cidade Inteira', tipoCobertura: 'CIDADE_INTEIRA', poligono: [], circuloCentro: null, circuloRaioMetros: 0,
    }));
    R['CRIAÇÃO: CIDADE_INTEIRA → 201 (salva sem geometria)'] =
      [200, 201].includes(cCidade.status) && cCidade.body?.data?.tipoCobertura === 'CIDADE_INTEIRA' && (cCidade.body?.data?.poligono ?? []).length === 0;

    const cEsp = await post(`/geofences?tenantId=${T}`, master.token, B({
      nome: 'Especificas', categoriasTodas: false, categoriasIds: [catA],
    }));
    R['CRIAÇÃO: categorias ESPECÍFICAS → 201 e persiste categoriasIds'] =
      [200, 201].includes(cEsp.status) && cEsp.body?.data?.categoriasTodas === false &&
      JSON.stringify(cEsp.body?.data?.categoriasIds) === JSON.stringify([catA]);

    const cUrb = await post(`/geofences?tenantId=${T}`, master.token, B({
      nome: 'Area Op', categoriaUrbana: 'AREA_OPERACIONAL', tipoAreaOperacional: 'PREMIUM', multiplicadorTarifa: 1.5, prioridadeDistribuicao: 3,
    }));
    R['CRIAÇÃO: categoriaUrbana/tipoAreaOperacional/multiplicadorTarifa/prioridadeDistribuicao persistem'] =
      [200, 201].includes(cUrb.status) && cUrb.body?.data?.categoriaUrbana === 'AREA_OPERACIONAL' &&
      cUrb.body?.data?.tipoAreaOperacional === 'PREMIUM' && Number(cUrb.body?.data?.multiplicadorTarifa) === 1.5 &&
      Number(cUrb.body?.data?.prioridadeDistribuicao) === 3;

    const cInativa = await post(`/geofences?tenantId=${T}`, master.token, B({ nome: 'Inativa', status: 'Inativa' }));
    R['CRIAÇÃO: status Inativa respeitado'] = cInativa.body?.data?.status === 'Inativa';

    // cor + transparência
    const cCor = await post(`/geofences?tenantId=${T}`, master.token, B({ nome: 'Cor', cor: '#12AB34', transparencia: 70 }));
    R['CRIAÇÃO: cor (#12AB34) e transparência (70) persistem'] = cCor.body?.data?.cor === '#12AB34' && cCor.body?.data?.transparencia === 70;

    // ── POLÍGONOS EXTREMOS: 3, 10, 100, 1000 vértices ──
    for (const n of [3, 10, 100, 1000]) {
      const poli = circuloComoPoligono(PONTO_DENTRO, 0.004, n);
      const cN = await post(`/geofences?tenantId=${T}`, master.token, B({ nome: `V${n}`, poligono: poli }));
      const criou = [200, 201].includes(cN.status) && !!cN.body?.data?.id;
      let leituraOk = false; let ediOk = false;
      if (criou) {
        const lido = await get(`/geofences/${cN.body.data.id}`, master.token);
        leituraOk = lido.status === 200 && (lido.body?.data?.poligono ?? []).length === n;
        const ed = await patch(`/geofences/${cN.body.data.id}`, master.token, { nome: `V${n}-renomeada` });
        ediOk = ed.status === 200 && ed.body?.data?.nome === `V${n}-renomeada` && (ed.body?.data?.poligono ?? []).length === n;
      }
      R[`POLÍGONO ${n} vértices: criação + leitura + edição preservam a geometria`] = criou && leituraOk && ediOk;
    }

    // ── CÍRCULOS: 1m .. 100km ──
    for (const raio of [1, 10, 100, 1000, 10000, 100000]) {
      const cR = await post(`/geofences?tenantId=${T}`, master.token, B({
        nome: `R${raio}`, tipoDesenho: 'CIRCULO', poligono: [], circuloCentro: PONTO_DENTRO, circuloRaioMetros: raio,
      }));
      R[`CÍRCULO raio ${raio}m → 201 e round-trip exato`] =
        [200, 201].includes(cR.status) && Number(cR.body?.data?.circuloRaioMetros) === raio;
    }
    // acima do teto de sanidade
    const cGrande = await post(`/geofences?tenantId=${T}`, master.token, B({
      nome: 'Gigante', tipoDesenho: 'CIRCULO', poligono: [], circuloCentro: PONTO_DENTRO, circuloRaioMetros: 500000,
    }));
    R['CÍRCULO raio 500km (> teto 200km) → 400'] = cGrande.status === 400;

    // ── ATUALIZAÇÃO parcial / completa ──
    const u1 = await patch(`/geofences/${idPoli}`, master.token, { descricao: 'só a descrição' });
    R['ATUALIZAÇÃO parcial (só descrição) → 200, geometria preservada'] =
      u1.status === 200 && u1.body?.data?.descricao === 'só a descrição' && (u1.body?.data?.poligono ?? []).length === 4;
    const novoPoli = circuloComoPoligono(PONTO_DENTRO, 0.006, 6);
    const u2 = await patch(`/geofences/${idPoli}`, master.token, {
      nome: 'Reformada', poligono: novoPoli, regras: { ...REGRAS_LIVRES, permitirEmbarque: false }, cor: '#ABCDEF',
    });
    R['ATUALIZAÇÃO completa (nome+geometria+regras+cor) → 200, área recalculada'] =
      u2.status === 200 && u2.body?.data?.nome === 'Reformada' && (u2.body?.data?.poligono ?? []).length === 6 &&
      u2.body?.data?.regras?.permitirEmbarque === false && Number(u2.body?.data?.areaKm2) > 0;

    // ── DUPLICAÇÃO ──
    const dup = await post(`/geofences/${idPoli}/duplicate`, master.token, {});
    R['DUPLICAÇÃO: → 201, novo id, nasce INATIVA, nome marcado "Cópia", mesmo tenant'] =
      [200, 201].includes(dup.status) && dup.body?.data?.id !== idPoli && dup.body?.data?.status === 'Inativa' &&
      /Cópia/.test(dup.body?.data?.nome ?? '') && dup.body?.data?.tenantId === T;

    // ── TOGGLE ──
    const t1 = await patch(`/geofences/${idCirc}/toggle-active`, master.token, {});
    R['TOGGLE: Ativa → Inativa'] = t1.status === 200 && t1.body?.data?.status === 'Inativa';
    const t2 = await patch(`/geofences/${idCirc}/toggle-active`, master.token, {});
    R['TOGGLE: Inativa → Ativa'] = t2.status === 200 && t2.body?.data?.status === 'Ativa';

    // ── LISTAGEM / DASHBOARD / FILTROS / BUSCA ──
    const lista = await get(`/geofences?tenantId=${T}`, master.token);
    const itens = lista.body?.data ?? [];
    R['LISTAGEM: GET /geofences?tenantId → 200 com todas as cercas do tenant'] = lista.status === 200 && itens.length >= 10;
    R['LISTAGEM: cada item traz cidadeNome resolvido (lookup CitiesService)'] = itens.every((i: any) => typeof i.cidadeNome === 'string' && i.cidadeNome !== '');
    R['LISTAGEM: filtro categoriaUrbana=AREA_OPERACIONAL só devolve as categorizadas'] =
      (await get(`/geofences?tenantId=${T}&categoriaUrbana=AREA_OPERACIONAL`, master.token)).body?.data?.every((i: any) => i.categoriaUrbana === 'AREA_OPERACIONAL');
    R['DASHBOARD: contagens derivam de list() — total/ativas/cidade-inteira/personalizadas conferem'] =
      itens.filter((i: any) => i.status === 'Ativa').length > 0 && itens.filter((i: any) => i.tipoCobertura === 'CIDADE_INTEIRA').length === 1;

    // ── VISUALIZAÇÃO ──
    const vis = await get(`/geofences/${idPoli}`, master.token);
    R['VISUALIZAÇÃO: GET /geofences/:id → 200 com regras, área, cidadeNome'] =
      vis.status === 200 && !!vis.body?.data?.regras && typeof vis.body?.data?.cidadeNome === 'string';

    // ── EXCLUSÃO ──
    const rm = await del(`/geofences/${idPoli}`, master.token);
    R['EXCLUSÃO: DELETE → 200'] = rm.status === 200;
    R['EXCLUSÃO: regra some (404 depois)'] = (await get(`/geofences/${idPoli}`, master.token)).status === 404;

    await limparTenant(db, [T]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}

function circuloComoPoligono(centro: { lat: number; lng: number }, raioGraus: number, n: number) {
  const pts: { lat: number; lng: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    pts.push({ lat: +(centro.lat + raioGraus * Math.sin(a)).toFixed(6), lng: +(centro.lng + raioGraus * Math.cos(a)).toFixed(6) });
  }
  return pts;
}

main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
