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
import { CorridaChatMensagem } from './entities/corrida-chat-mensagem.entity';
import { EventsGateway } from '../events/events.gateway';
import { VOICE_PROXY_PROVIDER } from './voz/voice-proxy.provider';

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

describe('F5-05 — chat da corrida nos dois sentidos', () => {
  const passageiro = { role: Role.PASSENGER, sub: 'u-pas', tenantId: 't1' };
  const motorista = { role: Role.DRIVER, sub: 'u-mot', tenantId: 't1' };

  async function montar(status: CorridaStatus = CorridaStatus.MOTORISTA_A_CAMINHO) {
    const { servico, mock } = await montarComMocks(CorridaAoVivoService);
    mock(CorridasService).assertCorridaVisivelPor.mockResolvedValue({ id: 'c1', tenantId: 't1', motoristaId: 'm1', status });
    const chat = mock(getRepositoryToken(CorridaChatMensagem));
    chat.create.mockImplementation((x: any) => x);
    chat.save.mockImplementation(async (x: any) => ({ ...x, id: 'msg1', createdAt: new Date('2026-11-05T10:00:00Z') }));
    return { servico, chat, ws: mock(EventsGateway) };
  }

  it('passageiro e motorista escrevem; papel e autor vêm do JWT e a mensagem vai por WS (antes: só mensagem rápida do motorista)', async () => {
    const { servico, chat, ws } = await montar();
    const dto = await servico.enviarChat('c1', passageiro, '  Estou   no portão azul ');
    expect(chat.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', corridaId: 'c1', autorPapel: 'PASSAGEIRO', autorUserId: 'u-pas', texto: 'Estou no portão azul' }));
    expect(ws.broadcastToRide).toHaveBeenCalledWith('c1', 'ride.chat', dto);
    await servico.enviarChat('c1', motorista, 'Chegando');
    expect(chat.save).toHaveBeenLastCalledWith(expect.objectContaining({ autorPapel: 'MOTORISTA', autorUserId: 'u-mot' }));
  });

  it('admin não escreve, corrida fora do trecho ao vivo não aceita e texto vazio é recusado', async () => {
    const { servico } = await montar();
    await expect(servico.enviarChat('c1', { role: Role.TENANT_ADMIN, sub: 'a', tenantId: 't1' } as any, 'oi')).rejects.toThrow(/passageiro e o motorista/);
    await expect(servico.enviarChat('c1', passageiro, ' \u0007 ')).rejects.toThrow(/vazia/);
    const fim = await montar(CorridaStatus.FINALIZADA);
    await expect(fim.servico.enviarChat('c1', passageiro, 'oi')).rejects.toThrow(/aceite até o fim/);
  });

  it('lista só a conversa desta corrida, no tenant dela', async () => {
    const { servico, chat } = await montar();
    chat.find.mockResolvedValue([{ id: 'x', corridaId: 'c1', autorPapel: 'MOTORISTA', texto: 'oi', createdAt: new Date('2026-11-05T10:00:00Z') }]);
    expect(await servico.listarChat('c1', passageiro)).toEqual([{ id: 'x', corridaId: 'c1', autorPapel: 'MOTORISTA', texto: 'oi', createdAt: '2026-11-05T10:00:00.000Z' }]);
    expect(chat.find.mock.calls[0][0].where).toEqual({ corridaId: 'c1', tenantId: 't1' });
  });
});

describe('RN-061 — ligação mascarada (telefone real nunca vai ao app)', () => {
  const passageiro = { role: Role.PASSENGER, sub: 'u-pas', tenantId: 't1' };
  const motorista = { role: Role.DRIVER, sub: 'u-mot', tenantId: 't1' };

  async function montar(status: CorridaStatus = CorridaStatus.MOTORISTA_A_CAMINHO, disponivel = true) {
    const { servico, mock } = await montarComMocks(CorridaAoVivoService);
    mock(CorridasService).assertCorridaVisivelPor.mockResolvedValue({ id: 'c1', tenantId: 't1', motoristaId: 'm1', passageiroId: 'p1', status });
    mock(getRepositoryToken(Motorista)).findOne.mockResolvedValue({ id: 'm1', phone: '+5517900000001' });
    mock(getRepositoryToken(Passageiro)).findOne.mockResolvedValue({ id: 'p1', phone: '+5517900000002' });
    const voz = mock(VOICE_PROXY_PROVIDER);
    voz.disponivel.mockReturnValue(disponivel);
    voz.abrirSessao.mockResolvedValue({ numeroMascarado: '+5511300000000', expiraEm: '2026-11-10T12:00:00.000Z' });
    return { servico, voz, motoristas: mock(getRepositoryToken(Motorista)) };
  }

  it('devolve só o número mascarado; origem/destino conforme quem liga, escopado pelo tenant', async () => {
    const { servico, voz, motoristas } = await montar();
    expect(await servico.abrirLigacao('c1', motorista)).toEqual({ numeroMascarado: '+5511300000000', expiraEm: '2026-11-10T12:00:00.000Z' });
    expect(voz.abrirSessao).toHaveBeenLastCalledWith({ tenantId: 't1', corridaId: 'c1', telefoneOrigem: '+5517900000001', telefoneDestino: '+5517900000002' });
    expect(motoristas.findOne.mock.calls[0][0].where).toEqual({ id: 'm1', tenantId: 't1' });
    await servico.abrirLigacao('c1', passageiro);
    expect(voz.abrirSessao).toHaveBeenLastCalledWith(expect.objectContaining({ telefoneOrigem: '+5517900000002', telefoneDestino: '+5517900000001' }));
  });

  it('sem provedor (B-04) → 503; admin e corrida fora do trecho ao vivo recusados', async () => {
    const sem = await montar(CorridaStatus.MOTORISTA_A_CAMINHO, false);
    await expect(sem.servico.abrirLigacao('c1', passageiro)).rejects.toThrow(/indisponível/);
    expect(sem.voz.abrirSessao).not.toHaveBeenCalled();
    const { servico } = await montar();
    await expect(servico.abrirLigacao('c1', { role: Role.TENANT_ADMIN, sub: 'a', tenantId: 't1' } as any)).rejects.toThrow(/passageiro e o motorista/);
    const fim = await montar(CorridaStatus.FINALIZADA);
    await expect(fim.servico.abrirLigacao('c1', passageiro)).rejects.toThrow(/aceite até o fim/);
  });
});
