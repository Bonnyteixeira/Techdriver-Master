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

  it('converte from/to em Date e page/limit em número antes de repassar ao service', async () => {
    mockAuditLogsService.findAll.mockResolvedValue({ data: [{ id: 'log1' }], total: 1 });

    const result = await controller.findAll('t1', 'contracts', 'user-1', '2026-01-01', '2026-01-31', 2 as any, 20 as any);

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

    await controller.findAll();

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
});
