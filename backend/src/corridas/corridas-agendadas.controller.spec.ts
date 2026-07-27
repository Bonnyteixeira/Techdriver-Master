import { Test, TestingModule } from '@nestjs/testing';
import { CorridasAgendadasController } from './corridas-agendadas.controller';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn(), update: jest.fn(), cancel: jest.fn() };

describe('CorridasAgendadasController', () => {
  let controller: CorridasAgendadasController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CorridasAgendadasController],
      providers: [{ provide: CorridasAgendadasService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(CorridasAgendadasController);
    jest.clearAllMocks();
  });

  it('list() trava franquia no próprio tenant', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2');
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
  });

  it('cancel() delega ao service', async () => {
    mockSvc.cancel.mockResolvedValue({ id: 'ag-1', status: 'CANCELADA' });
    const result = await controller.cancel('ag-1');
    expect(mockSvc.cancel).toHaveBeenCalledWith('ag-1');
    expect(result.message).toBe('Agendamento cancelado');
  });
});
