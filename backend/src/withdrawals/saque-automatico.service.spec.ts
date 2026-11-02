import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { SaqueAutomaticoService } from './saque-automatico.service';
import { WithdrawalRequest, WithdrawalStatus } from './entities/withdrawal-request.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { DriverBankAccount } from '../motoristas/entities/driver-bank-account.entity';
import { DriverDailyPayment } from '../billing-plans/entities/driver-daily-payment.entity';
import { DriverSubscription } from '../billing-plans/entities/driver-subscription.entity';
import { DriverDocument } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { TransferenciaRecusadaError } from '../payment-providers/interfaces/payment-provider.interface';

/*
 * Saque automático — estado em memória que imita o que importa do Postgres:
 * UPDATE condicional (WHERE id AND status) devolve affected 0/1, a carteira
 * guarda balance/balanceBlocked e as transações SAQUE ficam registradas.
 * A prova de concorrência/locks/índices únicos roda contra o Postgres real
 * (backend/scripts/audit/saque-automatico).
 */

const MOTORISTA: Partial<Motorista> = { id: 'm1', userId: 'u1', tenantId: 't1', status: MotoristaSatus.ATIVO, pixKey: null as any, pixKeyType: null as any };
const REGRA_LIVRE = {
  limiteDiario: null, limiteSemanal: null, limiteMensal: null, quantidadeMaximaSaques: null,
  horarioInicioSaque: null, horarioFimSaque: null,
  bloqueioContaSuspensa: true, bloqueioDiariaAtrasada: false, bloqueioAssinaturaVencida: false, bloqueioSemDocumento: false,
};

let estado: { wallet: any; saques: Map<string, any>; txs: any[] };
let seq = 0;

const qbSoma = (total = 0, qtd = 0) => ({
  select: jest.fn().mockReturnThis(), addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
  getRawOne: jest.fn().mockResolvedValue({ total: String(total), qtd: String(qtd) }),
});

function casa(entity: any, where: any): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && '_type' in (v as any)) return true; // operadores TypeORM (In/IsNull…) — irrelevantes aqui
    return entity[k] === v;
  });
}

const withdrawalRepo: any = {
  findOne: jest.fn(async ({ where }: any) => [...estado.saques.values()].find((s) => casa(s, where)) ?? null),
  find: jest.fn(async () => []),
  create: jest.fn((v: any) => v),
  save: jest.fn(async (v: any) => { const s = { id: `w-${++seq}-0000-0000-0000-000000000000`.slice(0, 36), createdAt: new Date(), tentativasConciliacao: 0, ...v }; estado.saques.set(s.id, s); return s; }),
  update: jest.fn(async (where: any, patch: any) => {
    const alvo = typeof where === 'string' ? estado.saques.get(where) : [...estado.saques.values()].find((s) => casa(s, where));
    if (!alvo) return { affected: 0 };
    Object.assign(alvo, patch);
    return { affected: 1 };
  }),
  createQueryBuilder: jest.fn(() => qbSoma()),
};
const walletRepo: any = {
  findOne: jest.fn(async () => estado.wallet),
  update: jest.fn(async (_id: any, patch: any) => { Object.assign(estado.wallet, patch); return { affected: 1 }; }),
};
const txRepo: any = { create: jest.fn((v: any) => v), save: jest.fn(async (v: any) => { estado.txs.push(v); return v; }) };
const manager = { getRepository: (e: any) => (e === Wallet ? walletRepo : e === WithdrawalRequest ? withdrawalRepo : txRepo) };
withdrawalRepo.manager = { transaction: jest.fn(async (cb: any) => cb(manager)) };

const motoristaRepo = { findOne: jest.fn(async () => MOTORISTA) };
const pixKeyRepo = { findOne: jest.fn() };
const bankRepo = { findOne: jest.fn().mockResolvedValue(null) };
const vazio = { count: jest.fn().mockResolvedValue(0), find: jest.fn().mockResolvedValue([]), createQueryBuilder: jest.fn(() => ({ where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getCount: jest.fn().mockResolvedValue(0) })) };
const audit = { log: jest.fn() };
const notifications = { create: jest.fn().mockResolvedValue({}), notifyWithPush: jest.fn().mockResolvedValue({}) };
const rules = { resolve: jest.fn() };
const adapter: any = { code: 'ASAAS', transfer: jest.fn(), getTransfer: jest.fn(), podeTransferir: jest.fn().mockReturnValue(true) };
const provider = { id: 'gw-1', tenantId: 't1', fornecedor: 'ASAAS', ambiente: 'Sandbox', secretKey: 'k' };
const router = { resolveChain: jest.fn(), findProviderById: jest.fn().mockResolvedValue(provider) };
const registry = { get: jest.fn(() => adapter) };

describe('SaqueAutomaticoService', () => {
  let service: SaqueAutomaticoService;

  beforeEach(async () => {
    jest.clearAllMocks();
    estado = { wallet: { id: 'wal-1', ownerId: 'm1', tenantId: 't1', balance: 100, balanceBlocked: 0 }, saques: new Map(), txs: [] };
    pixKeyRepo.findOne.mockResolvedValue({ keyType: 'CPF', keyValue: '529.982.247-25', isPrincipal: true });
    rules.resolve.mockResolvedValue({ ...REGRA_LIVRE });
    router.resolveChain.mockResolvedValue([{ adapter, credentials: { ambiente: 'Sandbox', secretKey: 'k' }, tenantPaymentProvider: provider }]);
    withdrawalRepo.createQueryBuilder.mockImplementation(() => qbSoma());
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SaqueAutomaticoService,
        { provide: getRepositoryToken(WithdrawalRequest), useValue: withdrawalRepo },
        { provide: getRepositoryToken(Wallet), useValue: walletRepo },
        { provide: getRepositoryToken(Motorista), useValue: motoristaRepo },
        { provide: getRepositoryToken(DriverPixKey), useValue: pixKeyRepo },
        { provide: getRepositoryToken(DriverBankAccount), useValue: bankRepo },
        { provide: getRepositoryToken(DriverDailyPayment), useValue: vazio },
        { provide: getRepositoryToken(DriverSubscription), useValue: vazio },
        { provide: getRepositoryToken(DriverDocument), useValue: vazio },
        { provide: getRepositoryToken(DriverDocumentType), useValue: vazio },
        { provide: AuditLogsService, useValue: audit },
        { provide: NotificationsService, useValue: notifications },
        { provide: OperationalRulesService, useValue: rules },
        { provide: PaymentRouterService, useValue: router },
        { provide: PaymentProviderRegistry, useValue: registry },
      ],
    }).compile();
    service = module.get(SaqueAutomaticoService);
  });

  const saqueUnico = () => [...estado.saques.values()][0];

  describe('validações antes de tocar no saldo', () => {
    it('valor zero/negativo/3 casas → 400', async () => {
      await expect(service.solicitarComoMotorista('u1', 0)).rejects.toThrow(BadRequestException);
      await expect(service.solicitarComoMotorista('u1', -5)).rejects.toThrow(BadRequestException);
      await expect(service.solicitarComoMotorista('u1', 10.005)).rejects.toThrow(/2 casas/);
      expect(estado.wallet.balance).toBe(100);
    });

    it('sem conta de recebimento → 400 com orientação, saldo intacto', async () => {
      pixKeyRepo.findOne.mockResolvedValue(null);
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/conta de recebimento válida/);
      expect(estado.wallet.balance).toBe(100);
      expect(adapter.transfer).not.toHaveBeenCalled();
    });

    it('chave Pix principal inválida → 400 explicando o motivo', async () => {
      pixKeyRepo.findOne.mockResolvedValue({ keyType: 'CPF', keyValue: '111.111.111-11', isPrincipal: true });
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/chave Pix principal não pode receber/);
    });

    it('nenhum gateway de repasse configurado → 400 (nunca simula), saldo intacto', async () => {
      router.resolveChain.mockResolvedValue([]);
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/gateway de repasse/);
      expect(estado.wallet.balance).toBe(100);
    });

    it('gateway sem credencial real (podeTransferir=false) conta como indisponível', async () => {
      adapter.podeTransferir.mockReturnValueOnce(false);
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/gateway de repasse/);
    });

    it('saldo insuficiente e saldo negativo (dívida de corrida em dinheiro) → 400 com mensagem clara', async () => {
      await expect(service.solicitarComoMotorista('u1', 100.01)).rejects.toThrow(/Saldo insuficiente/);
      estado.wallet.balance = -12;
      await expect(service.solicitarComoMotorista('u1', 1)).rejects.toThrow(/saldo está negativo/);
      expect(adapter.transfer).not.toHaveBeenCalled();
    });

    it('conta suspensa com bloqueio configurado → 400', async () => {
      motoristaRepo.findOne.mockResolvedValueOnce({ ...MOTORISTA, status: MotoristaSatus.SUSPENSO });
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/suspensa/);
    });

    it('limites da Regra Operacional: diário e quantidade por dia', async () => {
      rules.resolve.mockResolvedValue({ ...REGRA_LIVRE, limiteDiario: 50, quantidadeMaximaSaques: 2 });
      withdrawalRepo.createQueryBuilder.mockImplementation(() => qbSoma(45, 1));
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/Limite diário/);
      withdrawalRepo.createQueryBuilder.mockImplementation(() => qbSoma(10, 2));
      await expect(service.solicitarComoMotorista('u1', 5)).rejects.toThrow(/2 saque\(s\) por dia/);
      expect(estado.wallet.balance).toBe(100);
    });

    it('fora do horário configurado → 400', async () => {
      const agora = new Date();
      const ini = `${String((agora.getHours() + 2) % 24).padStart(2, '0')}:00`;
      const fim = `${String((agora.getHours() + 3) % 24).padStart(2, '0')}:00`;
      rules.resolve.mockResolvedValue({ ...REGRA_LIVRE, horarioInicioSaque: ini, horarioFimSaque: fim });
      await expect(service.solicitarComoMotorista('u1', 10)).rejects.toThrow(/permitidos das/);
    });
  });

  describe('execução pelo gateway', () => {
    it('CONCLUIDA: bloqueia, envia o destino normalizado e debita de vez (PAGO + lançamento SAQUE)', async () => {
      adapter.transfer.mockResolvedValue({ externalId: 'tr_1', status: 'CONCLUIDA', gatewayStatus: 'DONE', comprovanteUrl: 'https://rec' });
      const r = await service.solicitarComoMotorista('u1', 40, 'clique-1');
      expect(adapter.transfer).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        value: 40, destino: { tipo: 'PIX', chaveTipo: 'CPF', chave: '52998224725' }, externalReference: r.id,
      }));
      expect(r.status).toBe(WithdrawalStatus.PAGO);
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 60, balanceBlocked: 0 }));
      expect(estado.txs).toEqual([expect.objectContaining({ type: 'SAQUE', amount: 40, referenceId: r.id })]);
      expect(r.externalId).toBe('tr_1');
      expect(r.destinoMascarado).toBe('Pix ***.982.247-**');
    });

    it('PENDENTE: fica em processamento com o valor bloqueado (aguarda webhook/conciliação)', async () => {
      adapter.transfer.mockResolvedValue({ externalId: 'tr_2', status: 'PENDENTE', gatewayStatus: 'BANK_PROCESSING' });
      const r = await service.solicitarComoMotorista('u1', 30);
      expect(r.status).toBe(WithdrawalStatus.PROCESSANDO);
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 70, balanceBlocked: 30 }));
      expect(estado.txs).toHaveLength(0);
    });

    it('FALHOU (gateway): devolve o valor ao disponível, sem lançamento SAQUE', async () => {
      adapter.transfer.mockResolvedValue({ externalId: 'tr_3', status: 'FALHOU', gatewayStatus: 'FAILED', motivoFalha: 'Chave inexistente' });
      const r = await service.solicitarComoMotorista('u1', 30);
      expect(r.status).toBe(WithdrawalStatus.FALHOU);
      expect(r.motivoFalha).toBe('Chave inexistente');
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 100, balanceBlocked: 0 }));
      expect(estado.txs).toHaveLength(0);
    });

    it('recusa definitiva (4xx): FALHOU e saldo devolvido', async () => {
      adapter.transfer.mockRejectedValue(new TransferenciaRecusadaError('Asaas recusou (400): saldo insuficiente na conta'));
      const r = await service.solicitarComoMotorista('u1', 25);
      expect(r.status).toBe(WithdrawalStatus.FALHOU);
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 100, balanceBlocked: 0 }));
    });

    it('resultado INCERTO (timeout/5xx): NÃO devolve nem confirma — fica em conciliação', async () => {
      adapter.transfer.mockRejectedValue(new Error('fetch failed: timeout'));
      const r = await service.solicitarComoMotorista('u1', 25);
      expect(r.status).toBe(WithdrawalStatus.PROCESSANDO);
      expect(r.gatewayStatus).toBe('INDETERMINADO');
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 75, balanceBlocked: 25 }));
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'WITHDRAWAL_AUTOMATICO_INDETERMINADO' }));
    });

    it('mesma chave de idempotência: devolve o MESMO saque, sem nova transferência', async () => {
      adapter.transfer.mockResolvedValue({ externalId: 'tr_4', status: 'PENDENTE', gatewayStatus: 'PENDING' });
      const a = await service.solicitarComoMotorista('u1', 20, 'clique-x');
      const b = await service.solicitarComoMotorista('u1', 20, 'clique-x');
      expect(b.id).toBe(a.id);
      expect(adapter.transfer).toHaveBeenCalledTimes(1);
      expect(estado.wallet.balance).toBe(80);
    });
  });

  describe('webhook / conciliação', () => {
    async function saquePendente() {
      adapter.transfer.mockResolvedValue({ externalId: 'tr_9', status: 'PENDENTE', gatewayStatus: 'PENDING' });
      return service.solicitarComoMotorista('u1', 50);
    }

    it('webhook DONE conclui; reentrega do mesmo webhook não debita de novo', async () => {
      const s = await saquePendente();
      const evt = { externalId: 'tr_9', externalReference: s.id, status: 'CONCLUIDA' as const, gatewayStatus: 'DONE' };
      await expect(service.processarWebhook('gw-1', 'ASAAS', evt)).resolves.toBe(true);
      await expect(service.processarWebhook('gw-1', 'ASAAS', evt)).resolves.toBe(true);
      expect(saqueUnico().status).toBe(WithdrawalStatus.PAGO);
      expect(estado.txs).toHaveLength(1);
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 50, balanceBlocked: 0 }));
    });

    it('webhook de OUTRO gateway (outra franquia) nunca altera o saque', async () => {
      await saquePendente();
      await expect(service.processarWebhook('gw-de-outra-franquia', 'ASAAS', { externalId: 'tr_9', status: 'CONCLUIDA', gatewayStatus: 'DONE' })).resolves.toBe(false);
      expect(saqueUnico().status).toBe(WithdrawalStatus.PROCESSANDO);
    });

    it('evento fora de ordem: DONE depois de FAILED não ressuscita o saque nem debita', async () => {
      const s = await saquePendente();
      await service.processarWebhook('gw-1', 'ASAAS', { externalId: 'tr_9', externalReference: s.id, status: 'FALHOU', gatewayStatus: 'FAILED', motivoFalha: 'x' });
      await service.processarWebhook('gw-1', 'ASAAS', { externalId: 'tr_9', externalReference: s.id, status: 'CONCLUIDA', gatewayStatus: 'DONE' });
      expect(saqueUnico().status).toBe(WithdrawalStatus.FALHOU);
      expect(estado.txs).toHaveLength(0);
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 100, balanceBlocked: 0 }));
    });

    it('webhook chegando ANTES do id ser gravado casa pelo externalReference (id do saque)', async () => {
      adapter.transfer.mockImplementation(async (_c: any, p: any) => {
        // gateway dispara o webhook antes de devolver a resposta HTTP
        await service.processarWebhook('gw-1', 'ASAAS', { externalId: 'tr_r', externalReference: p.externalReference, status: 'CONCLUIDA', gatewayStatus: 'DONE' });
        return { externalId: 'tr_r', status: 'CONCLUIDA', gatewayStatus: 'DONE' };
      });
      const r = await service.solicitarComoMotorista('u1', 10);
      expect(r.status).toBe(WithdrawalStatus.PAGO);
      expect(estado.txs).toHaveLength(1);
      expect(estado.wallet).toEqual(expect.objectContaining({ balance: 90, balanceBlocked: 0 }));
    });

    it('Efí: idEnvio (id do saque sem hífens) também localiza o saque', async () => {
      const s = await saquePendente();
      await service.processarWebhook('gw-1', 'ASAAS', { externalId: 'outro', externalReference: s.id.replace(/-/g, ''), status: 'CONCLUIDA', gatewayStatus: 'REALIZADO' });
      // externalId divergente do gravado (tr_9) → recusado por segurança
      expect(saqueUnico().status).toBe(WithdrawalStatus.PROCESSANDO);
    });
  });

  describe('elegibilidade (tela do app)', () => {
    it('apto com destino mascarado e saldo', async () => {
      const e = await service.elegibilidadeComoMotorista('u1');
      expect(e).toEqual(expect.objectContaining({ apto: true, motivo: null, saldoDisponivel: 100, destino: { tipo: 'PIX', mascarado: 'Pix ***.982.247-**' } }));
    });

    it('saldo negativo explica a dívida de corridas em dinheiro', async () => {
      estado.wallet.balance = -8;
      const e = await service.elegibilidadeComoMotorista('u1');
      expect(e.apto).toBe(false);
      expect(e.motivo).toMatch(/corridas pagas em dinheiro/);
    });

    it('sem conta válida → motivo de orientação', async () => {
      pixKeyRepo.findOne.mockResolvedValue(null);
      const e = await service.elegibilidadeComoMotorista('u1');
      expect(e.apto).toBe(false);
      expect(e.motivo).toMatch(/Formas de Recebimento/);
    });
  });
});
