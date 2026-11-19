import { MapsService } from './maps.service';

// P0-12 / RN-042 / B-07 — rota real para a estimativa (Google Routes API).
describe('MapsService.computeRoute (Routes API)', () => {
  const config = { get: jest.fn().mockReturnValue('') };
  const settings = { findAll: jest.fn() };
  const fetchMock = jest.fn();
  const pontos = [{ lat: -21.13, lng: -48.97 }, { lat: -21.14, lng: -48.98 }, { lat: -21.16, lng: -48.99 }];
  let maps: MapsService;

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).fetch = fetchMock;
    settings.findAll.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'chave-teste' });
    maps = new MapsService(config as any, settings as any);
  });

  it('manda origem, destino e as paradas como intermediates, com a chave no header (nunca na URL)', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ routes: [{ distanceMeters: 5432, duration: '725s', polyline: { encodedPolyline: 'xyz' } }] }) });
    const r = await maps.computeRoute(pontos, 'tenant-A');
    expect(r).toEqual({ distanceKm: 5.432, durationMinutes: 13, polyline: 'xyz' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    expect(url).not.toContain('chave-teste');
    expect(init.headers['X-Goog-Api-Key']).toBe('chave-teste');
    const body = JSON.parse(init.body);
    expect(body.intermediates).toHaveLength(1);
    expect(body.intermediates[0].location.latLng).toEqual({ latitude: -21.14, longitude: -48.98 });
    expect(settings.findAll).toHaveBeenCalledWith('tenant-A');
  });

  it('API não habilitada na chave (PERMISSION_DENIED): devolve null e não insiste por 10 min', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: { status: 'PERMISSION_DENIED' } }) });
    expect(await maps.computeRoute(pontos)).toBeNull();
    expect(await maps.computeRoute(pontos)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sem chave configurada: null, sem chamada de rede (nunca haversine disfarçado de rota)', async () => {
    settings.findAll.mockResolvedValue({});
    expect(await maps.computeRoute(pontos)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('erro de rede: null', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    expect(await maps.computeRoute(pontos)).toBeNull();
  });
});

// COMP-F1-03 — busca de endereço restrita à área da franquia.
describe('MapsService.placesAutocomplete — COMP-F1-03', () => {
  const config = { get: jest.fn().mockReturnValue('') };
  const settings = { findAll: jest.fn() };
  const fetchMock = jest.fn();
  let maps: MapsService;

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).fetch = fetchMock;
    settings.findAll.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'chave-teste' });
    fetchMock.mockResolvedValue({ json: async () => ({ status: 'OK', predictions: [] }) });
    maps = new MapsService(config as any, settings as any);
  });

  it('com a área da franquia: locationrestriction retangular (sugestão fora da área não vem)', async () => {
    await maps.placesAutocomplete('rua', 's1', -21.1, -47.8, { sul: -21.3, oeste: -48, norte: -21, leste: -47.6 });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get('locationrestriction')).toBe('rectangle:-21.3,-48|-21,-47.6');
    expect(url.searchParams.get('location')).toBeNull();
  });

  it('sem chave do Google: 503 MAPS_NOT_CONFIGURED (antes: lista vazia = "Nenhum resultado")', async () => {
    settings.findAll.mockResolvedValue({});
    await expect(maps.placesAutocomplete('rua', 's1')).rejects.toMatchObject({ status: 503, response: { code: 'MAPS_NOT_CONFIGURED' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Google recusa (REQUEST_DENIED): 503 MAPS_UNAVAILABLE', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ status: 'REQUEST_DENIED', error_message: 'key inválida' }) });
    await expect(maps.placesAutocomplete('rua', 's1')).rejects.toMatchObject({ status: 503, response: { code: 'MAPS_UNAVAILABLE' } });
  });

  it('ZERO_RESULTS continua sendo lista vazia (endereço realmente não encontrado)', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ status: 'ZERO_RESULTS' }) });
    await expect(maps.placesAutocomplete('xyz', 's1')).resolves.toEqual([]);
  });

  it('sem área configurada: só o viés pela posição do passageiro (como antes)', async () => {
    await maps.placesAutocomplete('rua', 's1', -21.1, -47.8, null);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get('locationrestriction')).toBeNull();
    expect(url.searchParams.get('location')).toBe('-21.1,-47.8');
  });
});
