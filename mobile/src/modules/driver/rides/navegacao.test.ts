import { alvoNavegacao, decodificarPolyline, urlNavegacao } from './navegacao';

const ride = {
  status: 'MOTORISTA_A_CAMINHO', origemEndereco: 'Rua A, 1', origemLat: -21.1, origemLng: -48.9,
  destinoEndereco: 'Rua B, 2', destinoLat: -21.2, destinoLng: -48.8,
  paradas: [{ endereco: 'Rua P, 3', lat: -21.15, lng: -48.85, concluidaAt: null as string | null }],
};

describe('F5-08 — navegação até embarque, paradas e destino', () => {
  it('antes do embarque vai ao embarque; em viagem à parada pendente e depois ao destino (antes: sempre o embarque)', () => {
    expect(alvoNavegacao(ride)).toMatchObject({ rotulo: 'Embarque', ponto: { lat: -21.1, lng: -48.9 } });
    expect(alvoNavegacao({ ...ride, status: 'EM_ANDAMENTO' })).toMatchObject({ rotulo: 'Parada 1', ponto: { lat: -21.15, lng: -48.85 } });
    const concluida = { ...ride, status: 'EM_ANDAMENTO', paradas: [{ ...ride.paradas[0], concluidaAt: '2026-11-05T10:00:00Z' }] };
    expect(alvoNavegacao(concluida)).toMatchObject({ rotulo: 'Destino', ponto: { lat: -21.2, lng: -48.8 } });
  });

  it('URLs dos apps por coordenada, ou pelo endereço sem coordenada', () => {
    const alvo = alvoNavegacao({ ...ride, status: 'EM_ANDAMENTO', paradas: [] });
    expect(urlNavegacao(alvo, 'waze')).toBe('https://waze.com/ul?ll=-21.2,-48.8&navigate=yes');
    expect(urlNavegacao({ ...alvo, ponto: null }, 'google')).toBe('https://www.google.com/maps/search/?api=1&query=Rua%20B%2C%202');
  });

  it('decodifica a polyline do Google (exemplo da documentação)', () => {
    expect(decodificarPolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      { latitude: 38.5, longitude: -120.2 }, { latitude: 40.7, longitude: -120.95 }, { latitude: 43.252, longitude: -126.453 },
    ]);
    expect(decodificarPolyline(null)).toEqual([]);
  });
});
