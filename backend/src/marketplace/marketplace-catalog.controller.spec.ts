import { Test, TestingModule } from '@nestjs/testing';
import { MarketplaceCatalogController } from './marketplace-catalog.controller';
import { MarketplaceCatalogService } from './marketplace-catalog.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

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
    create: (dto: any, u?: string) => Promise<any>;
    update: (id: string, dto: any, u?: string) => Promise<any>;
    remove: (id: string, u?: string) => Promise<any>;
    label: string;
  }> = [
    { key: 'products', label: 'Produto', list: () => controller.list1('t1'), create: (d, u) => controller.create1('t1', d, u), update: (id, d, u) => controller.update1(id, d, u), remove: (id, u) => controller.remove1(id, u) },
    { key: 'services', label: 'Serviço', list: () => controller.list2('t1'), create: (d, u) => controller.create2('t1', d, u), update: (id, d, u) => controller.update2(id, d, u), remove: (id, u) => controller.remove2(id, u) },
    { key: 'benefits', label: 'Benefício', list: () => controller.list3('t1'), create: (d, u) => controller.create3('t1', d, u), update: (id, d, u) => controller.update3(id, d, u), remove: (id, u) => controller.remove3(id, u) },
    { key: 'agreements', label: 'Convênio', list: () => controller.list4('t1'), create: (d, u) => controller.create4('t1', d, u), update: (id, d, u) => controller.update4(id, d, u), remove: (id, u) => controller.remove4(id, u) },
    { key: 'insurances', label: 'Seguro', list: () => controller.list5('t1'), create: (d, u) => controller.create5('t1', d, u), update: (id, d, u) => controller.update5(id, d, u), remove: (id, u) => controller.remove5(id, u) },
    { key: 'courses', label: 'Curso', list: () => controller.list6('t1'), create: (d, u) => controller.create6('t1', d, u), update: (id, d, u) => controller.update6(id, d, u), remove: (id, u) => controller.remove6(id, u) },
    { key: 'subscriptions', label: 'Assinatura', list: () => controller.list7('t1'), create: (d, u) => controller.create7('t1', d, u), update: (id, d, u) => controller.update7(id, d, u), remove: (id, u) => controller.remove7(id, u) },
    { key: 'offers', label: 'Oferta', list: () => controller.list8('t1'), create: (d, u) => controller.create8('t1', d, u), update: (id, d, u) => controller.update8(id, d, u), remove: (id, u) => controller.remove8(id, u) },
  ];

  it.each(groups)('$label — list/create/update/remove delegam ao sub-recurso correto', async ({ key, list, create, update, remove }) => {
    const sub = mockSvc[key] as ReturnType<typeof makeSubResource>;

    sub.list.mockResolvedValue([{ id: 'x1' }]);
    await expect(list()).resolves.toEqual({ success: true, data: [{ id: 'x1' }] });
    expect(sub.list).toHaveBeenCalledWith('t1');

    sub.create.mockResolvedValue({ id: 'x1' });
    await create({ nome: 'y' }, 'u1');
    expect(sub.create).toHaveBeenCalledWith('t1', { nome: 'y' }, 'u1');

    sub.update.mockResolvedValue({ id: 'x1' });
    await update('x1', { nome: 'z' }, 'u1');
    expect(sub.update).toHaveBeenCalledWith('x1', { nome: 'z' }, 'u1');

    sub.remove.mockResolvedValue(undefined);
    const removed = await remove('x1', 'u1');
    expect(sub.remove).toHaveBeenCalledWith('x1', 'u1');
    expect(removed.success).toBe(true);
  });

  describe('pedidos', () => {
    it('listOrders/createOrder/updateOrderStatus delegam corretamente', async () => {
      mockSvc.listOrders.mockResolvedValue([{ id: 'o1' }]);
      await expect(controller.listOrders('t1')).resolves.toEqual({ success: true, data: [{ id: 'o1' }] });

      mockSvc.createOrder.mockResolvedValue({ id: 'o1' });
      await expect(controller.createOrder('t1', {}, 'u1')).resolves.toEqual({ success: true, message: 'Pedido criado com sucesso', data: { id: 'o1' } });
      expect(mockSvc.createOrder).toHaveBeenCalledWith('t1', {}, 'u1');

      mockSvc.updateOrderStatus.mockResolvedValue({ id: 'o1', status: 'ENTREGUE' });
      await controller.updateOrderStatus('o1', 'ENTREGUE', 'u1');
      expect(mockSvc.updateOrderStatus).toHaveBeenCalledWith('o1', 'ENTREGUE', 'u1');
    });
  });

  describe('comissões', () => {
    it('listCommissions/createCommission/markCommissionPaid/removeCommission delegam corretamente', async () => {
      mockSvc.listCommissions.mockResolvedValue([{ id: 'c1' }]);
      await expect(controller.listCommissions('t1')).resolves.toEqual({ success: true, data: [{ id: 'c1' }] });

      mockSvc.createCommission.mockResolvedValue({ id: 'c1' });
      await expect(controller.createCommission('t1', {}, 'u1')).resolves.toEqual({ success: true, message: 'Comissão registrada com sucesso', data: { id: 'c1' } });

      mockSvc.markCommissionPaid.mockResolvedValue({ id: 'c1', paga: true });
      await expect(controller.markCommissionPaid('c1', 'u1')).resolves.toEqual({ success: true, message: 'Comissão paga', data: { id: 'c1', paga: true } });

      mockSvc.removeCommission.mockResolvedValue(undefined);
      await expect(controller.removeCommission('c1', 'u1')).resolves.toEqual({ success: true, message: 'Comissão removida' });
    });
  });
});
