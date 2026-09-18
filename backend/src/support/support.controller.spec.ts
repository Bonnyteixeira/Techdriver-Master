import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';
import { TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage } from './entities/support-ticket.entity';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const ADMIN = { sub: 'admin-1', role: Role.SUPPORT_ADMIN, tenantId: null };
const FRANCHISE_A = { sub: 'user-a', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };

const mockSvc = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  findOneForRequester: jest.fn(),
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
    it('papel Matriz sem tenantId enxerga a rede inteira (scope=undefined)', async () => {
      mockSvc.findAll.mockResolvedValue([{ id: 't1' }]);

      const result = await controller.findAll(ADMIN, undefined, TicketStatus.ABERTO, TicketPriority.ALTA, TicketCategory.TECNICO, TicketTipo.INCIDENTE);

      expect(mockSvc.findAll).toHaveBeenCalledWith({
        tenantId: undefined,
        status: TicketStatus.ABERTO,
        priority: TicketPriority.ALTA,
        category: TicketCategory.TECNICO,
        tipo: TicketTipo.INCIDENTE,
      });
      expect(result).toEqual({ success: true, data: [{ id: 't1' }] });
    });

    it('papel de franquia é sempre travado no próprio tenant, mesmo passando outro na query (tenant escape)', async () => {
      mockSvc.findAll.mockResolvedValue([]);

      await controller.findAll(FRANCHISE_A, 'tenant-B-alheio');

      expect(mockSvc.findAll).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
    });

    // Gate Final Enterprise Gold — achado real de fuzzing: category/status/
    // priority/tipo fora do enum iam direto pro WHERE de uma coluna enum do
    // Postgres e explodiam com 500 (QueryFailedError) em vez de 400.
    it('rejeita category fora do enum com 400, nunca deixa chegar no banco', async () => {
      await expect(controller.findAll(ADMIN, undefined, undefined, undefined, "' OR '1'='1")).rejects.toThrow(BadRequestException);
      expect(mockSvc.findAll).not.toHaveBeenCalled();
    });

    it('rejeita status/priority/tipo fora do enum com 400', async () => {
      await expect(controller.findAll(ADMIN, undefined, 'NAO_EXISTE')).rejects.toThrow(BadRequestException);
      await expect(controller.findAll(ADMIN, undefined, undefined, 'NAO_EXISTE')).rejects.toThrow(BadRequestException);
      await expect(controller.findAll(ADMIN, undefined, undefined, undefined, undefined, 'NAO_EXISTE')).rejects.toThrow(BadRequestException);
      expect(mockSvc.findAll).not.toHaveBeenCalled();
    });
  });

  describe('stats', () => {
    it('retorna estatísticas envelopadas', async () => {
      mockSvc.getStats.mockResolvedValue({ abertos: 3 });
      await expect(controller.stats(ADMIN, 't1')).resolves.toEqual({ success: true, data: { abertos: 3 } });
    });
  });

  describe('findOne', () => {
    it('retorna o ticket encontrado via findOneForRequester (checagem de tenant)', async () => {
      mockSvc.findOneForRequester.mockResolvedValue({ id: 't1' });
      await expect(controller.findOne('t1', ADMIN)).resolves.toEqual({ success: true, data: { id: 't1' } });
      expect(mockSvc.findOneForRequester).toHaveBeenCalledWith('t1', ADMIN);
    });
  });

  describe('messages', () => {
    it('inclui mensagens internas quando solicitado por um perfil autorizado', async () => {
      mockSvc.getMessages.mockResolvedValue([{ id: 'm1', internal: true }]);

      await controller.messages('t1', 'true', ADMIN);

      expect(mockSvc.getMessages).toHaveBeenCalledWith('t1', true, ADMIN);
    });

    it('não inclui mensagens internas quando o perfil não é autorizado', async () => {
      mockSvc.getMessages.mockResolvedValue([{ id: 'm1' }]);

      await controller.messages('t1', 'true', FRANCHISE_A);

      expect(mockSvc.getMessages).toHaveBeenCalledWith('t1', false, FRANCHISE_A);
    });

    it('não inclui mensagens internas quando internal não é "true"', async () => {
      mockSvc.getMessages.mockResolvedValue([{ id: 'm1' }]);

      await controller.messages('t1', undefined, ADMIN);

      expect(mockSvc.getMessages).toHaveBeenCalledWith('t1', false, ADMIN);
    });
  });

  describe('create', () => {
    it('abre o ticket com o tenantId resolvido a partir da query (papel Matriz)', async () => {
      const dto = { assunto: 'Erro no pagamento' } as any;
      mockSvc.create.mockResolvedValue({ id: 't1', ...dto });

      const result = await controller.create(dto, ADMIN, 'tenant-A');

      expect(mockSvc.create).toHaveBeenCalledWith(dto, 'admin-1', 'tenant-A');
      expect(result).toEqual({ success: true, message: 'Ticket aberto com sucesso', data: { id: 't1', ...dto } });
    });

    it('franquia abre ticket sempre no próprio tenant, ignorando query alheia', async () => {
      const dto = { assunto: 'x' } as any;
      mockSvc.create.mockResolvedValue({ id: 't1' });

      await controller.create(dto, FRANCHISE_A, 'tenant-B-alheio');

      expect(mockSvc.create).toHaveBeenCalledWith(dto, 'user-a', 'tenant-A');
    });

    it('rejeita com 400 quando papel Matriz não informa nenhum tenantId', async () => {
      const dto = { assunto: 'x' } as any;
      await expect(controller.create(dto, ADMIN, undefined)).rejects.toThrow(BadRequestException);
      expect(mockSvc.create).not.toHaveBeenCalled();
    });
  });

  describe('addMessage', () => {
    it('usa sub como fallback quando o nome não está disponível no JWT', async () => {
      const dto = { texto: 'oi' } as any;
      mockSvc.addMessage.mockResolvedValue({ id: 'msg1' });

      await controller.addMessage('t1', dto, ADMIN);

      expect(mockSvc.addMessage).toHaveBeenCalledWith('t1', dto, 'admin-1', 'admin-1', ADMIN);
    });
  });

  describe('assign', () => {
    it('atribui o ticket ao atendente informado, repassando o requester para checagem de tenant', async () => {
      mockSvc.assign.mockResolvedValue({ id: 't1', assignedTo: 'agent-1' });
      const result = await controller.assign('t1', 'agent-1', ADMIN);
      expect(mockSvc.assign).toHaveBeenCalledWith('t1', 'agent-1', ADMIN);
      expect(result).toEqual({ success: true, data: { id: 't1', assignedTo: 'agent-1' } });
    });
  });

  describe('resolve', () => {
    it('resolve o ticket com as notas informadas', async () => {
      mockSvc.resolve.mockResolvedValue({ id: 't1', status: TicketStatus.RESOLVIDO });
      const result = await controller.resolve('t1', 'corrigido', ADMIN);
      expect(mockSvc.resolve).toHaveBeenCalledWith('t1', 'corrigido', ADMIN);
      expect(result).toEqual({ success: true, message: 'Ticket resolvido', data: { id: 't1', status: TicketStatus.RESOLVIDO } });
    });
  });

  describe('close', () => {
    it('fecha o ticket', async () => {
      mockSvc.close.mockResolvedValue({ id: 't1', status: TicketStatus.FECHADO });
      const result = await controller.close('t1', ADMIN);
      expect(mockSvc.close).toHaveBeenCalledWith('t1', ADMIN);
      expect(result).toEqual({ success: true, message: 'Ticket fechado', data: { id: 't1', status: TicketStatus.FECHADO } });
    });
  });

  describe('reopen', () => {
    it('reabre o ticket', async () => {
      mockSvc.reopen.mockResolvedValue({ id: 't1', status: TicketStatus.ABERTO });
      const result = await controller.reopen('t1', ADMIN);
      expect(mockSvc.reopen).toHaveBeenCalledWith('t1', ADMIN);
      expect(result).toEqual({ success: true, message: 'Ticket reaberto', data: { id: 't1', status: TicketStatus.ABERTO } });
    });
  });

  describe('rate', () => {
    it('avalia o atendimento com nota e comentário', async () => {
      mockSvc.rate.mockResolvedValue({ id: 't1', rating: 5 });
      const result = await controller.rate('t1', 5, 'ótimo atendimento', ADMIN);
      expect(mockSvc.rate).toHaveBeenCalledWith('t1', 5, 'ótimo atendimento', ADMIN);
      expect(result).toEqual({ success: true, message: 'Avaliação registrada', data: { id: 't1', rating: 5 } });
    });
  });

  describe('updateIncidentStage', () => {
    it('atualiza a etapa do incidente', async () => {
      mockSvc.updateIncidentStage.mockResolvedValue({ id: 't1', stage: IncidentStage.INVESTIGANDO });
      const result = await controller.updateIncidentStage('t1', IncidentStage.INVESTIGANDO, ADMIN);
      expect(mockSvc.updateIncidentStage).toHaveBeenCalledWith('t1', IncidentStage.INVESTIGANDO, ADMIN);
      expect(result).toEqual({ success: true, message: 'Etapa atualizada', data: { id: 't1', stage: IncidentStage.INVESTIGANDO } });
    });
  });
});
