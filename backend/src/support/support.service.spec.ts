import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SupportService } from './support.service';
import { SupportTicket, TicketStatus, TicketTipo, IncidentStage, LostItemStage, LostItemDriverResponse, LostItemDeliveryMethod } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { ComplaintCategory } from './entities/complaint-category.entity';
import { LostItemCategory } from './entities/lost-item-category.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';

const mockTicketRepo = {
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  count: jest.fn().mockResolvedValue(0),
};

const mockMsgRepo = {
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn(),
};

const mockComplaintCategoryRepo = {
  createQueryBuilder: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockLostItemCategoryRepo = {
  createQueryBuilder: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockMotoristaRepo = { findOne: jest.fn() };
const mockPassageiroRepo = { findOne: jest.fn() };
const mockCorridaRepo = { findOne: jest.fn(), find: jest.fn() };

const mockAuditLogsService = { log: jest.fn() };
const mockNotificationsService = { create: jest.fn(), sendPush: jest.fn() };

describe('SupportService — auditoria (Fase 2 item 6)', () => {
  let service: SupportService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupportService,
        { provide: getRepositoryToken(SupportTicket), useValue: mockTicketRepo },
        { provide: getRepositoryToken(TicketMessage), useValue: mockMsgRepo },
        { provide: getRepositoryToken(ComplaintCategory), useValue: mockComplaintCategoryRepo },
        { provide: getRepositoryToken(LostItemCategory), useValue: mockLostItemCategoryRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridaRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get<SupportService>(SupportService);
    jest.clearAllMocks();
    mockTicketRepo.count.mockResolvedValue(0);
    mockTicketRepo.update.mockResolvedValue({ affected: 1 });
    mockMotoristaRepo.findOne.mockResolvedValue(null);
    const msgQb: any = { where: jest.fn(), andWhere: jest.fn(), orderBy: jest.fn(), getMany: jest.fn().mockResolvedValue([]) };
    Object.values(msgQb).forEach((fn: any) => fn.mockReturnValue(msgQb));
    msgQb.getMany.mockResolvedValue([]);
    mockMsgRepo.createQueryBuilder.mockReturnValue(msgQb);
  });

  it('create() grava SUPPORT_TICKET_ABERTURA', async () => {
    const ticket = { id: 't-1', tenantId: 'tenant-A' };
    mockTicketRepo.create.mockReturnValue(ticket);
    mockTicketRepo.save.mockResolvedValue(ticket);

    await service.create({ subject: 'x', description: 'y' } as any, 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith({
      tenantId: 'tenant-A', userId: 'user-1', action: 'SUPPORT_TICKET_ABERTURA', resource: 'support', resourceId: 't-1',
    });
  });

  it('addMessage() grava SUPPORT_TICKET_MENSAGEM', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
    mockMsgRepo.create.mockReturnValue({ id: 'm-1' });
    mockMsgRepo.save.mockResolvedValue({ id: 'm-1' });

    await service.addMessage('t-1', { message: 'oi' } as any, 'user-1', 'User One');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_MENSAGEM', resourceId: 't-1', userId: 'user-1' }),
    );
  });

  it('assign() grava SUPPORT_TICKET_ATRIBUICAO', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.EM_ATENDIMENTO });

    await service.assign('t-1', 'atendente-1', 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_ATRIBUICAO' }),
    );
  });

  it('resolve() grava SUPPORT_TICKET_RESOLUCAO', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.RESOLVIDO });

    await service.resolve('t-1', 'resolvido', 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_RESOLUCAO' }),
    );
  });

  it('close() grava SUPPORT_TICKET_FECHAMENTO', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.FECHADO });

    await service.close('t-1', 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_FECHAMENTO' }),
    );
  });

  it('reopen() grava SUPPORT_TICKET_REABERTURA', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });

    await service.reopen('t-1', 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_REABERTURA' }),
    );
  });

  it('rate() grava SUPPORT_TICKET_AVALIACAO só quando o ticket está resolvido/fechado', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.RESOLVIDO });

    await service.rate('t-1', 5, 'ótimo', 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_AVALIACAO' }),
    );
  });

  it('rate() rejeita avaliação de ticket ainda aberto, sem gravar auditoria', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });

    await expect(service.rate('t-1', 5, undefined, 'user-1')).rejects.toThrow();
    expect(mockAuditLogsService.log).not.toHaveBeenCalled();
  });

  it('updateIncidentStage() grava SUPPORT_INCIDENTE_<etapa> só para tickets do tipo INCIDENTE', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, status: TicketStatus.EM_ATENDIMENTO });

    await service.updateIncidentStage('t-1', IncidentStage.INVESTIGANDO, 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_INCIDENTE_INVESTIGANDO' }),
    );
  });

  it('updateIncidentStage() rejeita ticket que não é INCIDENTE, sem gravar auditoria', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.CHAMADO });

    await expect(service.updateIncidentStage('t-1', IncidentStage.INVESTIGANDO, 'user-1')).rejects.toThrow();
    expect(mockAuditLogsService.log).not.toHaveBeenCalled();
  });

  describe('Reclamações — App Passageiro (espelho do App Motorista)', () => {
    const passageiro = { id: 'pass-1', tenantId: 'tenant-A', name: 'Maria Passageira' };
    const passengerQb: any = { where: jest.fn(), andWhere: jest.fn(), orderBy: jest.fn(), getMany: jest.fn() };
    Object.values(passengerQb).forEach((fn: any) => fn.mockReturnValue(passengerQb));

    beforeEach(() => {
      mockComplaintCategoryRepo.createQueryBuilder.mockReturnValue(passengerQb);
    });

    it('listComplaintCategoriesForPassenger() rejeita usuário sem passageiro correspondente', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(null);
      await expect(service.listComplaintCategoriesForPassenger('user-x')).rejects.toThrow();
    });

    it('listComplaintCategoriesForPassenger() escopa por rede + próprio tenant do passageiro', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      passengerQb.getMany.mockResolvedValue([{ id: 'cat-1', nome: 'Comportamento' }]);

      const result = await service.listComplaintCategoriesForPassenger('user-1');

      expect(passengerQb.where).toHaveBeenCalledWith('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: 'tenant-A' });
      expect(result).toEqual([{ id: 'cat-1', nome: 'Comportamento' }]);
    });

    it('createComplaintSelfPassageiro() rejeita categoria inválida/inativa', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      mockComplaintCategoryRepo.findOne.mockResolvedValue(null);
      await expect(service.createComplaintSelfPassageiro('user-1', { categoriaId: 'cat-x', assunto: 'a', descricao: 'b' } as any))
        .rejects.toThrow();
    });

    it('createComplaintSelfPassageiro() cria o ticket com relacionadoTipo=PASSAGEIRO e tenantId/relacionadoId resolvidos do passageiro', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', nome: 'Cobrança', ativo: true, ticketCategory: 'FINANCEIRO' });
      const ticket = { id: 't-1', tenantId: 'tenant-A' };
      mockTicketRepo.create.mockReturnValue(ticket);
      mockTicketRepo.save.mockResolvedValue(ticket);

      await service.createComplaintSelfPassageiro('user-1', { categoriaId: 'cat-1', assunto: 'Cobrança indevida', descricao: 'x'.repeat(20) } as any);

      expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A',
        relacionadoTipo: 'PASSAGEIRO',
        relacionadoId: 'pass-1',
      }));
    });

    it('createComplaintSelfPassageiro() com corridaId de outro passageiro é rejeitado', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', nome: 'Cobrança', ativo: true, ticketCategory: 'FINANCEIRO' });
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', passageiroId: 'outro-passageiro' });

      await expect(service.createComplaintSelfPassageiro('user-1', {
        categoriaId: 'cat-1', assunto: 'Cobrança indevida', descricao: 'x'.repeat(20), corridaId: 'ride-1',
      } as any)).rejects.toThrow();
      expect(mockTicketRepo.create).not.toHaveBeenCalled();
    });

    it('createComplaintSelfPassageiro() com corridaId válido marca relacionadoTipo=CORRIDA', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', nome: 'Cobrança', ativo: true, ticketCategory: 'FINANCEIRO' });
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', passageiroId: 'pass-1' });
      const ticket = { id: 't-1', tenantId: 'tenant-A' };
      mockTicketRepo.create.mockReturnValue(ticket);
      mockTicketRepo.save.mockResolvedValue(ticket);

      await service.createComplaintSelfPassageiro('user-1', {
        categoriaId: 'cat-1', assunto: 'Cobrança indevida', descricao: 'x'.repeat(20), corridaId: 'ride-1',
      } as any);

      expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        relacionadoTipo: 'CORRIDA',
        relacionadoId: 'ride-1',
      }));
    });

    it('addMyComplaintMessagePassageiro() bloqueia complemento em reclamação já FECHADA', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', openedBy: 'user-1', status: TicketStatus.FECHADO });
      await expect(service.addMyComplaintMessagePassageiro('user-1', 't-1', { content: 'x' }))
        .rejects.toThrow();
    });
  });

  describe('Objetos Perdidos — App Passageiro (self-service)', () => {
    const passageiro = { id: 'pass-1', tenantId: 'tenant-A', name: 'Maria Passageira' };
    const categoria = { id: 'cat-1', nome: 'Celular', ativo: true };

    beforeEach(() => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
    });

    it('createLostItemSelfPassageiro() rejeita categoria inválida/inativa', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue(null);
      await expect(service.createLostItemSelfPassageiro('user-1', { categoriaId: 'cat-x', corridaId: 'ride-1', descricao: 'x' } as any))
        .rejects.toThrow();
    });

    it('createLostItemSelfPassageiro() rejeita corrida que não pertence ao passageiro autenticado', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue(categoria);
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', passageiroId: 'outro-passageiro' });

      await expect(service.createLostItemSelfPassageiro('user-1', { categoriaId: 'cat-1', corridaId: 'ride-1', descricao: 'x' } as any))
        .rejects.toThrow();
    });

    it('createLostItemSelfPassageiro() rejeita corrida sem motorista associado', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue(categoria);
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', passageiroId: 'pass-1', motoristaId: null });

      await expect(service.createLostItemSelfPassageiro('user-1', { categoriaId: 'cat-1', corridaId: 'ride-1', descricao: 'x' } as any))
        .rejects.toThrow();
    });

    it('createLostItemSelfPassageiro() cria o protocolo e notifica automaticamente o motorista da corrida', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue(categoria);
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', passageiroId: 'pass-1', motoristaId: 'mot-1' });
      const ticket = { id: 't-1', tenantId: 'tenant-A' };
      mockTicketRepo.create.mockReturnValue(ticket);
      mockTicketRepo.save.mockResolvedValue(ticket);
      mockTicketRepo.findOne.mockResolvedValue({ ...ticket, tipo: TicketTipo.OBJETO_PERDIDO });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', userId: 'driver-user-1', name: 'João Motorista' });

      await service.createLostItemSelfPassageiro('user-1', { categoriaId: 'cat-1', corridaId: 'ride-1', descricao: 'x' } as any);

      expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        tipo: TicketTipo.OBJETO_PERDIDO,
        relacionadoTipo: 'CORRIDA',
        relacionadoId: 'ride-1',
      }));
      expect(mockNotificationsService.sendPush).toHaveBeenCalledWith(
        'driver-user-1', 'tenant-A', expect.any(String), expect.any(String), undefined, { type: 'SUPPORT_TICKET', ticketId: 't-1' },
      );
      expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', expect.objectContaining({
        lostItemStage: LostItemStage.MOTORISTA_NOTIFICADO,
        status: TicketStatus.EM_ATENDIMENTO,
      }));
    });

    it('getMyLostItem() nega acesso a protocolo de outro passageiro', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', openedBy: 'outro-user', tipo: TicketTipo.OBJETO_PERDIDO });
      await expect(service.getMyLostItem('user-1', 't-1')).rejects.toThrow();
    });

    it('chooseLostItemDelivery() rejeita quando o objeto ainda não foi localizado', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, lostItemStage: LostItemStage.MOTORISTA_NOTIFICADO });
      await expect(service.chooseLostItemDelivery('user-1', 't-1', LostItemDeliveryMethod.RETIRADA)).rejects.toThrow();
      expect(mockTicketRepo.update).not.toHaveBeenCalledWith('t-1', expect.objectContaining({ lostItemDeliveryMethod: expect.anything() }));
    });

    it('chooseLostItemDelivery() avança para EM_DEVOLUCAO quando o objeto já foi encontrado', async () => {
      mockTicketRepo.findOne
        .mockResolvedValueOnce({ id: 't-1', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, lostItemStage: LostItemStage.OBJETO_ENCONTRADO })
        .mockResolvedValueOnce({ id: 't-1', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, protocolo: 'OP-2026-00001', lostItemStage: LostItemStage.EM_DEVOLUCAO });

      await service.chooseLostItemDelivery('user-1', 't-1', LostItemDeliveryMethod.ENTREGA);

      expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', {
        lostItemDeliveryMethod: LostItemDeliveryMethod.ENTREGA,
        lostItemStage: LostItemStage.EM_DEVOLUCAO,
      });
    });
  });

  describe('Objetos Perdidos — App Motorista (self-service)', () => {
    const motorista = { id: 'mot-1', userId: 'driver-user-1', tenantId: 'tenant-A', name: 'João Motorista' };

    it('listLostItemsForDriver() retorna vazio quando o motorista não tem nenhuma corrida', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(motorista);
      mockCorridaRepo.find.mockResolvedValue([]);

      const result = await service.listLostItemsForDriver('driver-user-1');

      expect(result).toEqual([]);
    });

    it('respondLostItem() nega acesso a protocolo de corrida de outro motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(motorista);
      mockTicketRepo.findOne.mockResolvedValue({
        id: 't-1', tipo: TicketTipo.OBJETO_PERDIDO, relacionadoTipo: 'CORRIDA', relacionadoId: 'ride-1',
      });
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', motoristaId: 'outro-motorista' });

      await expect(service.respondLostItem('driver-user-1', 't-1', LostItemDriverResponse.OBJETO_ENCONTRADO as any))
        .rejects.toThrow();
    });

    it('respondLostItem() rejeita responder um protocolo já respondido', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(motorista);
      mockTicketRepo.findOne.mockResolvedValue({
        id: 't-1', tipo: TicketTipo.OBJETO_PERDIDO, relacionadoTipo: 'CORRIDA', relacionadoId: 'ride-1',
        lostItemDriverResponse: LostItemDriverResponse.OBJETO_ENCONTRADO,
      });
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', motoristaId: 'mot-1' });

      await expect(service.respondLostItem('driver-user-1', 't-1', LostItemDriverResponse.NAO_LOCALIZADO as any))
        .rejects.toThrow();
    });

    it('respondLostItem() com OBJETO_ENCONTRADO avança o protocolo e notifica o passageiro', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(motorista);
      mockTicketRepo.findOne
        .mockResolvedValueOnce({
          id: 't-1', tipo: TicketTipo.OBJETO_PERDIDO, relacionadoTipo: 'CORRIDA', relacionadoId: 'ride-1',
          lostItemDriverResponse: LostItemDriverResponse.PENDENTE,
        })
        .mockResolvedValueOnce({
          id: 't-1', tenantId: 'tenant-A', openedBy: 'passenger-user-1', protocolo: 'OP-2026-00001',
          tipo: TicketTipo.OBJETO_PERDIDO, lostItemDriverResponse: LostItemDriverResponse.OBJETO_ENCONTRADO,
        });
      mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', motoristaId: 'mot-1' });
      mockPassageiroRepo.findOne.mockResolvedValue(null);

      await service.respondLostItem('driver-user-1', 't-1', LostItemDriverResponse.OBJETO_ENCONTRADO as any);

      expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', {
        lostItemDriverResponse: LostItemDriverResponse.OBJETO_ENCONTRADO,
        lostItemStage: LostItemStage.OBJETO_ENCONTRADO,
        status: TicketStatus.EM_ATENDIMENTO,
      });
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SUPPORT_LOST_ITEM_RESPOSTA_MOTORISTA' }),
      );
    });
  });
});
