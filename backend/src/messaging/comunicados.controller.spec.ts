import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ComunicadosController } from './comunicados.controller';
import { ComunicadosService } from './comunicados.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { REQUIRE_MODULE_KEY } from '../common/decorators/require-module.decorator';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn(), remove: jest.fn() };

describe('ComunicadosController', () => {
  let controller: ComunicadosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ComunicadosController],
      providers: [{ provide: ComunicadosService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();
    controller = module.get(ComunicadosController);
    jest.clearAllMocks();
  });

  // Achado ALTO (Fase 6) — comunicados.controller.ts não tinha @RequireModule.
  it('a classe exige @RequireModule("central-comunicacao")', () => {
    const reflector = new Reflector();
    expect(reflector.get<string[]>(REQUIRE_MODULE_KEY, ComunicadosController)).toEqual(['central-comunicacao']);
  });

  it('list continua sem @Roles próprio — leitura aberta a qualquer autenticado (comunicado interno é pra todo mundo ver)', () => {
    const reflector = new Reflector();
    expect(reflector.get(ROLES_KEY, ComunicadosController.prototype.list)).toBeUndefined();
  });

  it('create/remove continuam restritos a papéis de gestão', () => {
    const reflector = new Reflector();
    const rolesCreate = reflector.get<Role[]>(ROLES_KEY, ComunicadosController.prototype.create);
    const rolesRemove = reflector.get<Role[]>(ROLES_KEY, ComunicadosController.prototype.remove);
    expect(rolesCreate).not.toContain(Role.DRIVER);
    expect(rolesRemove).not.toContain(Role.PASSENGER);
  });

  it('list devolve os comunicados do tenant do requester', async () => {
    mockSvc.list.mockResolvedValue([{ id: 'c1' }]);
    const r = await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' } as any);
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
    expect(r).toEqual({ success: true, data: [{ id: 'c1' }] });
  });

  it('list com Matriz sem tenantId (undefined) normaliza pra null — só rede', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.MASTER_ADMIN } as any);
    expect(mockSvc.list).toHaveBeenCalledWith(null);
  });

  describe('create', () => {
    it('Matriz com ?rede=true publica com tenantId nulo (rede inteira)', async () => {
      mockSvc.create.mockResolvedValue({ id: 'c1' });
      const dto = { titulo: 'Aviso' } as any;
      const r = await controller.create(dto, { role: Role.MASTER_ADMIN, tenantId: null, sub: 'm1' } as any, 'true');
      expect(mockSvc.create).toHaveBeenCalledWith(null, dto, expect.objectContaining({ sub: 'm1' }));
      expect(r).toEqual({ success: true, message: 'Comunicado publicado', data: { id: 'c1' } });
    });

    it('franquia com ?rede=true é ignorado — publica sempre no próprio tenant', async () => {
      mockSvc.create.mockResolvedValue({ id: 'c1' });
      const dto = { titulo: 'Aviso' } as any;
      await controller.create(dto, { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' } as any, 'true');
      expect(mockSvc.create).toHaveBeenCalledWith('t1', dto, expect.anything());
    });

    it('sem ?rede=, Matriz também publica no próprio tenant (null se Matriz sem tenant)', async () => {
      mockSvc.create.mockResolvedValue({ id: 'c1' });
      const dto = { titulo: 'Aviso' } as any;
      await controller.create(dto, { role: Role.MASTER_ADMIN, tenantId: null, sub: 'm1' } as any, undefined);
      expect(mockSvc.create).toHaveBeenCalledWith(null, dto, expect.anything());
    });
  });

  it('remove delega ao service e devolve mensagem de sucesso', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const r = await controller.remove('c1', { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' } as any);
    expect(mockSvc.remove).toHaveBeenCalledWith('c1', expect.objectContaining({ sub: 'u1' }));
    expect(r).toEqual({ success: true, message: 'Comunicado removido' });
  });
});
