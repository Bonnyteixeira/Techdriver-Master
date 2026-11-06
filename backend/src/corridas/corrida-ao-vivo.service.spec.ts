import { getRepositoryToken } from '@nestjs/typeorm';
import { montarComMocks } from '../../test/unit/fabrica-de-mocks';
import { CorridaAoVivoService } from './corrida-ao-vivo.service';
import { CorridasService } from './corridas.service';
import { Corrida, CorridaStatus } from './entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Location } from '../tracking/entities/location.entity';
import { Role } from '../roles/roles.enum';
import { RotaEstimativaService } from './cotacao/rota-estimativa.service';

describe('P0-18 — CorridaAoVivoService.posicaoDoMotorista', () => {
  const passageiro = { role: Role.PASSENGER, sub: 'u-pas', tenantId: 't1' };

  async function montar(corrida: Record<string, unknown>) {
    const { servico, mock } = await montarComMocks(CorridaAoVivoService);
    mock(CorridasService).assertCorridaVisivelPor.mockResolvedValue({ id: 'c1', tenantId: 't1', motoristaId: 'm1', ...corrida });
    return { servico, locations: mock(getRepositoryToken(Location)) };
  }

  it('devolve a última posição do motorista DESTA corrida, escopada pelo tenant', async () => {
    const { servico, locations } = await montar({ status: CorridaStatus.MOTORISTA_A_CAMINHO });
    locations.findOne.mockResolvedValue({ latitude: -21.1, longitude: -48.9, heading: 45, speed: 5, recordedAt: new Date('2026-11-02T10:00:00Z') });
    const p = await servico.posicaoDoMotorista('c1', passageiro);
    expect(p).toEqual({ lat: -21.1, lng: -48.9, heading: 45, speed: 5, recordedAt: '2026-11-02T10:00:00.000Z' });
    const where = locations.findOne.mock.calls[0][0].where;
    expect(where.driverId).toBe('m1');
    expect(where.tenantId).toBe('t1');
  });

  it('corrida fora do trecho ao vivo não revela posição (finalizada/cancelada/buscando)', async () => {
    for (const status of [CorridaStatus.FINALIZADA, CorridaStatus.CANCELADA, CorridaStatus.BUSCANDO_MOTORISTA]) {
      const { servico, locations } = await montar({ status });
      expect(await servico.posicaoDoMotorista('c1', passageiro)).toBeNull();
      expect(locations.findOne).not.toHaveBeenCalled();
    }
  });

  it('sem ping recente → null (o app mostra "sem sinal")', async () => {
    const { servico, locations } = await montar({ status: CorridaStatus.EM_ANDAMENTO });
    locations.findOne.mockResolvedValue(null);
    expect(await servico.posicaoDoMotorista('c1', passageiro)).toBeNull();
  });

  it('quem não participa da corrida é barrado pela mesma checagem do detalhe', async () => {
    const { servico, mock } = await montarComMocks(CorridaAoVivoService);
    mock(CorridasService).assertCorridaVisivelPor.mockRejectedValue(new Error('403'));
    await expect(servico.posicaoDoMotorista('c1', passageiro)).rejects.toThrow('403');
  });
});

describe('P0-19 — CorridaAoVivoService.minhaCorridaAtiva (retomada ao abrir o app)', () => {
  async function montar() {
    const { servico, mock } = await montarComMocks(CorridaAoVivoService);
    return {
      servico,
      corridas: mock(getRepositoryToken(Corrida)),
      motoristas: mock(getRepositoryToken(Motorista)),
      passageiros: mock(getRepositoryToken(Passageiro)),
    };
  }

  it('motorista: corrida atribuída a ele em status ao vivo, pelo JWT e no tenant dele', async () => {
    const { servico, corridas, motoristas } = await montar();
    motoristas.findOne.mockResolvedValue({ id: 'm1', tenantId: 't1' });
    corridas.findOne.mockResolvedValue({ id: 'c1', status: CorridaStatus.MOTORISTA_CHEGOU });
    expect(await servico.minhaCorridaAtiva({ role: Role.DRIVER, sub: 'u-mot' })).toEqual({ corridaId: 'c1', status: CorridaStatus.MOTORISTA_CHEGOU, papel: 'MOTORISTA' });
    expect(motoristas.findOne.mock.calls[0][0].where).toEqual({ userId: 'u-mot' });
    const where = corridas.findOne.mock.calls[0][0].where;
    expect(where.motoristaId).toBe('m1');
    expect(where.tenantId).toBe('t1');
  });

  it('passageiro: devolve a corrida em andamento', async () => {
    const { servico, corridas, passageiros } = await montar();
    passageiros.findOne.mockResolvedValue({ id: 'p1', tenantId: 't1' });
    corridas.findOne.mockResolvedValue({ id: 'c9', status: CorridaStatus.EM_ANDAMENTO, createdAt: new Date() });
    expect(await servico.minhaCorridaAtiva({ role: Role.PASSENGER, sub: 'u-pas' })).toEqual({ corridaId: 'c9', status: CorridaStatus.EM_ANDAMENTO, papel: 'PASSAGEIRO' });
  });

  it('passageiro: corrida em AGUARDANDO_PAGAMENTO (cartão recusado, Etapa 2) é retomada', async () => {
    const { servico, corridas, passageiros } = await montar();
    passageiros.findOne.mockResolvedValue({ id: 'p1', tenantId: 't1' });
    corridas.findOne.mockResolvedValue({ id: 'c9', status: CorridaStatus.AGUARDANDO_PAGAMENTO, createdAt: new Date() });
    expect(await servico.minhaCorridaAtiva({ role: Role.PASSENGER, sub: 'u-pas' })).toEqual({ corridaId: 'c9', status: CorridaStatus.AGUARDANDO_PAGAMENTO, papel: 'PASSAGEIRO' });
    expect(corridas.findOne.mock.calls[0][0].where.status.value).toContain(CorridaStatus.AGUARDANDO_PAGAMENTO);
  });

  it('passageiro: busca abandonada há mais de 30 min não prende o app na tela de busca', async () => {
    const { servico, corridas, passageiros } = await montar();
    passageiros.findOne.mockResolvedValue({ id: 'p1', tenantId: 't1' });
    corridas.findOne.mockResolvedValue({ id: 'c9', status: CorridaStatus.SOLICITADA, createdAt: new Date(Date.now() - 31 * 60 * 1000) });
    expect(await servico.minhaCorridaAtiva({ role: Role.PASSENGER, sub: 'u-pas' })).toBeNull();
  });

  it('sem cadastro de motorista/passageiro ou papel de painel → null; sem sub → 403', async () => {
    const { servico, motoristas } = await montar();
    motoristas.findOne.mockResolvedValue(null);
    expect(await servico.minhaCorridaAtiva({ role: Role.DRIVER, sub: 'u' })).toBeNull();
    expect(await servico.minhaCorridaAtiva({ role: Role.TENANT_ADMIN, sub: 'u' })).toBeNull();
    await expect(servico.minhaCorridaAtiva({ role: Role.DRIVER } as any)).rejects.toThrow('Sessão inválida');
  });
});

describe('F5-02 — ETA real do motorista', () => {
  const passageiro = { role: Role.PASSENGER, sub: 'u-pas', tenantId: 't1' };
  const base = { id: 'c1', tenantId: 't1', motoristaId: 'm1', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -48.8, paradas: null };

  async function montar(corrida: Record<string, unknown>) {
    const { servico, mock } = await montarComMocks(CorridaAoVivoService);
    mock(CorridasService).assertCorridaVisivelPor.mockResolvedValue({ ...base, ...corrida });
    mock(getRepositoryToken(Location)).findOne.mockResolvedValue({ latitude: -21.05, longitude: -48.95, recordedAt: new Date() });
    const rota = mock(RotaEstimativaService);
    rota.calcular.mockResolvedValue({ distanciaKm: 4.2, tempoMin: 9, fonteRota: 'ROTA_REAL', polyline: '_p~iF~ps|U' });
    return { servico, rota };
  }

  it('a caminho: rota real da posição do motorista até o embarque (antes: não havia ETA)', async () => {
    const { servico, rota } = await montar({ status: CorridaStatus.MOTORISTA_A_CAMINHO });
    const eta = await servico.etaDaCorrida('c1', passageiro);
    expect(eta).toMatchObject({ alvo: 'EMBARQUE', minutos: 9, distanciaKm: 4.2, fonte: 'ROTA_REAL', polyline: '_p~iF~ps|U' });
    expect(rota.calcular).toHaveBeenCalledWith('t1', [{ lat: -21.05, lng: -48.95 }, { lat: -21.1, lng: -48.9 }]);
  });

  it('em viagem: próxima parada pendente, depois o destino; motorista no local não tem ETA', async () => {
    const comParada = await montar({ status: CorridaStatus.EM_ANDAMENTO, paradas: [{ lat: -21.15, lng: -48.85, concluidaAt: null }] });
    expect((await comParada.servico.etaDaCorrida('c1', passageiro))?.alvo).toBe('PARADA');
    const semParada = await montar({ status: CorridaStatus.EM_ANDAMENTO });
    expect((await semParada.servico.etaDaCorrida('c1', passageiro))?.alvo).toBe('DESTINO');
    const noLocal = await montar({ status: CorridaStatus.MOTORISTA_CHEGOU });
    expect(await noLocal.servico.etaDaCorrida('c1', passageiro)).toBeNull();
  });
});
