import { Test, TestingModule } from '@nestjs/testing';
import { CorridasController } from './corridas.controller';
import { CorridasService } from './corridas.service';
import { CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const requester = { tenantId: 'tenant-A', role: Role.TENANT_ADMIN };
const master = { tenantId: undefined, role: Role.MASTER_ADMIN };

const mockCorridasService = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  getHeatmapData: jest.fn(),
  findOne: jest.fn(),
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
  avaliarComoMotorista: jest.fn(),
  listarEventos: jest.fn(),
};

describe('CorridasController', () => {
  let controller: CorridasController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CorridasController],
      providers: [{ provide: CorridasService, useValue: mockCorridasService }],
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

      const result = await controller.findAll(master, 't1', 'p1', 'm1', CorridaStatus.EM_ANDAMENTO, 2 as any, 10 as any);

      expect(mockCorridasService.findAll).toHaveBeenCalledWith(master, 't1', 'p1', 'm1', CorridaStatus.EM_ANDAMENTO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'c1' }], total: 1 });
    });
  });

  describe('getStats', () => {
    // P7 (hardening): achado real de vazamento multi-tenant — getStats não
    // escopava por tenant nenhum, permitindo a um TENANT_ADMIN ler estatísticas
    // de qualquer franquia via ?tenantId=.
    it('MASTER_ADMIN usa o tenantId da query livremente', async () => {
      mockCorridasService.getStats.mockResolvedValue({ total: 42 });

      const result = await controller.getStats(master, 't1');

      expect(mockCorridasService.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { total: 42 } });
    });

    it('TENANT_ADMIN é restrito ao próprio tenant mesmo pedindo outro na query', async () => {
      mockCorridasService.getStats.mockResolvedValue({ total: 7 });

      await controller.getStats(requester, 'outro-tenant');

      expect(mockCorridasService.getStats).toHaveBeenCalledWith('tenant-A');
    });
  });

  describe('getHeatmap', () => {
    it('repassa os filtros como objeto único ao service', async () => {
      mockCorridasService.getHeatmapData.mockResolvedValue({ pontos: [] });

      const result = await controller.getHeatmap('t1', '2026-01-01', '2026-01-31', CorridaStatus.FINALIZADA);

      expect(mockCorridasService.getHeatmapData).toHaveBeenCalledWith({
        tenantId: 't1',
        dataInicial: '2026-01-01',
        dataFinal: '2026-01-31',
        status: CorridaStatus.FINALIZADA,
      });
      expect(result).toEqual({ success: true, data: { pontos: [] } });
    });
  });

  describe('findOne', () => {
    it('retorna a corrida encontrada envelopada, repassando o requester pro service checar acesso', async () => {
      mockCorridasService.findOne.mockResolvedValue({ id: 'c1' });

      const result = await controller.findOne('c1', requester);

      expect(mockCorridasService.findOne).toHaveBeenCalledWith('c1', requester);
      expect(result).toEqual({ success: true, data: { id: 'c1' } });
    });
  });

  describe('create', () => {
    it('solicita a corrida e envelopa com mensagem de sucesso', async () => {
      const dto = { passageiroId: 'p1' } as any;
      mockCorridasService.create.mockResolvedValue({ id: 'c1', ...dto });

      const result = await controller.create(dto);

      expect(mockCorridasService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({
        success: true,
        message: 'Corrida solicitada com sucesso',
        data: { id: 'c1', ...dto },
      });
    });
  });

  describe('update', () => {
    it('atualiza a corrida e envelopa com mensagem de sucesso', async () => {
      const dto = { observacao: 'x' } as any;
      mockCorridasService.update.mockResolvedValue({ id: 'c1', ...dto });

      const result = await controller.update('c1', dto);

      expect(mockCorridasService.update).toHaveBeenCalledWith('c1', dto);
      expect(result).toEqual({ success: true, message: 'Corrida atualizada', data: { id: 'c1', ...dto } });
    });
  });

  describe('aceitar', () => {
    it('passa motoristaId e veiculoId separadamente ao service', async () => {
      mockCorridasService.aceitar.mockResolvedValue({ id: 'c1', status: CorridaStatus.MOTORISTA_ACEITO });

      const result = await controller.aceitar('c1', { motoristaId: 'm1', veiculoId: 'v1' } as any);

      expect(mockCorridasService.aceitar).toHaveBeenCalledWith('c1', 'm1', 'v1', undefined, undefined);
      expect(result).toEqual({
        success: true,
        message: 'Corrida aceita',
        data: { id: 'c1', status: CorridaStatus.MOTORISTA_ACEITO },
      });
    });

    // Card 02 — posição real do motorista no momento do aceite (best-effort).
    it('repassa latitude/longitude quando o app envia a posição do motorista', async () => {
      mockCorridasService.aceitar.mockResolvedValue({ id: 'c1', status: CorridaStatus.MOTORISTA_ACEITO });

      await controller.aceitar('c1', { motoristaId: 'm1', veiculoId: 'v1', latitude: -21.14, longitude: -48.98 } as any);

      expect(mockCorridasService.aceitar).toHaveBeenCalledWith('c1', 'm1', 'v1', -21.14, -48.98);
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

      const result = await controller.iniciar('c1');

      expect(mockCorridasService.iniciar).toHaveBeenCalledWith('c1');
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
    it('repassa distância, duração e valor total separadamente', async () => {
      mockCorridasService.finalizar.mockResolvedValue({ id: 'c1', status: CorridaStatus.FINALIZADA });

      const result = await controller.finalizar('c1', { distanciaKm: 12.5, duracaoMinutos: 30, valorTotal: 45.9 });

      expect(mockCorridasService.finalizar).toHaveBeenCalledWith('c1', 12.5, 30, 45.9, undefined, undefined);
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

      const result = await controller.cancelar('c1', { motivo: CancelamentoMotivo.PASSAGEIRO_CANCELOU, descricao: 'mudou de ideia' });

      expect(mockCorridasService.cancelar).toHaveBeenCalledWith('c1', CancelamentoMotivo.PASSAGEIRO_CANCELOU, 'mudou de ideia');
      expect(result).toEqual({
        success: true,
        message: 'Corrida cancelada',
        data: { id: 'c1', status: CorridaStatus.CANCELADA },
      });
    });
  });

  describe('avaliar', () => {
    it('resolve o motorista pelo sub do JWT e repassa nota/comentário ao service', async () => {
      mockCorridasService.avaliarComoMotorista.mockResolvedValue({ id: 'c1', ratingPassageiro: 5 });
      const user = { ...requester, sub: 'user-1' };

      const result = await controller.avaliar('c1', { score: 5, comentario: 'Ótimo passageiro' }, user as any);

      expect(mockCorridasService.avaliarComoMotorista).toHaveBeenCalledWith('c1', 'user-1', 5, 'Ótimo passageiro');
      expect(result).toEqual({ success: true, message: 'Avaliação registrada', data: { id: 'c1', ratingPassageiro: 5 } });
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
