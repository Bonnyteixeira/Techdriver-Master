import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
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

  describe('findOne — escopo multi-tenant', () => {
    it('franquia (não-Matriz) sempre busca escopada ao próprio tenant', async () => {
      mockSvc.findOne.mockResolvedValue({ id: 'p1' });
      const result = await controller.findOne('p1', 't1', 'TENANT_ADMIN');
      expect(mockSvc.findOne).toHaveBeenCalledWith('p1', 't1');
      expect(result).toEqual({ success: true, data: { id: 'p1' } });
    });

    // Fechamento pra produção (2026-09-22) — achado real (bug de
    // disponibilidade): antes passava o tenantId do JWT direto, que é
    // `null` pra Matriz — `where: { id, tenantId: null }` nunca casava com
    // um parceiro real. Matriz precisa poder buscar QUALQUER parceiro por
    // id, então o escopo de tenant deve ser omitido (`undefined`), nunca
    // `null`, pro TypeORM não filtrar por tenant_id nenhum.
    it('Matriz busca qualquer parceiro por id, sem filtro de tenant (undefined, nunca null)', async () => {
      mockSvc.findOne.mockResolvedValue({ id: 'p1', tenantId: 'de-outra-franquia' });
      const result = await controller.findOne('p1', null as any, 'MASTER_ADMIN');
      expect(mockSvc.findOne).toHaveBeenCalledWith('p1', undefined);
      expect(result).toEqual({ success: true, data: { id: 'p1', tenantId: 'de-outra-franquia' } });
    });

    it('papel de franquia sem tenant no JWT → 403, nunca escopo de rede', async () => {
      mockSvc.findOne.mockClear();
      await expect(controller.findOne('p1', null as any, 'TENANT_ADMIN')).rejects.toThrow(ForbiddenException);
      expect(mockSvc.findOne).not.toHaveBeenCalled();
    });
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

  it('update repassa id/tenantId/userId/dto (franquia escopada)', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.update.mockResolvedValue({ id: 'p1', ...dto });
    const result = await controller.update('p1', 't1', 'TENANT_ADMIN', 'u1', dto);
    expect(mockSvc.update).toHaveBeenCalledWith('p1', 't1', 'u1', dto);
    expect(result).toEqual({ success: true, message: 'Parceiro atualizado', data: { id: 'p1', ...dto } });
  });

  // Fechamento pra produção (2026-09-22) — mesmo achado do findOne: Matriz
  // editando o parceiro de uma franquia específica não pode ter o tenantId
  // do próprio JWT (null) usado como filtro.
  it('update da Matriz nunca filtra por tenantId (undefined, nunca null)', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.update.mockResolvedValue({ id: 'p1', ...dto });
    await controller.update('p1', null as any, 'MASTER_ADMIN', 'u1', dto);
    expect(mockSvc.update).toHaveBeenCalledWith('p1', undefined, 'u1', dto);
  });

  it('activate ativa o parceiro no escopo do tenant', async () => {
    mockSvc.activate.mockResolvedValue({ id: 'p1', status: PartnerStatus.ATIVO });
    const result = await controller.activate('p1', 't1', 'TENANT_ADMIN', 'u1');
    expect(mockSvc.activate).toHaveBeenCalledWith('p1', 't1', 'u1');
    expect(result).toEqual({ success: true, message: 'Parceiro ativado', data: { id: 'p1', status: PartnerStatus.ATIVO } });
  });

  it('suspend suspende o parceiro no escopo do tenant', async () => {
    mockSvc.suspend.mockResolvedValue({ id: 'p1', status: PartnerStatus.SUSPENSO });
    const result = await controller.suspend('p1', 't1', 'TENANT_ADMIN', 'u1');
    expect(mockSvc.suspend).toHaveBeenCalledWith('p1', 't1', 'u1');
    expect(result).toEqual({ success: true, message: 'Parceiro suspenso', data: { id: 'p1', status: PartnerStatus.SUSPENSO } });
  });

  it('remove faz soft delete sem retornar corpo (204)', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('p1', 't1', 'TENANT_ADMIN', 'u1');
    expect(mockSvc.remove).toHaveBeenCalledWith('p1', 't1', 'u1');
    expect(result).toBeUndefined();
  });

  it('remove da Matriz nunca filtra por tenantId (undefined, nunca null)', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    await controller.remove('p1', null as any, 'SUPER_ADMIN', 'u1');
    expect(mockSvc.remove).toHaveBeenCalledWith('p1', undefined, 'u1');
  });
});
