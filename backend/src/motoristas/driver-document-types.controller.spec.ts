import { Test, TestingModule } from '@nestjs/testing';
import { DriverDocumentTypesController } from './driver-document-types.controller';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() };

describe('DriverDocumentTypesController', () => {
  let controller: DriverDocumentTypesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DriverDocumentTypesController],
      providers: [{ provide: DriverDocumentTypesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(DriverDocumentTypesController);
    jest.clearAllMocks();
  });

  it('list() usa o próprio tenantId pra papel de franquia, ignorando query param', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 'tenant-1' }, 'tenant-2');
    expect(mockSvc.list).toHaveBeenCalledWith('tenant-1');
  });

  it('list() usa o tenantId da query pra papel de Matriz', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.MASTER_ADMIN, tenantId: undefined }, 'tenant-2');
    expect(mockSvc.list).toHaveBeenCalledWith('tenant-2');
  });

  it('create() delega ao service com o escopo resolvido', async () => {
    mockSvc.create.mockResolvedValue({ id: 'tipo-1' });
    const dto = { nome: 'CNH' } as any;
    const result = await controller.create(dto, { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' });
    expect(mockSvc.create).toHaveBeenCalledWith('tenant-1', dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Tipo de documento criado', data: { id: 'tipo-1' } });
  });

  it('remove() delega ao service', async () => {
    const result = await controller.remove('tipo-1', 'u1');
    expect(mockSvc.remove).toHaveBeenCalledWith('tipo-1', 'u1');
    expect(result).toEqual({ success: true, message: 'Tipo de documento removido' });
  });
});
