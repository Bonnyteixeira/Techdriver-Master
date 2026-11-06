import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { montarComMocks } from '../../test/unit/fabrica-de-mocks';
import { CorridasService } from './corridas.service';
import { CancelamentoMotivo, Corrida, CorridaStatus } from './entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { EventsGateway } from '../events/events.gateway';
import { RideEventsService } from '../ride-events/ride-events.service';
import { DispatchService } from '../dispatch/dispatch.service';
import { Role } from '../roles/roles.enum';
import { calcularTaxaCancelamento, calcularTaxaEspera, chegadaNoEmbarque, deveRedespachar, motivosPermitidos } from './cancelamento-politica';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { WalletsService } from '../wallets/wallets.service';
import { SettingsService } from '../settings/settings.service';

const corrida = (over: Partial<Corrida> = {}): Corrida => ({
  id: 'c1', tenantId: 't1', passageiroId: 'p1', motoristaId: 'm1', status: CorridaStatus.MOTORISTA_A_CAMINHO,
  origemLat: -21.1, origemLng: -48.9, origemEndereco: 'A', destinoEndereco: 'B', paradas: null, serviceOptionIds: null,
  motoristasRecusaram: ['m0'], aceitoAt: new Date('2026-11-03T10:00:00Z'),
  ...over,
} as Corrida);

async function montar() {
  const { servico, mock } = await montarComMocks(CorridasService);
  const repo = mock(getRepositoryToken(Corrida));
  mock(getRepositoryToken(Motorista)).findOne.mockResolvedValue({ id: 'm1', userId: 'u-mot', tenantId: 't1' });
  mock(getRepositoryToken(Passageiro)).findOne.mockResolvedValue({ id: 'p1', userId: 'u-pas', fcmToken: null });
  mock(RideEventsService).registrar.mockResolvedValue(undefined);
  repo.update.mockResolvedValue({ affected: 1 });
  mock(SettingsService).findAll.mockResolvedValue({});
  return { servico, mock, repo };
}

const motorista = { role: Role.DRIVER, sub: 'u-mot', tenantId: 't1' } as any;
const passageiro = { role: Role.PASSENGER, sub: 'u-pas', tenantId: 't1' } as any;

describe('RN-056 — motivo por papel e redespacho', () => {
  it('cada papel só informa os próprios motivos', () => {
    expect(motivosPermitidos(Role.PASSENGER, CorridaStatus.MOTORISTA_A_CAMINHO)).toEqual([CancelamentoMotivo.PASSAGEIRO_CANCELOU]);
    expect(motivosPermitidos(Role.PASSENGER, CorridaStatus.SOLICITADA)).toContain(CancelamentoMotivo.TEMPO_ESGOTADO);
    expect(motivosPermitidos(Role.DRIVER)).not.toContain(CancelamentoMotivo.PASSAGEIRO_CANCELOU);
    expect(motivosPermitidos(Role.TENANT_ADMIN)).toContain(CancelamentoMotivo.PROBLEMA_TECNICO);
    expect(motivosPermitidos(Role.DRIVER)).not.toContain(CancelamentoMotivo.FRANQUIA_SUSPENSA);
  });

  it('só a desistência do motorista antes do embarque redespacha', () => {
    expect(deveRedespachar(CancelamentoMotivo.MOTORISTA_CANCELOU, CorridaStatus.MOTORISTA_ACEITO)).toBe(true);
    expect(deveRedespachar(CancelamentoMotivo.MOTORISTA_CANCELOU, CorridaStatus.MOTORISTA_CHEGOU)).toBe(true);
    expect(deveRedespachar(CancelamentoMotivo.PASSAGEIRO_CANCELOU, CorridaStatus.MOTORISTA_ACEITO)).toBe(false);
    expect(deveRedespachar(CancelamentoMotivo.MOTORISTA_CANCELOU, CorridaStatus.BUSCANDO_MOTORISTA)).toBe(false);
  });

  it('passageiro que manda MOTORISTA_CANCELOU recebe 400 (antes: aceito, escapava da taxa)', async () => {
    const { servico, repo } = await montar();
    repo.findOne.mockResolvedValue(corrida());
    await expect(servico.cancelar('c1', CancelamentoMotivo.MOTORISTA_CANCELOU, undefined, passageiro)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('motorista que desiste devolve a corrida à busca sem ele (antes: CANCELADA para o passageiro)', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida());
    mock(DispatchService).resolveEffectiveDispatchConfig.mockResolvedValue({ raioInicialKm: 3, raioMaximoKm: 3, expandirAutomatico: false, tempoAceiteSeg: 30 });
    mock(DispatchService).resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: ['m2'] });
    mock(DispatchService).getGerais.mockResolvedValue({ cancelarAutomaticamenteExpiradas: false });
    repo.find.mockResolvedValue([]);
    jest.spyOn(servico as any, 'motoristasOcupados').mockResolvedValue(new Set());
    jest.spyOn(servico as any, 'corridasHojePorMotorista').mockResolvedValue(new Map());
    await servico.cancelar('c1', CancelamentoMotivo.MOTORISTA_CANCELOU, 'pneu furado', motorista);

    const [where, patch] = repo.update.mock.calls[0];
    expect(where.motoristaId).toBe('m1');
    expect(patch.status).toBe(CorridaStatus.BUSCANDO_MOTORISTA);
    expect(patch.motoristaId).toBeNull();
    expect(patch.motoristasRecusaram).toEqual(['m0', 'm1']);
    expect(patch).not.toHaveProperty('cancelamentoMotivo');
    expect(mock(RideEventsService).registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'RIDE_REDISPATCHED' }));
    expect(mock(EventsGateway).broadcastToRide).toHaveBeenCalledWith('c1', 'ride.redispatched', { corridaId: 'c1' });
    expect(mock(EventsGateway).broadcastToRide).not.toHaveBeenCalledWith('c1', 'ride.cancelled', expect.anything());
    for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
    const busca = mock(DispatchService).resolve.mock.calls[0]?.[0];
    expect([...busca.excluirIds]).toEqual(['m0', 'm1']);
  });
});

describe('RN-055 — taxa de cancelamento por categoria', () => {
  const base = { aceitoAt: new Date('2026-11-03T10:00:00Z'), cancellationFee: 7.5, freeCancellationMinutes: 2 };

  it('grátis sem motorista, dentro da janela e em categoria sem taxa', () => {
    expect(calcularTaxaCancelamento({ ...base, status: CorridaStatus.BUSCANDO_MOTORISTA, agora: new Date('2026-11-03T10:30:00Z') }).cobravel).toBe(false);
    const dentro = calcularTaxaCancelamento({ ...base, status: CorridaStatus.MOTORISTA_A_CAMINHO, agora: new Date('2026-11-03T10:01:00Z') });
    expect(dentro).toMatchObject({ cobravel: false, valor: 0, gratisAte: '2026-11-03T10:02:00.000Z' });
    expect(calcularTaxaCancelamento({ ...base, cancellationFee: 0, status: CorridaStatus.MOTORISTA_CHEGOU, agora: new Date() }).cobravel).toBe(false);
  });

  it('cobra a taxa da categoria fora da janela ou com o motorista no local', () => {
    expect(calcularTaxaCancelamento({ ...base, status: CorridaStatus.MOTORISTA_A_CAMINHO, agora: new Date('2026-11-03T10:03:00Z') }))
      .toMatchObject({ cobravel: true, valor: 7.5 });
    expect(calcularTaxaCancelamento({ ...base, status: CorridaStatus.MOTORISTA_CHEGOU, agora: new Date('2026-11-03T10:00:30Z') }))
      .toMatchObject({ cobravel: true, valor: 7.5 });
  });

  it('cancelamento do passageiro fora da janela grava a taxa, debita a carteira e repassa ao motorista (antes: sem taxa nenhuma)', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida({ aceitoAt: new Date(Date.now() - 10 * 60_000), categoriaId: 'cat1', pagamentoMetodo: 'DINHEIRO' as any }));
    mock(getRepositoryToken(ServiceCategory)).findOne.mockResolvedValue({ id: 'cat1', cancellationFee: 6, freeCancellationMinutes: 3 });
    mock(WalletsService).debitarSaldoInterno.mockResolvedValue(6);
    mock(WalletsService).creditSettlement.mockResolvedValue(null);
    jest.spyOn(servico as any, 'resolvePassageiroPeloUsuario').mockResolvedValue({ id: 'p1' });

    await servico.cancelar('c1', CancelamentoMotivo.PASSAGEIRO_CANCELOU, undefined, passageiro);

    const [, patch] = repo.update.mock.calls[0];
    expect(patch).toMatchObject({ status: CorridaStatus.CANCELADA, taxaCancelamento: 6 });
    for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
    expect(mock(WalletsService).debitarSaldoInterno).toHaveBeenCalledWith('p1', 6, expect.stringContaining('Taxa de cancelamento'), 't1');
    expect(repo.update).toHaveBeenCalledWith('c1', { taxaCancelamentoCobrada: 6 });
    expect(mock(WalletsService).creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'm1', amount: 6 }));
  });

  it('consulta devolve o mesmo cálculo e respeita a posse', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida({ aceitoAt: new Date(), categoriaId: 'cat1' }));
    mock(getRepositoryToken(ServiceCategory)).findOne.mockResolvedValue({ id: 'cat1', cancellationFee: 6, freeCancellationMinutes: 3 });
    jest.spyOn(servico as any, 'resolvePassageiroPeloUsuario').mockResolvedValue({ id: 'p1' });
    await expect(servico.consultarTaxaCancelamento('c1', passageiro)).resolves.toMatchObject({ cobravel: false });
    jest.spyOn(servico as any, 'resolvePassageiroPeloUsuario').mockResolvedValue({ id: 'outro' });
    await expect(servico.consultarTaxaCancelamento('c1', passageiro)).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('RN-057 — no-show validado no servidor', () => {
  const minutosAtras = (m: number) => new Date(Date.now() - m * 60_000);

  it('motorista não registra passageiro ausente antes da tolerância (antes: aceito a qualquer momento)', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_CHEGOU, waitingStartedAt: minutosAtras(2), categoriaId: 'cat1' }));
    mock(getRepositoryToken(ServiceCategory)).findOne.mockResolvedValue({ id: 'cat1', toleranceMinutes: 5 });
    await expect(servico.cancelar('c1', CancelamentoMotivo.PASSAGEIRO_AUSENTE, undefined, motorista))
      .rejects.toThrow(/tolerância de espera.*3 min/);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('nem fora do local de embarque, nem sem a espera aberta', async () => {
    const { servico, repo } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_A_CAMINHO }));
    await expect(servico.cancelar('c1', CancelamentoMotivo.PASSAGEIRO_AUSENTE, undefined, motorista)).rejects.toThrow(/local de embarque/);
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_CHEGOU, waitingStartedAt: null }));
    await expect(servico.cancelar('c1', CancelamentoMotivo.PASSAGEIRO_AUSENTE, undefined, motorista)).rejects.toThrow(/espera/);
  });

  it('vencida a tolerância cancela, cobra a taxa da categoria e compensa o motorista', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_CHEGOU, waitingStartedAt: minutosAtras(6), categoriaId: 'cat1', pagamentoMetodo: 'DINHEIRO' as any }));
    mock(getRepositoryToken(ServiceCategory)).findOne.mockResolvedValue({ id: 'cat1', toleranceMinutes: 5, cancellationFee: 8, freeCancellationMinutes: 2 });
    mock(WalletsService).debitarSaldoInterno.mockResolvedValue(8);
    mock(WalletsService).creditSettlement.mockResolvedValue(null);

    await servico.cancelar('c1', CancelamentoMotivo.PASSAGEIRO_AUSENTE, undefined, motorista);

    expect(repo.update.mock.calls[0][1]).toMatchObject({ status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.PASSAGEIRO_AUSENTE, taxaCancelamento: 8 });
    for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
    expect(mock(WalletsService).debitarSaldoInterno).toHaveBeenCalledWith('p1', 8, expect.stringContaining('Passageiro ausente'), 't1');
    expect(mock(WalletsService).creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'm1', amount: 8 }));
  });
});

describe('RN-057 — tolerância exibida ao motorista', () => {
  it('o card da corrida aceita usa a tolerância da categoria quando configurada (a mesma do servidor)', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_CHEGOU, categoriaId: 'cat1' }));
    mock(getRepositoryToken(ServiceCategory)).findOne.mockResolvedValue({ id: 'cat1', toleranceMinutes: 7 });
    mock(getRepositoryToken(Passageiro)).findOne.mockResolvedValue({ id: 'p1', name: 'Ana', rating: 5, totalRides: 1 });
    jest.spyOn(servico as any, 'calcularCorridaFinanceiro').mockResolvedValue({ categoria: null, servicosSolicitados: [] });
    const aceita = await servico.getCorridaAceita('u-mot');
    expect(aceita!.tempoEsperaGratuitoMinutos).toBe(7);
  });
});

describe('RN-058 — taxa de espera no servidor', () => {
  const base = { waitingStartedAt: new Date('2026-11-05T10:00:00Z'), toleranciaMin: 5, valorPorMinuto: 0.5, maxMinutos: 0 };

  it('cobra só os minutos inteiros além da tolerância, com teto da categoria', () => {
    expect(calcularTaxaEspera({ ...base, embarqueAt: new Date('2026-11-05T10:04:59Z') })).toEqual({ minutosCobrados: 0, valor: 0 });
    expect(calcularTaxaEspera({ ...base, embarqueAt: new Date('2026-11-05T10:12:30Z') })).toEqual({ minutosCobrados: 7, valor: 3.5 });
    expect(calcularTaxaEspera({ ...base, maxMinutos: 4, embarqueAt: new Date('2026-11-05T10:12:30Z') })).toEqual({ minutosCobrados: 4, valor: 2 });
    expect(calcularTaxaEspera({ ...base, valorPorMinuto: 0, embarqueAt: new Date('2026-11-05T10:30:00Z') }).valor).toBe(0);
  });

  it('iniciar() grava a taxa de espera calculada com a regra da categoria (antes: digitada pelo motorista no fim)', async () => {
    const { servico, repo, mock } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_CHEGOU, waitingStartedAt: new Date(Date.now() - 9.5 * 60_000), categoriaId: 'cat1' }));
    mock(getRepositoryToken(ServiceCategory)).findOne.mockResolvedValue({ id: 'cat1', toleranceMinutes: 5, waitFeePerMinute: 1.2, maxWaitMinutes: 0 });
    await servico.iniciar('c1', motorista);
    const [, patch] = repo.update.mock.calls.find(([w]: any[]) => w.status === CorridaStatus.MOTORISTA_CHEGOU)!;
    expect(patch).toMatchObject({ status: CorridaStatus.EM_ANDAMENTO, taxaEspera: 4.8 });
  });
});

describe('RN-059 — "Cheguei" por proximidade', () => {
  const origem = { origemLat: -21.1, origemLng: -48.9 };

  it('regra pura: zona marcada pelo rastreamento ou posição a até 200 m', () => {
    expect(chegadaNoEmbarque({ ...origem, arrivalZoneEnteredAt: new Date() }).permitido).toBe(true);
    expect(chegadaNoEmbarque({ ...origem, lat: -21.1005, lng: -48.9 }).permitido).toBe(true); // ~55 m
    expect(chegadaNoEmbarque({ ...origem, lat: -21.11, lng: -48.9 })).toMatchObject({ permitido: false, distanciaKm: expect.any(Number) }); // ~1,1 km
    expect(chegadaNoEmbarque({ ...origem }).permitido).toBe(false); // sem posição e sem zona
    expect(chegadaNoEmbarque({ origemLat: null, origemLng: null }).permitido).toBe(true);
  });

  it('motorista longe do embarque não marca chegada (antes: aceito de qualquer lugar)', async () => {
    const { servico, repo } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_A_CAMINHO, arrivalZoneEnteredAt: null }));
    await expect(servico.atualizarStatus('c1', CorridaStatus.MOTORISTA_CHEGOU, motorista, -21.11, -48.9))
      .rejects.toThrow(/do local de embarque/);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('perto do embarque marca chegada e abre a espera', async () => {
    const { servico, repo } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_A_CAMINHO, arrivalZoneEnteredAt: null }));
    await servico.atualizarStatus('c1', CorridaStatus.MOTORISTA_CHEGOU, motorista, -21.1005, -48.9);
    expect(repo.update.mock.calls[0][1]).toMatchObject({ status: CorridaStatus.MOTORISTA_CHEGOU, waitingStartedAt: expect.any(Date) });
  });
});

describe('EST-01 — sem cancelamento depois do embarque', () => {
  it('EM_ANDAMENTO → 400 apontando o fechamento ou o SOS, para qualquer papel', async () => {
    const { servico, repo } = await montar();
    repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.EM_ANDAMENTO }));
    for (const [motivo, quem] of [[CancelamentoMotivo.PASSAGEIRO_CANCELOU, passageiro], [CancelamentoMotivo.MOTORISTA_CANCELOU, motorista]] as const) {
      jest.spyOn(servico as any, 'resolvePassageiroPeloUsuario').mockResolvedValue({ id: 'p1' });
      await expect(servico.cancelar('c1', motivo, undefined, quem)).rejects.toThrow(/em andamento.*SOS/);
    }
    expect(repo.update).not.toHaveBeenCalled();
  });
});
