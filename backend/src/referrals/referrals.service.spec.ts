import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ReferralsService } from './referrals.service';
import { DriverReferral } from './entities/driver-referral.entity';
import { PassengerReferral } from './entities/passenger-referral.entity';
import { TenantReferral, TenantReferralStatus } from './entities/tenant-referral.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { MarketingReferralProgram, ReferralReward, ReferralRule, ReferralType } from '../marketing/entities/referral-program.entity';
import { WalletsService } from '../wallets/wallets.service';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Certificação Final de Evidências (Item 3 — cobertura real): cobre só o
// funil Franquia→Franquia (construído no Gate Enterprise Gold Definitivo) —
// o funil motorista/passageiro já é bem mais antigo e tinha 0% de cobertura
// de qualquer forma; escolha deliberada de priorizar a lógica nova e
// financeiramente sensível (crédito real de carteira) desta rodada.

function makeRepo(extra: Record<string, unknown> = {}) {
  return {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((v: unknown) => v),
    save: jest.fn((v: unknown) => Promise.resolve({ id: 'nova-linha', ...(v as object) })),
    update: jest.fn().mockResolvedValue(undefined),
    ...extra,
  };
}

describe('ReferralsService — Franquia→Franquia (Certificação Final de Evidências)', () => {
  let service: ReferralsService;
  let tenantsRepo: ReturnType<typeof makeRepo>;
  let tenantReferralRepo: ReturnType<typeof makeRepo>;
  let programaRepo: ReturnType<typeof makeRepo>;
  let usersRepo: ReturnType<typeof makeRepo>;
  let walletsService: { creditSettlement: jest.Mock };
  let notificationsService: { create: jest.Mock };
  let auditLogsService: { log: jest.Mock };

  beforeEach(async () => {
    jest.clearAllMocks();
    tenantsRepo = makeRepo();
    tenantReferralRepo = makeRepo();
    programaRepo = makeRepo();
    usersRepo = makeRepo({ find: jest.fn().mockResolvedValue([]) });
    walletsService = { creditSettlement: jest.fn().mockResolvedValue({ id: 'tx-referral-1' }) };
    notificationsService = { create: jest.fn().mockResolvedValue(undefined) };
    auditLogsService = { log: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReferralsService,
        { provide: getRepositoryToken(DriverReferral), useValue: makeRepo() },
        { provide: getRepositoryToken(PassengerReferral), useValue: makeRepo() },
        { provide: getRepositoryToken(TenantReferral), useValue: tenantReferralRepo },
        { provide: getRepositoryToken(Motorista), useValue: makeRepo() },
        { provide: getRepositoryToken(Passageiro), useValue: makeRepo() },
        { provide: getRepositoryToken(Tenant), useValue: tenantsRepo },
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: getRepositoryToken(MarketingReferralProgram), useValue: programaRepo },
        { provide: WalletsService, useValue: walletsService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: AuditLogsService, useValue: auditLogsService },
      ],
    }).compile();

    service = module.get(ReferralsService);
  });

  describe('registrarIndicacaoFranquia', () => {
    it('vincula a franquia indicada ao indicador quando o código é válido', async () => {
      tenantsRepo.findOne.mockResolvedValueOnce({ id: 'tenant-A', referralCode: 'CODIGOX' });

      await service.registrarIndicacaoFranquia('codigox', 'tenant-B');

      expect(tenantsRepo.update).toHaveBeenCalledWith('tenant-B', { referredByTenantId: 'tenant-A' });
      expect(tenantReferralRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        referrerTenantId: 'tenant-A', referredTenantId: 'tenant-B', codeUsed: 'CODIGOX',
      }));
      expect(auditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'REFERRAL_FRANQUIA_CADASTRADA' }));
    });

    it('é silencioso (não lança) quando o código não existe — typo não pode travar o cadastro', async () => {
      tenantsRepo.findOne.mockResolvedValueOnce(null);

      await expect(service.registrarIndicacaoFranquia('CODIGOFALSO', 'tenant-B')).resolves.toBeUndefined();
      expect(tenantReferralRepo.save).not.toHaveBeenCalled();
    });

    it('nunca vincula uma franquia a ela mesma', async () => {
      tenantsRepo.findOne.mockResolvedValueOnce({ id: 'tenant-B', referralCode: 'AUTOCODIGO' });

      await service.registrarIndicacaoFranquia('AUTOCODIGO', 'tenant-B');

      expect(tenantReferralRepo.save).not.toHaveBeenCalled();
    });

    it('sem código informado, não faz nada', async () => {
      await service.registrarIndicacaoFranquia(undefined, 'tenant-B');
      expect(tenantsRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('avaliarIndicacaoFranquiaSeElegivel', () => {
    const referral = { id: 'ref-1', referrerTenantId: 'tenant-A', referredTenantId: 'tenant-B', status: TenantReferralStatus.CADASTRADO };
    const programaFinanceiro = {
      id: 'prog-1', tenantId: 'tenant-A', tipo: ReferralType.FRANQUIA_FRANQUIA, ativo: true,
      recompensaTipo: ReferralReward.BONUS_FINANCEIRO, recompensaValor: 500, regra: ReferralRule.CADASTRO,
    };

    it('credita a carteira do indicador quando a franquia indicada foi ativada', async () => {
      tenantReferralRepo.findOne.mockResolvedValueOnce(referral);
      programaRepo.findOne.mockResolvedValueOnce(programaFinanceiro);
      usersRepo.find.mockResolvedValueOnce([{ id: 'admin-1' }]);

      await service.avaliarIndicacaoFranquiaSeElegivel('tenant-B');

      expect(walletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'tenant-A', amount: 500, referenceId: 'ref-1', type: TransactionType.BONUS,
      }));
      expect(tenantReferralRepo.update).toHaveBeenCalledWith('ref-1', expect.objectContaining({ status: TenantReferralStatus.BONIFICADO }));
      expect(notificationsService.create).toHaveBeenCalledWith('admin-1', 'tenant-A', expect.any(String), expect.any(String), undefined, 'ref-1', 'tenant_referral');
    });

    it('idempotente — nunca credita duas vezes a mesma indicação já bonificada', async () => {
      tenantReferralRepo.findOne.mockResolvedValueOnce({ ...referral, status: TenantReferralStatus.BONIFICADO });

      await service.avaliarIndicacaoFranquiaSeElegivel('tenant-B');

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('sem indicação registrada pra esta franquia, não faz nada', async () => {
      tenantReferralRepo.findOne.mockResolvedValueOnce(null);

      await service.avaliarIndicacaoFranquiaSeElegivel('tenant-sem-indicacao');

      expect(programaRepo.findOne).not.toHaveBeenCalled();
    });

    it('sem programa FRANQUIA_FRANQUIA ativo pro indicador, não credita', async () => {
      tenantReferralRepo.findOne.mockResolvedValueOnce(referral);
      programaRepo.findOne.mockResolvedValueOnce(null);

      await service.avaliarIndicacaoFranquiaSeElegivel('tenant-B');

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('recompensa CUPOM/BENEFICIO não gera crédito monetário automático (decisão de escopo documentada)', async () => {
      tenantReferralRepo.findOne.mockResolvedValueOnce(referral);
      programaRepo.findOne.mockResolvedValueOnce({ ...programaFinanceiro, recompensaTipo: ReferralReward.CUPOM });

      await service.avaliarIndicacaoFranquiaSeElegivel('tenant-B');

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('não credita novamente se o crédito na carteira falhar (creditSettlement devolve null)', async () => {
      tenantReferralRepo.findOne.mockResolvedValueOnce(referral);
      programaRepo.findOne.mockResolvedValueOnce(programaFinanceiro);
      walletsService.creditSettlement.mockResolvedValueOnce(null);

      await service.avaliarIndicacaoFranquiaSeElegivel('tenant-B');

      expect(tenantReferralRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('garantirCodigoTenant', () => {
    it('devolve o código já existente sem gerar um novo', async () => {
      const codigo = await service.garantirCodigoTenant({ id: 'tenant-A', name: 'Franquia X', referralCode: 'JACADASTRADO' } as any);
      expect(codigo).toBe('JACADASTRADO');
      expect(tenantsRepo.update).not.toHaveBeenCalled();
    });

    it('gera e persiste um código novo quando o tenant ainda não tem um', async () => {
      const codigo = await service.garantirCodigoTenant({ id: 'tenant-A', name: 'Franquia Nova', referralCode: null } as any);
      expect(codigo).toBeTruthy();
      expect(tenantsRepo.update).toHaveBeenCalledWith('tenant-A', { referralCode: codigo });
    });
  });

  describe('getResumoFranquia', () => {
    it('resume código, indicações e ganho total só das bonificadas', async () => {
      tenantsRepo.findOne.mockResolvedValueOnce({ id: 'tenant-A', name: 'Franquia A', referralCode: 'CODIGOA' });
      tenantReferralRepo.find.mockResolvedValueOnce([
        { id: 'r1', referredTenantId: 'tenant-B', status: TenantReferralStatus.BONIFICADO, rewardAmount: 500 },
        { id: 'r2', referredTenantId: 'tenant-C', status: TenantReferralStatus.CADASTRADO, rewardAmount: null },
      ]);
      tenantsRepo.find = jest.fn().mockResolvedValue([{ id: 'tenant-B', name: 'Franquia B' }, { id: 'tenant-C', name: 'Franquia C' }]);

      const resumo = await service.getResumoFranquia('tenant-A');

      expect(resumo.codigo).toBe('CODIGOA');
      expect(resumo.totalIndicacoes).toBe(2);
      expect(resumo.bonificadas).toBe(1);
      expect(resumo.ganhoTotal).toBe(500);
    });
  });
});
