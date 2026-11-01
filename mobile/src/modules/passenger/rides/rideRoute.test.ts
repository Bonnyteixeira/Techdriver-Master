import { MAX_PARADAS, paradasParaPayload, pontosDaPolyline, decodePolyline } from './rideRoute';

const A = { address: 'Origem', lat: -21.13, lng: -48.97 };
const P1 = { address: 'Parada 1', lat: -21.135, lng: -48.975 };
const B = { address: 'Destino', lat: -21.14, lng: -48.98 };

describe('P0-14 — paradas no contrato do backend', () => {
  it('envia `endereco` (ParadaDto), nunca `address`', () => {
    const [p] = paradasParaPayload([P1]);
    expect(p).toEqual({ endereco: 'Parada 1', lat: -21.135, lng: -48.975 });
    expect(p).not.toHaveProperty('address');
  });

  it(`nunca envia mais que ${MAX_PARADAS} paradas`, () => {
    expect(paradasParaPayload([P1, P1, P1, P1])).toHaveLength(MAX_PARADAS);
  });
});

describe('P0-14 — paradas na polyline', () => {
  const rotaDireta = { pontos: [{ latitude: 1, longitude: 1 }, { latitude: 2, longitude: 2 }], incluiParadas: false };

  it('sem paradas, usa a rota calculada', () => {
    expect(pontosDaPolyline(A, [], B, rotaDireta)).toBe(rotaDireta.pontos);
  });

  it('com paradas, descarta a rota origem→destino direta e passa pela parada', () => {
    const linha = pontosDaPolyline(A, [P1], B, rotaDireta);
    expect(linha).toEqual([
      { latitude: A.lat, longitude: A.lng },
      { latitude: P1.lat, longitude: P1.lng },
      { latitude: B.lat, longitude: B.lng },
    ]);
  });

  it('com paradas, usa a rota quando ela foi calculada passando por elas', () => {
    const rotaComParadas = { ...rotaDireta, incluiParadas: true };
    expect(pontosDaPolyline(A, [P1], B, rotaComParadas)).toBe(rotaComParadas.pontos);
  });

  it('decodifica polyline do Google', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      { latitude: 38.5, longitude: -120.2 },
      { latitude: 40.7, longitude: -120.95 },
      { latitude: 43.252, longitude: -126.453 },
    ].map((p) => ({ latitude: expect.closeTo(p.latitude, 5), longitude: expect.closeTo(p.longitude, 5) })));
  });
});
