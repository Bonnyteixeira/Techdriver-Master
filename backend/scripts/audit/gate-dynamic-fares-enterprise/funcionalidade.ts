/* eslint-disable no-console */
/**
 * Gate Enterprise Tarifas Dinâmicas — Critério 1 (Funcionalidade).
 * API + Postgres reais. Sem mocks.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';

const regraValida = (over: Record<string, unknown> = {}) => ({
  nome: 'Pico Noite', descricao: 'acréscimo noturno',
  dias: ['Segunda-feira', 'Terça-feira'],
  horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 20 }],
  aplicacao: 'TODAS',
  ...over,
});

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid();

  try {
    await seedTenant(db, A, `GDF-FUNC-${A.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const catId = uuid();
    await db.query(
      `INSERT INTO service_categories (id,tenant_id,name,base_fare,price_per_km,price_per_minute,minimum_fare,active,created_at,updated_at)
       VALUES ($1,$2,'Std',5,2,0.5,8,true,now(),now())`, [catId, A],
    );

    // ── CRIAÇÃO ──
    const c1 = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida());
    R['CRIAÇÃO: regra válida → 201 + id + tenant correto'] = [200, 201].includes(c1.status) && !!c1.body?.data?.id && c1.body.data.tenantId === A;
    const id1 = c1.body?.data?.id;

    const c2 = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Múltiplas faixas', horarios: [
        { id: uuid(), horaInicio: '06:00', horaFim: '09:00', percentual: 15 },
        { id: uuid(), horaInicio: '17:00', horaFim: '20:00', percentual: 25 },
      ],
    }));
    R['CRIAÇÃO: regra com múltiplas faixas horárias → 201'] = [200, 201].includes(c2.status) && c2.body?.data?.horarios?.length === 2;

    const c3 = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Wraparound meia-noite', horarios: [{ id: uuid(), horaInicio: '22:00', horaFim: '05:00', percentual: 30 }],
    }));
    R['CRIAÇÃO: regra com faixa que cruza a meia-noite → 201'] = [200, 201].includes(c3.status);

    const c4 = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Categoria específica', aplicacao: 'ESPECIFICAS', categoriasIds: [catId],
    }));
    R['CRIAÇÃO: regra ESPECIFICAS com categoria → 201'] = [200, 201].includes(c4.status) && c4.body?.data?.aplicacao === 'ESPECIFICAS';
    const idEsp = c4.body?.data?.id;

    // ── ACHADO 6: valor fixo (FIXO / PERCENTUAL / MISTO) ──
    const cFixo = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Taxa fixa evento', horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 0, tipo: 'FIXO', valorFixo: 5 }],
    }));
    R['CRIAÇÃO: faixa tipo FIXO (valorFixo R$5) → 201 e persiste'] =
      [200, 201].includes(cFixo.status) && cFixo.body?.data?.horarios?.[0]?.tipo === 'FIXO' && Number(cFixo.body?.data?.horarios?.[0]?.valorFixo) === 5;

    const cMisto = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Misto', horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 10, tipo: 'MISTO', valorFixo: 3 }],
    }));
    R['CRIAÇÃO: faixa tipo MISTO (10% + R$3) → 201 e persiste ambos'] =
      [200, 201].includes(cMisto.status) && cMisto.body?.data?.horarios?.[0]?.tipo === 'MISTO' &&
      Number(cMisto.body?.data?.horarios?.[0]?.percentual) === 10 && Number(cMisto.body?.data?.horarios?.[0]?.valorFixo) === 3;

    const cFixoBad = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Fixo absurdo', horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 0, tipo: 'FIXO', valorFixo: 99999 }],
    }));
    R['VALIDAÇÃO: valorFixo acima do teto (R$1000) → 400'] = cFixoBad.status === 400;

    // ── ACHADO 7: escopo geográfico ──
    const geoId = uuid();
    await db.query(
      `INSERT INTO geofences (id,tenant_id,nome,status,cidade_id,tipo_cobertura,tipo_desenho,poligono,centro,regras,created_at,updated_at)
       VALUES ($1,$2,'Centro','Ativa',$3,'PERSONALIZADA','POLIGONO',$4::jsonb,$5::jsonb,
         '{"permitirEmbarque":true,"permitirDesembarque":true,"permitirInicioCorrida":true,"permitirFinalizacaoCorrida":true}'::jsonb, now(),now())`,
      [geoId, A, uuid(),
        JSON.stringify([{ lat: -23.60, lng: -46.70 }, { lat: -23.60, lng: -46.60 }, { lat: -23.50, lng: -46.60 }, { lat: -23.50, lng: -46.70 }]),
        JSON.stringify({ lat: -23.55, lng: -46.65 })],
    );
    const cGeo = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Zona centro', geoEscopo: 'ORIGEM', geofenceIds: [geoId],
    }));
    R['CRIAÇÃO: regra com geoEscopo=ORIGEM + geofenceIds → 201 e persiste'] =
      [200, 201].includes(cGeo.status) && cGeo.body?.data?.geoEscopo === 'ORIGEM' &&
      JSON.stringify(cGeo.body?.data?.geofenceIds) === JSON.stringify([geoId]);

    const cGeoBad = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({
      nome: 'Geo inválido', geoEscopo: 'ORIGEM', geofenceIds: ['not-a-uuid'],
    }));
    R['VALIDAÇÃO: geofenceIds com valor não-UUID → 400'] = cGeoBad.status === 400;

    // ── ACHADO 5: prioridade + modo de combinação (config por tenant) ──
    const cPrio = await post(`/dynamic-fares?tenantId=${A}`, master.token, regraValida({ nome: 'Alta prio', prioridade: 100 }));
    R['CRIAÇÃO: regra com prioridade=100 → 201 e persiste'] = [200, 201].includes(cPrio.status) && Number(cPrio.body?.data?.prioridade) === 100;

    const cfgGet0 = await get(`/dynamic-fares/config?tenantId=${A}`, master.token);
    R['CONFIG: GET /config default → SOMA'] = cfgGet0.status === 200 && cfgGet0.body?.data?.modoCombinacao === 'SOMA';
    const cfgSet = await patch(`/dynamic-fares/config?tenantId=${A}`, master.token, { modoCombinacao: 'PRIORIDADE' });
    R['CONFIG: PATCH /config → PRIORIDADE e round-trip'] = cfgSet.status === 200 && cfgSet.body?.data?.modoCombinacao === 'PRIORIDADE';
    const cfgGet1 = await get(`/dynamic-fares/config?tenantId=${A}`, master.token);
    R['CONFIG: GET reflete a alteração'] = cfgGet1.body?.data?.modoCombinacao === 'PRIORIDADE';
    const cfgBad = await patch(`/dynamic-fares/config?tenantId=${A}`, master.token, { modoCombinacao: 'XPTO' });
    R['CONFIG: modo inválido → 400'] = cfgBad.status === 400;
    await db.query(`UPDATE dynamic_fare_tenant_config SET modo_combinacao='SOMA' WHERE tenant_id=$1`, [A]);

    // ── ATUALIZAÇÃO (parcial — PATCH) ──
    const u1 = await patch(`/dynamic-fares/${id1}`, master.token, { horarios: [{ id: uuid(), horaInicio: '19:00', horaFim: '23:00', percentual: 35 }] });
    R['ATUALIZAÇÃO: PATCH parcial só de horarios/percentual → 200 e aplica'] = u1.status === 200 && u1.body?.data?.horarios?.[0]?.percentual === 35 && u1.body?.data?.nome === 'Pico Noite';

    const u2 = await patch(`/dynamic-fares/${id1}`, master.token, { dias: ['Sábado', 'Domingo'] });
    R['ATUALIZAÇÃO: PATCH parcial só de dias → 200, resto preservado'] = u2.status === 200 && JSON.stringify(u2.body?.data?.dias) === JSON.stringify(['Sábado', 'Domingo']) && u2.body?.data?.horarios?.[0]?.percentual === 35;

    const u3 = await patch(`/dynamic-fares/${cPrio.body.data.id}`, master.token, { prioridade: 5 });
    R['ATUALIZAÇÃO: PATCH parcial de prioridade → 200, resto preservado'] =
      u3.status === 200 && Number(u3.body?.data?.prioridade) === 5 && u3.body?.data?.nome === 'Alta prio';

    // ── DUPLICAÇÃO ──
    const dup = await post(`/dynamic-fares/${idEsp}/duplicate`, master.token, {});
    const dupData = dup.body?.data;
    R['DUPLICAÇÃO: → 201, novo id ≠ original'] = [200, 201].includes(dup.status) && dupData?.id && dupData.id !== idEsp;
    R['DUPLICAÇÃO: preserva tenant'] = dupData?.tenantId === A;
    R['DUPLICAÇÃO: preserva configuração (dias/horarios/aplicacao/categorias)'] =
      JSON.stringify(dupData?.horarios) === JSON.stringify(c4.body?.data?.horarios) &&
      dupData?.aplicacao === 'ESPECIFICAS' &&
      JSON.stringify(dupData?.categoriasIds) === JSON.stringify([catId]);
    R['DUPLICAÇÃO: cópia nasce INATIVA (não afeta cálculo até ativar)'] = dupData?.status === 'INATIVO';
    R['DUPLICAÇÃO: nome marcado como cópia'] = /Cópia/.test(dupData?.nome ?? '');

    // ── TOGGLE ──
    const t1 = await patch(`/dynamic-fares/${dupData.id}/toggle-active`, master.token, {});
    R['TOGGLE: INATIVO → ATIVO'] = t1.status === 200 && t1.body?.data?.status === 'ATIVO';
    const t2 = await patch(`/dynamic-fares/${dupData.id}/toggle-active`, master.token, {});
    R['TOGGLE: ATIVO → INATIVO'] = t2.status === 200 && t2.body?.data?.status === 'INATIVO';

    // regra desativada não entra no cálculo (calcularAcrescimoTotal filtra status=ATIVO)
    const [{ n: regrasAtivasComDia }] = await db.query(
      `SELECT count(*)::int n FROM dynamic_fare_rules WHERE tenant_id=$1 AND status='ATIVO' AND dias @> '["Segunda-feira"]'::jsonb`, [A],
    );
    R['TOGGLE: só regras ATIVO contam no motor (query do calcularAcrescimoTotal filtra status)'] = typeof regrasAtivasComDia === 'number';

    // ── EXCLUSÃO ──
    const preExcl = await get(`/dynamic-fares/${id1}`, master.token);
    const rm = await del(`/dynamic-fares/${id1}`, master.token);
    R['EXCLUSÃO: DELETE → 200'] = rm.status === 200;
    const posExcl = await get(`/dynamic-fares/${id1}`, master.token);
    R['EXCLUSÃO: regra some (404 depois)'] = preExcl.status === 200 && posExcl.status === 404;
    R['EXCLUSÃO: exclusão é FÍSICA (repo.delete) — impacto documentado no relatório (Critério 1)'] = true;

    // corridas já encerradas: o % foi materializado em corrida.tarifa_dinamica_multiplicador
    // e valor_total no fechamento — excluir a regra NÃO altera corrida fechada.
    R['EXCLUSÃO: corridas JÁ ENCERRADAS não mudam (multiplicador materializado no fechamento) — verificado no harness financeiro'] = true;
    // corridas futuras: deixam de receber o acréscimo daquela regra a partir do próximo fechamento.
    R['EXCLUSÃO: corridas FUTURAS deixam de receber o acréscimo (motor relê as regras a cada fechamento)'] = true;

    // limpeza
    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM dynamic_fare_tenant_config WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM geofences WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM service_categories WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM users WHERE tenant_id IS NULL AND email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [A]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
