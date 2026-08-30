import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RideEventsService } from './ride-events.service';
import { RideEvent } from './entities/ride-event.entity';
import { EventsGateway } from '../events/events.gateway';

const mockRepo = {
  create: jest.fn((v) => v),
  save: jest.fn(),
  find: jest.fn(),
};

const mockEventsGateway = {
  broadcastToRide: jest.fn(),
  broadcastToTenantOps: jest.fn(),
};

describe('RideEventsService', () => {
  let service: RideEventsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RideEventsService,
        { provide: getRepositoryToken(RideEvent), useValue: mockRepo },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();
    service = module.get<RideEventsService>(RideEventsService);
  });

  // Achado real da certificação (Item 04): sem broadcastToTenant, o Painel
  // Master nunca recebia nenhum evento de ciclo de vida da corrida (ele
  // nunca dá `ride.join` numa corrida específica) e dependia 100% de
  // polling. Este teste trava a regra: todo evento tem que ir pras DUAS
  // salas, sempre junto com a persistência em ride_events.
  it('persiste o evento e emite pra sala da corrida E pra sala operacional do tenant (TD-A11)', async () => {
    mockRepo.save.mockResolvedValue({ id: 'evt-1', rideId: 'corrida-1', event: 'DRIVER_ARRIVED' });

    await service.registrar({
      rideId: 'corrida-1', tenantId: 'tenant-catanduva', event: 'DRIVER_ARRIVED',
      latitude: -21.13, longitude: -48.97,
    });

    expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ rideId: 'corrida-1', event: 'DRIVER_ARRIVED' }));
    expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith(
      'corrida-1', 'DRIVER_ARRIVED', expect.objectContaining({ corridaId: 'corrida-1', tenantId: 'tenant-catanduva' }),
    );
    expect(mockEventsGateway.broadcastToTenantOps).toHaveBeenCalledWith(
      'tenant-catanduva', 'DRIVER_ARRIVED', expect.objectContaining({ corridaId: 'corrida-1', tenantId: 'tenant-catanduva' }),
    );
  });

  it('nunca emite sem persistir antes (ordem: banco → websocket)', async () => {
    const order: string[] = [];
    mockRepo.save.mockImplementation(async () => { order.push('save'); return { id: 'evt-1' }; });
    mockEventsGateway.broadcastToTenantOps.mockImplementation(() => order.push('broadcast'));

    await service.registrar({ rideId: 'corrida-1', tenantId: 'tenant-A', event: 'RIDE_STARTED' });

    expect(order).toEqual(['save', 'broadcast']);
  });
});
