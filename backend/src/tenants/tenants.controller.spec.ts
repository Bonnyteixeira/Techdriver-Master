import { Test, TestingModule } from '@nestjs/testing';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';
import { TenantStatus } from './entities/tenant.entity';

const mockTenantsService = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  activate: jest.fn(),
  suspend: jest.fn(),
  block: jest.fn(),
};

describe('TenantsController', () => {
  let controller: TenantsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TenantsController],
      providers: [{ provide: TenantsService, useValue: mockTenantsService }],
    }).compile();

    controller = module.get<TenantsController>(TenantsController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa status/page/limit como número e envelopa a resposta', async () => {
      mockTenantsService.findAll.mockResolvedValue({ data: [{ id: 't1' }], total: 1 });

      const result = await controller.findAll(TenantStatus.ATIVO, 3 as any, 15 as any);

      expect(mockTenantsService.findAll).toHaveBeenCalledWith(TenantStatus.ATIVO, 3, 15);
      expect(result).toEqual({ success: true, data: [{ id: 't1' }], total: 1 });
    });
  });

  describe('findOne', () => {
    it('retorna o tenant encontrado envelopado', async () => {
      mockTenantsService.findOne.mockResolvedValue({ id: 't1', name: 'Franquia SP' });

      const result = await controller.findOne('t1');

      expect(mockTenantsService.findOne).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { id: 't1', name: 'Franquia SP' } });
    });
  });

  describe('create', () => {
    it('cria o tenant e envelopa com mensagem de sucesso', async () => {
      const dto = { name: 'Franquia RJ' } as any;
      mockTenantsService.create.mockResolvedValue({ id: 't2', ...dto });

      const result = await controller.create(dto);

      expect(mockTenantsService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({
        success: true,
        message: 'Operação criada com sucesso',
        data: { id: 't2', ...dto },
      });
    });
  });

  describe('update', () => {
    it('atualiza o tenant e envelopa com mensagem de sucesso', async () => {
      const dto = { name: 'Renomeada' } as any;
      mockTenantsService.update.mockResolvedValue({ id: 't1', name: 'Renomeada' });

      const result = await controller.update('t1', dto);

      expect(mockTenantsService.update).toHaveBeenCalledWith('t1', dto);
      expect(result).toEqual({
        success: true,
        message: 'Operação atualizada',
        data: { id: 't1', name: 'Renomeada' },
      });
    });
  });

  describe('remove', () => {
    it('faz soft delete e retorna mensagem de sucesso', async () => {
      mockTenantsService.softDelete.mockResolvedValue(undefined);

      const result = await controller.remove('t1');

      expect(mockTenantsService.softDelete).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, message: 'Operação encerrada' });
    });
  });

  describe('activate', () => {
    it('ativa o tenant e envelopa com mensagem de sucesso', async () => {
      mockTenantsService.activate.mockResolvedValue({ id: 't1', status: TenantStatus.ATIVO });

      const result = await controller.activate('t1', 'user-1');

      expect(mockTenantsService.activate).toHaveBeenCalledWith('t1', 'user-1');
      expect(result).toEqual({
        success: true,
        message: 'Operação ativada',
        data: { id: 't1', status: TenantStatus.ATIVO },
      });
    });
  });

  describe('suspend', () => {
    it('suspende o tenant repassando o motivo', async () => {
      mockTenantsService.suspend.mockResolvedValue({ id: 't1', status: TenantStatus.SUSPENSO });

      const result = await controller.suspend('t1', 'inadimplência');

      expect(mockTenantsService.suspend).toHaveBeenCalledWith('t1', 'inadimplência');
      expect(result).toEqual({
        success: true,
        message: 'Operação suspensa',
        data: { id: 't1', status: TenantStatus.SUSPENSO },
      });
    });
  });

  describe('block', () => {
    it('bloqueia o tenant repassando o motivo', async () => {
      mockTenantsService.block.mockResolvedValue({ id: 't1', status: TenantStatus.BLOQUEADO });

      const result = await controller.block('t1', 'fraude confirmada');

      expect(mockTenantsService.block).toHaveBeenCalledWith('t1', 'fraude confirmada');
      expect(result).toEqual({
        success: true,
        message: 'Operação bloqueada',
        data: { id: 't1', status: TenantStatus.BLOQUEADO },
      });
    });
  });
});
