import { Test, TestingModule } from '@nestjs/testing';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockPaymentsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  getStats: jest.fn(),
  findOne: jest.fn(),
  refund: jest.fn(),
  reprocess: jest.fn(),
  getGatewayStatus: jest.fn(),
};

describe('PaymentsController', () => {
  let controller: PaymentsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [{ provide: PaymentsService, useValue: mockPaymentsService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<PaymentsController>(PaymentsController);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('processa o pagamento e envelopa com mensagem de sucesso', async () => {
      const dto = { corridaId: 'c1', valor: 45.9 } as any;
      const user = { sub: 'admin-1', role: 'TENANT_ADMIN', tenantId: 'tenant-A' } as any;
      mockPaymentsService.create.mockResolvedValue({ id: 'pay1', ...dto });

      const result = await controller.create(dto, user);

      expect(mockPaymentsService.create).toHaveBeenCalledWith(dto, user);
      expect(result).toEqual({
        success: true,
        message: 'Pagamento processado com sucesso',
        data: { id: 'pay1', ...dto },
      });
    });
  });

  describe('findAll', () => {
    it('repassa tenantId e paginação numérica', async () => {
      mockPaymentsService.findAll.mockResolvedValue({ data: [{ id: 'pay1' }], total: 1 });

      const result = await controller.findAll('t1', 2 as any, 10 as any);

      expect(mockPaymentsService.findAll).toHaveBeenCalledWith('t1', 2, 10, undefined);
      expect(result).toEqual({ success: true, data: [{ id: 'pay1' }], total: 1 });
    });

    it('repassa o filtro por method quando informado', async () => {
      mockPaymentsService.findAll.mockResolvedValue({ data: [], total: 0 });
      await controller.findAll('t1', 1 as any, 20 as any, 'BOLETO' as any);
      expect(mockPaymentsService.findAll).toHaveBeenCalledWith('t1', 1, 20, 'BOLETO');
    });
  });

  describe('getStats', () => {
    it('retorna estatísticas financeiras envelopadas', async () => {
      mockPaymentsService.getStats.mockResolvedValue({ totalArrecadado: 1000 });

      const result = await controller.getStats('t1');

      expect(mockPaymentsService.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { totalArrecadado: 1000 } });
    });
  });

  describe('findOne', () => {
    it('retorna o pagamento encontrado envelopado', async () => {
      mockPaymentsService.findOne.mockResolvedValue({ id: 'pay1' });

      const result = await controller.findOne('pay1');

      expect(mockPaymentsService.findOne).toHaveBeenCalledWith('pay1');
      expect(result).toEqual({ success: true, data: { id: 'pay1' } });
    });
  });

  describe('refund', () => {
    it('estorna o pagamento repassando o motivo', async () => {
      mockPaymentsService.refund.mockResolvedValue({ id: 'pay1', status: 'ESTORNADO' });

      const result = await controller.refund('pay1', { reason: 'cliente cancelou', mfaCode: '123456' }, 'user-1', '203.0.113.7');

      // P7 (hardening): IP da requisição precisa chegar até o AuditLog em operações financeiras críticas com step-up de MFA.
      expect(mockPaymentsService.refund).toHaveBeenCalledWith('pay1', 'cliente cancelou', 'user-1', '123456', '203.0.113.7');
      expect(result).toEqual({
        success: true,
        message: 'Pagamento estornado com sucesso',
        data: { id: 'pay1', status: 'ESTORNADO' },
      });
    });
  });

  describe('reprocess', () => {
    it('reprocessa o pagamento e envelopa com mensagem de sucesso', async () => {
      mockPaymentsService.reprocess.mockResolvedValue({ id: 'pay1', status: 'APROVADO' });

      const result = await controller.reprocess('pay1');

      expect(mockPaymentsService.reprocess).toHaveBeenCalledWith('pay1');
      expect(result).toEqual({
        success: true,
        message: 'Pagamento reprocessado com sucesso',
        data: { id: 'pay1', status: 'APROVADO' },
      });
    });
  });

  describe('gatewayStatus', () => {
    it('retorna o status do gateway envelopado', async () => {
      mockPaymentsService.getGatewayStatus.mockResolvedValue({ status: 'CONFIRMED' });

      const result = await controller.gatewayStatus('pay1');

      expect(mockPaymentsService.getGatewayStatus).toHaveBeenCalledWith('pay1');
      expect(result).toEqual({ success: true, data: { status: 'CONFIRMED' } });
    });
  });
});
