import { destinoAposCancelamento, prefillParaTentarDeNovo, rotaDoPushPassageiro } from './rideCancelOutcome';

describe('P0-22 / EST-03 — destino após cancelamento', () => {
  it('MOTORISTA_NAO_ENCONTRADO vai para a tela dedicada (não para a Home)', () => {
    expect(destinoAposCancelamento('MOTORISTA_NAO_ENCONTRADO')).toEqual({ tipo: 'SEM_MOTORISTA' });
  });

  it('cancelamento do próprio passageiro volta à Home sem aviso', () => {
    expect(destinoAposCancelamento('PASSAGEIRO_CANCELOU')).toEqual({ tipo: 'HOME', aviso: null });
    expect(destinoAposCancelamento(null)).toEqual({ tipo: 'HOME', aviso: null });
  });

  it('cancelamento pelo motorista/operação volta à Home com aviso do motivo', () => {
    const r = destinoAposCancelamento('MOTORISTA_CANCELOU');
    expect(r.tipo).toBe('HOME');
    expect(r.tipo === 'HOME' && r.aviso).toMatch(/motorista cancelou/i);
    const desconhecido = destinoAposCancelamento('MOTIVO_NOVO');
    expect(desconhecido).toEqual({ tipo: 'HOME', aviso: 'A corrida foi cancelada.' });
  });
});

describe('P0-22 — toque no push do passageiro', () => {
  it('NO_DRIVER_FOUND abre a tela com a corrida do payload', () => {
    expect(rotaDoPushPassageiro({ type: 'NO_DRIVER_FOUND', rideId: 'c1' })).toEqual({ corridaId: 'c1' });
  });

  it('outros tipos (ou sem rideId) seguem o fluxo padrão', () => {
    expect(rotaDoPushPassageiro({ type: 'RIDE_CANCELLED', rideId: 'c1' })).toBeNull();
    expect(rotaDoPushPassageiro({ type: 'NO_DRIVER_FOUND' })).toBeNull();
    expect(rotaDoPushPassageiro(undefined)).toBeNull();
  });
});

describe('P0-22 — "Tentar de novo" reaproveita a rota', () => {
  it('monta o prefill da cotação com origem, destino, paradas e categoria', () => {
    expect(prefillParaTentarDeNovo({
      origemEndereco: 'A', origemLat: '-23.5', origemLng: '-46.6',
      destinoEndereco: 'B', destinoLat: -23.6, destinoLng: -46.7,
      paradas: [{ endereco: 'P', lat: -23.55, lng: -46.65 }, { endereco: 'sem coord', lat: null, lng: null }],
      categoriaId: 'cat-1',
    })).toEqual({
      prefillOrigin: { address: 'A', lat: -23.5, lng: -46.6 },
      prefillDestination: { address: 'B', lat: -23.6, lng: -46.7 },
      prefillStops: [{ address: 'P', lat: -23.55, lng: -46.65 }],
      prefillCategoriaId: 'cat-1',
    });
  });

  it('sem coordenada de destino não há o que repetir', () => {
    expect(prefillParaTentarDeNovo({ destinoEndereco: 'B' })).toBeNull();
    expect(prefillParaTentarDeNovo(null)).toBeNull();
  });
});
