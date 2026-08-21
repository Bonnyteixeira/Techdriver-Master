import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SiemService } from './siem.service';
import { SiemEvent, SiemAction, SiemSeverity } from './entities/siem-event.entity';

const mockRepo = {
  create:             jest.fn(),
  save:               jest.fn(),
  createQueryBuilder: jest.fn(),
};

const makeEvent = (overrides: Partial<SiemEvent> = {}): SiemEvent => ({
  id:        'event-1',
  tenantId:  'tenant-1',
  userId:    'user-1',
  action:    SiemAction.LOGIN_SUCCESS,
  severity:  SiemSeverity.LOW,
  ip:        '192.168.1.1',
  userAgent: 'Mozilla/5.0',
  metadata:  {},
  createdAt: new Date('2025-06-15T12:00:00Z'),
  ...overrides,
} as SiemEvent);

const makeQB = (count = 0, rows: any[] = []) => {
  const qb: any = {
    andWhere: jest.fn().mockReturnThis(),
    where:    jest.fn().mockReturnThis(),
    orderBy:  jest.fn().mockReturnThis(),
    skip:     jest.fn().mockReturnThis(),
    take:     jest.fn().mockReturnThis(),
    clone:    jest.fn(),
    getCount: jest.fn().mockResolvedValue(count),
    getMany:  jest.fn().mockResolvedValue(rows),
  };
  qb.clone.mockReturnValue({ ...qb, clone: jest.fn().mockReturnValue(qb) });
  return qb;
};

describe('SiemService — doc/10 §SIEM', () => {
  let service: SiemService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SiemService,
        { provide: getRepositoryToken(SiemEvent), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<SiemService>(SiemService);
    jest.resetAllMocks();
    mockRepo.create.mockImplementation((dto: any) => dto);
  });

  // ─── emit ─────────────────────────────────────────────────────────────────

  describe('emit', () => {
    it('persiste evento com severidade resolvida automaticamente', async () => {
      const event = makeEvent();
      mockRepo.save.mockResolvedValue(event);

      const result = await service.emit({ action: SiemAction.LOGIN_SUCCESS });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ action: SiemAction.LOGIN_SUCCESS, severity: SiemSeverity.LOW }),
      );
      expect(result.action).toBe(SiemAction.LOGIN_SUCCESS);
    });

    it('LOGIN_FAILED → severidade MEDIUM automaticamente', async () => {
      const event = makeEvent({ action: SiemAction.LOGIN_FAILED, severity: SiemSeverity.MEDIUM });
      mockRepo.save.mockResolvedValue(event);

      await service.emit({ action: SiemAction.LOGIN_FAILED });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ severity: SiemSeverity.MEDIUM }),
      );
    });

    it('SUSPICIOUS_ACTIVITY → severidade HIGH automaticamente', async () => {
      const event = makeEvent({ action: SiemAction.SUSPICIOUS_ACTIVITY, severity: SiemSeverity.HIGH });
      mockRepo.save.mockResolvedValue(event);

      await service.emit({ action: SiemAction.SUSPICIOUS_ACTIVITY });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ severity: SiemSeverity.HIGH }),
      );
    });

    it('TENANT_BLOCKED → severidade HIGH automaticamente', async () => {
      const event = makeEvent({ action: SiemAction.TENANT_BLOCKED, severity: SiemSeverity.HIGH });
      mockRepo.save.mockResolvedValue(event);

      await service.emit({ action: SiemAction.TENANT_BLOCKED });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ severity: SiemSeverity.HIGH }),
      );
    });

    it('severidade explícita no DTO tem precedência sobre auto-resolve', async () => {
      const event = makeEvent({ severity: SiemSeverity.CRITICAL });
      mockRepo.save.mockResolvedValue(event);

      await service.emit({ action: SiemAction.LOGIN_FAILED, severity: SiemSeverity.CRITICAL });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ severity: SiemSeverity.CRITICAL }),
      );
    });
  });

  // ─── findAll ──────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('retorna eventos paginados', async () => {
      const events = [makeEvent(), makeEvent({ id: 'event-2' })];
      mockRepo.createQueryBuilder.mockReturnValue(makeQB(2, events));

      const result = await service.findAll();

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
    });

    it('filtra por tenantId quando fornecido', async () => {
      const qb = makeQB(1, [makeEvent()]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll('tenant-1');

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        expect.objectContaining({ tenantId: 'tenant-1' }),
      );
    });

    it('filtra por action quando fornecido', async () => {
      const qb = makeQB(1, [makeEvent()]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAll(undefined, SiemAction.LOGIN_FAILED);

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('action'),
        expect.objectContaining({ action: SiemAction.LOGIN_FAILED }),
      );
    });
  });

  // ─── findByUser / findDevicesByUser — Central de Segurança (app mobile) ───

  describe('findByUser', () => {
    it('filtra por user_id e retorna eventos paginados', async () => {
      const qb = makeQB(1, [makeEvent()]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.findByUser('user-1');

      expect(qb.where).toHaveBeenCalledWith(expect.stringContaining('user_id'), { userId: 'user-1' });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });
  });

  describe('findDevicesByUser', () => {
    it('deduplica por deviceId mantendo só o evento mais recente de cada aparelho', async () => {
      const rows = [
        makeEvent({ id: 'ev-3', action: SiemAction.BIOMETRIC_LOGIN_SUCCESS, metadata: { deviceId: 'device-abc', deviceModel: 'Samsung Galaxy S24', platform: 'Android 14' }, createdAt: new Date('2026-08-19') }),
        makeEvent({ id: 'ev-2', action: SiemAction.BIOMETRIC_LOGIN_SUCCESS, metadata: { deviceId: 'device-abc', deviceModel: 'Samsung Galaxy S24', platform: 'Android 14' }, createdAt: new Date('2026-08-10') }),
        makeEvent({ id: 'ev-1', action: SiemAction.BIOMETRIC_ENABLED, metadata: { deviceId: 'device-antigo', deviceModel: 'iPhone 15', platform: 'iOS 17' }, createdAt: new Date('2026-08-01') }),
      ];
      const qb = makeQB(0, rows);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.findDevicesByUser('user-1');

      expect(qb.andWhere).toHaveBeenCalledWith(expect.stringContaining('action'), expect.objectContaining({
        actions: [SiemAction.BIOMETRIC_ENABLED, SiemAction.BIOMETRIC_LOGIN_SUCCESS],
      }));
      expect(result).toHaveLength(2);
      const device = result.find((d) => d.deviceId === 'device-abc');
      expect(device?.deviceModel).toBe('Samsung Galaxy S24');
    });

    it('ignora eventos sem deviceId no metadata', async () => {
      const qb = makeQB(0, [makeEvent({ action: SiemAction.BIOMETRIC_ENABLED, metadata: {} })]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.findDevicesByUser('user-1');

      expect(result).toHaveLength(0);
    });
  });

  // ─── toCef / formatCefString — exportação CEF ─────────────────────────────

  describe('toCef — Common Event Format (Wazuh/Elastic/Splunk/Sentinel)', () => {
    it('produz objeto CEF com campos obrigatórios', () => {
      const cef = service.toCef(makeEvent());

      expect(cef.version).toBe('CEF:0');
      expect(cef.deviceType).toBe('TechDriver');
      expect(cef.eventId).toBe('event-1');
      expect(cef.name).toBe(SiemAction.LOGIN_SUCCESS);
    });

    it('LOW → severity CEF 3', () => {
      expect(service.toCef(makeEvent({ severity: SiemSeverity.LOW })).severity).toBe(3);
    });

    it('MEDIUM → severity CEF 5', () => {
      expect(service.toCef(makeEvent({ severity: SiemSeverity.MEDIUM })).severity).toBe(5);
    });

    it('HIGH → severity CEF 8', () => {
      expect(service.toCef(makeEvent({ severity: SiemSeverity.HIGH })).severity).toBe(8);
    });

    it('CRITICAL → severity CEF 10', () => {
      expect(service.toCef(makeEvent({ severity: SiemSeverity.CRITICAL })).severity).toBe(10);
    });

    it('extension inclui IP quando presente', () => {
      const cef = service.toCef(makeEvent({ ip: '10.0.0.1' }));
      expect(cef.extension).toContain('src=10.0.0.1');
    });

    it('extension inclui userId quando presente', () => {
      const cef = service.toCef(makeEvent({ userId: 'usr-99' }));
      expect(cef.extension).toContain('suser=usr-99');
    });

    it('extension inclui tenantId como cs1', () => {
      const cef = service.toCef(makeEvent({ tenantId: 'tenant-abc' }));
      expect(cef.extension).toContain('cs1=tenant-abc');
    });

    it('extension inclui timestamp rt', () => {
      const cef = service.toCef(makeEvent());
      expect(cef.extension).toContain('rt=');
    });
  });

  describe('formatCefString', () => {
    it('gera string CEF no formato correto pipe-delimitado', () => {
      const str = service.formatCefString(makeEvent());
      expect(str).toMatch(/^CEF:0\|TechDriver\|TechDriver Backend\|1\.0\|/);
      expect(str).toContain(SiemAction.LOGIN_SUCCESS);
    });
  });

  // ─── getStats ─────────────────────────────────────────────────────────────

  describe('getStats', () => {
    it('retorna contagens de segurança', async () => {
      const qb = makeQB(100);
      qb.clone.mockReturnValue({
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(5),
      });
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      const stats = await service.getStats('tenant-1');

      expect(stats).toHaveProperty('total');
      expect(stats).toHaveProperty('critical');
      expect(stats).toHaveProperty('loginFailed');
      expect(stats).toHaveProperty('suspicious');
    });
  });
});
