/* eslint-disable no-console */
/**
 * Gate Cercas Geográficas — Critério 8 (Central de Inteligência Urbana).
 * categoriaUrbana / tipoAreaOperacional / multiplicadorTarifa /
 * prioridadeDistribuicao + notifyUrbanChange → WebSocket `urban.updated`.
 * O socket é REAL (socket.io autenticado por JWT).
 */
import 'reflect-metadata';
import { io, Socket } from 'socket.io-client';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';
import { seedCidade, criarCerca, limparTenant, AUDIT_TAG } from './_geo';

const WS_BASE = (process.env.API || 'http://localhost:3001/api/v1').replace('/api/v1', '');

function conectar(token: string): Promise<{ sock: Socket; eventos: any[] }> {
  return new Promise((resolve, reject) => {
    const eventos: any[] = [];
    // Namespace real do EventsGateway.
    const sock = io(`${WS_BASE}/events`, { auth: { token }, transports: ['websocket'], reconnection: false });
    sock.on('urban.updated', (p) => eventos.push(p));
    sock.on('connect', () => resolve({ sock, eventos }));
    sock.on('connect_error', (e) => reject(e));
    setTimeout(() => reject(new Error('timeout ws')), 8000);
  });
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();
  let sockTenant: Socket | undefined;
  let sockMaster: Socket | undefined;

  try {
    await seedTenant(db, T, `GEO-CIU-${T.slice(0, 8)}`);
    const admin = await novoUsuarioToken(db, 'TENANT_ADMIN', T);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidadeId = await seedCidade(db, T);

    let evTenant: any[] = []; let evMaster: any[] = [];
    try {
      const a = await conectar(admin.token); sockTenant = a.sock; evTenant = a.eventos;
      const b = await conectar(master.token); sockMaster = b.sock; evMaster = b.eventos;
      R['WS: sockets de tenant e master conectam (JWT real)'] = true;
    } catch (e: any) {
      R['WS: sockets conectam (JWT real)'] = false;
      console.log('  ws erro:', e?.message);
    }

    // ── criação de cerca de despacho tradicional (categoriaUrbana null) — NÃO emite ──
    await criarCerca(admin.token, null, { cidadeId, nome: 'Tradicional' });
    await espera(800);
    R['SEM EVENTO: cerca sem categoriaUrbana não emite urban.updated'] = evTenant.length === 0 && evMaster.length === 0;

    // ── ZONA_URBANA de franquia → emite pro tenant, não global ──
    const zu = await criarCerca(admin.token, null, { cidadeId, nome: 'Zona Centro', categoriaUrbana: 'ZONA_URBANA' });
    R['CRIAÇÃO: ZONA_URBANA persiste categoriaUrbana'] = zu.body?.data?.categoriaUrbana === 'ZONA_URBANA';
    await espera(800);
    R['EVENTO: criar Zona Urbana de franquia → urban.updated pro TENANT'] =
      evTenant.some((e) => e.resource === 'geofence' && e.categoriaUrbana === 'ZONA_URBANA');
    const zuId = zu.body?.data?.id;

    // ── AREA_OPERACIONAL de rede (Matriz) → emite GLOBAL ──
    const ao = await criarCerca(master.token, null, {
      cidadeId, nome: 'Área Premium Rede', categoriaUrbana: 'AREA_OPERACIONAL',
      tipoAreaOperacional: 'PREMIUM', multiplicadorTarifa: 1.75, prioridadeDistribuicao: 5,
    });
    R['CRIAÇÃO: AREA_OPERACIONAL persiste tipoAreaOperacional/multiplicadorTarifa/prioridadeDistribuicao'] =
      ao.body?.data?.tipoAreaOperacional === 'PREMIUM' && Number(ao.body?.data?.multiplicadorTarifa) === 1.75 &&
      Number(ao.body?.data?.prioridadeDistribuicao) === 5;
    await espera(800);
    R['EVENTO: criar Área Operacional de rede → urban.updated GLOBAL (master recebe)'] =
      evMaster.some((e) => e.resource === 'geofence' && e.categoriaUrbana === 'AREA_OPERACIONAL');
    const aoId = ao.body?.data?.id;

    // ── edição / toggle / duplicação / exclusão de cerca categorizada emitem ──
    const antesEdit = evTenant.length;
    await patch(`/geofences/${zuId}`, admin.token, { nome: 'Zona Centro v2' });
    await espera(800);
    R['EVENTO: editar cerca categorizada → urban.updated'] = evTenant.length > antesEdit;

    const antesTgl = evTenant.length;
    await patch(`/geofences/${zuId}/toggle-active`, admin.token, {});
    await espera(800);
    R['EVENTO: toggle de cerca categorizada → urban.updated'] = evTenant.length > antesTgl;

    const antesDup = evTenant.length;
    await post(`/geofences/${zuId}/duplicate`, admin.token, {});
    await espera(800);
    R['EVENTO: duplicar cerca categorizada → urban.updated'] = evTenant.length > antesDup;

    const antesDel = evMaster.length;
    await del(`/geofences/${aoId}`, master.token);
    await espera(800);
    R['EVENTO: excluir Área Operacional de rede → urban.updated GLOBAL'] = evMaster.length > antesDel;

    // ── GET filtrado por categoriaUrbana (abas da Central) ──
    const listZU = await (await fetch(`${API}/geofences?tenantId=${T}&categoriaUrbana=ZONA_URBANA`, { headers: { authorization: `Bearer ${master.token}` } })).json();
    R['LISTAGEM: ?categoriaUrbana=ZONA_URBANA só devolve as ZONA_URBANA'] =
      (listZU.data ?? []).length > 0 && (listZU.data ?? []).every((c: any) => c.categoriaUrbana === 'ZONA_URBANA');

    await db.query(`DELETE FROM geofences WHERE tenant_id=$1 OR (tenant_id IS NULL AND descricao=$2)`, [T, AUDIT_TAG]);
    await limparTenant(db, [T]);
  } finally {
    sockTenant?.disconnect();
    sockMaster?.disconnect();
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
