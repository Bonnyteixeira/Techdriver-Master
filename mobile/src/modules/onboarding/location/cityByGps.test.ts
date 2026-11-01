// COMP-F0-01 — cidade sugerida por GPS, só entre as atendidas.
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));

import * as Location from 'expo-location';
import { casarCidade, detectarCidadePorGps } from './cityByGps';

const mockLocation = Location as unknown as Record<string, jest.Mock>;

const locs = [
  { pais: 'BR', estado: 'SP', cidade: 'Catanduva', tenantId: 't-cat', tenantName: 'Cat' },
  { pais: 'BR', estado: 'SP', cidade: 'São José do Rio Preto', tenantId: 't-rp', tenantName: 'RP' },
  { pais: 'BR', estado: 'MG', cidade: 'Catanduva', tenantId: 't-mg', tenantName: 'MG fictícia' },
];

describe('COMP-F0-01 — casarCidade', () => {
  it('casa ignorando acento/caixa e com UF por sigla', () => {
    expect(casarCidade(locs, { city: 'sao jose do rio preto', region: 'SP', isoCountryCode: 'BR' })?.tenantId).toBe('t-rp');
  });
  it('desambigua pelo estado (nome por extenso)', () => {
    expect(casarCidade(locs, { city: 'Catanduva', region: 'Minas Gerais', isoCountryCode: 'BR' })?.tenantId).toBe('t-mg');
    expect(casarCidade(locs, { city: 'Catanduva', region: 'São Paulo', isoCountryCode: 'BR' })?.tenantId).toBe('t-cat');
  });
  it('usa subregion quando city vem vazio (comum no Android)', () => {
    expect(casarCidade(locs, { city: null, subregion: 'Catanduva', region: 'SP' })?.tenantId).toBe('t-cat');
  });
  it('cidade não atendida → null', () => {
    expect(casarCidade(locs, { city: 'Campinas', region: 'SP' })).toBeNull();
  });
});

describe('COMP-F0-01 — detectarCidadePorGps', () => {
  it('sem permissão não quebra: pede a escolha manual', async () => {
    mockLocation.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await expect(detectarCidadePorGps(locs)).resolves.toEqual(expect.objectContaining({ status: 'sem_permissao' }));
  });
  it('com permissão e cidade atendida → sugere a operação', async () => {
    mockLocation.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockLocation.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: -21.1, longitude: -48.9 } });
    mockLocation.reverseGeocodeAsync.mockResolvedValue([{ city: 'Catanduva', region: 'SP', isoCountryCode: 'BR' }]);
    const r = await detectarCidadePorGps(locs);
    expect(r).toEqual({ status: 'encontrada', location: locs[0] });
  });
});
