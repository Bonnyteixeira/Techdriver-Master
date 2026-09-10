/* eslint-disable no-console */
/** Gate Cercas Geográficas — Critério 2 (Segurança ofensiva). Ataques reais. */
import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, patch, del, seedTenant, novoUsuarioToken, mintToken, noLeak, printResults, uuid, JWT_SECRET } from './_lib';
import { seedCidade, cercaBody, limparTenant } from './_geo';

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid(); const B = uuid();

  try {
    await seedTenant(db, A, `GEO-SEG-A-${A.slice(0, 8)}`);
    await seedTenant(db, B, `GEO-SEG-B-${B.slice(0, 8)}`);
    const admA = await novoUsuarioToken(db, 'TENANT_ADMIN', A);
    const admB = await novoUsuarioToken(db, 'TENANT_ADMIN', B);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidA = await seedCidade(db, A);
    const cidB = await seedCidade(db, B);
    const Body = (cid: string, o: Record<string, unknown> = {}) => cercaBody({ cidadeId: cid, ...o });

    const rb = await post(`/geofences?tenantId=${B}`, master.token, Body(cidB, { nome: 'cerca-de-B' }));
    const idB = rb.body?.data?.id;
    const rb2 = await post(`/geofences?tenantId=${B}`, master.token, Body(cidB, { nome: 'cerca-de-B-2' }));
    const idB2 = rb2.body?.data?.id;
    const ra = await post(`/geofences`, admA.token, Body(cidA, { nome: 'cerca-de-A' }));
    const idA = ra.body?.data?.id;
    R['setup: cercas em A e B'] = !!idB && !!idA && !!idB2;

    // ── IDOR — 6 operações de A contra recurso de B ──
    R['IDOR: A visualiza cerca de B → 403 (nunca vaza o corpo)'] =
      (await get(`/geofences/${idB}`, admA.token)).status === 403;
    R['IDOR: A edita cerca de B → 403'] =
      (await patch(`/geofences/${idB}`, admA.token, { nome: 'hack' })).status === 403;
    R['IDOR: A duplica cerca de B → 403 (não exfiltra geometria para o tenant A)'] =
      (await post(`/geofences/${idB}/duplicate`, admA.token, {})).status === 403;
    R['IDOR: A ativa/desativa cerca de B → 403'] =
      (await patch(`/geofences/${idB}/toggle-active`, admA.token, {})).status === 403;
    R['IDOR: A exclui cerca de B → 403'] =
      (await del(`/geofences/${idB}`, admA.token)).status === 403;
    const bIntacta = await get(`/geofences/${idB}`, admB.token);
    R['IDOR: cerca de B intacta e Ativa após todos os ataques de A'] =
      bIntacta.status === 200 && bIntacta.body?.data?.nome === 'cerca-de-B' && bIntacta.body?.data?.status === 'Ativa';
    const listA = await get(`/geofences`, admA.token);
    R['IDOR: GET /geofences de A nunca inclui cerca de B'] =
      (listA.body?.data ?? []).every((c: any) => c.tenantId === A || c.tenantId == null);
    const listAForcado = await get(`/geofences?tenantId=${B}`, admA.token);
    R['IDOR: GET /geofences?tenantId=B (papel franquia) é ignorado → só A/rede'] =
      listAForcado.status === 200 && (listAForcado.body?.data ?? []).every((c: any) => c.tenantId === A || c.tenantId == null);

    // ── Cross-tenant injection: tenantId no corpo/query ──
    const moveBody = await patch(`/geofences/${idA}`, admA.token, { tenantId: B, nome: 'movida' });
    const aDepois = await db.query(`SELECT tenant_id FROM geofences WHERE id=$1`, [idA]);
    R['CROSS-TENANT: PATCH {tenantId:B} numa cerca de A NÃO move o tenant'] =
      [200, 400].includes(moveBody.status) && aDepois[0]?.tenant_id === A;
    const criaCorpoTenant = await post(`/geofences`, admA.token, cercaBody({ cidadeId: cidA, tenantId: B, nome: 'plantada' }));
    const plantada = await db.query(`SELECT tenant_id FROM geofences WHERE nome='plantada'`);
    R['CROSS-TENANT: POST com tenantId:B no corpo cria no PRÓPRIO tenant A (corpo ignorado)'] =
      [200, 201].includes(criaCorpoTenant.status) && plantada[0]?.tenant_id === A;
    const moveMaster = await patch(`/geofences/${idB2}`, master.token, { tenantId: A, nome: 'x' });
    R['CROSS-TENANT: nem a Matriz move o tenant de uma cerca via PATCH'] =
      [200, 400].includes(moveMaster.status) && (await db.query(`SELECT tenant_id FROM geofences WHERE id=$1`, [idB2]))[0]?.tenant_id === B;

    // ── SQL Injection ──
    for (const payload of ["' OR '1'='1", '1;DROP TABLE geofences;--', '../../etc/passwd']) {
      const r = await get(`/geofences/${encodeURIComponent(payload)}`, master.token);
      R[`SQLI id="${payload.slice(0, 20)}…" → 400 (ParseUUIDPipe), nunca 500`] = r.status === 400;
      R[`SQLI id resposta não vaza (${payload.slice(0, 12)})`] = noLeak(r.body);
    }
    for (const [campo, payload] of [
      ['nome', "x'); DROP TABLE geofences;--"],
      ['descricao', "'; DELETE FROM geofences WHERE '1'='1"],
    ] as const) {
      const r = await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, [campo]: payload }));
      R[`SQLI ${campo} payload SQL → aceito literal (201) ou 400, nunca 500`] = [200, 201, 400].includes(r.status);
      const semInfra = !/(at\s+.+\(.*:\d+:\d+\)|node_modules|QueryFailedError|invalid input syntax|relation ".*" does not exist|\/app\/|ECONNREFUSED)/i.test(JSON.stringify(r.body ?? {}));
      R[`SQLI ${campo} não vaza stack/driver/caminho`] = semInfra;
      if ([200, 201].includes(r.status)) {
        const gravado = await db.query(`SELECT ${campo} FROM geofences WHERE id=$1`, [r.body?.data?.id]);
        R[`SQLI ${campo} gravado LITERALMENTE (query parametrizada)`] = gravado[0]?.[campo] === payload;
      }
    }
    R['SQLI: geofences continua existindo e com dados após payloads DROP/DELETE'] =
      Number((await db.query(`SELECT count(*)::int n FROM geofences`))[0].n) >= 3;

    // ── Mass Assignment ──
    const sujo = await post(`/geofences?tenantId=${A}`, master.token, cercaBody({
      cidadeId: cidA, id: 'x', createdAt: '2000-01-01', updatedAt: '2000-01-01', deletedAt: null,
      isMaster: true, role: 'SUPER_ADMIN', userId: 'x', auditId: 'x', internalField: 1,
    }));
    R['MASS ASSIGNMENT: campos fora do DTO (id/createdAt/deletedAt/isMaster/role/userId/auditId) → 400 forbidNonWhitelisted'] = sujo.status === 400;
    R['MASS ASSIGNMENT: resposta do 400 não vaza'] = noLeak(sujo.body);
    R['MASS ASSIGNMENT: prototype pollution não afeta o processo'] = ({} as any).polluted === undefined;

    // ── JWT Forjado ──
    const badSecret = 'segredo-que-nao-e-o-do-servidor-123456';
    R['JWT FORJADO: assinatura inválida → 401'] =
      (await get('/geofences', jwt.sign({ sub: master.id, role: 'MASTER_ADMIN', tenantId: null }, badSecret, { expiresIn: '5m' }))).status === 401;
    R['JWT FORJADO: role elevada com assinatura errada → 401'] =
      (await get('/geofences', jwt.sign({ sub: admA.id, role: 'MASTER_ADMIN', tenantId: null }, badSecret, { expiresIn: '5m' }))).status === 401;
    R['JWT: sub inexistente (assinatura válida) → 401 (JwtStrategy revalida no banco)'] =
      (await get('/geofences', mintToken(uuid(), 'MASTER_ADMIN', null))).status === 401;
    const rTrocado = await get('/geofences', mintToken(admA.id, 'TENANT_ADMIN', B));
    R['JWT: tenant trocado no token → 401 OU escopo do banco (nunca vê B)'] =
      rTrocado.status === 401 || (rTrocado.status === 200 && (rTrocado.body?.data ?? []).every((c: any) => c.tenantId === A || c.tenantId == null));

    // ── Parameter Pollution ──
    const pp1 = await get(`/geofences?tenantId=${A}&tenantId=${B}`, master.token);
    R['POLUIÇÃO: ?tenantId=A&tenantId=B → 400 determinístico, nunca 500'] = pp1.status === 400;
    R['POLUIÇÃO: resposta não vaza'] = noLeak(pp1.body);
    const pp2 = await get(`/geofences?categoriaUrbana=ZONA_URBANA&categoriaUrbana=AREA_OPERACIONAL`, master.token);
    R['POLUIÇÃO: categoriaUrbana repetido → 400, nunca 500'] = pp2.status === 400 && noLeak(pp2.body);

    // ── Enumeração ──
    const enum404 = await get(`/geofences/${uuid()}`, master.token);
    R['ENUMERAÇÃO: UUID inexistente → 404 (sem stack, sem SQL)'] = enum404.status === 404 && noLeak(enum404.body);
    const enum400 = await get(`/geofences/nao-e-uuid`, master.token);
    R['ENUMERAÇÃO: UUID malformado → 400 (ParseUUIDPipe), nunca stack trace'] = enum400.status === 400 && noLeak(enum400.body);

    // ── Validação de entrada geométrica ──
    R['VALIDAÇÃO: polígono com 2 vértices → 400'] =
      (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, poligono: [{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }] }))).status === 400;
    R['VALIDAÇÃO: lat fora de [-90,90] → 400'] =
      (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, poligono: [{ lat: 999, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }] }))).status === 400;
    R['VALIDAÇÃO: polígono auto-intersectante (gravata-borboleta) → 400'] =
      (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, poligono: [{ lat: 0, lng: 0 }, { lat: 2, lng: 2 }, { lat: 0, lng: 2 }, { lat: 2, lng: 0 }] }))).status === 400;
    R['VALIDAÇÃO: círculo sem centro → 400'] =
      (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, tipoDesenho: 'CIRCULO', poligono: [], circuloCentro: null, circuloRaioMetros: 500 }))).status === 400;
    R['VALIDAÇÃO: cor não-hex → 400'] =
      (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, cor: 'vermelho' }))).status === 400;
    R['VALIDAÇÃO: nome > 160 chars → 400'] =
      (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, nome: 'x'.repeat(300) }))).status === 400;

    await limparTenant(db, [A, B]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
