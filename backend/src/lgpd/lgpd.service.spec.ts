import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { LgpdService } from './lgpd.service';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest, LgpdRequestType, LgpdRequestStatus } from './entities/lgpd-request.entity';
import { AccountDeletionReason } from './entities/account-deletion-reason.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockConsentRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), find: jest.fn() };
const mockRequestRepo  = { findOne: jest.fn(), find: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn() };
const mockDeletionReasonRepo = { findOne: jest.fn(), createQueryBuilder: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn() };
const mockPassageiroRepo = { findOne: jest.fn() };
const mockDataSource: any = { query: jest.fn(), transaction: jest.fn() };
const mockAuditLogs    = { log: jest.fn() };

const mockQBReq: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(1),
  getMany: jest.fn().mockResolvedValue([{ id: 'req-1', userId: 'user-1', tenantId: 'tenant-A' }]),
};

describe('LgpdService', () => {
  let service: LgpdService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LgpdService,
        { provide: getRepositoryToken(ConsentRecord), useValue: mockConsentRepo },
        { provide: getRepositoryToken(LgpdRequest), useValue: mockRequestRepo },
        { provide: getRepositoryToken(AccountDeletionReason), useValue: mockDeletionReasonRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get<LgpdService>(LgpdService);
    jest.clearAllMocks();
    mockDataSource.query.mockReset();
    mockDataSource.transaction.mockImplementation(async (cb: any) => cb({ query: mockDataSource.query }));
    mockRequestRepo.createQueryBuilder.mockReturnValue(mockQBReq);
    mockQBReq.andWhere.mockReturnThis();
    mockQBReq.orderBy.mockReturnThis();
    mockQBReq.skip.mockReturnThis();
    mockQBReq.take.mockReturnThis();
    mockQBReq.getCount.mockResolvedValue(1);
    mockQBReq.getMany.mockResolvedValue([{ id: 'req-1', userId: 'user-1', tenantId: 'tenant-A' }]);
  });

  describe('recordConsent — RN-LGPD-001', () => {
    it('persiste registro de consentimento com userId, tenantId e versão do termo', async () => {
      const saved = { id: 'consent-1', userId: 'user-1', tenantId: 'tenant-A', termVersion: '1.0', consentedAt: new Date() };
      mockConsentRepo.create.mockReturnValue(saved);
      mockConsentRepo.save.mockResolvedValue(saved);

      const result = await service.recordConsent({ userId: 'user-1', tenantId: 'tenant-A', termVersion: '1.0' });

      expect(result.userId).toBe('user-1');
      expect(result.tenantId).toBe('tenant-A');
      expect(result.termVersion).toBe('1.0');
      expect(mockConsentRepo.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('createRequest — RN-LGPD-003', () => {
    it.each(Object.values(LgpdRequestType))(
      'cria solicitação do tipo %s com status PENDING',
      async (requestType) => {
        const req = { id: 'req-1', userId: 'user-1', requestType, status: 'PENDING' };
        mockRequestRepo.create.mockReturnValue(req);
        mockRequestRepo.save.mockResolvedValue(req);

        const result = await service.createRequest({ userId: 'user-1', tenantId: 'tenant-A', requestType });

        expect(result.requestType).toBe(requestType);
        expect(result.status).toBe('PENDING');
      },
    );
  });

  // GATE FINAL (Zero Ressalvas) — exportUserData/anonymizeUser agora exigem
  // a solicitação inteira (pra checar `status`), não userId/tenantId soltos.
  const reqAprovado = (overrides: Partial<LgpdRequest> = {}): LgpdRequest => ({
    id: 'req-1', userId: 'user-1', tenantId: 'tenant-A', status: LgpdRequestStatus.APROVADO,
    requestType: LgpdRequestType.ACESSO, description: null, protocolo: null, responseNotes: null,
    respondedAt: null, ip: null, createdAt: new Date(), updatedAt: new Date(), ...overrides,
  } as LgpdRequest);

  // Roteador de SQL do mock: simula um titular de AUTOCADASTRO — conta em
  // users ('user-1') e perfil de motorista com id PRÓPRIO ('mot-1', ligado por
  // motoristas.user_id). Era exatamente o caso que a versão anterior errava
  // (casava motoristas.id = users.id e nunca achava o perfil).
  const rotearTitular = (opts: { falharEm?: RegExp } = {}) => {
    mockDataSource.query.mockImplementation(async (sql: string) => {
      if (opts.falharEm && opts.falharEm.test(sql)) throw new Error('relation does not exist');
      if (/^SELECT id FROM users/.test(sql)) return [{ id: 'user-1' }];
      if (/^SELECT id FROM motoristas/.test(sql)) return [{ id: 'mot-1' }];
      if (/^SELECT id FROM (passageiros|hr_employees)/.test(sql)) return [];
      if (/^SELECT tenant_id FROM users/.test(sql)) return [{ tenant_id: 'tenant-A' }];
      if (/^(UPDATE|DELETE)/.test(sql)) return [[], 1];
      return [{ campo: 'valor' }];
    });
  };
  const sqls = (): string[] => mockDataSource.query.mock.calls.map((c: unknown[]) => c[0] as string);
  const chamada = (prefixo: string) => mockDataSource.query.mock.calls.find((c: unknown[]) => (c[0] as string).startsWith(prefixo));

  describe('exportUserData — §Portabilidade (mapa único de dados pessoais)', () => {
    it('resolve o perfil de motorista pelo user_id (autocadastro: motoristas.id ≠ users.id)', async () => {
      rotearTitular();
      const data = await service.exportUserData(reqAprovado());
      expect(sqls().find((q) => q.startsWith('SELECT id FROM motoristas'))).toMatch(/user_id = \$1 OR id = \$1/);
      expect(data.titular.perfisMotorista).toEqual(['mot-1']);
      expect(data.secoes.find((s) => s.tabela === 'motoristas')).toBeDefined();
      expect(chamada('SELECT "id", "tenant_id", "name", "email", "phone", "phone_secondary"')![1]).toEqual([['mot-1']]);
    });

    it('cada seção diz o tratamento na exclusão e a base legal quando retida', async () => {
      rotearTitular();
      const data = await service.exportUserData(reqAprovado());
      expect(data.formato).toBe('techdriver.lgpd.portabilidade/v1');
      for (const s of data.secoes) {
        expect(['ANONIMIZAR', 'EXCLUIR', 'RETER']).toContain(s.tratamentoNaExclusao);
        if (s.tratamentoNaExclusao === 'RETER') expect(s.baseLegalRetencao).toBeTruthy();
      }
    });

    it('falha de SQL PROPAGA — nunca entrega export incompleto como se fosse completo', async () => {
      rotearTitular({ falharEm: /FROM "tracking_locations"/ });
      await expect(service.exportUserData(reqAprovado())).rejects.toThrow(/relation does not exist/);
    });

    it('titular inexistente → NotFound', async () => {
      mockDataSource.query.mockResolvedValue([]);
      await expect(service.exportUserData(reqAprovado())).rejects.toThrow(/Titular não encontrado/);
    });
  });

  describe('anonymizeUser — §Anonimização (mapa único, transação única)', () => {
    it('roda tudo dentro de UMA transação', async () => {
      rotearTitular();
      await service.anonymizeUser(reqAprovado());
      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it('anonimiza o perfil de motorista pelo id do PERFIL (mot-1), não pelo users.id', async () => {
      rotearTitular();
      await service.anonymizeUser(reqAprovado());
      const upd = chamada('UPDATE "motoristas"');
      expect(upd).toBeDefined();
      expect(upd![1][0]).toEqual(['mot-1']);
      expect(upd![0]).toMatch(/"cpf" = NULL/);
      expect(upd![0]).toMatch(/"pix_key" = NULL/);
      expect(upd![0]).toMatch(/"cnh_number" = NULL/);
    });

    it('exclui contatos de emergência e trilha de GPS do motorista', async () => {
      rotearTitular();
      await service.anonymizeUser(reqAprovado());
      expect(sqls()).toContain('DELETE FROM "driver_emergency_contacts" WHERE "motorista_id" = ANY($1::uuid[])');
      expect(sqls()).toContain('DELETE FROM "tracking_locations" WHERE "driver_id" = ANY($1::uuid[])');
    });

    it('revoga a conta: token_version+1, senha inválida, MFA/biometria/refresh zerados', async () => {
      rotearTitular();
      await service.anonymizeUser(reqAprovado());
      const upd = chamada('UPDATE "users"')!;
      expect(upd[0]).toMatch(/"token_version" = token_version \+ 1/);
      expect(upd[0]).toMatch(/"password_hash" = 'ANONIMIZADO'/);
      expect(upd[0]).toMatch(/"mfa_secret" = NULL/);
      expect(upd[0]).toMatch(/"refresh_token" = NULL/);
      expect(upd[1]).toEqual([['user-1'], expect.stringMatching(/^ANONIMIZADO_/)]);
    });

    it('nunca toca audit_logs (trilha imutável — retida por base legal)', async () => {
      rotearTitular();
      await service.anonymizeUser(reqAprovado());
      expect(sqls().some((q) => /(UPDATE|DELETE FROM) "audit_logs"/.test(q))).toBe(false);
    });

    it('audita linhas afetadas por tabela, com o operador como autor', async () => {
      rotearTitular();
      await service.anonymizeUser(reqAprovado(), undefined, 'staff-1');
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'USER_ANONYMIZED', userId: 'staff-1', resourceId: 'user-1',
        metadata: expect.objectContaining({ linhasAfetadas: expect.objectContaining({ 'motoristas.id': 1 }) }),
      }));
    });
  });

  // GATE FINAL (Zero Ressalvas) — ressalva 02: máquina de estados formal.
  describe('máquina de estados — GATE FINAL (Zero Ressalvas, ressalva 02)', () => {
    it('exportUserData recusa (409) quando a solicitação está PENDENTE (ainda não aprovada)', async () => {
      await expect(service.exportUserData(reqAprovado({ status: LgpdRequestStatus.PENDENTE }))).rejects.toThrow(/APROVADA/);
      expect(mockDataSource.query).not.toHaveBeenCalled();
    });

    it('exportUserData recusa (409) quando a solicitação está EM_ANDAMENTO', async () => {
      await expect(service.exportUserData(reqAprovado({ status: LgpdRequestStatus.EM_ANDAMENTO }))).rejects.toThrow(/APROVADA/);
    });

    it('exportUserData recusa (409) reexecução sobre solicitação já CONCLUIDO', async () => {
      await expect(service.exportUserData(reqAprovado({ status: LgpdRequestStatus.CONCLUIDO }))).rejects.toThrow(/APROVADA/);
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LGPD_EXECUCAO_INVALIDA' }));
    });

    it('exportUserData recusa (409) sobre solicitação RECUSADO', async () => {
      await expect(service.exportUserData(reqAprovado({ status: LgpdRequestStatus.RECUSADO }))).rejects.toThrow(/APROVADA/);
    });

    it('anonymizeUser recusa reexecução sobre solicitação já CONCLUIDO — o caso mais crítico (destrutivo)', async () => {
      await expect(service.anonymizeUser(reqAprovado({ status: LgpdRequestStatus.CONCLUIDO }))).rejects.toThrow(/APROVADA/);
      expect(mockDataSource.query).not.toHaveBeenCalled();
    });

    it('anonymizeUser recusa sobre solicitação RECUSADO', async () => {
      await expect(service.anonymizeUser(reqAprovado({ status: LgpdRequestStatus.RECUSADO }))).rejects.toThrow(/APROVADA/);
      expect(mockDataSource.query).not.toHaveBeenCalled();
    });

    it('exportUserData executa normalmente quando a solicitação está APROVADO', async () => {
      rotearTitular();
      await expect(service.exportUserData(reqAprovado())).resolves.toBeDefined();
    });

    describe('updateRequestStatus — transições válidas/inválidas', () => {
      it('PENDENTE → EM_ANDAMENTO: permitido', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.PENDENTE });
        mockRequestRepo.save.mockImplementation((r: any) => r);
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.EM_ANDAMENTO)).resolves.toMatchObject({ status: LgpdRequestStatus.EM_ANDAMENTO });
      });

      it('PENDENTE → APROVADO: bloqueado (precisa passar por EM_ANDAMENTO)', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.PENDENTE });
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.APROVADO)).rejects.toThrow(/não permite/);
        expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LGPD_TRANSICAO_INVALIDA', metadata: expect.objectContaining({ de: LgpdRequestStatus.PENDENTE, para: LgpdRequestStatus.APROVADO }) }));
      });

      it('CONCLUIDO → qualquer coisa: sempre bloqueado (terminal)', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.CONCLUIDO });
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.EM_ANDAMENTO)).rejects.toThrow(/não permite/);
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.PENDENTE)).rejects.toThrow(/não permite/);
      });

      it('RECUSADO → qualquer coisa: sempre bloqueado (terminal)', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.RECUSADO });
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.APROVADO)).rejects.toThrow(/não permite/);
      });

      it('EM_ANDAMENTO → APROVADO: permitido', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.EM_ANDAMENTO });
        mockRequestRepo.save.mockImplementation((r: any) => r);
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.APROVADO)).resolves.toMatchObject({ status: LgpdRequestStatus.APROVADO });
      });

      it('APROVADO → CONCLUIDO: permitido (fluxo normal pós-execução)', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.APROVADO });
        mockRequestRepo.save.mockImplementation((r: any) => r);
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.CONCLUIDO)).resolves.toMatchObject({ status: LgpdRequestStatus.CONCLUIDO });
      });

      it('APROVADO → RECUSADO: permitido (recusa de última hora)', async () => {
        mockRequestRepo.findOne.mockResolvedValue({ id: 'req-1', tenantId: 'tenant-A', status: LgpdRequestStatus.APROVADO });
        mockRequestRepo.save.mockImplementation((r: any) => r);
        await expect(service.updateRequestStatus('req-1', 'staff-1', LgpdRequestStatus.RECUSADO)).resolves.toMatchObject({ status: LgpdRequestStatus.RECUSADO });
      });
    });
  });

  // GATE SECURITY 1.0 (achado crítico): antes desta correção, `req.tenantId`
  // (auto-declarado por quem CRIA a solicitação) era a única checagem — um
  // TENANT_ADMIN podia abrir uma solicitação com `userId` de um titular de
  // OUTRO tenant e `tenantId` do próprio, e então exportar/anonimizar
  // qualquer titular da rede. Estes testes provam que exportUserData/
  // anonymizeUser agora recusam quando o tenant REAL do titular (resolvido
  // via users/motoristas/passageiros) não bate com o do requisitante.
  describe('assertOwnership — GATE SECURITY 1.0 (isolamento cross-tenant em export/anonymize)', () => {
    it('bloqueia exportUserData quando o titular pertence a outro tenant', async () => {
      mockDataSource.query.mockResolvedValueOnce([{ tenant_id: 'tenant-B' }]);
      await expect(
        service.exportUserData(reqAprovado(), { role: 'TENANT_ADMIN', tenantId: 'tenant-A' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('bloqueia anonymizeUser quando o titular pertence a outro tenant (destrutivo — o mais crítico)', async () => {
      mockDataSource.query.mockResolvedValueOnce([{ tenant_id: 'tenant-B' }]);
      await expect(
        service.anonymizeUser(reqAprovado(), { role: 'TENANT_ADMIN', tenantId: 'tenant-A' }),
      ).rejects.toThrow(ForbiddenException);
      // nenhum UPDATE deve ter sido disparado após a checagem falhar
      expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    });

    it('permite quando o titular pertence ao mesmo tenant do requisitante', async () => {
      rotearTitular();
      await expect(
        service.anonymizeUser(reqAprovado(), { role: 'TENANT_ADMIN', tenantId: 'tenant-A' }),
      ).resolves.toBeUndefined();
    });

    it('MASTER_ADMIN (papel de rede) não é travado pela checagem de posse', async () => {
      rotearTitular();
      await expect(
        service.anonymizeUser(reqAprovado(), { role: 'MASTER_ADMIN', tenantId: null }),
      ).resolves.toBeUndefined();
      expect(mockDataSource.query.mock.calls[0][0]).not.toMatch(/SELECT tenant_id FROM users/);
    });

    it('createRequest bloqueia franquia tentando registrar solicitação em nome de titular de outro tenant', async () => {
      mockDataSource.query.mockResolvedValueOnce([{ tenant_id: 'tenant-B' }]);
      await expect(
        service.createRequest(
          { userId: 'user-1', tenantId: 'tenant-A', requestType: LgpdRequestType.ACESSO },
          { role: 'TENANT_ADMIN', tenantId: 'tenant-A' },
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(mockRequestRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findRequests', () => {
    it('retorna solicitações paginadas do tenant', async () => {
      const result = await service.findRequests(undefined, 'tenant-A', 1, 10);
      expect(result.data).toHaveLength(1);
      expect(result.meta).toMatchObject({ total: 1, page: 1 });
    });
  });

  describe('listDeletionReasons — Excluir Conta (app motorista)', () => {
    const mockQBReason: any = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{ id: 'reason-1', nome: 'Não utilizo mais a plataforma' }]),
    };

    it('busca motivos globais + do tenant do motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A' });
      mockPassageiroRepo.findOne.mockResolvedValue(null);
      mockDeletionReasonRepo.createQueryBuilder.mockReturnValue(mockQBReason);

      const result = await service.listDeletionReasons('user-1');

      expect(mockQBReason.where).toHaveBeenCalledWith(expect.stringContaining('tenant_id'), { tenantId: 'tenant-A' });
      expect(result).toHaveLength(1);
    });

    it('cai pro tenant do passageiro quando não há motorista vinculado ao userId', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(null);
      mockPassageiroRepo.findOne.mockResolvedValue({ tenantId: 'tenant-B' });
      mockDeletionReasonRepo.createQueryBuilder.mockReturnValue(mockQBReason);

      await service.listDeletionReasons('user-2');

      expect(mockQBReason.where).toHaveBeenCalledWith(expect.stringContaining('tenant_id'), { tenantId: 'tenant-B' });
    });
  });

  describe('createDeletionRequestSelf — BR-DEL-001..008', () => {
    beforeEach(() => {
      mockMotoristaRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A' });
      mockDeletionReasonRepo.findOne.mockResolvedValue({ id: 'reason-1', nome: 'Não utilizo mais a plataforma', ativo: true });
      mockQBReq.getCount.mockResolvedValue(0);
      mockRequestRepo.create.mockImplementation((v: any) => v);
    });

    it('lança BadRequestException quando o motivo é inválido/inativo', async () => {
      mockRequestRepo.findOne.mockResolvedValue(null);
      mockDeletionReasonRepo.findOne.mockResolvedValue(null);
      await expect(service.createDeletionRequestSelf('user-1', { reasonId: 'ghost' })).rejects.toThrow('Motivo de exclusão inválido.');
    });

    it('gera protocolo EXC-ANO-00001 e salva a solicitação com status PENDENTE', async () => {
      mockRequestRepo.findOne.mockResolvedValue(null);
      const saved = { id: 'req-new', protocolo: `EXC-${new Date().getFullYear()}-00001` };
      mockRequestRepo.save.mockResolvedValue(saved);

      const result = await service.createDeletionRequestSelf('user-1', { reasonId: 'reason-1', comments: 'Não uso mais' });

      expect(mockRequestRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        userId: 'user-1',
        tenantId: 'tenant-A',
        requestType: LgpdRequestType.EXCLUSAO,
        status: LgpdRequestStatus.PENDENTE,
        protocolo: `EXC-${new Date().getFullYear()}-00001`,
        description: 'Não utilizo mais a plataforma — Não uso mais',
      }));
      expect(result).toBe(saved);
    });

    it('idempotente: devolve a solicitação PENDENTE já existente em vez de duplicar', async () => {
      const existing = { id: 'req-existing', protocolo: 'EXC-2026-00001', status: LgpdRequestStatus.PENDENTE };
      mockRequestRepo.findOne.mockResolvedValue(existing);

      const result = await service.createDeletionRequestSelf('user-1', { reasonId: 'reason-1' });

      expect(result).toBe(existing);
      expect(mockRequestRepo.save).not.toHaveBeenCalled();
    });
  });
});
