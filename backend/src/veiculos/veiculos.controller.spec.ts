import { Test, TestingModule } from '@nestjs/testing';
import { VeiculosController } from './veiculos.controller';
import { VeiculosService } from './veiculos.service';
import { VeiculoCategoria, VeiculoStatus } from './entities/veiculo.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

const allowGuard = { canActivate: () => true };
const user = { role: Role.TENANT_ADMIN, tenantId: 't1' };

const mockVeiculosService = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  activate: jest.fn(),
  setManutencao: jest.fn(),
  block: jest.fn(),
  vincularMotorista: jest.fn(),
  softDelete: jest.fn(),
};

describe('VeiculosController', () => {
  let controller: VeiculosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [VeiculosController],
      providers: [{ provide: VeiculosService, useValue: mockVeiculosService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<VeiculosController>(VeiculosController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa o requester, todos os filtros e paginação numérica', async () => {
      mockVeiculosService.findAll.mockResolvedValue({ data: [{ id: 'v1' }], total: 1 });

      const tenantIdQuery = '11111111-1111-4111-8111-111111111111';
      const result = await controller.findAll(user, tenantIdQuery, 'm1', VeiculoCategoria.SUV, VeiculoStatus.ATIVO, 2 as any, 10 as any);

      expect(mockVeiculosService.findAll).toHaveBeenCalledWith(user, tenantIdQuery, 'm1', VeiculoCategoria.SUV, VeiculoStatus.ATIVO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'v1' }], total: 1 });
    });

    // Fechamento pra produção (2026-09-22) — Central Operacional Live (Gate
    // Adversarial: "FRANCHISEE 403") consome este endpoint pro dashboard ao
    // vivo da própria franquia. FRANCHISEE entra só aqui (leitura) — os
    // endpoints de gestão continuam sem ele.
    it('FRANCHISEE tem acesso de leitura à listagem, mas não aos endpoints de gestão', () => {
      const readRoles: Role[] = Reflect.getMetadata(ROLES_KEY, VeiculosController.prototype.findAll);
      expect(readRoles).toContain(Role.FRANCHISEE);

      const updateRoles: Role[] = Reflect.getMetadata(ROLES_KEY, VeiculosController.prototype.update);
      expect(updateRoles).not.toContain(Role.FRANCHISEE);
    });
  });

  describe('getStats', () => {
    it('retorna estatísticas envelopadas', async () => {
      mockVeiculosService.getStats.mockResolvedValue({ total: 5 });
      const result = await controller.getStats(user, 't1');
      expect(mockVeiculosService.getStats).toHaveBeenCalledWith(user, 't1');
      expect(result).toEqual({ success: true, data: { total: 5 } });
    });
  });

  describe('findOne', () => {
    it('retorna o veículo encontrado envelopado, repassando o requester', async () => {
      mockVeiculosService.findOne.mockResolvedValue({ id: 'v1' });
      const result = await controller.findOne('v1', user);
      expect(mockVeiculosService.findOne).toHaveBeenCalledWith('v1', user);
      expect(result).toEqual({ success: true, data: { id: 'v1' } });
    });
  });

  describe('create', () => {
    it('cadastra o veículo e envelopa com mensagem de sucesso', async () => {
      const dto = { placa: 'ABC1D23' } as any;
      mockVeiculosService.create.mockResolvedValue({ id: 'v1', ...dto });
      const result = await controller.create(dto, user as any);
      expect(mockVeiculosService.create).toHaveBeenCalledWith(dto, user);
      expect(result).toEqual({ success: true, message: 'Veículo cadastrado com sucesso', data: { id: 'v1', ...dto } });
    });
  });

  describe('update', () => {
    it('atualiza o veículo e envelopa com mensagem de sucesso', async () => {
      const dto = { cor: 'Prata' } as any;
      mockVeiculosService.update.mockResolvedValue({ id: 'v1', ...dto });
      const result = await controller.update('v1', dto, user);
      expect(mockVeiculosService.update).toHaveBeenCalledWith('v1', dto, user);
      expect(result).toEqual({ success: true, message: 'Veículo atualizado', data: { id: 'v1', ...dto } });
    });
  });

  describe('activate', () => {
    it('ativa o veículo', async () => {
      mockVeiculosService.activate.mockResolvedValue({ id: 'v1', status: VeiculoStatus.ATIVO });
      const result = await controller.activate('v1', user);
      expect(mockVeiculosService.activate).toHaveBeenCalledWith('v1', user);
      expect(result).toEqual({ success: true, message: 'Veículo ativado', data: { id: 'v1', status: VeiculoStatus.ATIVO } });
    });
  });

  describe('manutencao', () => {
    it('coloca o veículo em manutenção', async () => {
      mockVeiculosService.setManutencao.mockResolvedValue({ id: 'v1', status: VeiculoStatus.EM_MANUTENCAO });
      const result = await controller.manutencao('v1', user);
      expect(mockVeiculosService.setManutencao).toHaveBeenCalledWith('v1', user);
      expect(result).toEqual({ success: true, message: 'Veículo em manutenção', data: { id: 'v1', status: VeiculoStatus.EM_MANUTENCAO } });
    });
  });

  describe('block', () => {
    it('bloqueia o veículo repassando o motivo', async () => {
      mockVeiculosService.block.mockResolvedValue({ id: 'v1', status: VeiculoStatus.BLOQUEADO });
      const result = await controller.block('v1', { reason: 'documentação irregular' }, user);
      expect(mockVeiculosService.block).toHaveBeenCalledWith('v1', 'documentação irregular', user);
      expect(result).toEqual({ success: true, message: 'Veículo bloqueado', data: { id: 'v1', status: VeiculoStatus.BLOQUEADO } });
    });
  });

  describe('vincular', () => {
    it('vincula o veículo ao motorista informado', async () => {
      mockVeiculosService.vincularMotorista.mockResolvedValue({ id: 'v1', motoristaId: 'm1' });
      const result = await controller.vincular('v1', 'm1', user);
      expect(mockVeiculosService.vincularMotorista).toHaveBeenCalledWith('v1', 'm1', user);
      expect(result).toEqual({ success: true, message: 'Veículo vinculado ao motorista', data: { id: 'v1', motoristaId: 'm1' } });
    });
  });

  describe('remove', () => {
    it('faz soft delete repassando requester + ip (V-07)', async () => {
      mockVeiculosService.softDelete.mockResolvedValue(undefined);
      const result = await controller.remove('v1', user as any, { ip: '10.0.0.2' } as any);
      expect(mockVeiculosService.softDelete).toHaveBeenCalledWith('v1', user, '10.0.0.2');
      expect(result).toEqual({ success: true, message: 'Veículo removido' });
    });
  });
});
