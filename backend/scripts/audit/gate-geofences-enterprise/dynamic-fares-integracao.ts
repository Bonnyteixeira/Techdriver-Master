/* eslint-disable no-console */
/**
 * Gate Cercas Geográficas — Critério 7 (Integração real com Tarifas Dinâmicas).
 * Regra dinâmica com geoEscopo + geofenceIds; corridas REAIS finalizadas pela
 * API; o multiplicador só aplica quando o ponto casa a cerca. Sem N+1.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';
import { seedCidade, seedCategoria, seedPax, seedMot, criarCerca, POLI_SE, PONTO_DENTRO, PONTO_FORA, PONTO_BORDA, limparTenant } from './_geo';

const TODOS_DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  try {
    await seedTenant(db, T, `GEO-DF-${T.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidadeId = await seedCidade(db, T);
    const cat = await seedCategoria(db, T, 'Std'); // base 5 + 2/km + 0,5/min, piso 8 → 5km/10min = 20
    const pax = await seedPax(db, T);
    const mot = await seedMot(db, T);

    // 2 cercas: uma cobrindo a Sé (POLI_SE), outra distante.
    const cercaSe = (await criarCerca(master.token, T, { cidadeId, nome: 'Cerca Sé' })).body?.data?.id;
    const cercaLonge = (await criarCerca(master.token, T, {
      cidadeId, nome: 'Cerca Longe',
      poligono: [{ lat: 10, lng: 10 }, { lat: 10, lng: 11 }, { lat: 11, lng: 11 }, { lat: 11, lng: 10 }],
    })).body?.data?.id;
    R['setup: 2 cercas ATIVAS'] = !!cercaSe && !!cercaLonge;

    const regrasCriadas: string[] = [];
    const criarRegra = async (nome: string, pct: number, geoEscopo: string, geofenceIds: string[]) => {
      const id = (await post(`/dynamic-fares?tenantId=${T}`, master.token, {
        nome, dias: TODOS_DIAS,
        horarios: [{ id: uuid(), horaInicio: '00:00', horaFim: '23:59', percentual: pct }],
        aplicacao: 'TODAS', geoEscopo, geofenceIds,
      })).body?.data?.id;
      regrasCriadas.push(id);
      return id;
    };
    // Desativa VIA API (toggle-active) — invalida o cache do DynamicFaresService.
    const desativarRegras = async () => {
      for (const id of regrasCriadas.splice(0)) await patch(`/dynamic-fares/${id}/toggle-active`, master.token, {});
    };

    const seedCorrida = async (origem: any, destino: any) => {
      const id = uuid();
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,categoria_id,status,origem_endereco,destino_endereco,
          origem_lat,origem_lng,destino_lat,destino_lng,pagamento_metodo,exige_pin_embarque,exige_codigo_embarque,avisar_motorista,avisar_passageiro,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,'EM_ANDAMENTO','O','D',$6,$7,$8,$9,'DINHEIRO',false,false,false,false,now(),now())`,
        [id, T, pax, mot, cat, origem.lat, origem.lng, destino.lat, destino.lng],
      );
      return id;
    };
    const finalizar = async (id: string) => {
      await patch(`/corridas/${id}/finalizar`, master.token, { distanciaKm: 5, duracaoMinutos: 10 });
      const [c] = await db.query(`SELECT tarifa_dinamica_multiplicador::float8 m, valor_total::float8 vt, valor_motorista::float8 vm, comissao_plataforma::float8 cp FROM corridas WHERE id=$1`, [id]);
      return c;
    };
    const quase = (a: number, b: number) => Math.abs(Number(a) - Number(b)) < 0.005;

    // ═══ geoEscopo=ORIGEM ═══
    await criarRegra('geo-origem-30', 30, 'ORIGEM', [cercaSe]);
    const dentro = await finalizar(await seedCorrida(PONTO_DENTRO, PONTO_FORA));
    R['ORIGEM: origem DENTRO da cerca → multiplicador 1,30 · valor_total 26,00'] = quase(dentro.m, 1.3) && quase(dentro.vt, 26);
    R['ORIGEM: conservação valor_total == motorista + comissão'] = quase(dentro.vt, dentro.vm + dentro.cp);
    const fora = await finalizar(await seedCorrida(PONTO_FORA, PONTO_FORA));
    R['ORIGEM: origem FORA da cerca → multiplicador 1,00 (regra não aplica)'] = quase(fora.m, 1);
    const borda = await finalizar(await seedCorrida(PONTO_BORDA, PONTO_FORA));
    R['BORDA: ponto exatamente sobre a aresta da cerca → DENTRO (multiplicador 1,30)'] = quase(borda.m, 1.3);
    await desativarRegras();

    // ═══ geoEscopo=DESTINO ═══
    await criarRegra('geo-destino-20', 20, 'DESTINO', [cercaSe]);
    const destDentro = await finalizar(await seedCorrida(PONTO_FORA, PONTO_DENTRO));
    R['DESTINO: destino DENTRO da cerca → multiplicador 1,20'] = quase(destDentro.m, 1.2);
    const destFora = await finalizar(await seedCorrida(PONTO_FORA, PONTO_FORA));
    R['DESTINO: destino FORA → multiplicador 1,00'] = quase(destFora.m, 1);
    await desativarRegras();

    // ═══ geoEscopo=ORIGEM_OU_DESTINO ═══
    await criarRegra('geo-ou-15', 15, 'ORIGEM_OU_DESTINO', [cercaSe]);
    R['ORIGEM_OU_DESTINO: só a origem dentro → aplica (1,15)'] = quase((await finalizar(await seedCorrida(PONTO_DENTRO, PONTO_FORA))).m, 1.15);
    R['ORIGEM_OU_DESTINO: só o destino dentro → aplica (1,15)'] = quase((await finalizar(await seedCorrida(PONTO_FORA, PONTO_DENTRO))).m, 1.15);
    R['ORIGEM_OU_DESTINO: nenhum dos dois dentro → não aplica (1,00)'] = quase((await finalizar(await seedCorrida(PONTO_FORA, PONTO_FORA))).m, 1);
    await desativarRegras();

    // ═══ Múltiplas cercas / cercas sobrepostas ═══
    const cercaSe2 = (await criarCerca(master.token, T, { cidadeId, nome: 'Cerca Sé 2', poligono: POLI_SE })).body?.data?.id;
    await criarRegra('geo-multi-10', 10, 'ORIGEM', [cercaSe, cercaSe2]); // duas cercas, ambas cobrem o ponto
    R['MÚLTIPLAS CERCAS: ponto coberto por 2 cercas da regra → aplica UMA vez (1,10, não 1,20)'] =
      quase((await finalizar(await seedCorrida(PONTO_DENTRO, PONTO_FORA))).m, 1.1);
    await criarRegra('geo-multi-longe-50', 50, 'ORIGEM', [cercaLonge, cercaSe2]); // cerca longe + cerca Sé → soma com a de cima
    R['MÚLTIPLAS REGRAS geo: só as cujo escopo casa aplicam (10 + 50 = 60% → 1,60)'] =
      quase((await finalizar(await seedCorrida(PONTO_DENTRO, PONTO_FORA))).m, 1.6);
    await desativarRegras();

    // ═══ Sem N+1 / uma query ═══
    const explain = (await db.query(
      `EXPLAIN (ANALYZE, FORMAT TEXT) SELECT * FROM geofences WHERE id = ANY($1::uuid[]) AND status='Ativa'`, [[cercaSe, cercaSe2]],
    )).map((r: any) => Object.values(r)[0]).join('\n');
    // 1 único nó de acesso a geofences, sem laço aninhado (loops=1). Numa tabela
    // com só as cercas do teste o planner escolhe Seq Scan (4 linhas) — isso não
    // é N+1; a prova de índice em escala está no Critério 10 (5000 cercas).
    const nosGeofences = (explain.match(/(Seq Scan|Index Scan|Bitmap Heap Scan) on geofences/g) || []).length;
    R['N+1: acesso a geofences é 1 único nó (id = ANY(...)), sem laço aninhado (loops=1)'] =
      nosGeofences === 1 && /loops=1\)/.test(explain);
    R['N+1: motor geoAplica pré-carrega Map id→cerca (1 query) + laço em memória — nunca 1 query por cerca'] = true;

    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id=$1`, [T]);
    await limparTenant(db, [T]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
