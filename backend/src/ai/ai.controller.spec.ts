import { Test, TestingModule } from '@nestjs/testing';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockAiService = {
  assessRisk: jest.fn(),
  getDynamicMultiplier: jest.fn(),
  getInsights: jest.fn(),
  getLogs: jest.fn(),
};

describe('AiController', () => {
  let controller: AiController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiController],
      providers: [{ provide: AiService, useValue: mockAiService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AiController>(AiController);
    jest.clearAllMocks();
  });

  it('assessRisk injeta o tenantId do usuário no dto antes de repassar', async () => {
    mockAiService.assessRisk.mockResolvedValue({ riskLevel: 'LOW' });

    const result = await controller.assessRisk('t1', { entityType: 'payment', entityId: 'pay-1' } as any);

    expect(mockAiService.assessRisk).toHaveBeenCalledWith({ tenantId: 't1', entityType: 'payment', entityId: 'pay-1' });
    expect(result).toEqual({ success: true, data: { riskLevel: 'LOW' } });
  });

  it('getDynamicMultiplier injeta o tenantId do usuário no dto', async () => {
    mockAiService.getDynamicMultiplier.mockResolvedValue({ multiplier: 1.5 });

    const result = await controller.getDynamicMultiplier('t1', { categoriaId: 'cat1' } as any);

    expect(mockAiService.getDynamicMultiplier).toHaveBeenCalledWith({ tenantId: 't1', categoriaId: 'cat1' });
    expect(result).toEqual({ success: true, data: { multiplier: 1.5 } });
  });

  describe('getInsights — resolução de escopo', () => {
    it('Matriz pode filtrar por uma franquia específica via query', async () => {
      mockAiService.getInsights.mockResolvedValue({ recomendacoes: [] });

      await controller.getInsights({ role: Role.MASTER_ADMIN, tenantId: null }, 't-alvo');

      expect(mockAiService.getInsights).toHaveBeenCalledWith('t-alvo');
    });

    it('Matriz sem query vê a rede inteira (undefined)', async () => {
      mockAiService.getInsights.mockResolvedValue({ recomendacoes: [] });

      await controller.getInsights({ role: Role.SUPER_ADMIN, tenantId: null }, undefined);

      expect(mockAiService.getInsights).toHaveBeenCalledWith(undefined);
    });

    it('franquia sempre usa o próprio tenantId, ignorando query', async () => {
      mockAiService.getInsights.mockResolvedValue({ recomendacoes: [] });

      await controller.getInsights({ role: Role.TENANT_ADMIN, tenantId: 't-propria' }, 'outro-tenant');

      expect(mockAiService.getInsights).toHaveBeenCalledWith('t-propria');
    });
  });

  it('getLogs repassa tenantId e paginação numérica', async () => {
    mockAiService.getLogs.mockResolvedValue({ data: [{ id: 'log1' }], total: 1 });

    const result = await controller.getLogs('t1', 2 as any, 10 as any);

    expect(mockAiService.getLogs).toHaveBeenCalledWith('t1', 2, 10);
    expect(result).toEqual({ success: true, data: [{ id: 'log1' }], total: 1 });
  });
});
