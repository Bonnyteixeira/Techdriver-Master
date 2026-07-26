import { Test, TestingModule } from '@nestjs/testing';
import { MarketingController } from './marketing.controller';
import { MarketingService } from './marketing.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

function makeSubResource() {
  return { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn(), toggleAtivo: jest.fn() };
}

const mockSvc = {
  campaigns: makeSubResource(),
  cashbacks: makeSubResource(),
  loyaltyPrograms: makeSubResource(),
  referralPrograms: makeSubResource(),
  autoPromotions: makeSubResource(),
  driverBonuses: makeSubResource(),
  segments: makeSubResource(),
  calendarEvents: makeSubResource(),
  duplicateCalendarEvent: jest.fn(),
};

describe('MarketingController', () => {
  let controller: MarketingController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MarketingController],
      providers: [{ provide: MarketingService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MarketingController>(MarketingController);
    Object.values(mockSvc).forEach((sub) => {
      if (typeof sub === 'function') sub.mockReset();
      else Object.values(sub).forEach((fn: any) => fn.mockReset());
    });
  });

  describe('campanhas', () => {
    it('list1 lista campanhas do tenant', async () => {
      mockSvc.campaigns.list.mockResolvedValue([{ id: 'camp1' }]);
      await expect(controller.list1('t1')).resolves.toEqual({ success: true, data: [{ id: 'camp1' }] });
      expect(mockSvc.campaigns.list).toHaveBeenCalledWith('t1');
    });

    it('create1 cria campanha vinculada ao tenant e usuário', async () => {
      mockSvc.campaigns.create.mockResolvedValue({ id: 'camp1' });
      await expect(controller.create1('t1', { nome: 'x' }, 'u1')).resolves.toEqual({
        success: true, message: 'Campanha criada com sucesso', data: { id: 'camp1' },
      });
      expect(mockSvc.campaigns.create).toHaveBeenCalledWith('t1', { nome: 'x' }, 'u1');
    });

    it('update1 monta a auditoria de status apenas quando dto.status existe', async () => {
      mockSvc.campaigns.update.mockResolvedValue({ id: 'camp1' });
      await controller.update1('camp1', { status: 'ATIVA' }, 'u1');
      expect(mockSvc.campaigns.update).toHaveBeenCalledWith('camp1', { status: 'ATIVA' }, 'u1', 'MARKETING_CAMPANHA_ATIVA');

      mockSvc.campaigns.update.mockClear();
      await controller.update1('camp1', { nome: 'y' }, 'u1');
      expect(mockSvc.campaigns.update).toHaveBeenCalledWith('camp1', { nome: 'y' }, 'u1', undefined);
    });

    it('remove1 remove a campanha', async () => {
      mockSvc.campaigns.remove.mockResolvedValue(undefined);
      await expect(controller.remove1('camp1', 'u1')).resolves.toEqual({ success: true, message: 'Campanha removida' });
      expect(mockSvc.campaigns.remove).toHaveBeenCalledWith('camp1', 'u1');
    });
  });

  describe('cashbacks', () => {
    it('list2/create2 delegam ao sub-serviço de cashbacks', async () => {
      mockSvc.cashbacks.list.mockResolvedValue([{ id: 'cb1' }]);
      await controller.list2('t1');
      expect(mockSvc.cashbacks.list).toHaveBeenCalledWith('t1');

      mockSvc.cashbacks.create.mockResolvedValue({ id: 'cb1' });
      await controller.create2('t1', { percentual: 5 }, 'u1');
      expect(mockSvc.cashbacks.create).toHaveBeenCalledWith('t1', { percentual: 5 }, 'u1');
    });

    it('update2 audita como MARKETING_CASHBACK_VALORES', async () => {
      mockSvc.cashbacks.update.mockResolvedValue({ id: 'cb1' });
      await controller.update2('cb1', { valorGerado: 10, valorUtilizado: 2 }, 'u1');
      expect(mockSvc.cashbacks.update).toHaveBeenCalledWith('cb1', { valorGerado: 10, valorUtilizado: 2 }, 'u1', 'MARKETING_CASHBACK_VALORES');
    });

    it('toggle2/remove2 delegam corretamente', async () => {
      mockSvc.cashbacks.toggleAtivo.mockResolvedValue({ id: 'cb1', ativo: false });
      await controller.toggle2('cb1', false, 'u1');
      expect(mockSvc.cashbacks.toggleAtivo).toHaveBeenCalledWith('cb1', false, 'u1');

      mockSvc.cashbacks.remove.mockResolvedValue(undefined);
      await expect(controller.remove2('cb1', 'u1')).resolves.toEqual({ success: true, message: 'Cashback removido' });
    });
  });

  describe('fidelidade, indique-e-ganhe, auto-promoções, bônus, segmentos', () => {
    it('list3/create3/toggle3/remove3 (loyalty-programs)', async () => {
      mockSvc.loyaltyPrograms.list.mockResolvedValue([]);
      await controller.list3('t1');
      mockSvc.loyaltyPrograms.create.mockResolvedValue({ id: 'lp1' });
      await controller.create3('t1', {}, 'u1');
      mockSvc.loyaltyPrograms.toggleAtivo.mockResolvedValue({ id: 'lp1' });
      await controller.toggle3('lp1', true, 'u1');
      mockSvc.loyaltyPrograms.remove.mockResolvedValue(undefined);
      await controller.remove3('lp1', 'u1');

      expect(mockSvc.loyaltyPrograms.list).toHaveBeenCalledWith('t1');
      expect(mockSvc.loyaltyPrograms.create).toHaveBeenCalledWith('t1', {}, 'u1');
      expect(mockSvc.loyaltyPrograms.toggleAtivo).toHaveBeenCalledWith('lp1', true, 'u1');
      expect(mockSvc.loyaltyPrograms.remove).toHaveBeenCalledWith('lp1', 'u1');
    });

    it('list4/create4/toggle4/remove4 (referral-programs)', async () => {
      mockSvc.referralPrograms.list.mockResolvedValue([]);
      await controller.list4('t1');
      mockSvc.referralPrograms.create.mockResolvedValue({ id: 'rp1' });
      await controller.create4('t1', {}, 'u1');
      mockSvc.referralPrograms.toggleAtivo.mockResolvedValue({ id: 'rp1' });
      await controller.toggle4('rp1', true, 'u1');
      mockSvc.referralPrograms.remove.mockResolvedValue(undefined);
      await controller.remove4('rp1', 'u1');

      expect(mockSvc.referralPrograms.list).toHaveBeenCalledWith('t1');
      expect(mockSvc.referralPrograms.create).toHaveBeenCalledWith('t1', {}, 'u1');
    });

    it('list5/create5/toggle5/remove5 (auto-promotions)', async () => {
      mockSvc.autoPromotions.list.mockResolvedValue([]);
      await controller.list5('t1');
      mockSvc.autoPromotions.create.mockResolvedValue({ id: 'ap1' });
      await controller.create5('t1', {}, 'u1');
      mockSvc.autoPromotions.toggleAtivo.mockResolvedValue({ id: 'ap1' });
      await controller.toggle5('ap1', true, 'u1');
      mockSvc.autoPromotions.remove.mockResolvedValue(undefined);
      await controller.remove5('ap1', 'u1');

      expect(mockSvc.autoPromotions.list).toHaveBeenCalledWith('t1');
    });

    it('list6/create6/toggle6/remove6 (driver-bonuses)', async () => {
      mockSvc.driverBonuses.list.mockResolvedValue([]);
      await controller.list6('t1');
      mockSvc.driverBonuses.create.mockResolvedValue({ id: 'db1' });
      await controller.create6('t1', {}, 'u1');
      mockSvc.driverBonuses.toggleAtivo.mockResolvedValue({ id: 'db1' });
      await controller.toggle6('db1', true, 'u1');
      mockSvc.driverBonuses.remove.mockResolvedValue(undefined);
      await controller.remove6('db1', 'u1');

      expect(mockSvc.driverBonuses.list).toHaveBeenCalledWith('t1');
    });

    it('list7/create7/remove7 (segments, sem toggle)', async () => {
      mockSvc.segments.list.mockResolvedValue([]);
      await controller.list7('t1');
      mockSvc.segments.create.mockResolvedValue({ id: 'sg1' });
      await controller.create7('t1', {}, 'u1');
      mockSvc.segments.remove.mockResolvedValue(undefined);
      await expect(controller.remove7('sg1', 'u1')).resolves.toEqual({ success: true, message: 'Segmento removido' });
    });
  });

  describe('calendário promocional', () => {
    it('list8/create8/update8/remove8 delegam ao sub-serviço', async () => {
      mockSvc.calendarEvents.list.mockResolvedValue([]);
      await controller.list8('t1');
      mockSvc.calendarEvents.create.mockResolvedValue({ id: 'ev1' });
      await controller.create8('t1', {}, 'u1');
      mockSvc.calendarEvents.update.mockResolvedValue({ id: 'ev1' });
      await controller.update8('ev1', {}, 'u1');
      mockSvc.calendarEvents.remove.mockResolvedValue(undefined);
      await controller.remove8('ev1', 'u1');

      expect(mockSvc.calendarEvents.list).toHaveBeenCalledWith('t1');
      expect(mockSvc.calendarEvents.create).toHaveBeenCalledWith('t1', {}, 'u1');
      expect(mockSvc.calendarEvents.update).toHaveBeenCalledWith('ev1', {}, 'u1');
    });

    it('duplicate8 delega a duplicateCalendarEvent com a nova data', async () => {
      mockSvc.duplicateCalendarEvent.mockResolvedValue({ id: 'ev2' });
      const result = await controller.duplicate8('ev1', '2026-08-01', 'u1');
      expect(mockSvc.duplicateCalendarEvent).toHaveBeenCalledWith('ev1', '2026-08-01', 'u1');
      expect(result).toEqual({ success: true, message: 'Evento duplicado', data: { id: 'ev2' } });
    });
  });
});
