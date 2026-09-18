/* eslint-disable no-console */
/**
 * Gate Enterprise Tarifas Dinâmicas — Critério 5 (Integridade Financeira).
 * O ponto mais importante. Corridas REAIS finalizadas pela API; verifica que
 *   tarifa_base × tarifa_dinâmica  ==  valor_total  (ao centavo)
 * e a invariante de conservação
 *   valor_total  ==  valor_motorista + comissao_plataforma  (diferença = ZERO)
 * em payments também. Casos: sem regra / 1 regra / soma / sobreposição /
 * INATIVO / ESPECIFICAS match e no-match / percentual fracionário.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, patch, seedTenant, novoUsuarioToken, post, printResults, uuid, H } from './_lib';

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  try {
    await seedTenant(db, T, `GDF-FIN-${T.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);

    // categoria precificada: base 5 + 2/km + 0,5/min, piso 8
    const catStd = uuid(); const catXL = uuid();
    for (const [id, nome] of [[catStd, 'Std'], [catXL, 'XL']] as const) {
      await db.query(
        `INSERT INTO service_categories (id,tenant_id,name,base_fare,price_per_km,price_per_minute,minimum_fare,active,created_at,updated_at)
         VALUES ($1,$2,$3,5,2,0.5,8,true,now(),now())`, [id, T, nome],
      );
    }
    const pax = uuid(); const mot = uuid();
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'Pax',$3,'ATIVO',now(),now())`, [pax, T, `pax-${T.slice(0, 6)}@x.test`]);
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,'Mot',$3,'ATIVO',5,now(),now())`, [mot, T, `mot-${T.slice(0, 6)}@x.test`]);

    const TODOS_DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const criarRegra = async (nome: string, pct: number, opts: {
      aplicacao?: string; cats?: string[]; status?: string;
      tipo?: string; valorFixo?: number; prioridade?: number;
      geoEscopo?: string; geofenceIds?: string[];
    } = {}) => {
      const r = await post(`/dynamic-fares?tenantId=${T}`, master.token, {
        nome, dias: TODOS_DIAS,
        horarios: [{ id: uuid(), horaInicio: '00:00', horaFim: '23:59', percentual: pct, tipo: opts.tipo ?? 'PERCENTUAL', valorFixo: opts.valorFixo ?? 0 }],
        aplicacao: opts.aplicacao ?? 'TODAS',
        ...(opts.cats ? { categoriasIds: opts.cats } : {}),
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.prioridade != null ? { prioridade: opts.prioridade } : {}),
        ...(opts.geoEscopo ? { geoEscopo: opts.geoEscopo } : {}),
        ...(opts.geofenceIds ? { geofenceIds: opts.geofenceIds } : {}),
      });
      if (![200, 201].includes(r.status)) console.log(`  criarRegra ${nome} → ${r.status}: ${JSON.stringify(r.body).slice(0, 160)}`);
      return r.body?.data?.id as string;
    };
    const desativarTodas = async () => {
      const ids = (await db.query(`SELECT id FROM dynamic_fare_rules WHERE tenant_id=$1 AND status='ATIVO'`, [T])).map((x: any) => x.id);
      for (const id of ids) await patch(`/dynamic-fares/${id}/toggle-active`, master.token, {});
    };

    const seedCorrida = async (categoriaId: string) => {
      const id = uuid();
      await db.query(
        `INSERT INTO corridas
           (id,tenant_id,passageiro_id,motorista_id,categoria_id,status,origem_endereco,destino_endereco,
            origem_lat,origem_lng,destino_lat,destino_lng,pagamento_metodo,
            exige_pin_embarque,exige_codigo_embarque,avisar_motorista,avisar_passageiro,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,'EM_ANDAMENTO','O','D',
            -23.55,-46.63,-23.60,-46.63,'DINHEIRO',false,false,false,false,now(),now())`,
        [id, T, pax, mot, categoriaId],
      );
      return id;
    };

    const finalizar = async (corridaId: string) => {
      const r = await patch(`/corridas/${corridaId}/finalizar`, master.token, { distanciaKm: 5, duracaoMinutos: 10 });
      if (r.status !== 200) console.log(`  finalizar status ${r.status}: ${JSON.stringify(r.body).slice(0, 200)}`);
      // best-effort: reconciliação de payments é async — dá um tempo
      for (let i = 0; i < 25; i++) {
        const [p] = await db.query(
          `SELECT amount::float8 amount, driver_amount::float8 driver_amount, platform_fee::float8 platform_fee, status
           FROM payments WHERE ride_id=$1`, [corridaId],
        );
        if (p && p.status === 'APROVADO') return { ...await lerCorrida(corridaId), payment: p };
        await new Promise((res) => setTimeout(res, 300));
      }
      return { ...await lerCorrida(corridaId), payment: null };
    };
    const lerCorrida = async (corridaId: string) => {
      const [c] = await db.query(
        `SELECT valor_total::float8 vt, tarifa_base::float8 tb, tarifa_dinamica_multiplicador::float8 mult,
                COALESCE(tarifa_dinamica_valor_fixo,0)::float8 vf,
                comissao_plataforma::float8 cp, valor_motorista::float8 vm, desconto_cupom::float8 dc
         FROM corridas WHERE id=$1`, [corridaId],
      );
      return c;
    };
    const quase = (a: number, b: number) => Math.abs(Number(a) - Number(b)) < 0.005;

    // ═══ CASO 1 — SEM regra dinâmica ═══
    const c1 = await seedCorrida(catStd);
    const r1 = await finalizar(c1);
    // tarifaBase = max(5 + 5*2 + 10*0.5, 8) = 20
    R['CASO 1 (sem regra): tarifa_base = 20,00'] = quase(r1.tb, 20);
    R['CASO 1 (sem regra): multiplicador = 1,0000'] = quase(r1.mult, 1);
    R['CASO 1 (sem regra): valor_total = tarifa_base × multiplicador = 20,00'] = quase(r1.vt, r1.tb * r1.mult) && quase(r1.vt, 20);
    R['CASO 1: CONSERVAÇÃO valor_total == valor_motorista + comissao_plataforma (ZERO diff)'] = quase(r1.vt, r1.vm + r1.cp);
    R['CASO 1: payments.amount == driver_amount + platform_fee (ZERO diff)'] = !!r1.payment && quase(r1.payment.amount, r1.payment.driver_amount + r1.payment.platform_fee);
    R['CASO 1: payments.amount == corrida.valor_total'] = !!r1.payment && quase(r1.payment.amount, r1.vt);

    // ═══ CASO 2 — 1 regra de 25% ═══
    const reg25 = await criarRegra('surge25', 25);
    const c2 = await seedCorrida(catStd);
    const r2 = await finalizar(c2);
    R['CASO 2 (regra 25%): multiplicador = 1,2500'] = quase(r2.mult, 1.25);
    R['CASO 2: valor_total = tarifa_base × 1,25 = 25,00 (ao centavo)'] = quase(r2.vt, r2.tb * r2.mult) && quase(r2.vt, 25);
    R['CASO 2: CONSERVAÇÃO (ZERO diff) — passageiro paga exatamente motorista + comissão'] = quase(r2.vt, r2.vm + r2.cp);
    R['CASO 2: o acréscimo aumentou proporcionalmente repasse E comissão (não só um lado)'] = r2.vm > 16 && r2.cp > 4;
    R['CASO 2: payments reflete o valor com surge, conservação mantida'] = !!r2.payment && quase(r2.payment.amount, 25) && quase(r2.payment.amount, r2.payment.driver_amount + r2.payment.platform_fee);

    // ═══ CASO 3 — SOMA de 2 regras (10% + 15% = 25%) ═══
    await patch(`/dynamic-fares/${reg25}/toggle-active`, master.token, {}); // desativa a de 25
    const reg10 = await criarRegra('s10', 10);
    const reg15 = await criarRegra('s15', 15);
    const c3 = await seedCorrida(catStd);
    const r3 = await finalizar(c3);
    R['CASO 3 (10% + 15%): multiplicador = 1,2500 (regras SOMAM)'] = quase(r3.mult, 1.25);
    R['CASO 3: valor_total = 25,00 e conservação mantida'] = quase(r3.vt, 25) && quase(r3.vt, r3.vm + r3.cp);

    // ═══ CASO 4 — SOBREPOSIÇÃO (2 regras cobrindo a mesma janela) ═══
    // reg10 e reg15 já cobrem 00:00–23:59 os 7 dias → toda corrida cai nas duas.
    R['CASO 4 (sobreposição total de janelas): comportamento = SOMA determinística (sem "prioridade"), já provado no CASO 3'] = quase(r3.mult, 1.25);

    // ═══ CASO 5 — regra INATIVA não entra ═══
    const c5 = await seedCorrida(catStd);
    // desativa reg10 e reg15, cria uma INATIVA de 50
    await patch(`/dynamic-fares/${reg10}/toggle-active`, master.token, {});
    await patch(`/dynamic-fares/${reg15}/toggle-active`, master.token, {});
    await criarRegra('nunca', 50, { status: 'INATIVO' });
    const r5 = await finalizar(c5);
    R['CASO 5 (só regra INATIVA de 50%): multiplicador = 1,0000 (não aplica)'] = quase(r5.mult, 1);
    R['CASO 5: valor_total = 20,00 e conservação'] = quase(r5.vt, 20) && quase(r5.vt, r5.vm + r5.cp);

    // ═══ CASO 6 — ESPECIFICAS: aplica na categoria certa, não na outra ═══
    const regEsp = await criarRegra('espXL', 30, { aplicacao: 'ESPECIFICAS', cats: [catXL] });
    const c6match = await seedCorrida(catXL);
    const c6nomatch = await seedCorrida(catStd);
    const r6m = await finalizar(c6match);
    const r6n = await finalizar(c6nomatch);
    R['CASO 6 (ESPECIFICAS catXL): corrida da categoria XL → multiplicador 1,3000'] = quase(r6m.mult, 1.3);
    R['CASO 6: corrida de OUTRA categoria (Std) → multiplicador 1,0000 (regra não aplica)'] = quase(r6n.mult, 1);
    R['CASO 6: ambas conservam valor_total == motorista + comissão'] = quase(r6m.vt, r6m.vm + r6m.cp) && quase(r6n.vt, r6n.vm + r6n.cp);
    void regEsp;

    // ═══ CASO 7 — percentual FRACIONÁRIO (valida migr. 1700000139000) ═══
    await patch(`/dynamic-fares/${regEsp}/toggle-active`, master.token, {}); // desativa a ESPECIFICAS
    const regFrac = await criarRegra('frac', 12.5);
    const c7 = await seedCorrida(catStd);
    const r7 = await finalizar(c7);
    R['CASO 7 (12,5%): multiplicador armazenado = 1,1250 (numeric(6,4) — não truncou pra 1,13)'] = quase(r7.mult, 1.125);
    R['CASO 7: reconciliação a nível de banco tarifa_base × multiplicador == valor_total (22,50)'] = quase((r7.tb * r7.mult) + r7.vf, r7.vt) && quase(r7.vt, 22.5);
    R['CASO 7: conservação (ZERO diff) com percentual fracionário'] = quase(r7.vt, r7.vm + r7.cp);

    // ═══ CASO 8 — múltiplas regras fracionárias SOMANDO (7,5 + 12,5 = 20) ═══
    await patch(`/dynamic-fares/${regFrac}/toggle-active`, master.token, {});
    await criarRegra('f7', 7.5);
    await criarRegra('f12', 12.5);
    const c8 = await seedCorrida(catStd);
    const r8 = await finalizar(c8);
    R['CASO 8 (7,5% + 12,5%): multiplicador = 1,2000, valor_total = 24,00'] = quase(r8.mult, 1.2) && quase(r8.vt, 24);
    R['CASO 8: reconciliação e conservação'] = quase((r8.tb * r8.mult) + r8.vf, r8.vt) && quase(r8.vt, r8.vm + r8.cp);

    // ═══ CASO 9 (Achado 6) — VALOR FIXO: +R$ 5,00 sobre tarifa base 20 ═══
    await desativarTodas();
    await criarRegra('fixo5', 0, { tipo: 'FIXO', valorFixo: 5 });
    const c9 = await seedCorrida(catStd);
    const r9 = await finalizar(c9);
    R['CASO 9 (FIXO R$ 5): multiplicador = 1,0000 · valor_total = 25,00 (20 + 5)'] = quase(r9.mult, 1) && quase(r9.vt, 25);
    R['CASO 9: conservação (ZERO diff) com componente fixo'] = quase(r9.vt, r9.vm + r9.cp);
    R['CASO 9: payments amount == driver + fee'] = !!r9.payment && quase(r9.payment.amount, 25) && quase(r9.payment.amount, r9.payment.driver_amount + r9.payment.platform_fee);

    // ═══ CASO 10 (Achado 6) — MISTO: +10% + R$ 3,00 → 20*1,1 + 3 = 25,00 ═══
    await desativarTodas();
    await criarRegra('misto', 10, { tipo: 'MISTO', valorFixo: 3 });
    const c10 = await seedCorrida(catStd);
    const r10 = await finalizar(c10);
    R['CASO 10 (MISTO 10% + R$ 3): multiplicador 1,1000 · valor_total 25,00 (22 + 3)'] = quase(r10.mult, 1.1) && quase(r10.vt, 25);
    R['CASO 10: conservação + reconciliação (tarifa_base×mult + fixo)'] = quase((r10.tb * r10.mult) + r10.vf, r10.vt) && quase(r10.vf, 3) && quase(r10.vt, r10.vm + r10.cp);

    // ═══ CASO 11 (Achado 5) — modo PRIORIDADE: só a regra de maior prioridade ═══
    await desativarTodas();
    await post(`/dynamic-fares/config?tenantId=${T}`, master.token, {}).catch(() => {}); // no-op, garante rota
    await patch(`/dynamic-fares/config?tenantId=${T}`, master.token, { modoCombinacao: 'PRIORIDADE' });
    await criarRegra('p-baixa', 10, { prioridade: 1 });
    await criarRegra('p-alta', 40, { prioridade: 9 });
    const c11 = await seedCorrida(catStd);
    const r11 = await finalizar(c11);
    R['CASO 11 (PRIORIDADE): só a regra prioridade 9 (40%) aplica, a de prioridade 1 não → multiplicador 1,4000'] = quase(r11.mult, 1.4) && quase(r11.vt, 28);
    R['CASO 11: conservação'] = quase(r11.vt, r11.vm + r11.cp);
    // volta pro modo SOMA e prova que aí as duas somam (50%)
    await patch(`/dynamic-fares/config?tenantId=${T}`, master.token, { modoCombinacao: 'SOMA' });
    const c11b = await seedCorrida(catStd);
    const r11b = await finalizar(c11b);
    R['CASO 11b (SOMA): as mesmas 2 regras agora somam (10%+40%=50%) → multiplicador 1,5000'] = quase(r11b.mult, 1.5) && quase(r11b.vt, 30);

    // ═══ CASO 12 (Achado 7) — GEO: regra só aplica se a origem está na cerca ═══
    await desativarTodas();
    // cerca cobrindo a origem (-23.55,-46.63); polígono ao redor
    const cercaDentro = uuid(); const cercaFora = uuid();
    for (const [gid, box, nome] of [
      [cercaDentro, [[-23.6, -46.7], [-23.6, -46.5], [-23.5, -46.5], [-23.5, -46.7]], 'GDF-FIN-DENTRO'],
      [cercaFora, [[10, 10], [10, 11], [11, 11], [11, 10]], 'GDF-FIN-FORA'],
    ] as const) {
      await db.query(
        `INSERT INTO geofences (id,tenant_id,nome,status,cidade_id,tipo_cobertura,tipo_desenho,poligono,centro,regras,created_at,updated_at)
         VALUES ($1,$2,$3,'Ativa',$4,'PERSONALIZADA','POLIGONO',$5::jsonb,$6::jsonb,
           '{"permitirEmbarque":true,"permitirDesembarque":true,"permitirInicioCorrida":true,"permitirFinalizacaoCorrida":true}'::jsonb, now(),now())`,
        [gid, T, nome, uuid(), JSON.stringify(box.map(([lat, lng]) => ({ lat, lng }))), JSON.stringify({ lat: box[0][0], lng: box[0][1] })],
      );
    }
    await criarRegra('geo-origem-dentro', 20, { geoEscopo: 'ORIGEM', geofenceIds: [cercaDentro] });
    await criarRegra('geo-origem-fora', 50, { geoEscopo: 'ORIGEM', geofenceIds: [cercaFora] });
    const c12 = await seedCorrida(catStd);
    const r12 = await finalizar(c12);
    R['CASO 12 (GEO ORIGEM): só a regra cuja cerca contém a origem (20%) aplica; a de cerca distante (50%) não → multiplicador 1,2000'] = quase(r12.mult, 1.2) && quase(r12.vt, 24);
    R['CASO 12: conservação com escopo geográfico'] = quase(r12.vt, r12.vm + r12.cp);
    await desativarTodas();

    // ═══ Reconciliação agregada: TODAS as corridas do tenant ═══
    const [agg] = await db.query(
      `SELECT count(*)::int n,
              count(*) FILTER (WHERE abs(valor_total - (valor_motorista + comissao_plataforma)) >= 0.005)::int diff_conservacao,
              count(*) FILTER (WHERE abs(valor_total - round(tarifa_base * tarifa_dinamica_multiplicador + COALESCE(tarifa_dinamica_valor_fixo,0), 2)) >= 0.02)::int diff_reconc
       FROM corridas WHERE tenant_id=$1 AND status='FINALIZADA'`, [T],
    );
    R[`RECONCILIAÇÃO AGREGADA: ${agg.n} corridas — 0 divergência de conservação`] = Number(agg.diff_conservacao) === 0;
    R[`RECONCILIAÇÃO AGREGADA: ${agg.n} corridas — 0 divergência tarifa_base×multiplicador vs valor_total`] = Number(agg.diff_reconc) === 0;
    const [payAgg] = await db.query(
      `SELECT count(*)::int n, count(*) FILTER (WHERE abs(amount - (driver_amount + platform_fee)) >= 0.005)::int diff
       FROM payments WHERE tenant_id=$1`, [T],
    );
    R[`RECONCILIAÇÃO PAYMENTS: ${payAgg.n} linhas — 0 divergência amount vs driver+fee`] = Number(payAgg.n) > 0 && Number(payAgg.diff) === 0;

    // limpeza
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM payments WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM dynamic_fare_tenant_config WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM geofences WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM motoristas WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM service_categories WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
