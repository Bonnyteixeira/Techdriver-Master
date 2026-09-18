import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { MessagingService, Requester } from './messaging.service';
import { Conversation, ConversationType, GroupPermissionMode } from './entities/conversation.entity';
import { ConversationMember, MemberRole } from './entities/conversation-member.entity';
import { Message, MessageType } from './entities/message.entity';
import { ConfiguracaoCentralComunicacao } from './entities/configuracao-central-comunicacao.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MetricsService } from '../observability/metrics.service';
import { StorageService } from '../storage/storage.service';
import { Role } from '../roles/roles.enum';
import * as chatAttachment from '../common/validators/safe-chat-attachment.util';

jest.mock('../common/validators/safe-chat-attachment.util');
const mockValidateChatAttachment = chatAttachment.validateChatAttachment as jest.Mock;

function makeQB(rows: any[] = [], raw: any[] = []) {
  const qb: any = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
    getRawMany: jest.fn().mockResolvedValue(raw),
    getCount: jest.fn().mockResolvedValue(rows.length),
  };
  return qb;
}

describe('MessagingService', () => {
  let service: MessagingService;
  let convRepo: any;
  let memberRepo: any;
  let msgRepo: any;
  let configRepo: any;
  let auditLogs: any;
  let metrics: any;
  let storage: any;

  const franquiaA: Requester = { sub: 'op-A', role: Role.TENANT_ADMIN, tenantId: 'tenant-A', ip: '10.0.0.1' };
  const matriz: Requester = { sub: 'master-1', role: Role.MASTER_ADMIN, tenantId: null };

  beforeEach(async () => {
    convRepo = {
      create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 'conv-1', createdAt: new Date(), ...x })),
      find: jest.fn().mockResolvedValue([]), findOne: jest.fn(), update: jest.fn(),
      createQueryBuilder: jest.fn(() => makeQB()),
      manager: { query: jest.fn().mockResolvedValue([]) },
    };
    memberRepo = {
      create: jest.fn((x) => x), save: jest.fn(async (x) => x), find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(), update: jest.fn(), delete: jest.fn(),
    };
    msgRepo = {
      create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 'msg-1', createdAt: new Date(), ...x })),
      find: jest.fn().mockResolvedValue([]), findOne: jest.fn(), findAndCount: jest.fn().mockResolvedValue([[], 0]),
      update: jest.fn(), count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(() => makeQB()),
    };
    configRepo = {
      create: jest.fn((x) => ({
        permitirEntreFranquias: true, permitirAudios: true, permitirImagens: true, permitirArquivos: true,
        notificacoesTempoReal: true, somNotificacao: true, alertasPrioritarios: true,
        tempoArmazenamentoDias: 365, limiteArquivosPorConversa: 500, limiteUploadMb: 10, ...x,
      })),
      save: jest.fn(async (x) => x), findOne: jest.fn(),
    };
    auditLogs = { log: jest.fn() };
    metrics = {
      recordCentralComunicacaoMensagem: jest.fn(), recordCentralComunicacaoConversaCriada: jest.fn(),
      recordCentralComunicacaoUploadRejeitado: jest.fn(),
    };
    // Default = mesmo comportamento do LocalBase64Provider (padrão real):
    // devolve a própria data: URL, key=null, provider="local" — zero mudança
    // de comportamento pros testes que não mexem com storage.
    storage = {
      upload: jest.fn(async (input: any) => ({ url: input.dataUrl, key: null, provider: 'local' })),
      delete: jest.fn().mockResolvedValue(undefined),
    };

    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        MessagingService,
        { provide: getRepositoryToken(Conversation), useValue: convRepo },
        { provide: getRepositoryToken(ConversationMember), useValue: memberRepo },
        { provide: getRepositoryToken(Message), useValue: msgRepo },
        { provide: getRepositoryToken(ConfiguracaoCentralComunicacao), useValue: configRepo },
        { provide: AuditLogsService, useValue: auditLogs },
        { provide: MetricsService, useValue: metrics },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = mod.get(MessagingService);
    jest.clearAllMocks();
    mockValidateChatAttachment.mockResolvedValue({ valid: true, sizeBytes: 1024 });
  });

  describe('isMember (achado real — base do fix de chat.typing)', () => {
    it('devolve true quando existe vínculo de membro', async () => {
      memberRepo.findOne.mockResolvedValue({ id: 'm1' });
      await expect(service.isMember('conv-1', 'user-1')).resolves.toBe(true);
    });
    it('devolve false quando não existe vínculo', async () => {
      memberRepo.findOne.mockResolvedValue(null);
      await expect(service.isMember('conv-x', 'user-x')).resolves.toBe(false);
    });
  });

  describe('getContacts (achado CRÍTICO — GET /users era Matriz-only e quebrava o módulo)', () => {
    it('exclui DRIVER/PASSENGER/CONTADOR na query e mapeia o shape de Contact', async () => {
      convRepo.manager.query.mockResolvedValue([{ id: 'u1', name: 'Ana', email: 'ana@x.com', role: 'TENANT_ADMIN', tenant_id: 'tenant-A' }]);
      const out = await service.getContacts();
      expect(convRepo.manager.query.mock.calls[0][0]).toContain("NOT IN ('DRIVER', 'PASSENGER', 'CONTADOR')");
      expect(out).toEqual([{ id: 'u1', name: 'Ana', email: 'ana@x.com', role: 'TENANT_ADMIN', tenantId: 'tenant-A' }]);
    });
  });

  describe('configuração — resolverConfiguracao / atualizarConfiguracao', () => {
    it('cria a configuração default na primeira leitura do tenant', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      const cfg = await service.getConfiguracao('tenant-A');
      expect(cfg.permitirEntreFranquias).toBe(true);
      expect(configRepo.save).toHaveBeenCalled();
    });

    it('corrida real: 2 chamadas simultâneas disputam a criação — perdedor reaproveita a linha do vencedor (23505)', async () => {
      configRepo.findOne
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ tenantId: 'tenant-A', permitirImagens: true });
      configRepo.save.mockRejectedValueOnce(Object.assign(new Error('duplicate'), { code: '23505' }));
      const cfg = await service.getConfiguracao('tenant-A');
      expect(cfg.permitirImagens).toBe(true);
    });

    it('propaga erros que não são de duplicidade', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      configRepo.save.mockRejectedValue(new Error('conexão perdida'));
      await expect(service.getConfiguracao('tenant-A')).rejects.toThrow('conexão perdida');
    });

    it('23505 mas a re-consulta ainda não acha a linha vencedora: propaga o erro original', async () => {
      configRepo.findOne.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined);
      const erro = Object.assign(new Error('duplicate'), { code: '23505' });
      configRepo.save.mockRejectedValueOnce(erro);
      await expect(service.getConfiguracao('tenant-A')).rejects.toThrow('duplicate');
    });

    it('atualizarConfiguracao aplica só os campos enviados e audita', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true });
      const out = await service.atualizarConfiguracao('tenant-A', { permitirImagens: false } as any, franquiaA);
      expect(out.permitirImagens).toBe(false);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONFIGURACAO_ALTERADA', tenantId: 'tenant-A' }));
    });
  });

  describe('getMyConversations', () => {
    it('sem nenhuma membership, devolve [] sem consultar conversas', async () => {
      memberRepo.find.mockResolvedValue([]);
      const out = await service.getMyConversations('user-x');
      expect(out).toEqual([]);
      expect(convRepo.find).not.toHaveBeenCalled();
    });

    it('resolve otherMember (nome) pra conversa DIRECT e conta não lidas', async () => {
      memberRepo.find
        .mockResolvedValueOnce([{ conversationId: 'conv-1', lastReadAt: null, role: MemberRole.MEMBER }])
        .mockResolvedValueOnce([{ userId: 'user-1' }, { userId: 'user-2' }]);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', type: ConversationType.DIRECT }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB([{}, {}]));
      convRepo.manager.query.mockResolvedValue([{ id: 'user-2', name: 'Beltrano' }]);

      const out = await service.getMyConversations('user-1');
      expect(out[0]).toMatchObject({ memberCount: 2, otherMember: { id: 'user-2', name: 'Beltrano' } });
    });

    it('conversa GROUP nunca resolve otherMember', async () => {
      memberRepo.find.mockResolvedValueOnce([{ conversationId: 'conv-1', role: MemberRole.ADMIN }]).mockResolvedValueOnce([{ userId: 'user-1' }]);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', type: ConversationType.GROUP }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      const out = await service.getMyConversations('user-1');
      expect(out[0].otherMember).toBeNull();
    });

    it('DIRECT sem o outro membro resolvível (SELECT não acha a linha) → otherMember null', async () => {
      memberRepo.find.mockResolvedValueOnce([{ conversationId: 'conv-1', role: MemberRole.MEMBER }]).mockResolvedValueOnce([{ userId: 'user-1' }, { userId: 'user-2' }]);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', type: ConversationType.DIRECT }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      convRepo.manager.query.mockResolvedValue([]);
      const out = await service.getMyConversations('user-1');
      expect(out[0].otherMember).toBeNull();
    });

    it('com lastReadAt definido, filtra não lidas por created_at > lastReadAt', async () => {
      memberRepo.find.mockResolvedValueOnce([{ conversationId: 'conv-1', lastReadAt: new Date('2026-01-01'), role: MemberRole.MEMBER }]).mockResolvedValueOnce([{ userId: 'user-1' }]);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', type: ConversationType.GROUP }]);
      const qb = makeQB();
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      await service.getMyConversations('user-1');
      expect(qb.andWhere).toHaveBeenCalledWith('m.created_at > :lastRead', { lastRead: new Date('2026-01-01') });
    });

    it('DIRECT sem nenhum outro membro (só o próprio requester) não tenta resolver otherMember', async () => {
      memberRepo.find.mockResolvedValueOnce([{ conversationId: 'conv-1', role: MemberRole.MEMBER }]).mockResolvedValueOnce([{ userId: 'user-1' }]);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', type: ConversationType.DIRECT }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      const out = await service.getMyConversations('user-1');
      expect(convRepo.manager.query).not.toHaveBeenCalled();
      expect(out[0].otherMember).toBeNull();
    });

    it('conversa sem membership correspondente na lista (inconsistência) não quebra o optional chaining', async () => {
      memberRepo.find.mockResolvedValueOnce([{ conversationId: 'conv-OUTRA', role: MemberRole.MEMBER }]).mockResolvedValueOnce([{ userId: 'user-1' }]);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', type: ConversationType.GROUP }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      const out = await service.getMyConversations('user-1');
      expect(out[0].myRole).toBeUndefined();
    });
  });

  describe('updateGroup / addMember / removeMember (governança de admin do grupo)', () => {
    it('updateGroup exige ADMIN do grupo', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.MEMBER });
      await expect(service.updateGroup('conv-1', 'u1', { name: 'X' } as any)).rejects.toThrow(ForbiddenException);
      expect(convRepo.update).not.toHaveBeenCalled();
    });

    it('updateGroup aplica as mudanças quando o requester é ADMIN', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.ADMIN });
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', name: 'Novo Nome' });
      const out = await service.updateGroup('conv-1', 'u1', { name: 'Novo Nome' } as any);
      expect(convRepo.update).toHaveBeenCalledWith('conv-1', { name: 'Novo Nome' });
      expect(out.name).toBe('Novo Nome');
    });

    it('addMember exige ADMIN e rejeita membro duplicado', async () => {
      memberRepo.findOne.mockResolvedValueOnce({ role: MemberRole.ADMIN }).mockResolvedValueOnce({ id: 'ja-membro' });
      await expect(service.addMember('conv-1', 'admin-1', 'u2')).rejects.toThrow(BadRequestException);
    });

    it('addMember adiciona novo membro e registra mensagem de sistema', async () => {
      memberRepo.findOne.mockResolvedValueOnce({ role: MemberRole.ADMIN }).mockResolvedValueOnce(null);
      await service.addMember('conv-1', 'admin-1', 'u2');
      expect(memberRepo.save).toHaveBeenCalledWith(expect.objectContaining({ conversationId: 'conv-1', userId: 'u2' }));
      expect(msgRepo.save).toHaveBeenCalled();
    });

    it('removeMember: sair sozinho não exige checagem de admin', async () => {
      await service.removeMember('conv-1', 'u1', 'u1');
      expect(memberRepo.findOne).not.toHaveBeenCalled();
      expect(memberRepo.delete).toHaveBeenCalledWith({ conversationId: 'conv-1', userId: 'u1' });
    });

    it('removeMember: remover outro membro exige ADMIN', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.MEMBER });
      await expect(service.removeMember('conv-1', 'u1', 'u2')).rejects.toThrow(ForbiddenException);
      expect(memberRepo.delete).not.toHaveBeenCalled();
    });

    it('removeMember: ADMIN remove outro membro com sucesso (mensagem de sistema "removido", não "saiu")', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.ADMIN });
      await service.removeMember('conv-1', 'admin-1', 'u2');
      expect(memberRepo.delete).toHaveBeenCalledWith({ conversationId: 'conv-1', userId: 'u2' });
      expect(msgRepo.save).toHaveBeenCalledWith(expect.objectContaining({ content: 'Membro removido do grupo' }));
    });
  });

  describe('getConversationDetails / getMessages', () => {
    it('getConversationDetails exige membership e devolve conversa + membros', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.MEMBER });
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', name: 'X' });
      memberRepo.find.mockResolvedValue([{ userId: 'u1' }]);
      const out = await service.getConversationDetails('conv-1', 'u1');
      expect(out).toMatchObject({ id: 'conv-1', members: [{ userId: 'u1' }] });
    });

    it('getConversationDetails rejeita quem não é membro', async () => {
      memberRepo.findOne.mockResolvedValue(null);
      await expect(service.getConversationDetails('conv-1', 'intruso')).rejects.toThrow(ForbiddenException);
    });

    it('getConversationDetails de conversa inexistente → NotFoundException', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.MEMBER });
      convRepo.findOne.mockResolvedValue(null);
      await expect(service.getConversationDetails('conv-x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('getMessages exige membership, pagina e marca como lida', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.MEMBER });
      msgRepo.findAndCount.mockResolvedValue([[{ id: 'm1', senderId: 'u2' }], 1]);
      convRepo.manager.query.mockResolvedValue([{ id: 'u2', name: 'Fulano', role: 'MANAGER', tenant_id: 't1' }]);
      const out = await service.getMessages('conv-1', 'u1', 1, 20);
      expect(out.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
      expect(memberRepo.update).toHaveBeenCalledWith({ conversationId: 'conv-1', userId: 'u1' }, expect.objectContaining({ lastReadAt: expect.any(Date) }));
    });

    it('getMessages usa os defaults de paginação (page=1, limit=50) quando omitidos', async () => {
      memberRepo.findOne.mockResolvedValue({ role: MemberRole.MEMBER });
      msgRepo.findAndCount.mockResolvedValue([[], 0]);
      const out = await service.getMessages('conv-1', 'u1');
      expect(out.meta).toEqual({ total: 0, page: 1, limit: 50, totalPages: 0 });
    });
  });

  describe('getOrCreateDirect', () => {
    it('devolve a conversa existente se já houver uma DIRECT entre os dois usuários', async () => {
      convRepo.createQueryBuilder.mockReturnValue({ ...makeQB(), innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue({ id: 'existente' }) });
      const out = await service.getOrCreateDirect('u1', 'u2', franquiaA);
      expect(out).toEqual({ id: 'existente' });
      expect(convRepo.save).not.toHaveBeenCalled();
    });

    it('rejeita conversar consigo mesmo', async () => {
      await expect(service.getOrCreateDirect('u1', 'u1', franquiaA)).rejects.toThrow(BadRequestException);
    });

    it('achado ALTO: bloqueia DM cross-tenant quando permitirEntreFranquias=false (antes só o frontend checava)', async () => {
      convRepo.createQueryBuilder.mockReturnValue({ innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) });
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirEntreFranquias: false });
      convRepo.manager.query.mockResolvedValue([{ tenant_id: 'tenant-B' }]);
      await expect(service.getOrCreateDirect('u1', 'u2-outra-franquia', franquiaA)).rejects.toThrow(ForbiddenException);
      expect(convRepo.save).not.toHaveBeenCalled();
    });

    it('alvo sem tenant_id resolvível (SELECT vazio) não bloqueia — trata como sem tenant', async () => {
      convRepo.createQueryBuilder.mockReturnValue({ innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) });
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirEntreFranquias: false });
      convRepo.manager.query.mockResolvedValue([]);
      await service.getOrCreateDirect('u1', 'u2-fantasma', franquiaA);
      expect(convRepo.save).toHaveBeenCalled();
    });

    it('permite DM dentro do mesmo tenant mesmo com permitirEntreFranquias=false', async () => {
      convRepo.createQueryBuilder.mockReturnValue({ innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) });
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirEntreFranquias: false });
      convRepo.manager.query.mockResolvedValue([{ tenant_id: 'tenant-A' }]);
      await service.getOrCreateDirect('u1', 'u2-mesma-franquia', franquiaA);
      expect(convRepo.save).toHaveBeenCalled();
    });

    it('Matriz nunca é restringida por permitirEntreFranquias (sem config aplicada)', async () => {
      convRepo.createQueryBuilder.mockReturnValue({ innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) });
      await service.getOrCreateDirect('m1', 'u2', matriz);
      expect(configRepo.findOne).not.toHaveBeenCalled();
      expect(convRepo.save).toHaveBeenCalled();
    });

    it('audita CONVERSA_CRIADA e conta a métrica', async () => {
      convRepo.createQueryBuilder.mockReturnValue({ innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) });
      await service.getOrCreateDirect('m1', 'u2', matriz);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONVERSA_CRIADA', metadata: expect.objectContaining({ tipo: 'DIRECT' }) }));
      expect(metrics.recordCentralComunicacaoConversaCriada).toHaveBeenCalledWith('DIRECT');
    });
  });

  describe('createSupportConversation', () => {
    it('cria a conversa SUPPORT, adiciona o requester como membro e conta a métrica', async () => {
      const out = await service.createSupportConversation('u1', 'tenant-A', 'Dúvida financeira');
      expect(out.type).toBe(ConversationType.SUPPORT);
      expect(memberRepo.save).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1' }));
      expect(metrics.recordCentralComunicacaoConversaCriada).toHaveBeenCalledWith('SUPPORT');
    });
  });

  describe('getTotalUnread', () => {
    it('soma não lidas de todas as memberships (com e sem lastReadAt)', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'c1', lastReadAt: new Date() }, { conversationId: 'c2', lastReadAt: null }]);
      msgRepo.createQueryBuilder.mockReturnValueOnce(makeQB([{}, {}])).mockReturnValueOnce(makeQB([{}]));
      const out = await service.getTotalUnread('u1');
      expect(out).toBe(3);
    });
  });

  describe('createGroup', () => {
    it('persiste permissionMode (default TODOS) e audita', async () => {
      const out = await service.createGroup('u1', 'tenant-A', { name: 'Equipe', memberIds: ['u2', 'u3'] } as any, franquiaA);
      expect(out.permissionMode).toBe(GroupPermissionMode.TODOS);
      expect(memberRepo.save).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ userId: 'u1', role: MemberRole.ADMIN })]));
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONVERSA_CRIADA', metadata: expect.objectContaining({ tipo: 'GROUP' }) }));
    });

    it('aceita permissionMode explícito (ADMINS/LEITURA)', async () => {
      const out = await service.createGroup('u1', 'tenant-A', { name: 'Anúncios', memberIds: [], permissionMode: GroupPermissionMode.LEITURA } as any, franquiaA);
      expect(out.permissionMode).toBe(GroupPermissionMode.LEITURA);
    });

    it('Matriz cria grupo de rede (auditoria sem tenantId — undefined, não null)', async () => {
      await service.createGroup('m1', null as any, { name: 'Rede TechDriver', memberIds: [] } as any, matriz);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: undefined }));
    });
  });

  describe('sendMessage — permissão de grupo (achado CRÍTICO — era só overlay em localStorage)', () => {
    beforeEach(() => {
      memberRepo.findOne.mockResolvedValue({ conversationId: 'conv-1', userId: 'op-A', role: MemberRole.MEMBER });
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.GROUP, permissionMode: GroupPermissionMode.TODOS });
    });

    it('bloqueia MEMBER de enviar quando o grupo está em modo LEITURA', async () => {
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.GROUP, permissionMode: GroupPermissionMode.LEITURA });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
      expect(msgRepo.save).not.toHaveBeenCalled();
    });

    it('bloqueia MEMBER de enviar quando o grupo está em modo ADMINS', async () => {
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.GROUP, permissionMode: GroupPermissionMode.ADMINS });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('permite ADMIN do grupo enviar mesmo em modo LEITURA/ADMINS', async () => {
      memberRepo.findOne.mockResolvedValue({ conversationId: 'conv-1', userId: 'op-A', role: MemberRole.ADMIN });
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.GROUP, permissionMode: GroupPermissionMode.LEITURA });
      await service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA);
      expect(msgRepo.save).toHaveBeenCalled();
    });

    it('modo TODOS permite qualquer MEMBER enviar', async () => {
      await service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA);
      expect(msgRepo.save).toHaveBeenCalled();
    });

    it('conversa DIRECT/SUPPORT nunca é restringida por permissionMode (campo só existe em GROUP)', async () => {
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.DIRECT, permissionMode: GroupPermissionMode.LEITURA });
      await service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA);
      expect(msgRepo.save).toHaveBeenCalled();
    });

    it('quem não é membro nunca chega a checar permissionMode', async () => {
      memberRepo.findOne.mockResolvedValue(null);
      await expect(service.sendMessage('conv-1', 'intruso', { content: 'oi' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('conversa inexistente → NotFoundException', async () => {
      convRepo.findOne.mockResolvedValue(null);
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('sendMessage — anexos (achado CRÍTICO — sem validação de conteúdo/config/limite)', () => {
    beforeEach(() => {
      memberRepo.findOne.mockResolvedValue({ conversationId: 'conv-1', userId: 'op-A', role: MemberRole.MEMBER });
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.DIRECT });
    });

    it('bloqueia IMAGE quando permitirImagens=false na config do tenant do remetente', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: false, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'img', type: MessageType.IMAGE, fileUrl: 'data:x', fileName: 'a.png' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
      expect(mockValidateChatAttachment).not.toHaveBeenCalled();
    });

    it('bloqueia FILE (não-áudio) quando permitirArquivos=false', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: false, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'doc', type: MessageType.FILE, fileUrl: 'data:x', fileName: 'a.pdf' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('distingue áudio (.webm) de arquivo — bloqueia por permitirAudios mesmo com permitirArquivos=true', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: false, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'audio', type: MessageType.FILE, fileUrl: 'data:x', fileName: 'audio-123.webm' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('valida o conteúdo real do anexo (magic bytes/antivírus/tamanho) via validateChatAttachment', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 7, limiteArquivosPorConversa: 500 });
      mockValidateChatAttachment.mockResolvedValue({ valid: false, reason: 'Tipo de anexo não reconhecido' });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.FILE, fileUrl: 'data:x', fileName: 'malware.exe' } as any, franquiaA)).rejects.toThrow(BadRequestException);
      expect(mockValidateChatAttachment).toHaveBeenCalledWith('data:x', 'malware.exe', 7 * 1024 * 1024);
    });

    it('Matriz usa o teto padrão de 10MB (sem config de tenant)', async () => {
      await service.sendMessage('conv-1', 'master-1', { content: 'x', type: MessageType.FILE, fileUrl: 'data:x', fileName: 'a.pdf' } as any, matriz);
      expect(mockValidateChatAttachment).toHaveBeenCalledWith('data:x', 'a.pdf', 10 * 1024 * 1024);
    });

    it('bloqueia quando a conversa já atingiu o limite de arquivos configurado', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 2 });
      msgRepo.count.mockResolvedValue(2);
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.FILE, fileUrl: 'data:x', fileName: 'a.pdf' } as any, franquiaA)).rejects.toThrow(BadRequestException);
    });

    it('anexo válido: salva, audita ARQUIVO_ENVIADO e conta a métrica', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.IMAGE, fileUrl: 'data:x', fileName: 'a.png' } as any, franquiaA);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ARQUIVO_ENVIADO' }));
      expect(metrics.recordCentralComunicacaoMensagem).toHaveBeenCalledWith(MessageType.IMAGE);
    });

    it('Gate 8 (Storage Corporativo): entrega o anexo validado ao StorageService com o mimeType extraído da data: URL', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.IMAGE, fileUrl: 'data:image/png;base64,QUJD', fileName: 'a.png' } as any, franquiaA);
      expect(storage.upload).toHaveBeenCalledWith({
        dataUrl: 'data:image/png;base64,QUJD', fileName: 'a.png', mimeType: 'image/png', folder: 'central-comunicacao',
      });
    });

    it('Gate 8: fileUrl sem fileName cai no fallback "arquivo" ao entregar pro StorageService', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.FILE, fileUrl: 'data:application/pdf;base64,QUJD' } as any, franquiaA);
      expect(storage.upload).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'arquivo' }));
    });

    it('Gate 8: fileUrl que não é uma data: URL reconhecível cai no mimeType fallback e ainda assim é enviado ao storage', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.FILE, fileUrl: 'QUJDRA==', fileName: 'a.pdf' } as any, franquiaA);
      expect(storage.upload).toHaveBeenCalledWith(expect.objectContaining({ mimeType: 'application/octet-stream' }));
    });

    it('Gate 8: quando o provider ativo devolve uma URL/key/provider diferentes (ex.: "s3"), a mensagem é salva com esses valores', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: true, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      storage.upload.mockResolvedValueOnce({ url: 'https://cdn.techdriver.app/central-comunicacao/x.png', key: 'central-comunicacao/x.png', provider: 's3' });
      const msg = await service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.IMAGE, fileUrl: 'data:image/png;base64,QUJD', fileName: 'a.png' } as any, franquiaA);
      expect(msgRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        fileUrl: 'https://cdn.techdriver.app/central-comunicacao/x.png', storageProvider: 's3', storageKey: 'central-comunicacao/x.png',
      }));
      expect(msg.fileUrl).toBe('https://cdn.techdriver.app/central-comunicacao/x.png');
    });

    it('mensagem de texto pura não chama o StorageService e grava storageProvider/storageKey null', async () => {
      await service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA);
      expect(storage.upload).not.toHaveBeenCalled();
      expect(msgRepo.create).toHaveBeenCalledWith(expect.objectContaining({ storageProvider: null, storageKey: null }));
    });

    it('mensagem de texto pura audita MENSAGEM_ENVIADA (não ARQUIVO_ENVIADO)', async () => {
      await service.sendMessage('conv-1', 'op-A', { content: 'oi' } as any, franquiaA);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'MENSAGEM_ENVIADA' }));
    });

    it('FILE sem fileName definido (ehAudio calcula sobre string vazia) segue a regra de permitirArquivos', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirImagens: true, permitirArquivos: false, permitirAudios: true, limiteUploadMb: 10, limiteArquivosPorConversa: 500 });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.FILE, fileUrl: 'data:x' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('reason ausente na validação cai no fallback "Anexo inválido."', async () => {
      mockValidateChatAttachment.mockResolvedValue({ valid: false });
      await expect(service.sendMessage('conv-1', 'op-A', { content: 'x', type: MessageType.FILE, fileUrl: 'data:x', fileName: 'a.pdf' } as any, franquiaA)).rejects.toThrow('Anexo inválido.');
    });

    it('preview trunca content acima de 80 caracteres com reticências', async () => {
      const longo = 'x'.repeat(120);
      await service.sendMessage('conv-1', 'op-A', { content: longo } as any, franquiaA);
      expect(convRepo.update).toHaveBeenCalledWith('conv-1', expect.objectContaining({ lastMessagePreview: longo.slice(0, 77) + '…' }));
    });

    it('Matriz enviando mensagem audita com tenantId undefined (não null)', async () => {
      memberRepo.findOne.mockResolvedValue({ conversationId: 'conv-1', userId: 'master-1', role: MemberRole.MEMBER });
      convRepo.findOne.mockResolvedValue({ id: 'conv-1', type: ConversationType.DIRECT });
      await service.sendMessage('conv-1', 'master-1', { content: 'oi' } as any, matriz);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: undefined }));
    });
  });

  describe('editMessage / deleteMessage — auditoria', () => {
    it('editMessage audita MENSAGEM_EDITADA', async () => {
      msgRepo.findOne.mockResolvedValueOnce({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1' }).mockResolvedValueOnce({ id: 'msg-1', content: 'novo' });
      await service.editMessage('msg-1', 'op-A', 'novo', franquiaA);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'MENSAGEM_EDITADA' }));
    });

    it('deleteMessage de mensagem de texto audita MENSAGEM_REMOVIDA', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1', type: MessageType.TEXT });
      await service.deleteMessage('msg-1', 'op-A', franquiaA);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'MENSAGEM_REMOVIDA' }));
    });

    it('deleteMessage de arquivo audita ARQUIVO_REMOVIDO', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1', type: MessageType.IMAGE });
      await service.deleteMessage('msg-1', 'op-A', franquiaA);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ARQUIVO_REMOVIDO' }));
    });

    // Gate 8 (2026-09) — achado ALTO de storage: apagar um anexo só marcava
    // deletedAt e trocava content — o file_url (base64 embutido) continuava
    // gravado pra sempre, um vazamento de disco a cada "excluir". Agora o
    // blob é limpo de fato; a LINHA (auditoria/Histórico) continua existindo.
    it('deleteMessage de IMAGEM/ARQUIVO limpa fileUrl/fileName (libera espaço) além de content/deletedAt', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1', type: MessageType.IMAGE, fileUrl: 'data:image/jpeg;base64,AAAA', fileName: 'foto.jpg' });
      await service.deleteMessage('msg-1', 'op-A', franquiaA);
      expect(msgRepo.update).toHaveBeenCalledWith('msg-1', expect.objectContaining({
        deletedAt: expect.any(Date), content: 'Mensagem apagada', fileUrl: null, fileName: null,
        storageProvider: null, storageKey: null,
      }));
    });

    it('Gate 8: deleteMessage de arquivo em "s3" apaga de verdade o objeto no storage externo', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1', type: MessageType.FILE, fileUrl: 'https://cdn/x.pdf', fileName: 'x.pdf', storageProvider: 's3', storageKey: 'central-comunicacao/x.pdf' });
      await service.deleteMessage('msg-1', 'op-A', franquiaA);
      expect(storage.delete).toHaveBeenCalledWith('s3', 'central-comunicacao/x.pdf');
    });

    it('deleteMessage de mensagem de TEXTO não chama o StorageService', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1', type: MessageType.TEXT });
      await service.deleteMessage('msg-1', 'op-A', franquiaA);
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('deleteMessage de mensagem de TEXTO não mexe em fileUrl/fileName (não existem)', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'op-A', conversationId: 'conv-1', type: MessageType.TEXT });
      await service.deleteMessage('msg-1', 'op-A', franquiaA);
      const chamada = msgRepo.update.mock.calls.find((c: any[]) => c[0] === 'msg-1');
      expect(chamada![1]).not.toHaveProperty('fileUrl');
      expect(chamada![1]).not.toHaveProperty('fileName');
    });

    it('deleteMessage de outro autor → ForbiddenException', async () => {
      msgRepo.findOne.mockResolvedValue({ id: 'msg-1', senderId: 'outro', conversationId: 'conv-1', type: MessageType.TEXT });
      await expect(service.deleteMessage('msg-1', 'op-A', franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('deleteMessage de mensagem inexistente → NotFoundException', async () => {
      msgRepo.findOne.mockResolvedValue(null);
      await expect(service.deleteMessage('msg-x', 'op-A', franquiaA)).rejects.toThrow(NotFoundException);
    });

    it('editMessage de mensagem inexistente/sem permissão → ForbiddenException', async () => {
      msgRepo.findOne.mockResolvedValue(null);
      await expect(service.editMessage('msg-x', 'op-A', 'novo', franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('Matriz editando/apagando audita com tenantId undefined', async () => {
      msgRepo.findOne.mockResolvedValueOnce({ id: 'msg-1', senderId: 'master-1', conversationId: 'conv-1' }).mockResolvedValueOnce({ id: 'msg-1' });
      await service.editMessage('msg-1', 'master-1', 'novo', matriz);
      msgRepo.findOne.mockResolvedValue({ id: 'msg-2', senderId: 'master-1', conversationId: 'conv-1', type: MessageType.TEXT });
      await service.deleteMessage('msg-2', 'master-1', matriz);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'MENSAGEM_EDITADA', tenantId: undefined }));
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'MENSAGEM_REMOVIDA', tenantId: undefined }));
    });
  });

  describe('dashboard (achado ALTO — antes agregava só 25 conversas × 100 msgs no navegador)', () => {
    const reqSemConversa: Requester = { sub: 'user-sem-conversa', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
    const req1: Requester = { sub: 'user-1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A', ip: '10.0.0.1' };

    it('sem nenhuma conversa, devolve indicadores zerados sem consultar o banco', async () => {
      memberRepo.find.mockResolvedValue([]);
      const out = await service.dashboard(reqSemConversa);
      expect(out.indicadores).toEqual({ mensagensHoje: 0, arquivosCompartilhados: 0 });
      expect(msgRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('agrega via SQL real (COUNT), nunca busca+filtra mensagens no processo, e audita DASHBOARD_CONSULTADO', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }, { conversationId: 'conv-2' }]);
      convRepo.manager.query.mockResolvedValue([{ tenant_id: 'tenant-A', total: 3 }]);
      const out = await service.dashboard(req1, '30 Dias');
      expect(out.periodo).toBe('30 Dias');
      expect(out.indicadores).toHaveProperty('mensagensHoje');
      expect(out.porFranquia).toEqual([{ tenantId: 'tenant-A', total: 3 }]);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'DASHBOARD_CONSULTADO', tenantId: 'tenant-A', userId: 'user-1', ip: '10.0.0.1', metadata: { periodo: '30 Dias' } }));
    });

    it('fmtBucket real: formata cada trunc (hour/day/month) a partir de uma linha real da série', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const bucketQb = makeQB([], [{ bucket: '2026-09-10T14:00:00.000Z', total: '2' }]);
      msgRepo.createQueryBuilder.mockReturnValue(bucketQb);
      let out = await service.dashboard(req1, 'Hoje');
      expect(out.serie[0].label).toMatch(/^\d{2}h$/);

      out = await service.dashboard(req1, '90 Dias');
      expect(out.serie[0].label).toMatch(/^\d{2}\/\d{2}$/);

      out = await service.dashboard(req1, '12 Meses');
      expect(out.serie[0].label.length).toBeGreaterThan(0);
    });

    it('porDepartamento e porTipoArquivo mapeiam as linhas agregadas', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([], [{ nome: 'Financeiro', total: '4' }]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      const out = await service.dashboard(req1);
      expect(out.porDepartamento[0]).toEqual({ nome: 'Financeiro', total: 4 });
    });

    it('período desconhecido cai no default de 30 dias sem quebrar', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      const out = await service.dashboard(req1, 'Bogus' as any);
      expect(out.periodo).toBe('Bogus');
    });

    it('sem tenantId no requester (Matriz) não consulta porColaborador', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      const out = await service.dashboard({ sub: 'user-1', role: Role.MASTER_ADMIN, tenantId: null }, '30 Dias');
      expect(out.porColaborador).toEqual([]);
    });

    it('com tenantId no requester (franquia), agrega colaboradores mais ativos do PRÓPRIO tenant', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB());
      convRepo.manager.query.mockResolvedValue([{ nome: 'Ana', total: 9 }]);
      const out = await service.dashboard(req1, '30 Dias');
      expect(out.porColaborador).toEqual([{ nome: 'Ana', total: 9 }]);
      expect(convRepo.manager.query.mock.calls.some((c: any[]) => c[0].includes('u.tenant_id = $3') && c[1][2] === 'tenant-A')).toBe(true);
    });
  });

  describe('buscarMensagens (Histórico/Arquivos — achado ALTO, antes buscava tudo e paginava no navegador)', () => {
    const req1: Requester = { sub: 'user-1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A', ip: '10.0.0.1' };

    it('sem conversas, devolve página vazia sem consultar o banco', async () => {
      memberRepo.find.mockResolvedValue([]);
      const out = await service.buscarMensagens({ sub: 'user-x', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' }, {} as any);
      expect(out).toEqual({ data: [], meta: { total: 0, page: 1, limit: 15, totalPages: 0 } });
    });

    it('filtra por usuário/conversa/tipo/apenasAnexos, pagina no SQL (skip/take) e audita HISTORICO_CONSULTADO', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([{ id: 'msg-1', conversationId: 'conv-1', senderId: 'u1', type: MessageType.IMAGE, createdAt: new Date() }]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      convRepo.find.mockResolvedValue([{ id: 'conv-1', name: 'Grupo X', type: ConversationType.GROUP }]);
      const out = await service.buscarMensagens(req1, { usuarioId: 'u1', conversaId: 'conv-1', apenasAnexos: true, page: 2, limit: 10 } as any);
      expect(qb.andWhere).toHaveBeenCalledWith('m.sender_id = :uid', { uid: 'u1' });
      expect(qb.andWhere).toHaveBeenCalledWith('m.conversation_id = :cid', { cid: 'conv-1' });
      expect(qb.andWhere).toHaveBeenCalledWith("m.type IN ('IMAGE','FILE')");
      expect(qb.skip).toHaveBeenCalledWith(10);
      expect(out.data[0]).toMatchObject({ conversaNome: 'Grupo X', conversaTipo: ConversationType.GROUP });
      expect(out.meta.page).toBe(2);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'HISTORICO_CONSULTADO', tenantId: 'tenant-A', userId: 'user-1', ip: '10.0.0.1' }));
    });

    it('aplica o filtro de período (ex.: "7 Dias") como created_at >= limite', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      await service.buscarMensagens(req1, { periodo: '7 Dias' } as any);
      expect(qb.andWhere).toHaveBeenCalledWith('m.created_at >= :limite', { limite: expect.any(Date) });
    });

    it('periodo="Todos" não aplica filtro de data', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      await service.buscarMensagens(req1, { periodo: 'Todos' } as any);
      expect(qb.andWhere).not.toHaveBeenCalledWith('m.created_at >= :limite', expect.anything());
    });

    it('periodo desconhecido cai no default de 30 dias', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      await service.buscarMensagens(req1, { periodo: 'Bogus' } as any);
      expect(qb.andWhere).toHaveBeenCalledWith('m.created_at >= :limite', { limite: expect.any(Date) });
    });

    it('filtra por tipo (Texto/Imagem/Arquivo/Sistema — filtro da tela Histórico)', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      await service.buscarMensagens(req1, { tipo: MessageType.IMAGE } as any);
      expect(qb.andWhere).toHaveBeenCalledWith('m.type = :tipo', { tipo: MessageType.IMAGE });
    });

    it('mensagem cuja conversa não está na página resolvida → conversaNome/conversaTipo null', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      const qb = makeQB([{ id: 'msg-1', conversationId: 'conv-orfa', senderId: 'u1', type: MessageType.TEXT, createdAt: new Date() }]);
      msgRepo.createQueryBuilder.mockReturnValue(qb);
      convRepo.find.mockResolvedValue([]);
      const out = await service.buscarMensagens(req1, {} as any);
      expect(out.data[0]).toMatchObject({ conversaNome: null, conversaTipo: null });
    });

    it('Matriz (requester sem tenantId) também audita HISTORICO_CONSULTADO, com tenantId undefined', async () => {
      memberRepo.find.mockResolvedValue([{ conversationId: 'conv-1' }]);
      msgRepo.createQueryBuilder.mockReturnValue(makeQB([]));
      await service.buscarMensagens({ sub: 'master-1', role: Role.MASTER_ADMIN, tenantId: null }, {} as any);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'HISTORICO_CONSULTADO', tenantId: undefined, userId: 'master-1' }));
    });
  });
});
