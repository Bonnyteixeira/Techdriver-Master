import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CorridasController } from './corridas.controller';
import { CorridasService } from './corridas.service';
import { CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';
import { PaymentsService } from '../payments/payments.service';
import { HeatmapService } from '../heatmap/heatmap.service';
import { RatingsService } from '../ratings/ratings.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';
import { ReciboCorridaService } from './recibo-corrida.service';

const allowGuard = { canActivate: () => true };
const requester = { tenantId: 'tenant-A', role: Role.TENANT_ADMIN, sub: 'admin-user-1' };
const master = { tenantId: undefined, role: Role.MASTER_ADMIN, sub: 'master-user-1' };
const driver = { tenantId: 'tenant-A', role: Role.DRIVER, sub: 'driver-user-1' };
const passenger = { tenantId: 'tenant-A', role: Role.PASSENGER, sub: 'passenger-user-1' };

const mockCorridasService = {
  findAll: jest.fn(),
  findMinhas: jest.fn(),
  findMinhasComoPassageiro: jest.fn(),
  getResumoFiltradoComoMotorista: jest.fn(),
  getResumoFiltradoComoPassageiro: jest.fn(),
  getResumoGanhosComoMotorista: jest.fn(),
  getResumoGanhosMotorista: jest.fn(),
  getStats: jest.fn(),
  getHeatmapData: jest.fn(),
  findOne: jest.fn(),
  findOneComoMotorista: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  aceitar: jest.fn(),
  recusarComoMotorista: jest.fn(),
  iniciar: jest.fn(),
  atualizarStatus: jest.fn(),
  finalizar: jest.fn(),
  cancelar: jest.fn(),
  getOfertaPendente: jest.fn(),
  getCorridaAceita: jest.fn(),
  enviarMensagemRapida: jest.fn(),
  ocultarComoPassageiro: jest.fn(),
  listarEventos: jest.fn(),
  estimarCorrida: jest.fn(),
};

const mockPaymentsService = { findByRideId: jest.fn() };
const mockHeatmapService = { getHeatmap: jest.fn() };
const mockRatingsService = { create: jest.fn() };

describe('CorridasController', () => {
  let controller: CorridasController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CorridasController],
      providers: [
        { provide: CorridasService, useValue: mockCorridasService },
        { provide: PaymentsService, useValue: mockPaymentsService },
        { provide: HeatmapService, useValue: mockHeatmapService },
        { provide: RatingsService, useValue: mockRatingsService },
        { provide: ReciboCorridaService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<CorridasController>(CorridasController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa requester/filtros e paginação numérica ao service', async () => {
      mockCorridasService.findAll.mockResolvedValue({ data: [{ id: 'c1' }], total: 1 });

      const tenantIdQuery = '11111111-1111-4111-8111-111111111111';
      const result = await controller.findAll(master, tenantIdQuery, 'p1', 'm1', CorridaStatus.EM_ANDAMENTO, 2 as any, 10 as any);

      expect(mockCorridasService.findAll).toHaveBeenCalledWith(master, tenantIdQuery, 'p1', 'm1', CorridaStatus.EM_ANDAMENTO, 2, 10, undefined);
      expect(result).toEqual({ success: true, data: [{ id: 'c1' }], total: 1 });
    });

    it('ganhos com período personalizado: exige as duas datas, valida e repassa o intervalo', async () => {
      mockCorridasService.getResumoGanhosMotorista.mockResolvedValue({ total: 0 });
      const id = '22222222-2222-4222-8222-222222222222';
      await expect(controller.getGanhosMotorista(id, master, 'custom')).rejects.toThrow(BadRequestException);
      await expect(controller.getGanhosMotorista(id, master, 'custom', '2026-10-05T00:00:00Z', '2026-10-01T00:00:00Z')).rejects.toThrow(BadRequestException);
      await expect(controller.getGanhosMotorista(id, master, 'ano' as any)).rejects.toThrow(BadRequestException);
      await controller.getGanhosMotorista(id, master, 'custom', '2026-10-01T03:00:00Z', '2026-10-08T02:59:59Z');
      expect(mockCorridasService.getResumoGanhosMotorista).toHaveBeenLastCalledWith(id, master, 'custom', { desde: new Date('2026-10-01T03:00:00Z'), ate: new Date('2026-10-08T02:59:59Z') });
      await controller.getGanhosMotorista(id, master, 'week');
      expect(mockCorridasService.getResumoGanhosMotorista).toHaveBeenLastCalledWith(id, master, 'week', undefined);
    });

    it('período (Hoje/Semana/Mês/Personalizado) chega ao service como datas; inválido ou invertido → 400', async () => {
      mockCorridasService.findAll.mockResolvedValue({ data: [], meta: {} });
      await controller.findAll(master, undefined, undefined, 'm1', undefined, 1 as any, 20 as any, '2026-10-01T03:00:00.000Z', '2026-10-02T02:59:59.999Z');
      expect(mockCorridasService.findAll).toHaveBeenCalledWith(master, undefined, undefined, 'm1', undefined, 1, 20, {
        desde: new Date('2026-10-01T03:00:00.000Z'), ate: new Date('2026-10-02T02:59:59.999Z'),
      });

      await expect(controller.findAll(master, undefined, undefined, 'm1', undefined, 1 as any, 20 as any, 'ontem')).rejects.toThrow(BadRequestException);
      await expect(controller.findAll(master, undefined, undefined, 'm1', undefined, 1 as any, 20 as any, '2026-10-05', '2026-10-01')).rejects.toThrow(BadRequestException);
      await expect(controller.findAll(master, undefined, undefined, 'm1', undefined, 1 as any, 20 as any, '2020-01-01', '2026-01-01')).rejects.toThrow(BadRequestException);
    });

    it('DRIVER é sempre redirecionado pra findMinhas, ignorando o motoristaId da query', async () => {
      mockCorridasService.findMinhas.mockResolvedValue({ data: [{ id: 'c1' }], meta: {} });

      const result = await controller.findAll(driver, 't1', 'p1', 'outro-motorista', CorridaStatus.FINALIZADA, 1 as any, 20 as any);

      expect(mockCorridasService.findMinhas).toHaveBeenCalledWith('driver-user-1', { status: CorridaStatus.FINALIZADA }, 1, 20);
      expect(mockCorridasService.findAll).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: [{ id: 'c1' }], meta: {} });
    });
  });

  describe('findMinhas', () => {
    it('resolve o histórico do motorista logado', async () => {
      mockCorridasService.findMinhas.mockResolvedValue({ data: [{ id: 'c1' }], meta: { total: 1 } });

      const result = await controller.findMinhas(driver, CorridaStatus.FINALIZADA, undefined, undefined, undefined, undefined, undefined, 1 as any, 20 as any);

      expect(mockCorridasService.findMinhas).toHaveBeenCalledWith(
        'driver-user-1',
        { status: CorridaStatus.FINALIZADA, categoriaId: undefined, periodo: undefined, dataInicial: undefined, dataFinal: undefined, search: undefined },
        1,
        20,
      );
      expect(result).toEqual({ success: true, data: [{ id: 'c1' }], meta: { total: 1 } });
    });

    it('repassa busca/período/data/categoria ao service', async () => {
      mockCorridasService.findMinhas.mockResolvedValue({ data: [], meta: { total: 0 } });

      await controller.findMinhas(driver, undefined, 'cat-1', 'semana', undefined, undefined, 'Carlos', 1 as any, 20 as any);

      expect(mockCorridasService.findMinhas).toHaveBeenCalledWith(
        'driver-user-1',
        { status: undefined, categoriaId: 'cat-1', periodo: 'semana', dataInicial: undefined, dataFinal: undefined, search: 'Carlos' },
        1,
        20,
      );
    });

    it('PASSENGER é resolvido por findMinhasComoPassageiro, não findMinhas', async () => {
      mockCorridasService.findMinhasComoPassageiro.mockResolvedValue({ data: [{ id: 'c1' }], meta: { total: 1 } });

      const result = await controller.findMinhas(passenger, CorridaStatus.FINALIZADA, undefined, undefined, undefined, undefined, undefined, 1 as any, 20 as any);

      expect(mockCorridasService.findMinhasComoPassageiro).toHaveBeenCalledWith(
        'passenger-user-1',
        { status: CorridaStatus.FINALIZADA, categoriaId: undefined, periodo: undefined, dataInicial: undefined, dataFinal: undefined, search: undefined },
        1,
        20,
      );
      expect(mockCorridasService.findMinhas).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: [{ id: 'c1' }], meta: { total: 1 } });
    });
  });

  describe('getResumoPeriodo', () => {
    it('resolve o resumo filtrado do motorista logado', async () => {
      mockCorridasService.getResumoFiltradoComoMotorista.mockResolvedValue({ corridas: 1, ganho: 10, km: 5, tempoOnlineMinutos: 60 });

      const result = await controller.getResumoPeriodo(driver, CorridaStatus.FINALIZADA, undefined, 'hoje', undefined, undefined, undefined);

      expect(mockCorridasService.getResumoFiltradoComoMotorista).toHaveBeenCalledWith(
        'driver-user-1',
        { status: CorridaStatus.FINALIZADA, categoriaId: undefined, periodo: 'hoje', dataInicial: undefined, dataFinal: undefined, search: undefined },
      );
      expect(result).toEqual({ success: true, data: { corridas: 1, ganho: 10, km: 5, tempoOnlineMinutos: 60 } });
    });

    it('resolve o resumo filtrado do passageiro logado, não do motorista', async () => {
      mockCorridasService.getResumoFiltradoComoPassageiro.mockResolvedValue({ corridas: 2, valorGasto: 80, km: 12 });

      const result = await controller.getResumoPeriodo(passenger, CorridaStatus.FINALIZADA, undefined, 'hoje', undefined, undefined, undefined);

      expect(mockCorridasService.getResumoFiltradoComoPassageiro).toHaveBeenCalledWith(
        'passenger-user-1',
        { status: CorridaStatus.FINALIZADA, categoriaId: undefined, periodo: 'hoje', dataInicial: undefined, dataFinal: undefined, search: undefined },
      );
      expect(mockCorridasService.getResumoFiltradoComoMotorista).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: { corridas: 2, valorGasto: 80, km: 12 } });
    });
  });

  describe('getMeusGanhos', () => {
    it('resolve o dashboard de ganhos do motorista logado, repassando o período', async () => {
      mockCorridasService.getResumoGanhosComoMotorista.mockResolvedValue({ period: 'week', total: 100 });

      const result = await controller.getMeusGanhos(driver, 'week');

      expect(mockCorridasService.getResumoGanhosComoMotorista).toHaveBeenCalledWith('driver-user-1', 'week');
      expect(result).toEqual({ success: true, data: { period: 'week', total: 100 } });
    });
  });

  describe('getGanhosMotorista', () => {
    it('resolve o dashboard de ganhos de um motorista específico (visão administrativa)', async () => {
      mockCorridasService.getResumoGanhosMotorista.mockResolvedValue({ period: 'month', total: 500 });

      const result = await controller.getGanhosMotorista('motorista-1', requester, 'month');

      expect(mockCorridasService.getResumoGanhosMotorista).toHaveBeenCalledWith('motorista-1', requester, 'month', undefined);
      expect(result).toEqual({ success: true, data: { period: 'month', total: 500 } });
    });
  });

  describe('getStats', () => {
    // P7 (hardening): achado real de vazamento multi-tenant — getStats não
    // escopava por tenant nenhum, permitindo a um TENANT_ADMIN ler estatísticas
    // de qualquer franquia via ?tenantId=.
    it('MASTER_ADMIN usa o tenantId da query livremente', async () => {
      mockCorridasService.getStats.mockResolvedValue({ total: 42 });

      const tenantIdQuery = '11111111-1111-4111-8111-111111111111';
      const result = await controller.getStats(master, tenantIdQuery);

      expect(mockCorridasService.getStats).toHaveBeenCalledWith(tenantIdQuery);
      expect(result).toEqual({ success: true, data: { total: 42 } });
    });

    it('TENANT_ADMIN é restrito ao próprio tenant mesmo pedindo outro na query', async () => {
      mockCorridasService.getStats.mockResolvedValue({ total: 7 });

      await controller.getStats(requester, 'outro-tenant');

      expect(mockCorridasService.getStats).toHaveBeenCalledWith('tenant-A');
    });

    // 3ª passada (red-team): fail-closed — papel de franquia sem tenant é rejeitado.
    it('RT-05: papel de franquia SEM tenantId → 403 (não recebe agregação global)', async () => {
      const semTenant = { role: Role.TENANT_ADMIN, tenantId: undefined, sub: 'x' } as any;
      await expect(controller.getStats(semTenant, undefined)).rejects.toThrow();
      expect(mockCorridasService.getStats).not.toHaveBeenCalled();
    });
  });

  describe('getHeatmap', () => {
    // Gate Mapa de Calor Enterprise: a rota agora delega ao HeatmapService
    // (arquitetura de snapshots). O isolamento multi-tenant continua sendo
    // resolvido server-side — o controller repassa o `user` do JWT, e é o
    // HeatmapService.resolveHeatmapScope que ignora o ?tenantId= de papel de
    // franquia. Aqui só verificamos a delegação e a validação de entrada.
    it('MASTER_ADMIN repassa user + tenantId escolhido ao HeatmapService', async () => {
      mockHeatmapService.getHeatmap.mockResolvedValue({ points: [] });

      const tenantIdQuery = '11111111-1111-4111-8111-111111111111';
      const result = await controller.getHeatmap(master, tenantIdQuery, '2026-01-01', '2026-01-31', CorridaStatus.FINALIZADA);

      expect(mockHeatmapService.getHeatmap).toHaveBeenCalledWith(
        expect.objectContaining({
          user: master,
          tenantIdParam: tenantIdQuery,
          dataInicial: '2026-01-01',
          dataFinal: '2026-01-31',
          status: CorridaStatus.FINALIZADA,
        }),
      );
      expect(result).toEqual({ success: true, data: { points: [] } });
    });

    it('motorista passa o próprio user; o HeatmapService trava no tenant do JWT', async () => {
      mockHeatmapService.getHeatmap.mockResolvedValue({ points: [] });

      await controller.getHeatmap(driver, 'tenant-de-outra-franquia', undefined, undefined, undefined);

      expect(mockHeatmapService.getHeatmap).toHaveBeenCalledWith(
        expect.objectContaining({ user: driver, tenantIdParam: 'tenant-de-outra-franquia' }),
      );
    });
  });

  describe('findOne', () => {
    it('retorna a corrida encontrada envelopada, repassando o requester pro service checar acesso', async () => {
      mockCorridasService.findOne.mockResolvedValue({ id: 'c1' });

      const result = await controller.findOne('c1', requester);

      expect(mockCorridasService.findOne).toHaveBeenCalledWith('c1', requester);
      expect(result).toEqual({ success: true, data: { id: 'c1' } });
    });

    it('DRIVER é resolvido via findOneComoMotorista, nunca via findOne genérico', async () => {
      mockCorridasService.findOneComoMotorista.mockResolvedValue({ id: 'c1', motoristaId: 'motorista-1' });

      const result = await controller.findOne('c1', driver);

      expect(mockCorridasService.findOneComoMotorista).toHaveBeenCalledWith('c1', 'driver-user-1');
      expect(mockCorridasService.findOne).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: { id: 'c1', motoristaId: 'motorista-1' } });
    });
  });

  describe('create', () => {
    it('solicita a corrida e envelopa com mensagem de sucesso', async () => {
      const dto = { passageiroId: 'p1' } as any;
      mockCorridasService.create.mockResolvedValue({ id: 'c1', ...dto });

      const result = await controller.create(dto, passenger);

      expect(mockCorridasService.create).toHaveBeenCalledWith(dto, passenger, undefined);
      expect(result).toEqual({
        success: true,
        message: 'Corrida solicitada com sucesso',
        data: { id: 'c1', ...dto },
        pagamento: null,
      });
    });
  });

  describe('estimar (C-07)', () => {
    it('PASSENGER: tenantId do corpo é ignorado, usa o do JWT', async () => {
      mockCorridasService.estimarCorrida.mockResolvedValue({ total: 10 });
      await controller.estimar({ tenantId: 'tenant-OUTRO', origemLat: 1, origemLng: 1, destinoLat: 2, destinoLng: 2 } as any, passenger as any);
      expect(mockCorridasService.estimarCorrida).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
    });

    it('MASTER_ADMIN: pode escolher o tenant pelo corpo', async () => {
      mockCorridasService.estimarCorrida.mockResolvedValue({ total: 10 });
      const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'm1' };
      await controller.estimar({ tenantId: 'tenant-Z', origemLat: 1, origemLng: 1, destinoLat: 2, destinoLng: 2 } as any, master as any);
      expect(mockCorridasService.estimarCorrida).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-Z' }));
    });
  });

  describe('update', () => {
    it('atualiza a corrida repassando o requester (P-03: escopo de tenant)', async () => {
      const dto = { distanciaKm: 12 } as any;
      const user = { ...requester, sub: 'admin-1' } as any;
      mockCorridasService.update.mockResolvedValue({ id: 'c1', ...dto });

      const result = await controller.update('c1', dto, user);

      expect(mockCorridasService.update).toHaveBeenCalledWith('c1', dto, user);
      expect(result).toEqual({ success: true, message: 'Corrida atualizada', data: { id: 'c1', ...dto } });
    });
  });

  describe('aceitar', () => {
    it('passa motoristaId e veiculoId separadamente ao service', async () => {
      mockCorridasService.aceitar.mockResolvedValue({ id: 'c1', status: CorridaStatus.MOTORISTA_ACEITO });

      const result = await controller.aceitar('c1', { motoristaId: 'm1', veiculoId: 'v1' } as any, { ...requester, sub: 'user-1' } as any);

      expect(mockCorridasService.aceitar).toHaveBeenCalledWith('c1', 'm1', 'v1', undefined, undefined, expect.objectContaining({ sub: 'user-1' }), undefined);
      expect(result).toEqual({
        success: true,
        message: 'Corrida aceita',
        data: { id: 'c1', status: CorridaStatus.MOTORISTA_ACEITO },
      });
    });

    // Card 02 — posição real do motorista no momento do aceite (best-effort).
    it('repassa latitude/longitude quando o app envia a posição do motorista', async () => {
      mockCorridasService.aceitar.mockResolvedValue({ id: 'c1', status: CorridaStatus.MOTORISTA_ACEITO });

      await controller.aceitar('c1', { motoristaId: 'm1', veiculoId: 'v1', latitude: -21.14, longitude: -48.98 } as any, { ...requester, sub: 'user-1' } as any);

      expect(mockCorridasService.aceitar).toHaveBeenCalledWith('c1', 'm1', 'v1', -21.14, -48.98, expect.objectContaining({ sub: 'user-1' }), undefined);
    });
  });

  // Card 02 — Corrida Aceita
  describe('getCorridaAceita', () => {
    it('resolve a corrida aceita a partir do sub do JWT e envelopa a resposta (mesmo quando não há nenhuma)', async () => {
      mockCorridasService.getCorridaAceita.mockResolvedValue(null);
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.getCorridaAceita(user as any);

      expect(mockCorridasService.getCorridaAceita).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: null });
    });

    it('envelopa o RideAcceptedDto quando existe corrida aceita', async () => {
      const aceita = { corridaId: 'c1', passageiro: { name: 'Carlos Silva', phone: '11999998888' } };
      mockCorridasService.getCorridaAceita.mockResolvedValue(aceita);
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.getCorridaAceita(user as any);
      expect(result).toEqual({ success: true, data: aceita });
    });
  });

  describe('mensagemRapida', () => {
    it('resolve o motorista pelo sub do JWT e repassa o texto ao service', async () => {
      mockCorridasService.enviarMensagemRapida.mockResolvedValue({ id: 'msg-1', texto: 'ESTOU_CHEGANDO' });
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.mensagemRapida('c1', { texto: 'ESTOU_CHEGANDO' as any }, user as any);

      expect(mockCorridasService.enviarMensagemRapida).toHaveBeenCalledWith('c1', 'user-1', 'ESTOU_CHEGANDO');
      expect(result).toEqual({ success: true, message: 'Mensagem enviada', data: { id: 'msg-1', texto: 'ESTOU_CHEGANDO' } });
    });
  });

  describe('iniciar', () => {
    it('inicia a corrida e envelopa com mensagem de sucesso', async () => {
      mockCorridasService.iniciar.mockResolvedValue({ id: 'c1', status: CorridaStatus.EM_ANDAMENTO });

      const result = await controller.iniciar('c1', {}, { ...requester, sub: 'user-1' } as any);

      expect(mockCorridasService.iniciar).toHaveBeenCalledWith('c1', expect.objectContaining({ sub: 'user-1' }), undefined, undefined);
      expect(result).toEqual({
        success: true,
        message: 'Corrida iniciada',
        data: { id: 'c1', status: CorridaStatus.EM_ANDAMENTO },
      });
    });
  });

  describe('atualizarStatus', () => {
    it('repassa o novo status ao service', async () => {
      mockCorridasService.atualizarStatus.mockResolvedValue({ id: 'c1', status: CorridaStatus.MOTORISTA_CHEGOU });

      const result = await controller.atualizarStatus('c1', { status: CorridaStatus.MOTORISTA_CHEGOU } as any, requester);

      expect(mockCorridasService.atualizarStatus).toHaveBeenCalledWith('c1', CorridaStatus.MOTORISTA_CHEGOU, requester, undefined, undefined);
      expect(result).toEqual({
        success: true,
        message: 'Status atualizado',
        data: { id: 'c1', status: CorridaStatus.MOTORISTA_CHEGOU },
      });
    });
  });

  describe('finalizar', () => {
    it('repassa distância/duração; C-09: valor NUNCA vem do cliente (0)', async () => {
      mockCorridasService.finalizar.mockResolvedValue({ id: 'c1', status: CorridaStatus.FINALIZADA });

      const result = await controller.finalizar('c1', { distanciaKm: 12.5, duracaoMinutos: 30 }, { ...requester, sub: 'user-1' } as any);

      expect(mockCorridasService.finalizar).toHaveBeenCalledWith('c1', 12.5, 30, 0, undefined, undefined, expect.objectContaining({ sub: 'user-1' }));
      expect(result).toEqual({
        success: true,
        message: 'Corrida finalizada',
        data: { id: 'c1', status: CorridaStatus.FINALIZADA },
      });
    });
  });

  describe('cancelar', () => {
    it('repassa motivo e descrição opcional ao service', async () => {
      mockCorridasService.cancelar.mockResolvedValue({ id: 'c1', status: CorridaStatus.CANCELADA });

      const user = { ...requester, role: Role.PASSENGER, sub: 'pax-1' } as any;
      const result = await controller.cancelar('c1', { motivo: CancelamentoMotivo.PASSAGEIRO_CANCELOU, descricao: 'mudou de ideia' }, user);

      expect(mockCorridasService.cancelar).toHaveBeenCalledWith('c1', CancelamentoMotivo.PASSAGEIRO_CANCELOU, 'mudou de ideia', user);
      expect(result).toEqual({
        success: true,
        message: 'Corrida cancelada',
        data: { id: 'c1', status: CorridaStatus.CANCELADA },
      });
    });
  });

  describe('avaliar', () => {
    it('F7-05 — passa pela mesma fonte do POST /ratings (target=PASSENGER), identidade pelo JWT', async () => {
      mockRatingsService.create.mockResolvedValue({ id: 'r1' });
      mockCorridasService.findOne.mockResolvedValue({ id: 'c1', ratingPassageiro: 5 });
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.avaliar('c1', { score: 5, comentario: 'Ótimo passageiro' }, user as any);

      expect(mockRatingsService.create).toHaveBeenCalledWith({ rideId: 'c1', target: 'PASSENGER', score: 5, comment: 'Ótimo passageiro', tags: undefined }, user);
      expect(result).toEqual({ success: true, message: 'Avaliação registrada', data: { id: 'c1', ratingPassageiro: 5 } });
    });
  });

  describe('ocultarHistorico', () => {
    it('resolve o passageiro pelo sub do JWT e repassa o id da corrida ao service', async () => {
      mockCorridasService.ocultarComoPassageiro.mockResolvedValue(undefined);
      const user = { ...passenger, sub: 'passenger-user-1' };

      const result = await controller.ocultarHistorico('c1', user as any);

      expect(mockCorridasService.ocultarComoPassageiro).toHaveBeenCalledWith('passenger-user-1', 'c1');
      expect(result).toEqual({ success: true, message: 'Corrida removida do seu histórico' });
    });
  });

  describe('eventos', () => {
    it('devolve a linha do tempo de eventos operacionais da corrida', async () => {
      const eventos = [{ event: 'RIDE_ACCEPTED' }, { event: 'RIDE_STARTED' }];
      mockCorridasService.listarEventos.mockResolvedValue(eventos);

      const result = await controller.eventos('c1', requester);

      expect(mockCorridasService.listarEventos).toHaveBeenCalledWith('c1', requester);
      expect(result).toEqual({ success: true, data: eventos });
    });
  });

  // Split 2 — Card de Oferta de Corrida
  describe('getOfertaPendente', () => {
    it('resolve a oferta a partir do sub do JWT e envelopa a resposta (mesmo quando não há oferta)', async () => {
      mockCorridasService.getOfertaPendente.mockResolvedValue(null);
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.getOfertaPendente(user as any);

      expect(mockCorridasService.getOfertaPendente).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: null });
    });

    it('envelopa o RideOfferDto quando existe oferta pendente', async () => {
      const oferta = { corridaId: 'c1', passageiro: { name: 'Carlos Silva' } };
      mockCorridasService.getOfertaPendente.mockResolvedValue(oferta);
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.getOfertaPendente(user as any);
      expect(result).toEqual({ success: true, data: oferta });
    });
  });

  describe('recusar', () => {
    it('resolve o motorista pelo sub do JWT e repassa ao service', async () => {
      mockCorridasService.recusarComoMotorista.mockResolvedValue({ id: 'c1', status: CorridaStatus.SOLICITADA });
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.recusar('c1', user as any);

      expect(mockCorridasService.recusarComoMotorista).toHaveBeenCalledWith('c1', 'user-1');
      expect(result).toEqual({ success: true, message: 'Oferta recusada', data: { id: 'c1', status: CorridaStatus.SOLICITADA } });
    });
  });
});
