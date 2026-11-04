import { BadRequestException } from '@nestjs/common';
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
import { deveRedespachar, motivosPermitidos } from './cancelamento-politica';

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
