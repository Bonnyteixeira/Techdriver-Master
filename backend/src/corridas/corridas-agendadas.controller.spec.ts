import { Test, TestingModule } from '@nestjs/testing';
import { CorridasAgendadasController } from './corridas-agendadas.controller';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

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

  // RN-078 — rotas do passageiro: só PASSENGER (o @Roles do método substitui o
  // da classe, getAllAndOverride) e declaradas antes das rotas com `:id`.
  describe('RN-078 — rotas do passageiro', () => {
    const papeis = (handler: keyof CorridasAgendadasController) =>
      Reflect.getMetadata(ROLES_KEY, CorridasAgendadasController.prototype[handler] as object) as Role[];

    it('minhas (GET/POST/DELETE) só para PASSENGER; as de gestão continuam sem PASSENGER', () => {
      expect(papeis('listarMinhas')).toEqual([Role.PASSENGER]);
      expect(papeis('agendarMinha')).toEqual([Role.PASSENGER]);
      expect(papeis('cancelarMinha')).toEqual([Role.PASSENGER]);
      const daClasse = Reflect.getMetadata(ROLES_KEY, CorridasAgendadasController) as Role[];
      expect(daClasse).not.toContain(Role.PASSENGER);
    });

    it('rotas "minhas" vêm antes de "/:id" (ordem de rota do Nest)', () => {
      const nomes = Object.getOwnPropertyNames(CorridasAgendadasController.prototype);
      expect(nomes.indexOf('cancelarMinha')).toBeLessThan(nomes.indexOf('update'));
      expect(nomes.indexOf('listarMinhas')).toBeLessThan(nomes.indexOf('list'));
    });

    it('delegam ao service com o usuário do JWT (sem tenant/passageiro do corpo)', async () => {
      const svc = mockSvc as unknown as Record<string, jest.Mock>;
      svc.listarDoPassageiro = jest.fn().mockResolvedValue([]);
      svc.criarPeloPassageiro = jest.fn().mockResolvedValue({ id: 'ag-3' });
      svc.cancelarPeloPassageiro = jest.fn().mockResolvedValue({ id: 'ag-3' });
      const pax = { role: Role.PASSENGER, tenantId: 't1', sub: 'u-p' };
      await controller.listarMinhas(pax);
      expect(svc.listarDoPassageiro).toHaveBeenCalledWith(pax);
      await controller.agendarMinha({ quoteId: 'q' } as any, pax, { ip: '2.2.2.2' } as any);
      expect(svc.criarPeloPassageiro).toHaveBeenCalledWith({ quoteId: 'q' }, pax, '2.2.2.2');
      await controller.cancelarMinha('ag-3', pax, { ip: '2.2.2.2' } as any);
      expect(svc.cancelarPeloPassageiro).toHaveBeenCalledWith('ag-3', pax, '2.2.2.2');
    });
  });
});
