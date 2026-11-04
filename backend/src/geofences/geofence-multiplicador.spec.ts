import { GeofenceRulesService } from './geofence-rules.service';
import { Geofence, GeofenceStatus } from './entities/geofence.entity';

// RN-044 — multiplicador de tarifa da cerca (`Geofence.multiplicadorTarifa`).
const POLI = [
  { lat: -23.556, lng: -46.64 }, { lat: -23.556, lng: -46.63 },
  { lat: -23.546, lng: -46.63 }, { lat: -23.546, lng: -46.64 },
];
const DENTRO = { lat: -23.551, lng: -46.635 };
const FORA = { lat: -23.70, lng: -46.70 };

const cerca = (over: Partial<Geofence> = {}): Geofence => ({
  id: 'g1', tenantId: 'A', nome: 'Centro', descricao: null, cidadeId: 'c1',
  status: GeofenceStatus.ATIVA, tipoCobertura: 'PERSONALIZADA' as any, tipoDesenho: 'POLIGONO' as any,
  poligono: POLI, circuloCentro: null, circuloRaioMetros: 0 as any, centro: DENTRO, areaKm2: 0 as any,
  categoriasTodas: true, categoriasIds: [],
  regras: { permitirEmbarque: true, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true },
  cor: '#000', transparencia: 35, categoriaUrbana: null, tipoAreaOperacional: null,
  multiplicadorTarifa: null, prioridadeDistribuicao: null, createdAt: new Date(), updatedAt: new Date(),
  ...over,
});

describe('GeofenceRulesService.multiplicadorTarifa (RN-044)', () => {
  const metrics = { startGeofenceRuleEval: () => () => undefined, observeGeofenceRulesLoaded: jest.fn(), incGeofenceActionBlocked: jest.fn(), incGeofenceCacheOp: jest.fn() };
  const montar = (proprias: Geofence[], rede: Geofence[] = []) => {
    const qb: any = { select: () => qb, where: () => qb, andWhere: () => qb, getMany: jest.fn().mockResolvedValueOnce(proprias).mockResolvedValueOnce(rede) };
    return new GeofenceRulesService({ createQueryBuilder: () => qb } as any, metrics as any);
  };

  it('origem dentro de cerca do tenant com multiplicador: aplica o multiplicador', async () => {
    const r = await montar([cerca({ multiplicadorTarifa: '1.50' as any })]).multiplicadorTarifa('A', 'cat-1', DENTRO);
    expect(r).toEqual({ multiplicador: 1.5, cercaId: 'g1' });
  });

  it('origem fora da cerca, cerca sem multiplicador ou sem origem: neutro (1)', async () => {
    const neutro = { multiplicador: 1, cercaId: null };
    await expect(montar([cerca({ multiplicadorTarifa: 1.5 })]).multiplicadorTarifa('A', 'cat-1', FORA)).resolves.toEqual(neutro);
    await expect(montar([cerca()]).multiplicadorTarifa('A', 'cat-1', DENTRO)).resolves.toEqual(neutro);
    await expect(montar([cerca({ multiplicadorTarifa: 1.5 })]).multiplicadorTarifa('A', 'cat-1', null)).resolves.toEqual(neutro);
  });

  it('várias cercas casando: vale o MAIOR multiplicador', async () => {
    const r = await montar([
      cerca({ id: 'a', multiplicadorTarifa: 1.2 }),
      cerca({ id: 'b', multiplicadorTarifa: 1.8 }),
    ]).multiplicadorTarifa('A', 'cat-1', DENTRO);
    expect(r).toEqual({ multiplicador: 1.8, cercaId: 'b' });
  });

  it('cerca de rede (Matriz) não altera a tarifa do Franqueado', async () => {
    const r = await montar([], [cerca({ id: 'rede', tenantId: null, multiplicadorTarifa: 2 })]).multiplicadorTarifa('A', 'cat-1', DENTRO);
    expect(r).toEqual({ multiplicador: 1, cercaId: null });
  });

  it('cerca restrita a outra categoria ou com multiplicador ≤ 0 não se aplica', async () => {
    const outraCat = cerca({ id: 'x', categoriasTodas: false, categoriasIds: ['cat-exec'], multiplicadorTarifa: 1.5 });
    const zero = cerca({ id: 'y', multiplicadorTarifa: 0 });
    const r = await montar([outraCat, zero]).multiplicadorTarifa('A', 'cat-1', DENTRO);
    expect(r).toEqual({ multiplicador: 1, cercaId: null });
  });
});
