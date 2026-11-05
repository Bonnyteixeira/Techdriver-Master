import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ContestacoesService, repartirReembolso, CONTESTACAO_PRAZO_DIAS } from './contestacoes.service';
import { ContestacaoCorrida, ContestacaoMotivo, ContestacaoStatus } from './entities/contestacao-corrida.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

const AGORA = new Date('2026-11-03T12:00:00Z');
const passageiro = { id: 'pass-1', userId: 'user-pass', tenantId: 'tenant-A' };
const corrida = (over: Partial<Corrida> = {}) => ({
  id: 'c0ffee00-0000-0000-0000-000000000001', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'mot-1',
  status: CorridaStatus.FINALIZADA, valorTotal: 40, valorMotorista: 30, comissaoPlataforma: 10,
  finalizadoAt: new Date('2026-11-02T12:00:00Z'), ...over,
}) as unknown as Corrida;
const passReq = { sub: 'user-pass', role: Role.PASSENGER, tenantId: 'tenant-A' };
const franquiaReq = { sub: 'admin-a', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };

describe('P1-09 / RN-068 — contestação de valor', () => {
  const repo = { findOne: jest.fn(), find: jest.fn(), findAndCount: jest.fn(), create: jest.fn((v) => v), save: jest.fn(), update: jest.fn() };
  const corridasRepo = { findOne: jest.fn() };
  const passageirosRepo = { findOne: jest.fn() };
  const walletsService = { lancarContestacao: jest.fn().mockResolvedValue({}) };
  const notificationsService = { notifyWithPush: jest.fn().mockResolvedValue({}) };
  const auditLogsService = { log: jest.fn() };
  let service: ContestacoesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        ContestacoesService,
        { provide: getRepositoryToken(ContestacaoCorrida), useValue: repo },
        { provide: getRepositoryToken(Corrida), useValue: corridasRepo },
        { provide: getRepositoryToken(Passageiro), useValue: passageirosRepo },
        { provide: WalletsService, useValue: walletsService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: AuditLogsService, useValue: auditLogsService },
      ],
    }).compile();
    service = mod.get(ContestacoesService);
    passageirosRepo.findOne.mockResolvedValue(passageiro);
    corridasRepo.findOne.mockResolvedValue(corrida());
    repo.save.mockImplementation((v) => Promise.resolve({ id: 'disp-1', ...v }));
  });

  describe('abrir', () => {
    const input = { motivo: ContestacaoMotivo.ROTA_MAIS_LONGA, descricao: 'O motorista fez um caminho bem maior', valorContestado: 12 };

    it('passageiro dono abre dentro do prazo; valor da corrida vem do servidor', async () => {
      repo.findOne.mockResolvedValue(null);
      const c = await service.abrir('c1', input, passReq, AGORA);
      expect(c).toEqual(expect.objectContaining({ tenantId: 'tenant-A', passageiroId: 'pass-1', valorCorrida: 40, valorContestado: 12, status: ContestacaoStatus.ABERTA }));
    });

    it('corrida de outro passageiro não existe para ele', async () => {
      corridasRepo.findOne.mockResolvedValue(corrida({ passageiroId: 'outro' }));
      await expect(service.abrir('c1', input, passReq, AGORA)).rejects.toThrow(NotFoundException);
    });

    it('só corrida finalizada', async () => {
      corridasRepo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.EM_ANDAMENTO }));
      await expect(service.abrir('c1', input, passReq, AGORA)).rejects.toThrow('Só é possível contestar uma corrida finalizada');
    });

    it(`fora do prazo de ${CONTESTACAO_PRAZO_DIAS} dias é recusada`, async () => {
      corridasRepo.findOne.mockResolvedValue(corrida({ finalizadoAt: new Date('2026-10-20T12:00:00Z') }));
      await expect(service.abrir('c1', input, passReq, AGORA)).rejects.toThrow(/prazo de 7 dias/);
    });

    it('valor contestado acima do valor da corrida é recusado (nunca confia no cliente)', async () => {
      await expect(service.abrir('c1', { ...input, valorContestado: 40.01 }, passReq, AGORA)).rejects.toThrow(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('segunda contestação da mesma corrida: 409 (também na corrida do índice único)', async () => {
      repo.findOne.mockResolvedValue({ id: 'disp-0' });
      await expect(service.abrir('c1', input, passReq, AGORA)).rejects.toThrow(ConflictException);
      repo.findOne.mockResolvedValue(null);
      repo.save.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }));
      await expect(service.abrir('c1', input, passReq, AGORA)).rejects.toThrow(ConflictException);
    });
  });

  describe('repartirReembolso', () => {
    it('proporcional ao que motorista e franquia receberam; soma = reembolso; Matriz fora (D1)', () => {
      expect(repartirReembolso(12, 40, 30)).toEqual({ parteMotorista: 9, parteFranquia: 3 });
      const r = repartirReembolso(10, 33.33, 25);
      expect(+(r.parteMotorista + r.parteFranquia).toFixed(2)).toBe(10);
      expect(repartirReembolso(5, 40, null)).toEqual({ parteMotorista: 0, parteFranquia: 5 });
    });
  });

  describe('decidir', () => {
    const aberta = { id: 'disp-1', tenantId: 'tenant-A', corridaId: 'c1', passageiroId: 'pass-1', valorCorrida: 40, status: ContestacaoStatus.EM_ANALISE };

    it('procedente: credita o passageiro e debita motorista e franquia proporcionalmente', async () => {
      repo.update.mockResolvedValue({ affected: 1 });
      repo.findOne
        .mockResolvedValueOnce(aberta)
        .mockResolvedValue({ ...aberta, status: ContestacaoStatus.PROCEDENTE, valorReembolso: 12, parteMotorista: 9, parteFranquia: 3, resposta: 'Rota maior confirmada' });

      await service.decidir('disp-1', { procedente: true, valorReembolso: 12, resposta: 'Rota maior confirmada' }, franquiaReq);

      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'disp-1' }),
        expect.objectContaining({ status: ContestacaoStatus.PROCEDENTE, valorReembolso: 12, parteMotorista: 9, parteFranquia: 3 }),
      );
      expect(walletsService.lancarContestacao).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'pass-1', ownerType: WalletOwnerType.PASSENGER, amount: 12, sinal: 1, contestacaoId: 'disp-1' }));
      expect(walletsService.lancarContestacao).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'mot-1', ownerType: WalletOwnerType.DRIVER, amount: 9, sinal: -1 }));
      expect(walletsService.lancarContestacao).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'tenant-A', ownerType: WalletOwnerType.TENANT, amount: 3, sinal: -1 }));
      expect(repo.update).toHaveBeenCalledWith('disp-1', { reembolsadaAt: expect.any(Date) });
      passageirosRepo.findOne.mockResolvedValue(passageiro);
      expect(notificationsService.notifyWithPush).toHaveBeenCalledWith('user-pass', 'tenant-A', 'Contestação aceita', expect.stringContaining('R$ 12,00'), 'disp-1', 'fare_dispute');
    });

    it('reembolso acima do valor da corrida é recusado antes de qualquer lançamento', async () => {
      repo.findOne.mockResolvedValue(aberta);
      await expect(service.decidir('disp-1', { procedente: true, valorReembolso: 41, resposta: 'ok ok' }, franquiaReq)).rejects.toThrow(BadRequestException);
      expect(repo.update).not.toHaveBeenCalled();
      expect(walletsService.lancarContestacao).not.toHaveBeenCalled();
    });

    it('decisão concorrente perdida (já decidida) não lança nada', async () => {
      repo.findOne.mockResolvedValue(aberta);
      repo.update.mockResolvedValue({ affected: 0 });
      await expect(service.decidir('disp-1', { procedente: true, valorReembolso: 5, resposta: 'ok ok' }, franquiaReq)).rejects.toThrow('Esta contestação já foi decidida');
      expect(walletsService.lancarContestacao).not.toHaveBeenCalled();
    });

    it('improcedente: só responde, sem efeito financeiro', async () => {
      repo.update.mockResolvedValue({ affected: 1 });
      repo.findOne.mockResolvedValueOnce(aberta).mockResolvedValue({ ...aberta, status: ContestacaoStatus.IMPROCEDENTE, resposta: 'Rota correta' });
      await service.decidir('disp-1', { procedente: false, resposta: 'Rota correta' }, franquiaReq);
      expect(walletsService.lancarContestacao).not.toHaveBeenCalled();
      expect(notificationsService.notifyWithPush).toHaveBeenCalledWith('user-pass', 'tenant-A', 'Contestação analisada', 'Rota correta', 'disp-1', 'fare_dispute');
    });

    it('franquia não decide contestação de outro tenant (404)', async () => {
      repo.findOne.mockResolvedValue({ ...aberta, tenantId: 'tenant-B' });
      await expect(service.decidir('disp-1', { procedente: false, resposta: 'xxxxx' }, franquiaReq)).rejects.toThrow(NotFoundException);
    });
  });

  it('listar: franquia travada no próprio tenant mesmo pedindo outro', async () => {
    repo.findAndCount.mockResolvedValue([[], 0]);
    await service.listar(franquiaReq, { tenantId: 'tenant-B' });
    expect(repo.findAndCount).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-A' } }));
  });
});
