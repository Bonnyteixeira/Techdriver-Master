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

  describe('getLogs', () => {
    const tenantIdValido = '11111111-1111-4111-8111-111111111111';
    const matriz = { role: Role.MASTER_ADMIN, tenantId: null };

    it('repassa ?tenantId= (UUID válido) e paginação numérica', async () => {
      mockAiService.getLogs.mockResolvedValue({ data: [{ id: 'log1' }], total: 1 });

      const result = await controller.getLogs(matriz, tenantIdValido, 2 as any, 10 as any);

      expect(mockAiService.getLogs).toHaveBeenCalledWith(tenantIdValido, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'log1' }], total: 1 });
    });

    // Auditoria de fechamento (2026-09-25): defesa em profundidade — mesmo se
    // um papel de franquia for adicionado ao @Roles no futuro, ele fica
    // travado no próprio tenant (ignora ?tenantId= e nunca vê a rede toda).
    it('papel de franquia fica travado no tenant do JWT, mesmo passando outro ?tenantId=', async () => {
      mockAiService.getLogs.mockResolvedValue({ data: [], total: 0 });
      const franquia = { role: Role.TENANT_ADMIN, tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };

      await controller.getLogs(franquia, tenantIdValido, 1 as any, 20 as any);
      expect(mockAiService.getLogs).toHaveBeenCalledWith('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 20);

      await controller.getLogs(franquia, undefined, 1 as any, 20 as any);
      expect(mockAiService.getLogs).toHaveBeenLastCalledWith('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 20);
    });

    it('papel de franquia sem tenant vinculado → 403 (fail-closed)', async () => {
      await expect(controller.getLogs({ role: Role.MANAGER, tenantId: null }, undefined, 1 as any, 20 as any)).rejects.toThrow(/sem operação/);
      expect(mockAiService.getLogs).not.toHaveBeenCalled();
    });

    // Fechamento pra produção (2026-09-22) — achado real: getLogs usava
    // @CurrentUser('tenantId') direto, sempre null pros 4 papéis Matriz
    // permitidos aqui — GET /ai/logs nunca devolvia nada. Agora, sem
    // ?tenantId=, a Matriz vê o histórico de toda a rede (undefined, nunca
    // null, pro TypeORM omitir o filtro).
    it('sem ?tenantId= vê o histórico de toda a rede (undefined, nunca null)', async () => {
      mockAiService.getLogs.mockResolvedValue({ data: [{ id: 'log1' }, { id: 'log2' }], total: 2 });

      await controller.getLogs(matriz, undefined, 1 as any, 20 as any);

      expect(mockAiService.getLogs).toHaveBeenCalledWith(undefined, 1, 20);
    });

    it('rejeita ?tenantId= que não é um UUID válido', async () => {
      await expect(controller.getLogs(matriz, 'nao-e-uuid', 1 as any, 20 as any)).rejects.toThrow('tenantId inválido');
      expect(mockAiService.getLogs).not.toHaveBeenCalled();
    });
  });
});
