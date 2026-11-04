import { UnprocessableEntityException } from '@nestjs/common';
import { GeofenceRulesService } from './geofence-rules.service';
import { Geofence, GeofenceCategoriaUrbana, GeofenceStatus } from './entities/geofence.entity';

// RN-043 / P0-13 — área de cobertura da franquia (validada já na estimativa).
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

describe('GeofenceRulesService.cobertura (RN-043)', () => {
  const metrics = { startGeofenceRuleEval: () => () => undefined, observeGeofenceRulesLoaded: jest.fn(), incGeofenceActionBlocked: jest.fn(), incGeofenceCacheOp: jest.fn() };
  // getMany é chamado 2x (próprias, rede): a 1ª devolve as do tenant, a 2ª as de rede.
  const montar = (proprias: Geofence[], rede: Geofence[] = []) => {
    const qb: any = { select: () => qb, where: () => qb, andWhere: () => qb, getMany: jest.fn().mockResolvedValueOnce(proprias).mockResolvedValueOnce(rede) };
    return new GeofenceRulesService({ createQueryBuilder: () => qb } as any, metrics as any);
  };

  it('franquia sem cerca de atendimento: NAO_CONFIGURADA (não bloqueia tenant legado)', async () => {
    await expect(montar([]).assertCobertura('A', FORA)).resolves.toBe('NAO_CONFIGURADA');
  });

  it('origem dentro da cerca da franquia: DENTRO', async () => {
    await expect(montar([cerca()]).assertCobertura('A', DENTRO)).resolves.toBe('DENTRO');
  });

  it('origem fora de toda cerca da franquia: 422 FORA_DA_AREA_DE_COBERTURA', async () => {
    const p = montar([cerca()]).assertCobertura('A', FORA);
    await expect(p).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(montar([cerca()]).assertCobertura('A', FORA)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'FORA_DA_AREA_DE_COBERTURA' }) });
  });

  it('cerca "sem embarque" (restrição), Zona Urbana/Área Operacional e cerca de rede NÃO definem cobertura', async () => {
    const restricao = cerca({ regras: { permitirEmbarque: false, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true } });
    const zona = cerca({ id: 'z', categoriaUrbana: GeofenceCategoriaUrbana.ZONA_URBANA });
    const rede = cerca({ id: 'r', tenantId: null });
    await expect(montar([restricao, zona], [rede]).cobertura('A', FORA)).resolves.toBe('NAO_CONFIGURADA');
  });

  it('sem coordenada de origem com cobertura configurada: FORA (não deixa passar)', async () => {
    await expect(montar([cerca()]).cobertura('A', null)).resolves.toBe('FORA');
  });
});
