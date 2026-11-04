import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { PassengerPaymentMethodsService } from './passenger-payment-methods.service';
import { PagamentoMetodo } from '../corridas/entities/corrida.entity';
import { PassengerPixKey } from '../security/entities/passenger-pix-key.entity';
import { PassengerCardToken, PassengerCardTipo } from '../security/entities/passenger-card-token.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { MetodosCorridaService } from '../payment-providers/metodos-corrida.service';
import { CapacidadeAusenteError } from '../payment-providers/interfaces/payment-provider.interface';
import { ConfirmarCartaoDto } from './dto/confirmar-cartao.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SiemService } from '../siem/siem.service';
import { NotificationsService } from '../notifications/notifications.service';

const mockPixRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn(), manager: { transaction: jest.fn() } };
const mockCardRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn(), manager: { transaction: jest.fn() } };
const mockPassageirosRepo = { findOne: jest.fn(), update: jest.fn() };
const mockRouter = { resolverCadeiaObrigatoria: jest.fn(), candidatoPorProviderId: jest.fn() };
const mockMetodosCorrida = { configuracao: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockSiemService = { emit: jest.fn() };
const mockNotificationsService = { create: jest.fn() };

const passageiro = { id: 'passageiro-1', userId: 'user-1', tenantId: 'tenant-A', name: 'Maria', cpf: '52998224725', email: 'maria@test.com', aceitaDinheiro: true } as Passageiro;

describe('PassengerPaymentMethodsService', () => {
  let service: PassengerPaymentMethodsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassengerPaymentMethodsService,
        { provide: getRepositoryToken(PassengerPixKey), useValue: mockPixRepo },
        { provide: getRepositoryToken(PassengerCardToken), useValue: mockCardRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
        { provide: PaymentRouterService, useValue: mockRouter },
        { provide: MetodosCorridaService, useValue: mockMetodosCorrida },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: SiemService, useValue: mockSiemService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get(PassengerPaymentMethodsService);
    jest.clearAllMocks();
    mockPassageirosRepo.findOne.mockResolvedValue(passageiro);
    mockCardRepo.create.mockImplementation((v: any) => v);
    mockCardRepo.count.mockResolvedValue(0);
  });

  it('lança ForbiddenException quando o usuário logado não corresponde a um passageiro', async () => {
    mockPassageirosRepo.findOne.mockResolvedValue(null);
    await expect(service.listPixKeys('user-x')).rejects.toThrow(ForbiddenException);
  });

  describe('cartão pelo Motor de Roteamento (P0-01 / CAP-03)', () => {
    const adapterStripe = {
      code: 'STRIPE',
      prepararCadastroCartao: jest.fn(),
      confirmarCadastroCartao: jest.fn(),
      removerCartao: jest.fn(),
    };
    const gateway = { tenantPaymentProvider: { id: 'tpp-stripe', tenantId: 'tenant-A' }, adapter: adapterStripe, credentials: { ambiente: 'Sandbox', publicKey: 'pk_test_x' } };
    const cartaoGateway = { clienteExternoId: 'cus_1', tokenCartao: 'pm_1', bandeira: 'visa', ultimos4: '4242', expMes: 12, expAno: 2030, funcao: 'credit', titular: 'MARIA S', externalReference: 'passageiro-1' };

    beforeEach(() => {
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([gateway]);
      adapterStripe.prepararCadastroCartao.mockResolvedValue({ clienteExternoId: 'cus_1', setupId: 'seti_1', clientSecret: 'seti_1_secret', chavePublica: 'pk_test_x' });
      adapterStripe.confirmarCadastroCartao.mockResolvedValue(cartaoGateway);
    });

    it('resolve o gateway pela regra CORRIDA/CARTAO_CREDITO exigindo tokenização no aparelho — nunca um Asaas fixo', async () => {
      mockCardRepo.findOne.mockResolvedValue(null);
      const r = await service.prepararCadastroCartao('user-1');
      expect(mockRouter.resolverCadeiaObrigatoria).toHaveBeenCalledWith('tenant-A', 'CORRIDA', 'CARTAO_CREDITO', 'tokenizacaoCliente');
      expect(r).toEqual({ provider: 'STRIPE', tenantPaymentProviderId: 'tpp-stripe', chavePublica: 'pk_test_x', clientSecret: 'seti_1_secret', setupId: 'seti_1' });
    });

    it('sem regra/gateway capaz propaga o erro explícito do roteador (nunca finge sucesso)', async () => {
      mockRouter.resolverCadeiaObrigatoria.mockRejectedValue(new BadRequestException('Nenhum gateway configurado para CORRIDA/CARTAO_CREDITO.'));
      await expect(service.prepararCadastroCartao('user-1')).rejects.toThrow('Nenhum gateway configurado');
      expect(adapterStripe.prepararCadastroCartao).not.toHaveBeenCalled();
    });

    it('reaproveita o Customer de um cartão anterior no mesmo gateway', async () => {
      mockCardRepo.findOne.mockResolvedValue({ gatewayCustomerId: 'cus_existente' });
      await service.prepararCadastroCartao('user-1');
      expect(adapterStripe.prepararCadastroCartao).toHaveBeenCalledWith(gateway.credentials, expect.objectContaining({ clienteExternoId: 'cus_existente', externalReference: 'passageiro-1' }));
    });

    it('confirma o SetupIntent e grava só token/bandeira/últimos 4 — nunca devolve o token', async () => {
      mockCardRepo.findOne.mockResolvedValue(null);
      mockCardRepo.save.mockImplementation(async (v: any) => ({ id: 'card-1', ...v }));
      const r = await service.confirmarCadastroCartao('user-1', { setupId: 'seti_1' });
      expect(mockCardRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantPaymentProviderId: 'tpp-stripe', gatewayCustomerId: 'cus_1', gatewayToken: 'pm_1', brand: 'visa', last4: '4242', tipo: PassengerCardTipo.CREDITO, isPrincipal: true,
      }));
      expect(r).not.toHaveProperty('gatewayToken');
    });

    it('recusa SetupIntent criado para OUTRO passageiro (anti-IDOR)', async () => {
      adapterStripe.confirmarCadastroCartao.mockResolvedValue({ ...cartaoGateway, externalReference: 'passageiro-outro' });
      await expect(service.confirmarCadastroCartao('user-1', { setupId: 'seti_x' })).rejects.toThrow(ForbiddenException);
      expect(mockCardRepo.save).not.toHaveBeenCalled();
    });

    it('F3-05 — crédito × débito vem do emissor (funding), não da escolha do app', async () => {
      adapterStripe.confirmarCadastroCartao.mockResolvedValue({ ...cartaoGateway, funcao: 'debit' });
      mockCardRepo.findOne.mockResolvedValue(null);
      mockCardRepo.save.mockImplementation(async (v: any) => ({ id: 'card-1', ...v }));
      await service.confirmarCadastroCartao('user-1', { setupId: 'seti_1', tipo: PassengerCardTipo.CREDITO });
      expect(mockCardRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tipo: PassengerCardTipo.DEBITO }));
    });

    it('adapter sem a capacidade de cadastro → CapacidadeAusenteError (CAP-01)', async () => {
      mockRouter.resolverCadeiaObrigatoria.mockResolvedValue([{ ...gateway, adapter: { code: 'ASAAS' } }]);
      await expect(service.prepararCadastroCartao('user-1')).rejects.toThrow(CapacidadeAusenteError);
    });

    it('excluir o cartão também o desanexa no gateway que o cadastrou', async () => {
      mockCardRepo.findOne.mockResolvedValueOnce({ id: 'card-1', passengerId: 'passageiro-1', tenantPaymentProviderId: 'tpp-stripe', gatewayToken: 'pm_1', isPrincipal: false });
      mockRouter.candidatoPorProviderId.mockResolvedValue(gateway);
      adapterStripe.removerCartao.mockResolvedValue(undefined);
      await service.deleteCard('user-1', 'card-1');
      expect(adapterStripe.removerCartao).toHaveBeenCalledWith(gateway.credentials, 'pm_1');
    });
  });

  describe('PCI — o DTO de confirmação recusa PAN/CVV', () => {
    it('ConfirmarCartaoDto com number/ccv é rejeitado pela whitelist global', async () => {
      const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
      await expect(pipe.transform({ setupId: 'seti_1', number: '4111111111111111', ccv: '123' }, { type: 'body', metatype: ConfirmarCartaoDto }))
        .rejects.toBeInstanceOf(BadRequestException);
      await expect(pipe.transform({ setupId: 'seti_1' }, { type: 'body', metatype: ConfirmarCartaoDto })).resolves.toBeDefined();
    });
  });

  describe('listAll', () => {
    it('nunca inclui gatewayToken na listagem de cartões', async () => {
      mockPixRepo.find.mockResolvedValue([]);
      mockCardRepo.find.mockResolvedValue([{ id: 'card-1', gatewayToken: 'segredo', brand: 'VISA', last4: '1111' }]);

      const result = await service.listAll('user-1');

      expect(result.cards[0]).not.toHaveProperty('gatewayToken');
      expect(result.aceitaDinheiro).toBe(true);
    });

    it('inclui o método padrão persistido no passageiro', async () => {
      mockPixRepo.find.mockResolvedValue([]);
      mockCardRepo.find.mockResolvedValue([]);
      mockPassageirosRepo.findOne.mockResolvedValue({ ...passageiro, metodoPagamentoPadrao: PagamentoMetodo.PIX });

      const result = await service.listAll('user-1');
      expect(result.metodoPagamentoPadrao).toBe(PagamentoMetodo.PIX);
    });
  });

  describe('setMetodoPagamentoPadrao — Tela Forma de Pagamento, Seção 1', () => {
    it('rejeita CARTAO_CREDITO/CARTAO_DEBITO quando o passageiro não tem nenhum cartão salvo', async () => {
      mockCardRepo.count.mockResolvedValue(0);
      await expect(service.setMetodoPagamentoPadrao('user-1', PagamentoMetodo.CARTAO_CREDITO)).rejects.toThrow(BadRequestException);
      expect(mockPassageirosRepo.update).not.toHaveBeenCalled();
    });

    it('rejeita DINHEIRO quando o passageiro desativou "aceito pagar em dinheiro"', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ ...passageiro, aceitaDinheiro: false });
      await expect(service.setMetodoPagamentoPadrao('user-1', PagamentoMetodo.DINHEIRO)).rejects.toThrow(BadRequestException);
      expect(mockPassageirosRepo.update).not.toHaveBeenCalled();
    });

    it('sempre permite PIX e CARTEIRA_DIGITAL, sem exigir nenhum cadastro prévio', async () => {
      const resultPix = await service.setMetodoPagamentoPadrao('user-1', PagamentoMetodo.PIX);
      expect(resultPix).toEqual({ metodoPagamentoPadrao: PagamentoMetodo.PIX });

      const resultCarteira = await service.setMetodoPagamentoPadrao('user-1', PagamentoMetodo.CARTEIRA_DIGITAL);
      expect(resultCarteira).toEqual({ metodoPagamentoPadrao: PagamentoMetodo.CARTEIRA_DIGITAL });

      expect(mockPassageirosRepo.update).toHaveBeenCalledTimes(2);
    });

    it('persiste CARTAO_CREDITO quando o passageiro já tem ao menos um cartão salvo', async () => {
      mockCardRepo.count.mockResolvedValue(1);
      await service.setMetodoPagamentoPadrao('user-1', PagamentoMetodo.CARTAO_CREDITO);
      expect(mockPassageirosRepo.update).toHaveBeenCalledWith('passageiro-1', { metodoPagamentoPadrao: PagamentoMetodo.CARTAO_CREDITO });
    });
  });
});
