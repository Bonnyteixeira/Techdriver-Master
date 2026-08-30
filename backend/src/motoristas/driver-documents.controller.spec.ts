import { Test, TestingModule } from '@nestjs/testing';
import { DriverDocumentsController } from './driver-documents.controller';
import { DriverDocumentsService } from './driver-documents.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn(), decidir: jest.fn(), solicitarReenvio: jest.fn() };

describe('DriverDocumentsController', () => {
  let controller: DriverDocumentsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DriverDocumentsController],
      providers: [{ provide: DriverDocumentsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(DriverDocumentsController);
    jest.clearAllMocks();
  });

  it('list() trava franquia no próprio tenant mesmo passando tenantId de outro', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 'tenant-1' }, 'tenant-2', 'PENDENTE' as any);
    expect(mockSvc.list).toHaveBeenCalledWith('tenant-1', 'PENDENTE', undefined);
  });

  it('decidir() delega status, motivo e requester ao service', async () => {
    mockSvc.decidir.mockResolvedValue({ id: 'doc-1', status: 'REPROVADO' });
    const user = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' } as any;
    const result = await controller.decidir('doc-1', { status: 'REPROVADO', motivoReprovacao: 'ilegível' }, user);
    expect(mockSvc.decidir).toHaveBeenCalledWith('doc-1', 'REPROVADO', 'ilegível', user);
    expect(result.message).toBe('Documento reprovado');
  });

  it('create() delega dto e requester ao service', async () => {
    mockSvc.create.mockResolvedValue({ id: 'doc-1' });
    const dto = { motoristaId: 'm1', tipoDocumentoId: 't1' } as any;
    const user = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' } as any;
    const result = await controller.create(dto, user);
    expect(mockSvc.create).toHaveBeenCalledWith(dto, user);
    expect(result.success).toBe(true);
  });
});
