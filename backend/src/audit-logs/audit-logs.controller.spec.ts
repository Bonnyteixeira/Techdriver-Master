import { Test, TestingModule } from '@nestjs/testing';
import { AuditLogsController } from './audit-logs.controller';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockAuditLogsService = {
  findAll: jest.fn(),
};

describe('AuditLogsController', () => {
  let controller: AuditLogsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuditLogsController],
      providers: [{ provide: AuditLogsService, useValue: mockAuditLogsService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AuditLogsController>(AuditLogsController);
    jest.clearAllMocks();
  });

  const masterUser = { sub: 'admin-1', role: 'MASTER_ADMIN', tenantId: null };
  const tenantAdminUser = { sub: 'tadmin-1', role: 'TENANT_ADMIN', tenantId: 'tenant-A' };

  it('converte from/to em Date e page/limit em número antes de repassar ao service', async () => {
    mockAuditLogsService.findAll.mockResolvedValue({ data: [{ id: 'log1' }], total: 1 });

    const result = await controller.findAll(masterUser as any, 't1', 'contracts', 'user-1', '2026-01-01', '2026-01-31', 2 as any, 20 as any);

    expect(mockAuditLogsService.findAll).toHaveBeenCalledWith({
      tenantId: 't1',
      resource: 'contracts',
      userId: 'user-1',
      from: new Date('2026-01-01'),
      to: new Date('2026-01-31'),
      page: 2,
      limit: 20,
    });
    expect(result).toEqual({ success: true, data: [{ id: 'log1' }], total: 1 });
  });

  it('deixa from/to como undefined quando não informados', async () => {
    mockAuditLogsService.findAll.mockResolvedValue({ data: [], total: 0 });

    await controller.findAll(masterUser as any);

    expect(mockAuditLogsService.findAll).toHaveBeenCalledWith({
      tenantId: undefined,
      resource: undefined,
      userId: undefined,
      from: undefined,
      to: undefined,
      page: 1,
      limit: 50,
    });
  });

  // GATE SECURITY 1.0 — trava fail-closed: TENANT_ADMIN nunca deve conseguir
  // ler auditoria de outro tenant nem "escopo de rede" via query.
  it('trava TENANT_ADMIN no próprio tenant mesmo pedindo outro via query', async () => {
    mockAuditLogsService.findAll.mockResolvedValue({ data: [], total: 0 });

    await controller.findAll(tenantAdminUser as any, 'outro-tenant');

    expect(mockAuditLogsService.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-A' }),
    );
  });

  it('barra SUPPORT_ADMIN de ler auditoria de RH/Contabilidade', async () => {
    const supportUser = { sub: 'support-1', role: 'SUPPORT_ADMIN', tenantId: null };
    await expect(controller.findAll(supportUser as any, undefined, 'hr')).rejects.toThrow();
    await expect(controller.findAll(supportUser as any, undefined, 'contabilidade')).rejects.toThrow();
  });
});
