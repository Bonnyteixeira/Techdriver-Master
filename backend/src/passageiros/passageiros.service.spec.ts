import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PassageirosService } from './passageiros.service';
import { Passageiro } from './entities/passageiro.entity';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { TrackingService } from '../tracking/tracking.service';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Rating } from '../ratings/entities/rating.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';

// RN-QA-010: isolamento multi-tenant em passageiros (achado real de auditoria).

const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const tenantB = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined };

// Cadastro pelo painel: conta do app + passageiro na mesma transação.
const mockUserRepo = {
  findOne: jest.fn(),
  create: jest.fn((d) => d),
  save: jest.fn(async (d) => ({ id: 'user-novo', ...d })),
  update: jest.fn(),
  increment: jest.fn(),
};
const mockTxManager: any = { query: jest.fn() };
const mockRepo = {
  findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn(), softDelete: jest.fn(), createQueryBuilder: jest.fn(),
  manager: { transaction: jest.fn(async (cb: (m: unknown) => unknown) => cb(mockTxManager)), query: jest.fn() },
};
mockTxManager.getRepository = (entity: unknown) => (entity === User ? mockUserRepo : mockRepo);
const mockCorridasRepo = { find: jest.fn(), createQueryBuilder: jest.fn() };
const mockRatingsRepo = { count: jest.fn() };
const mockTenantsRepo = { findOne: jest.fn() };
const mockLgpdService = { recordConsent: jest.fn(), createRequest: jest.fn() };
const mockAuditLogsService = { log: jest.fn(), findAll: jest.fn() };
const mockTrackingService = { getDriverPositions: jest.fn() };
const mockUsersService = { update: jest.fn(), findByEmail: jest.fn() };
const mockEmailService = { otpVerificacao: jest.fn() };

describe('PassageirosService — isolamento multi-tenant (RN-QA-010)', () => {
  let service: PassageirosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassageirosService,
        { provide: getRepositoryToken(Passageiro), useValue: mockRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Rating), useValue: mockRatingsRepo },
        { provide: getRepositoryToken(Tenant), useValue: mockTenantsRepo },
        { provide: LgpdService, useValue: mockLgpdService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: TrackingService, useValue: mockTrackingService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<PassageirosService>(PassageirosService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockRepo.softDelete.mockResolvedValue({ affected: 1 });
    mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
    mockUsersService.findByEmail.mockResolvedValue(null);
  });

  it('findOne sem requester não checa tenant (uso interno)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1')).resolves.toBeDefined();
  });

  it('findOne com requester de outro tenant lança ForbiddenException', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('findOne com requester do mesmo tenant funciona', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1', tenantA)).resolves.toBeDefined();
  });

  it('MASTER_ADMIN acessa qualquer tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1', master)).resolves.toBeDefined();
  });

  it('update nega edição de passageiro de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.update('p1', {} as any, tenantB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('block nega bloqueio de passageiro de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.block('p1', 'motivo', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('lança NotFoundException quando o passageiro não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('inexistente', tenantA)).rejects.toThrow(NotFoundException);
  });

  it('suspend nega suspensão de passageiro de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.suspend('p1', 'motivo', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('suspend aplica status INATIVO com o motivo em blockReason', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', status: 'ATIVO' });
    await service.suspend('p1', 'reincidência', tenantA);
    expect(mockRepo.update).toHaveBeenCalledWith('p1', { status: 'INATIVO', blockReason: 'reincidência' });
  });

  // ─── P-10: máquina de estados ────────────────────────────────────────────
  it('P-10: TENANT_ADMIN não desbloqueia passageiro (BLOQUEADO só sai por Matriz)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', status: 'BLOQUEADO' });
    await expect(service.activate('p1', tenantA)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('P-10: MASTER desbloqueia passageiro', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', status: 'BLOQUEADO' });
    await service.activate('p1', master);
    expect(mockRepo.update).toHaveBeenCalledWith('p1', { status: 'ATIVO', blockReason: null });
  });

  it('P-10: transição inválida é rejeitada', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', status: 'ATIVO' });
    // ATIVO só pode ir p/ INATIVO ou BLOQUEADO — "PENDENTE" não é destino válido
    await expect((service as any).transitionStatus('p1', 'PENDENTE', tenantA, null, 'X')).rejects.toThrow();
  });

  // ─── P-01: tenant vem do JWT ─────────────────────────────────────────────
  it('P-01: TENANT_ADMIN ignora dto.tenantId e usa o tenant do JWT', async () => {
    mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
    mockRepo.findOne.mockResolvedValue(null); // email/cpf/phone livres
    mockRepo.create.mockImplementation((d) => d);
    mockRepo.save.mockImplementation(async (d) => ({ id: 'p-novo', ...d }));
    await service.create({ tenantId: 'tenant-OUTRO', name: 'Nova', email: 'n@x.test', cpf: '11144477735' } as any, tenantA);
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
  });

  // Cadastro manual → login do app (mesma regra de Motoristas).
  it('cadastro pelo painel gera conta PASSENGER com senha temporária e troca obrigatória', async () => {
    mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
    mockRepo.findOne.mockResolvedValue(null);
    mockUserRepo.findOne.mockResolvedValue(null);
    mockRepo.create.mockImplementation((d) => d);
    mockRepo.save.mockImplementation(async (d) => ({ id: 'p-novo', ...d }));
    const r = await service.create({ tenantId: 'tenant-A', name: 'Nova', email: 'n@x.test', cpf: '11144477735' } as any, tenantA);
    expect(mockUserRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      email: 'n@x.test', role: Role.PASSENGER, perfisApp: [Role.PASSENGER], tenantId: 'tenant-A', mustChangePassword: true,
    }));
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-novo', origemCadastro: 'PAINEL' }));
    expect(r.acessoApp).toEqual(expect.objectContaining({ login: 'n@x.test', contaExistente: false, emailEnviado: false }));
    expect(r.acessoApp.senhaTemporaria).toHaveLength(12);
  });

  it('gerarAcessoApp cria a conta de passageiro antigo do painel (sem userId)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', email: 'm@x.test', userId: null });
    mockUserRepo.findOne.mockResolvedValue(null);
    const r = await service.gerarAcessoApp('p1', tenantA);
    expect(mockRepo.update).toHaveBeenCalledWith('p1', { userId: 'user-novo' });
    expect(r.senhaTemporaria).toHaveLength(12);
  });

  it('gerarAcessoApp nega passageiro de outra franquia', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', email: 'm@x.test' });
    await expect(service.gerarAcessoApp('p1', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('P-01/P-11: rejeita CPF duplicado no cadastro admin', async () => {
    mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
    mockRepo.findOne
      .mockResolvedValueOnce(null)                       // email
      .mockResolvedValueOnce({ id: 'existe', cpf: '11144477735' }); // cpf
    await expect(service.create({ tenantId: 'tenant-A', name: 'X', email: 'x@x.test', cpf: '111.444.777-35' } as any, tenantA))
      .rejects.toThrow();
  });

  // ─── P-02: whitelist no update ──────────────────────────────────────────
  it('P-02: PATCH ignora tenantId/status do corpo (só campos da whitelist)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', email: 'm@x.test', cpf: '123' });
    await service.update('p1', { tenantId: 'tenant-OUTRO', status: 'BLOQUEADO', name: 'Maria Editada' } as any, tenantA);
    expect(mockRepo.update).toHaveBeenCalledWith('p1', { name: 'Maria Editada' });
  });

  // ─── P-13: soft delete auditado ────────────────────────────────────────
  it('P-13: softDelete audita quem/quando/tenant/ip', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria', email: 'm@x.test' });
    await service.softDelete('p1', { ...tenantA, sub: 'admin-1' } as any, '10.0.0.9');
    expect(mockRepo.softDelete).toHaveBeenCalledWith('p1');
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'EXCLUSAO', userId: 'admin-1', ip: '10.0.0.9' }));
  });

  it('listActivities: recursos de passageiro, pagamento descrito sem dado sensível, motivo separado', async () => {
    mockRepo.manager.query.mockReset();
    mockRepo.manager.query
      .mockResolvedValueOnce([
        { id: 'log-1', action: 'PAYMENT_METHOD_CARD_TOKENIZED', resource_id: 'p1', tenant_id: 'tenant-A', user_id: 'u-maria', created_at: new Date('2026-01-01'),
          metadata: { id: 'c1', brand: 'visa', last4: '4242', gateway: 'stripe' }, alvo_nome: 'Maria', alvo_foto: null, alvo_user_id: 'u-maria', alvo_excluido: false },
        { id: 'log-2', action: 'PASSENGER_BLOCKED', resource_id: 'p1', tenant_id: 'tenant-A', user_id: 'admin-1', created_at: new Date('2026-01-01'),
          metadata: { descricao: 'Maria: ATIVO → BLOQUEADO', motivo: 'Fraude' }, alvo_nome: 'Maria', alvo_foto: null, alvo_user_id: 'u-maria', alvo_excluido: false },
      ])
      .mockResolvedValueOnce([{ total: 2 }])
      .mockResolvedValueOnce([{ action: 'PAYMENT_METHOD_CARD_TOKENIZED', total: 1 }, { action: 'PASSENGER_BLOCKED', total: 1 }]);

    const result = await service.listActivities('tenant-A', {});

    const [sql, params] = mockRepo.manager.query.mock.calls[0];
    expect(sql).toContain(`log.resource IN ('passageiro', 'passageiros', 'passenger_payment_method')`);
    expect(sql).toContain('LEFT JOIN passageiros a');
    expect(params).toContain('tenant-A');
    expect(result.resumo.porGrupo).toEqual({ CADASTRO: 0, DADOS: 0, STATUS: 1, PAGAMENTO: 1, OUTROS: 0 });
    expect(result.data[0]).toEqual(expect.objectContaining({ rotulo: 'Cartão cadastrado', grupo: 'PAGAMENTO', descricao: 'VISA final 4242', ator: expect.objectContaining({ tipo: 'PROPRIO' }) }));
    expect(result.data[1]).toEqual(expect.objectContaining({ rotulo: 'Bloqueio', grupo: 'STATUS', motivo: 'Fraude' }));
  });

  // Remediação Central de Atendimento — auditoria A-C4 (passageiro sintético).
  describe('findOrCreateAvulso', () => {
    beforeEach(() => {
      mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
    });

    it('cria passageiro avulso SEM e-mail sintético, SEM User, SEM consentimento LGPD automático', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockImplementation(async (x: any) => ({ id: 'pax-avulso', ...x }));

      const pax = await service.findOrCreateAvulso(
        { tenantId: 'tenant-A', nome: 'Cliente Balcão', telefone: '(11) 98888-7777' },
        { ...tenantA, sub: 'op-1' } as any,
      );

      const criado = mockRepo.create.mock.calls[0][0];
      expect(criado.email).toBeNull();
      expect(criado.userId).toBeNull();
      expect(criado.avulso).toBe(true);
      expect(criado.origemCadastro).toBe('CENTRAL_ATENDIMENTO');
      expect(criado.phone).toBe('11988887777'); // normalizado
      expect(mockLgpdService.recordConsent).not.toHaveBeenCalled();
      expect(mockUsersService.update).not.toHaveBeenCalled();
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CADASTRO', resource: 'passageiro' }));
      expect(pax.id).toBe('pax-avulso');
    });

    it('dedupe por (tenant_id, phone): mesmo telefone no mesmo tenant REUSA o cadastro', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'pax-existente', tenantId: 'tenant-A', name: 'Cliente Balcão', phone: '11988887777' });
      const pax = await service.findOrCreateAvulso(
        { tenantId: 'tenant-A', nome: 'Cliente Balcão', telefone: '11988887777' },
        tenantA as any,
      );
      expect(pax.id).toBe('pax-existente');
      expect(mockRepo.create).not.toHaveBeenCalled();
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('busca o dedupe SEMPRE escopado por tenant_id + phone (nunca dedupe global)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockImplementation(async (x: any) => ({ id: 'p', ...x }));
      await service.findOrCreateAvulso({ tenantId: 'tenant-A', nome: 'X', telefone: '11999998888' }, tenantA as any);
      expect(mockRepo.findOne).toHaveBeenCalledWith({ where: { tenantId: 'tenant-A', phone: '11999998888' } });
    });

    it('telefone com menos de 10 dígitos → BadRequest', async () => {
      await expect(
        service.findOrCreateAvulso({ tenantId: 'tenant-A', nome: 'X', telefone: '123' }, tenantA as any),
      ).rejects.toThrow(/Telefone/i);
    });

    it('tenant inativo → BadRequest', async () => {
      mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'PENDENTE' });
      await expect(
        service.findOrCreateAvulso({ tenantId: 'tenant-A', nome: 'X', telefone: '11988887777' }, tenantA as any),
      ).rejects.toThrow(/não está ativa/i);
    });

    // Gate de concorrência real (scripts/audit/gate-central-atendimento/concorrencia.ts)
    // achou N linhas duplicadas sob corrida simultânea antes desta trava.
    it('corrida de concorrência (23505 do índice único parcial): reaproveita o vencedor em vez de propagar o erro', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null) // 1ª checagem: não existe ainda
        .mockResolvedValueOnce({ id: 'pax-vencedor', tenantId: 'tenant-A', name: 'Cliente Balcão', phone: '11988887777' }); // reusar() após 23505
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockRejectedValue({ code: '23505' });

      const pax = await service.findOrCreateAvulso(
        { tenantId: 'tenant-A', nome: 'Cliente Balcão', telefone: '11988887777' },
        tenantA as any,
      );
      expect(pax.id).toBe('pax-vencedor');
      expect(mockAuditLogsService.log).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'CADASTRO' }));
    });

    it('erro de save que NÃO é 23505 propaga normalmente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockRejectedValue(new Error('boom'));
      await expect(
        service.findOrCreateAvulso({ tenantId: 'tenant-A', nome: 'X', telefone: '11988887777' }, tenantA as any),
      ).rejects.toThrow('boom');
    });
  });
});
