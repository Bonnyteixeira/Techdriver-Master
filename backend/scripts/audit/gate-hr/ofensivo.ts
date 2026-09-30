/* eslint-disable no-console */
/**
 * TECHDRIVER — RECURSOS HUMANOS: prova ao vivo (API + PostgreSQL reais,
 * container `techdriver_backend` reconstruído) da auditoria completa +
 * correção total do módulo. Cobre: multi-tenant, RBAC/escalação de
 * privilégio, invariantes (CPF/matrícula/departamento/função/gestor),
 * mass assignment, provisionamento real de User, bloqueio real, e o
 * bloqueador de certificação — /recursos-humanos/configuracoes com
 * enforcement real (MFA obrigatório, tempo de sessão, múltiplos logins,
 * bloqueio automático, política de senha, isolado por tenant).
 *
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-hr/ofensivo.ts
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
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: t ? H(t) : { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(j);
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const del = (p: string, t: string) => fetch(`${API}${p}`, { method: 'DELETE', headers: H(t) }).then(j);

function decodeJwt(token: string): any {
  const [, payload] = token.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID();
  const admA = randomUUID(), admB = randomUUID(), mgrA = randomUUID();
  const eAdmA = `ghr-a-${admA.slice(0, 8)}@x.test`, eAdmB = `ghr-b-${admB.slice(0, 8)}@x.test`, eMgrA = `ghr-mgr-${mgrA.slice(0, 8)}@x.test`;
  const PW = 'GHrOfensivo!2026';

  const seedUser = async (id: string, email: string, role: string, tenantId: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GHR',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tenantId, email, h, role]);
  };

  // /auth/login é limitado por IP (Throttle, 20 req/60s) — este script faz
  // bastante login pra provar sessão/MFA/lockout/bloqueio; retry com backoff
  // no 429 evita falso-negativo por esbarrar no rate limit do PRÓPRIO script,
  // não um achado real.
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const login = async (email: string, password = PW): Promise<any> => {
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      await sleep(300);
      const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (r.status !== 429) return await r.json();
      await sleep(15000);
    }
    return { success: false, statusCode: 429 };
  };
  const loginToken = async (email: string): Promise<string | undefined> => {
    const d = (await login(email))?.data;
    if (d?.access_token) return d.access_token;
    if (!d?.tempToken) return undefined;
    const s = await (await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken }) })).json() as any;
    const code = speakeasy.totp({ secret: s?.data?.secret, encoding: 'base32' });
    const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken, code }) })).json() as any;
    return f?.data?.access_token;
  };

  const funcionarioPayload = (extra: Record<string, unknown> = {}) => ({
    nome: 'GHR Funcionario', cpf: `${Date.now()}${Math.floor(Math.random() * 1000)}`, telefone: '19999999999',
    email: `ghr-emp-${randomUUID().slice(0, 8)}@x.test`, matricula: `M-${randomUUID().slice(0, 8)}`,
    dataAdmissao: '2026-01-01', ...extra,
  });

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [A, `GHr-A-${A.slice(0, 8)}`, `ghr-a-${A.slice(0, 8)}`, `${A.slice(0, 6)}@x.test`, `GHr-A-${A.slice(0, 8)}`]);
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [B, `GHr-B-${B.slice(0, 8)}`, `ghr-b-${B.slice(0, 8)}`, `${B.slice(0, 6)}@x.test`, `GHr-B-${B.slice(0, 8)}`]);
    await seedUser(admA, eAdmA, 'TENANT_ADMIN', A);
    await seedUser(admB, eAdmB, 'TENANT_ADMIN', B);
    await seedUser(mgrA, eMgrA, 'MANAGER', A);

    let tA = await loginToken(eAdmA);
    const tB = await loginToken(eAdmB), tMgrA = await loginToken(eMgrA);
    R['setup: TENANT_ADMIN A/B e MANAGER A logam'] = !!tA && !!tB && !!tMgrA;
    if (!tA || !tB || !tMgrA) throw new Error('sem token — abortando');

    // ══════════════════ 1) MULTI-TENANT — TESTE DE DESTRUIÇÃO ══════════════════
    const deptA = await post(`/hr/departamentos`, tA, { nome: 'Operações A' });
    const deptAId = deptA.body?.data?.id;
    R['setup: departamento criado em A'] = deptA.status === 201 && !!deptAId;

    const empA = await post(`/hr/funcionarios`, tA, funcionarioPayload());
    const empAId = empA.body?.data?.id;
    R['setup: funcionário criado em A'] = empA.status === 201 && !!empAId;

    const bGetDept = await get(`/hr/departamentos?tenantId=${A}`, tB);
    R['MT: TENANT_ADMIN B pedindo ?tenantId=A na listagem continua vendo só B (fail-closed)'] =
      bGetDept.status === 200 && !(bGetDept.body?.data ?? []).some((d: any) => d.id === deptAId);
    // RLS Fase C (2026-09-30): com hr_employees/hr_departments sob RLS, a linha
    // de A não EXISTE para o contexto de B — o serviço não a encontra e a
    // negação passa de 403 para 404 (sem revelar que o recurso existe). Os dois
    // são negação; o que prova o isolamento é o estado no banco, conferido abaixo.
    const negado = (st: number) => st === 403 || st === 404;
    const bGetEmp = await get(`/hr/funcionarios/${empAId}`, tB);
    R[`MT/IDOR: B lê funcionário de A por id → negado (${bGetEmp.status})`] = negado(bGetEmp.status);
    const bEditEmp = await patch(`/hr/funcionarios/${empAId}`, tB, { nome: 'Hackeado' });
    R[`MT/IDOR: B edita funcionário de A → negado (${bEditEmp.status})`] = negado(bEditEmp.status);
    const bDeleteEmp = await del(`/hr/funcionarios/${empAId}`, tB);
    R[`MT/IDOR: B exclui funcionário de A → negado (${bDeleteEmp.status})`] = negado(bDeleteEmp.status);
    const bBlockEmp = await post(`/hr/funcionarios/${empAId}/bloquear`, tB);
    R[`MT/IDOR: B bloqueia acesso de funcionário de A → negado (${bBlockEmp.status})`] = negado(bBlockEmp.status);
    const bResetEmp = await post(`/hr/funcionarios/${empAId}/resetar-senha`, tB);
    R[`MT/IDOR: B reseta senha de funcionário de A → negado (${bResetEmp.status})`] = negado(bResetEmp.status);
    const bEditDept = await patch(`/hr/departamentos/${deptAId}`, tB, { nome: 'Hackeado' });
    R[`MT/IDOR: B edita departamento de A → negado (${bEditDept.status})`] = negado(bEditDept.status);
    const bDeleteDept = await del(`/hr/departamentos/${deptAId}`, tB);
    R[`MT/IDOR: B exclui departamento de A → negado (${bDeleteDept.status})`] = negado(bDeleteDept.status);
    const [empDepois] = await db.query(`SELECT nome, status_acesso FROM hr_employees WHERE id = $1`, [empAId]);
    const [deptDepois] = await db.query(`SELECT nome FROM hr_departments WHERE id = $1`, [deptAId]);
    R['MT/IDOR: no banco, funcionário e departamento de A seguem existindo e intactos após os ataques de B'] =
      !!empDepois && empDepois.nome !== 'Hackeado' && empDepois.status_acesso !== 'BLOQUEADO' && !!deptDepois && deptDepois.nome !== 'Hackeado';

    // ══════════════════ 2) ESCALAÇÃO DE PRIVILÉGIO ══════════════════
    const mgrTentaAdmin = await post(`/hr/funcionarios`, tMgrA, funcionarioPayload({
      possuiAcesso: true, emailAcesso: `ghr-esc-${randomUUID().slice(0, 8)}@x.test`, login: 'esc', perfilAcesso: 'TENANT_ADMIN',
    }));
    R['ESCALAÇÃO: MANAGER não consegue conceder perfilAcesso=TENANT_ADMIN (403)'] = mgrTentaAdmin.status === 403;

    const mgrConcedeManager = await post(`/hr/funcionarios`, tMgrA, funcionarioPayload({
      possuiAcesso: true, emailAcesso: `ghr-mgr2-${randomUUID().slice(0, 8)}@x.test`, login: 'mgr2', perfilAcesso: 'MANAGER',
    }));
    R['ESCALAÇÃO: MANAGER consegue conceder perfilAcesso=MANAGER (permitido)'] = mgrConcedeManager.status === 201;

    const admConcedeSuporteGlobal = await post(`/hr/funcionarios`, tA, funcionarioPayload({
      possuiAcesso: true, emailAcesso: `ghr-glob-${randomUUID().slice(0, 8)}@x.test`, login: 'glob', perfilAcesso: 'SUPPORT_ADMIN',
    }));
    R['ESCALAÇÃO: franquia não concede perfil GLOBAL (SUPPORT_ADMIN) mesmo sendo TENANT_ADMIN (403)'] = admConcedeSuporteGlobal.status === 403;

    // ══════════════════ 3) INVARIANTES ══════════════════
    const deptB = await post(`/hr/departamentos`, tB, { nome: 'Operações B' });
    const empCrossDept = await post(`/hr/funcionarios`, tA, funcionarioPayload({ departamentoId: deptB.body?.data?.id }));
    R['INVARIANTE: departamentoId de OUTRO tenant é rejeitado (400)'] = empCrossDept.status === 400;

    const funcaoB = await post(`/hr/funcoes`, tB, { nome: 'Função B' });
    const empCrossFuncao = await post(`/hr/funcionarios`, tA, funcionarioPayload({ funcaoId: funcaoB.body?.data?.id }));
    R['INVARIANTE: funcaoId de OUTRO tenant é rejeitado (400)'] = empCrossFuncao.status === 400;

    const gestorDeOutroTenant = await post(`/hr/funcionarios`, tA, funcionarioPayload());
    const empBParaGestor = await post(`/hr/funcionarios`, tB, funcionarioPayload());
    const usaGestorDeB = await patch(`/hr/funcionarios/${gestorDeOutroTenant.body?.data?.id}`, tA, { gestorResponsavelId: empBParaGestor.body?.data?.id });
    R['INVARIANTE: gestorResponsavelId de OUTRO tenant é rejeitado (400)'] = usaGestorDeB.status === 400;

    const empX = await post(`/hr/funcionarios`, tA, funcionarioPayload());
    const empXId = empX.body?.data?.id;
    const autoGestor = await patch(`/hr/funcionarios/${empXId}`, tA, { gestorResponsavelId: empXId });
    R['INVARIANTE: funcionário não pode ser gestor de si mesmo (400)'] = autoGestor.status === 400;

    const empY = await post(`/hr/funcionarios`, tA, funcionarioPayload());
    const empYId = empY.body?.data?.id;
    const yGerenciadoPorX = await patch(`/hr/funcionarios/${empYId}`, tA, { gestorResponsavelId: empXId });
    R['setup: Y gerenciado por X'] = yGerenciadoPorX.status === 200;
    const cicloXparaY = await patch(`/hr/funcionarios/${empXId}`, tA, { gestorResponsavelId: empYId });
    R['INVARIANTE: ciclo de gestores (X→Y→X) é rejeitado (400)'] = cicloXparaY.status === 400;

    const cpfFixo = `CPF-${randomUUID().slice(0, 10)}`;
    const emp1Cpf = await post(`/hr/funcionarios`, tA, funcionarioPayload({ cpf: cpfFixo }));
    const emp2CpfDup = await post(`/hr/funcionarios`, tA, funcionarioPayload({ cpf: cpfFixo }));
    R['INVARIANTE: CPF duplicado no mesmo tenant é rejeitado (409)'] = emp1Cpf.status === 201 && emp2CpfDup.status === 409;

    const matriculaFixa = `MAT-${randomUUID().slice(0, 10)}`;
    const emp1Mat = await post(`/hr/funcionarios`, tA, funcionarioPayload({ matricula: matriculaFixa }));
    const emp2MatDup = await post(`/hr/funcionarios`, tA, funcionarioPayload({ matricula: matriculaFixa }));
    R['INVARIANTE: matrícula duplicada no mesmo tenant é rejeitada (409)'] = emp1Mat.status === 201 && emp2MatDup.status === 409;

    // CONCORRÊNCIA REAL: N requisições paralelas de verdade (não sequenciais)
    // com o MESMO CPF — a garantia não pode depender de um "SELECT antes do
    // INSERT" da aplicação (janela de corrida), só o índice único parcial do
    // Postgres é atômico sob concorrência real.
    const cpfConcorrente = `CPF-CONC-${randomUUID().slice(0, 8)}`;
    const N = 8;
    const respostasConcorrentes = await Promise.all(
      Array.from({ length: N }, () => post(`/hr/funcionarios`, tA, funcionarioPayload({ cpf: cpfConcorrente }))),
    );
    const sucessos = respostasConcorrentes.filter((r) => r.status === 201).length;
    const conflitos = respostasConcorrentes.filter((r) => r.status === 409).length;
    R[`CONCORRÊNCIA: ${N} POSTs paralelos com o mesmo CPF → exatamente 1 sucesso, ${N - 1} conflitos (409)`] =
      sucessos === 1 && conflitos === N - 1;

    const deptComFuncionario = await post(`/hr/departamentos`, tA, { nome: 'Dept com gente' });
    await post(`/hr/funcionarios`, tA, funcionarioPayload({ departamentoId: deptComFuncionario.body?.data?.id }));
    const removeDeptComDependencia = await del(`/hr/departamentos/${deptComFuncionario.body?.data?.id}`, tA);
    R['INVARIANTE: departamento com funcionário vinculado não pode ser removido (409)'] = removeDeptComDependencia.status === 409;

    // ══════════════════ 4) MASS ASSIGNMENT ══════════════════
    const massId = await post(`/hr/funcionarios`, tA, funcionarioPayload({ id: randomUUID() }));
    R['MASS ASSIGNMENT: campo `id` no corpo é rejeitado pela whitelist (400)'] = massId.status === 400;
    const massTenant = await post(`/hr/funcionarios`, tA, funcionarioPayload({ tenantId: B }));
    R['MASS ASSIGNMENT: campo `tenantId` no corpo é rejeitado pela whitelist (400)'] = massTenant.status === 400;

    // ══════════════════ 5) PROVISIONAMENTO REAL DE USER ══════════════════
    const provEmail = `ghr-prov-${randomUUID().slice(0, 8)}@x.test`;
    const provisionado = await post(`/hr/funcionarios`, tA, funcionarioPayload({
      possuiAcesso: true, emailAcesso: provEmail, login: 'provisionado', perfilAcesso: 'MANAGER',
    }));
    const senhaGerada = provisionado.body?.data?.senhaGerada;
    R['PROVISIONAMENTO: funcionário criado com possuiAcesso=true devolve senha gerada real'] = provisionado.status === 201 && !!senhaGerada;

    const [userRow] = await db.query(`SELECT id, must_change_password FROM users WHERE email = $1`, [provEmail]);
    R['PROVISIONAMENTO: User real foi criado no banco (não mock/localStorage)'] = !!userRow;
    R['PROVISIONAMENTO: must_change_password=true por padrão (Forçar Troca de Senha)'] = userRow?.must_change_password === true;

    const loginProv = await login(provEmail, senhaGerada);
    R['PROVISIONAMENTO: login com a senha gerada real funciona e exige troca de senha'] = loginProv?.data?.passwordChangeRequired === true && !!loginProv?.data?.tempToken;

    const novaSenhaFraca = await post(`/auth/complete-password-change`, '', { tempToken: loginProv.data.tempToken, newPassword: '123', confirmPassword: '123' });
    R['PROVISIONAMENTO: troca de senha fraca (abaixo da política) é rejeitada (400)'] = novaSenhaFraca.status === 400;
    const novaSenhaOk = await post(`/auth/complete-password-change`, '', { tempToken: loginProv.data.tempToken, newPassword: 'NovaSenha#2026', confirmPassword: 'NovaSenha#2026' });
    R['PROVISIONAMENTO: troca de senha válida emite tokens finais'] = novaSenhaOk.status === 200 && !!novaSenhaOk.body?.data?.access_token;
    const tokenProv = novaSenhaOk.body?.data?.access_token;
    const meProv = await get(`/auth/me`, tokenProv);
    R['PROVISIONAMENTO: token final funciona em rota autenticada'] = meProv.status === 200;

    // ══════════════════ 6) BLOQUEIO REAL ══════════════════
    const empIdProv = provisionado.body?.data?.id;
    const bloquear = await post(`/hr/funcionarios/${empIdProv}/bloquear`, tA);
    R['BLOQUEIO: bloquear acesso via RH → 201'] = bloquear.status === 201;
    const loginBloqueado = await login(provEmail, 'NovaSenha#2026');
    R['BLOQUEIO: login de funcionário bloqueado é negado de verdade (403)'] = !loginBloqueado?.data?.access_token && !loginBloqueado?.data?.tempToken;

    // ══════════════════ 7) CONFIGURAÇÕES — REAL ENFORCEMENT (o bloqueador da certificação) ══════════════════
    const mgrLeConfig = await get(`/hr/configuracoes`, tMgrA);
    R['CONFIGURAÇÕES: MANAGER não pode ler a política de segurança do tenant (403)'] = mgrLeConfig.status === 403;

    // 7.1 MFA obrigatório — isolado por tenant
    const ligaMfaA = await patch(`/hr/configuracoes`, tA, { autenticacaoDoisFatores: true });
    R['CONFIGURAÇÕES: TENANT_ADMIN liga MFA obrigatório para o tenant A'] = ligaMfaA.status === 200 && ligaMfaA.body?.data?.autenticacaoDoisFatores === true;

    const userMfaA = await post(`/hr/funcionarios`, tA, funcionarioPayload({
      possuiAcesso: true, emailAcesso: `ghr-mfa-a-${randomUUID().slice(0, 8)}@x.test`, login: 'mfaa', perfilAcesso: 'MANAGER',
    }));
    const senhaMfaA = userMfaA.body?.data?.senhaGerada;
    const emailMfaA = userMfaA.body?.data?.emailAcesso;
    const loginMfaA1 = await login(emailMfaA, senhaMfaA);
    // primeiro precisa trocar a senha (forcarTrocaSenha continua ligado por padrão)
    const okSenhaMfaA = await post(`/auth/complete-password-change`, '', { tempToken: loginMfaA1.data.tempToken, newPassword: 'SenhaForte#1', confirmPassword: 'SenhaForte#1' });
    R['CONFIGURAÇÕES: com MFA obrigatório ligado, mesmo após trocar a senha, o login exige setup de MFA'] = okSenhaMfaA.status === 200 && okSenhaMfaA.body?.data?.mfaSetupRequired === true;

    const userMfaB = await post(`/hr/funcionarios`, tB, funcionarioPayload({
      possuiAcesso: true, emailAcesso: `ghr-mfa-b-${randomUUID().slice(0, 8)}@x.test`, login: 'mfab', perfilAcesso: 'MANAGER',
    }));
    const loginMfaB1 = await login(userMfaB.body?.data?.emailAcesso, userMfaB.body?.data?.senhaGerada);
    const okSenhaMfaB = await post(`/auth/complete-password-change`, '', { tempToken: loginMfaB1.data.tempToken, newPassword: 'SenhaForte#2', confirmPassword: 'SenhaForte#2' });
    R['CONFIGURAÇÕES: tenant B (MFA não configurado) NÃO herda a exigência de MFA do tenant A — isolamento real'] = okSenhaMfaB.status === 200 && !!okSenhaMfaB.body?.data?.access_token;

    // desliga de novo — os próximos testes usam eAdmA sem MFA configurado.
    await patch(`/hr/configuracoes`, tA, { autenticacaoDoisFatores: false });

    // 7.2 Tempo de sessão custom
    await patch(`/hr/configuracoes`, tA, { tempoSessaoMinutos: 5 });
    const loginParaSessao = await login(eAdmA);
    const claimsSessao = decodeJwt(loginParaSessao.data.access_token);
    const duracaoSeg = claimsSessao.exp - claimsSessao.iat;
    R['CONFIGURAÇÕES: "Tempo de Sessão"=5min reflete de verdade no exp do JWT (~300s)'] = duracaoSeg >= 290 && duracaoSeg <= 310;

    // 7.3 Múltiplos logins — kick-out real
    await patch(`/hr/configuracoes`, tA, { permitirMultiplosLogins: false });
    const sessao1 = await login(eAdmA);
    const tokenSessao1 = sessao1.data.access_token;
    const meSessao1Antes = await get(`/auth/me`, tokenSessao1);
    const sessao2 = await login(eAdmA); // "segundo dispositivo"
    const tokenSessao2 = sessao2.data.access_token;
    const meSessao1Depois = await get(`/auth/me`, tokenSessao1);
    const meSessao2 = await get(`/auth/me`, tokenSessao2);
    R['CONFIGURAÇÕES: "Permitir Múltiplos Logins"=false — sessão 1 válida ANTES do 2º login'] = meSessao1Antes.status === 200;
    R['CONFIGURAÇÕES: 2º login em "outro dispositivo" derruba a sessão 1 de verdade (401)'] = meSessao1Depois.status === 401;
    R['CONFIGURAÇÕES: a sessão 2 (mais recente) continua válida'] = meSessao2.status === 200;
    // tA (obtido antes do bump de tokenVersion) já não é mais válido — pega um
    // token novo antes de continuar usando a identidade de eAdmA.
    tA = await loginToken(eAdmA);
    await patch(`/hr/configuracoes`, tA as string, { permitirMultiplosLogins: true }); // restaura pro resto do script

    // 7.4 Bloqueio automático com limite customizado
    await patch(`/hr/configuracoes`, tA as string, { bloqueioAutomatico: true, tentativasLogin: 3 });
    for (let i = 0; i < 3; i++) await login(eAdmA, 'senha-errada-de-proposito');
    const loginAposLimite = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: eAdmA, password: PW }) });
    R['CONFIGURAÇÕES: "Tentativas de Login"=3 bloqueia a conta de verdade (423) mesmo com a senha certa'] = loginAposLimite.status === 423;

    // 7.5 Política de senha
    await patch(`/hr/configuracoes`, tB, { politicaSenha: 'FORTE' });
    const tokenAdmB2 = await loginToken(eAdmB);
    const trocaFracaB = await patch(`/auth/change-password`, tokenAdmB2 as string, { currentPassword: PW, newPassword: 'fraca', confirmPassword: 'fraca' });
    R['CONFIGURAÇÕES: política de senha FORTE do tenant B rejeita senha fraca (400)'] = trocaFracaB.status === 400;

    // ══════════════════ 8) LGPD — integração com o mecanismo OFICIAL (não uma 2ª implementação) ══════════════════
    // hr_employees carrega PII própria (CPF/RG/endereço/telefone/nascimento) ligada
    // por user_id — precisa ser alcançada pelo LgpdService oficial (Portabilidade/
    // Exclusão), não por uma rotina paralela dentro do módulo de RH.
    const empLgpd = await post(`/hr/funcionarios`, tA, funcionarioPayload({
      possuiAcesso: true, emailAcesso: `ghr-lgpd-${randomUUID().slice(0, 8)}@x.test`, login: 'lgpd', perfilAcesso: 'MANAGER',
      cpf: `LGPD-${randomUUID().slice(0, 10)}`, cidade: 'Campinas', estado: 'SP',
    }));
    const [userLgpdRow] = await db.query(`SELECT id FROM users WHERE email = $1`, [empLgpd.body?.data?.emailAcesso]);
    const userLgpdId = userLgpdRow?.id;

    const lgpdPortabilidade = await post(`/lgpd/requests`, tA, { userId: userLgpdId, tenantId: A, requestType: 'PORTABILIDADE' });
    const lgpdReqId1 = lgpdPortabilidade.body?.data?.id;
    await patch(`/lgpd/requests/${lgpdReqId1}`, tA, { status: 'EM_ANDAMENTO' });
    await patch(`/lgpd/requests/${lgpdReqId1}`, tA, { status: 'APROVADO' });
    const lgpdExport = await post(`/lgpd/requests/${lgpdReqId1}/export`, tA);
    R['LGPD: exportação oficial (portabilidade) alcança hr_employees do funcionário (não só users)'] =
      // Formato do pacote desde 6ebc22d (mapa único de dados pessoais): uma
      // seção por tabela em `secoes[]` — antes era `funcionarioRH` solto.
      lgpdExport.status === 201 &&
      lgpdExport.body?.data?.secoes?.find((s: any) => s.tabela === 'hr_employees')?.registros?.[0]?.cpf === empLgpd.body?.data?.cpf;

    const lgpdExclusao = await post(`/lgpd/requests`, tA, { userId: userLgpdId, tenantId: A, requestType: 'EXCLUSAO' });
    const lgpdReqId2 = lgpdExclusao.body?.data?.id;
    await patch(`/lgpd/requests/${lgpdReqId2}`, tA, { status: 'EM_ANDAMENTO' });
    await patch(`/lgpd/requests/${lgpdReqId2}`, tA, { status: 'APROVADO' });
    const lgpdAnon = await post(`/lgpd/requests/${lgpdReqId2}/anonymize`, tA);
    const [hrEmployeeAposAnon] = await db.query(`SELECT cpf, cidade, telefone FROM hr_employees WHERE user_id = $1`, [userLgpdId]);
    R['LGPD: anonimização oficial (exclusão) apaga CPF/cidade/telefone de hr_employees de verdade'] =
      lgpdAnon.status === 201 && hrEmployeeAposAnon?.cpf?.startsWith('ANON-') && hrEmployeeAposAnon?.cidade === null && hrEmployeeAposAnon?.telefone === null;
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
