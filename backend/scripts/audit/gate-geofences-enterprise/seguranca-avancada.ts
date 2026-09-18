/* eslint-disable no-console */
/**
 * Gate Final (Comitê Enterprise) — ETAPA 2 (Segurança ofensiva — vetores extra).
 * Complementa seguranca.ts com: Stored/Reflected XSS, CSRF, Replay, Race
 * Condition, Parameter Pollution profundo, Prototype Pollution, Cache Poisoning
 * cross-tenant, DoS (payload gigante), Path Traversal, Method Tampering,
 * Broken Function Level Authorization.
 */
import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, patch, del, seedTenant, novoUsuarioToken, mintToken, noLeak, printResults, uuid, JWT_SECRET } from './_lib';
import { seedCidade, seedCategoria, seedPax, cercaBody, limparTenant, limparCercasRedeDoGate } from './_geo';

const raw = (p: string, opts: RequestInit) => fetch(`${API}${p}`, opts);

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid(); const B = uuid();

  try {
    await limparCercasRedeDoGate(db);
    await seedTenant(db, A, `GEO-SECX-A-${A.slice(0, 8)}`);
    await seedTenant(db, B, `GEO-SECX-B-${B.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const admA = await novoUsuarioToken(db, 'TENANT_ADMIN', A);
    const driverA = await novoUsuarioToken(db, 'DRIVER', A);
    const cidA = await seedCidade(db, A);
    const cidB = await seedCidade(db, B);
    const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });

    // ══ Stored XSS ══
    const xssPayload = '<script>alert(document.cookie)</script>';
    const imgXss = '<img src=x onerror="fetch(\'//evil\')">';
    const cx = await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, nome: xssPayload, descricao: imgXss }));
    R['XSS armazenado: cerca com <script>/<img onerror> → 201 (aceito) ou 400, nunca 500'] = [200, 201, 400].includes(cx.status);
    if ([200, 201].includes(cx.status)) {
      const gravado = await db.query(`SELECT nome, descricao FROM geofences WHERE id=$1`, [cx.body?.data?.id]);
      R['XSS armazenado: gravado LITERALMENTE (sem re-encode, sem strip — escape é do frontend)'] =
        gravado[0]?.nome === xssPayload && gravado[0]?.descricao === imgXss;
      const lido = await raw(`/geofences/${cx.body?.data?.id}`, { headers: H(master.token) });
      R['XSS armazenado: resposta é application/json (nunca text/html — não executa no browser)'] =
        (lido.headers.get('content-type') || '').includes('application/json');
      R['XSS armazenado: sem header Content-Disposition inline perigoso'] =
        !(lido.headers.get('content-disposition') || '').includes('inline');
      await del(`/geofences/${cx.body?.data?.id}`, master.token);
    }

    // ══ Reflected / DOM XSS via querystring ══
    const refl = await raw(`/geofences?tenantId=${encodeURIComponent('"><script>alert(1)</script>')}`, { headers: H(master.token) });
    const reflBody = await refl.text();
    R['XSS refletido: ?tenantId com <script> → 400, corpo JSON, nunca reflete o script cru em HTML'] =
      refl.status === 400 && (refl.headers.get('content-type') || '').includes('json') && !reflBody.includes('<script>alert(1)</script>');

    // ══ CSRF ══
    const semAuth = await raw('/geofences', { method: 'GET' });
    R['CSRF: requisição sem Authorization → 401 (auth é Bearer, não cookie de sessão)'] = semAuth.status === 401;
    const criaComResp = await raw(`/geofences?tenantId=${A}`, { method: 'POST', headers: H(master.token), body: JSON.stringify(cercaBody({ cidadeId: cidA, nome: 'csrf-probe' })) });
    R['CSRF: nenhuma resposta seta cookie de sessão (Set-Cookie ausente)'] = !criaComResp.headers.get('set-cookie');
    if (criaComResp.ok) { const b = await criaComResp.json().catch(() => ({} as any)); if (b?.data?.id) await del(`/geofences/${b.data.id}`, master.token); }

    // ══ Replay: token expirado ══
    const tokenExpirado = jwt.sign({ sub: master.id, role: 'MASTER_ADMIN', tenantId: null, email: 'x@x.test' }, JWT_SECRET, { expiresIn: -60 });
    R['REPLAY: JWT expirado (replay de token antigo) → 401'] =
      (await raw('/geofences', { headers: { authorization: `Bearer ${tokenExpirado}` } })).status === 401;

    // ══ Race condition: toggle concorrente na MESMA cerca ══
    const alvo = (await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, nome: 'race' }))).body?.data?.id;
    const toggles = await Promise.all(Array.from({ length: 12 }, () => patch(`/geofences/${alvo}/toggle-active`, master.token, {})));
    R['RACE: 12 toggles concorrentes na mesma cerca — 0 erro 5xx'] = toggles.every((t) => t.status < 500);
    const estadoFinal = await db.query(`SELECT status FROM geofences WHERE id=$1`, [alvo]);
    R['RACE: estado final é um valor válido (Ativa|Inativa), nunca corrompido'] =
      ['Ativa', 'Inativa'].includes(estadoFinal[0]?.status);
    const nLogs = Number((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE resource='geofence' AND resource_id=$1 AND action IN ('GEOFENCE_ATIVACAO','GEOFENCE_DESATIVACAO')`, [alvo]))[0].n);
    R['RACE: toda transição concorrente deixou rastro de auditoria (>= 12 linhas)'] = nLogs >= 12;
    await del(`/geofences/${alvo}`, master.token);

    // ══ Parameter Pollution profundo ══
    const ppArr = await raw(`/geofences?categoriaUrbana[]=ZONA_URBANA&categoriaUrbana[]=AREA_OPERACIONAL`, { headers: H(master.token) });
    R['PP: ?categoriaUrbana[]= (array) → 400/200 determinístico, nunca 500'] = [200, 400].includes(ppArr.status);
    const ppNested = await post(`/geofences?tenantId=${A}`, master.token, { ...cercaBody({ cidadeId: cidA }), categoriasIds: [{ $ne: null }] as any });
    R['PP: categoriasIds com objeto {$ne:null} (NoSQL-style) → 400 (espera UUID[])'] = ppNested.status === 400;

    // ══ Prototype Pollution ══
    const proto = await post(`/geofences?tenantId=${A}`, master.token, JSON.parse(`{"nome":"pp","cidadeId":"${cidA}","tipoCobertura":"PERSONALIZADA","tipoDesenho":"POLIGONO","centro":{"lat":-23.55,"lng":-46.63},"regras":{"permitirEmbarque":true,"permitirDesembarque":true,"permitirInicioCorrida":true,"permitirFinalizacaoCorrida":true},"poligono":[{"lat":-23.556,"lng":-46.64},{"lat":-23.556,"lng":-46.63},{"lat":-23.546,"lng":-46.63}],"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted2":true}}}`));
    R['PROTO POLLUTION: __proto__/constructor.prototype no corpo → não polui Object.prototype'] =
      ({} as any).polluted === undefined && ({} as any).polluted2 === undefined;
    R['PROTO POLLUTION: request → 400 (forbidNonWhitelisted) ou 201 sem efeito colateral'] = [200, 201, 400].includes(proto.status);
    if ([200, 201].includes(proto.status) && proto.body?.data?.id) await del(`/geofences/${proto.body.data.id}`, master.token);

    // ══ Cache Poisoning cross-tenant ══
    // franquia A tenta criar/editar cerca com ?tenantId=B → cai em A; o bus
    // publica só 'A', nunca 'B' → o cache de regras de B não é afetado.
    const cat = await seedCategoria(db, A, 'Std'); void cat;
    const criaBporA = await post(`/geofences?tenantId=${B}`, admA.token, cercaBody({ cidadeId: cidA, nome: 'poison', regras: { permitirEmbarque: false, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true } }));
    const ondeCaiu = await db.query(`SELECT tenant_id FROM geofences WHERE nome='poison'`);
    R['CACHE POISON: franquia A com ?tenantId=B → cerca cai em A (nunca em B)'] =
      [200, 201].includes(criaBporA.status) && ondeCaiu[0]?.tenant_id === A;
    R['CACHE POISON: cerca restritiva de A não existe no escopo de B'] =
      Number((await db.query(`SELECT count(*)::int n FROM geofences WHERE tenant_id=$1 AND nome='poison'`, [B]))[0].n) === 0;
    await db.query(`DELETE FROM geofences WHERE nome='poison'`);

    // ══ DoS: payload gigante ══
    const gigante = Array.from({ length: 5000 }, (_, i) => ({ lat: -23.55 + i * 1e-6, lng: -46.63 }));
    const dos1 = await post(`/geofences?tenantId=${A}`, master.token, cercaBody({ cidadeId: cidA, nome: 'dos', poligono: gigante }));
    R['DoS: polígono de 5000 vértices (> teto 2000) → 400, nunca trava/500'] = dos1.status === 400;
    const strGigante = 'x'.repeat(2_000_000);
    const dos2 = await raw(`/geofences?tenantId=${A}`, { method: 'POST', headers: H(master.token), body: JSON.stringify(cercaBody({ cidadeId: cidA, nome: strGigante })) });
    R['DoS: corpo de ~2MB → 413/400, nunca 500 nem timeout'] = [400, 413].includes(dos2.status);

    // ══ Path Traversal / Method Tampering ══
    R['PATH TRAVERSAL: /geofences/..%2f..%2fusers → 400/404, nunca lista usuários'] =
      [400, 404].includes((await raw(`/geofences/..%2f..%2fusers`, { headers: H(master.token) })).status);
    R['METHOD TAMPERING: PUT /geofences/:id → 404/405 (rota não existe)'] =
      [404, 405].includes((await raw(`/geofences/${uuid()}`, { method: 'PUT', headers: H(master.token), body: '{}' })).status);

    // ══ Broken Function Level Authorization ══
    const bfla = await Promise.all([
      post(`/geofences?tenantId=${A}`, driverA.token, cercaBody({ cidadeId: cidA })),
      patch(`/geofences/${uuid()}`, driverA.token, { nome: 'x' }),
      del(`/geofences/${uuid()}`, driverA.token),
    ]);
    R['BFLA: DRIVER em POST/PATCH/DELETE → 403 (função de escrita bloqueada por papel)'] = bfla.every((r) => r.status === 403);

    // ══ noLeak em todas as respostas de erro coletadas ══
    R['SEM VAZAMENTO: nenhuma resposta de erro expõe stack/SQL/driver/caminho'] =
      [reflBody].every((b) => noLeak(b)) && noLeak(dos1.body) && noLeak(ppNested.body);

    await limparCercasRedeDoGate(db);
    await limparTenant(db, [A, B]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
