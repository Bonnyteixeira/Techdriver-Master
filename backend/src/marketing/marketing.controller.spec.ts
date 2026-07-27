import { Test, TestingModule } from '@nestjs/testing';
import { MarketingController } from './marketing.controller';
import { MarketingService } from './marketing.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria', sub: 'u1' };
const matriz = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u2' };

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

  describe('resolução de escopo (Matriz vs Franquia) — RN-QA-009', () => {
    it('franquia sempre usa o próprio tenantId, ignorando o tenantId da query/URL', async () => {
      mockSvc.campaigns.list.mockResolvedValue([]);
      await controller.list1(franquia, 'outro-tenant');
      expect(mockSvc.campaigns.list).toHaveBeenCalledWith('t-propria');
    });

    it('Matriz usa o tenantId informado na URL/query', async () => {
      mockSvc.campaigns.list.mockResolvedValue([]);
      await controller.list1(matriz, 't-alvo');
      expect(mockSvc.campaigns.list).toHaveBeenCalledWith('t-alvo');
    });

    it('franquia não consegue editar/remover registro passando por outro escopo — update/remove sempre escopados ao próprio tenant', async () => {
      mockSvc.campaigns.update.mockResolvedValue({ id: 'camp1' });
      await controller.update1('camp1', { nome: 'y' }, franquia);
      expect(mockSvc.campaigns.update).toHaveBeenCalledWith('camp1', { nome: 'y' }, 't-propria', 'u1', undefined);

      mockSvc.campaigns.remove.mockResolvedValue(undefined);
      await controller.remove1('camp1', franquia);
      expect(mockSvc.campaigns.remove).toHaveBeenCalledWith('camp1', 't-propria', 'u1');
    });

    it('Matriz edita/remove sem restrição de tenant (undefined)', async () => {
      mockSvc.campaigns.update.mockResolvedValue({ id: 'camp1' });
      await controller.update1('camp1', { nome: 'y' }, matriz);
      expect(mockSvc.campaigns.update).toHaveBeenCalledWith('camp1', { nome: 'y' }, undefined, 'u2', undefined);
    });
  });

  describe('campanhas', () => {
    it('create1 cria campanha vinculada ao tenant resolvido e ao usuário', async () => {
      mockSvc.campaigns.create.mockResolvedValue({ id: 'camp1' });
      await expect(controller.create1('t-propria', { nome: 'x' }, franquia)).resolves.toEqual({
        success: true, message: 'Campanha criada com sucesso', data: { id: 'camp1' },
      });
      expect(mockSvc.campaigns.create).toHaveBeenCalledWith('t-propria', { nome: 'x' }, 'u1');
    });

    it('update1 monta a auditoria de status apenas quando dto.status existe', async () => {
      mockSvc.campaigns.update.mockResolvedValue({ id: 'camp1' });
      await controller.update1('camp1', { status: 'ATIVA' }, franquia);
      expect(mockSvc.campaigns.update).toHaveBeenCalledWith('camp1', { status: 'ATIVA' }, 't-propria', 'u1', 'MARKETING_CAMPANHA_ATIVA');
    });
  });

  describe('cashbacks', () => {
    it('list2/create2 delegam ao sub-serviço de cashbacks', async () => {
      mockSvc.cashbacks.list.mockResolvedValue([{ id: 'cb1' }]);
      await controller.list2(franquia, undefined);
      expect(mockSvc.cashbacks.list).toHaveBeenCalledWith('t-propria');

      mockSvc.cashbacks.create.mockResolvedValue({ id: 'cb1' });
      await controller.create2('t-propria', { percentual: 5 }, franquia);
      expect(mockSvc.cashbacks.create).toHaveBeenCalledWith('t-propria', { percentual: 5 }, 'u1');
    });

    it('update2 audita como MARKETING_CASHBACK_VALORES', async () => {
      mockSvc.cashbacks.update.mockResolvedValue({ id: 'cb1' });
      await controller.update2('cb1', { valorGerado: 10, valorUtilizado: 2 }, franquia);
      expect(mockSvc.cashbacks.update).toHaveBeenCalledWith('cb1', { valorGerado: 10, valorUtilizado: 2 }, 't-propria', 'u1', 'MARKETING_CASHBACK_VALORES');
    });

    it('toggle2/remove2 delegam corretamente', async () => {
      mockSvc.cashbacks.toggleAtivo.mockResolvedValue({ id: 'cb1', ativo: false });
      await controller.toggle2('cb1', false, franquia);
      expect(mockSvc.cashbacks.toggleAtivo).toHaveBeenCalledWith('cb1', false, 't-propria', 'u1');

      mockSvc.cashbacks.remove.mockResolvedValue(undefined);
      await expect(controller.remove2('cb1', franquia)).resolves.toEqual({ success: true, message: 'Cashback removido' });
    });
  });

  describe('fidelidade, indique-e-ganhe, auto-promoções, bônus, segmentos', () => {
    it('list3/create3/toggle3/remove3 (loyalty-programs)', async () => {
      mockSvc.loyaltyPrograms.list.mockResolvedValue([]);
      await controller.list3(franquia, undefined);
      mockSvc.loyaltyPrograms.create.mockResolvedValue({ id: 'lp1' });
      await controller.create3('t-propria', {}, franquia);
      mockSvc.loyaltyPrograms.toggleAtivo.mockResolvedValue({ id: 'lp1' });
      await controller.toggle3('lp1', true, franquia);
      mockSvc.loyaltyPrograms.remove.mockResolvedValue(undefined);
      await controller.remove3('lp1', franquia);

      expect(mockSvc.loyaltyPrograms.list).toHaveBeenCalledWith('t-propria');
      expect(mockSvc.loyaltyPrograms.create).toHaveBeenCalledWith('t-propria', {}, 'u1');
      expect(mockSvc.loyaltyPrograms.toggleAtivo).toHaveBeenCalledWith('lp1', true, 't-propria', 'u1');
      expect(mockSvc.loyaltyPrograms.remove).toHaveBeenCalledWith('lp1', 't-propria', 'u1');
    });

    it('list4/create4/toggle4/remove4 (referral-programs)', async () => {
      mockSvc.referralPrograms.list.mockResolvedValue([]);
      await controller.list4(franquia, undefined);
      mockSvc.referralPrograms.create.mockResolvedValue({ id: 'rp1' });
      await controller.create4('t-propria', {}, franquia);
      mockSvc.referralPrograms.toggleAtivo.mockResolvedValue({ id: 'rp1' });
      await controller.toggle4('rp1', true, franquia);
      mockSvc.referralPrograms.remove.mockResolvedValue(undefined);
      await controller.remove4('rp1', franquia);

      expect(mockSvc.referralPrograms.list).toHaveBeenCalledWith('t-propria');
      expect(mockSvc.referralPrograms.create).toHaveBeenCalledWith('t-propria', {}, 'u1');
    });

    it('list5/create5/toggle5/remove5 (auto-promotions)', async () => {
      mockSvc.autoPromotions.list.mockResolvedValue([]);
      await controller.list5(franquia, undefined);
      mockSvc.autoPromotions.create.mockResolvedValue({ id: 'ap1' });
      await controller.create5('t-propria', {}, franquia);
      mockSvc.autoPromotions.toggleAtivo.mockResolvedValue({ id: 'ap1' });
      await controller.toggle5('ap1', true, franquia);
      mockSvc.autoPromotions.remove.mockResolvedValue(undefined);
      await controller.remove5('ap1', franquia);

      expect(mockSvc.autoPromotions.list).toHaveBeenCalledWith('t-propria');
    });

    it('list6/create6/toggle6/remove6 (driver-bonuses)', async () => {
      mockSvc.driverBonuses.list.mockResolvedValue([]);
      await controller.list6(franquia, undefined);
      mockSvc.driverBonuses.create.mockResolvedValue({ id: 'db1' });
      await controller.create6('t-propria', {}, franquia);
      mockSvc.driverBonuses.toggleAtivo.mockResolvedValue({ id: 'db1' });
      await controller.toggle6('db1', true, franquia);
      mockSvc.driverBonuses.remove.mockResolvedValue(undefined);
      await controller.remove6('db1', franquia);

      expect(mockSvc.driverBonuses.list).toHaveBeenCalledWith('t-propria');
    });

    it('list7/create7/remove7 (segments, sem toggle)', async () => {
      mockSvc.segments.list.mockResolvedValue([]);
      await controller.list7(franquia, undefined);
      mockSvc.segments.create.mockResolvedValue({ id: 'sg1' });
      await controller.create7('t-propria', {}, franquia);
      mockSvc.segments.remove.mockResolvedValue(undefined);
      await expect(controller.remove7('sg1', franquia)).resolves.toEqual({ success: true, message: 'Segmento removido' });
    });
  });

  describe('calendário promocional', () => {
    it('list8/create8/update8/remove8 delegam ao sub-serviço', async () => {
      mockSvc.calendarEvents.list.mockResolvedValue([]);
      await controller.list8(franquia, undefined);
      mockSvc.calendarEvents.create.mockResolvedValue({ id: 'ev1' });
      await controller.create8('t-propria', {}, franquia);
      mockSvc.calendarEvents.update.mockResolvedValue({ id: 'ev1' });
      await controller.update8('ev1', {}, franquia);
      mockSvc.calendarEvents.remove.mockResolvedValue(undefined);
      await controller.remove8('ev1', franquia);

      expect(mockSvc.calendarEvents.list).toHaveBeenCalledWith('t-propria');
      expect(mockSvc.calendarEvents.create).toHaveBeenCalledWith('t-propria', {}, 'u1');
      expect(mockSvc.calendarEvents.update).toHaveBeenCalledWith('ev1', {}, 't-propria', 'u1');
    });

    it('duplicate8 delega a duplicateCalendarEvent com a nova data e o escopo resolvido', async () => {
      mockSvc.duplicateCalendarEvent.mockResolvedValue({ id: 'ev2' });
      const result = await controller.duplicate8('ev1', '2026-08-01', franquia);
      expect(mockSvc.duplicateCalendarEvent).toHaveBeenCalledWith('ev1', '2026-08-01', 't-propria', 'u1');
      expect(result).toEqual({ success: true, message: 'Evento duplicado', data: { id: 'ev2' } });
    });
  });
});
