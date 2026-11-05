import { RotaEstimativaService, estimativaLinhaReta, etaChegadaMotorista, FATOR_ROTA_LINHA_RETA } from './rota-estimativa.service';
import { haversineKm } from '../../common/utils/haversine.util';

// RN-042 (parte estimativa) — rota real com paradas, ou fallback DECLARADO.
describe('RotaEstimativaService (RN-042)', () => {
  const A = { lat: -21.13, lng: -48.97 };
  const P = { lat: -21.14, lng: -48.975 };
  const B = { lat: -21.16, lng: -48.99 };

  it('usa a rota real (Google Routes) passando pelas paradas quando disponível', async () => {
    const maps = { computeRoute: jest.fn().mockResolvedValue({ distanceKm: 5.43, durationMinutes: 12, polyline: 'abc' }) };
    const svc = new RotaEstimativaService(maps as any);
    const r = await svc.calcular('tenant-A', [A, P, B]);
    expect(maps.computeRoute).toHaveBeenCalledWith([A, P, B], 'tenant-A');
    expect(r).toEqual({ distanciaKm: 5.4, tempoMin: 12, fonteRota: 'ROTA_REAL', polyline: 'abc' });
  });

  it('sem rota real (API não habilitada — B-07): fallback linha reta × fator, declarado na resposta', async () => {
    const maps = { computeRoute: jest.fn().mockResolvedValue(null) };
    const r = await new RotaEstimativaService(maps as any).calcular('tenant-A', [A, P, B]);
    const reta = haversineKm(A.lat, A.lng, P.lat, P.lng) + haversineKm(P.lat, P.lng, B.lat, B.lng);
    expect(r.fonteRota).toBe('ESTIMATIVA_LINHA_RETA');
    expect(r.distanciaKm).toBeCloseTo(reta * FATOR_ROTA_LINHA_RETA, 1);
    expect(r.distanciaKm).toBeGreaterThan(+reta.toFixed(1)); // antes: linha reta crua, subestimava a rota
    expect(r.polyline).toBeNull();
  });

  it('erro do Google também cai no fallback (nunca derruba a estimativa)', async () => {
    const maps = { computeRoute: jest.fn().mockRejectedValue(new Error('timeout')) };
    const r = await new RotaEstimativaService(maps as any).calcular('tenant-A', [A, B]);
    expect(r.fonteRota).toBe('ESTIMATIVA_LINHA_RETA');
  });

  it('mesmos pontos em sequência (troca de categoria) reaproveitam a rota — uma chamada ao Google', async () => {
    const maps = { computeRoute: jest.fn().mockResolvedValue({ distanceKm: 3, durationMinutes: 7, polyline: null }) };
    const svc = new RotaEstimativaService(maps as any);
    await svc.calcular('tenant-A', [A, B]);
    await svc.calcular('tenant-A', [A, B]);
    expect(maps.computeRoute).toHaveBeenCalledTimes(1);
  });

  it('tempo do fallback a 30 km/h sobre a distância ajustada', () => {
    const r = estimativaLinhaReta([A, B]);
    expect(r.tempoMin).toBe(Math.round((r.distanciaKm / 30) * 60));
  });
});

// F2-07 — ETA de chegada do motorista (não a duração da viagem).
describe('etaChegadaMotorista (F2-07)', () => {
  it('distância em linha reta × fator, a 30 km/h, no mínimo 1 min, declarando a fonte', () => {
    expect(etaChegadaMotorista(2)).toEqual({ minutos: 5, distanciaKm: 2.6, fonte: 'ESTIMATIVA_LINHA_RETA' });
    expect(etaChegadaMotorista(0)).toEqual({ minutos: 1, distanciaKm: 0, fonte: 'ESTIMATIVA_LINHA_RETA' });
  });

  it('sem motorista no raio (null/undefined/inválido) → null, nunca um tempo inventado', () => {
    expect(etaChegadaMotorista(null)).toBeNull();
    expect(etaChegadaMotorista(undefined)).toBeNull();
    expect(etaChegadaMotorista(Number.POSITIVE_INFINITY)).toBeNull();
  });
});
