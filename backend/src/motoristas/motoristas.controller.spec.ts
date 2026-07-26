import { Test, TestingModule } from '@nestjs/testing';
import { MotoristasController } from './motoristas.controller';
import { MotoristasService } from './motoristas.service';
import { MotoristaSatus } from './entities/motorista.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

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
};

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
    it('repassa filtros e paginação numérica', async () => {
      mockMotoristasService.findAll.mockResolvedValue({ data: [{ id: 'm1' }], total: 1 });

      const result = await controller.findAll('t1', MotoristaSatus.ATIVO, 2 as any, 10 as any);

      expect(mockMotoristasService.findAll).toHaveBeenCalledWith('t1', MotoristaSatus.ATIVO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'm1' }], total: 1 });
    });
  });

  describe('getStats', () => {
    it('retorna estatísticas envelopadas', async () => {
      mockMotoristasService.getStats.mockResolvedValue({ total: 10 });
      const result = await controller.getStats('t1');
      expect(mockMotoristasService.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { total: 10 } });
    });
  });

  describe('findOne', () => {
    it('retorna o motorista encontrado envelopado', async () => {
      mockMotoristasService.findOne.mockResolvedValue({ id: 'm1' });
      const result = await controller.findOne('m1');
      expect(mockMotoristasService.findOne).toHaveBeenCalledWith('m1');
      expect(result).toEqual({ success: true, data: { id: 'm1' } });
    });
  });

  describe('create', () => {
    it('cadastra o motorista e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'João' } as any;
      mockMotoristasService.create.mockResolvedValue({ id: 'm1', ...dto });
      const result = await controller.create(dto);
      expect(mockMotoristasService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ success: true, message: 'Motorista cadastrado com sucesso', data: { id: 'm1', ...dto } });
    });
  });

  describe('update', () => {
    it('atualiza o motorista e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'Atualizado' } as any;
      mockMotoristasService.update.mockResolvedValue({ id: 'm1', ...dto });
      const result = await controller.update('m1', dto);
      expect(mockMotoristasService.update).toHaveBeenCalledWith('m1', dto);
      expect(result).toEqual({ success: true, message: 'Motorista atualizado', data: { id: 'm1', ...dto } });
    });
  });

  describe('approve', () => {
    it('aprova o motorista', async () => {
      mockMotoristasService.approve.mockResolvedValue({ id: 'm1', status: MotoristaSatus.ATIVO });
      const result = await controller.approve('m1');
      expect(mockMotoristasService.approve).toHaveBeenCalledWith('m1');
      expect(result).toEqual({ success: true, message: 'Motorista aprovado', data: { id: 'm1', status: MotoristaSatus.ATIVO } });
    });
  });

  describe('activate', () => {
    it('ativa o motorista', async () => {
      mockMotoristasService.activate.mockResolvedValue({ id: 'm1', status: MotoristaSatus.ATIVO });
      const result = await controller.activate('m1');
      expect(mockMotoristasService.activate).toHaveBeenCalledWith('m1');
      expect(result).toEqual({ success: true, message: 'Motorista ativado', data: { id: 'm1', status: MotoristaSatus.ATIVO } });
    });
  });

  describe('suspend', () => {
    it('suspende o motorista repassando o motivo', async () => {
      mockMotoristasService.suspend.mockResolvedValue({ id: 'm1', status: MotoristaSatus.SUSPENSO });
      const result = await controller.suspend('m1', { reason: 'doc vencido' });
      expect(mockMotoristasService.suspend).toHaveBeenCalledWith('m1', 'doc vencido');
      expect(result).toEqual({ success: true, message: 'Motorista suspenso', data: { id: 'm1', status: MotoristaSatus.SUSPENSO } });
    });
  });

  describe('block', () => {
    it('bloqueia o motorista repassando o motivo', async () => {
      mockMotoristasService.block.mockResolvedValue({ id: 'm1', status: MotoristaSatus.BLOQUEADO });
      const result = await controller.block('m1', { reason: 'fraude' });
      expect(mockMotoristasService.block).toHaveBeenCalledWith('m1', 'fraude');
      expect(result).toEqual({ success: true, message: 'Motorista bloqueado', data: { id: 'm1', status: MotoristaSatus.BLOQUEADO } });
    });
  });

  describe('setOnlineStatus', () => {
    it('altera o status online e a mensagem reflete o novo status em minúsculas', async () => {
      mockMotoristasService.setOnlineStatus.mockResolvedValue({ id: 'm1', online: 'ONLINE' });
      const result = await controller.setOnlineStatus('m1', { status: 'ONLINE' });
      expect(mockMotoristasService.setOnlineStatus).toHaveBeenCalledWith('m1', 'ONLINE');
      expect(result).toEqual({ success: true, message: 'Motorista online', data: { id: 'm1', online: 'ONLINE' } });
    });
  });

  describe('submitDocuments', () => {
    it('envia documento repassando tipo e url separadamente', async () => {
      mockMotoristasService.addDocument.mockResolvedValue({ id: 'm1' });
      const result = await controller.submitDocuments('m1', { documentType: 'CNH', documentUrl: 'http://x/doc.png' });
      expect(mockMotoristasService.addDocument).toHaveBeenCalledWith('m1', 'CNH', 'http://x/doc.png');
      expect(result).toEqual({ success: true, message: 'Documento enviado para análise', data: { id: 'm1' } });
    });
  });

  describe('remove', () => {
    it('faz soft delete e retorna mensagem de sucesso', async () => {
      mockMotoristasService.softDelete.mockResolvedValue(undefined);
      const result = await controller.remove('m1');
      expect(mockMotoristasService.softDelete).toHaveBeenCalledWith('m1');
      expect(result).toEqual({ success: true, message: 'Motorista removido' });
    });
  });
});
