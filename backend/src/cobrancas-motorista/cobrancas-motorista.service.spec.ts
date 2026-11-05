import { CobrancasMotoristaService } from './cobrancas-motorista.service';
import { ParcelaStatus } from '../billing-plans/entities/driver-subscription-installment.entity';
import { MeioMensalidade, SubscriptionStatus } from '../billing-plans/entities/driver-subscription.entity';
import { BillingType } from '../billing-plans/entities/driver-billing-plan.entity';
import { PaymentMethod, PaymentStatus, ReferenciaPagamento } from '../payments/entities/payment.entity';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import { NenhumGatewayConfiguradoError } from '../payment-providers/payment-router.service';

// Etapa 2 — cobranças do motorista pelo Motor de Roteamento:
// MEN-03/MEN-08 (cobrança por parcela) e MEN-04 (baixa só pelo gateway).

const parcela = (extra: object = {}) => ({
  id: 'parc-1', tenantId: 'tenant-A', subscriptionId: 'sub-1', driverId: 'mot-1', ciclo: 1, numero: 2, totalParcelas: 3,
  meio: MeioMensalidade.BOLETO, valor: 100, custoBoleto: 0, vencimento: '2026-11-14', status: ParcelaStatus.PENDENTE,
  paymentId: null, paidAt: null, ultimoErro: null, ...extra,
});

function montar(planoCfg: Record<string, unknown> | null = null) {
  const parcelaRepo: any = {
    findOne: jest.fn().mockResolvedValue(parcela()),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
  };
  const subRepo: any = {
    findOne: jest.fn().mockResolvedValue({ id: 'sub-1', planId: 'plan-1', driverId: 'mot-1' }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const planRepo: any = { findOne: jest.fn().mockResolvedValue({ id: 'plan-1', name: 'Assinatura', billingType: BillingType.MONTHLY_SUBSCRIPTION, value: 300, paymentConfig: planoCfg }) };
  const motoristaRepo: any = { findOne: jest.fn().mockResolvedValue({ id: 'mot-1', name: 'Ana', cpf: '12345678900', email: 'ana@x.com' }) };
  const paymentsService: any = {
    cobrarMotorista: jest.fn().mockResolvedValue({ id: 'pay-1' }),
    findPorReferencia: jest.fn().mockResolvedValue([]),
  };
  const router: any = {
    resolverCadeiaObrigatoria: jest.fn().mockResolvedValue([{ tenantPaymentProvider: { id: 'gw-1', custoBoleto: '3.49' } }]),
  };
  const diariaRepo: any = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((x) => x),
    save: jest.fn(async (x) => ({ id: 'dia-1', ...x })),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const billingPlans: any = {
    findPlanForDriver: jest.fn().mockResolvedValue(null),
    findActivePlan: jest.fn().mockResolvedValue({ id: 'plan-d', billingType: BillingType.DAILY_FEE, value: 45, paymentConfig: { liberacaoAutomatica: true } }),
  };
  const elegibilidade: any = { hoje: jest.fn().mockResolvedValue('2026-11-05') };
  const events: any = { notifyUser: jest.fn() };
  const service = new CobrancasMotoristaService(
    parcelaRepo, subRepo, planRepo, motoristaRepo, paymentsService, router, diariaRepo, billingPlans, elegibilidade, events,
  );
  return { service, parcelaRepo, subRepo, paymentsService, router, diariaRepo, billingPlans, elegibilidade, events, motoristaRepo };
}

describe('CobrancasMotoristaService', () => {
  describe('MEN-03 / MEN-08 — cobrança da parcela pelo roteador', () => {
    it('gera o boleto da parcela pelo PaymentsService (MENSALIDADE/BOLETO) com o valor do servidor e vencimento da parcela', async () => {
      const { service, paymentsService, parcelaRepo } = montar({ boletoRepasseCustos: false });
      await service.gerarCobrancaParcela('parc-1');
      expect(paymentsService.cobrarMotorista).toHaveBeenCalledWith(expect.objectContaining({
        referenciaTipo: ReferenciaPagamento.MENSALIDADE, referenciaId: 'parc-1', tenantId: 'tenant-A', driverId: 'mot-1',
        valor: 100, metodo: PaymentMethod.BOLETO, vencimento: new Date('2026-11-14T12:00:00Z'),
        descricao: 'Mensalidade Assinatura — parcela 2/3',
        cliente: { name: 'Ana', document: '12345678900', email: 'ana@x.com' },
      }));
      expect(parcelaRepo.update).toHaveBeenCalledWith('parc-1', expect.objectContaining({ paymentId: 'pay-1', custoBoleto: 0, ultimoErro: null }));
    });

    it('boletoRepasseCustos=true soma o custo do boleto cadastrado no gateway da regra MENSALIDADE/BOLETO', async () => {
      const { service, paymentsService, router, parcelaRepo } = montar({ boletoRepasseCustos: true });
      await service.gerarCobrancaParcela('parc-1');
      expect(router.resolverCadeiaObrigatoria).toHaveBeenCalledWith('tenant-A', ContextoNegocio.MENSALIDADE, MetodoPagamento.BOLETO, 'boleto');
      expect(paymentsService.cobrarMotorista).toHaveBeenCalledWith(expect.objectContaining({ valor: 103.49 }));
      expect(parcelaRepo.update).toHaveBeenCalledWith('parc-1', expect.objectContaining({ custoBoleto: 3.49 }));
    });

    it('sem regra MENSALIDADE/BOLETO: erro explícito, a parcela guarda o motivo e agenda nova tentativa (nunca gateway fixo)', async () => {
      const { service, paymentsService, parcelaRepo } = montar();
      paymentsService.cobrarMotorista.mockRejectedValue(new NenhumGatewayConfiguradoError(ContextoNegocio.MENSALIDADE, MetodoPagamento.BOLETO));
      await expect(service.gerarCobrancaParcela('parc-1')).rejects.toThrow('Nenhum gateway configurado para MENSALIDADE/BOLETO');
      expect(parcelaRepo.update).toHaveBeenCalledWith('parc-1', expect.objectContaining({
        ultimoErro: expect.stringContaining('MENSALIDADE/BOLETO'), proximaTentativaEm: expect.any(Date),
      }));
    });

    it('parcela já paga não gera nova cobrança', async () => {
      const { service, paymentsService, parcelaRepo } = montar();
      parcelaRepo.findOne.mockResolvedValue(parcela({ status: ParcelaStatus.PAGA }));
      await service.gerarCobrancaParcela('parc-1');
      expect(paymentsService.cobrarMotorista).not.toHaveBeenCalled();
    });

    it('mensalidade no cartão do motorista: recusa explícita (sem cadastro de cartão do motorista ainda)', async () => {
      const { service, parcelaRepo } = montar();
      parcelaRepo.findOne.mockResolvedValue(parcela({ meio: MeioMensalidade.CREDITO }));
      await expect(service.gerarCobrancaParcela('parc-1')).rejects.toThrow('cartão');
    });

    it('visão da parcela traz linha digitável e link só da cobrança viva', async () => {
      const { service, parcelaRepo, paymentsService } = montar();
      parcelaRepo.find.mockResolvedValue([parcela({ id: 'p1' }), parcela({ id: 'p2', numero: 3, ultimoErro: 'Nenhum gateway configurado para MENSALIDADE/BOLETO.' })]);
      paymentsService.findPorReferencia.mockResolvedValue([
        { referenciaId: 'p1', status: PaymentStatus.PENDENTE, boletoUrl: 'https://gw/b/1', boletoLinhaDigitavel: '34191.79001 01043.510047 91020.150008 1 96610000010000' },
        { referenciaId: 'p2', status: PaymentStatus.CANCELADO, boletoUrl: 'https://gw/b/velho' },
      ]);
      const visao = await service.parcelasDoMotorista('mot-1', 'tenant-A');
      expect(parcelaRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { driverId: 'mot-1', tenantId: 'tenant-A' } }));
      expect(visao[0]).toMatchObject({ boletoUrl: 'https://gw/b/1', boletoLinhaDigitavel: expect.stringContaining('34191'), pendencia: null });
      expect(visao[1]).toMatchObject({ boletoUrl: null, pendencia: expect.stringContaining('MENSALIDADE/BOLETO') });
    });
  });

  describe('DIA-01 — diária por Pix com liberação automática', () => {
    const motoristaDoJwt = { id: 'mot-1', userId: 'user-1', tenantId: 'tenant-A', name: 'Ana', cpf: '12345678900', email: 'ana@x.com' };
    const efDiaria = (status: PaymentStatus) => ({
      paymentId: 'pay-d', referenciaTipo: ReferenciaPagamento.DIARIA, referenciaId: 'dia-1', rideId: null, tenantId: 'tenant-A',
      passengerId: null, driverId: 'mot-1', status, anterior: PaymentStatus.PENDENTE, valor: 45,
    });

    it('gera o Pix da diária de HOJE (fuso do tenant) pelo roteador com o valor do plano no servidor', async () => {
      const { service, paymentsService, diariaRepo, motoristaRepo, elegibilidade } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      paymentsService.cobrarMotorista.mockResolvedValue({ id: 'pay-d', status: PaymentStatus.PENDENTE, pixPayload: '000201pix', pixQrCode: 'b64', pixExpiraEm: new Date() });

      const visao = await service.gerarPixDiaria('user-1');

      expect(motoristaRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(elegibilidade.hoje).toHaveBeenCalledWith('tenant-A');
      expect(diariaRepo.save).toHaveBeenCalledWith(expect.objectContaining({ driverId: 'mot-1', tenantId: 'tenant-A', referenceDate: '2026-11-05', value: 45, status: 'PENDENTE' }));
      expect(paymentsService.cobrarMotorista).toHaveBeenCalledWith(expect.objectContaining({
        referenciaTipo: ReferenciaPagamento.DIARIA, referenciaId: 'dia-1', valor: 45, metodo: PaymentMethod.PIX,
      }));
      expect(visao).toMatchObject({ referenceDate: '2026-11-05', exigeDiaria: true, valor: 45, pixPayload: '000201pix', liberacaoAutomatica: true });
    });

    it('diária já paga hoje não gera outro Pix', async () => {
      const { service, paymentsService, diariaRepo, motoristaRepo } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      diariaRepo.findOne.mockResolvedValue({ id: 'dia-1', value: 45, status: 'PAGA', referenceDate: '2026-11-05' });
      await service.gerarPixDiaria('user-1');
      expect(paymentsService.cobrarMotorista).not.toHaveBeenCalled();
    });

    it('corrida concorrente criando a mesma diária (23505) reaproveita a linha do UNIQUE', async () => {
      const { service, paymentsService, diariaRepo, motoristaRepo } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      diariaRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'dia-9', value: 45, status: 'PENDENTE' });
      diariaRepo.save.mockRejectedValueOnce({ code: '23505' });
      paymentsService.cobrarMotorista.mockResolvedValue({ id: 'pay-d', status: PaymentStatus.PENDENTE });
      await service.gerarPixDiaria('user-1');
      expect(paymentsService.cobrarMotorista).toHaveBeenCalledWith(expect.objectContaining({ referenciaId: 'dia-9' }));
    });

    it('modalidade sem diária (comissão) é recusada', async () => {
      const { service, billingPlans, motoristaRepo } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      billingPlans.findActivePlan.mockResolvedValue({ billingType: BillingType.COMMISSION, value: 20 });
      await expect(service.gerarPixDiaria('user-1')).rejects.toThrow('não cobra diária');
    });

    it('Pix confirmado + liberacaoAutomatica=true → diária PAGA e evento WS ao motorista, sem ação humana', async () => {
      const { service, diariaRepo, motoristaRepo, events } = montar();
      diariaRepo.findOne.mockResolvedValue({ id: 'dia-1', tenantId: 'tenant-A', driverId: 'mot-1', referenceDate: '2026-11-05', status: 'PENDENTE' });
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      await service.aplicarEfeitos([efDiaria(PaymentStatus.APROVADO)]);
      expect(diariaRepo.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'dia-1' }), expect.objectContaining({ status: 'PAGA', paidAt: expect.any(Date) }));
      expect(events.notifyUser).toHaveBeenCalledWith('user-1', 'driver.diaria.confirmada', expect.objectContaining({ liberado: true }));
    });

    it('liberacaoAutomatica=false → diária segue aguardando a aprovação manual no painel', async () => {
      const { service, diariaRepo, motoristaRepo, events, billingPlans } = montar();
      billingPlans.findActivePlan.mockResolvedValue({ billingType: BillingType.DAILY_FEE, value: 45, paymentConfig: { liberacaoAutomatica: false } });
      diariaRepo.findOne.mockResolvedValue({ id: 'dia-1', tenantId: 'tenant-A', driverId: 'mot-1', referenceDate: '2026-11-05', status: 'PENDENTE' });
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      await service.aplicarEfeitos([efDiaria(PaymentStatus.APROVADO)]);
      expect(diariaRepo.update).not.toHaveBeenCalled();
      expect(events.notifyUser).toHaveBeenCalledWith('user-1', 'driver.diaria.confirmada', expect.objectContaining({ liberado: false }));
    });

    it('webhook duplicado da diária não emite o evento de novo', async () => {
      const { service, diariaRepo, motoristaRepo, events } = montar();
      diariaRepo.findOne.mockResolvedValue({ id: 'dia-1', tenantId: 'tenant-A', driverId: 'mot-1', status: 'PAGA' });
      diariaRepo.update.mockResolvedValue({ affected: 0 });
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      await service.aplicarEfeitos([efDiaria(PaymentStatus.APROVADO)]);
      expect(events.notifyUser).not.toHaveBeenCalled();
    });
  });

  describe('MEN-11 — Meu Plano: modalidades da franquia e troca pelo motorista', () => {
    const motoristaDoJwt = { id: 'mot-1', userId: 'user-1', tenantId: 'tenant-A', name: 'Ana' };
    const planoMensal = {
      id: 'plan-m', tenantId: 'tenant-A', name: 'Assinatura', billingType: BillingType.MONTHLY_SUBSCRIPTION, value: 300,
      paymentConfig: { meios: { boleto: true, pix: true, credito: false, debito: false }, boletoMaxParcelas: '3' },
    };

    it('lista só as modalidades da franquia do motorista com meios/parcelas do servidor', async () => {
      const { service, motoristaRepo } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      (service as any).planRepo.find = jest.fn().mockResolvedValue([planoMensal]);
      (service as any).subRepo.findOne = jest.fn().mockResolvedValue(null);
      const r = await service.meuPlano('user-1');
      expect((service as any).planRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-A' } }));
      expect(r.modalidades[0]).toMatchObject({ id: 'plan-m', valor: 300, meios: [{ meio: 'BOLETO', maxParcelas: 3 }, { meio: 'PIX', maxParcelas: 1 }] });
    });

    it('troca: plano de outra franquia é recusado (busca sempre com o tenant do JWT)', async () => {
      const { service, motoristaRepo } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      (service as any).planRepo.findOne = jest.fn().mockResolvedValue(null);
      await expect(service.trocarModalidade('user-1', 'plan-de-outra')).rejects.toThrow('Modalidade não encontrada');
      expect((service as any).planRepo.findOne).toHaveBeenCalledWith({ where: { id: 'plan-de-outra', tenantId: 'tenant-A' } });
    });

    it('troca para mensalidade: parcelas acima do plano recusadas antes de gravar (MEN-07)', async () => {
      const { service, motoristaRepo } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      motoristaRepo.update = jest.fn();
      (service as any).planRepo.findOne = jest.fn().mockResolvedValue(planoMensal);
      await expect(service.trocarModalidade('user-1', 'plan-m', MeioMensalidade.BOLETO, 4)).rejects.toThrow('em até 3x');
      expect(motoristaRepo.update).not.toHaveBeenCalled();
    });

    it('troca válida grava billingPlanId, encerra a assinatura anterior e cria a nova', async () => {
      const { service, motoristaRepo, billingPlans } = montar();
      motoristaRepo.findOne.mockResolvedValue(motoristaDoJwt);
      motoristaRepo.update = jest.fn();
      (service as any).planRepo.findOne = jest.fn().mockResolvedValue(planoMensal);
      (service as any).planRepo.find = jest.fn().mockResolvedValue([planoMensal]);
      (service as any).subRepo.find = jest.fn().mockResolvedValue([{ id: 'sub-velha', planId: 'plan-x' }]);
      (service as any).subRepo.findOne = jest.fn().mockResolvedValue(null);
      billingPlans.cancelarAssinatura = jest.fn();
      billingPlans.createSubscription = jest.fn();
      await service.trocarModalidade('user-1', 'plan-m', MeioMensalidade.BOLETO, 2);
      expect(motoristaRepo.update).toHaveBeenCalledWith({ id: 'mot-1', tenantId: 'tenant-A' }, { billingPlanId: 'plan-m' });
      expect(billingPlans.cancelarAssinatura).toHaveBeenCalledWith('sub-velha', expect.objectContaining({ tenantId: 'tenant-A' }));
      expect(billingPlans.createSubscription).toHaveBeenCalledWith('mot-1', 'plan-m', expect.anything(), undefined, undefined, 2, 'BOLETO');
    });
  });

  describe('MEN-04 — baixa só pelo webhook assinado / consulta ao gateway', () => {
    const ef = (status: PaymentStatus, extra: object = {}) => ({
      paymentId: 'pay-1', referenciaTipo: ReferenciaPagamento.MENSALIDADE, referenciaId: 'parc-1', rideId: null, tenantId: 'tenant-A',
      passengerId: null, driverId: 'mot-1', status, anterior: PaymentStatus.PENDENTE, valor: 100, ...extra,
    });

    it('APROVADO → parcela PAGA (claim atômico) e assinatura INADIMPLENTE volta a ATIVO sem atraso restante', async () => {
      const { service, parcelaRepo, subRepo } = montar();
      await service.aplicarEfeitos([ef(PaymentStatus.APROVADO)]);
      expect(parcelaRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'parc-1' }),
        expect.objectContaining({ status: ParcelaStatus.PAGA, paidAt: expect.any(Date), paymentId: 'pay-1' }),
      );
      expect(subRepo.update).toHaveBeenCalledWith({ id: 'sub-1', status: SubscriptionStatus.INADIMPLENTE }, { status: SubscriptionStatus.ATIVO });
    });

    it('com outra parcela ainda em atraso além da tolerância, continua INADIMPLENTE', async () => {
      const { service, parcelaRepo, subRepo } = montar();
      parcelaRepo.count.mockResolvedValue(1);
      await service.aplicarEfeitos([ef(PaymentStatus.APROVADO)]);
      expect(subRepo.update).not.toHaveBeenCalled();
    });

    it('reentrega do mesmo APROVADO não reaplica (claim não afeta linha)', async () => {
      const { service, parcelaRepo, subRepo } = montar();
      parcelaRepo.update.mockResolvedValue({ affected: 0 });
      await service.aplicarEfeitos([ef(PaymentStatus.APROVADO)]);
      expect(subRepo.update).not.toHaveBeenCalled();
    });

    it('estorno de parcela paga → volta a dever', async () => {
      const { service, parcelaRepo } = montar();
      await service.aplicarEfeitos([ef(PaymentStatus.ESTORNADO, { anterior: PaymentStatus.APROVADO })]);
      expect(parcelaRepo.update).toHaveBeenCalledWith({ id: 'parc-1', status: ParcelaStatus.PAGA }, { status: ParcelaStatus.PENDENTE, paidAt: null });
    });

    it('boleto cancelado/vencido no gateway libera a parcela para nova cobrança', async () => {
      const { service, parcelaRepo } = montar();
      await service.aplicarEfeitos([ef(PaymentStatus.CANCELADO)]);
      expect(parcelaRepo.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'parc-1', paymentId: 'pay-1' }), { paymentId: null });
    });

    it('efeito de corrida não mexe em parcela', async () => {
      const { service, parcelaRepo } = montar();
      await service.aplicarEfeitos([ef(PaymentStatus.APROVADO, { referenciaTipo: ReferenciaPagamento.CORRIDA, referenciaId: null, rideId: 'c1' })]);
      expect(parcelaRepo.findOne).not.toHaveBeenCalled();
    });
  });
});
