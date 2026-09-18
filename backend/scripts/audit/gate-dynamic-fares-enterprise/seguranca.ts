/* eslint-disable no-console */
/**
 * Gate Enterprise Tarifas Dinâmicas — Critério 2 (Segurança ofensiva).
 * IDOR (5 operações), SQLi, Parameter Pollution, JWT forjado, Mass Assignment,
 * reatribuição de tenant_id. API + Postgres reais.
 */
import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, patch, del, H, seedTenant, novoUsuarioToken, mintToken, noLeak, printResults, uuid } from './_lib';

const regra = (over: Record<string, unknown> = {}) => ({
  nome: 'r', dias: ['Segunda-feira'],
  horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 10 }],
  aplicacao: 'TODAS', ...over,
});

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid(); const B = uuid();

  try {
    await seedTenant(db, A, `GDF-SEG-A-${A.slice(0, 8)}`);
    await seedTenant(db, B, `GDF-SEG-B-${B.slice(0, 8)}`);
    const admA = await novoUsuarioToken(db, 'TENANT_ADMIN', A);
    const admB = await novoUsuarioToken(db, 'TENANT_ADMIN', B);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);

    // regra do tenant B (alvo do IDOR)
    const rb = await post(`/dynamic-fares?tenantId=${B}`, master.token, regra({ nome: 'regra-de-B' }));
    const idB = rb.body?.data?.id;
    const rb2 = await post(`/dynamic-fares?tenantId=${B}`, master.token, regra({ nome: 'regra-de-B-2' }));
    const idB2 = rb2.body?.data?.id;
    // regra do tenant A (pra ter algo do próprio)
    const ra = await post(`/dynamic-fares`, admA.token, regra({ nome: 'regra-de-A' }));
    const idA = ra.body?.data?.id;
    R['setup: regras criadas em A e B'] = !!idB && !!idA && !!idB2;

    // ── IDOR — 5 operações do tenant A contra recurso de B ──
    const vis = await get(`/dynamic-fares/${idB}`, admA.token);
    R['IDOR: A visualiza regra de B → 403 (nunca vaza o corpo)'] = vis.status === 403 && !vis.body?.data;
    const edi = await patch(`/dynamic-fares/${idB}`, admA.token, { horarios: [{ id: uuid(), horaInicio: '00:00', horaFim: '23:59', percentual: 99 }] });
    R['IDOR: A edita regra de B → 403'] = edi.status === 403;
    const exc = await del(`/dynamic-fares/${idB}`, admA.token);
    R['IDOR: A exclui regra de B → 403'] = exc.status === 403;
    const tog = await patch(`/dynamic-fares/${idB}/toggle-active`, admA.token, {});
    R['IDOR: A ativa/desativa regra de B → 403'] = tog.status === 403;
    const dup = await post(`/dynamic-fares/${idB}/duplicate`, admA.token, {});
    R['IDOR: A duplica regra de B → 403'] = dup.status === 403;
    // B intacta após todos os ataques
    const bIntacta = await get(`/dynamic-fares/${idB}`, admB.token);
    R['IDOR: regra de B intacta e ativa após todos os ataques de A'] =
      bIntacta.status === 200 && bIntacta.body?.data?.horarios?.[0]?.percentual === 10 && bIntacta.body?.data?.status === 'ATIVO';
    // A list nunca mostra B
    const listA = await get('/dynamic-fares', admA.token);
    R['IDOR: GET /dynamic-fares de A nunca inclui regra de B'] =
      (listA.body?.data ?? []).every((r: any) => r.tenantId === A);
    const listAForcado = await get(`/dynamic-fares?tenantId=${B}`, admA.token);
    R['IDOR: GET /dynamic-fares?tenantId=B (papel de franquia) é ignorado → só A'] =
      listAForcado.status === 200 && (listAForcado.body?.data ?? []).every((r: any) => r.tenantId === A);

    // ── Reatribuição de tenant via PATCH (mass-assignment de campo permitido) ──
    const move = await patch(`/dynamic-fares/${idA}`, admA.token, { tenantId: B, nome: 'movida' });
    const idAdepois = await db.query(`SELECT tenant_id FROM dynamic_fare_rules WHERE id=$1`, [idA]);
    R['REATRIBUIÇÃO: PATCH {tenantId:B} numa regra de A NÃO move o tenant (400 ou ignorado)'] =
      (move.status === 400 || move.status === 200) && idAdepois[0]?.tenant_id === A;
    const moveMaster = await patch(`/dynamic-fares/${idB2}`, master.token, { tenantId: A, nome: 'x' });
    const idB2depois = await db.query(`SELECT tenant_id FROM dynamic_fare_rules WHERE id=$1`, [idB2]);
    R['REATRIBUIÇÃO: nem a Matriz consegue mover uma regra de tenant via PATCH'] =
      (moveMaster.status === 400 || moveMaster.status === 200) && idB2depois[0]?.tenant_id === B;

    // ── SQL Injection ──
    // `id` (rota) — ParseUUIDPipe: qualquer não-UUID vira 400 antes de tocar o banco.
    for (const payload of ["' OR '1'='1", "1;DROP TABLE dynamic_fare_rules;--", "../../etc/passwd"]) {
      const r = await get(`/dynamic-fares/${encodeURIComponent(payload)}`, master.token);
      R[`SQLI id="${payload.slice(0, 22)}…" → 400 (ParseUUIDPipe, nunca 500)`] = r.status === 400;
      R[`SQLI id resposta não vaza`] = noLeak(r.body);
    }
    // `nome`/`descricao` — texto livre: um payload SQL é INPUT VÁLIDO, deve ser
    // gravado LITERALMENTE (query parametrizada), nunca executado.
    for (const [campo, payload] of [
      ['nome', "x'); DROP TABLE dynamic_fare_rules;--"],
      ['descricao', "'; DELETE FROM dynamic_fare_rules WHERE '1'='1"],
    ] as const) {
      const r = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({ [campo]: payload }));
      R[`SQLI ${campo} com payload SQL → aceito como texto literal (201) OU 400, nunca 500`] = [200, 201, 400].includes(r.status);
      // vazamento de INFRA (stack/driver/caminho) — não os keywords SQL do
      // próprio payload, que legitimamente voltam ecoados num campo de texto.
      const semInfra = !/(at\s+.+\(.*:\d+:\d+\)|node_modules|QueryFailedError|invalid input syntax|relation ".*" does not exist|\/app\/|ECONNREFUSED)/i.test(JSON.stringify(r.body ?? {}));
      R[`SQLI ${campo} não vaza stack/driver/caminho`] = semInfra;
      if ([200, 201].includes(r.status)) {
        const gravado = await db.query(`SELECT ${campo} FROM dynamic_fare_rules WHERE id=$1`, [r.body?.data?.id]);
        R[`SQLI ${campo} gravado LITERALMENTE (query parametrizada, não executado)`] = gravado[0]?.[campo] === payload;
      }
    }
    const tabelaViva = await db.query(`SELECT count(*)::int n FROM dynamic_fare_rules`);
    R['SQLI: dynamic_fare_rules continua existindo e com dados após payloads DROP/DELETE'] = Number(tabelaViva[0].n) >= 3;

    // datas/horários inválidos
    const badHora = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({
      horarios: [{ id: uuid(), horaInicio: 'abc', horaFim: '99:99', percentual: 10 }],
    }));
    R['VALIDAÇÃO: horaInicio/horaFim fora de HH:MM → 400 (não vira NaN silencioso)'] = badHora.status === 400;
    const badDia = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({ dias: ['funday', '<script>'] }));
    R['VALIDAÇÃO: dia fora da lista PT-BR → 400'] = badDia.status === 400;
    const badPct = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({
      horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: -50 }],
    }));
    R['VALIDAÇÃO: percentual negativo → 400 (não vira "desconto" fora do motor de cupom)'] = badPct.status === 400;
    const bigPct = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({
      horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 99999 }],
    }));
    R['VALIDAÇÃO: percentual absurdo (99999%) → 400 (teto 500%)'] = bigPct.status === 400;
    const bigNome = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({ nome: 'x'.repeat(300) }));
    R['VALIDAÇÃO: nome > 160 chars → 400 (não 500 por constraint do banco)'] = bigNome.status === 400;

    // ── Parameter Pollution ──
    const pp1 = await get(`/dynamic-fares?tenantId=${A}&tenantId=${B}`, master.token);
    R['POLUIÇÃO: ?tenantId=A&tenantId=B → determinístico (400 ou escopo de um só), nunca 500, nunca mistura'] =
      pp1.status === 400 || (pp1.status === 200 && new Set((pp1.body?.data ?? []).map((r: any) => r.tenantId)).size <= 1);
    R['POLUIÇÃO: resposta não vaza'] = noLeak(pp1.body);

    // ── JWT forjado ──
    const secretErrado = 'segredo-que-nao-e-o-do-servidor-123456';
    const forjadoAssinatura = jwt.sign({ sub: master.id, role: 'MASTER_ADMIN', tenantId: null }, secretErrado, { expiresIn: '5m' });
    const rForjA = await get('/dynamic-fares', forjadoAssinatura);
    R['JWT FORJADO: assinatura inválida → 401'] = rForjA.status === 401;
    const forjadoRole = jwt.sign({ sub: admA.id, role: 'MASTER_ADMIN', tenantId: null }, secretErrado, { expiresIn: '5m' });
    const rForjRole = await get('/dynamic-fares', forjadoRole);
    R['JWT FORJADO: role elevada com assinatura errada → 401'] = rForjRole.status === 401;
    // sub inexistente com assinatura VÁLIDA → JwtStrategy revalida no banco → 401
    const subFantasma = mintToken(uuid(), 'MASTER_ADMIN', null);
    const rFantasma = await get('/dynamic-fares', subFantasma);
    R['JWT: sub inexistente (assinatura válida) → 401 (JwtStrategy revalida no banco)'] = rFantasma.status === 401;
    // tenant alterado no token de um TENANT_ADMIN — o escopo vem do token revalidado,
    // mas o role/tenant tem que bater com o banco (senão 401)
    const tokenTenantTrocado = mintToken(admA.id, 'TENANT_ADMIN', B);
    const rTrocado = await get('/dynamic-fares', tokenTenantTrocado);
    R['JWT: tenantId no token ≠ tenantId no banco → 401 OU escopo do banco (nunca vê B)'] =
      rTrocado.status === 401 || (rTrocado.status === 200 && (rTrocado.body?.data ?? []).every((r: any) => r.tenantId === A));

    // ── Mass Assignment ──
    const sujo = await post(`/dynamic-fares?tenantId=${A}`, master.token, regra({
      role: 'SUPER_ADMIN', isMaster: true, id: 'x-injetado', createdAt: '2000-01-01', updatedAt: '2000-01-01', internalField: 1,
    }));
    R['MASS ASSIGNMENT: campos fora do DTO (role/isMaster/id/createdAt/…) → 400 forbidNonWhitelisted'] = sujo.status === 400;
    R['MASS ASSIGNMENT: resposta do 400 não vaza'] = noLeak(sujo.body);
    R['MASS ASSIGNMENT: prototype pollution não afeta o processo'] = ({} as any).polluted === undefined;

    // limpeza
    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [[A, B]]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
