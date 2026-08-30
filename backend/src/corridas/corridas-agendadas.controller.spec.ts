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

  it('cancel() delega ao service com requester e ip', async () => {
    mockSvc.cancel.mockResolvedValue({ id: 'ag-1', status: 'CANCELADA' });
    const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
    const result = await controller.cancel('ag-1', user as any, { ip: '10.0.0.9' } as any);
    expect(mockSvc.cancel).toHaveBeenCalledWith('ag-1', user, '10.0.0.9');
    expect(result.message).toBe('Agendamento cancelado');
  });

  it('create()/update() repassam requester + ip (C-01)', async () => {
    mockSvc.create.mockResolvedValue({ id: 'ag-2' });
    mockSvc.update.mockResolvedValue({ id: 'ag-2' });
    const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
    await controller.create({ tenantId: 't2', passageiroId: 'p1', data: '2027-01-01', hora: '10:00', origem: 'a', destino: 'b' } as any, user as any, { ip: '1.1.1.1' } as any);
    expect(mockSvc.create).toHaveBeenCalledWith(expect.any(Object), user, '1.1.1.1');
    await controller.update('ag-2', { origem: 'x' } as any, user as any, { ip: '1.1.1.1' } as any);
    expect(mockSvc.update).toHaveBeenCalledWith('ag-2', { origem: 'x' }, user, '1.1.1.1');
  });
});
