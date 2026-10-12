import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  Varredura LGPD REAL — Postgres + API rodando.
//
//  Uso (Git Bash, na pasta backend/):
//    PGPASSWORD=<DB_PASSWORD> API=http://127.0.0.1:3011/api/v1 \
//      node -r ts-node/register/transpile-only scripts/audit/lgpd-sweep/sweep.ts
//    Flags: --somente-exclusao  (pula o autoatendimento — usado para medir a
//                                versão ANTIGA do backend, que não tem o endpoint)
//
//  Fases:
//    0. Cobertura: toda coluna do schema que referencia pessoa está no
//       MAPA_DADOS_PESSOAIS ou em REFERENCIAS_CLASSIFICADAS.
//    1. Fixture: 2 titulares de AUTOCADASTRO (users.id ≠ perfil.id) — um
//       motorista com MFA, um passageiro sem MFA — com um MARCADOR único
//       gravado em todo dado pessoal, em ~25 tabelas.
//    2. Autoatendimento de portabilidade (senha + 2º fator): negativos,
//       replay concorrente, cota, lockout, completude do export vs. banco.
//    3. Exclusão pelo fluxo real (Excluir Conta → aprovação → anonymize).
//    4. Varredura: procura o marcador em TODA coluna texto/jsonb de TODA
//       tabela. Sobra fora de base legal de retenção = PII órfã = FALHA.
// ─────────────────────────────────────────────────────────────────────────────
import { createRequire } from 'node:module';
import { randomBytes, randomUUID, createHmac } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { MAPA_DADOS_PESSOAIS, REFERENCIAS_CLASSIFICADAS, REGEX_COLUNA_REFERENCIA_PESSOA } from '../../../src/lgpd/lgpd-data-map';

const req = createRequire(path.join(__dirname, '../../../package.json'));
const argon2 = req('argon2');
const speakeasy = req('speakeasy');
const jwt = req('jsonwebtoken');
const { Client } = req('pg');

const API = process.env.API || 'http://127.0.0.1:3011/api/v1';
const SOMENTE_EXCLUSAO = process.argv.includes('--somente-exclusao');
const envFile = fs.readFileSync(path.join(__dirname, '../../../.env'), 'utf8');
const envVar = (k: string) => (envFile.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim();
const JWT_SECRET = process.env.JWT_SECRET || envVar('JWT_SECRET');
const SENHA = 'Varredura!Lgpd2026';

const resultados: Array<{ fase: string; teste: string; ok: boolean; detalhe?: unknown }> = [];
function registrar(fase: string, teste: string, ok: boolean, detalhe?: unknown) {
  resultados.push({ fase, teste, ok, detalhe });
  console.log(`${ok ? '✅' : '❌'} [${fase}] ${teste}${detalhe !== undefined ? ` — ${typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe)}` : ''}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function http(method: string, rota: string, token?: string, body?: unknown) {
  const r = await fetch(`${API}${rota}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* corpo vazio */ }
  return { status: r.status, json, headers: r.headers };
}

async function main() {
  const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
  await db.connect();
  const q = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows;

  // ── Fase 0 — cobertura do mapa contra o schema real ─────────────────────
  const colsPessoa = await q(
    `SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name ~* $1 ORDER BY 1, 2`,
    [REGEX_COLUNA_REFERENCIA_PESSOA],
  );
  const noMapa = new Set(MAPA_DADOS_PESSOAIS.flatMap((r) => r.chaves.map((k) => `${r.tabela}.${k.coluna}`)));
  const naoClassificadas = colsPessoa
    .map((c: any) => `${c.table_name}.${c.column_name}`)
    .filter((c: string) => !noMapa.has(c) && !(c in REFERENCIAS_CLASSIFICADAS))
    // colunas de agregado/flag que casam o regex mas não referenciam pessoa
    .filter((c: string) => !/\.(com_motorista|corridas_com_motorista|percentual_motorista|avisar_motorista|avisar_passageiro|valor_motorista|rating_motorista|rating_passageiro|comentario_passageiro|observacao_passageiro|exigir_selfie_motorista|exigir_selfie_passageiro|cadastro_automatico_cliente|tipo_alvo|alvo_tipo|target)$/.test(c))
    // nomes/rótulos de operador interno em texto (não é chave de titular)
    .filter((c: string) => !/\.(autor|criado_por|reconhecido_por|responsavel)$/.test(c));
  registrar('0-cobertura', `${colsPessoa.length} colunas de referência a pessoa no schema; todas mapeadas ou classificadas`, naoClassificadas.length === 0, naoClassificadas);
  for (const regra of MAPA_DADOS_PESSOAIS) {
    const cols = [...new Set([...(regra.exportar ?? []), ...Object.keys(regra.set ?? {}), ...regra.chaves.map((k) => k.coluna)])];
    const existentes = (await q(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [regra.tabela])).map((r: any) => r.column_name);
    const faltando = cols.filter((c) => !existentes.includes(c));
    if (faltando.length) registrar('0-cobertura', `colunas do mapa existem em ${regra.tabela}`, false, faltando);
  }
  registrar('0-cobertura', `todas as colunas citadas nas ${MAPA_DADOS_PESSOAIS.length} regras existem no schema`, !resultados.some((r) => r.fase === '0-cobertura' && !r.ok && r.teste.startsWith('colunas do mapa')));

  // ── Fase 1 — fixture com marcador ────────────────────────────────────────
  const MARCA = `LGPD${randomBytes(4).toString("hex").toUpperCase()}`;
  const m = (s: string) => `${s} ${MARCA}`;
  const [{ id: tenantId }] = await q(`SELECT id FROM tenants WHERE status = 'ATIVO' ORDER BY created_at LIMIT 1`);
  const hash = await argon2.hash(SENHA, { type: argon2.argon2id });
  const mfaSecret = speakeasy.generateSecret({ length: 20 }).base32;

  const uMot = randomUUID(), uPas = randomUUID(), mot = randomUUID(), pas = randomUUID();
  const emailMot = `${MARCA.toLowerCase()}.mot@teste.invalid`, emailPas = `${MARCA.toLowerCase()}.pas@teste.invalid`;
  await q(`INSERT INTO users (id, tenant_id, name, email, phone, password_hash, role, status, mfa_enabled, mfa_secret, fcm_token, last_device_id)
           VALUES ($1,$2,$3,$4,$5,$6,'DRIVER','ATIVO',true,$7,$8,$9)`,
    [uMot, tenantId, m('Motorista'), emailMot, `+55 ${MARCA}`, hash, mfaSecret, m('fcm'), m('device')]);
  await q(`INSERT INTO users (id, tenant_id, name, email, phone, password_hash, role, status) VALUES ($1,$2,$3,$4,$5,$6,'PASSENGER','ATIVO')`,
    [uPas, tenantId, m('Passageira'), emailPas, `+55 ${MARCA}`, hash]);
  await q(`INSERT INTO motoristas (id, tenant_id, user_id, name, email, phone, phone_secondary, cpf, birth_date, cnh_number, pix_key, bank, agency, account,
             address, address_number, address_complement, neighborhood, zip_code, profile_photo_url, cnh_front_url, contract_accepted_ip, referral_code, sexo, estado_civil, fcm_token)
           VALUES ($1,$2,$3,$4,$5,$6,$6,$7,'1990-01-01',$7,$7,$7,$7,$7,$8,$7,$7,$7,$7,$9,$9,$7,$7,$7,$7,$7)`,
    [mot, tenantId, uMot, m('Motorista'), emailMot, `+55 ${MARCA}`, MARCA, m('Rua do Motorista'), `data:image/png;base64,${MARCA}`]);
  await q(`INSERT INTO passageiros (id, tenant_id, user_id, name, email, phone, cpf, birth_date, address, address_number, neighborhood, zip_code, profile_photo_url, referral_code, fcm_token)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'1992-02-02',$8,$7,$7,$7,$9,$7,$7)`,
    [pas, tenantId, uPas, m('Passageira'), emailPas, `+55 ${MARCA}`, MARCA, m('Rua da Passageira'), `data:image/png;base64,${MARCA}`]);

  const corrida = randomUUID();
  await q(`INSERT INTO corridas (id, tenant_id, passageiro_id, motorista_id, origem_endereco, destino_endereco, comentario_passageiro, observacao_passageiro, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$7,'FINALIZADA')`, [corrida, tenantId, pas, mot, m('Origem casa'), m('Destino trabalho'), m('comentario')]);
  const [{ id: walletMot }] = await q(`INSERT INTO wallets (tenant_id, owner_id, owner_type, pix_key) VALUES ($1,$2,'DRIVER',$3) RETURNING id`, [tenantId, mot, MARCA]);
  await q(`INSERT INTO wallets (tenant_id, owner_id, owner_type, pix_key) VALUES ($1,$2,'PASSENGER',$3)`, [tenantId, pas, MARCA]);
  const [{ id: ticket }] = await q(`INSERT INTO support_tickets (tenant_id, subject, description, opened_by) VALUES ($1,$2,$3,$4) RETURNING id`, [tenantId, 'Chamado da varredura', 'descricao', uPas]);
  let [docTipo] = await q(`SELECT id FROM driver_document_types WHERE tenant_id = $1 LIMIT 1`, [tenantId]);
  if (!docTipo) [docTipo] = await q(`INSERT INTO driver_document_types (tenant_id, nome) VALUES ($1, 'CNH (varredura LGPD)') RETURNING id`, [tenantId]);
  const [operador] = await q(`SELECT id FROM users WHERE role = 'MASTER_ADMIN' AND status = 'ATIVO' LIMIT 1`);

  const inserts: Array<[string, string, unknown[]]> = [
    ['driver_emergency_contacts', `INSERT INTO driver_emergency_contacts (motorista_id, nome, parentesco, telefone) VALUES ($1,$2,'mae',$2)`, [mot, m('Contato')]],
    ['passenger_emergency_contacts', `INSERT INTO passenger_emergency_contacts (passageiro_id, nome, parentesco, telefone) VALUES ($1,$2,'pai',$2)`, [pas, m('Contato')]],
    ['passenger_favorite_places', `INSERT INTO passenger_favorite_places (tenant_id, passenger_id, tipo, label, address, lat, lng) VALUES ($1,$2,'CASA',$3,$3,-23.5,-46.6)`, [tenantId, pas, m('Casa')]],
    ['driver_bank_accounts', `INSERT INTO driver_bank_accounts (tenant_id, driver_id, bank_name, agency, account, holder_name, holder_cpf) VALUES ($1,$2,$3,'0001',$3,$3,$3)`, [tenantId, mot, MARCA]],
    ['driver_pix_keys', `INSERT INTO driver_pix_keys (tenant_id, driver_id, key_type, key_value) VALUES ($1,$2,'CPF',$3)`, [tenantId, mot, MARCA]],
    ['passenger_pix_keys', `INSERT INTO passenger_pix_keys (tenant_id, passenger_id, key_type, key_value) VALUES ($1,$2,'CPF',$3)`, [tenantId, pas, MARCA]],
    ['passenger_card_tokens', `INSERT INTO passenger_card_tokens (tenant_id, passenger_id, gateway_customer_id, gateway_token, holder_name, last4) VALUES ($1,$2,'cus','tok',$3,'4242')`, [tenantId, pas, m('Titular Cartao')]],
    ['tracking_locations', `INSERT INTO tracking_locations (tenant_id, driver_id, ride_id, latitude, longitude, recorded_at) VALUES ($1,$2,$3,-23.5,-46.6,now())`, [tenantId, mot, corrida]],
    ['notifications', `INSERT INTO notifications (tenant_id, user_id, title, body) VALUES ($1,$2,$3,$4)`, [tenantId, uMot, m('Ola'), m('Ola')]],
    ['veiculos', `INSERT INTO veiculos (tenant_id, motorista_id, placa, marca, modelo, ano, cor, foto_url, crlv_url) VALUES ($1,$2,$3,'VW','Gol',2020,'Prata',$4,$4)`, [tenantId, mot, `S${randomBytes(3).toString('hex').toUpperCase()}`, `data:${MARCA}`]],
    ['withdrawal_requests', `INSERT INTO withdrawal_requests (tenant_id, driver_id, wallet_id, amount, pix_key) VALUES ($1,$2,$3,10,$4)`, [tenantId, mot, walletMot, MARCA]],
    ['corrida_mensagens', `INSERT INTO corrida_mensagens (corrida_id, motorista_id, texto) VALUES ($1,$2,$3)`, [corrida, mot, m('Cheguei')]],
    ['ratings', `INSERT INTO ratings (tenant_id, ride_id, from_user_id, to_user_id, score, target, comment) VALUES ($1,$2,$3,$4,5,'DRIVER',$5)`, [tenantId, corrida, pas, mot, m('Otimo')]],
    ['security_panic_events', `INSERT INTO security_panic_events (tenant_id, motorista_id, motorista_nome, passageiro_id, passageiro_nome, corrida_id, lat, lng) VALUES ($1,$2,$3,$4,$5,$6,-23.5,-46.6)`, [tenantId, mot, m('Motorista'), pas, m('Passageira'), corrida]],
    ['security_blocks', `INSERT INTO security_blocks (tenant_id, alvo_tipo, alvo_id, alvo_nome, motivo) VALUES ($1,'MOTORISTA',$2,$3,'FRAUDE')`, [tenantId, mot, m('Motorista')]],
    ['security_frauds', `INSERT INTO security_frauds (tenant_id, tipo, nivel_risco, alvo_tipo, alvo_id, alvo_nome, detectado_em) VALUES ($1,'PIX_SUSPEITO','BAIXO','PASSAGEIRO',$2,$3,now())`, [tenantId, pas, m('Passageira')]],
    ['ticket_messages', `INSERT INTO ticket_messages (ticket_id, author_id, author_name, content) VALUES ($1,$2,$3,'msg')`, [ticket, uPas, m('Passageira')]],
    ['clientes_frequentes', `INSERT INTO clientes_frequentes (tenant_id, passageiro_id, nome, telefone, whatsapp, endereco_principal) VALUES ($1,$2,$3,$4,$4,$3)`, [tenantId, pas, m('Passageira'), MARCA.slice(0, 20)]],
    ['atendimentos', `INSERT INTO atendimentos (tenant_id, corrida_id, operador_user_id, canal, cliente_nome, cliente_telefone, passageiro_id, observacoes) VALUES ($1,$2,$3,'TELEFONE',$4,$5,$6,$7)`, [tenantId, corrida, operador.id, m('Passageira'), MARCA, pas, m('obs')]],
    // tenant_id como os chamadores reais gravam (LgpdService.recordConsent) — sem ele a
    // linha vira 'privado' da Matriz na RLS Fase C (lote 2) e some do export do titular.
    ['consent_records', `INSERT INTO consent_records (tenant_id, user_id, term_version, consented_at, ip) VALUES ($1,$2,'1.0',now(),'203.0.113.9')`, [tenantId, uMot]],
  ];
  if (docTipo) inserts.push(['driver_documents', `INSERT INTO driver_documents (motorista_id, tenant_id, tipo_documento_id, arquivo_nome, arquivo_base64) VALUES ($1,$2,$3,$4,$5)`, [mot, tenantId, docTipo.id, m('cnh.png'), m('base64')]]);
  for (const [tabela, sql, p] of inserts) {
    try { await q(sql, p); } catch (e: any) { registrar('1-fixture', `insert ${tabela}`, false, e.message); }
  }
  registrar('1-fixture', `2 titulares de autocadastro + ${inserts.length} tabelas acessórias, marcador ${MARCA}`, !resultados.some((r) => r.fase === '1-fixture' && !r.ok));

  // Varredura genérica: onde o marcador aparece no banco inteiro.
  const colunasTexto = await q(
    `SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type IN ('text','character varying','character','jsonb','json')
        AND table_name IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public')`,
  );
  async function varrer(): Promise<Record<string, number>> {
    const achados: Record<string, number> = {};
    for (const c of colunasTexto as Array<{ table_name: string; column_name: string }>) {
      const [{ n }] = await q(`SELECT count(*)::int AS n FROM "${c.table_name}" WHERE "${c.column_name}"::text ILIKE $1`, [`%${MARCA}%`]);
      if (n > 0) achados[`${c.table_name}.${c.column_name}`] = n;
    }
    return achados;
  }
  const antes = await varrer();
  registrar('1-fixture', `marcador presente em ${Object.keys(antes).length} colunas antes da exclusão`, Object.keys(antes).length > 20, Object.keys(antes).sort());

  // ── Fase 2 — portabilidade em autoatendimento ────────────────────────────
  let tokenMot = '';
  if (!SOMENTE_EXCLUSAO) {
    const login = async (email: string) => {
      const r = await http('POST', '/auth/login', undefined, { email, password: SENHA });
      if (r.json?.data?.access_token) return r.json.data.access_token as string;
      if (r.json?.data?.mfaRequired || r.json?.data?.tempToken) {
        const code = speakeasy.totp({ secret: mfaSecret, encoding: 'base32' });
        const r2 = await http('POST', '/auth/mfa/verify', undefined, { tempToken: r.json.data.tempToken, code, mfaCode: code });
        return r2.json?.data?.access_token as string;
      }
      throw new Error(`login falhou ${email}: ${r.status} ${JSON.stringify(r.json)}`);
    };
    // O login do app emite JWT com o mesmo formato que getTokens(); mintar
    // localmente evita esbarrar no throttle de /auth/login (20/min por IP),
    // que é uma defesa já certificada e não o objeto deste teste.
    const mint = (sub: string, email: string, role: string) => jwt.sign({ sub, email, role, tenantId, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '30m' });
    tokenMot = mint(uMot, emailMot, 'DRIVER');
    const tokenPas = mint(uPas, emailPas, 'PASSENGER');
    void login;

    let r = await http('POST', '/lgpd/me/export', undefined, { challengeId: randomUUID(), codigo: '123456' });
    registrar('2-export', 'sem JWT → 401', r.status === 401, r.status);

    r = await http('POST', '/lgpd/me/export/challenge', tokenMot, { password: 'errada' });
    registrar('2-export', 'senha errada → 401', r.status === 401, r.status);

    r = await http('POST', '/lgpd/me/export/challenge', tokenMot, { password: SENHA });
    const ch1 = r.json?.data;
    registrar('2-export', 'conta com MFA → desafio TOTP', r.status === 200 && ch1?.metodo === 'TOTP', ch1?.metodo);

    r = await http('POST', '/lgpd/me/export', tokenMot, { challengeId: ch1.challengeId, codigo: '000000' });
    registrar('2-export', 'TOTP errado → 401', r.status === 401, r.status);

    r = await http('POST', '/lgpd/me/export', tokenPas, { challengeId: ch1.challengeId, codigo: speakeasy.totp({ secret: mfaSecret, encoding: 'base32' }) });
    registrar('2-export', 'desafio de OUTRO titular (IDOR) → 401', r.status === 401, r.status);

    // Replay concorrente: 5 POSTs simultâneos com o MESMO desafio + código válido.
    const totp = speakeasy.totp({ secret: mfaSecret, encoding: 'base32' });
    const corrida5 = await Promise.all(Array.from({ length: 5 }, () => http('POST', '/lgpd/me/export', tokenMot, { challengeId: ch1.challengeId, codigo: totp })));
    const oks = corrida5.filter((x) => x.status === 200);
    registrar('2-export', '5 POSTs simultâneos com o mesmo desafio → exatamente 1 export', oks.length === 1, corrida5.map((x) => x.status));
    const exp = oks[0]?.json;

    // Completude: toda tabela onde o banco guarda o marcador do motorista (ou
    // linha ligada a ele) aparece no export.
    const secoes = new Set((exp?.data?.secoes ?? []).map((s: any) => s.tabela));
    const tabelasDoMotorista = ['users', 'motoristas', 'driver_emergency_contacts', 'driver_bank_accounts', 'driver_pix_keys', 'tracking_locations', 'notifications',
      'veiculos', 'withdrawal_requests', 'corrida_mensagens', 'corridas', 'wallets', 'consent_records', 'security_panic_events', 'security_blocks', ...(docTipo ? ['driver_documents'] : [])];
    const ausentes = tabelasDoMotorista.filter((t) => !secoes.has(t));
    registrar('2-export', `export contém as ${tabelasDoMotorista.length} tabelas com dado do motorista`, ausentes.length === 0, ausentes.length ? ausentes : `${exp?.data?.resumo?.registros} registros em ${secoes.size} seções`);
    const jsonExport = JSON.stringify(exp ?? {});
    registrar('2-export', 'export não contém segredo (hash de senha / segredo MFA / token de gateway)',
      !jsonExport.includes(hash) && !jsonExport.includes(mfaSecret) && !/password_hash|mfa_secret|gateway_token/.test(jsonExport));
    registrar('2-export', 'export contém o CPF/endereço reais do perfil (user_id ≠ id resolvido)', jsonExport.includes(m('Rua do Motorista')));
    const [aud] = await q(`SELECT user_id, ip, metadata FROM audit_logs WHERE action = 'DATA_EXPORT_SELF' AND user_id = $1 ORDER BY created_at DESC LIMIT 1`, [uMot]);
    registrar('2-export', 'audit_logs DATA_EXPORT_SELF gravado com protocolo + sha256 iguais aos entregues',
      !!aud && aud.metadata?.protocolo === exp?.protocolo && aud.metadata?.sha256 === exp?.sha256, aud?.metadata ? { protocolo: aud.metadata.protocolo, registros: aud.metadata.registros, metodo: aud.metadata.metodoSegundoFator } : null);

    // Cota: mais 2 exports passam (total 3), o 4º → 429.
    const exportar = async () => {
      const c = await http('POST', '/lgpd/me/export/challenge', tokenMot, { password: SENHA });
      await sleep(1100);
      // TOTP de uso único por janela não é exigido pelo validateCode; gera o corrente.
      return http('POST', '/lgpd/me/export', tokenMot, { challengeId: c.json?.data?.challengeId, codigo: speakeasy.totp({ secret: mfaSecret, encoding: 'base32' }) });
    };
    // @Throttle 5/min por usuário por rota (defesa certificada) — espera a janela zerar entre rajadas.
    await sleep(61000);
    const e2 = await exportar(); const e3 = await exportar(); const e4 = await exportar();
    registrar('2-export', 'cota 3/24h: 2º e 3º exports 200, 4º → 429', e2.status === 200 && e3.status === 200 && e4.status === 429, [e2.status, e3.status, e4.status]);
    const [{ n: nAud }] = await q(`SELECT count(*)::int AS n FROM audit_logs WHERE action = 'DATA_EXPORT_SELF' AND user_id = $1`, [uMot]);
    const [{ n: nReq }] = await q(`SELECT count(*)::int AS n FROM lgpd_requests WHERE user_id = $1 AND request_type = 'PORTABILIDADE' AND status = 'CONCLUIDO'`, [uMot]);
    registrar('2-export', '1 linha de auditoria e 1 solicitação CONCLUIDO por export entregue (3 = 3 = 3)', nAud === 3 && nReq === 3, { auditoria: nAud, solicitacoes: nReq });

    // Passageiro sem MFA: 2º fator por e-mail. RESEND está desabilitado em dev,
    // então o harness faz o papel da caixa de e-mail: grava o hash (mesmo HMAC
    // do serviço) de um código que ele conhece.
    r = await http('POST', '/lgpd/me/export/challenge', tokenPas, { password: SENHA });
    const chP = r.json?.data;
    registrar('2-export', 'conta sem MFA → desafio por e-mail, destino mascarado', r.status === 200 && chP?.metodo === 'EMAIL' && /\*/.test(chP?.destino ?? ''), chP?.destino);
    const [linhaCh] = await q(`SELECT codigo_hash FROM lgpd_export_challenges WHERE id = $1`, [chP.challengeId]);
    registrar('2-export', 'banco guarda só o HMAC do código (64 hex), nunca o código', /^[0-9a-f]{64}$/.test(linhaCh?.codigo_hash ?? ''));
    const codigoConhecido = '482913';
    await q(`UPDATE lgpd_export_challenges SET codigo_hash = $2 WHERE id = $1`, [chP.challengeId, createHmac('sha256', JWT_SECRET).update(`${chP.challengeId}:${codigoConhecido}`).digest('hex')]);
    r = await http('POST', '/lgpd/me/export', tokenPas, { challengeId: chP.challengeId, codigo: '111111' });
    registrar('2-export', 'código de e-mail errado → 401', r.status === 401, r.status);
    r = await http('POST', '/lgpd/me/export', tokenPas, { challengeId: chP.challengeId, codigo: codigoConhecido });
    const secoesP = new Set((r.json?.data?.secoes ?? []).map((s: any) => s.tabela));
    const faltaP = ['users', 'passageiros', 'passenger_emergency_contacts', 'passenger_favorite_places', 'passenger_pix_keys', 'passenger_card_tokens', 'clientes_frequentes', 'atendimentos', 'corridas', 'ratings', 'support_tickets', 'ticket_messages', 'wallets', 'security_frauds'].filter((t) => !secoesP.has(t));
    registrar('2-export', 'passageiro: código certo → export com todas as tabelas dele', r.status === 200 && faltaP.length === 0, faltaP.length ? faltaP : `${r.json?.data?.resumo?.registros} registros`);

    // Lockout: 5 senhas erradas → a 6ª (mesmo CERTA, depois do throttle zerar) é recusada com 423.
    await sleep(61000);
    for (let i = 0; i < 5; i++) await http('POST', '/lgpd/me/export/challenge', tokenPas, { password: `errada${i}` });
    await sleep(61000);
    r = await http('POST', '/lgpd/me/export/challenge', tokenPas, { password: SENHA });
    registrar('2-export', 'lockout: após 5 senhas erradas, a senha certa é recusada (423) por 15 min', r.status === 423, r.status);
  }

  // ── Fase 3 — exclusão pelo fluxo real ────────────────────────────────────
  // Admin: JWT mintado para um MASTER_ADMIN existente (mesmo formato do login).
  const [adm] = await q(`SELECT id, email, role, token_version FROM users WHERE role = 'MASTER_ADMIN' AND status = 'ATIVO' LIMIT 1`);
  const tokenAdm = jwt.sign({ sub: adm.id, email: adm.email, role: adm.role, tenantId: null, tokenVersion: adm.token_version }, JWT_SECRET, { expiresIn: '30m' });
  const tokenDriverDel = jwt.sign({ sub: uMot, email: emailMot, role: 'DRIVER', tenantId, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '30m' });
  let [motivo] = await q(`SELECT id FROM account_deletion_reasons WHERE ativo LIMIT 1`);
  if (!motivo) [motivo] = await q(`INSERT INTO account_deletion_reasons (nome, ativo, ordem) VALUES ('Varredura LGPD', true, 99) RETURNING id`);

  const excluir = async (userId: string, tokenTitular: string | null) => {
    let reqId: string;
    if (tokenTitular) {
      const r = await http('POST', '/motoristas/me/account-deletion', tokenTitular, { reasonId: motivo.id });
      reqId = r.json?.data?.id;
      registrar('3-exclusao', 'motorista abre "Excluir Conta" pelo app → protocolo', r.status === 201 || r.status === 200, r.json?.data?.protocolo ?? r.status);
    } else {
      const r = await http('POST', '/lgpd/requests', tokenAdm, { userId, tenantId, requestType: 'EXCLUSAO' });
      reqId = r.json?.data?.id;
    }
    for (const status of ['EM_ANDAMENTO', 'APROVADO']) await http('PATCH', `/lgpd/requests/${reqId}`, tokenAdm, { status });
    const r = await http('POST', `/lgpd/requests/${reqId}/anonymize`, tokenAdm);
    return r;
  };
  const rMot = await excluir(uMot, tokenDriverDel);
  registrar('3-exclusao', 'anonymize do motorista (aprovado) → 201/200', rMot.status < 300, rMot.status);
  const rPas = await excluir(uPas, null);
  registrar('3-exclusao', 'anonymize da passageira (aprovado) → 201/200', rPas.status < 300, rPas.status);

  // ── Fase 4 — varredura pós-exclusão ──────────────────────────────────────
  const depois = await varrer();
  // Onde o marcador PODE sobrar por base legal documentada no mapa:
  const retencaoLegal: Record<string, string> = {
    'corridas.origem_endereco': 'RETER — registro fiscal da corrida',
    'corridas.destino_endereco': 'RETER — registro fiscal da corrida',
    'corrida_mensagens.texto': 'RETER — segurança/apuração de incidente',
    'withdrawal_requests.pix_key': 'RETER — comprovação fiscal do destino do saque',
    'lgpd_requests.description': 'RETER — registro da própria solicitação',
    'audit_logs.metadata': 'RETER — trilha imutável (hash-chain)',
  };
  const orfas = Object.fromEntries(Object.entries(depois).filter(([k]) => !(k in retencaoLegal)));
  const retidas = Object.fromEntries(Object.entries(depois).filter(([k]) => k in retencaoLegal));
  registrar('4-varredura', `PII órfã após exclusão (fora de base legal): ${Object.keys(orfas).length} colunas`, Object.keys(orfas).length === 0, orfas);
  registrar('4-varredura', `retido por base legal documentada: ${Object.keys(retidas).length} colunas`, true, retidas);

  // Dados pessoais NÃO-texto (datas, coordenadas) e linhas que deviam sumir.
  const [pm] = await q(`SELECT cpf, birth_date, pix_key, deleted_at, status FROM motoristas WHERE id = $1`, [mot]);
  registrar('4-varredura', 'perfil do motorista: CPF/nascimento/PIX nulos, INATIVO, soft-deleted', pm.cpf === null && pm.birth_date === null && pm.pix_key === null && !!pm.deleted_at && pm.status === 'INATIVO', pm);
  const [pp] = await q(`SELECT cpf, birth_date, deleted_at FROM passageiros WHERE id = $1`, [pas]);
  registrar('4-varredura', 'perfil da passageira: CPF/nascimento nulos, soft-deleted', pp.cpf === null && pp.birth_date === null && !!pp.deleted_at, pp);
  const contagens = await q(`SELECT
      (SELECT count(*) FROM tracking_locations WHERE driver_id = $1)::int AS gps,
      (SELECT count(*) FROM passenger_favorite_places WHERE passenger_id = $2)::int AS favoritos,
      (SELECT count(*) FROM driver_emergency_contacts WHERE motorista_id = $1)::int AS contatos_mot,
      (SELECT count(*) FROM passenger_emergency_contacts WHERE passageiro_id = $2)::int AS contatos_pas,
      (SELECT count(*) FROM driver_documents WHERE motorista_id = $1)::int AS documentos,
      (SELECT count(*) FROM passenger_card_tokens WHERE passenger_id = $2)::int AS cartoes,
      (SELECT count(*) FROM notifications WHERE user_id = $3)::int AS notificacoes`, [mot, pas, uMot]);
  const c0 = contagens[0];
  registrar('4-varredura', 'GPS, favoritos, contatos, documentos, cartões e notificações: 0 linhas', Object.values(c0).every((v) => v === 0), c0);
  const [um] = await q(`SELECT status, token_version, mfa_enabled, mfa_secret IS NULL AS sem_mfa, deleted_at IS NOT NULL AS apagado FROM users WHERE id = $1`, [uMot]);
  registrar('4-varredura', 'conta do motorista: INATIVO, token_version incrementado, MFA removido, soft-deleted', um.status === 'INATIVO' && um.token_version >= 1 && !um.mfa_enabled && um.sem_mfa && um.apagado, um);

  if (!SOMENTE_EXCLUSAO) {
    await sleep(61000);
    const r = await http('POST', '/lgpd/me/export/challenge', tokenMot, { password: SENHA });
    registrar('4-varredura', 'JWT emitido antes da exclusão não funciona mais (401)', r.status === 401, r.status);
    const l = await http('POST', '/auth/login', undefined, { email: emailMot, password: SENHA });
    registrar('4-varredura', 'login com e-mail/senha antigos → 401', l.status === 401, l.status);
  }

  const aprovado = resultados.every((r) => r.ok);
  const saida = path.join(__dirname, `resultado-${SOMENTE_EXCLUSAO ? 'exclusao-' : ''}${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(saida, JSON.stringify({ api: API, marcador: MARCA, aprovado, antes, depois, resultados }, null, 2));
  console.log(`\n${aprovado ? '🟢 APROVADO' : '🔴 REPROVADO'} — ${resultados.filter((r) => r.ok).length}/${resultados.length} verificações. Resultado: ${saida}`);
  await db.end();
  process.exit(aprovado ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(2); });
