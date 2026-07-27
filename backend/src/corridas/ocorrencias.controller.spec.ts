import { Test, TestingModule } from '@nestjs/testing';
import { OcorrenciasController } from './ocorrencias.controller';
import { OcorrenciasService } from './ocorrencias.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn(), updateStatus: jest.fn() };

describe('OcorrenciasController', () => {
  let controller: OcorrenciasController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OcorrenciasController],
      providers: [{ provide: OcorrenciasService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(OcorrenciasController);
    jest.clearAllMocks();
  });

  it('list() usa a rede inteira pra Matriz sem tenantId na query', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.MASTER_ADMIN, tenantId: undefined }, undefined);
    expect(mockSvc.list).toHaveBeenCalledWith(undefined);
  });

  it('updateStatus() delega ao service', async () => {
    mockSvc.updateStatus.mockResolvedValue({ id: 'oc-1', status: 'EM_ANALISE' });
    const result = await controller.updateStatus('oc-1', { status: 'EM_ANALISE' } as any);
    expect(mockSvc.updateStatus).toHaveBeenCalledWith('oc-1', 'EM_ANALISE');
    expect(result.success).toBe(true);
  });
});
