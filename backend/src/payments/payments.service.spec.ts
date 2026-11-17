import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { FindOperator } from 'typeorm';
import { Payment, PaymentStatus, PaymentMethod, ReferenciaPagamento } from './entities/payment.entity';
import { ESTORNO_MAX_TENTATIVAS, PaymentsService, transicaoGatewayValida } from './payments.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { SiemService } from '../siem/siem.service';
import { NenhumGatewayConfiguradoError, PaymentRouterService } from '../payment-providers/payment-router.service';
import { CobrancaGatewayService } from '../payment-providers/cobranca-gateway.service';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import {
  GatewayConfiguracaoError, PagamentoIncertoError, PagamentoRecusadoError,
} from '../payment-providers/interfaces/payment-provider.interface';
import { PassageirosService } from '../passageiros/passageiros.service';
import { WalletsService } from '../wallets/wallets.service';
import { MfaService } from '../auth/mfa.service';
import { MetricsService } from '../observability/metrics.service';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Role } from '../roles/roles.enum';

// RN-QA-004: testes financeiros obrigatórios. Etapa 2: todo gateway vem do
// Motor de Roteamento (CobrancaGatewayService real sobre um PaymentRouterService
// simulado) e o repositório de pagamentos é um fake em memória — os testes
// conferem o ESTADO final gravado, não a sequência de chamadas ao TypeORM.

// ─── Repositório em memória (where simples + In/LessThanOrEqual/Not/IsNull) ──
function casa(valor: unknown, filtro: unknown): boolean {
  if (filtro instanceof FindOperator) {
    const op = filtro as FindOperator<any>;
    switch (op.type) {
      case 'in': return (op.value as unknown[]).includes(valor);
      case 'lessThanOrEqual': return valor != null && (valor as any) <= (op.value as any);
      case 'isNull': return valor === null || valor === undefined;
      case 'not': return !casa(valor, op.value);
      default: throw new Error(`operador não suportado no fake: ${op.type}`);
    }
  }
  return valor === filtro;
}

function criarRepoEmMemoria() {
  const linhas = new Map<string, any>();
  let seq = 0;
  const filtrar = (where: Record<string, unknown> = {}) =>
    [...linhas.values()].filter((l) => Object.entries(where).every(([k, v]) => casa(l[k], v)));
  return {
    linhas,
    create: jest.fn((v: any) => ({ ...v })),
    save: jest.fn(async (v: any) => {
      const id = v.id ?? `pay-${++seq}`;
      if (!v.id && v.rideId && filtrar({ rideId: v.rideId }).length) throw Object.assign(new Error('dup'), { code: '23505' });
      const linha = {
        tentativas: 0, estornoTentativas: 0, valorEstornado: 0, externalIdsAnteriores: [],
        referenciaTipo: ReferenciaPagamento.CORRIDA, referenciaId: null, externalId: null, tenantPaymentProviderId: null,
        createdAt: new Date(Date.now() + seq), ...linhas.get(id), ...v, id,
      };
      linhas.set(id, linha);
      return { ...linha };
    }),
    findOne: jest.fn(async ({ where }: any) => {
      const l = filtrar(where)[0];
      return l ? { ...l } : null;
    }),
    find: jest.fn(async ({ where, take }: any) => filtrar(where).slice(0, take ?? 1000).map((l) => ({ ...l }))),
    update: jest.fn(async (criterio: any, parcial: any) => {
      const alvos = typeof criterio === 'string' ? filtrar({ id: criterio }) : filtrar(criterio);
      for (const a of alvos) linhas.set(a.id, { ...a, ...parcial });
      return { affected: alvos.length };
    }),
    createQueryBuilder: jest.fn(),
  };
}

const credenciais = { ambiente: 'Produção' as const, secretKey: 'sk_live_x' };
const adapterPix = () => ({
  code: 'MERCADO_PAGO',
  capacidades: () => ({ pix: true, boleto: false } as any),
  createPix: jest.fn().mockResolvedValue({ externalId: 'mp-1', status: 'pending', pixQrCode: 'qr', pixPayload: 'copia-e-cola' }),
  createBoleto: jest.fn(),
  getStatus: jest.fn().mockResolvedValue({ status: 'pending', value: 0, situacao: 'PENDENTE' }),
  refund: jest.fn().mockResolvedValue({ status: 'refunded' }),
  cancel: jest.fn().mockResolvedValue({ status: 'cancelled' }),
});
const adapterCartao = () => ({
  code: 'STRIPE',
  capacidades: () => ({ preAutorizacao: true } as any),
  autorizar: jest.fn().mockResolvedValue({ externalId: 'pi_1', situacao: 'AUTORIZADO', status: 'requires_capture', valorAutorizado: 30 }),
  capturar: jest.fn().mockResolvedValue({ status: 'succeeded', valorCapturado: 25 }),
  cancelarAutorizacao: jest.fn().mockResolvedValue({ status: 'canceled' }),
  refund: jest.fn().mockResolvedValue({ status: 'succeeded' }),
  cancel: jest.fn().mockResolvedValue({ status: 'canceled' }),
  getStatus: jest.fn(),
});
const candidato = (adapter: any, id = 'tpp-1') => ({ adapter, credentials: credenciais, tenantPaymentProvider: { id, pixExpiracaoMinutos: null } });

let repo: ReturnType<typeof criarRepoEmMemoria>;
const mockAuditLogs = { log: jest.fn() };
const mockBillingPlans = { calculateCommission: jest.fn() };
const mockSiem = { emit: jest.fn() };
const mockRouter = { resolverCadeiaObrigatoria: jest.fn(), candidatoPorProviderId: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };
const mockWalletsService = { creditSettlement: jest.fn(), reverseSettlement: jest.fn() };
const mockMfaService = { validateCode: jest.fn() };
const mockMetricsService = { recordPaymentOperation: jest.fn() };
const mockCardTokenRepo = { findOne: jest.fn() };
const mockCorridasRepo = { findOne: jest.fn() };

const cartaoSalvo = { id: 'card-1', passengerId: 'pass-1', tenantPaymentProviderId: 'tpp-stripe', gatewayCustomerId: 'cus_1', gatewayToken: 'pm_1', isPrincipal: true };

describe('PaymentsService — RN-QA-004 (financeiro) · Etapa 2 (Motor de Roteamento)', () => {
  let service: PaymentsService;

  beforeEach(async () => {
    repo = criarRepoEmMemoria();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        CobrancaGatewayService,
        { provide: getRepositoryToken(Payment), useValue: repo },
        { provide: getRepositoryToken(PassengerCardToken), useValue: mockCardTokenRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: BillingPlansService, useValue: mockBillingPlans },
        { provide: SiemService, useValue: mockSiem },
        { provide: PaymentRouterService, useValue: mockRouter },
        { provide: PassageirosService, useValue: mockPassageirosService },
        { provide: WalletsService, useValue: mockWalletsService },
        { provide: MfaService, useValue: mockMfaService },
        { provide: MetricsService, useValue: mockMetricsService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    jest.clearAllMocks();
    mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
    mockRouter.resolverCadeiaObrigatoria.mockImplementation(async (_t: string, contexto: ContextoNegocio, metodo: MetodoPagamento) => {
      throw new NenhumGatewayConfiguradoError(contexto, metodo);
    });
    mockRouter.candidatoPorProviderId.mockResolvedValue(null);
    mockPassageirosService.findOne.mockResolvedValue({ id: 'pass-1', name: 'João', cpf: '000', email: 'j@x.com' });
    mockWalletsService.reverseSettlement.mockResolvedValue({ id: 'tx-estorno' });
    mockMfaService.validateCode.mockResolvedValue(true);
    mockCardTokenRepo.findOne.mockImplementation(async ({ where }: any) =>
      (where.passengerId === cartaoSalvo.passengerId && (where.id ? where.id === cartaoSalvo.id : where.isPrincipal)) ? cartaoSalvo : null);
  });

  const linha = (id: string) => repo.linhas.get(id);
  const unica = () => [...repo.linhas.values()][0];
  const semear = (p: Partial<Payment>) => repo.linhas.set(p.id!, {
    tentativas: 0, estornoTentativas: 0, valorEstornado: 0, externalIdsAnteriores: [], referenciaTipo: ReferenciaPagamento.CORRIDA,
    tenantId: 'tenant-A', rideId: 'corrida-1', passengerId: 'pass-1', driverId: 'driver-1', amount: 100, platformFee: 20, driverAmount: 80, ...p,
  });

  describe('create', () => {
    const dto: any = { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100, method: PaymentMethod.DINHEIRO };

    it('cria pagamento com comissão calculada pelo BillingPlansService (RN-MON-001)', async () => {
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 15, valorMotorista: 85 });
      const result = await service.create(dto);
      expect(mockBillingPlans.calculateCommission).toHaveBeenCalledWith('tenant-A', 100);
      expect(result).toMatchObject({ status: PaymentStatus.APROVADO, platformFee: 15, driverAmount: 85 });
    });

    it('lança BadRequestException para corrida com pagamento duplicado', async () => {
      semear({ id: 'pay-x', status: PaymentStatus.APROVADO });
      await expect(service.create(dto)).rejects.toThrow(BadRequestException);
    });

    it('registra auditLog PAYMENT_PROCESSED após criação (RN-BD-003)', async () => {
      await service.create(dto);
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PAYMENT_PROCESSED', tenantId: 'tenant-A' }));
    });

    it('MEN-02 — PIX sem regra de roteamento: erro explícito e nenhum gateway fixo (antes caía num Asaas Sandbox)', async () => {
      await expect(service.create({ ...dto, method: PaymentMethod.PIX })).rejects.toThrow('Nenhum gateway configurado para CORRIDA/PIX');
      expect(unica()).toMatchObject({ status: PaymentStatus.CANCELADO, externalId: null });
    });

    it('MEN-01 — POST /payments resolve a cadeia com o contexto CORRIDA e a capacidade do método', async () => {
      const mp = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(mp)]);
      await service.create({ ...dto, method: PaymentMethod.PIX });
      expect(mockRouter.resolverCadeiaObrigatoria).toHaveBeenCalledWith('tenant-A', ContextoNegocio.CORRIDA, MetodoPagamento.PIX, 'pix');
    });

    it('PIX com gateway configurado: adapter da regra, PENDENTE até o webhook, validade e Idempotency-Key do servidor', async () => {
      const mp = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(mp)]);
      const antes = Date.now();
      await service.create({ ...dto, method: PaymentMethod.PIX });
      const p = unica();
      expect(mp.createPix).toHaveBeenCalledWith(credenciais, expect.objectContaining({
        externalReference: p.id, value: 100, expiraEmMinutos: 15, idempotencyKey: `${p.id}:pix:0`,
      }));
      expect(p).toMatchObject({ status: PaymentStatus.PENDENTE, externalId: 'mp-1', tenantPaymentProviderId: 'tpp-1', pixPayload: 'copia-e-cola' });
      expect(p.pixExpiraEm.getTime()).toBeGreaterThanOrEqual(antes + 15 * 60_000 - 1000);
    });

    it('RN-047 — failover só para erro de configuração (nada cobrado): o 2º gateway da cadeia é usado', async () => {
      const falho = { ...adapterPix(), createPix: jest.fn().mockRejectedValue(new GatewayConfiguracaoError('401 credencial inválida')) };
      const backup = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(falho, 'tpp-1'), candidato(backup, 'tpp-2')]);
      await service.create({ ...dto, method: PaymentMethod.PIX });
      expect(backup.createPix).toHaveBeenCalled();
      expect(unica()).toMatchObject({ tenantPaymentProviderId: 'tpp-2', status: PaymentStatus.PENDENTE });
    });

    it('RN-047 / CAP-07 — erro INCERTO (timeout/5xx) NUNCA tenta o próximo gateway e responde 503', async () => {
      const lento = { ...adapterPix(), createPix: jest.fn().mockRejectedValue(new PagamentoIncertoError('timeout de 20s')) };
      const backup = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(lento, 'tpp-1'), candidato(backup, 'tpp-2')]);
      await expect(service.create({ ...dto, method: PaymentMethod.PIX })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(backup.createPix).not.toHaveBeenCalled();
    });

    it('erro não tipado do adapter também não dispara failover (pode ter cobrado)', async () => {
      const estranho = { ...adapterPix(), createPix: jest.fn().mockRejectedValue(new Error('socket hang up')) };
      const backup = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(estranho, 'tpp-1'), candidato(backup, 'tpp-2')]);
      await expect(service.create({ ...dto, method: PaymentMethod.PIX })).rejects.toThrow('socket hang up');
      expect(backup.createPix).not.toHaveBeenCalled();
    });
  });

  // Certificação de produção (achado CRÍTICO real): POST /payments é
  // acessível a TENANT_ADMIN/MANAGER (franquia); tenant/rideId/driverId/amount
  // são conferidos contra a Corrida REAL.
  describe('create — validação de posse contra a Corrida real (requester)', () => {
    const franqueadoA = { sub: 'op-1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
    const franqueadoB = { sub: 'op-2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
    const master = { sub: 'm-1', role: Role.MASTER_ADMIN, tenantId: undefined };
    const corpo: any = { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100, method: PaymentMethod.DINHEIRO };

    it('rejeita quando o rideId não corresponde a nenhuma Corrida real (forjado)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      await expect(service.create({ ...corpo, rideId: 'forjado', amount: 999999 }, franqueadoA)).rejects.toThrow(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejeita quando a corrida é de outro tenant (franquia trocando de tenant)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: null });
      await expect(service.create(corpo, franqueadoB)).rejects.toThrow(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejeita quando o passengerId do corpo não é o passageiro real da corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-REAL', motoristaId: null });
      await expect(service.create({ ...corpo, passengerId: 'pass-FORJADO' }, franqueadoA)).rejects.toThrow(BadRequestException);
    });

    it('driverId e amount do corpo são ignorados — valem os da Corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'driver-REAL', valorTotal: 42.5 });
      await service.create({ ...corpo, driverId: 'driver-FORJADO', amount: 1 }, franqueadoA);
      expect(unica()).toMatchObject({ driverId: 'driver-REAL', amount: 42.5 });
      expect(mockBillingPlans.calculateCommission).toHaveBeenCalledWith('tenant-A', 42.5);
    });

    it('franquia sem tenantId vinculado é recusada (fail-closed)', async () => {
      await expect(service.create(corpo, { sub: 'x', role: Role.FRANCHISEE, tenantId: null })).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.findOne).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN ainda precisa que rideId/tenantId sejam consistentes com uma Corrida real', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: null });
      await expect(service.create({ ...corpo, tenantId: 'tenant-B' }, master)).rejects.toThrow(BadRequestException);
    });
  });

  // ─── Cartão da corrida (P0-04 / CAP-04 / F3-02 / F3-13) ──────────────────
  describe('cobrarCartaoCorrida — pré-autorização pelo roteador', () => {
    const args = { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 30, method: PaymentMethod.CARTAO_CREDITO as const };

    it('pré-autoriza (AUTORIZADO, não capturado) no gateway que cadastrou o cartão, com Idempotency-Key', async () => {
      const stripe = adapterCartao();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
      const r = await service.cobrarCartaoCorrida(args);
      expect(mockRouter.resolverCadeiaObrigatoria).toHaveBeenCalledWith('tenant-A', ContextoNegocio.CORRIDA, MetodoPagamento.CARTAO_CREDITO, 'preAutorizacao');
      expect(stripe.autorizar).toHaveBeenCalledWith(credenciais, expect.objectContaining({
        clienteExternoId: 'cus_1', tokenCartao: 'pm_1', value: 30, idempotencyKey: `${r.payment.id}:autorizar:0`,
      }));
      expect(r.situacao).toBe('GARANTIDO');
      expect(r.payment).toMatchObject({ status: PaymentStatus.AUTORIZADO, valorAutorizado: 30, externalId: 'pi_1', cartaoId: 'card-1' });
    });

    it('P0-04 — recusa do emissor → RECUSADO com motivo (não lança, a corrida decide)', async () => {
      const stripe = adapterCartao();
      stripe.autorizar.mockRejectedValue(new PagamentoRecusadoError('Saldo insuficiente', 'insufficient_funds'));
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
      const r = await service.cobrarCartaoCorrida(args);
      expect(r).toMatchObject({ situacao: 'RECUSADO', motivo: 'Saldo insuficiente' });
      expect(r.payment).toMatchObject({ status: PaymentStatus.RECUSADO, ultimoErro: 'Saldo insuficiente' });
    });

    it('RN-047 — resultado incerto → PROCESSANDO com conciliação agendada (nunca APROVADO nem nova cobrança)', async () => {
      const stripe = adapterCartao();
      stripe.autorizar.mockRejectedValue(new PagamentoIncertoError('timeout'));
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
      const r = await service.cobrarCartaoCorrida(args);
      expect(r.situacao).toBe('PENDENTE');
      expect(r.payment.status).toBe(PaymentStatus.PROCESSANDO);
      expect(r.payment.conciliarApos).toBeInstanceOf(Date);
    });

    it('cartão cadastrado num gateway que saiu da regra → erro de configuração claro (sem cobrar em outro gateway)', async () => {
      const outro = adapterCartao();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(outro, 'tpp-outro')]);
      await expect(service.cobrarCartaoCorrida(args)).rejects.toThrow('Cadastre o cartão novamente');
      expect(outro.autorizar).not.toHaveBeenCalled();
    });

    it('F3-02 — cartão escolhido que não é do passageiro é recusado antes de qualquer cobrança', async () => {
      await expect(service.cobrarCartaoCorrida({ ...args, cartaoId: 'card-de-outro' })).rejects.toThrow(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('F3-13 — nova tentativa na MESMA corrida incrementa a tentativa (nova Idempotency-Key) e reusa o registro', async () => {
      const stripe = adapterCartao();
      stripe.autorizar.mockRejectedValueOnce(new PagamentoRecusadoError('Cartão recusado'));
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
      const primeira = await service.cobrarCartaoCorrida(args);
      const segunda = await service.novaTentativaCorrida('corrida-1', 'pass-1', { metodo: PaymentMethod.CARTAO_CREDITO, cartaoId: 'card-1' });
      expect(segunda.payment.id).toBe(primeira.payment.id);
      expect(stripe.autorizar).toHaveBeenLastCalledWith(credenciais, expect.objectContaining({ idempotencyKey: `${primeira.payment.id}:autorizar:1` }));
      expect(segunda).toMatchObject({ situacao: 'GARANTIDO' });
      expect(repo.linhas.size).toBe(1);
    });

    it('F3-13 — trocar para Pix depois da recusa não cobra nada agora (Pix pós-pago, D3)', async () => {
      semear({ id: 'pay-r', status: PaymentStatus.RECUSADO, method: PaymentMethod.CARTAO_CREDITO });
      const r = await service.novaTentativaCorrida('corrida-1', 'pass-1', { metodo: PaymentMethod.PIX });
      expect(r.situacao).toBe('GARANTIDO');
      expect(linha('pay-r')).toMatchObject({ status: PaymentStatus.PENDENTE, method: PaymentMethod.PIX, externalId: null });
    });
  });

  // ─── Fechamento (CAP-04 captura / P0-07 Pix pós-pago) ────────────────────
  describe('reconcileForFinalizedRide', () => {
    const base = { rideId: 'ride-1', tenantId: 'tenant-A', passengerId: 'pass-1', driverId: 'd1', valorTotal: 25, valorMotorista: 20, comissaoPlataforma: 5 };

    it('corrida em DINHEIRO sem payment: cria linha APROVADO com o valor final', async () => {
      await service.reconcileForFinalizedRide({ ...base, metodo: 'DINHEIRO' });
      expect(unica()).toMatchObject({ rideId: 'ride-1', method: PaymentMethod.DINHEIRO, status: PaymentStatus.APROVADO, amount: 25, driverAmount: 20, platformFee: 5 });
    });

    it('corrida em CARTEIRA: mapeia CARTEIRA_DIGITAL → CARTEIRA', async () => {
      await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTEIRA_DIGITAL' });
      expect(unica().method).toBe(PaymentMethod.CARTEIRA);
    });

    it('CAP-04 — cartão AUTORIZADO é capturado pelo valor final (≤ autorizado) com a chave da captura', async () => {
      const stripe = adapterCartao();
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({ id: 'pay-c', rideId: 'ride-1', status: PaymentStatus.AUTORIZADO, method: PaymentMethod.CARTAO_CREDITO, valorAutorizado: 30, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe' });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTAO_CREDITO' });
      expect(stripe.capturar).toHaveBeenCalledWith(credenciais, 'pi_1', 25, 'pay-c:capturar:0');
      expect(linha('pay-c')).toMatchObject({ status: PaymentStatus.APROVADO, valorCapturado: 25, amount: 25 });
    });

    it('captura que falha fica pendente para o worker (nunca APROVADO sem o gateway capturar)', async () => {
      const stripe = adapterCartao();
      stripe.capturar.mockRejectedValue(new PagamentoIncertoError('timeout'));
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({ id: 'pay-c', rideId: 'ride-1', status: PaymentStatus.AUTORIZADO, method: PaymentMethod.CARTAO_CREDITO, valorAutorizado: 30, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe' });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTAO_CREDITO' });
      expect(linha('pay-c')).toMatchObject({ status: PaymentStatus.AUTORIZADO, capturaPendenteValor: 25 });
    });

    // P0-11 / RN-048 — antes: `amount` virava o valor final mas o gateway só
    // capturava até o autorizado (a diferença ia para ultimo_erro).
    describe('P0-11 — ajuste estimativa → final no gateway', () => {
      const semearAutorizado = (over: Partial<Payment> = {}) => semear({
        id: 'pay-c', rideId: 'ride-1', status: PaymentStatus.AUTORIZADO, method: PaymentMethod.CARTAO_CREDITO,
        valorAutorizado: 30, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe', cartaoId: 'card-1', ajusteTentativas: 0, ...over,
      });

      it('final > autorizado: captura o autorizado e cobra o COMPLEMENTO no mesmo cartão (pelo roteador)', async () => {
        const stripe = adapterCartao();
        stripe.capturar.mockResolvedValueOnce({ status: 'succeeded', valorCapturado: 30 });
        stripe.autorizar.mockResolvedValueOnce({ externalId: 'pi_comp', situacao: 'AUTORIZADO', status: 'requires_capture', valorAutorizado: 8.4 });
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
        mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
        semearAutorizado();

        await service.reconcileForFinalizedRide({ ...base, valorTotal: 38.4, metodo: 'CARTAO_CREDITO' });

        expect(stripe.capturar).toHaveBeenNthCalledWith(1, credenciais, 'pi_1', 30, 'pay-c:capturar:0');
        expect(stripe.autorizar).toHaveBeenCalledWith(credenciais, expect.objectContaining({ value: 8.4, tokenCartao: 'pm_1', idempotencyKey: 'pay-c:ajuste:0:autorizar' }));
        expect(stripe.capturar).toHaveBeenNthCalledWith(2, credenciais, 'pi_comp', 8.4, 'pay-c:ajuste:0:capturar');
        expect(linha('pay-c')).toMatchObject({
          status: PaymentStatus.APROVADO, amount: 38.4, valorCapturado: 30,
          ajusteTipo: 'COMPLEMENTO', ajusteValor: 8.4, ajusteStatus: 'CONCLUIDO', ajusteExternalId: 'pi_comp',
        });
      });

      it('final ≤ autorizado: captura parcial pelo final, sem ajuste', async () => {
        const stripe = adapterCartao();
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
        semearAutorizado();
        await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTAO_CREDITO' });
        expect(stripe.capturar).toHaveBeenCalledWith(credenciais, 'pi_1', 25, 'pay-c:capturar:0');
        expect(linha('pay-c').ajusteTipo ?? null).toBeNull();
      });

      it('gateway SEM captura parcial: captura o autorizado e devolve o excedente por ESTORNO_PARCIAL', async () => {
        const gw = { ...adapterCartao(), capacidades: () => ({ preAutorizacao: true, capturaParcial: false, estornoParcial: true } as any) };
        gw.capturar.mockResolvedValueOnce({ status: 'succeeded', valorCapturado: 30 });
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(gw, 'tpp-stripe'));
        semearAutorizado();
        await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTAO_CREDITO' });
        expect(gw.capturar).toHaveBeenCalledWith(credenciais, 'pi_1', 30, 'pay-c:capturar:0');
        expect(gw.refund).toHaveBeenCalledWith(credenciais, 'pi_1', { valor: 5, idempotencyKey: 'pay-c:ajuste:0' });
        expect(linha('pay-c')).toMatchObject({ ajusteTipo: 'ESTORNO_PARCIAL', ajusteStatus: 'CONCLUIDO', valorEstornado: 5 });
      });

      it('cartão já capturado por valor MAIOR que o final: estorno parcial da diferença', async () => {
        const stripe = adapterCartao();
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
        semearAutorizado({ status: PaymentStatus.APROVADO, valorCapturado: 30 });
        await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTAO_CREDITO' });
        expect(stripe.refund).toHaveBeenCalledWith(credenciais, 'pi_1', { valor: 5, idempotencyKey: 'pay-c:ajuste:0' });
        expect(linha('pay-c')).toMatchObject({ ajusteStatus: 'CONCLUIDO', valorEstornado: 5 });
      });

      it('tolerância: complemento abaixo de R$ 0,50 (mínimo cobrável) é DISPENSADO e auditado, sem cobrança', async () => {
        const stripe = adapterCartao();
        stripe.capturar.mockResolvedValueOnce({ status: 'succeeded', valorCapturado: 30 });
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
        semearAutorizado();
        await service.reconcileForFinalizedRide({ ...base, valorTotal: 30.3, metodo: 'CARTAO_CREDITO' });
        expect(stripe.autorizar).not.toHaveBeenCalled();
        expect(linha('pay-c')).toMatchObject({ ajusteTipo: 'COMPLEMENTO', ajusteValor: 0.3, ajusteStatus: 'DISPENSADO' });
        expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PAYMENT_AJUSTE_DISPENSADO' }));
      });

      it('complemento recusado pelo emissor → RECUSADO (pendência auditada, sem retry); incerto → PENDENTE com recuo e o worker conclui', async () => {
        const stripe = adapterCartao();
        stripe.capturar.mockResolvedValue({ status: 'succeeded', valorCapturado: 30 });
        stripe.autorizar.mockRejectedValueOnce(new PagamentoRecusadoError('Saldo insuficiente'));
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
        mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
        semearAutorizado();
        await service.reconcileForFinalizedRide({ ...base, valorTotal: 40, metodo: 'CARTAO_CREDITO' });
        expect(linha('pay-c')).toMatchObject({ ajusteStatus: 'RECUSADO', ajusteProximaTentativaEm: null });
        expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PAYMENT_AJUSTE_PENDENCIA' }));

        // outro pagamento: resultado incerto na 1ª tentativa
        stripe.autorizar.mockRejectedValueOnce(new PagamentoIncertoError('timeout'));
        semear({ id: 'pay-d', rideId: 'ride-2', status: PaymentStatus.AUTORIZADO, method: PaymentMethod.CARTAO_CREDITO, valorAutorizado: 30, externalId: 'pi_2', tenantPaymentProviderId: 'tpp-stripe', cartaoId: 'card-1', ajusteTentativas: 0 });
        await service.reconcileForFinalizedRide({ ...base, rideId: 'ride-2', valorTotal: 40, metodo: 'CARTAO_CREDITO' });
        expect(linha('pay-d')).toMatchObject({ ajusteStatus: 'PENDENTE', ajusteTentativas: 1 });
        repo.linhas.set('pay-d', { ...linha('pay-d'), ajusteProximaTentativaEm: new Date(Date.now() - 1000) });
        stripe.autorizar.mockResolvedValueOnce({ externalId: 'pi_comp2', situacao: 'APROVADO', status: 'succeeded', valorAutorizado: 10 });
        await service.processarPendencias();
        expect(linha('pay-d')).toMatchObject({ ajusteStatus: 'CONCLUIDO', ajusteExternalId: 'pi_comp2' });
      });

      it('idempotente: reprocessar o fechamento não registra/cobra um segundo ajuste', async () => {
        const stripe = adapterCartao();
        stripe.capturar.mockResolvedValue({ status: 'succeeded', valorCapturado: 30 });
        stripe.autorizar.mockResolvedValue({ externalId: 'pi_comp', situacao: 'APROVADO', status: 'succeeded', valorAutorizado: 10 });
        mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
        mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
        semearAutorizado();
        await service.reconcileForFinalizedRide({ ...base, valorTotal: 40, metodo: 'CARTAO_CREDITO' });
        await service.reconcileForFinalizedRide({ ...base, valorTotal: 40, metodo: 'CARTAO_CREDITO' });
        expect(stripe.autorizar).toHaveBeenCalledTimes(1);
      });
    });

    it('P0-07 — Pix pós-pago é GERADO no fechamento pelo valor final do servidor (não pela estimativa)', async () => {
      const mp = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(mp)]);
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      expect(mp.createPix).toHaveBeenCalledWith(credenciais, expect.objectContaining({ value: 25 }));
      expect(unica()).toMatchObject({ method: PaymentMethod.PIX, status: PaymentStatus.PENDENTE, externalId: 'mp-1' });
    });

    it('não sobrescreve pagamento ESTORNADO (estado terminal de reversão)', async () => {
      semear({ id: 'pay-x', rideId: 'ride-1', status: PaymentStatus.ESTORNADO, amount: 99 });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      expect(linha('pay-x')).toMatchObject({ status: PaymentStatus.ESTORNADO, amount: 99 });
    });

    it('idempotente: reprocessar não duplica linha nem gera outro Pix', async () => {
      const mp = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(mp)]);
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      expect(repo.linhas.size).toBe(1);
      expect(mp.createPix).toHaveBeenCalledTimes(1);
    });
  });

  // ─── Estorno pelo admin ──────────────────────────────────────────────────
  describe('refund', () => {
    it('estorna pagamento APROVADO no gateway que o processou', async () => {
      const stripe = adapterCartao();
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe' });
      const result = await service.refund('pay-1', 'motivo', 'user-1', '123456');
      expect(stripe.refund).toHaveBeenCalledWith(credenciais, 'pi_1', { idempotencyKey: 'pay-1:estorno-admin:0' });
      expect(result).toMatchObject({ status: PaymentStatus.ESTORNADO, refundReason: 'motivo', valorEstornado: 100 });
    });

    it('lança BadRequestException ao estornar pagamento não aprovado / já estornado', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.ESTORNADO });
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
    });

    it('se o gateway falhar após o claim, desfaz o status (não fica ESTORNADO sem o dinheiro ter voltado)', async () => {
      const stripe = adapterCartao();
      stripe.refund.mockRejectedValue(new GatewayConfiguracaoError('gateway recusou'));
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe' });
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
      expect(linha('pay-1').status).toBe(PaymentStatus.APROVADO);
    });

    it('pagamento com id externo sem gateway registrado não é dado como estornado', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, externalId: 'legado-1', tenantPaymentProviderId: null });
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
      expect(linha('pay-1').status).toBe(PaymentStatus.APROVADO);
    });

    it('reverte retenção da franquia, repasse do motorista E cashback, por payment.rideId (TD-M01)', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, method: PaymentMethod.DINHEIRO });
      await service.refund('pay-1', 'cliente cancelou', 'user-1', '123456');
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'tenant-A', amount: 20, referenceId: 'corrida-1' }));
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'driver-1', amount: 80, referenceId: 'corrida-1' }));
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'pass-1', referenceId: 'corrida-1', creditType: 'CASHBACK' }));
    });

    // AN-57 (Etapa 9) — e2e: test/e2e/etapa9-fluxo-corrida.e2e-spec.ts › 11. Estorno.
    it('AN-57 — corrida paga com a CARTEIRA: o estorno devolve o valor ao saldo do passageiro (nunca ESTORNADO falso)', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, method: PaymentMethod.CARTEIRA, amount: 10.4 });
      mockWalletsService.creditSettlement.mockResolvedValue({ id: 'tx-credito' });
      const result = await service.refund('pay-1', 'cobrança indevida', 'user-1', '123456');
      expect(result).toMatchObject({ status: PaymentStatus.ESTORNADO, valorEstornado: 10.4 });
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'pass-1', ownerType: 'PASSENGER', tenantId: 'tenant-A', amount: 10.4, type: 'CREDITO',
      }));
      // idempotente por pagamento: a mesma chave sempre
      const chave = mockWalletsService.creditSettlement.mock.calls[0][0].referenceId;
      expect(chave).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('AN-57 — crédito na carteira falhou: o pagamento volta a APROVADO e nada é revertido', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, method: PaymentMethod.CARTEIRA });
      mockWalletsService.creditSettlement.mockRejectedValue(new Error('carteira travada'));
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow('carteira travada');
      expect(linha('pay-1').status).toBe(PaymentStatus.APROVADO);
      expect(mockWalletsService.reverseSettlement).not.toHaveBeenCalled();
    });

    it('AN-57 — dinheiro/cartão não creditam a carteira do passageiro no estorno', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, method: PaymentMethod.DINHEIRO });
      await service.refund('pay-1', 'motivo', 'user-1', '123456');
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('step-up MFA: sem código ou código inválido nem consulta o pagamento', async () => {
      await expect(service.refund('pay-1', 'motivo', 'user-1', undefined)).rejects.toThrow(UnauthorizedException);
      mockMfaService.validateCode.mockResolvedValue(false);
      await expect(service.refund('pay-1', 'motivo', 'user-1', '000000')).rejects.toThrow(UnauthorizedException);
      expect(repo.findOne).not.toHaveBeenCalled();
    });

    it('isolamento: pagamento inexistente/de outro tenant → 404', async () => {
      await expect(service.refund('pay-tenant-A', 'fraude', 'user-1', '123456')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── P0-05 / RN-052 — estorno garantido no cancelamento ──────────────────
  describe('reverterPorCancelamentoCorrida (P0-05)', () => {
    it('pré-autorização é LIBERADA (cancelarAutorizacao) → CANCELADO, sem estorno', async () => {
      const stripe = adapterCartao();
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({ id: 'pay-1', status: PaymentStatus.AUTORIZADO, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe' });
      expect(await service.reverterPorCancelamentoCorrida('corrida-1')).toBe(PaymentStatus.CANCELADO);
      expect(stripe.cancelarAutorizacao).toHaveBeenCalledWith(credenciais, 'pi_1', 'pay-1:estorno:0');
      expect(stripe.refund).not.toHaveBeenCalled();
    });

    it('estorno que FALHA no gateway fica ESTORNO_PENDENTE com retry agendado — nunca ESTORNADO falso', async () => {
      const stripe = adapterCartao();
      stripe.refund.mockRejectedValue(new PagamentoIncertoError('timeout'));
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe' });
      expect(await service.reverterPorCancelamentoCorrida('corrida-1')).toBe(PaymentStatus.ESTORNO_PENDENTE);
      expect(linha('pay-1')).toMatchObject({ status: PaymentStatus.ESTORNO_PENDENTE, estornoTentativas: 1 });
      expect(linha('pay-1').estornoProximaTentativaEm).toBeInstanceOf(Date);
      expect(mockWalletsService.reverseSettlement).not.toHaveBeenCalled();
    });

    it('o worker repete o estorno pendente; com o gateway de volta vira ESTORNADO e reverte a liquidação', async () => {
      const stripe = adapterCartao();
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({
        id: 'pay-1', status: PaymentStatus.ESTORNO_PENDENTE, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe',
        estornoValorPendente: 100, estornoTentativas: 1, estornoProximaTentativaEm: new Date(Date.now() - 1000),
      });
      const efeitos = await service.processarPendencias();
      expect(stripe.refund).toHaveBeenCalledWith(credenciais, 'pi_1', { idempotencyKey: 'pay-1:estorno:0' });
      expect(linha('pay-1')).toMatchObject({ status: PaymentStatus.ESTORNADO, estornoProximaTentativaEm: null, valorEstornado: 100 });
      expect(efeitos).toEqual([expect.objectContaining({ paymentId: 'pay-1', status: PaymentStatus.ESTORNADO, rideId: 'corrida-1' })]);
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalled();
    });

    it(`após ${ESTORNO_MAX_TENTATIVAS} tentativas para de agendar e segue ESTORNO_PENDENTE (ação manual)`, async () => {
      const stripe = adapterCartao();
      stripe.refund.mockRejectedValue(new Error('fora do ar'));
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(stripe, 'tpp-stripe'));
      semear({
        id: 'pay-1', status: PaymentStatus.ESTORNO_PENDENTE, externalId: 'pi_1', tenantPaymentProviderId: 'tpp-stripe',
        estornoValorPendente: 100, estornoTentativas: ESTORNO_MAX_TENTATIVAS - 1, estornoProximaTentativaEm: new Date(Date.now() - 1000),
      });
      await service.processarPendencias();
      expect(linha('pay-1')).toMatchObject({ status: PaymentStatus.ESTORNO_PENDENTE, estornoProximaTentativaEm: null });
    });
  });

  // ─── P0-03 — reprocess real ─────────────────────────────────────────────
  describe('reprocess (P0-03)', () => {
    it('cartão recusado é reenviado AO GATEWAY (antes virava APROVADO sem chamar ninguém), com nova chave', async () => {
      const stripe = adapterCartao();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
      semear({ id: 'pay-1', status: PaymentStatus.RECUSADO, method: PaymentMethod.CARTAO_CREDITO, cartaoId: 'card-1' });
      const r = await service.reprocess('pay-1');
      expect(stripe.autorizar).toHaveBeenCalledWith(credenciais, expect.objectContaining({ idempotencyKey: 'pay-1:autorizar:1' }));
      expect(r.status).toBe(PaymentStatus.AUTORIZADO);
    });

    it('recusa de novo no gateway continua RECUSADO (nunca APROVADO)', async () => {
      const stripe = adapterCartao();
      stripe.autorizar.mockRejectedValue(new PagamentoRecusadoError('negado'));
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(stripe, 'tpp-stripe')]);
      semear({ id: 'pay-1', status: PaymentStatus.RECUSADO, method: PaymentMethod.CARTAO_CREDITO, cartaoId: 'card-1' });
      expect((await service.reprocess('pay-1')).status).toBe(PaymentStatus.RECUSADO);
    });

    it('Pix cancelado gera nova cobrança no gateway da regra (PENDENTE, não APROVADO)', async () => {
      const mp = adapterPix();
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(mp)]);
      semear({ id: 'pay-1', status: PaymentStatus.CANCELADO, method: PaymentMethod.PIX });
      const r = await service.reprocess('pay-1');
      expect(mp.createPix).toHaveBeenCalledWith(credenciais, expect.objectContaining({ idempotencyKey: 'pay-1:pix:1' }));
      expect(r.status).toBe(PaymentStatus.PENDENTE);
    });

    it('dinheiro/carteira não passam por gateway — nada a reprocessar', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.CANCELADO, method: PaymentMethod.DINHEIRO });
      await expect(service.reprocess('pay-1')).rejects.toThrow(BadRequestException);
      expect(linha('pay-1').status).toBe(PaymentStatus.CANCELADO);
    });

    it('sem gateway configurado devolve o status anterior e o erro explícito', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.CANCELADO, method: PaymentMethod.PIX });
      await expect(service.reprocess('pay-1')).rejects.toThrow('Nenhum gateway configurado');
      expect(linha('pay-1').status).toBe(PaymentStatus.CANCELADO);
    });
  });

  // ─── P0-07 / CAP-11 / CAP-12 / CAP-14 — Pix pós-pago ─────────────────────
  describe('Pix pós-pago: expiração, consulta e reemissão', () => {
    it('Pix vencido sem pagamento no gateway → EXPIRADO e cobrança cancelada no gateway', async () => {
      const mp = adapterPix();
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(mp));
      semear({ id: 'pay-1', status: PaymentStatus.PENDENTE, method: PaymentMethod.PIX, externalId: 'mp-1', tenantPaymentProviderId: 'tpp-1', pixExpiraEm: new Date(Date.now() - 1000) });
      const efeitos = await service.processarPendencias();
      expect(mp.cancel).toHaveBeenCalledWith(credenciais, 'mp-1');
      expect(linha('pay-1').status).toBe(PaymentStatus.EXPIRADO);
      expect(efeitos).toEqual([expect.objectContaining({ status: PaymentStatus.EXPIRADO })]);
    });

    it('CAP-12 — antes de expirar consulta o gateway: pago → APROVADO (webhook perdido não vira dívida falsa)', async () => {
      const mp = adapterPix();
      mp.getStatus.mockResolvedValue({ status: 'approved', value: 25, situacao: 'APROVADO' });
      mockRouter.candidatoPorProviderId.mockResolvedValue(candidato(mp));
      semear({ id: 'pay-1', status: PaymentStatus.PENDENTE, method: PaymentMethod.PIX, externalId: 'mp-1', tenantPaymentProviderId: 'tpp-1', pixExpiraEm: new Date(Date.now() - 1000) });
      await service.processarPendencias();
      expect(linha('pay-1')).toMatchObject({ status: PaymentStatus.APROVADO, pixExpiraEm: null });
      expect(mp.cancel).not.toHaveBeenCalled();
    });

    it('CAP-11 — reemitir Pix vencido: nova cobrança, nova chave, id anterior guardado', async () => {
      const mp = adapterPix();
      mp.createPix.mockResolvedValue({ externalId: 'mp-2', status: 'pending', pixPayload: 'novo' });
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(mp)]);
      semear({ id: 'pay-1', status: PaymentStatus.EXPIRADO, method: PaymentMethod.PIX, externalId: 'mp-1', tenantPaymentProviderId: 'tpp-1' });
      const r = await service.reemitirPixCorrida('corrida-1', 'pass-1');
      expect(mp.createPix).toHaveBeenCalledWith(credenciais, expect.objectContaining({ idempotencyKey: 'pay-1:pix:1' }));
      expect(r).toMatchObject({ status: PaymentStatus.PENDENTE, externalId: 'mp-2', externalIdsAnteriores: ['mp-1'] });
    });

    it('CAP-11 — só reemite Pix EXPIRADO e só do próprio passageiro', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.PENDENTE, method: PaymentMethod.PIX, externalId: 'mp-1' });
      await expect(service.reemitirPixCorrida('corrida-1', 'pass-1')).rejects.toThrow(BadRequestException);
      await expect(service.reemitirPixCorrida('corrida-1', 'pass-outro')).rejects.toThrow(NotFoundException);
    });

    it('CAP-11 — Pix pós-pago em aberto é a pendência que bloqueia nova corrida', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.EXPIRADO, method: PaymentMethod.PIX, externalId: 'mp-1' });
      expect(await service.pixPendenteDoPassageiro('pass-1')).toMatchObject({ id: 'pay-1' });
      expect(await service.pixPendenteDoPassageiro('pass-2')).toBeNull();
    });
  });

  describe('transições vindas do gateway (webhook/consulta)', () => {
    it('estado terminal nunca regride; EXPIRADO aceita APROVADO (Pix pago depois do prazo)', () => {
      expect(transicaoGatewayValida(PaymentStatus.ESTORNADO, PaymentStatus.APROVADO)).toBe(false);
      expect(transicaoGatewayValida(PaymentStatus.APROVADO, PaymentStatus.PENDENTE)).toBe(false);
      expect(transicaoGatewayValida(PaymentStatus.APROVADO, PaymentStatus.ESTORNADO_PARCIAL)).toBe(true);
      expect(transicaoGatewayValida(PaymentStatus.EXPIRADO, PaymentStatus.APROVADO)).toBe(true);
      expect(transicaoGatewayValida(PaymentStatus.AUTORIZADO, PaymentStatus.APROVADO)).toBe(true);
      expect(transicaoGatewayValida(PaymentStatus.AUTORIZADO, PaymentStatus.ESTORNADO)).toBe(false);
    });

    it('aplicarSituacaoGateway devolve o efeito para o domínio dono e é idempotente', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.PENDENTE, method: PaymentMethod.PIX });
      const ef = await service.aplicarSituacaoGateway('pay-1', 'APROVADO', 'teste');
      expect(ef).toMatchObject({ paymentId: 'pay-1', status: PaymentStatus.APROVADO, anterior: PaymentStatus.PENDENTE, rideId: 'corrida-1' });
      expect(await service.aplicarSituacaoGateway('pay-1', 'APROVADO', 'teste')).toBeNull();
    });

    it('CAP-05 — estorno parcial registra o valor estornado sem reverter a liquidação inteira', async () => {
      semear({ id: 'pay-1', status: PaymentStatus.APROVADO });
      await service.aplicarSituacaoGateway('pay-1', 'ESTORNADO_PARCIAL', 'teste', { valorEstornado: 10 });
      expect(linha('pay-1')).toMatchObject({ status: PaymentStatus.ESTORNADO_PARCIAL, valorEstornado: 10 });
      expect(mockWalletsService.reverseSettlement).not.toHaveBeenCalled();
    });
  });

  // ─── MEN-03 / DIA-01 — cobranças do motorista ───────────────────────────
  describe('cobrarMotorista (mensalidade/diária pelo roteador)', () => {
    const args = {
      referenciaTipo: ReferenciaPagamento.MENSALIDADE as const, referenciaId: '11111111-1111-1111-1111-111111111111',
      tenantId: 'tenant-A', driverId: 'driver-1', valor: 150, metodo: PaymentMethod.BOLETO as const,
      vencimento: new Date('2026-12-10T12:00:00Z'), descricao: 'Mensalidade — parcela 1/3', cliente: { name: 'Motorista' },
    };

    it('gera o boleto pela regra MENSALIDADE/BOLETO e grava linha digitável, URL e vencimento', async () => {
      const boleto = { ...adapterPix(), code: 'ASAAS', createBoleto: jest.fn().mockResolvedValue({ externalId: 'bol-1', status: 'PENDING', boletoUrl: 'https://b/1', boletoLinhaDigitavel: '34191.79001' }) };
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(boleto, 'tpp-boleto')]);
      const p = await service.cobrarMotorista(args);
      expect(mockRouter.resolverCadeiaObrigatoria).toHaveBeenCalledWith('tenant-A', ContextoNegocio.MENSALIDADE, MetodoPagamento.BOLETO, 'boleto');
      expect(boleto.createBoleto).toHaveBeenCalledWith(credenciais, expect.objectContaining({ value: 150, dueDate: '2026-12-10' }));
      expect(p).toMatchObject({
        status: PaymentStatus.PENDENTE, referenciaTipo: ReferenciaPagamento.MENSALIDADE, referenciaId: args.referenciaId,
        boletoUrl: 'https://b/1', boletoLinhaDigitavel: '34191.79001', rideId: null, passengerId: null,
      });
    });

    it('idempotente: cobrança viva da mesma parcela é devolvida sem chamar o gateway de novo', async () => {
      const boleto = { ...adapterPix(), createBoleto: jest.fn().mockResolvedValue({ externalId: 'bol-1', status: 'PENDING' }) };
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([candidato(boleto)]);
      const a = await service.cobrarMotorista(args);
      const b = await service.cobrarMotorista(args);
      expect(b.id).toBe(a.id);
      expect(boleto.createBoleto).toHaveBeenCalledTimes(1);
    });

    it('sem regra MENSALIDADE/BOLETO → erro explícito (MEN-02) e a parcela não fica "gerada"', async () => {
      await expect(service.cobrarMotorista(args)).rejects.toThrow('Nenhum gateway configurado para MENSALIDADE/BOLETO');
      expect(unica()).toMatchObject({ status: PaymentStatus.CANCELADO, externalId: null });
    });
  });
});
