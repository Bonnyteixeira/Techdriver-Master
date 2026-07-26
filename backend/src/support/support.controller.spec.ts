import { Test, TestingModule } from '@nestjs/testing';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';
import { TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage } from './entities/support-ticket.entity';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  findOne: jest.fn(),
  getMessages: jest.fn(),
  create: jest.fn(),
  addMessage: jest.fn(),
  assign: jest.fn(),
  resolve: jest.fn(),
  close: jest.fn(),
  reopen: jest.fn(),
  rate: jest.fn(),
  updateIncidentStage: jest.fn(),
};

describe('SupportController', () => {
  let controller: SupportController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SupportController],
      providers: [{ provide: SupportService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<SupportController>(SupportController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('empacota todos os filtros em um único objeto para o service', async () => {
      mockSvc.findAll.mockResolvedValue([{ id: 't1' }]);

      const result = await controller.findAll('t1', TicketStatus.ABERTO, TicketPriority.ALTA, TicketCategory.TECNICO, TicketTipo.INCIDENTE);

      expect(mockSvc.findAll).toHaveBeenCalledWith({
        tenantId: 't1',
        status: TicketStatus.ABERTO,
        priority: TicketPriority.ALTA,
        category: TicketCategory.TECNICO,
        tipo: TicketTipo.INCIDENTE,
      });
      expect(result).toEqual({ success: true, data: [{ id: 't1' }] });
    });
  });

  describe('stats', () => {
    it('retorna estatísticas envelopadas', async () => {
      mockSvc.getStats.mockResolvedValue({ abertos: 3 });
      await expect(controller.stats('t1')).resolves.toEqual({ success: true, data: { abertos: 3 } });
    });
  });

  describe('findOne', () => {
    it('retorna o ticket encontrado', async () => {
      mockSvc.findOne.mockResolvedValue({ id: 't1' });
      await expect(controller.findOne('t1')).resolves.toEqual({ success: true, data: { id: 't1' } });
    });
  });

  describe('messages', () => {
    it('inclui mensagens internas quando solicitado por um perfil autorizado', async () => {
      mockSvc.getMessages.mockResolvedValue([{ id: 'm1', internal: true }]);

      await controller.messages('t1', 'true', Role.SUPPORT_ADMIN);

      expect(mockSvc.getMessages).toHaveBeenCalledWith('t1', true);
    });

    it('não inclui mensagens internas quando o perfil não é autorizado', async () => {
      mockSvc.getMessages.mockResolvedValue([{ id: 'm1' }]);

      await controller.messages('t1', 'true', Role.TENANT_ADMIN);

      expect(mockSvc.getMessages).toHaveBeenCalledWith('t1', false);
    });

    it('não inclui mensagens internas quando internal não é "true"', async () => {
      mockSvc.getMessages.mockResolvedValue([{ id: 'm1' }]);

      await controller.messages('t1', undefined, Role.SUPPORT_ADMIN);

      expect(mockSvc.getMessages).toHaveBeenCalledWith('t1', false);
    });
  });

  describe('create', () => {
    it('abre o ticket repassando o userId atual', async () => {
      const dto = { assunto: 'Erro no pagamento' } as any;
      mockSvc.create.mockResolvedValue({ id: 't1', ...dto });

      const result = await controller.create(dto, 'u1');

      expect(mockSvc.create).toHaveBeenCalledWith(dto, 'u1');
      expect(result).toEqual({ success: true, message: 'Ticket aberto com sucesso', data: { id: 't1', ...dto } });
    });
  });

  describe('addMessage', () => {
    it('usa userId como fallback quando userName não está disponível', async () => {
      const dto = { texto: 'oi' } as any;
      mockSvc.addMessage.mockResolvedValue({ id: 'msg1' });

      await controller.addMessage('t1', dto, 'u1', undefined as any);

      expect(mockSvc.addMessage).toHaveBeenCalledWith('t1', dto, 'u1', 'u1');
    });

    it('usa userName quando disponível', async () => {
      const dto = { texto: 'oi' } as any;
      mockSvc.addMessage.mockResolvedValue({ id: 'msg1' });

      await controller.addMessage('t1', dto, 'u1', 'Fulano');

      expect(mockSvc.addMessage).toHaveBeenCalledWith('t1', dto, 'u1', 'Fulano');
    });
  });

  describe('assign', () => {
    it('atribui o ticket ao atendente informado', async () => {
      mockSvc.assign.mockResolvedValue({ id: 't1', assignedTo: 'agent-1' });
      const result = await controller.assign('t1', 'agent-1', 'u1');
      expect(mockSvc.assign).toHaveBeenCalledWith('t1', 'agent-1', 'u1');
      expect(result).toEqual({ success: true, data: { id: 't1', assignedTo: 'agent-1' } });
    });
  });

  describe('resolve', () => {
    it('resolve o ticket com as notas informadas', async () => {
      mockSvc.resolve.mockResolvedValue({ id: 't1', status: TicketStatus.RESOLVIDO });
      const result = await controller.resolve('t1', 'corrigido', 'u1');
      expect(mockSvc.resolve).toHaveBeenCalledWith('t1', 'corrigido', 'u1');
      expect(result).toEqual({ success: true, message: 'Ticket resolvido', data: { id: 't1', status: TicketStatus.RESOLVIDO } });
    });
  });

  describe('close', () => {
    it('fecha o ticket', async () => {
      mockSvc.close.mockResolvedValue({ id: 't1', status: TicketStatus.FECHADO });
      const result = await controller.close('t1', 'u1');
      expect(mockSvc.close).toHaveBeenCalledWith('t1', 'u1');
      expect(result).toEqual({ success: true, message: 'Ticket fechado', data: { id: 't1', status: TicketStatus.FECHADO } });
    });
  });

  describe('reopen', () => {
    it('reabre o ticket', async () => {
      mockSvc.reopen.mockResolvedValue({ id: 't1', status: TicketStatus.ABERTO });
      const result = await controller.reopen('t1', 'u1');
      expect(mockSvc.reopen).toHaveBeenCalledWith('t1', 'u1');
      expect(result).toEqual({ success: true, message: 'Ticket reaberto', data: { id: 't1', status: TicketStatus.ABERTO } });
    });
  });

  describe('rate', () => {
    it('avalia o atendimento com nota e comentário', async () => {
      mockSvc.rate.mockResolvedValue({ id: 't1', rating: 5 });
      const result = await controller.rate('t1', 5, 'ótimo atendimento', 'u1');
      expect(mockSvc.rate).toHaveBeenCalledWith('t1', 5, 'ótimo atendimento', 'u1');
      expect(result).toEqual({ success: true, message: 'Avaliação registrada', data: { id: 't1', rating: 5 } });
    });
  });

  describe('updateIncidentStage', () => {
    it('atualiza a etapa do incidente', async () => {
      mockSvc.updateIncidentStage.mockResolvedValue({ id: 't1', stage: IncidentStage.INVESTIGANDO });
      const result = await controller.updateIncidentStage('t1', IncidentStage.INVESTIGANDO, 'u1');
      expect(mockSvc.updateIncidentStage).toHaveBeenCalledWith('t1', IncidentStage.INVESTIGANDO, 'u1');
      expect(result).toEqual({ success: true, message: 'Etapa atualizada', data: { id: 't1', stage: IncidentStage.INVESTIGANDO } });
    });
  });
});
