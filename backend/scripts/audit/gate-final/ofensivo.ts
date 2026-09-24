/* eslint-disable no-console */
/**
 * GATE FINAL (Zero Ressalvas) — Segurança & Risco: prova ao vivo (API +
 * PostgreSQL reais, container `techdriver_backend` reconstruído) de que as
 * duas ressalvas do Gate Security 1.0 produzem efeito operacional real:
 *
 *   Ressalva 01 — Área de Risco: bloquearCorridas impede a criação da
 *   corrida; exigirPin/exigirCodigoEmbarque travam o início da viagem até a
 *   confirmação certa; avisarMotorista/avisarPassageiro geram notificação
 *   real (linha em `notifications`).
 *
 *   Ressalva 02 — LGPD: export/anonymize só executam com a solicitação
 *   APROVADA; toda transição de status fora da máquina de estados formal
 *   (PENDENTE→EM_ANDAMENTO→APROVADO→CONCLUIDO, RECUSADO a qualquer momento
 *   antes de CONCLUIDO) é rejeitada; CONCLUIDO/RECUSADO nunca reexecutam.
 *
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-final/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as speakeasy from 'speakeasy';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const T = randomUUID();
  const admId = randomUUID();
  const eAdm = `gfin-adm-${admId.slice(0, 8)}@x.test`;
  const PW = 'GFinalOfensivo!2026';

  const login = async (email: string): Promise<string | undefined> => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const d = ((await r.json()) as any)?.data;
    if (d?.access_token) return d.access_token;
    if (!d?.tempToken) return undefined;
    const s = await (await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken }) })).json() as any;
    const secret = s?.data?.secret;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken, code }) })).json() as any;
    return f?.data?.access_token;
  };

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [T, `GFin-${T.slice(0, 8)}`, `gfin-${T.slice(0, 8)}`, `${T.slice(0, 6)}@x.test`, `GFin-${T.slice(0, 8)}`]);
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GFIN',$3,$4,'MASTER_ADMIN','ATIVO',false,now(),now())`, [admId, null, eAdm, h]);
    const tk = await login(eAdm);
    R['setup: MASTER_ADMIN loga'] = !!tk;
    if (!tk) throw new Error('sem token — abortando');

    const passId = randomUUID();
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
      VALUES ($1,$2,'GFIN Passageiro',$3,'ATIVO',now(),now())`, [passId, T, `pax-${passId.slice(0, 8)}@x.test`]);
    // TD-M16 (passageiro não pode ter 2 corridas ativas): usado só na parte de
    // exigirPin, separado do passageiro da parte de bloquearCorridas acima.
    // Precisa de user_id real vinculado (avisarPassageiro só notifica um
    // titular com login de app — mesma regra de qualquer outra notificação).
    const passId2 = randomUUID();
    const passUserId2 = randomUUID();
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GFIN Pax User',$3,$4,'PASSENGER','ATIVO',false,now(),now())`, [passUserId2, T, `paxuser2-${passId2.slice(0, 8)}@x.test`, h]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,status,created_at,updated_at)
      VALUES ($1,$2,$3,'GFIN Passageiro 2',$4,'ATIVO',now(),now())`, [passId2, T, passUserId2, `pax2-${passId2.slice(0, 8)}@x.test`]);
    const motId = randomUUID();
    const motUserId = randomUUID();
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GFIN Mot User',$3,$4,'DRIVER','ATIVO',false,now(),now())`, [motUserId, T, `motuser-${motId.slice(0, 8)}@x.test`, h]);
    await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,status,rating,created_at,updated_at)
      VALUES ($1,$2,$3,'GFIN Motorista',$4,'ATIVO',4.8,now(),now())`, [motId, T, motUserId, `mot-${motId.slice(0, 8)}@x.test`]);
    const veicId = randomUUID();
    const placa = `GF${veicId.slice(0, 5).toUpperCase()}`;
    await db.query(`INSERT INTO veiculos (id,tenant_id,motorista_id,marca,modelo,placa,ano,cor,status,created_at,updated_at)
      VALUES ($1,$2,$3,'Fiat','Argo',$4,2022,'Prata','ATIVO',now(),now())`, [veicId, T, motId, placa]);

    const criarCorrida = (lat: number, lng: number, pid: string = passId) =>
      post(`/corridas`, tk, {
        tenantId: T, passageiroId: pid, origemEndereco: 'Origem', destinoEndereco: 'Destino',
        origemLat: lat, origemLng: lng, destinoLat: lat + 0.05, destinoLng: lng + 0.05, pagamentoMetodo: 'DINHEIRO',
      });

    // ══════════════════ RESSALVA 01 — Área de Risco ══════════════════
    const LAT = -22.111, LNG = -47.222;

    const areaBloqueio = await post(`/security/${T}/risk-areas`, tk, {
      nome: 'GFin Zona Bloqueio', nivel: 'CRITICO', centroLat: LAT, centroLng: LNG, raioMetros: 1500,
      acoes: { bloquearCorridas: true },
    });
    R['setup: área com bloquearCorridas criada'] = areaBloqueio.status === 201;

    const bloqueada = await criarCorrida(LAT, LNG);
    R['ÁREA DE RISCO: bloquearCorridas impede a criação da corrida (409)'] = bloqueada.status === 409;

    const foraDaArea = await criarCorrida(-23.55, -46.63); // São Paulo, longe do raio de 1.5km
    R['ÁREA DE RISCO: fora do raio, corrida é criada normalmente (200/201)'] = foraDaArea.status === 201;

    // remove a área de bloqueio antes de testar PIN/código no mesmo ponto —
    // senão toda nova corrida ali continuaria 409 (bloqueada).
    await fetch(`${API}/security/risk-areas/${areaBloqueio.body?.data?.id}`, { method: 'DELETE', headers: H(tk) }).catch(() => null);

    const areaPin = await post(`/security/${T}/risk-areas`, tk, {
      nome: 'GFin Zona Pin', nivel: 'ALTO', centroLat: LAT, centroLng: LNG, raioMetros: 1500,
      acoes: { exigirPin: true, avisarMotorista: true, avisarPassageiro: true },
    });
    R['setup: área com exigirPin+avisos criada'] = areaPin.status === 201;

    const corridaPin = await criarCorrida(LAT, LNG, passId2);
    const cid = corridaPin.body?.data?.id;
    R['ÁREA DE RISCO: exigirPin gera corrida com exigePinEmbarque=true e pinEmbarque de 4 dígitos'] =
      corridaPin.status === 201 && corridaPin.body?.data?.exigePinEmbarque === true && /^\d{4}$/.test(corridaPin.body?.data?.pinEmbarque ?? '');

    // avança o ciclo de vida até MOTORISTA_CHEGOU pra poder testar iniciar()
    const aceite = await patch(`/corridas/${cid}/aceitar`, tk, { motoristaId: motId, veiculoId: veicId });
    R['setup: corrida aceita'] = aceite.status === 200;
    await patch(`/corridas/${cid}/status`, tk, { status: 'MOTORISTA_A_CAMINHO' });
    const chegou = await patch(`/corridas/${cid}/status`, tk, { status: 'MOTORISTA_CHEGOU' });
    R['setup: corrida chegou ao local'] = chegou.status === 200;

    const semPin = await patch(`/corridas/${cid}/iniciar`, tk, {});
    R['ÁREA DE RISCO: iniciar SEM pin → 400, corrida não inicia'] = semPin.status === 400;

    const pinErrado = await patch(`/corridas/${cid}/iniciar`, tk, { pin: '0000' });
    R['ÁREA DE RISCO: iniciar com pin ERRADO → 400'] = pinErrado.status === 400;

    const pinCerto = await patch(`/corridas/${cid}/iniciar`, tk, { pin: corridaPin.body?.data?.pinEmbarque });
    R['ÁREA DE RISCO: iniciar com pin CERTO → corrida inicia (EM_ANDAMENTO)'] = pinCerto.status === 200 && pinCerto.body?.data?.status === 'EM_ANDAMENTO';

    // avisarMotorista/avisarPassageiro — checa a notificação real gravada
    // (avisarPassageiro dispara na criação; avisarMotorista dispara no aceite).
    await new Promise((resolve) => setTimeout(resolve, 300)); // ambos disparam em background (void)
    const notifsRisco = await db.query(`SELECT reference_type FROM notifications WHERE reference_type = 'risk_area_alert' AND reference_id = $1`, [cid]);
    R['ÁREA DE RISCO: avisarMotorista/avisarPassageiro geraram notificação real (risk_area_alert)'] = notifsRisco.length >= 2;

    // ══════════════════ RESSALVA 02 — LGPD máquina de estados ══════════════════
    const reqR = await post(`/lgpd/requests`, tk, { userId: admId, tenantId: null, requestType: 'ACESSO' });
    const reqId = reqR.body?.data?.id;
    R['setup: solicitação LGPD criada (PENDENTE)'] = reqR.status === 201 && reqR.body?.data?.status === 'PENDENTE';

    const exportPendente = await post(`/lgpd/requests/${reqId}/export`, tk);
    R['LGPD: export sobre PENDENTE (ainda não aprovada) → 409'] = exportPendente.status === 409;

    const pulaEtapa = await patch(`/lgpd/requests/${reqId}`, tk, { status: 'APROVADO' });
    R['LGPD: transição PENDENTE→APROVADO direto (pulando EM_ANDAMENTO) → 409'] = pulaEtapa.status === 409;

    const iniciar = await patch(`/lgpd/requests/${reqId}`, tk, { status: 'EM_ANDAMENTO' });
    R['LGPD: PENDENTE→EM_ANDAMENTO (transição válida) → 200'] = iniciar.status === 200;

    const exportEmAndamento = await post(`/lgpd/requests/${reqId}/export`, tk);
    R['LGPD: export sobre EM_ANDAMENTO (ainda não aprovada) → 409'] = exportEmAndamento.status === 409;

    const aprovar = await patch(`/lgpd/requests/${reqId}`, tk, { status: 'APROVADO' });
    R['LGPD: EM_ANDAMENTO→APROVADO (transição válida) → 200'] = aprovar.status === 200;

    const exportOk = await post(`/lgpd/requests/${reqId}/export`, tk);
    R['LGPD: export sobre APROVADO → 200, conclui a solicitação'] = exportOk.status === 200 || exportOk.status === 201;

    const statusFinal = await get(`/lgpd/requests`, tk);
    const reqFinal = (statusFinal.body?.data ?? []).find((r: any) => r.id === reqId);
    R['LGPD: solicitação foi automaticamente marcada CONCLUIDO após o export'] = reqFinal?.status === 'CONCLUIDO';

    const reexportar = await post(`/lgpd/requests/${reqId}/export`, tk);
    R['LGPD: reexecutar export sobre CONCLUIDO → 409 (reprocessamento bloqueado)'] = reexportar.status === 409;

    const reprovar = await patch(`/lgpd/requests/${reqId}`, tk, { status: 'RECUSADO' });
    R['LGPD: CONCLUIDO→RECUSADO (terminal, nenhuma saída) → 409'] = reprovar.status === 409;
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

function printResults(R: Record<string, boolean>) {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
