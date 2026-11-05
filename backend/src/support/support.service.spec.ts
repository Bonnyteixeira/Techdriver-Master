import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SupportService, taxaDevolucaoDaConfiguracao, SETTING_TAXA_DEVOLUCAO } from './support.service';
import { SupportTicket, TicketStatus, TicketTipo, IncidentStage, LostItemStage, LostItemDriverResponse, LostItemDeliveryMethod } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { ComplaintCategory } from './entities/complaint-category.entity';
import { LostItemCategory } from './entities/lost-item-category.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { Role } from '../roles/roles.enum';
import { ScopedRequester } from '../common/utils/tenant-scope.util';

const ADMIN: ScopedRequester = { sub: 'user-1', role: Role.SUPPORT_ADMIN, tenantId: null };
const FRANCHISE_A: ScopedRequester = { sub: 'user-a', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const FRANCHISE_B: ScopedRequester = { sub: 'user-b', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };

const mockTicketRepo = {
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  count: jest.fn().mockResolvedValue(0),
  manager: { query: jest.fn().mockResolvedValue([{ seq: 1 }]) },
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
const mockSettingsService = { findAll: jest.fn().mockResolvedValue({}) };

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
        { provide: SettingsService, useValue: mockSettingsService },
      ],
    }).compile();

    service = module.get<SupportService>(SupportService);
    jest.clearAllMocks();
    mockTicketRepo.count.mockResolvedValue(0);
    mockTicketRepo.update.mockResolvedValue({ affected: 1 });
    mockTicketRepo.manager.query.mockResolvedValue([{ seq: 1 }]);
    mockMotoristaRepo.findOne.mockResolvedValue(null);
    mockSettingsService.findAll.mockResolvedValue({});
    const msgQb: any = { where: jest.fn(), andWhere: jest.fn(), orderBy: jest.fn(), getMany: jest.fn().mockResolvedValue([]) };
    Object.values(msgQb).forEach((fn: any) => fn.mockReturnValue(msgQb));
    msgQb.getMany.mockResolvedValue([]);
    mockMsgRepo.createQueryBuilder.mockReturnValue(msgQb);
  });

  it('create() grava SUPPORT_TICKET_ABERTURA', async () => {
    const ticket = { id: 't-1', tenantId: 'tenant-A' };
    mockTicketRepo.create.mockReturnValue(ticket);
    mockTicketRepo.save.mockResolvedValue(ticket);

    await service.create({ subject: 'x', description: 'y' } as any, 'user-1', 'tenant-A');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith({
      tenantId: 'tenant-A', userId: 'user-1', action: 'SUPPORT_TICKET_ABERTURA', resource: 'support', resourceId: 't-1',
    });
  });

  it('create() nunca confia em tenantId vindo do corpo — sempre usa o 3º argumento (escopo resolvido no controller)', async () => {
    const ticket = { id: 't-1', tenantId: 'tenant-A' };
    mockTicketRepo.create.mockReturnValue(ticket);
    mockTicketRepo.save.mockResolvedValue(ticket);

    await service.create({ subject: 'x', description: 'y', tenantId: 'tenant-FORJADO' } as any, 'user-1', 'tenant-A');

    expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
  });

  it('create() gera o protocolo a partir de SEQUENCE nativa do Postgres, nunca de count()+1 ou de update de linha compartilhada', async () => {
    const ticket = { id: 't-1', tenantId: 'tenant-A' };
    mockTicketRepo.create.mockReturnValue(ticket);
    mockTicketRepo.save.mockResolvedValue(ticket);
    mockTicketRepo.manager.query.mockResolvedValue([{ seq: 42 }]);

    await service.create({ subject: 'x', description: 'y', tipo: TicketTipo.INCIDENTE } as any, 'user-1', 'tenant-A');

    expect(mockTicketRepo.manager.query).toHaveBeenCalledWith(expect.stringContaining("nextval('support_protocol_seq_incidente')"));
    expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({ protocolo: expect.stringContaining('00042') }));
  });

  it('addMessage() grava SUPPORT_TICKET_MENSAGEM', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
    mockMsgRepo.create.mockReturnValue({ id: 'm-1' });
    mockMsgRepo.save.mockResolvedValue({ id: 'm-1' });

    await service.addMessage('t-1', { message: 'oi' } as any, 'user-1', 'User One', ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_MENSAGEM', resourceId: 't-1', userId: 'user-1' }),
    );
  });

  // Gate Definitivo — achado real sob concorrência: centenas de mensagens
  // simultâneas no mesmo ticket disputavam o lock de linha do UPDATE de
  // status, mesmo quando o status já era EM_ATENDIMENTO (nada mudava). Só
  // escreve quando o status de fato precisa mudar.
  it('addMessage() NÃO reescreve o status quando o ticket já está EM_ATENDIMENTO (evita contenção de lock sob concorrência)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.EM_ATENDIMENTO });
    mockMsgRepo.create.mockReturnValue({ id: 'm-1' });
    mockMsgRepo.save.mockResolvedValue({ id: 'm-1' });

    await service.addMessage('t-1', { message: 'oi' } as any, 'user-1', 'User One', ADMIN);

    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  it('addMessage() escreve o status quando ele realmente muda (ex.: ABERTO → EM_ATENDIMENTO)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });
    mockMsgRepo.create.mockReturnValue({ id: 'm-1' });
    mockMsgRepo.save.mockResolvedValue({ id: 'm-1' });

    await service.addMessage('t-1', { message: 'oi' } as any, 'user-1', 'User One', ADMIN);

    expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', { status: TicketStatus.EM_ATENDIMENTO });
  });

  it('addMessage() bloqueia franquia de outro tenant (tenant escape)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
    await expect(service.addMessage('t-1', { message: 'oi' } as any, 'user-b', 'User B', FRANCHISE_B)).rejects.toThrow();
    expect(mockAuditLogsService.log).not.toHaveBeenCalled();
  });

  it('assign() grava SUPPORT_TICKET_ATRIBUICAO', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.EM_ATENDIMENTO });

    await service.assign('t-1', 'atendente-1', ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_ATRIBUICAO' }),
    );
  });

  it('assign() bloqueia franquia atribuindo ticket de outro tenant (tenant escape)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });
    await expect(service.assign('t-1', 'atendente-1', FRANCHISE_B)).rejects.toThrow();
    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  it('assign() permite franquia dona do próprio tenant', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });
    await service.assign('t-1', 'atendente-1', FRANCHISE_A);
    expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', expect.objectContaining({ assignedTo: 'atendente-1' }));
  });

  it('resolve() grava SUPPORT_TICKET_RESOLUCAO', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.RESOLVIDO });

    await service.resolve('t-1', 'resolvido', ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_RESOLUCAO' }),
    );
  });

  it('resolve() bloqueia franquia resolvendo ticket de outro tenant (tenant escape)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });
    await expect(service.resolve('t-1', 'x', FRANCHISE_B)).rejects.toThrow();
    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  it('close() grava SUPPORT_TICKET_FECHAMENTO', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.FECHADO });

    await service.close('t-1', ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_FECHAMENTO' }),
    );
  });

  it('close() bloqueia franquia fechando ticket de outro tenant (tenant escape)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.RESOLVIDO });
    await expect(service.close('t-1', FRANCHISE_B)).rejects.toThrow();
    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  it('reopen() grava SUPPORT_TICKET_REABERTURA', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });

    await service.reopen('t-1', ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_REABERTURA' }),
    );
  });

  it('reopen() bloqueia franquia reabrindo ticket de outro tenant (tenant escape — TENANT_ADMIN tem @Roles nessa rota)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.FECHADO });
    await expect(service.reopen('t-1', FRANCHISE_B)).rejects.toThrow();
    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  it('rate() grava SUPPORT_TICKET_AVALIACAO só quando o ticket está resolvido/fechado', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.RESOLVIDO });

    await service.rate('t-1', 5, 'ótimo', ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_TICKET_AVALIACAO' }),
    );
  });

  it('rate() rejeita avaliação de ticket ainda aberto, sem gravar auditoria', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.ABERTO });

    await expect(service.rate('t-1', 5, undefined, ADMIN)).rejects.toThrow();
    expect(mockAuditLogsService.log).not.toHaveBeenCalled();
  });

  it('rate() bloqueia franquia avaliando ticket de outro tenant (tenant escape)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', status: TicketStatus.RESOLVIDO });
    await expect(service.rate('t-1', 1, 'forjado', FRANCHISE_B)).rejects.toThrow();
    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  it('updateIncidentStage() grava SUPPORT_INCIDENTE_<etapa> só para tickets do tipo INCIDENTE', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, status: TicketStatus.EM_ATENDIMENTO });

    await service.updateIncidentStage('t-1', IncidentStage.INVESTIGANDO, ADMIN);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPORT_INCIDENTE_INVESTIGANDO' }),
    );
  });

  it('updateIncidentStage() rejeita ticket que não é INCIDENTE, sem gravar auditoria', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.CHAMADO });

    await expect(service.updateIncidentStage('t-1', IncidentStage.INVESTIGANDO, ADMIN)).rejects.toThrow();
    expect(mockAuditLogsService.log).not.toHaveBeenCalled();
  });

  it('updateIncidentStage() bloqueia franquia de outro tenant (tenant escape)', async () => {
    mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, status: TicketStatus.EM_ATENDIMENTO });
    await expect(service.updateIncidentStage('t-1', IncidentStage.INVESTIGANDO, FRANCHISE_B)).rejects.toThrow();
    expect(mockTicketRepo.update).not.toHaveBeenCalled();
  });

  describe('updateIncidentStage() — máquina de estados (Auditoria Enterprise Gold)', () => {
    it('bloqueia salto de ABERTO direto para RESOLVIDO', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, incidentStage: IncidentStage.ABERTO });
      await expect(service.updateIncidentStage('t-1', IncidentStage.RESOLVIDO, ADMIN)).rejects.toThrow();
      expect(mockTicketRepo.update).not.toHaveBeenCalled();
    });

    it('bloqueia salto de ABERTO direto para CORRIGINDO (pula INVESTIGANDO)', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, incidentStage: IncidentStage.ABERTO });
      await expect(service.updateIncidentStage('t-1', IncidentStage.CORRIGINDO, ADMIN)).rejects.toThrow();
    });

    it('permite avanço de uma etapa por vez (fluxo normal)', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, incidentStage: IncidentStage.INVESTIGANDO });
      await service.updateIncidentStage('t-1', IncidentStage.CORRIGINDO, ADMIN);
      expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', expect.objectContaining({ incidentStage: IncidentStage.CORRIGINDO }));
    });

    it('permite retroceder uma etapa (problema voltou durante o monitoramento)', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', tipo: TicketTipo.INCIDENTE, incidentStage: IncidentStage.MONITORANDO });
      await service.updateIncidentStage('t-1', IncidentStage.CORRIGINDO, ADMIN);
      expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', expect.objectContaining({ incidentStage: IncidentStage.CORRIGINDO }));
    });
  });

  describe('findOneForRequester() — defesa contra IDOR/tenant escape', () => {
    it('permite papel Matriz acessar ticket de qualquer tenant', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-B' });
      await expect(service.findOneForRequester('t-1', ADMIN)).resolves.toEqual({ id: 't-1', tenantId: 'tenant-B' });
    });

    it('permite franquia acessar ticket do próprio tenant', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
      await expect(service.findOneForRequester('t-1', FRANCHISE_A)).resolves.toEqual({ id: 't-1', tenantId: 'tenant-A' });
    });

    it('bloqueia franquia acessando ticket de outro tenant', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
      await expect(service.findOneForRequester('t-1', FRANCHISE_B)).rejects.toThrow();
    });
  });

  describe('getMessages() — defesa contra tenant escape', () => {
    it('bloqueia franquia lendo mensagens de ticket de outro tenant', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
      await expect(service.getMessages('t-1', false, FRANCHISE_B)).rejects.toThrow();
    });

    it('sem requester (uso interno self-service), não aplica checagem de tenant', async () => {
      mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A' });
      await expect(service.getMessages('t-1', false)).resolves.toEqual([]);
    });
  });

  describe('categorias de reclamação/objeto perdido — defesa contra tenant escape', () => {
    it('updateComplaintCategory() bloqueia franquia editando categoria de outro tenant', async () => {
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', tenantId: 'tenant-A' });
      await expect(service.updateComplaintCategory('cat-1', { nome: 'x' }, FRANCHISE_B)).rejects.toThrow();
      expect(mockComplaintCategoryRepo.update).not.toHaveBeenCalled();
    });

    it('updateComplaintCategory() bloqueia franquia editando categoria GLOBAL (rede inteira)', async () => {
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', tenantId: null });
      await expect(service.updateComplaintCategory('cat-1', { nome: 'x' }, FRANCHISE_A)).rejects.toThrow();
      expect(mockComplaintCategoryRepo.update).not.toHaveBeenCalled();
    });

    it('removeComplaintCategory() bloqueia franquia removendo categoria de outro tenant', async () => {
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', tenantId: 'tenant-A' });
      await expect(service.removeComplaintCategory('cat-1', FRANCHISE_B)).rejects.toThrow();
      expect(mockComplaintCategoryRepo.delete).not.toHaveBeenCalled();
    });

    it('updateLostItemCategory() bloqueia franquia editando categoria de outro tenant', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', tenantId: 'tenant-A' });
      await expect(service.updateLostItemCategory('cat-1', { nome: 'x' }, FRANCHISE_B)).rejects.toThrow();
      expect(mockLostItemCategoryRepo.update).not.toHaveBeenCalled();
    });

    it('removeLostItemCategory() bloqueia franquia removendo categoria GLOBAL', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', tenantId: null });
      await expect(service.removeLostItemCategory('cat-1', FRANCHISE_A)).rejects.toThrow();
      expect(mockLostItemCategoryRepo.delete).not.toHaveBeenCalled();
    });

    it('listComplaintCategoriesAdmin() com escopo de franquia filtra globais + próprio tenant', async () => {
      const qb: any = { where: jest.fn(), orderBy: jest.fn(), getMany: jest.fn().mockResolvedValue([]) };
      qb.where.mockReturnValue(qb);
      qb.orderBy.mockReturnValue(qb);
      mockComplaintCategoryRepo.createQueryBuilder.mockReturnValue(qb);

      await service.listComplaintCategoriesAdmin('tenant-A');

      expect(qb.where).toHaveBeenCalledWith('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: 'tenant-A' });
    });

    it('listComplaintCategoriesAdmin() com escopo null (Matriz sem filtro) não restringe a query', async () => {
      const qb: any = { where: jest.fn(), orderBy: jest.fn(), getMany: jest.fn().mockResolvedValue([]) };
      qb.where.mockReturnValue(qb);
      qb.orderBy.mockReturnValue(qb);
      mockComplaintCategoryRepo.createQueryBuilder.mockReturnValue(qb);

      await service.listComplaintCategoriesAdmin(null);

      expect(qb.where).not.toHaveBeenCalled();
    });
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

    // T-01 — id de categoria de OUTRA franquia era aceito (busca só por id).
    it('T-01: createComplaintSelfPassageiro() recusa categoria de outro tenant', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-b', nome: 'X', ativo: true, ticketCategory: 'OUTROS', tenantId: 'tenant-B' });
      await expect(service.createComplaintSelfPassageiro('user-1', { categoriaId: 'cat-b', assunto: 'a', descricao: 'b'.repeat(20) } as any))
        .rejects.toThrow('Categoria de reclamação inválida.');
      expect(mockTicketRepo.save).not.toHaveBeenCalled();
    });

    it('T-01: categoria global (tenant NULL) continua aceita', async () => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-g', nome: 'Geral', ativo: true, ticketCategory: 'OUTROS', tenantId: null });
      mockTicketRepo.create.mockReturnValue({ id: 't-9' });
      mockTicketRepo.save.mockResolvedValue({ id: 't-9' });
      await expect(service.createComplaintSelfPassageiro('user-1', { categoriaId: 'cat-g', assunto: 'a', descricao: 'b'.repeat(20) } as any)).resolves.toBeDefined();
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

    // F7-08 / TELA-38 — o corridaId do motorista era ignorado.
    describe('F7-08 — reclamação do motorista ligada à corrida', () => {
      const motorista = { id: 'mot-1', userId: 'user-mot', tenantId: 'tenant-A', name: 'Carlos' };
      beforeEach(() => {
        mockMotoristaRepo.findOne.mockResolvedValue(motorista);
        mockComplaintCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', nome: 'Passageiro', ativo: true, ticketCategory: 'OPERACIONAL', tenantId: null });
        const ticket = { id: 't-1', tenantId: 'tenant-A' };
        mockTicketRepo.create.mockReturnValue(ticket);
        mockTicketRepo.save.mockResolvedValue(ticket);
      });

      it('corrida do próprio motorista marca relacionadoTipo=CORRIDA', async () => {
        mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', motoristaId: 'mot-1' });
        await service.createComplaintSelf('user-mot', { categoriaId: 'cat-1', assunto: 'Passageiro sujou', descricao: 'x'.repeat(20), corridaId: 'ride-1' } as any);
        expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({ relacionadoTipo: 'CORRIDA', relacionadoId: 'ride-1', tenantId: 'tenant-A' }));
      });

      it('corrida de outro motorista é recusada', async () => {
        mockCorridaRepo.findOne.mockResolvedValue({ id: 'ride-1', motoristaId: 'mot-2' });
        await expect(service.createComplaintSelf('user-mot', { categoriaId: 'cat-1', assunto: 'a', descricao: 'x'.repeat(20), corridaId: 'ride-1' } as any))
          .rejects.toThrow('Corrida inválida — não pertence ao motorista autenticado.');
        expect(mockTicketRepo.create).not.toHaveBeenCalled();
      });

      it('sem corridaId continua relacionado ao motorista', async () => {
        await service.createComplaintSelf('user-mot', { categoriaId: 'cat-1', assunto: 'a', descricao: 'x'.repeat(20) } as any);
        expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({ relacionadoTipo: 'MOTORISTA', relacionadoId: 'mot-1' }));
      });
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

    it('T-01: createLostItemSelfPassageiro() recusa categoria de objeto de outro tenant', async () => {
      mockLostItemCategoryRepo.findOne.mockResolvedValue({ ...categoria, tenantId: 'tenant-B' });
      await expect(service.createLostItemSelfPassageiro('user-1', { categoriaId: 'cat-b', corridaId: 'ride-1', descricao: 'x' } as any))
        .rejects.toThrow('Categoria de objeto inválida.');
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
        lostItemDeliveryFeeCents: null,
      });
    });

    describe('F7-09 — taxa de devolução e consulta paginada', () => {
      it('ENTREGA grava no ticket a taxa da configuração do tenant (nunca do app) e avisa o passageiro', async () => {
        mockSettingsService.findAll.mockResolvedValue({ [SETTING_TAXA_DEVOLUCAO]: '1500' });
        mockTicketRepo.findOne
          .mockResolvedValueOnce({ id: 't-1', tenantId: 'tenant-A', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, lostItemStage: LostItemStage.OBJETO_ENCONTRADO })
          .mockResolvedValueOnce({ id: 't-1', tenantId: 'tenant-A', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, protocolo: 'OP-2026-00001' });

        await service.chooseLostItemDelivery('user-1', 't-1', LostItemDeliveryMethod.ENTREGA);

        expect(mockSettingsService.findAll).toHaveBeenCalledWith('tenant-A');
        expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', expect.objectContaining({ lostItemDeliveryFeeCents: 1500 }));
        expect(mockNotificationsService.create).toHaveBeenCalledWith(
          'user-1', 'tenant-A', 'Devolução agendada', expect.stringContaining('R$ 15,00'), undefined, 't-1', 'support_ticket',
        );
      });

      it('RETIRADA não tem taxa, mesmo com taxa configurada', async () => {
        mockSettingsService.findAll.mockResolvedValue({ [SETTING_TAXA_DEVOLUCAO]: '1500' });
        mockTicketRepo.findOne
          .mockResolvedValueOnce({ id: 't-1', tenantId: 'tenant-A', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, lostItemStage: LostItemStage.OBJETO_ENCONTRADO })
          .mockResolvedValueOnce({ id: 't-1', tenantId: 'tenant-A', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO, protocolo: 'OP-2026-00001' });

        await service.chooseLostItemDelivery('user-1', 't-1', LostItemDeliveryMethod.RETIRADA);

        expect(mockTicketRepo.update).toHaveBeenCalledWith('t-1', expect.objectContaining({ lostItemDeliveryFeeCents: null }));
      });

      it('getMyLostItem() devolve a cotação da taxa antes da escolha', async () => {
        mockSettingsService.findAll.mockResolvedValue({ [SETTING_TAXA_DEVOLUCAO]: '990' });
        mockTicketRepo.findOne.mockResolvedValue({ id: 't-1', tenantId: 'tenant-A', openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO });

        const r = await service.getMyLostItem('user-1', 't-1');

        expect(r.taxaEntregaCents).toBe(990);
      });

      it('configuração inválida (texto, negativa, decimal ou acima do teto) vale como sem taxa', () => {
        expect(taxaDevolucaoDaConfiguracao(undefined)).toBe(0);
        expect(taxaDevolucaoDaConfiguracao('abc')).toBe(0);
        expect(taxaDevolucaoDaConfiguracao('-100')).toBe(0);
        expect(taxaDevolucaoDaConfiguracao('10.5')).toBe(0);
        expect(taxaDevolucaoDaConfiguracao('50001')).toBe(0);
        expect(taxaDevolucaoDaConfiguracao(' 2500 ')).toBe(2500);
      });

      it('listMyLostItems() pagina no banco (skip/take) e devolve o total', async () => {
        (mockTicketRepo as any).findAndCount = jest.fn().mockResolvedValue([[{ id: 't-3' }], 41]);

        const r = await service.listMyLostItems('user-1', 3, 20);

        expect((mockTicketRepo as any).findAndCount).toHaveBeenCalledWith(expect.objectContaining({
          where: { openedBy: 'user-1', tipo: TicketTipo.OBJETO_PERDIDO }, skip: 40, take: 20,
        }));
        expect(r).toEqual({ items: [{ id: 't-3' }], total: 41, page: 3, limit: 20 });
      });

      it('listMyLostItems() aplica o teto de 50 itens por página', async () => {
        (mockTicketRepo as any).findAndCount = jest.fn().mockResolvedValue([[], 0]);
        const r = await service.listMyLostItems('user-1', 1, 10_000);
        expect(r.limit).toBe(50);
        expect((mockTicketRepo as any).findAndCount).toHaveBeenCalledWith(expect.objectContaining({ take: 50, skip: 0 }));
      });
    });
  });

  describe('COMP-F8-01 — chat com o suporte (central de ajuda)', () => {
    const passageiro = { id: 'pass-1', tenantId: 'tenant-A', name: 'Maria Passageira' };
    let chatQb: any;

    beforeEach(() => {
      mockPassageiroRepo.findOne.mockResolvedValue(passageiro);
      chatQb = {};
      ['where', 'andWhere', 'orderBy'].forEach((m) => { chatQb[m] = jest.fn().mockReturnValue(chatQb); });
      chatQb.getOne = jest.fn().mockResolvedValue(null);
      (mockTicketRepo as any).createQueryBuilder = jest.fn().mockReturnValue(chatQb);
      mockMsgRepo.create.mockImplementation((v: any) => v);
      mockMsgRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'msg-1', ...v }));
    });

    it('sem conversa aberta: devolve ticket null e nenhuma mensagem; busca só o chat do próprio usuário, não encerrado', async () => {
      const r = await service.getChatSuporte('user-1', 'PASSAGEIRO');
      expect(r).toEqual({ ticket: null, messages: [] });
      expect(chatQb.where).toHaveBeenCalledWith('t.opened_by = :userId', { userId: 'user-1' });
      expect(chatQb.andWhere).toHaveBeenCalledWith('t.subcategoria = :sub', { sub: 'Chat do app' });
      expect(chatQb.andWhere).toHaveBeenCalledWith('t.status NOT IN (:...encerrados)', { encerrados: [TicketStatus.RESOLVIDO, TicketStatus.FECHADO] });
    });

    it('primeira mensagem abre a conversa (SOLICITACAO no tenant do JWT, ligada ao passageiro) e grava a mensagem', async () => {
      const ticket = { id: 't-chat', tenantId: 'tenant-A', openedBy: 'user-1', status: TicketStatus.ABERTO, subcategoria: 'Chat do app' };
      mockTicketRepo.create.mockReturnValue(ticket);
      mockTicketRepo.save.mockResolvedValue(ticket);
      mockTicketRepo.findOne.mockResolvedValue(ticket);

      const r = await service.enviarMensagemChat('user-1', 'PASSAGEIRO', { content: '  Olá, preciso de ajuda  ' });

      expect(mockTicketRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A', openedBy: 'user-1', tipo: TicketTipo.SOLICITACAO, subcategoria: 'Chat do app',
        relacionadoTipo: 'PASSAGEIRO', relacionadoId: 'pass-1',
      }));
      expect(mockMsgRepo.create).toHaveBeenCalledWith(expect.objectContaining({ ticketId: 't-chat', authorId: 'user-1', authorName: 'Maria Passageira', content: 'Olá, preciso de ajuda', isInternal: false }));
      expect(r.message.id).toBe('msg-1');
    });

    it('com conversa aberta, a mensagem entra nela (não abre outra)', async () => {
      const aberto = { id: 't-chat', tenantId: 'tenant-A', openedBy: 'user-1', status: TicketStatus.EM_ATENDIMENTO, subcategoria: 'Chat do app' };
      chatQb.getOne.mockResolvedValue(aberto);
      mockTicketRepo.findOne.mockResolvedValue(aberto);

      await service.enviarMensagemChat('user-1', 'PASSAGEIRO', { content: 'mais um detalhe' });

      expect(mockTicketRepo.create).not.toHaveBeenCalled();
      expect(mockMsgRepo.create).toHaveBeenCalledWith(expect.objectContaining({ ticketId: 't-chat' }));
    });

    it('mensagem vazia → 400; usuário que não é do papel → 404', async () => {
      await expect(service.enviarMensagemChat('user-1', 'PASSAGEIRO', { content: '   ' })).rejects.toThrow('Escreva a mensagem.');
      mockMotoristaRepo.findOne.mockResolvedValue(null);
      await expect(service.getChatSuporte('user-1', 'MOTORISTA')).rejects.toThrow('Motorista não encontrado');
    });

    it('resposta da equipe no chat avisa o usuário com o texto da resposta (não como "reclamação")', async () => {
      const aberto = { id: 't-chat', tenantId: 'tenant-A', openedBy: 'user-1', status: TicketStatus.EM_ATENDIMENTO, subcategoria: 'Chat do app', protocolo: 'SO-1' };
      mockTicketRepo.findOne.mockResolvedValue(aberto);

      await service.addMessage('t-chat', { content: 'Já verificamos sua corrida.', isInternal: false } as any, 'agente-1', 'Ana (Suporte)');

      expect(mockNotificationsService.create).toHaveBeenCalledWith(
        'user-1', 'tenant-A', 'O suporte respondeu', 'Ana (Suporte): Já verificamos sua corrida.', undefined, 't-chat', 'support_ticket',
      );
    });
  });

  describe('Objetos Perdidos — App Motorista (self-service)', () => {
    const motorista = { id: 'mot-1', userId: 'driver-user-1', tenantId: 'tenant-A', name: 'João Motorista' };

    it('F7-09: listLostItemsForDriver() pagina com EXISTS escopado ao tenant, sem carregar as corridas do motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(motorista);
      const qb: any = {};
      ['where', 'andWhere', 'orderBy', 'skip', 'take'].forEach((m) => { qb[m] = jest.fn().mockReturnValue(qb); });
      qb.getManyAndCount = jest.fn().mockResolvedValue([[{ id: 't-1' }], 1]);
      (mockTicketRepo as any).createQueryBuilder = jest.fn().mockReturnValue(qb);

      const result = await service.listLostItemsForDriver('driver-user-1', 2, 10);

      expect(mockCorridaRepo.find).not.toHaveBeenCalled();
      expect(qb.andWhere).toHaveBeenCalledWith('t.tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(qb.andWhere).toHaveBeenCalledWith(expect.stringContaining('EXISTS'), { motoristaId: 'mot-1' });
      expect(qb.skip).toHaveBeenCalledWith(10);
      expect(qb.take).toHaveBeenCalledWith(10);
      expect(result).toEqual({ items: [{ id: 't-1' }], total: 1, page: 2, limit: 10 });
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
