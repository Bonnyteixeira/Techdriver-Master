import { Test, TestingModule } from '@nestjs/testing';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';
import { PartnerCategory, PartnerStatus } from './entities/marketplace-partner.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  activate: jest.fn(),
  suspend: jest.fn(),
  remove: jest.fn(),
};

describe('MarketplaceController', () => {
  let controller: MarketplaceController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MarketplaceController],
      providers: [{ provide: MarketplaceService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MarketplaceController>(MarketplaceController);
    jest.clearAllMocks();
  });

  describe('findAll — escopo multi-tenant', () => {
    it('franquia (não-Matriz) nunca escapa do próprio tenant, mesmo informando ?tenantId=', async () => {
      mockSvc.findAll.mockResolvedValue({ data: [], total: 0 });

      await controller.findAll('t-propria', 'TENANT_ADMIN', 'outro-tenant', undefined, undefined, undefined, undefined, 1 as any, 20 as any);

      expect(mockSvc.findAll).toHaveBeenCalledWith('t-propria', undefined, undefined, undefined, undefined, 1, 20);
    });

    it('Matriz pode filtrar por uma franquia específica via query', async () => {
      mockSvc.findAll.mockResolvedValue({ data: [], total: 0 });

      await controller.findAll(null as any, 'MASTER_ADMIN', 't-alvo', PartnerCategory.SEGUROS, PartnerStatus.ATIVO, 'SP', 'SP', 2 as any, 10 as any);

      expect(mockSvc.findAll).toHaveBeenCalledWith('t-alvo', PartnerCategory.SEGUROS, PartnerStatus.ATIVO, 'SP', 'SP', 2, 10);
    });

    it('Matriz sem ?tenantId= vê toda a rede (undefined)', async () => {
      mockSvc.findAll.mockResolvedValue({ data: [], total: 0 });

      await controller.findAll(null as any, 'SUPER_ADMIN', undefined, undefined, undefined, undefined, undefined, 1 as any, 20 as any);

      expect(mockSvc.findAll).toHaveBeenCalledWith(undefined, undefined, undefined, undefined, undefined, 1, 20);
    });
  });

  it('findOne retorna o parceiro escopado ao tenant do chamador', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'p1' });
    const result = await controller.findOne('p1', 't1');
    expect(mockSvc.findOne).toHaveBeenCalledWith('p1', 't1');
    expect(result).toEqual({ success: true, data: { id: 'p1' } });
  });

  describe('create — escopo multi-tenant', () => {
    it('franquia sempre cria no próprio tenant, mesmo que o dto informe outro', async () => {
      const dto = { nome: 'Parceiro X', tenantId: 'outro-tenant' } as any;
      mockSvc.create.mockResolvedValue({ id: 'p1' });

      await controller.create('t-propria', 'TENANT_ADMIN', 'u1', dto);

      expect(mockSvc.create).toHaveBeenCalledWith('t-propria', 'u1', dto);
    });

    it('Matriz pode cadastrar em nome de uma franquia específica via dto.tenantId', async () => {
      const dto = { nome: 'Parceiro X', tenantId: 't-alvo' } as any;
      mockSvc.create.mockResolvedValue({ id: 'p1' });

      const result = await controller.create('t-matriz', 'MASTER_ADMIN', 'u1', dto);

      expect(mockSvc.create).toHaveBeenCalledWith('t-alvo', 'u1', dto);
      expect(result).toEqual({ success: true, message: 'Parceiro cadastrado com sucesso', data: { id: 'p1' } });
    });
  });

  it('update repassa id/tenantId/userId/dto', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.update.mockResolvedValue({ id: 'p1', ...dto });
    const result = await controller.update('p1', 't1', 'u1', dto);
    expect(mockSvc.update).toHaveBeenCalledWith('p1', 't1', 'u1', dto);
    expect(result).toEqual({ success: true, message: 'Parceiro atualizado', data: { id: 'p1', ...dto } });
  });

  it('activate ativa o parceiro no escopo do tenant', async () => {
    mockSvc.activate.mockResolvedValue({ id: 'p1', status: PartnerStatus.ATIVO });
    const result = await controller.activate('p1', 't1', 'u1');
    expect(mockSvc.activate).toHaveBeenCalledWith('p1', 't1', 'u1');
    expect(result).toEqual({ success: true, message: 'Parceiro ativado', data: { id: 'p1', status: PartnerStatus.ATIVO } });
  });

  it('suspend suspende o parceiro no escopo do tenant', async () => {
    mockSvc.suspend.mockResolvedValue({ id: 'p1', status: PartnerStatus.SUSPENSO });
    const result = await controller.suspend('p1', 't1', 'u1');
    expect(mockSvc.suspend).toHaveBeenCalledWith('p1', 't1', 'u1');
    expect(result).toEqual({ success: true, message: 'Parceiro suspenso', data: { id: 'p1', status: PartnerStatus.SUSPENSO } });
  });

  it('remove faz soft delete sem retornar corpo (204)', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('p1', 't1', 'u1');
    expect(mockSvc.remove).toHaveBeenCalledWith('p1', 't1', 'u1');
    expect(result).toBeUndefined();
  });
});
