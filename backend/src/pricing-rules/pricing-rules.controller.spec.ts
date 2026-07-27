import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { PricingRulesController } from './pricing-rules.controller';
import { PricingRulesService } from './pricing-rules.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 't1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 't2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };

const mockSvc = {
  findActive: jest.fn(),
  upsert: jest.fn(),
  calculateFare: jest.fn(),
};

describe('PricingRulesController', () => {
  let controller: PricingRulesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PricingRulesController],
      providers: [{ provide: PricingRulesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<PricingRulesController>(PricingRulesController);
    jest.clearAllMocks();
  });

  it('findActive retorna a regra ativa do tenant', async () => {
    mockSvc.findActive.mockResolvedValue({ id: 'pr1', baseFare: 5 });
    const result = await controller.findActive('t1', tenantAdmin);
    expect(mockSvc.findActive).toHaveBeenCalledWith('t1');
    expect(result).toEqual({ success: true, data: { id: 'pr1', baseFare: 5 } });
  });

  it('findActive nega leitura de tarifa de outro tenant — vazamento corrigido', async () => {
    await expect(controller.findActive('t1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    expect(mockSvc.findActive).not.toHaveBeenCalled();
  });

  it('upsert cria/atualiza a regra do tenant', async () => {
    const dto = { baseFare: 6 } as any;
    mockSvc.upsert.mockResolvedValue({ id: 'pr1', ...dto });
    const result = await controller.upsert('t1', dto, tenantAdmin);
    expect(mockSvc.upsert).toHaveBeenCalledWith('t1', dto);
    expect(result).toEqual({ success: true, message: 'Regra de tarifação atualizada', data: { id: 'pr1', ...dto } });
  });

  it('upsert nega sobrescrita de tarifa de outro tenant', async () => {
    await expect(controller.upsert('t1', {} as any, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    expect(mockSvc.upsert).not.toHaveBeenCalled();
  });

  it('MASTER_ADMIN acessa/edita a tarifa de qualquer tenant', async () => {
    mockSvc.findActive.mockResolvedValue({ id: 'pr1' });
    await expect(controller.findActive('t1', masterAdmin)).resolves.toEqual({ success: true, data: { id: 'pr1' } });
  });

  describe('simulate', () => {
    it('converte km/minutos para número antes de calcular', async () => {
      mockSvc.calculateFare.mockResolvedValue(32.5);

      const result = await controller.simulate('t1', '10', '20', tenantAdmin);

      expect(mockSvc.calculateFare).toHaveBeenCalledWith('t1', 10, 20);
      expect(result).toEqual({ success: true, data: { estimatedFare: 32.5 } });
    });

    it('usa 0 quando km/minutos não são números válidos', async () => {
      mockSvc.calculateFare.mockResolvedValue(0);

      await controller.simulate('t1', 'abc', '', tenantAdmin);

      expect(mockSvc.calculateFare).toHaveBeenCalledWith('t1', 0, 0);
    });

    it('nega simulação para tenant alheio', async () => {
      await expect(controller.simulate('t1', '10', '20', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });
});
