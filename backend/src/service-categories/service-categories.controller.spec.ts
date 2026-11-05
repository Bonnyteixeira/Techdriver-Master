import { Test, TestingModule } from '@nestjs/testing';
import { ServiceCategoriesController } from './service-categories.controller';
import { ServiceCategoriesService } from './service-categories.service';
import { ServiceType } from './entities/service-category.entity';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockService = {
  findAll: jest.fn(),
  findByType: jest.fn(),
  findOne: jest.fn(),
  findOneScoped: jest.fn(),
  simularCategoria: jest.fn(),
  simularPayload: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  toggleActive: jest.fn(),
  restore: jest.fn(),
  remove: jest.fn(),
};

const master = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u-master' };
const franqueadoT1 = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u-t1' };

describe('ServiceCategoriesController', () => {
  let controller: ServiceCategoriesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ServiceCategoriesController],
      providers: [{ provide: ServiceCategoriesService, useValue: mockService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<ServiceCategoriesController>(ServiceCategoriesController);
    jest.clearAllMocks();
  });

  describe('F2-06 — filtro serviceType do fluxo de corrida', () => {
    const passageiro = { role: Role.PASSENGER, tenantId: 't1', sub: 'u-p' };
    const cats = [
      { id: 'c1', name: 'Econômico', serviceType: ServiceType.PASSENGER, vehicleType: 'CARRO', baseFare: 5, pricePerKm: 2, pricePerMinute: 0.5, minimumFare: 9, cancellationFee: 4, waitFeePerMinute: 1, allowsScheduling: true },
      { id: 'c2', name: 'Entrega', serviceType: ServiceType.DELIVERY, vehicleType: 'MOTO', baseFare: 3, pricePerKm: 1 },
      { id: 'c3', name: 'Moto', serviceType: ServiceType.MOTOTAXI, vehicleType: 'MOTO', baseFare: 3, pricePerKm: 1 },
    ];

    it('?serviceType=PASSENGER,MOTOTAXI esconde DELIVERY/SCHEDULED do fluxo de corrida', async () => {
      mockService.findAll.mockResolvedValue(cats);
      const res: any = await controller.findAll(passageiro as any, undefined, 'true', undefined, 'PASSENGER,MOTOTAXI');
      expect(res.data.map((c: any) => c.id)).toEqual(['c1', 'c3']);
    });

    it('serviceType inválido é ignorado (sem filtro), nunca lista vazia por engano', async () => {
      mockService.findAll.mockResolvedValue(cats);
      const res: any = await controller.findAll(passageiro as any, undefined, 'true', undefined, 'XPTO');
      expect(res.data).toHaveLength(3);
    });
  });

  describe('P2-08 — papéis do app não recebem a fórmula de preço', () => {
    const passageiro = { role: Role.PASSENGER, tenantId: 't1', sub: 'u-p' };
    const cats = [
      { id: 'c1', name: 'Econômico', serviceType: ServiceType.PASSENGER, vehicleType: 'CARRO', baseFare: 5, pricePerKm: 2, pricePerMinute: 0.5, minimumFare: 9, cancellationFee: 4, waitFeePerMinute: 1, allowsScheduling: true },
      { id: 'c2', name: 'Entrega', serviceType: ServiceType.DELIVERY, vehicleType: 'MOTO', baseFare: 3, pricePerKm: 1 },
      { id: 'c3', name: 'Moto', serviceType: ServiceType.MOTOTAXI, vehicleType: 'MOTO', baseFare: 3, pricePerKm: 1 },
    ];

    it('PASSENGER não recebe baseFare/pricePerKm/pricePerMinute/minimumFare/taxas', async () => {
      mockService.findAll.mockResolvedValue(cats);
      const res: any = await controller.findAll(passageiro as any, undefined, 'true', undefined);
      for (const c of res.data) {
        for (const campo of ['baseFare', 'pricePerKm', 'pricePerMinute', 'minimumFare', 'cancellationFee', 'waitFeePerMinute']) {
          expect(c).not.toHaveProperty(campo);
        }
      }
      expect(res.data[0]).toEqual(expect.objectContaining({ id: 'c1', name: 'Econômico', serviceType: ServiceType.PASSENGER, allowsScheduling: true }));
    });

    it('painel (TENANT_ADMIN) continua recebendo a categoria completa', async () => {
      mockService.findAll.mockResolvedValue(cats);
      const res: any = await controller.findAll(franqueadoT1 as any, undefined, undefined, undefined);
      expect(res.data[0]).toHaveProperty('baseFare', 5);
    });

    it('RN-077 — o app recebe capacidade, bagagem e pet (null quando a franquia não informou)', async () => {
      mockService.findAll.mockResolvedValue([
        { ...cats[0], maxPassengers: 4, maxLuggage: 2, allowsPets: true },
        cats[2],
      ]);
      const res: any = await controller.findAll(passageiro as any, undefined, 'true', undefined);
      expect(res.data[0]).toEqual(expect.objectContaining({ maxPassengers: 4, maxLuggage: 2, allowsPets: true }));
      expect(res.data[1]).toEqual(expect.objectContaining({ maxPassengers: null, maxLuggage: null, allowsPets: false }));
    });

    it('by-type também esconde preço para o app', async () => {
      mockService.findByType.mockResolvedValue([cats[0]]);
      const res: any = await controller.byType(ServiceType.PASSENGER, passageiro as any);
      expect(res.data[0]).not.toHaveProperty('baseFare');
    });
  });

  describe('findAll — escopo de leitura', () => {
    it('Matriz respeita o ?tenantId= informado', async () => {
      mockService.findAll.mockResolvedValue([{ id: 'cat1' }]);
      await controller.findAll(master, 't9', 'true', undefined);
      expect(mockService.findAll).toHaveBeenCalledWith('t9', true, false);
    });

    it('franqueado só lê o próprio tenant, ignorando ?tenantId= de outra franquia', async () => {
      mockService.findAll.mockResolvedValue([]);
      await controller.findAll(franqueadoT1, 't9', undefined, undefined);
      expect(mockService.findAll).toHaveBeenCalledWith('t1', false, false);
    });

    it('archived=true pede só as arquivadas', async () => {
      mockService.findAll.mockResolvedValue([]);
      await controller.findAll(franqueadoT1, undefined, undefined, 'true');
      expect(mockService.findAll).toHaveBeenCalledWith('t1', false, true);
    });
  });

  describe('byType', () => {
    it('escopa a leitura por papel', async () => {
      mockService.findByType.mockResolvedValue([]);
      await controller.byType(ServiceType.MOTOTAXI, franqueadoT1, 't9');
      expect(mockService.findByType).toHaveBeenCalledWith(ServiceType.MOTOTAXI, 't1');
    });
  });

  describe('findOne', () => {
    it('usa findOneScoped com o requester', async () => {
      mockService.findOneScoped.mockResolvedValue({ id: 'cat1' });
      const result = await controller.findOne('cat1', franqueadoT1);
      expect(mockService.findOneScoped).toHaveBeenCalledWith('cat1', franqueadoT1);
      expect(result).toEqual({ success: true, data: { id: 'cat1' } });
    });
  });

  describe('simulate (CAT-05 — escopado)', () => {
    it('delega pro service escopado, convertendo km/minutos e a lista de serviços', async () => {
      mockService.simularCategoria.mockResolvedValue({ total: 25.5 });
      const result = await controller.simulate('cat1', franqueadoT1, '10.5', '20', 'svc-a,svc-b');
      expect(mockService.simularCategoria).toHaveBeenCalledWith('cat1', 10.5, 20, ['svc-a', 'svc-b'], franqueadoT1);
      expect(result).toEqual({ success: true, data: { total: 25.5 } });
    });

    it('sem serviços passa undefined', async () => {
      mockService.simularCategoria.mockResolvedValue({ total: 12 });
      await controller.simulate('cat1', franqueadoT1, '3', '5', undefined);
      expect(mockService.simularCategoria).toHaveBeenCalledWith('cat1', 3, 5, undefined, franqueadoT1);
    });
  });

  describe('simulatePayload (CAT-04 — categoria não salva)', () => {
    it('separa km/minutos/serviceOptionIds do resto do payload', async () => {
      mockService.simularPayload.mockResolvedValue({ total: 30 });
      await controller.simulatePayload(
        { km: 10, minutos: 15, serviceOptionIds: ['s1'], baseFare: 5, pricePerKm: 2, pricePerMinute: 0.5, minimumFare: 8 } as any,
        franqueadoT1,
      );
      expect(mockService.simularPayload).toHaveBeenCalledWith(
        { baseFare: 5, pricePerKm: 2, pricePerMinute: 0.5, minimumFare: 8 },
        10, 15, ['s1'], franqueadoT1,
      );
    });
  });

  describe('create', () => {
    it('repassa o requester pro service (governança de tenant no service)', async () => {
      const dto = { name: 'Econômico' } as any;
      mockService.create.mockResolvedValue({ id: 'cat1', ...dto });
      const result = await controller.create(dto, franqueadoT1);
      expect(mockService.create).toHaveBeenCalledWith(dto, franqueadoT1);
      expect(result).toEqual({ success: true, message: 'Categoria criada com sucesso', data: { id: 'cat1', ...dto } });
    });
  });

  describe('update / toggleActive / restore / remove', () => {
    it('update repassa id, dto e requester', async () => {
      mockService.update.mockResolvedValue({ id: 'cat1' });
      await controller.update('cat1', { name: 'X' }, franqueadoT1);
      expect(mockService.update).toHaveBeenCalledWith('cat1', { name: 'X' }, franqueadoT1);
    });

    it('toggleActive repassa id e requester', async () => {
      mockService.toggleActive.mockResolvedValue({ id: 'cat1', active: false });
      await controller.toggleActive('cat1', master);
      expect(mockService.toggleActive).toHaveBeenCalledWith('cat1', master);
    });

    it('restore repassa id e requester', async () => {
      mockService.restore.mockResolvedValue({ id: 'cat1', active: true });
      const result = await controller.restore('cat1', franqueadoT1);
      expect(mockService.restore).toHaveBeenCalledWith('cat1', franqueadoT1);
      expect(result).toEqual({ success: true, message: 'Categoria restaurada', data: { id: 'cat1', active: true } });
    });

    it('remove (soft) devolve as dependências e a mensagem certa', async () => {
      mockService.remove.mockResolvedValue({ soft: true, dependencias: { corridas: 3, veiculos: 0, tarifasDinamicas: 0, regrasOperacionais: 0, total: 3 } });
      const result = await controller.remove('cat1', franqueadoT1);
      expect(mockService.remove).toHaveBeenCalledWith('cat1', franqueadoT1);
      expect(result.success).toBe(true);
      expect(result.dependencias.total).toBe(3);
      expect(result.message).toContain('histórico');
    });

    it('remove sem dependências usa a mensagem curta', async () => {
      mockService.remove.mockResolvedValue({ soft: true, dependencias: { corridas: 0, veiculos: 0, tarifasDinamicas: 0, regrasOperacionais: 0, total: 0 } });
      const result = await controller.remove('cat1', franqueadoT1);
      expect(result.message).toBe('Categoria arquivada.');
    });
  });
});
