import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { GORJETA_MAX, GORJETA_PRAZO_DIAS, GorjetasService } from './gorjetas.service';
import { GorjetaCorrida, GorjetaMetodo, GorjetaStatus } from './entities/gorjeta-corrida.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { WalletsService } from '../wallets/wallets.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const AGORA = new Date('2026-11-03T12:00:00Z');
const passageiro = { id: 'pass-1', userId: 'user-pass', tenantId: 'tenant-A' };
const corrida = (over: Partial<Corrida> = {}) => ({
  id: 'c0ffee00-0000-0000-0000-000000000001', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'mot-1',
  status: CorridaStatus.FINALIZADA, valorTotal: 40, finalizadoAt: new Date('2026-11-02T12:00:00Z'), ...over,
}) as unknown as Corrida;
const req = { sub: 'user-pass', tenantId: 'tenant-A' };

describe('RN-067 — gorjeta (100% ao motorista)', () => {
  const txRepo = { create: jest.fn((v) => v), save: jest.fn(), update: jest.fn() };
  const repo: any = {
    findOne: jest.fn(), find: jest.fn(),
    manager: { transaction: jest.fn(async (cb: any) => cb({ getRepository: () => txRepo })) },
  };
  const corridasRepo = { findOne: jest.fn() };
  const passageirosRepo = { findOne: jest.fn() };
  const motoristasRepo = { findOne: jest.fn() };
  const walletsService = {
    transferirGorjeta: jest.fn().mockResolvedValue(undefined),
    getMinhaCarteiraPassageiro: jest.fn().mockResolvedValue({ wallet: { balance: 30, balanceBlocked: 5 } }),
  };
  const notificationsService = { notifyWithPush: jest.fn().mockResolvedValue({}) };
  const auditLogsService = { log: jest.fn() };
  let service: GorjetasService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        GorjetasService,
        { provide: getRepositoryToken(GorjetaCorrida), useValue: repo },
        { provide: getRepositoryToken(Corrida), useValue: corridasRepo },
        { provide: getRepositoryToken(Passageiro), useValue: passageirosRepo },
        { provide: getRepositoryToken(Motorista), useValue: motoristasRepo },
        { provide: WalletsService, useValue: walletsService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: AuditLogsService, useValue: auditLogsService },
      ],
    }).compile();
    service = mod.get(GorjetasService);
    passageirosRepo.findOne.mockResolvedValue(passageiro);
    corridasRepo.findOne.mockResolvedValue(corrida());
    repo.findOne.mockResolvedValue(null);
    txRepo.save.mockImplementation((v) => Promise.resolve({ id: 'gorj-1', ...v }));
    motoristasRepo.findOne.mockResolvedValue({ id: 'mot-1', userId: 'user-mot' });
  });

  it('gorjeta pela carteira: grava, transfere 100% ao motorista na mesma transação, marca PAGA e avisa o motorista', async () => {
    const g = await service.dar('c1', { valor: 10, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA);

    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 'tenant-A', corridaId: 'c1', passageiroId: 'pass-1', motoristaId: 'mot-1', valor: 10, status: GorjetaStatus.PENDENTE,
    }));
    const [params, manager] = walletsService.transferirGorjeta.mock.calls[0];
    expect(params).toEqual(expect.objectContaining({ tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'mot-1', valor: 10, gorjetaId: 'gorj-1' }));
    expect(manager).toBeDefined(); // mesma transação da gravação da gorjeta
    expect(txRepo.update).toHaveBeenCalledWith('gorj-1', { status: GorjetaStatus.PAGA, pagaAt: AGORA });
    expect(g.status).toBe(GorjetaStatus.PAGA);
    expect(notificationsService.notifyWithPush).toHaveBeenCalledWith('user-mot', 'tenant-A', 'Você recebeu uma gorjeta!', expect.stringContaining('R$ 10,00'), 'gorj-1', 'ride_tip');
  });

  it('valor fora dos limites é recusado no servidor (nada é gravado)', async () => {
    await expect(service.dar('c1', { valor: 0.5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow(BadRequestException);
    await expect(service.dar('c1', { valor: GORJETA_MAX + 1, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow(BadRequestException);
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  it('só corrida FINALIZADA, com motorista e dentro do prazo', async () => {
    corridasRepo.findOne.mockResolvedValueOnce(corrida({ status: CorridaStatus.EM_ANDAMENTO }));
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow('finalizada');
    corridasRepo.findOne.mockResolvedValueOnce(corrida({ motoristaId: null as any }));
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow('motorista');
    const depois = new Date(new Date('2026-11-02T12:00:00Z').getTime() + (GORJETA_PRAZO_DIAS + 1) * 86_400_000);
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, depois)).rejects.toThrow('prazo');
    expect(walletsService.transferirGorjeta).not.toHaveBeenCalled();
  });

  it('corrida de outro passageiro → 404; usuário que não é passageiro → 403', async () => {
    corridasRepo.findOne.mockResolvedValueOnce(corrida({ passageiroId: 'outro' }));
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow(NotFoundException);
    passageirosRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow(ForbiddenException);
  });

  it('uma por corrida: segunda gorjeta → 409, inclusive na corrida de dois envios (índice único)', async () => {
    repo.findOne.mockResolvedValueOnce({ id: 'gorj-0' });
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow(ConflictException);

    repo.manager.transaction.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }));
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow(ConflictException);
  });

  it('Pix e cartão ainda não têm cobrança pelo roteador → 409 explícito, nunca simulado como pago', async () => {
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.PIX }, req, AGORA)).rejects.toThrow(ConflictException);
    await expect(service.dar('c1', { valor: 5, metodo: GorjetaMetodo.CARTAO_CREDITO }, req, AGORA)).rejects.toThrow(ConflictException);
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  it('saldo insuficiente propaga o 400 da carteira e a transação não commita', async () => {
    walletsService.transferirGorjeta.mockRejectedValueOnce(new BadRequestException('Saldo insuficiente na carteira para esta gorjeta'));
    await expect(service.dar('c1', { valor: 50, metodo: GorjetaMetodo.CARTEIRA }, req, AGORA)).rejects.toThrow('Saldo insuficiente');
    expect(txRepo.update).not.toHaveBeenCalled();
    expect(notificationsService.notifyWithPush).not.toHaveBeenCalled();
  });

  it('daCorrida informa limites, métodos disponíveis e saldo disponível (saldo − bloqueado)', async () => {
    const r = await service.daCorrida('c1', req, AGORA);
    expect(r).toEqual(expect.objectContaining({ podeDar: true, metodosDisponiveis: [GorjetaMetodo.CARTEIRA], saldoCarteira: 25, minimo: 1, maximo: GORJETA_MAX }));

    repo.findOne.mockResolvedValueOnce({ id: 'gorj-1', status: GorjetaStatus.PAGA });
    const ja = await service.daCorrida('c1', req, AGORA);
    expect(ja.podeDar).toBe(false);
    expect(ja.motivoIndisponivel).toMatch(/já deu gorjeta/);
  });
});
