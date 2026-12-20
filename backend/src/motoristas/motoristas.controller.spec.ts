import { Test, TestingModule } from '@nestjs/testing';
import { MotoristasController } from './motoristas.controller';
import { MotoristasService } from './motoristas.service';
import { MotoristaSatus, MotoristaOnlineStatus } from './entities/motorista.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

const allowGuard = { canActivate: () => true };
const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'u2' };
const otherTenantUser = { role: Role.TENANT_ADMIN, tenantId: 't2', sub: 'u3' };

const mockMotoristasService = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  approve: jest.fn(),
  activate: jest.fn(),
  suspend: jest.fn(),
  block: jest.fn(),
  setOnlineStatus: jest.fn(),
  addDocument: jest.fn(),
  softDelete: jest.fn(),
  getEnabledCategories: jest.fn(),
  updateEnabledCategories: jest.fn(),
  listActivities: jest.fn(),
  listServiceOptions: jest.fn(),
  getMyProfile: jest.fn(),
  updateMyProfile: jest.fn(),
  updateMyPhoto: jest.fn(),
  deleteMyPhoto: jest.fn(),
};

const mockReq = { ip: '127.0.0.1' } as any;

describe('MotoristasController', () => {
  let controller: MotoristasController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MotoristasController],
      providers: [{ provide: MotoristasService, useValue: mockMotoristasService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MotoristasController>(MotoristasController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa requester/filtros e paginação numérica', async () => {
      mockMotoristasService.findAll.mockResolvedValue({ data: [{ id: 'm1' }], total: 1 });

      const tenantIdQuery = '11111111-1111-4111-8111-111111111111';
      const result = await controller.findAll(master, tenantIdQuery, MotoristaSatus.ATIVO, 2 as any, 10 as any);

      expect(mockMotoristasService.findAll).toHaveBeenCalledWith(master, tenantIdQuery, MotoristaSatus.ATIVO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'm1' }], total: 1 });
    });

    // Fechamento pra produção (2026-09-22) — Central Operacional Live (Gate
    // Adversarial: "FRANCHISEE 403") consome este endpoint pro dashboard ao
    // vivo da própria franquia. FRANCHISEE entra só aqui (leitura) — os
    // endpoints de gestão (patch/aprovação de cadastro) continuam sem ele.
    it('FRANCHISEE tem acesso de leitura à listagem, mas não aos endpoints de gestão', () => {
      const readRoles: Role[] = Reflect.getMetadata(ROLES_KEY, MotoristasController.prototype.findAll);
      expect(readRoles).toContain(Role.FRANCHISEE);

      const patchRoles: Role[] = Reflect.getMetadata(ROLES_KEY, MotoristasController.prototype.update);
      expect(patchRoles).not.toContain(Role.FRANCHISEE);
    });
  });

  describe('getStats', () => {
    // P7 (hardening): achado real de vazamento multi-tenant — getStats não
    // escopava por tenant nenhum, permitindo a um TENANT_ADMIN ler estatísticas
    // de qualquer franquia via ?tenantId=.
    it('MASTER_ADMIN usa o tenantId da query livremente', async () => {
      mockMotoristasService.getStats.mockResolvedValue({ total: 10 });
      const result = await controller.getStats(master, 't1');
      expect(mockMotoristasService.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { total: 10 } });
    });

    it('TENANT_ADMIN é restrito ao próprio tenant mesmo pedindo outro na query', async () => {
      mockMotoristasService.getStats.mockResolvedValue({ total: 3 });
      await controller.getStats(otherTenantUser, 't1');
      expect(mockMotoristasService.getStats).toHaveBeenCalledWith('t2');
    });
  });

  describe('findOne', () => {
    it('retorna o motorista encontrado envelopado, repassando o requester', async () => {
      mockMotoristasService.findOne.mockResolvedValue({ id: 'm1' });
      const result = await controller.findOne('m1', user);
      expect(mockMotoristasService.findOne).toHaveBeenCalledWith('m1', user);
      expect(result).toEqual({ success: true, data: { id: 'm1' } });
    });
  });

  describe('getServicosPersonalizados', () => {
    it('retorna os serviços personalizados vinculados ao motorista, repassando o requester', async () => {
      const servicos = [{ id: 's1', nome: 'Pet Friendly', descricao: null, icone: 'PawPrint', cor: '#10B981' }];
      mockMotoristasService.listServiceOptions.mockResolvedValue(servicos);
      const result = await controller.getServicosPersonalizados('m1', user);
      expect(mockMotoristasService.listServiceOptions).toHaveBeenCalledWith('m1', user);
      expect(result).toEqual({ success: true, data: servicos });
    });
  });

  describe('create', () => {
    it('cadastra o motorista e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'João' } as any;
      mockMotoristasService.create.mockResolvedValue({ id: 'm1', ...dto });
      const result = await controller.create(dto, user);
      expect(mockMotoristasService.create).toHaveBeenCalledWith(dto, user);
      expect(result).toEqual({ success: true, message: 'Motorista cadastrado com sucesso', data: { id: 'm1', ...dto } });
    });
  });

  describe('update', () => {
    it('atualiza o motorista e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'Atualizado' } as any;
      mockMotoristasService.update.mockResolvedValue({ id: 'm1', ...dto });
      const result = await controller.update('m1', dto, user);
      expect(mockMotoristasService.update).toHaveBeenCalledWith('m1', dto, user);
      expect(result).toEqual({ success: true, message: 'Motorista atualizado', data: { id: 'm1', ...dto } });
    });
  });

  describe('approve', () => {
    it('aprova o motorista', async () => {
      mockMotoristasService.approve.mockResolvedValue({ id: 'm1', status: MotoristaSatus.ATIVO });
      const result = await controller.approve('m1', user);
      expect(mockMotoristasService.approve).toHaveBeenCalledWith('m1', user);
      expect(result).toEqual({ success: true, message: 'Motorista aprovado', data: { id: 'm1', status: MotoristaSatus.ATIVO } });
    });
  });

  describe('activate', () => {
    it('ativa o motorista', async () => {
      mockMotoristasService.activate.mockResolvedValue({ id: 'm1', status: MotoristaSatus.ATIVO });
      const result = await controller.activate('m1', user);
      expect(mockMotoristasService.activate).toHaveBeenCalledWith('m1', user);
      expect(result).toEqual({ success: true, message: 'Motorista ativado', data: { id: 'm1', status: MotoristaSatus.ATIVO } });
    });
  });

  describe('suspend', () => {
    it('suspende o motorista repassando o motivo', async () => {
      mockMotoristasService.suspend.mockResolvedValue({ id: 'm1', status: MotoristaSatus.SUSPENSO });
      const result = await controller.suspend('m1', { reason: 'doc vencido' }, user);
      expect(mockMotoristasService.suspend).toHaveBeenCalledWith('m1', 'doc vencido', user);
      expect(result).toEqual({ success: true, message: 'Motorista suspenso', data: { id: 'm1', status: MotoristaSatus.SUSPENSO } });
    });
  });

  describe('block', () => {
    it('bloqueia o motorista repassando o motivo', async () => {
      mockMotoristasService.block.mockResolvedValue({ id: 'm1', status: MotoristaSatus.BLOQUEADO });
      const result = await controller.block('m1', { reason: 'fraude' }, user);
      expect(mockMotoristasService.block).toHaveBeenCalledWith('m1', 'fraude', user);
      expect(result).toEqual({ success: true, message: 'Motorista bloqueado', data: { id: 'm1', status: MotoristaSatus.BLOQUEADO } });
    });
  });

  describe('setOnlineStatus', () => {
    it('altera o status online e a mensagem reflete o novo status em minúsculas', async () => {
      mockMotoristasService.setOnlineStatus.mockResolvedValue({ id: 'm1', online: 'ONLINE' });
      const result = await controller.setOnlineStatus('m1', { status: MotoristaOnlineStatus.ONLINE }, user);
      expect(mockMotoristasService.setOnlineStatus).toHaveBeenCalledWith('m1', 'ONLINE', user);
      expect(result).toEqual({ success: true, message: 'Motorista online', data: { id: 'm1', online: 'ONLINE' } });
    });
  });

  describe('submitDocuments', () => {
    it('envia documento repassando tipo e url separadamente', async () => {
      mockMotoristasService.addDocument.mockResolvedValue({ id: 'm1' });
      const result = await controller.submitDocuments('m1', { documentType: 'CNH', documentUrl: 'http://x/doc.png' }, user);
      expect(mockMotoristasService.addDocument).toHaveBeenCalledWith('m1', 'CNH', 'http://x/doc.png', user);
      expect(result).toEqual({ success: true, message: 'Documento enviado para análise', data: { id: 'm1' } });
    });
  });

  describe('remove', () => {
    it('faz soft delete e retorna mensagem de sucesso', async () => {
      mockMotoristasService.softDelete.mockResolvedValue(undefined);
      const result = await controller.remove('m1', user);
      expect(mockMotoristasService.softDelete).toHaveBeenCalledWith('m1', user);
      expect(result).toEqual({ success: true, message: 'Motorista removido' });
    });
  });

  describe('getCategorias/updateCategorias', () => {
    it('getCategorias retorna as categorias habilitadas envelopadas', async () => {
      mockMotoristasService.getEnabledCategories.mockResolvedValue({ economico: true });
      const result = await controller.getCategorias('m1');
      expect(mockMotoristasService.getEnabledCategories).toHaveBeenCalledWith('m1');
      expect(result).toEqual({ success: true, data: { economico: true } });
    });

    it('updateCategorias repassa o patch e o requester', async () => {
      mockMotoristasService.updateEnabledCategories.mockResolvedValue({ economico: true, suv: true });
      const result = await controller.updateCategorias('m1', { suv: true }, user);
      expect(mockMotoristasService.updateEnabledCategories).toHaveBeenCalledWith('m1', { suv: true }, user);
      expect(result).toEqual({ success: true, message: 'Categorias atualizadas', data: { economico: true, suv: true } });
    });
  });

  describe('listActivities', () => {
    it('Matriz sem tenantId na query enxerga a rede inteira (null)', async () => {
      mockMotoristasService.listActivities.mockResolvedValue({ data: [], meta: { total: 0 } });
      await controller.listActivities({ role: 'MASTER_ADMIN', tenantId: undefined }, undefined, undefined, 1 as any, 50 as any);
      expect(mockMotoristasService.listActivities).toHaveBeenCalledWith(null, expect.objectContaining({ motoristaId: undefined, page: 1, limit: 50 }));
    });

    it('franquia fica travada no próprio tenant mesmo passando tenantId de outro', async () => {
      mockMotoristasService.listActivities.mockResolvedValue({ data: [], meta: { total: 0 } });
      await controller.listActivities({ role: 'TENANT_ADMIN', tenantId: 't1' }, 't2', 'm1', 1 as any, 50 as any);
      expect(mockMotoristasService.listActivities).toHaveBeenCalledWith('t1', expect.objectContaining({ motoristaId: 'm1', page: 1, limit: 50 }));
    });
  });

  describe('getMyProfile — Editar Perfil', () => {
    it('delega ao MotoristasService.getMyProfile com o userId do JWT e envelopa a resposta', async () => {
      mockMotoristasService.getMyProfile.mockResolvedValue({ id: 'm1', name: 'João' });
      const result = await controller.getMyProfile({ role: Role.DRIVER, sub: 'user-1' } as any);
      expect(mockMotoristasService.getMyProfile).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: { id: 'm1', name: 'João' } });
    });
  });

  describe('updateMyProfile — Editar Perfil', () => {
    it('delega ao MotoristasService.updateMyProfile com userId/dto/ip', async () => {
      mockMotoristasService.updateMyProfile.mockResolvedValue({ id: 'm1', name: 'Novo Nome' });
      const dto = { name: 'Novo Nome' };
      const result = await controller.updateMyProfile(dto as any, { role: Role.DRIVER, sub: 'user-1' } as any, mockReq);
      expect(mockMotoristasService.updateMyProfile).toHaveBeenCalledWith('user-1', dto, '127.0.0.1');
      expect(result).toEqual({ success: true, message: 'Perfil atualizado com sucesso.', data: { id: 'm1', name: 'Novo Nome' } });
    });
  });

  describe('updateMyPhoto — Editar Perfil', () => {
    it('delega ao MotoristasService.updateMyPhoto com userId/photoBase64/ip', async () => {
      mockMotoristasService.updateMyPhoto.mockResolvedValue({ profilePhotoUrl: 'data:image/jpeg;base64,xxx' });
      const result = await controller.updateMyPhoto({ photoBase64: 'xxx' } as any, { role: Role.DRIVER, sub: 'user-1' } as any, mockReq);
      expect(mockMotoristasService.updateMyPhoto).toHaveBeenCalledWith('user-1', 'xxx', '127.0.0.1');
      expect(result).toEqual({ success: true, message: 'Foto de perfil atualizada com sucesso.', data: { profilePhotoUrl: 'data:image/jpeg;base64,xxx' } });
    });
  });

  describe('deleteMyPhoto — Editar Perfil', () => {
    it('delega ao MotoristasService.deleteMyPhoto com userId/ip', async () => {
      mockMotoristasService.deleteMyPhoto.mockResolvedValue(undefined);
      const result = await controller.deleteMyPhoto({ role: Role.DRIVER, sub: 'user-1' } as any, mockReq);
      expect(mockMotoristasService.deleteMyPhoto).toHaveBeenCalledWith('user-1', '127.0.0.1');
      expect(result).toEqual({ success: true, message: 'Foto de perfil removida.' });
    });
  });
});
