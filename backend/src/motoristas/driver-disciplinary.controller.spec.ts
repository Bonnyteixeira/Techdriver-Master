import { Test, TestingModule } from '@nestjs/testing';
import { DriverDisciplinaryController } from './driver-disciplinary.controller';
import { DriverDisciplinaryService } from './driver-disciplinary.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn() };

describe('DriverDisciplinaryController', () => {
  let controller: DriverDisciplinaryController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DriverDisciplinaryController],
      providers: [{ provide: DriverDisciplinaryService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(DriverDisciplinaryController);
    jest.clearAllMocks();
  });

  it('list() usa a rede inteira (null) pra Matriz sem tenantId na query', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.MASTER_ADMIN, tenantId: undefined }, undefined);
    expect(mockSvc.list).toHaveBeenCalledWith(null);
  });

  it('create() delega o requester completo ao service', async () => {
    const requester = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' };
    mockSvc.create.mockResolvedValue({ id: 'ac-1' });
    const dto = { motoristaId: 'm1', tipo: 'ADVERTENCIA', motivo: 'x' } as any;
    const result = await controller.create(dto, requester as any);
    expect(mockSvc.create).toHaveBeenCalledWith(dto, requester);
    expect(result.success).toBe(true);
  });
});
