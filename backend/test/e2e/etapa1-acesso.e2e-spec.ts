import { randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { api, buscarUsuarioAtivo, comBanco, mintarJwt, UsuarioFixture } from './helpers/api';

// Etapa 1 do programa de correção (acesso, cadastro e segurança) contra a API
// real do container. Fixture: uma operação própria clonada da Catanduva (slug
// único, cidade fictícia), com categoria tarifada, modalidade, contrato e tipo
// de documento — tudo removido no fim. Nenhum segredo é impresso.

const TS = Date.now().toString(36);
const TENANT = randomUUID();
const TENANT_B = randomUUID();
const CPF_PASSAGEIRO = '52998224725';
const CPF_MOTORISTA = '11144477735';
const FONE_PASS = `1197${TS.slice(-7).replace(/\D/g, '0').padStart(7, '0')}`.slice(0, 11);
const FONE_MOT = `1196${TS.slice(-7).replace(/\D/g, '0').padStart(7, '0')}`.slice(0, 11);
const EMAIL_PASS = `e2e.pass.${TS}@techdriver.test`;
const EMAIL_MOT = `e2e.mot.${TS}@techdriver.test`;
const SENHA = 'SenhaForte@E2e123';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let categoriaId = '';
let planoId = '';
let contratoId = '';
let categoriaOutroTenant = '';

function tokenTelefone(vid: string, phone: string, purpose: string) {
  return new JwtService({ secret: process.env.JWT_SECRET }).sign(
    { type: 'phone-verified', vid, phone, tenantId: TENANT, purpose },
    { expiresIn: '10m' },
  );
}

// Verificação de telefone já CONFERIDA, gravada direto no banco: em NODE_ENV
// de produção sem provedor de SMS o envio real responde 503 (testado abaixo),
// então o caminho feliz do cadastro usa uma verificação pronta + o token
// assinado com o segredo do container (mesmo formato que /verify emite).
async function verificacaoPronta(phone: string, purpose: string): Promise<string> {
  const vid = randomUUID();
  const e164 = `+55${phone}`;
  await comBanco((db) => db.query(
    `INSERT INTO phone_verifications (id, tenant_id, phone, purpose, code_hash, expires_at, verified_at)
     VALUES ($1, $2, $3, $4, 'x', now() + interval '10 minutes', now())`,
    [vid, TENANT, e164, purpose],
  ));
  return tokenTelefone(vid, e164, purpose);
}

async function usuarioPorEmail(email: string): Promise<UsuarioFixture & { perfis: string[] }> {
  return comBanco(async (db) => (await db.query(
    `SELECT id, email, role, tenant_id AS "tenantId", token_version AS "tokenVersion", perfis_app AS perfis FROM users WHERE email = $1`, [email],
  )).rows[0]);
}

beforeAll(async () => {
  await comBanco(async (db) => {
    const clone = (novo: Record<string, unknown>) => JSON.stringify(novo);
    await db.query(
      `INSERT INTO tenants SELECT r.* FROM tenants t CROSS JOIN LATERAL jsonb_populate_record(NULL::tenants, to_jsonb(t) || $1::jsonb) r WHERE t.slug = 'techdriver-catanduva'`,
      [clone({ id: TENANT, slug: `e2e-etapa1-${TS}`, name: `E2E Etapa1 ${TS}`, city: `CidadeE2E${TS}`, document: null, referral_code: `E1${TS}`.slice(0, 12), status: 'ATIVO', enabled_payment_methods: null })],
    );
    await db.query(
      `INSERT INTO tenants SELECT r.* FROM tenants t CROSS JOIN LATERAL jsonb_populate_record(NULL::tenants, to_jsonb(t) || $1::jsonb) r WHERE t.slug = 'techdriver-catanduva'`,
      [clone({ id: TENANT_B, slug: `e2e-etapa1b-${TS}`, name: `E2E Etapa1 B ${TS}`, city: `CidadeE2EB${TS}`, document: null, referral_code: `E2${TS}`.slice(0, 12), status: 'ATIVO' })],
    );
    categoriaId = randomUUID();
    await db.query(
      `INSERT INTO service_categories SELECT r.* FROM service_categories c CROSS JOIN LATERAL jsonb_populate_record(NULL::service_categories, to_jsonb(c) || $1::jsonb) r
        WHERE c.tenant_id = (SELECT id FROM tenants WHERE slug = 'techdriver-catanduva') AND c.active AND c.vehicle_type = 'CARRO' AND c.deleted_at IS NULL
          AND (c.base_fare > 0 OR c.price_per_km > 0 OR c.minimum_fare > 0) LIMIT 1`,
      [clone({ id: categoriaId, tenant_id: TENANT })],
    );
    planoId = randomUUID();
    await db.query(
      `INSERT INTO driver_billing_plans SELECT r.* FROM driver_billing_plans p CROSS JOIN LATERAL jsonb_populate_record(NULL::driver_billing_plans, to_jsonb(p) || $1::jsonb) r
        WHERE p.tenant_id = (SELECT id FROM tenants WHERE slug = 'techdriver-catanduva') LIMIT 1`,
      [clone({ id: planoId, tenant_id: TENANT, active: false })],
    );
    contratoId = randomUUID();
    await db.query(
      `INSERT INTO contracts (id, tenant_id, contract_type, contratado_nome, title, description, status)
       VALUES ($1, $2, 'Contrato de Parceria', 'Motorista', 'Contrato E2E', 'Texto do contrato E2E', 'ATIVO')`,
      [contratoId, TENANT],
    );
    await db.query(`INSERT INTO driver_document_types (tenant_id, nome, ativo, obrigatorio, ordem) VALUES ($1, 'Antecedentes E2E', true, false, 1)`, [TENANT]);
    categoriaOutroTenant = randomUUID();
    await db.query(`INSERT INTO complaint_categories (id, tenant_id, nome, ativo) VALUES ($1, $2, 'Categoria da outra franquia', true)`, [categoriaOutroTenant, TENANT_B]);
  });
}, 60000);

afterAll(async () => {
  await comBanco(async (db) => {
    const users = (await db.query(`SELECT id FROM users WHERE tenant_id = $1`, [TENANT])).rows.map((r) => r.id);
    const del = async (sql: string, p: unknown[]) => { try { await db.query(sql, p); } catch { /* best effort */ } };
    await del(`DELETE FROM legal_terms WHERE versao = '999.999'`, []);
    await del(`DELETE FROM consent_records WHERE user_id = ANY($1::uuid[])`, [users]);
    for (const t of ['driver_documents', 'driver_pix_keys', 'driver_bank_accounts', 'driver_service_options', 'veiculo_fotos', 'veiculos', 'motoristas', 'passageiros', 'phone_verifications', 'driver_document_types', 'contracts', 'driver_billing_plans', 'service_categories', 'support_tickets', 'complaint_categories']) {
      await del(`DELETE FROM ${t} WHERE tenant_id = ANY($1::uuid[])`, [[TENANT, TENANT_B]]);
    }
    await del(`DELETE FROM users WHERE tenant_id = ANY($1::uuid[])`, [[TENANT, TENANT_B]]);
    await del(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [[TENANT, TENANT_B]]);
    // Se algo prendeu por FK, a operação de teste sai do ar de qualquer jeito.
    await del(`UPDATE tenants SET status = 'ENCERRADO' WHERE id = ANY($1::uuid[])`, [[TENANT, TENANT_B]]);
  });
}, 60000);

describe('Etapa 1 — termos versionados (RN-040)', () => {
  it('GET /public/legal-terms?publico=PASSAGEIRO devolve os documentos vigentes com versão', async () => {
    const r = await api('GET', '/public/legal-terms?publico=PASSAGEIRO');
    expect(r.status).toBe(200);
    const docs = r.body.data.map((d: any) => `${d.documentType}@${d.versao}`);
    expect(docs).toEqual(expect.arrayContaining(['TERMOS_USO@1.0', 'POLITICA_PRIVACIDADE@1.0', 'LGPD@1.0', 'REGRAS_USO@1.0']));
  });

  it('público inválido → 400', async () => {
    expect((await api('GET', '/public/legal-terms?publico=ADMIN')).status).toBe(400);
  });
});

describe('Etapa 1 — tenant padrão removido (F0-06)', () => {
  it('GET /tenants/public/default sem tenantId → 400 (não devolve mais o 1º ATIVO)', async () => {
    expect((await api('GET', '/tenants/public/default')).status).toBe(400);
  });
  it('Holding nunca é operação de cadastro → 404', async () => {
    const holding = await comBanco(async (db) => (await db.query(`SELECT id FROM tenants WHERE slug = 'techdriver-holding'`)).rows[0]?.id);
    expect((await api('GET', `/tenants/public/default?tenantId=${holding}`)).status).toBe(404);
  });
});

describe('Etapa 1 — OTP de telefone (RN-038)', () => {
  // D4 revisada (B-03): canal padrão = WhatsApp da franquia → da Matriz. Só
  // roda quando nenhum dos dois escopos tem integração (senão mandaria uma
  // mensagem real para o telefone fictício do teste).
  it('sem integração WhatsApp (franquia nem Matriz) em produção o envio responde 503 OTP_CHANNEL_NOT_CONFIGURED (nunca finge enviar)', async () => {
    const configurado = await comBanco(async (db) => (await db.query(
      `SELECT 1 FROM settings WHERE key = 'WHATSAPP_PROVIDER' AND (tenant_id IS NULL OR tenant_id = $1) LIMIT 1`, [TENANT],
    )).rows.length > 0);
    if (configurado) return;
    const r = await api('POST', '/public/phone-verification/send', { body: { tenantId: TENANT, phone: FONE_PASS, purpose: 'CADASTRO_PASSAGEIRO' } });
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('OTP_CHANNEL_NOT_CONFIGURED');
    expect(r.body.canal).toBe('WHATSAPP');
  });

  it('cadastro de passageiro sem telefone verificado é recusado', async () => {
    const r = await api('POST', '/passengers/register', { body: corpoPassageiro({ phoneVerificationToken: 'invalido' }) });
    expect([400, 401]).toContain(r.status);
  });
});

function corpoPassageiro(extra: Record<string, unknown> = {}) {
  return {
    tenantId: TENANT, name: 'Passageira', lastName: 'E2E', email: EMAIL_PASS, phone: FONE_PASS, cpf: CPF_PASSAGEIRO,
    birthDate: '1990-01-01', password: SENHA, biometricOptIn: false,
    paymentPreferences: { aceitaDinheiro: true },
    consents: { termosUso: true, politicaPrivacidade: true, lgpd: true, regrasUso: true, marketing: false },
    termos: ['TERMOS_USO', 'POLITICA_PRIVACIDADE', 'LGPD', 'REGRAS_USO'].map((documentType) => ({ documentType, versao: '1.0' })),
    ...extra,
  };
}

describe('Etapa 1 — cadastro do passageiro (RN-038, RN-040, COMP-F0-02)', () => {
  it('termos em versão defasada → 409 TERMS_VERSION_OUTDATED', async () => {
    const tok = await verificacaoPronta(FONE_PASS, 'CADASTRO_PASSAGEIRO');
    const r = await api('POST', '/passengers/register', { body: corpoPassageiro({ phoneVerificationToken: tok, termos: corpoPassageiro().termos.map((t) => ({ ...t, versao: '0.9' })) }) });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('TERMS_VERSION_OUTDATED');
  });

  it('com telefone verificado e termos vigentes: cria a conta, grava consentimentos 1.0 e phone_verified_at', async () => {
    const tok = await verificacaoPronta(FONE_PASS, 'CADASTRO_PASSAGEIRO');
    const r = await api('POST', '/passengers/register', { body: corpoPassageiro({ phoneVerificationToken: tok }) });
    expect(r.status).toBe(201);
    const u = await usuarioPorEmail(EMAIL_PASS);
    const consent = await comBanco(async (db) => (await db.query(`SELECT document_type, term_version FROM consent_records WHERE user_id = $1`, [u.id])).rows);
    expect(consent.map((c: any) => `${c.document_type}@${c.term_version}`).sort()).toEqual(['LGPD@1.0', 'POLITICA_PRIVACIDADE@1.0', 'REGRAS_USO@1.0', 'TERMOS_USO@1.0']);
    const verif = await comBanco(async (db) => (await db.query(`SELECT phone_verified_at FROM users WHERE id = $1`, [u.id])).rows[0]);
    expect(verif.phone_verified_at).not.toBeNull();
    expect(u.perfis).toEqual(['PASSENGER']);
  });

  it('o mesmo token de telefone não serve duas vezes (uso único)', async () => {
    const tok = await verificacaoPronta('11955550000', 'CADASTRO_PASSAGEIRO');
    const corpo = corpoPassageiro({ phoneVerificationToken: tok, email: `outro.${EMAIL_PASS}`, phone: '11955550000', cpf: '39053344705' });
    expect((await api('POST', '/passengers/register', { body: corpo })).status).toBe(201);
    const r2 = await api('POST', '/passengers/register', { body: { ...corpo, email: `mais.${EMAIL_PASS}`, cpf: '15350946056' } });
    expect(r2.status).toBe(400);
  });
});

describe('Etapa 1 — login e prontidão do tenant (RN-036)', () => {
  it('passageiro faz login normalmente com a operação pronta', async () => {
    const r = await api('POST', '/auth/login', { body: { email: EMAIL_PASS, password: SENHA } });
    expect(r.status).toBe(200);
    expect(r.body.data.access_token).toBeTruthy();
  });

  it('sem categoria tarifada a operação deixa de estar pronta → login 409 TENANT_NOT_PRODUCTION_READY com pendências', async () => {
    await comBanco((db) => db.query(`UPDATE service_categories SET active = false WHERE id = $1`, [categoriaId]));
    try {
      const r = await api('POST', '/auth/login', { body: { email: EMAIL_PASS, password: SENHA } });
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('TENANT_NOT_PRODUCTION_READY');
      expect(r.body.details.pendencias).toContain('tarifa');
    } finally {
      await comBanco((db) => db.query(`UPDATE service_categories SET active = true WHERE id = $1`, [categoriaId]));
    }
  });
});

function corpoMotorista(tok: string, extra: Record<string, unknown> = {}) {
  return {
    tenantId: TENANT, name: 'Motorista E2E', email: EMAIL_MOT, phone: FONE_MOT, phoneVerificationToken: tok,
    cpf: CPF_MOTORISTA, birthDate: '1985-05-05', sexo: 'MASCULINO',
    cnhNumero: `9${TS.replace(/\D/g, '').padEnd(10, '7')}`.slice(0, 11), cnhCategoria: 'B', cnhValidade: '2099-12-31',
    vehicle: { marca: 'Fiat', modelo: 'Argo', ano: 2022, cor: 'Prata', placa: `E2E${TS.slice(-4).toUpperCase()}`.slice(0, 7), serviceCategoryId: categoriaId },
    vehiclePhotos: [{ tipo: 'FRONTAL', dataUrl: PNG }, { tipo: 'TRASEIRA', dataUrl: PNG }],
    documents: [],
    banking: { bank: 'Banco E2E', agency: '0001', account: '12345', accountType: 'CORRENTE', pixKeyType: 'CPF', pixKeyValue: CPF_MOTORISTA },
    password: SENHA, contractId: contratoId, contractAccepted: true, lgpdAccepted: true,
    termos: [{ documentType: 'LGPD', versao: '1.0' }], billingPlanId: planoId,
    ...extra,
  };
}

describe('Etapa 1 — autocadastro do motorista (P0-23, RN-039, F0-04, P0-16)', () => {
  let motoristaUser: UsuarioFixture;

  it('sem aceite LGPD → 400', async () => {
    const tok = await verificacaoPronta(FONE_MOT, 'CADASTRO_MOTORISTA');
    const r = await api('POST', '/drivers/register', { body: corpoMotorista(tok, { lgpdAccepted: false }) });
    expect(r.status).toBe(400);
  });

  it('CNH vencida → 400', async () => {
    const tok = await verificacaoPronta(FONE_MOT, 'CADASTRO_MOTORISTA');
    const r = await api('POST', '/drivers/register', { body: corpoMotorista(tok, { cnhValidade: '2020-01-01' }) });
    expect(r.status).toBe(400);
  });

  it('cria o motorista com consentimentos (contrato + LGPD), CNH, origem AUTOCADASTRO e fotos do veículo', async () => {
    const tok = await verificacaoPronta(FONE_MOT, 'CADASTRO_MOTORISTA');
    const r = await api('POST', '/drivers/register', { body: corpoMotorista(tok) });
    expect(r.status).toBe(201);
    motoristaUser = await usuarioPorEmail(EMAIL_MOT);
    const dados = await comBanco(async (db) => ({
      consent: (await db.query(`SELECT document_type, term_version FROM consent_records WHERE user_id = $1`, [motoristaUser.id])).rows,
      mot: (await db.query(`SELECT id, cnh_number, cnh_category, cnh_expiry, origem, status FROM motoristas WHERE user_id = $1`, [motoristaUser.id])).rows[0],
      fotos: (await db.query(`SELECT f.tipo, v.foto_url IS NOT NULL AS principal FROM veiculos v LEFT JOIN veiculo_fotos f ON f.veiculo_id = v.id WHERE v.motorista_id = (SELECT id FROM motoristas WHERE user_id = $1)`, [motoristaUser.id])).rows,
    }));
    const docs = dados.consent.map((c: any) => c.document_type).sort();
    expect(docs).toEqual(['CONTRATO_PARCERIA', 'LGPD']);
    expect(dados.consent.find((c: any) => c.document_type === 'CONTRATO_PARCERIA').term_version).toBe(`${contratoId}@v1`);
    expect(dados.mot).toEqual(expect.objectContaining({ cnh_category: 'B', origem: 'AUTOCADASTRO', status: 'PENDENTE' }));
    expect(dados.mot.cnh_number).toMatch(/^\d{11}$/);
    expect(dados.fotos).toEqual([{ tipo: 'TRASEIRA', principal: true }]);
  });

  it('GET /motoristas/me/account-status: PENDENTE não é operacional e lista pendências reais', async () => {
    const r = await api('GET', '/motoristas/me/account-status', { token: mintarJwt(motoristaUser) });
    expect(r.status).toBe(200);
    expect(r.body.data.operacional).toBe(false);
    expect(r.body.data.onlineStatus).toBe('OFFLINE');
    expect(r.body.data.pendencias).toEqual(expect.arrayContaining(['Veículo aguardando liberação pela franquia']));
  });

  it('motorista não ATIVO não consegue ficar online (403)', async () => {
    const me = await api('GET', '/motoristas/me', { token: mintarJwt(motoristaUser) });
    expect(me.body.data.onlineStatus).toBe('OFFLINE');
    const r = await api('POST', `/motoristas/${me.body.data.id}/status`, { token: mintarJwt(motoristaUser), body: { status: 'ONLINE' } });
    expect(r.status).toBe(403);
  });

  // RN-075 — o motorista cria o perfil de passageiro e alterna.
  it('RN-075: motorista cria perfil de passageiro, troca o perfil ativo e o token antigo deixa de valer', async () => {
    const tokMot = mintarJwt(motoristaUser);
    const criar = await api('POST', '/auth/profiles/passenger', {
      token: tokMot,
      body: { termos: ['TERMOS_USO', 'POLITICA_PRIVACIDADE', 'LGPD', 'REGRAS_USO'].map((documentType) => ({ documentType, versao: '1.0' })) },
    });
    expect(criar.status).toBe(201);
    expect(criar.body.data.disponiveis).toEqual(['DRIVER', 'PASSENGER']);

    const trocar = await api('POST', '/auth/profiles/switch', { token: tokMot, body: { role: 'PASSENGER' } });
    expect(trocar.status).toBe(200);
    expect(trocar.body.data.user.role).toBe('PASSENGER');
    const novo = trocar.body.data.access_token;
    expect((await api('GET', '/auth/me', { token: novo })).status).toBe(200);
    expect((await api('GET', '/motoristas/me', { token: tokMot })).status).toBe(401);

    const volta = await api('POST', '/auth/profiles/switch', { token: novo, body: { role: 'DRIVER' } });
    expect(volta.status).toBe(200);
    motoristaUser = await usuarioPorEmail(EMAIL_MOT);
    expect(motoristaUser.role).toBe('DRIVER');
  });
});

describe('Etapa 1 — escopo de tenant (T-01)', () => {
  it('passageiro não abre reclamação com categoria de outra franquia', async () => {
    const u = await usuarioPorEmail(EMAIL_PASS);
    const r = await api('POST', '/passengers/me/complaints', {
      token: mintarJwt(u),
      body: { categoriaId: categoriaOutroTenant, assunto: 'Teste E2E', descricao: 'Categoria de outra franquia não pode ser aceita aqui.' },
    });
    expect(r.status).toBe(400);
  });
});

describe('Etapa 1 — reaceite de termos (RN-040 / TELA-08)', () => {
  it('Matriz publica versão nova → passageiro passa a ter pendência; aceite zera a pendência', async () => {
    const master = await buscarUsuarioAtivo('MASTER_ADMIN');
    const pub = await api('POST', '/legal-terms', {
      token: mintarJwt(master!),
      body: { publico: 'PASSAGEIRO', documentType: 'REGRAS_USO', versao: '999.999', titulo: 'Regras E2E', conteudo: 'Versão de teste E2E (removida ao fim).' },
    });
    expect(pub.status).toBe(201);
    try {
      const u = await usuarioPorEmail(EMAIL_PASS);
      const tok = mintarJwt(u);
      const pend = await api('GET', '/legal-terms/me/pending', { token: tok });
      expect(pend.body.data.map((d: any) => `${d.documentType}@${d.versao}`)).toEqual(['REGRAS_USO@999.999']);
      const velho = await api('POST', '/legal-terms/me/accept', { token: tok, body: { aceites: [{ documentType: 'REGRAS_USO', versao: '1.0' }] } });
      expect(velho.status).toBe(409);
      const ok = await api('POST', '/legal-terms/me/accept', { token: tok, body: { aceites: [{ documentType: 'REGRAS_USO', versao: '999.999' }] } });
      expect(ok.status).toBe(200);
      expect(ok.body.data.pendentes).toEqual([]);
    } finally {
      await comBanco((db) => db.query(`DELETE FROM legal_terms WHERE versao = '999.999'`));
    }
  });
});
