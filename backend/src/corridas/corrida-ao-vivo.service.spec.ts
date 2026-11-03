import { getRepositoryToken } from '@nestjs/typeorm';
import { montarComMocks } from '../../test/unit/fabrica-de-mocks';
import { CorridaAoVivoService } from './corrida-ao-vivo.service';
import { CorridasService } from './corridas.service';
import { CorridaStatus } from './entities/corrida.entity';
import { Location } from '../tracking/entities/location.entity';
import { Role } from '../roles/roles.enum';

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
