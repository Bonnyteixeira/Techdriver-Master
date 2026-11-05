import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import {
  DynamicFareRule, DynamicFareStatus, DynamicFareApplication, DynamicFareChargeType,
  DynamicFareGeoScope, DynamicFareTenantConfig, DynamicFareCombineMode,
} from './entities/dynamic-fare-rule.entity';
import { Geofence, GeofenceStatus, GeofenceTipoDesenho } from '../geofences/entities/geofence.entity';
import { AuditLog } from '../audit-logs/entities/audit-log.entity';
import { MetricsService } from '../observability/metrics.service';
import { AuditLogsSealerService } from '../audit-logs/audit-logs-sealer.service';
import { DynamicFaresService, indiceDeDemanda } from './dynamic-fares.service';
import { Role } from '../roles/roles.enum';

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };
const QUINTA_22H = new Date('2026-07-30T22:00:00'); // getDay() === 4

// repos mockados
const ruleRepo: any = {
  findOne: jest.fn(), find: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x),
  update: jest.fn().mockResolvedValue({ affected: 1 }), delete: jest.fn(),
  merge: jest.fn((t: any, ...s: any[]) => Object.assign(t, ...s)),
  createQueryBuilder: jest.fn(),
};
const configRepo: any = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn() };
const geoRepo: any = { find: jest.fn().mockResolvedValue([]) };
const auditRepo: any = { save: jest.fn().mockResolvedValue({ id: 'a1' }), create: jest.fn((x: any) => x) };
const metrics: any = {
  startDynamicFareCalc: () => () => undefined,
  observeDynamicFareRulesLoaded: jest.fn(), observeDynamicFareMatches: jest.fn(),
  incDynamicFareAuditFailure: jest.fn(), incDynamicFareCacheOp: jest.fn(),
  setDynamicFareHashChainOk: jest.fn(), setDynamicFareReconciliationOk: jest.fn(),
  setAuditLogUnsealed: jest.fn(),
};
const sealer: any = { kick: jest.fn() };

// transação: cb recebe um EntityManager que roteia getRepository por classe
const mockEm = {
  getRepository: (cls: any) => {
    if (cls === DynamicFareRule) return ruleRepo;
    if (cls === DynamicFareTenantConfig) return configRepo;
    if (cls === AuditLog) return auditRepo;
    return ruleRepo;
  },
};
ruleRepo.manager = { transaction: (cb: any) => cb(mockEm) };
configRepo.manager = { transaction: (cb: any) => cb(mockEm) };

async function build(): Promise<DynamicFaresService> {
  const mod: TestingModule = await Test.createTestingModule({
    providers: [
      DynamicFaresService,
      { provide: getRepositoryToken(DynamicFareRule), useValue: ruleRepo },
      { provide: getRepositoryToken(DynamicFareTenantConfig), useValue: configRepo },
      { provide: getRepositoryToken(Geofence), useValue: geoRepo },
      { provide: MetricsService, useValue: metrics },
      { provide: AuditLogsSealerService, useValue: sealer },
    ],
  }).compile();
  return mod.get(DynamicFaresService);
}

const baseRule = (over: any = {}) => ({
  id: 'r1', tenantId: 'tenant-A', status: DynamicFareStatus.ATIVO,
  dias: [], horarios: [], aplicacao: DynamicFareApplication.TODAS, categoriasIds: [],
  prioridade: 0, geofenceIds: [], geoEscopo: DynamicFareGeoScope.QUALQUER, ...over,
});

describe('DynamicFaresService — isolamento multi-tenant + auditoria transacional', () => {
  let service: DynamicFaresService;
  beforeEach(async () => {
    jest.clearAllMocks();
    ruleRepo.update.mockResolvedValue({ affected: 1 });
    configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', modoCombinacao: DynamicFareCombineMode.SOMA });
    auditRepo.save.mockResolvedValue({ id: 'a1' });
    service = await build();
  });

  it('create nega criação em tenant diferente do requester', async () => {
    await expect(service.create('tenant-B', {} as any, franquiaA)).rejects.toThrow(ForbiddenException);
    expect(ruleRepo.save).not.toHaveBeenCalled();
  });
  it('update nega edição de regra de outro tenant', async () => {
    ruleRepo.findOne.mockResolvedValue(baseRule());
    await expect(service.update('r1', {} as any, franquiaB)).rejects.toThrow(ForbiddenException);
    expect(ruleRepo.update).not.toHaveBeenCalled();
  });
  it('toggleActive/remove/duplicate negam tenant diferente', async () => {
    ruleRepo.findOne.mockResolvedValue(baseRule());
    await expect(service.toggleActive('r1', franquiaB)).rejects.toThrow(ForbiddenException);
    await expect(service.remove('r1', franquiaB)).rejects.toThrow(ForbiddenException);
    await expect(service.duplicate('r1', franquiaB)).rejects.toThrow(ForbiddenException);
    expect(ruleRepo.delete).not.toHaveBeenCalled();
  });
  it('MASTER_ADMIN cria em qualquer tenant', async () => {
    ruleRepo.save.mockResolvedValue(baseRule({ tenantId: 'tenant-B' }));
    await expect(service.create('tenant-B', { nome: 'x' } as any, matriz)).resolves.toBeDefined();
  });

  it('update NUNCA reatribui tenant_id, mesmo com dto.tenantId', async () => {
    ruleRepo.findOne.mockResolvedValue(baseRule());
    await service.update('r1', { tenantId: 'tenant-B', nome: 'x' } as any, matriz);
    const patch = ruleRepo.update.mock.calls.at(-1)?.[1] ?? {};
    expect(patch).not.toHaveProperty('tenantId');
    expect(Object.keys(patch)).toEqual(['nome']);
  });
  it('update só persiste os campos enviados (whitelist)', async () => {
    ruleRepo.findOne.mockResolvedValue(baseRule({ dias: ['Segunda-feira'] }));
    await service.update('r1', { horarios: [{ id: 'h', horaInicio: '10:00', horaFim: '12:00', percentual: 5 }] } as any, matriz);
    const patch = ruleRepo.update.mock.calls.at(-1)?.[1] ?? {};
    expect(Object.keys(patch)).toEqual(['horarios']);
  });

  it('toda mutação grava auditoria (na mesma transação)', async () => {
    ruleRepo.findOne.mockResolvedValue(baseRule());
    ruleRepo.save.mockResolvedValue(baseRule());
    await service.create('tenant-A', { nome: 'n' } as any, { ...matriz, ip: '10.0.0.9' });
    await service.update('r1', { nome: 'n2' } as any, { ...matriz, ip: '10.0.0.9' });
    await service.toggleActive('r1', { ...matriz, ip: '10.0.0.9' });
    await service.remove('r1', { ...matriz, ip: '10.0.0.9' });
    await service.duplicate('r1', { ...matriz, ip: '10.0.0.9' });
    const actions = auditRepo.create.mock.calls.map((c: any[]) => c[0].action);
    expect(actions).toEqual([
      'DYNAMIC_FARE_RULE_CREATED', 'DYNAMIC_FARE_RULE_UPDATED', 'DYNAMIC_FARE_RULE_TOGGLED',
      'DYNAMIC_FARE_RULE_DELETED', 'DYNAMIC_FARE_RULE_DUPLICATED',
    ]);
    expect(auditRepo.create.mock.calls.every((c: any[]) => c[0].resource === 'dynamic_fare_rules' && c[0].ip === '10.0.0.9')).toBe(true);
  });

  it('Achado 2 — falha de auditoria faz a mutação lançar (rollback)', async () => {
    ruleRepo.findOne.mockResolvedValue(baseRule());
    auditRepo.save.mockRejectedValueOnce(new Error('audit db down'));
    await expect(service.update('r1', { nome: 'x' } as any, matriz)).rejects.toThrow('audit db down');
    expect(metrics.incDynamicFareAuditFailure).toHaveBeenCalled();
  });
});

describe('DynamicFaresService.calcular — motor (Achados 5/6/7/8)', () => {
  let service: DynamicFaresService;
  beforeEach(async () => {
    jest.clearAllMocks();
    configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', modoCombinacao: DynamicFareCombineMode.SOMA });
    geoRepo.find.mockResolvedValue([]);
    service = await build();
  });

  it('soma o percentual de uma regra cujo dia e janela batem', async () => {
    ruleRepo.find.mockResolvedValue([baseRule({ dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 30 }] })]);
    const r = await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H });
    expect(r.percentual).toBe(30);
    expect(r.fixo).toBe(0);
  });
  it('não aplica fora da janela nem em dia diferente', async () => {
    ruleRepo.find.mockResolvedValue([baseRule({ dias: ['Quinta-feira'], horarios: [{ horaInicio: '06:00', horaFim: '09:00', percentual: 30 }] })]);
    expect((await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H })).percentual).toBe(0);
  });
  it('janela que cruza a meia-noite (wraparound)', async () => {
    ruleRepo.find.mockResolvedValue([baseRule({ dias: ['Quinta-feira'], horarios: [{ horaInicio: '22:00', horaFim: '05:00', percentual: 25 }] })]);
    expect((await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H })).percentual).toBe(25);
  });
  it('Achado 6 — valor FIXO e MISTO', async () => {
    ruleRepo.find.mockResolvedValue([
      baseRule({ id: 'f', dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 0, tipo: DynamicFareChargeType.FIXO, valorFixo: 5 }] }),
      baseRule({ id: 'm', dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 10, tipo: DynamicFareChargeType.MISTO, valorFixo: 2 }] }),
    ]);
    const r = await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H });
    expect(r.percentual).toBe(10);
    expect(r.fixo).toBe(7);
  });
  it('Achado 5 — modo PRIORIDADE: só a(s) regra(s) de maior prioridade', async () => {
    configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', modoCombinacao: DynamicFareCombineMode.PRIORIDADE });
    ruleRepo.find.mockResolvedValue([
      baseRule({ id: 'lo', prioridade: 1, dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 10 }] }),
      baseRule({ id: 'hi', prioridade: 5, dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 40 }] }),
    ]);
    expect((await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H })).percentual).toBe(40);
  });
  it('Achado 7 — geo ORIGEM: só aplica se a origem está na cerca', async () => {
    ruleRepo.find.mockResolvedValue([baseRule({
      dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 20 }],
      geoEscopo: DynamicFareGeoScope.ORIGEM, geofenceIds: ['g1'],
    })]);
    geoRepo.find.mockResolvedValue([{
      id: 'g1', status: GeofenceStatus.ATIVA, tipoDesenho: GeofenceTipoDesenho.POLIGONO,
      poligono: [{ lat: 0, lng: 0 }, { lat: 0, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 0 }],
    }]);
    const dentro = await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H, origem: { lat: 1, lng: 1 } });
    const fora = await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H, origem: { lat: 9, lng: 9 } });
    expect(dentro.percentual).toBe(20);
    expect(fora.percentual).toBe(0);
  });
  it('cache — 2ª chamada idêntica no mesmo minuto é hit', async () => {
    ruleRepo.find.mockResolvedValue([baseRule({ dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 15 }] })]);
    await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H });
    await service.calcular({ tenantId: 'tenant-A', at: QUINTA_22H });
    expect(ruleRepo.find).toHaveBeenCalledTimes(1);
    expect(metrics.incDynamicFareCacheOp).toHaveBeenCalledWith('hit');
  });
  it('calcularAcrescimoTotal (back-compat) devolve só o percentual', async () => {
    ruleRepo.find.mockResolvedValue([baseRule({ dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 12 }] })]);
    expect(await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H)).toBe(12);
  });
});

describe('DynamicFaresService.list — keyset pagination (Achado 4)', () => {
  let service: DynamicFaresService;
  beforeEach(async () => { jest.clearAllMocks(); service = await build(); });
  it('devolve nextCursor quando há mais que o limite', async () => {
    const rows = Array.from({ length: 6 }, (_, i) => baseRule({ id: `r${i}`, createdAt: new Date(2026, 0, 10 - i) }));
    const qb: any = { orderBy: () => qb, addOrderBy: () => qb, limit: () => qb, where: () => qb, andWhere: () => qb, getMany: async () => rows };
    ruleRepo.createQueryBuilder.mockReturnValue(qb);
    const r = await service.list('tenant-A', { limit: 5 });
    expect(r.items).toHaveLength(5);
    expect(r.nextCursor).toBeTruthy();
  });
});

// F2-12 — tarifa dinâmica por demanda (pedidos aguardando ÷ motoristas online).
describe('DynamicFaresService.calcular — F2-12 dinâmica por demanda', () => {
  let service: DynamicFaresService;
  const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const regraDemanda = (demandaMinima: number | null, percentual = 20) => baseRule({
    dias: [...DIAS], horarios: [{ horaInicio: '00:00', horaFim: '23:59', percentual }], demandaMinima,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', modoCombinacao: DynamicFareCombineMode.SOMA });
    geoRepo.find.mockResolvedValue([]);
    ruleRepo.manager.query = jest.fn();
    service = await build();
  });

  it('índice: pedidos ÷ online; ninguém online com pedido esperando = escassez total', () => {
    expect(indiceDeDemanda(6, 4)).toBe(1.5);
    expect(indiceDeDemanda(0, 4)).toBe(0);
    expect(indiceDeDemanda(3, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(indiceDeDemanda(0, 0)).toBe(0);
  });

  it('regra com demanda mínima só vale quando o índice do tenant alcança o mínimo', async () => {
    ruleRepo.find.mockResolvedValue([regraDemanda(1.5)]);
    ruleRepo.manager.query.mockResolvedValueOnce([{ pedidos: '8', online: '4' }]); // índice 2
    const alta = await service.calcular({ tenantId: 'tenant-A', at: new Date() });
    expect(alta.percentual).toBe(20);
    expect(alta.indiceDemanda).toBe(2);
    const [sql, params] = ruleRepo.manager.query.mock.calls[0];
    expect(sql).toContain("status IN ('SOLICITADA', 'BUSCANDO_MOTORISTA')");
    expect(sql).toContain("online_status = 'ONLINE'");
    expect(params).toEqual(['tenant-A', 15]);

    const outro = await build();
    ruleRepo.manager.query.mockResolvedValueOnce([{ pedidos: '2', online: '4' }]); // índice 0,5
    expect((await outro.calcular({ tenantId: 'tenant-A', at: new Date() })).percentual).toBe(0);
  });

  it('regra sem demanda mínima não consulta a demanda (comportamento de antes)', async () => {
    ruleRepo.find.mockResolvedValue([regraDemanda(null, 10)]);
    const r = await service.calcular({ tenantId: 'tenant-A', at: new Date() });
    expect(r.percentual).toBe(10);
    expect(ruleRepo.manager.query).not.toHaveBeenCalled();
    expect(r).not.toHaveProperty('indiceDemanda');
  });

  it('agendamento (horário longe de agora) nunca usa a demanda de hoje', async () => {
    ruleRepo.find.mockResolvedValue([regraDemanda(1)]);
    const amanha = new Date(Date.now() + 24 * 3_600_000);
    const r = await service.calcular({ tenantId: 'tenant-A', at: amanha });
    expect(r.percentual).toBe(0);
    expect(ruleRepo.manager.query).not.toHaveBeenCalled();
  });

  it('índice em cache curto: duas cotações seguidas consultam o banco uma vez', async () => {
    ruleRepo.manager.query.mockResolvedValue([{ pedidos: '1', online: '1' }]);
    await service.indiceDemanda('tenant-A');
    await service.indiceDemanda('tenant-A');
    expect(ruleRepo.manager.query).toHaveBeenCalledTimes(1);
  });
});
