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
    const T_ALVO = '33333333-3333-4333-8333-333333333333';
    const T_PROPRIA = '11111111-1111-4111-8111-111111111111';
    const T_OUTRO = '22222222-2222-4222-8222-222222222222';

    it('Matriz pode filtrar por uma franquia específica via query', async () => {
      mockAiService.getInsights.mockResolvedValue({ recomendacoes: [] });

      await controller.getInsights({ role: Role.MASTER_ADMIN, tenantId: null }, T_ALVO);

      expect(mockAiService.getInsights).toHaveBeenCalledWith(T_ALVO);
    });

    it('Gate 10 (G10-10) — ?tenantId não-UUID → erro, nunca chega ao serviço', async () => {
      await expect(
        controller.getInsights({ role: Role.MASTER_ADMIN, tenantId: null }, "'; DROP TABLE"),
      ).rejects.toThrow('UUID');
      expect(mockAiService.getInsights).not.toHaveBeenCalled();
    });

    it('Matriz sem query vê a rede inteira (undefined)', async () => {
      mockAiService.getInsights.mockResolvedValue({ recomendacoes: [] });

      await controller.getInsights({ role: Role.SUPER_ADMIN, tenantId: null }, undefined);

      expect(mockAiService.getInsights).toHaveBeenCalledWith(undefined);
    });

    it('franquia sempre usa o próprio tenantId, ignorando query', async () => {
      mockAiService.getInsights.mockResolvedValue({ recomendacoes: [] });

      await controller.getInsights({ role: Role.TENANT_ADMIN, tenantId: T_PROPRIA }, T_OUTRO);

      expect(mockAiService.getInsights).toHaveBeenCalledWith(T_PROPRIA);
    });

    it('Gate 10 (G10-02) — papel de franquia sem tenant vinculado é rejeitado (fail-closed), nunca recebe a rede', async () => {
      await expect(
        controller.getInsights({ role: Role.TENANT_ADMIN, tenantId: null }, undefined),
      ).rejects.toThrow('sem operação vinculada');
      expect(mockAiService.getInsights).not.toHaveBeenCalled();
    });
  });

  it('getLogs repassa tenantId e paginação numérica', async () => {
    mockAiService.getLogs.mockResolvedValue({ data: [{ id: 'log1' }], total: 1 });

    const result = await controller.getLogs('t1', 2 as any, 10 as any);

    expect(mockAiService.getLogs).toHaveBeenCalledWith('t1', 2, 10);
    expect(result).toEqual({ success: true, data: [{ id: 'log1' }], total: 1 });
  });
});
