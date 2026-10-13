/* eslint-disable no-console */
// SAQUE AUTOMÁTICO — prova ponta a ponta (AppModule real + Postgres real).
//
// Tudo é código de produção — regras operacionais, roteamento de gateway,
// transação com lock da carteira, índices únicos, webhooks (WebhooksService),
// conciliação — exceto a REDE até o Asaas: o `fetch` para *.asaas.com é
// substituído por um Asaas falso controlado pelo cenário (nenhum PIX real sai,
// nem para o sandbox). Qualquer outro fetch segue para a rede normal.
//
// Fiel à produção: o app conecta como `techdriver_app` (privilégio mínimo,
// RLS ligado); o motorista chama no contexto RLS `posse` (o mesmo que o
// RlsInterceptor monta para um JWT DRIVER); webhooks e conciliação no contexto
// `rede` (o mesmo do @ContextoRlsDaRota do WebhooksController e do worker).
// Fixtures/conferência/limpeza por uma conexão SEPARADA de superusuário, num
// tenant descartável (removido no final, mesmo em falha).
//
//   APP_DB_USERNAME=techdriver_app APP_DB_PASSWORD=... SAQUE_CONCILIACAO_DESLIGADA=true \
//   ADMIN_DB_PASSWORD=<senha do superusuário> \
//   npx ts-node -r tsconfig-paths/register scripts/audit/saque-automatico/e2e.ts
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { SaqueAutomaticoService } from '../../../src/withdrawals/saque-automatico.service';
import { WebhooksService } from '../../../src/webhooks/webhooks.service';
import { executarComContexto, executarComoRede } from '../../../src/common/rls/rls-context';
import { TenantPaymentProvider } from '../../../src/payment-providers/entities/tenant-payment-provider.entity';
import { PaymentRoutingRule, ContextoNegocio, MetodoPagamento } from '../../../src/payment-providers/entities/payment-routing-rule.entity';
import { DriverPixKey, PixKeyType } from '../../../src/motoristas/entities/driver-pix-key.entity';
import { Wallet, WalletOwnerType } from '../../../src/wallets/entities/wallet.entity';

/* ─── Asaas falso (só a rede) ──────────────────────────────────────────── */
type ModoPost = 'PENDING' | 'DONE' | 'HTTP400' | 'HTTP500';
const asaas = {
  modoPost: 'PENDING' as ModoPost,
  statusGet: new Map<string, string>(),
  posts: 0,
  ultimoBody: null as any,
};
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : input?.url ?? String(input);
  if (!/^https:\/\/(sandbox\.)?(api\.)?asaas\.com\//.test(url)) return fetchOriginal(input, init);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const metodo = (init?.method ?? 'GET').toUpperCase();
  if (metodo === 'POST' && url.endsWith('/transfers')) {
    asaas.posts++;
    asaas.ultimoBody = JSON.parse(init.body);
    await new Promise((r) => setTimeout(r, 30)); // latência realista: alarga a janela de corrida
    if (asaas.modoPost === 'HTTP400') return json(400, { errors: [{ description: 'Chave Pix não encontrada.' }] });
    if (asaas.modoPost === 'HTTP500') return json(502, { error: 'bad gateway' });
    const id = `tra_${randomUUID().slice(0, 12)}`;
    asaas.statusGet.set(id, asaas.modoPost === 'DONE' ? 'DONE' : 'BANK_PROCESSING');
    return json(200, {
      id, status: asaas.modoPost === 'DONE' ? 'DONE' : 'BANK_PROCESSING', value: asaas.ultimoBody.value,
      externalReference: asaas.ultimoBody.externalReference,
      transactionReceiptUrl: asaas.modoPost === 'DONE' ? `https://sandbox.asaas.com/comprovantes/${id}` : null,
    });
  }
  const m = /\/transfers\/([^/?]+)$/.exec(url);
  if (metodo === 'GET' && m) {
    const st = asaas.statusGet.get(decodeURIComponent(m[1]));
    return st ? json(200, { id: m[1], status: st }) : json(404, { errors: [{ description: 'not found' }] });
  }
  return json(404, { errors: [{ description: `rota falsa não mapeada: ${metodo} ${url}` }] });
}) as typeof fetch;

/* ─── Placar ───────────────────────────────────────────────────────────── */
const resultados: Array<{ id: string; ok: boolean; detalhe: string }> = [];
function checar(id: string, ok: boolean, detalhe: string) {
  resultados.push({ id, ok, detalhe });
  console.error(`${ok ? 'PASS' : 'FAIL'} ${id} — ${detalhe}`);
}
async function esperaErro(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) { return (e as Error).message; }
}

async function main() {
  if (process.env.APP_DB_USERNAME !== 'techdriver_app') throw new Error('Rode com APP_DB_USERNAME=techdriver_app (papel de produção, sujeito a RLS).');
  if (process.env.SAQUE_CONCILIACAO_DESLIGADA !== 'true') throw new Error('Rode com SAQUE_CONCILIACAO_DESLIGADA=true (só o harness dispara a conciliação).');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const appDs = app.get(DataSource);
  // Conexão administrativa (fixtures, conferência, limpeza) — fora do app.
  const ds = new DataSource({
    type: 'postgres', host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5434),
    username: process.env.ADMIN_DB_USERNAME ?? 'techdriver', password: process.env.ADMIN_DB_PASSWORD, database: process.env.DB_NAME ?? 'techdriver_db',
  });
  await ds.initialize();
  const [{ usuario }] = await appDs.query(`SELECT current_user AS usuario`);
  if (usuario !== 'techdriver_app') throw new Error(`App conectado como ${usuario}, esperado techdriver_app`);
  const svcSaque = app.get(SaqueAutomaticoService);
  const svcWebhooks = app.get(WebhooksService);

  const tenantId = randomUUID();
  const tenantB = randomUUID();
  const sufixo = tenantId.slice(0, 8);
  const userId = randomUUID();
  const motoristaId = randomUUID();
  const WEBHOOK_TOKEN = `whk_${randomUUID()}`;
  let providerId = '';
  let providerOutroTenant = '';

  // Contextos RLS de produção.
  const comoMotorista = <T>(fn: () => Promise<T>) =>
    executarComContexto({ tipo: 'posse', tenantId, userId, papel: 'DRIVER', origem: 'e2e:app-motorista' }, fn);
  const rede = <T>(fn: () => Promise<T>) => executarComoRede('e2e:webhook-ou-worker', fn);
  const saques = {
    elegibilidadeComoMotorista: (u: string) => comoMotorista(() => svcSaque.elegibilidadeComoMotorista(u)),
    solicitarComoMotorista: (u: string, v: number, k?: string) => comoMotorista(() => svcSaque.solicitarComoMotorista(u, v, k)),
    conciliarPendentes: () => rede(() => svcSaque.conciliarPendentes()),
  };
  const webhooks = {
    handleProvider: (id: string, p: unknown, sig: string | undefined) => rede(() => svcWebhooks.handleProvider(id, p, sig)),
    handleAsaas: (p: any) => rede(() => svcWebhooks.handleAsaas(p)),
  };

  const carteira = async () => {
    const [w] = await ds.query(`SELECT balance::numeric b, balance_blocked::numeric bl FROM wallets WHERE owner_id=$1`, [motoristaId]);
    return { disp: Number(w.b), bloq: Number(w.bl) };
  };
  const setSaldo = (disp: number) => ds.query(`UPDATE wallets SET balance=$2, balance_blocked=0 WHERE owner_id=$1`, [motoristaId, disp]);
  const limparSaques = async () => {
    await ds.query(`DELETE FROM wallet_transactions WHERE reference_type='SAQUE_AUTOMATICO' AND tenant_id=$1`, [tenantId]);
    await ds.query(`DELETE FROM withdrawal_requests WHERE tenant_id=$1`, [tenantId]);
  };
  const txSaque = async (saqueId: string) => Number((await ds.query(
    `SELECT COUNT(*)::int n FROM wallet_transactions WHERE reference_id=$1 AND type='SAQUE'`, [saqueId]))[0].n);

  try {
    /* ─── Fixtures ─────────────────────────────────────────────────────── */
    for (const [id, nome] of [[tenantId, 'Saque E2E'], [tenantB, 'Saque E2E outro']] as const) {
      await ds.query(
        `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
         VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
        [id, nome, `saque-e2e-${id.slice(0, 8)}`, `saque-e2e-${id.slice(0, 8)}@x.test`, `Cidade ${id.slice(0, 8)}`],
      );
    }
    await ds.query(
      `INSERT INTO users (id,name,email,password_hash,role,tenant_id,created_at,updated_at)
       VALUES ($1,'Motorista Saque E2E',$2,'x','DRIVER',$3,now(),now())`,
      [userId, `mot-saque-${sufixo}@x.test`, tenantId],
    );
    await ds.query(
      `INSERT INTO motoristas (id,tenant_id,name,email,user_id,status,created_at,updated_at)
       VALUES ($1,$2,'Motorista Saque E2E',$3,$4,'ATIVO',now(),now())`,
      [motoristaId, tenantId, `mot-saque-${sufixo}@x.test`, userId],
    );
    // Pelas entidades do app (colunas criptografadas/transformers), como a Matriz faria.
    await rede(() => appDs.getRepository(Wallet).save({ ownerId: motoristaId, ownerType: WalletOwnerType.DRIVER, tenantId, balance: 0, balanceBlocked: 0 }));
    await rede(() => appDs.getRepository(DriverPixKey).save({ tenantId, driverId: motoristaId, keyType: PixKeyType.EMAIL, keyValue: `mot-saque-${sufixo}@x.test`, isPrincipal: true }));

    /* ─── 01: sem gateway de repasse → recusado ANTES de tocar no saldo ─ */
    await setSaldo(100);
    const eleg0 = await saques.elegibilidadeComoMotorista(userId);
    const erro01 = await esperaErro(saques.solicitarComoMotorista(userId, 30, 'k01'));
    const c01 = await carteira();
    checar('01-sem-gateway', !eleg0.apto && !!erro01?.includes('gateway de repasse') && c01.disp === 100 && c01.bloq === 0 && asaas.posts === 0,
      `elegível=${eleg0.apto}; erro="${erro01}"; carteira ${c01.disp}/${c01.bloq}; POSTs=${asaas.posts}`);

    // Gateway Asaas da franquia + regra SAQUE/TRANSFERENCIA apontando para ele.
    const prov = await rede(() => appDs.getRepository(TenantPaymentProvider).save({
      tenantId, nome: 'Asaas E2E saque', fornecedor: 'ASAAS', ambiente: 'Sandbox', status: 'ATIVO',
      secretKey: '$aact_e2e_falso', webhookSecret: WEBHOOK_TOKEN, servicos: [],
    } as Partial<TenantPaymentProvider>));
    providerId = prov.id;
    const provB = await rede(() => appDs.getRepository(TenantPaymentProvider).save({
      tenantId: tenantB, nome: 'Asaas E2E outro tenant', fornecedor: 'ASAAS', ambiente: 'Sandbox', status: 'ATIVO',
      secretKey: '$aact_e2e_falso_b', webhookSecret: `whk_${randomUUID()}`, servicos: [],
    } as Partial<TenantPaymentProvider>));
    providerOutroTenant = provB.id;
    await rede(() => appDs.getRepository(PaymentRoutingRule).save({
      tenantId, contexto: ContextoNegocio.SAQUE, metodoPagamento: MetodoPagamento.TRANSFERENCIA, gatewayPrioridade1: providerId, ativo: true,
    } as Partial<PaymentRoutingRule>));

    /* ─── 02: caminho feliz assíncrono — PENDING → webhook DONE → PAGO ─ */
    await setSaldo(100); asaas.modoPost = 'PENDING';
    const eleg = await saques.elegibilidadeComoMotorista(userId);
    const s02 = await saques.solicitarComoMotorista(userId, 30, 'k02');
    const c02a = await carteira();
    checar('02a-processando', eleg.apto && s02.status === 'PROCESSANDO' && !!s02.externalId && s02.automatico && c02a.disp === 70 && c02a.bloq === 30
      && asaas.ultimoBody?.operationType === 'PIX' && asaas.ultimoBody?.pixAddressKeyType === 'EMAIL' && asaas.ultimoBody?.externalReference === s02.id,
      `status=${s02.status}; externalId=${s02.externalId}; destino="${s02.destinoMascarado}"; carteira ${c02a.disp}/${c02a.bloq}; body.op=${asaas.ultimoBody?.operationType}`);
    checar('02b-destino-mascarado', !!s02.destinoMascarado && !s02.destinoMascarado.includes(`mot-saque-${sufixo}@x.test`),
      `destinoMascarado="${s02.destinoMascarado}"`);

    const payloadDone = { event: 'TRANSFER_DONE', transfer: { id: s02.externalId!, status: 'DONE', externalReference: s02.id, transactionReceiptUrl: 'https://sandbox.asaas.com/c/1' } };
    await webhooks.handleProvider(providerId, payloadDone, WEBHOOK_TOKEN);
    const [r02] = await ds.query(`SELECT status, comprovante_url FROM withdrawal_requests WHERE id=$1`, [s02.id]);
    const c02b = await carteira();
    checar('02c-webhook-pago', r02.status === 'PAGO' && !!r02.comprovante_url && c02b.disp === 70 && c02b.bloq === 0 && (await txSaque(s02.id)) === 1,
      `status=${r02.status}; carteira ${c02b.disp}/${c02b.bloq}; lançamentos SAQUE=${await txSaque(s02.id)}`);

    // Reentrega do mesmo webhook (Asaas reenvia) + webhook global: nada muda.
    await webhooks.handleProvider(providerId, payloadDone, WEBHOOK_TOKEN);
    await webhooks.handleAsaas(payloadDone as any);
    const c02c = await carteira();
    checar('02d-webhook-reentregue-idempotente', c02c.disp === 70 && c02c.bloq === 0 && (await txSaque(s02.id)) === 1,
      `carteira ${c02c.disp}/${c02c.bloq}; lançamentos SAQUE=${await txSaque(s02.id)}`);

    /* ─── 03: webhook forjado — token errado e gateway de outro tenant ─ */
    await setSaldo(100); await limparSaques();
    const s03 = await saques.solicitarComoMotorista(userId, 40, 'k03');
    const payloadFalso = { event: 'TRANSFER_DONE', transfer: { id: s03.externalId!, status: 'DONE', externalReference: s03.id } };
    const erroToken = await esperaErro(webhooks.handleProvider(providerId, payloadFalso, 'token-errado'));
    await esperaErro(webhooks.handleProvider(providerOutroTenant, payloadFalso, undefined));
    const [r03] = await ds.query(`SELECT status FROM withdrawal_requests WHERE id=$1`, [s03.id]);
    checar('03-webhook-forjado-rejeitado', r03.status === 'PROCESSANDO' && !!erroToken && (await txSaque(s03.id)) === 0,
      `status=${r03.status}; token errado → "${erroToken}"`);

    /* ─── 04: falha confirmada via webhook → FALHOU, saldo devolvido ─── */
    await webhooks.handleProvider(providerId, { event: 'TRANSFER_FAILED', transfer: { id: s03.externalId!, status: 'FAILED', failReason: 'Conta destino encerrada' } }, WEBHOOK_TOKEN);
    const [r04] = await ds.query(`SELECT status, motivo_falha FROM withdrawal_requests WHERE id=$1`, [s03.id]);
    const c04 = await carteira();
    checar('04-webhook-falhou-devolve', r04.status === 'FALHOU' && c04.disp === 100 && c04.bloq === 0 && (await txSaque(s03.id)) === 0,
      `status=${r04.status}; motivo="${r04.motivo_falha}"; carteira ${c04.disp}/${c04.bloq}`);

    /* ─── 05: gateway recusa na hora (4xx) → FALHOU, saldo devolvido ── */
    await setSaldo(100); await limparSaques(); asaas.modoPost = 'HTTP400';
    const s05 = await saques.solicitarComoMotorista(userId, 25, 'k05');
    const c05 = await carteira();
    checar('05-recusa-4xx', s05.status === 'FALHOU' && !!s05.motivoFalha?.includes('Chave Pix não encontrada') && c05.disp === 100 && c05.bloq === 0,
      `status=${s05.status}; motivo="${s05.motivoFalha}"; carteira ${c05.disp}/${c05.bloq}`);

    /* ─── 06: resposta incerta (5xx) → fica PROCESSANDO, nunca devolve às cegas ─ */
    await setSaldo(100); await limparSaques(); asaas.modoPost = 'HTTP500';
    const s06 = await saques.solicitarComoMotorista(userId, 20, 'k06');
    const c06 = await carteira();
    const conc06 = await saques.conciliarPendentes();
    const [r06] = await ds.query(`SELECT status FROM withdrawal_requests WHERE id=$1`, [s06.id]);
    checar('06-incerto-5xx', s06.status === 'PROCESSANDO' && s06.gatewayStatus === 'INDETERMINADO' && !s06.externalId && c06.disp === 80 && c06.bloq === 20
      && r06.status === 'PROCESSANDO',
      `status=${s06.status}/${s06.gatewayStatus}; carteira ${c06.disp}/${c06.bloq}; conciliação=${JSON.stringify(conc06)} (sem id externo: não resolve às cegas)`);

    /* ─── 07: confirmação síncrona (DONE na resposta) → PAGO direto ──── */
    await setSaldo(100); await limparSaques(); asaas.modoPost = 'DONE';
    const s07 = await saques.solicitarComoMotorista(userId, 15.5, 'k07');
    const c07 = await carteira();
    checar('07-sincrono-done', s07.status === 'PAGO' && c07.disp === 84.5 && c07.bloq === 0 && (await txSaque(s07.id)) === 1,
      `status=${s07.status}; carteira ${c07.disp}/${c07.bloq}`);

    /* ─── 08: conciliação (webhook perdido) → consulta o gateway → PAGO ─ */
    await setSaldo(100); await limparSaques(); asaas.modoPost = 'PENDING';
    const s08 = await saques.solicitarComoMotorista(userId, 10, 'k08');
    await ds.query(`UPDATE withdrawal_requests SET created_at = now() - interval '5 minutes' WHERE id=$1`, [s08.id]);
    const concPendente = await saques.conciliarPendentes();
    asaas.statusGet.set(s08.externalId!, 'DONE');
    await ds.query(`UPDATE withdrawal_requests SET ultima_conciliacao_em = now() - interval '5 minutes' WHERE id=$1`, [s08.id]);
    const concDone = await saques.conciliarPendentes();
    const [r08] = await ds.query(`SELECT status, tentativas_conciliacao FROM withdrawal_requests WHERE id=$1`, [s08.id]);
    const c08 = await carteira();
    checar('08-conciliacao', r08.status === 'PAGO' && Number(r08.tentativas_conciliacao) === 2 && concPendente.resolvidos === 0 && concDone.resolvidos >= 1
      && c08.disp === 90 && c08.bloq === 0 && (await txSaque(s08.id)) === 1,
      `1ª=${JSON.stringify(concPendente)} 2ª=${JSON.stringify(concDone)}; status=${r08.status}; tentativas=${r08.tentativas_conciliacao}; carteira ${c08.disp}/${c08.bloq}`);

    /* ─── 09: webhook × conciliação simultâneos → aplica UMA vez ──────── */
    await setSaldo(100); await limparSaques();
    const s09 = await saques.solicitarComoMotorista(userId, 12, 'k09');
    asaas.statusGet.set(s09.externalId!, 'DONE');
    await ds.query(`UPDATE withdrawal_requests SET created_at = now() - interval '5 minutes' WHERE id=$1`, [s09.id]);
    const p09 = { event: 'TRANSFER_DONE', transfer: { id: s09.externalId!, status: 'DONE', externalReference: s09.id } };
    await Promise.allSettled([
      ...Array.from({ length: 6 }, () => webhooks.handleProvider(providerId, p09, WEBHOOK_TOKEN)),
      saques.conciliarPendentes(),
      webhooks.handleAsaas(p09 as any),
    ]);
    const c09 = await carteira();
    checar('09-webhook-x-conciliacao', c09.disp === 88 && c09.bloq === 0 && (await txSaque(s09.id)) === 1,
      `carteira ${c09.disp}/${c09.bloq}; lançamentos SAQUE=${await txSaque(s09.id)}`);

    /* ─── 10: duplo clique — 10 pedidos simultâneos com a MESMA chave ─ */
    await setSaldo(100); await limparSaques(); asaas.posts = 0;
    const r10 = await Promise.allSettled(Array.from({ length: 10 }, () => saques.solicitarComoMotorista(userId, 30, 'k10-mesma')));
    const ids10 = new Set(r10.filter((x): x is PromiseFulfilledResult<any> => x.status === 'fulfilled').map((x) => x.value.id));
    const [{ n: n10 }] = await ds.query(`SELECT COUNT(*)::int n FROM withdrawal_requests WHERE driver_id=$1`, [motoristaId]);
    const c10 = await carteira();
    checar('10-idempotencia-concorrente', ids10.size === 1 && Number(n10) === 1 && asaas.posts === 1 && c10.disp === 70 && c10.bloq === 30,
      `ids distintos=${ids10.size}; linhas=${n10}; POSTs ao gateway=${asaas.posts}; carteira ${c10.disp}/${c10.bloq}; rejeitados=${r10.filter((x) => x.status === 'rejected').length}`);

    /* ─── 11: corrida de saldo — 12 saques de 30 simultâneos, saldo 100 ─ */
    await setSaldo(100); await limparSaques(); asaas.posts = 0;
    const r11 = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => saques.solicitarComoMotorista(userId, 30, `k11-${i}`)));
    const oks = r11.filter((x) => x.status === 'fulfilled').length;
    const recusas = r11.filter((x): x is PromiseRejectedResult => x.status === 'rejected').map((x) => (x.reason as Error).message);
    const c11 = await carteira();
    const [{ s: soma11 }] = await ds.query(`SELECT COALESCE(SUM(amount),0)::numeric s FROM withdrawal_requests WHERE driver_id=$1`, [motoristaId]);
    checar('11-corrida-de-saldo', oks === 3 && c11.disp === 10 && c11.bloq === 90 && Number(soma11) === 90 && c11.disp + c11.bloq === 100
      && recusas.every((m) => m.startsWith('Saldo insuficiente')),
      `aceitos=${oks}; recusados=${recusas.length}; carteira ${c11.disp}/${c11.bloq} (conservação=${c11.disp + c11.bloq}); POSTs=${asaas.posts}`);

    /* ─── 12: validações de entrada ─────────────────────────────────── */
    await setSaldo(100); await limparSaques();
    const e12 = await Promise.all([
      esperaErro(saques.solicitarComoMotorista(userId, 150, 'k12a')),
      esperaErro(saques.solicitarComoMotorista(userId, 10.123, 'k12b')),
      esperaErro(saques.solicitarComoMotorista(userId, -5, 'k12c')),
      esperaErro(saques.solicitarComoMotorista(userId, 10, "k12'; drop table x--")),
    ]);
    const c12 = await carteira();
    checar('12-validacoes', e12.every(Boolean) && e12[0]!.startsWith('Saldo insuficiente') && c12.disp === 100 && c12.bloq === 0,
      e12.map((m) => `"${m}"`).join(' | '));

    /* ─── 13: saldo negativo (comissão de corrida em dinheiro) ──────── */
    await setSaldo(-20);
    const eleg13 = await saques.elegibilidadeComoMotorista(userId);
    const e13 = await esperaErro(saques.solicitarComoMotorista(userId, 5, 'k13'));
    checar('13-saldo-negativo', !eleg13.apto && !!eleg13.motivo?.includes('negativo') && !!e13?.includes('negativo'),
      `motivo="${eleg13.motivo}"`);
  } finally {
    await ds.query(`DELETE FROM wallet_transactions WHERE tenant_id = ANY($1)`, [[tenantId, tenantB]]).catch(() => undefined);
    await ds.query(`DELETE FROM withdrawal_requests WHERE tenant_id = ANY($1)`, [[tenantId, tenantB]]).catch(() => undefined);
    await ds.query(`DELETE FROM notifications WHERE user_id=$1`, [userId]).catch(() => undefined);
    await ds.query(`DELETE FROM payment_routing_rules WHERE tenant_id = ANY($1)`, [[tenantId, tenantB]]).catch(() => undefined);
    await ds.query(`DELETE FROM tenant_payment_providers WHERE tenant_id = ANY($1)`, [[tenantId, tenantB]]).catch(() => undefined);
    await ds.query(`DELETE FROM driver_pix_keys WHERE driver_id=$1`, [motoristaId]).catch(() => undefined);
    await ds.query(`DELETE FROM wallets WHERE owner_id=$1`, [motoristaId]).catch(() => undefined);
    await ds.query(`DELETE FROM motoristas WHERE id=$1`, [motoristaId]).catch(() => undefined);
    await ds.query(`DELETE FROM users WHERE id=$1`, [userId]).catch(() => undefined);
    await ds.query(`DELETE FROM tenants WHERE id = ANY($1)`, [[tenantId, tenantB]]).catch(() => undefined);
    await ds.destroy();
    await app.close();
  }

  const falhas = resultados.filter((r) => !r.ok);
  console.error(`\nRESULTADO: ${resultados.length - falhas.length}/${resultados.length} verificações aprovadas${falhas.length ? ` — FALHAS: ${falhas.map((f) => f.id).join(', ')}` : ''}.`);
  process.exit(falhas.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
