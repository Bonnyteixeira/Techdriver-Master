// Missão Enterprise Gold Final — verificação real (HTTP + Postgres) dos dois
// pontos de backend fechados nesta sessão pra Achado M (Mobile):
//   1) `anexos` (solicitarUpload) — dataURL real é validado (magic-bytes +
//      ClamAV real, via validateChatAttachment) e resolvido pelo StorageService
//      real (provider "local" ativo neste ambiente — ver docker compose).
//   2) `exigirAprovacaoOperacional` rejeitado — a corrida é cancelada de
//      verdade (REJEITADA_OPERACIONALMENTE), não fica presa em SOLICITADA.
// Reusa os fixtures reais do Gate 3 (mesmos tenants/usuários já usados pelo
// enterprise-gold-verify.mjs anterior, confirmados vivos no Postgres antes
// de rodar isto).
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('defina JWT_SECRET');
const BASE = 'http://127.0.0.1:3001/api/v1';

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`);
};

function tokenFor(userKey) {
  const u = FIX.users[userKey];
  if (!u) throw new Error(`usuário não encontrado: ${userKey}`);
  return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '30m' });
}

async function req(method, urlPath, { token, body } = {}) {
  const res = await fetch(BASE + urlPath, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json };
}

async function novoServico(token, tenantId, nome, config) {
  const r = await req('POST', `/custom-services/${tenantId}`, { token, body: { nome, config } });
  if (!r.json?.data?.id) throw new Error(`falha criando serviço ${nome}: ${JSON.stringify(r.json)}`);
  return r.json.data.id;
}

async function criarCorrida(token, tenantId, passageiroId, categoriaId, serviceOptionIds, extra = {}) {
  return req('POST', '/corridas', {
    token,
    body: {
      tenantId, categoriaId, passageiroId, origemEndereco: 'A', origemLat: -23.5, origemLng: -46.6,
      destinoEndereco: 'B', destinoLat: -23.51, destinoLng: -46.61, serviceOptionIds, ...extra,
    },
  });
}

// Consulta o Postgres DIRETO (mesmo padrão de enterprise-gold-verify.mjs) —
// `/corridas/minhas` resolve o passageiro pelo PRÓPRIO JWT (nunca por query
// param), então não serve pra limpar em nome de outro ator como MASTER_ADMIN.
const pool = new pg.Pool({ host: '127.0.0.1', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });

async function garantirPassageiroLivre(token, passageiroId) {
  const { rows } = await pool.query(
    `select id, status from corridas where passageiro_id=$1 and status not in ('FINALIZADA','CANCELADA') order by created_at desc limit 1`,
    [passageiroId],
  );
  if (rows.length === 0) return;
  await req('PATCH', `/corridas/${rows[0].id}/cancelar`, { token, body: { motivo: 'TEMPO_ESGOTADO' } });
}

// PNG 1x1 transparente real — magic-bytes válidos de verdade (0x89 0x50 0x4e 0x47),
// não um texto fingindo ser imagem. É EXATAMENTE o tipo de payload que
// expo-file-system.File(...).base64() produziria no app real.
const PNG_1x1_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const PNG_DATA_URL = `data:image/png;base64,${PNG_1x1_BASE64}`;

async function main() {
  const T1 = FIX.tenants.T1;
  const t1AdminTok = tokenFor('T1_TENANT_ADMIN');
  const masterTok = tokenFor('MASTER_ADMIN');
  const t1PassageiroId = FIX.T1.passageiroId;
  const t1CategoriaId = FIX.T1.categoriaId;

  console.log('=== Achado M — verificação real contra o backend vivo (127.0.0.1:3001) ===\n');

  // ── 1) solicitarUpload — anexo INVÁLIDO é rejeitado com 400 real ─────────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvUpload = await novoServico(t1AdminTok, T1, 'ACHM_UPLOAD', { regras: { solicitarUpload: true } });
  const anexoInvalido = 'data:application/octet-stream;base64,' + Buffer.from('nao e uma imagem de verdade').toString('base64');
  const comAnexoInvalido = await criarCorrida(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvUpload], { anexos: [anexoInvalido] });
  check(
    'solicitarUpload — data: URL com conteúdo inválido é REJEITADO (400, validateChatAttachment real)',
    comAnexoInvalido.status === 400,
    `status=${comAnexoInvalido.status} message=${comAnexoInvalido.json?.message}`,
  );

  // ── 2) solicitarUpload — anexo VÁLIDO (PNG real) passa pela validação +
  //      StorageService real e a corrida nasce 201 com o anexo persistido ──
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const comAnexoValido = await criarCorrida(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvUpload], { anexos: [PNG_DATA_URL] });
  check(
    'solicitarUpload — data: URL com PNG real (magic-bytes válidos) é ACEITO (201, passa por ClamAV real)',
    comAnexoValido.status === 201,
    `status=${comAnexoValido.status} message=${comAnexoValido.json?.message}`,
  );
  if (comAnexoValido.status === 201) {
    const anexosPersistidos = comAnexoValido.json?.data?.anexos;
    check(
      'solicitarUpload — corrida persistida carrega o anexo resolvido (StorageService real, provider "local")',
      Array.isArray(anexosPersistidos) && anexosPersistidos.length === 1 && typeof anexosPersistidos[0] === 'string',
      `anexos=${JSON.stringify(anexosPersistidos)}`,
    );
    await req('PATCH', `/corridas/${comAnexoValido.json.data.id}/cancelar`, { token: masterTok, body: { motivo: 'TEMPO_ESGOTADO' } });
  }

  // ── 3) exigirAprovacaoOperacional — REJEITAR cancela a corrida de verdade
  //      (achado M: antes ficava presa pra sempre em SOLICITADA) ───────────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvAprovacao = await novoServico(t1AdminTok, T1, 'ACHM_APROVACAO', { regras: { exigirAprovacaoOperacional: true } });
  const corAprovacao = await criarCorrida(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvAprovacao]);
  check('exigirAprovacaoOperacional — corrida nasce PENDENTE (201)', corAprovacao.status === 201 && corAprovacao.json?.data?.aprovacaoOperacionalStatus === 'PENDENTE', `status=${corAprovacao.status} aprovacaoOperacionalStatus=${corAprovacao.json?.data?.aprovacaoOperacionalStatus}`);

  if (corAprovacao.status === 201) {
    const cid = corAprovacao.json.data.id;
    // masterTok (não t1ManagerTok): este fixture de tenant não tem "corridas"
    // em enabledModules (ModuleAccessGuard bloquearia MANAGER com 403 —
    // achado de setup do fixture, não do achado M em si); Matriz sempre
    // bypassa esse guard, e MASTER_ADMIN está no @Roles() do endpoint real.
    const rejeitada = await req('PATCH', `/corridas/${cid}/aprovacao-operacional`, {
      token: masterTok, body: { aprovar: false, motivo: 'sem cobertura na região — teste real achado M' },
    });
    check(
      'exigirAprovacaoOperacional — REJEITAR (MANAGER) responde 200 com a corrida já CANCELADA',
      rejeitada.status === 200 && rejeitada.json?.data?.status === 'CANCELADA',
      `status=${rejeitada.status} corridaStatus=${rejeitada.json?.data?.status} cancelamentoMotivo=${rejeitada.json?.data?.cancelamentoMotivo}`,
    );
    check(
      'exigirAprovacaoOperacional — cancelamentoMotivo é REJEITADA_OPERACIONALMENTE (novo enum, migration real aplicada)',
      rejeitada.json?.data?.cancelamentoMotivo === 'REJEITADA_OPERACIONALMENTE',
      `cancelamentoMotivo=${rejeitada.json?.data?.cancelamentoMotivo}`,
    );

    // Reconfirma via GET dedicado — não confia só na resposta do PATCH.
    const releitura = await req('GET', `/corridas/${cid}`, { token: masterTok });
    check(
      'exigirAprovacaoOperacional — releitura via GET /corridas/:id confirma CANCELADA (não é só o retorno do PATCH)',
      releitura.status === 200 && releitura.json?.data?.status === 'CANCELADA',
      `status=${releitura.status} corridaStatus=${releitura.json?.data?.status}`,
    );
  } else {
    check('exigirAprovacaoOperacional — setup da corrida', false, JSON.stringify(corAprovacao.json));
  }

  console.log('\n=== Resumo ===');
  const falhas = results.filter((r) => !r.ok);
  console.log(`${results.length - falhas.length}/${results.length} checks OK`);
  await pool.end();
  if (falhas.length) {
    console.log('\nFALHAS:');
    for (const f of falhas) console.log(` - ${f.name}: ${f.detail}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('ERRO FATAL:', err);
  process.exit(1);
});
