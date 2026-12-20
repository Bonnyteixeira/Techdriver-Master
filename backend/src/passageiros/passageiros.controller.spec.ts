import { Test, TestingModule } from '@nestjs/testing';
import { PassageirosController } from './passageiros.controller';
import { PassageirosService } from './passageiros.service';
import { PassageiroStatus } from './entities/passageiro.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

const allowGuard = { canActivate: () => true };
const user = { role: Role.TENANT_ADMIN, tenantId: 't1' };

const mockPassageirosService = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  activate: jest.fn(),
  block: jest.fn(),
  softDelete: jest.fn(),
  listActivities: jest.fn(),
};

describe('PassageirosController', () => {
  let controller: PassageirosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PassageirosController],
      providers: [{ provide: PassageirosService, useValue: mockPassageirosService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<PassageirosController>(PassageirosController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa o requester, filtros e paginação numérica', async () => {
      mockPassageirosService.findAll.mockResolvedValue({ data: [{ id: 'p1' }], total: 1 });

      const tenantIdQuery = '11111111-1111-4111-8111-111111111111';
      const result = await controller.findAll(user, tenantIdQuery, PassageiroStatus.ATIVO, 2 as any, 10 as any);

      expect(mockPassageirosService.findAll).toHaveBeenCalledWith(user, tenantIdQuery, PassageiroStatus.ATIVO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'p1' }], total: 1 });
    });

    // Fechamento pra produção (2026-09-22) — Central Operacional Live (Gate
    // Adversarial: "FRANCHISEE 403") consome este endpoint pro dashboard ao
    // vivo da própria franquia. FRANCHISEE entra só aqui (leitura) — os
    // endpoints de gestão continuam sem ele.
    it('FRANCHISEE tem acesso de leitura à listagem, mas não aos endpoints de gestão', () => {
      const readRoles: Role[] = Reflect.getMetadata(ROLES_KEY, PassageirosController.prototype.findAll);
      expect(readRoles).toContain(Role.FRANCHISEE);

      const updateRoles: Role[] = Reflect.getMetadata(ROLES_KEY, PassageirosController.prototype.update);
      expect(updateRoles).not.toContain(Role.FRANCHISEE);
    });
  });

  describe('getStats', () => {
    it('retorna estatísticas envelopadas', async () => {
      mockPassageirosService.getStats.mockResolvedValue({ total: 20 });
      const result = await controller.getStats(user, 't1');
      expect(mockPassageirosService.getStats).toHaveBeenCalledWith(user, 't1');
      expect(result).toEqual({ success: true, data: { total: 20 } });
    });
  });

  describe('findOne', () => {
    it('retorna o passageiro encontrado envelopado, repassando o requester', async () => {
      mockPassageirosService.findOne.mockResolvedValue({ id: 'p1' });
      const result = await controller.findOne('p1', user);
      expect(mockPassageirosService.findOne).toHaveBeenCalledWith('p1', user);
      expect(result).toEqual({ success: true, data: { id: 'p1' } });
    });
  });

  describe('create', () => {
    it('cadastra o passageiro e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'Maria' } as any;
      mockPassageirosService.create.mockResolvedValue({ id: 'p1', ...dto });
      const result = await controller.create(dto, user);
      expect(mockPassageirosService.create).toHaveBeenCalledWith(dto, user);
      expect(result).toEqual({ success: true, message: 'Passageiro cadastrado com sucesso', data: { id: 'p1', ...dto } });
    });
  });

  describe('update', () => {
    it('atualiza o passageiro e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'Atualizada' } as any;
      mockPassageirosService.update.mockResolvedValue({ id: 'p1', ...dto });
      const result = await controller.update('p1', dto, user);
      expect(mockPassageirosService.update).toHaveBeenCalledWith('p1', dto, user);
      expect(result).toEqual({ success: true, message: 'Passageiro atualizado', data: { id: 'p1', ...dto } });
    });
  });

  describe('activate', () => {
    it('ativa o passageiro', async () => {
      mockPassageirosService.activate.mockResolvedValue({ id: 'p1', status: PassageiroStatus.ATIVO });
      const result = await controller.activate('p1', user);
      expect(mockPassageirosService.activate).toHaveBeenCalledWith('p1', user);
      expect(result).toEqual({ success: true, message: 'Passageiro ativado', data: { id: 'p1', status: PassageiroStatus.ATIVO } });
    });
  });

  describe('block', () => {
    it('bloqueia o passageiro repassando o motivo', async () => {
      mockPassageirosService.block.mockResolvedValue({ id: 'p1', status: PassageiroStatus.BLOQUEADO });
      const result = await controller.block('p1', { reason: 'abuso' }, user);
      expect(mockPassageirosService.block).toHaveBeenCalledWith('p1', 'abuso', user);
      expect(result).toEqual({ success: true, message: 'Passageiro bloqueado', data: { id: 'p1', status: PassageiroStatus.BLOQUEADO } });
    });
  });

  describe('remove', () => {
    it('faz soft delete repassando requester + ip (P-13: auditoria)', async () => {
      mockPassageirosService.softDelete.mockResolvedValue(undefined);
      const result = await controller.remove('p1', user, { ip: '10.0.0.1' } as any);
      expect(mockPassageirosService.softDelete).toHaveBeenCalledWith('p1', user, '10.0.0.1');
      expect(result).toEqual({ success: true, message: 'Passageiro removido' });
    });
  });

  describe('listActivities', () => {
    it('Matriz sem tenantId na query enxerga a rede inteira (null)', async () => {
      mockPassageirosService.listActivities.mockResolvedValue({ data: [], meta: { total: 0 } });
      await controller.listActivities({ role: Role.MASTER_ADMIN, tenantId: undefined }, undefined, undefined, 1 as any, 50 as any);
      expect(mockPassageirosService.listActivities).toHaveBeenCalledWith(null, expect.objectContaining({ alvoId: undefined, page: 1, limit: 50 }));
    });

    it('franquia fica travada no próprio tenant mesmo passando tenantId de outro', async () => {
      mockPassageirosService.listActivities.mockResolvedValue({ data: [], meta: { total: 0 } });
      await controller.listActivities({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2', 'p1', 1 as any, 50 as any);
      expect(mockPassageirosService.listActivities).toHaveBeenCalledWith('t1', expect.objectContaining({ alvoId: 'p1', page: 1, limit: 50 }));
    });
  });
});
