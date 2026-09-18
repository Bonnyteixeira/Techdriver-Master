import { Test, TestingModule } from '@nestjs/testing';
import { MarketplaceCatalogController } from './marketplace-catalog.controller';
import { MarketplaceCatalogService } from './marketplace-catalog.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria', sub: 'u1' };
const matriz = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u2' };

function makeSubResource() {
  return { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() };
}

const mockSvc = {
  products: makeSubResource(),
  services: makeSubResource(),
  benefits: makeSubResource(),
  agreements: makeSubResource(),
  insurances: makeSubResource(),
  courses: makeSubResource(),
  subscriptions: makeSubResource(),
  offers: makeSubResource(),
  createOffer: jest.fn(),
  updateOffer: jest.fn(),
  removeProduct: jest.fn(),
  removeService: jest.fn(),
  listOrders: jest.fn(),
  createOrder: jest.fn(),
  updateOrderStatus: jest.fn(),
  listCommissions: jest.fn(),
  createCommission: jest.fn(),
  markCommissionPaid: jest.fn(),
  removeCommission: jest.fn(),
};

describe('MarketplaceCatalogController', () => {
  let controller: MarketplaceCatalogController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MarketplaceCatalogController],
      providers: [{ provide: MarketplaceCatalogService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MarketplaceCatalogController>(MarketplaceCatalogController);
    Object.values(mockSvc).forEach((v: any) => {
      if (typeof v === 'function') v.mockReset();
      else Object.values(v).forEach((fn: any) => fn.mockReset());
    });
  });

  // As 8 sub-entidades de catálogo (products/services/benefits/agreements/insurances/
  // courses/subscriptions/offers) seguem o mesmo padrão list/create/update/remove —
  // testadas em tabela para cobrir as 32 combinações sem 32 blocos repetidos.
  const groups: Array<{
    key: keyof typeof mockSvc;
    list: () => Promise<any>;
    create: (dto: any) => Promise<any>;
    update: (id: string, dto: any) => Promise<any>;
    remove: (id: string) => Promise<any>;
    label: string;
  }> = [
    { key: 'benefits', label: 'Benefício', list: () => controller.list3(franquia, undefined), create: (d) => controller.create3('t-propria', d, franquia), update: (id, d) => controller.update3(id, d, franquia), remove: (id) => controller.remove3(id, franquia) },
    { key: 'agreements', label: 'Convênio', list: () => controller.list4(franquia, undefined), create: (d) => controller.create4('t-propria', d, franquia), update: (id, d) => controller.update4(id, d, franquia), remove: (id) => controller.remove4(id, franquia) },
    { key: 'insurances', label: 'Seguro', list: () => controller.list5(franquia, undefined), create: (d) => controller.create5('t-propria', d, franquia), update: (id, d) => controller.update5(id, d, franquia), remove: (id) => controller.remove5(id, franquia) },
    { key: 'courses', label: 'Curso', list: () => controller.list6(franquia, undefined), create: (d) => controller.create6('t-propria', d, franquia), update: (id, d) => controller.update6(id, d, franquia), remove: (id) => controller.remove6(id, franquia) },
    { key: 'subscriptions', label: 'Assinatura', list: () => controller.list7(franquia, undefined), create: (d) => controller.create7('t-propria', d, franquia), update: (id, d) => controller.update7(id, d, franquia), remove: (id) => controller.remove7(id, franquia) },
  ];

  it.each(groups)('$label — list/create/update/remove delegam ao sub-recurso, escopados ao tenant da franquia', async ({ key, list, create, update, remove }) => {
    const sub = mockSvc[key] as ReturnType<typeof makeSubResource>;

    sub.list.mockResolvedValue([{ id: 'x1' }]);
    await expect(list()).resolves.toEqual({ success: true, data: [{ id: 'x1' }] });
    expect(sub.list).toHaveBeenCalledWith('t-propria');

    sub.create.mockResolvedValue({ id: 'x1' });
    await create({ nome: 'y' });
    expect(sub.create).toHaveBeenCalledWith('t-propria', { nome: 'y' }, 'u1');

    sub.update.mockResolvedValue({ id: 'x1' });
    await update('x1', { nome: 'z' });
    expect(sub.update).toHaveBeenCalledWith('x1', { nome: 'z' }, 't-propria', 'u1');

    sub.remove.mockResolvedValue(undefined);
    const removed = await remove('x1');
    expect(sub.remove).toHaveBeenCalledWith('x1', 't-propria', 'u1');
    expect(removed.success).toBe(true);
  });

  it('Oferta — create/update passam por createOffer/updateOffer (resolve o item)', async () => {
    mockSvc.createOffer.mockResolvedValue({ id: 'of1' });
    await expect(controller.create8('t-propria', { nome: 'p' } as never, franquia)).resolves.toEqual({ success: true, message: 'Oferta criada com sucesso', data: { id: 'of1' } });
    expect(mockSvc.createOffer).toHaveBeenCalledWith('t-propria', { nome: 'p' }, 'u1');
    mockSvc.updateOffer.mockResolvedValue({ id: 'of1' });
    await controller.update8('of1', { desconto: 5 } as never, franquia);
    expect(mockSvc.updateOffer).toHaveBeenCalledWith('of1', { desconto: 5 }, 't-propria', 'u1');
  });

  it('Produto/Serviço — remove passa por guard de dependência (removeProduct/removeService)', async () => {
    mockSvc.removeProduct.mockResolvedValue(undefined);
    await expect(controller.remove1('x1', franquia)).resolves.toEqual({ success: true, message: 'Produto removido' });
    expect(mockSvc.removeProduct).toHaveBeenCalledWith('x1', 't-propria', 'u1');
    mockSvc.removeService.mockResolvedValue(undefined);
    await expect(controller.remove2('x2', franquia)).resolves.toEqual({ success: true, message: 'Serviço removido' });
    expect(mockSvc.removeService).toHaveBeenCalledWith('x2', 't-propria', 'u1');
  });

  it('Matriz opera sem restrição de tenant (undefined) ao editar/remover', async () => {
    mockSvc.products.update.mockResolvedValue({ id: 'x1' });
    await controller.update1('x1', { nome: 'z' }, matriz);
    expect(mockSvc.products.update).toHaveBeenCalledWith('x1', { nome: 'z' }, undefined, 'u2');
  });

  describe('pedidos', () => {
    it('listOrders/createOrder/updateOrderStatus delegam corretamente, escopados ao tenant', async () => {
      mockSvc.listOrders.mockResolvedValue([{ id: 'o1' }]);
      await expect(controller.listOrders(franquia, undefined)).resolves.toEqual({ success: true, data: [{ id: 'o1' }] });
      expect(mockSvc.listOrders).toHaveBeenCalledWith('t-propria');

      mockSvc.createOrder.mockResolvedValue({ id: 'o1' });
      await expect(controller.createOrder('t-propria', {} as never, franquia)).resolves.toEqual({ success: true, message: 'Pedido criado com sucesso', data: { id: 'o1' } });
      expect(mockSvc.createOrder).toHaveBeenCalledWith('t-propria', {}, 'u1');

      mockSvc.updateOrderStatus.mockResolvedValue({ id: 'o1', status: 'PAGO' });
      await controller.updateOrderStatus('o1', { status: 'PAGO' }, franquia);
      expect(mockSvc.updateOrderStatus).toHaveBeenCalledWith('o1', 'PAGO', 't-propria', 'u1');
    });
  });

  describe('comissões', () => {
    it('listCommissions/createCommission/markCommissionPaid/removeCommission delegam corretamente', async () => {
      mockSvc.listCommissions.mockResolvedValue([{ id: 'c1' }]);
      await expect(controller.listCommissions(franquia, undefined)).resolves.toEqual({ success: true, data: [{ id: 'c1' }] });

      mockSvc.createCommission.mockResolvedValue({ id: 'c1' });
      await expect(controller.createCommission('t-propria', {}, franquia)).resolves.toEqual({ success: true, message: 'Comissão registrada com sucesso', data: { id: 'c1' } });

      mockSvc.markCommissionPaid.mockResolvedValue({ id: 'c1', paga: true });
      await expect(controller.markCommissionPaid('c1', franquia)).resolves.toEqual({ success: true, message: 'Comissão paga', data: { id: 'c1', paga: true } });

      mockSvc.removeCommission.mockResolvedValue(undefined);
      await expect(controller.removeCommission('c1', franquia)).resolves.toEqual({ success: true, message: 'Comissão removida' });
    });
  });
});
