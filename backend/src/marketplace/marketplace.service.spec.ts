import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { MarketplaceService } from './marketplace.service';
import { MarketplacePartner, PartnerCategory, PartnerStatus } from './entities/marketplace-partner.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo  = { createQueryBuilder: jest.fn(), findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn(), softDelete: jest.fn() };
const mockAudit = { log: jest.fn() };

const makePartner = (overrides: Partial<MarketplacePartner> = {}): MarketplacePartner => ({
  id:           'partner-1',
  tenantId:     'tenant-1',
  name:         'Oficina São Paulo',
  category:     PartnerCategory.OFICINA,
  status:       PartnerStatus.PENDENTE,
  contactEmail: 'contato@oficina.com',
  cnpj:              '12.345.678/0001-90',
  contactPhone:      null as any,
  description:       null as any,
  websiteUrl:        null as any,
  razaoSocial:       null as any,
  inscricaoEstadual: null as any,
  responsavel:       null as any,
  ddd:               null as any,
  whatsapp:          null as any,
  cep:               null as any,
  endereco:          null as any,
  numero:            null as any,
  complemento:       null as any,
  bairro:            null as any,
  cidade:            null as any,
  estado:            null as any,
  beneficios:        null as any,
  createdAt:    new Date(),
  updatedAt:    new Date(),
  deletedAt:    null as any,
  ...overrides,
});

// QueryBuilder chainable mock
const makeQB = (count = 0, rows: any[] = []) => {
  const qb: any = {
    where:    jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy:  jest.fn().mockReturnThis(),
    skip:     jest.fn().mockReturnThis(),
    take:     jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(count),
    getMany:  jest.fn().mockResolvedValue(rows),
  };
  return qb;
};

describe('MarketplaceService — doc/17 §Fase 7', () => {
  let service: MarketplaceService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MarketplaceService,
        { provide: getRepositoryToken(MarketplacePartner), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<MarketplaceService>(MarketplaceService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((dto: any) => dto);
  });

  // ─── findAll ──────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('retorna parceiros paginados do tenant', async () => {
      const partners = [makePartner(), makePartner({ id: 'partner-2' })];
      mockRepo.createQueryBuilder.mockReturnValue(makeQB(2, partners));

      const result = await service.findAll('tenant-1');

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
    });

    it('filtra por categoria quando informada', async () => {
      const qb = makeQB(1, [makePartner()]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-1', PartnerCategory.OFICINA);

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('category'),
        expect.objectContaining({ category: PartnerCategory.OFICINA }),
      );
    });

    it('filtra por status quando informado', async () => {
      const qb = makeQB(1, [makePartner({ status: PartnerStatus.ATIVO })]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-1', undefined, PartnerStatus.ATIVO);

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('status'),
        expect.objectContaining({ status: PartnerStatus.ATIVO }),
      );
    });

    it('isolamento — sempre filtra pelo tenantId (RN-002)', async () => {
      const qb = makeQB(0, []);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-X');

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        expect.objectContaining({ tenantId: 'tenant-X' }),
      );
    });
  });

  // ─── findOne ──────────────────────────────────────────────────────────────

  describe('findOne', () => {
    it('retorna o parceiro quando encontrado', async () => {
      mockRepo.findOne.mockResolvedValue(makePartner());
      const result = await service.findOne('partner-1', 'tenant-1');
      expect(result.id).toBe('partner-1');
    });

    it('lança NotFoundException para parceiro inexistente ou de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('ghost', 'tenant-1')).rejects.toThrow(NotFoundException);
    });

    // Fechamento pra produção (2026-09-22) — achado real (bug de
    // disponibilidade): Matriz (tenantId undefined, nunca null) buscando
    // parceiro de qualquer franquia por id — where não pode incluir
    // tenantId: null, senão nunca casa com um parceiro real.
    it('Matriz (tenantId undefined) busca sem filtro de tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makePartner({ tenantId: 'de-outra-franquia' }));
      const result = await service.findOne('partner-1', undefined);
      // Chave AUSENTE (TypeORM 1.x lança erro com tenantId: undefined no where —
      // era o 500 do detalhe de parceiro para a Matriz).
      const { where } = mockRepo.findOne.mock.calls[0][0];
      expect(Object.keys(where)).toEqual(['id']);
      expect(result.tenantId).toBe('de-outra-franquia');
    });
  });

  // ─── create ───────────────────────────────────────────────────────────────

  describe('create', () => {
    it('persiste o parceiro com tenantId correto', async () => {
      const novo = makePartner();
      mockRepo.save.mockResolvedValue(novo);

      const result = await service.create('tenant-1', 'user-1', {
        name: 'Oficina São Paulo',
        category: PartnerCategory.OFICINA,
        contactEmail: 'contato@oficina.com',
      });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', category: PartnerCategory.OFICINA }),
      );
      expect(result.name).toBe('Oficina São Paulo');
    });

    it('registra MARKETPLACE_PARTNER_CREATED no AuditLog', async () => {
      mockRepo.save.mockResolvedValue(makePartner());

      await service.create('tenant-1', 'user-1', {
        name: 'Lava-Rápido Top',
        category: PartnerCategory.LAVA_RAPIDO,
        contactEmail: 'lava@rapido.com',
      });

      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'MARKETPLACE_PARTNER_CREATED', tenantId: 'tenant-1' }),
      );
    });

    it('aceita todas as 6 categorias do doc/17', async () => {
      for (const category of Object.values(PartnerCategory)) {
        mockRepo.save.mockResolvedValue(makePartner({ category }));
        const result = await service.create('tenant-1', 'user-1', {
          name: `Parceiro ${category}`,
          category,
          contactEmail: `${category}@test.com`,
        });
        expect(result.category).toBe(category);
      }
    });
  });

  // ─── update ───────────────────────────────────────────────────────────────

  describe('update', () => {
    it('atualiza e retorna o parceiro', async () => {
      const atualizado = makePartner({ name: 'Oficina Nova', status: PartnerStatus.ATIVO });
      mockRepo.findOne
        .mockResolvedValueOnce(makePartner())
        .mockResolvedValueOnce(atualizado);
      mockRepo.update.mockResolvedValue({ affected: 1 });

      const result = await service.update('partner-1', 'tenant-1', 'user-1', { name: 'Oficina Nova' });

      expect(mockRepo.update).toHaveBeenCalledWith('partner-1', { name: 'Oficina Nova' });
      expect(result.name).toBe('Oficina Nova');
    });

    it('registra MARKETPLACE_PARTNER_UPDATED no AuditLog', async () => {
      const partner = makePartner();
      mockRepo.findOne.mockResolvedValue(partner);
      mockRepo.update.mockResolvedValue({ affected: 1 });

      await service.update('partner-1', 'tenant-1', 'user-1', { description: 'Nova descrição' });

      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'MARKETPLACE_PARTNER_UPDATED' }),
      );
    });

    // Fechamento pra produção (2026-09-22) — Matriz editando o parceiro de
    // uma franquia específica: escopo do chamador é undefined, mas a
    // auditoria deve registrar o tenantId REAL do recurso, não undefined.
    it('Matriz edita parceiro de qualquer franquia (escopo undefined) e a auditoria usa o tenantId real do recurso', async () => {
      const partner = makePartner({ tenantId: 'franquia-alvo' });
      mockRepo.findOne.mockResolvedValue(partner);
      mockRepo.update.mockResolvedValue({ affected: 1 });

      await service.update('partner-1', undefined, 'user-matriz', { name: 'Editado pela Matriz' });

      expect(mockRepo.findOne).toHaveBeenCalledWith({ where: { id: 'partner-1', tenantId: undefined } });
      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'MARKETPLACE_PARTNER_UPDATED', tenantId: 'franquia-alvo' }),
      );
    });
  });

  // ─── activate / suspend ───────────────────────────────────────────────────

  describe('activate / suspend', () => {
    it('activate muda status para ATIVO', async () => {
      const ativo = makePartner({ status: PartnerStatus.ATIVO });
      mockRepo.findOne.mockResolvedValue(makePartner()).mockResolvedValueOnce(makePartner()).mockResolvedValueOnce(ativo);
      mockRepo.update.mockResolvedValue({ affected: 1 });

      await service.activate('partner-1', 'tenant-1', 'user-1');
      expect(mockRepo.update).toHaveBeenCalledWith('partner-1', expect.objectContaining({ status: PartnerStatus.ATIVO }));
    });

    it('suspend muda status para SUSPENSO', async () => {
      mockRepo.findOne.mockResolvedValue(makePartner());
      mockRepo.update.mockResolvedValue({ affected: 1 });

      await service.suspend('partner-1', 'tenant-1', 'user-1');
      expect(mockRepo.update).toHaveBeenCalledWith('partner-1', expect.objectContaining({ status: PartnerStatus.SUSPENSO }));
    });
  });

  // ─── remove ───────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('executa soft delete e audita', async () => {
      mockRepo.findOne.mockResolvedValue(makePartner());
      mockRepo.softDelete.mockResolvedValue({ affected: 1 });

      await service.remove('partner-1', 'tenant-1', 'user-1');

      expect(mockRepo.softDelete).toHaveBeenCalledWith('partner-1');
      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'MARKETPLACE_PARTNER_REMOVED' }),
      );
    });

    it('lança NotFoundException se parceiro não pertencer ao tenant', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('ghost', 'tenant-1', 'user-1')).rejects.toThrow(NotFoundException);
    });
  });
});
