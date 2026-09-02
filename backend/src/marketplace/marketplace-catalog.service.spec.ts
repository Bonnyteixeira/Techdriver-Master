import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MarketplaceCatalogService } from './marketplace-catalog.service';
import { MarketplaceProduct } from './entities/marketplace-product.entity';
import { MarketplaceServiceItem } from './entities/marketplace-service.entity';
import { MarketplaceBenefit } from './entities/marketplace-benefit.entity';
import { MarketplaceAgreement } from './entities/marketplace-agreement.entity';
import { MarketplaceInsurance } from './entities/marketplace-insurance.entity';
import { MarketplaceCourse } from './entities/marketplace-course.entity';
import { MarketplaceSubscription } from './entities/marketplace-subscription.entity';
import { MarketplaceOffer } from './entities/marketplace-offer.entity';
import { MarketplaceOrder } from './entities/marketplace-order.entity';
import { MarketplaceCommission, MarketplaceCommissionStatus } from './entities/marketplace-commission.entity';
import { MarketplacePartner } from './entities/marketplace-partner.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Repo falso mínimo — cada teste sobrescreve o que precisa.
const repo = () => ({
  createQueryBuilder: jest.fn(() => ({ orderBy: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), setLock: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([]), getOne: jest.fn().mockResolvedValue(null) })),
  findOne: jest.fn().mockResolvedValue(null),
  create: jest.fn((x) => x),
  save: jest.fn((x) => ({ id: 'new-id', ...x })),
  update: jest.fn(),
  delete: jest.fn(),
  count: jest.fn().mockResolvedValue(0),
});

describe('MarketplaceCatalogService — motor comercial', () => {
  let svc: MarketplaceCatalogService;
  let orderRepo: ReturnType<typeof repo>;
  let partnerRepo: ReturnType<typeof repo>;
  let commissionRepo: ReturnType<typeof repo>;

  beforeEach(async () => {
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        MarketplaceCatalogService,
        { provide: AuditLogsService, useValue: { log: jest.fn() } },
        { provide: DataSource, useValue: { transaction: jest.fn() } },
        ...[MarketplaceProduct, MarketplaceServiceItem, MarketplaceBenefit, MarketplaceAgreement, MarketplaceInsurance, MarketplaceCourse, MarketplaceSubscription, MarketplaceOffer, MarketplaceOrder, MarketplaceCommission, MarketplacePartner]
          .map((e) => ({ provide: getRepositoryToken(e), useValue: repo() })),
      ],
    }).compile();

    svc = mod.get(MarketplaceCatalogService);
    orderRepo = mod.get(getRepositoryToken(MarketplaceOrder));
    partnerRepo = mod.get(getRepositoryToken(MarketplacePartner));
    commissionRepo = mod.get(getRepositoryToken(MarketplaceCommission));
  });

  describe('assertUuid — id malformado nunca chega ao banco', () => {
    it('updateOrderStatus com id "undefined" → 404 (não 500)', async () => {
      await expect(svc.updateOrderStatus('undefined', 'PAGO', 't1')).rejects.toBeInstanceOf(NotFoundException);
    });
    it('markCommissionPaid com id não-UUID → 404', async () => {
      await expect(svc.markCommissionPaid('123', 't1')).rejects.toBeInstanceOf(NotFoundException);
    });
    it('removeCommission com id não-UUID → 404', async () => {
      await expect(svc.removeCommission('x', 't1')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateOrderStatus — validação de enum antes da transação', () => {
    it('status inexistente → 400', async () => {
      await expect(svc.updateOrderStatus('11111111-1111-4111-8111-111111111111', 'EXPLODIR', 't1'))
        .rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('createCommission — valorGerado é DERIVADO, nunca vem do cliente', () => {
    const tenantId = 't1';

    it('sem tenantId → 400', async () => {
      await expect(svc.createCommission('', {})).rejects.toBeInstanceOf(BadRequestException);
    });

    it('valorFixo tem precedência: R$ 30 fixo → valorGerado 30', async () => {
      const nova = await svc.createCommission(tenantId, { valorFixo: 30, parceiroNome: 'P' });
      expect(commissionRepo.save).toHaveBeenCalledWith(expect.objectContaining({ valorGerado: 30, status: MarketplaceCommissionStatus.PENDENTE }));
      expect(nova.id).toBe('new-id');
    });

    it('percentual sem pedido → 422 (não há base para calcular)', async () => {
      await expect(svc.createCommission(tenantId, { percentual: 10 })).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('percentual 10% sobre pedido de R$ 200 → valorGerado 20, baseCalculo 200', async () => {
      orderRepo.findOne.mockResolvedValueOnce({ id: 'o1', tenantId, valor: 200, comissaoPercentual: 0, itemNome: 'X' });
      await svc.createCommission(tenantId, { pedidoId: 'o1', percentual: 10 });
      expect(commissionRepo.save).toHaveBeenCalledWith(expect.objectContaining({ valorGerado: 20, baseCalculo: 200 }));
    });

    it('sem valorFixo/percentual, mas pedido tem comissão 25% → deriva 25% do valor', async () => {
      orderRepo.findOne.mockResolvedValueOnce({ id: 'o1', tenantId, valor: 400, comissaoPercentual: 25, itemNome: 'X' });
      await svc.createCommission(tenantId, { pedidoId: 'o1' });
      expect(commissionRepo.save).toHaveBeenCalledWith(expect.objectContaining({ valorGerado: 100, percentual: 25 }));
    });

    it('nada informado e pedido sem comissão → 422', async () => {
      orderRepo.findOne.mockResolvedValueOnce({ id: 'o1', tenantId, valor: 400, comissaoPercentual: 0, itemNome: 'X' });
      await expect(svc.createCommission(tenantId, { pedidoId: 'o1' })).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('pedido de outro tenant → 404 (isolamento)', async () => {
      orderRepo.findOne.mockResolvedValueOnce({ id: 'o1', tenantId: 'OUTRO', valor: 200 });
      await expect(svc.createCommission(tenantId, { pedidoId: 'o1', valorFixo: 5 })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('parceiro de outro tenant → 404 (isolamento)', async () => {
      partnerRepo.findOne.mockResolvedValueOnce({ id: 'p1', tenantId: 'OUTRO', name: 'P' });
      await expect(svc.createCommission(tenantId, { parceiroId: 'p1', valorFixo: 5 })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('violação 23505 (comissão duplicada pedido+parceiro) → 409', async () => {
      commissionRepo.save.mockRejectedValueOnce({ code: '23505' });
      await expect(svc.createCommission(tenantId, { valorFixo: 5 })).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('removeCommission — histórico financeiro protegido', () => {
    it('comissão PAGA não pode ser excluída → 409', async () => {
      commissionRepo.findOne.mockResolvedValueOnce({ id: 'c1', tenantId: 't1', status: MarketplaceCommissionStatus.PAGA });
      await expect(svc.removeCommission('11111111-1111-4111-8111-111111111111', 't1')).rejects.toBeInstanceOf(ConflictException);
    });
    it('comissão PENDENTE pode ser excluída', async () => {
      commissionRepo.findOne.mockResolvedValueOnce({ id: 'c1', tenantId: 't1', status: MarketplaceCommissionStatus.PENDENTE });
      await svc.removeCommission('11111111-1111-4111-8111-111111111111', 't1');
      expect(commissionRepo.delete).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111');
    });
  });

  describe('removeProduct — guarda de dependência', () => {
    it('produto com pedidos no histórico → 409', async () => {
      const productRepo = (svc as unknown as { productRepo: ReturnType<typeof repo> }).productRepo;
      productRepo.findOne.mockResolvedValueOnce({ id: 'p1', tenantId: 't1' });
      orderRepo.count.mockResolvedValueOnce(3);
      await expect(svc.removeProduct('p1', 't1')).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
