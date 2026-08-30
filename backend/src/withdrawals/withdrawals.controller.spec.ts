import { Test, TestingModule } from '@nestjs/testing';
import { WithdrawalsController } from './withdrawals.controller';
import { WithdrawalsService } from './withdrawals.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = {
  solicitar: jest.fn(), list: jest.fn(), stats: jest.fn(), marcarEmAnalise: jest.fn(),
  aprovar: jest.fn(), rejeitar: jest.fn(), processar: jest.fn(), marcarPago: jest.fn(),
  solicitarComoMotorista: jest.fn(), listMinhas: jest.fn(),
};
const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
const driver = { role: Role.DRIVER, tenantId: 't1', sub: 'driver-user-1' };

describe('WithdrawalsController', () => {
  let controller: WithdrawalsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WithdrawalsController],
      providers: [{ provide: WithdrawalsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get(WithdrawalsController);
    jest.clearAllMocks();
  });

  it('solicitar repassa dto e user pro service', async () => {
    mockSvc.solicitar.mockResolvedValue({ id: 's1' });
    const dto = { driverId: 'mot-1', amount: 100 };
    const result = await controller.solicitar(dto as any, user);
    expect(mockSvc.solicitar).toHaveBeenCalledWith(dto, user);
    expect(result).toEqual({ success: true, message: 'Saque solicitado', data: { id: 's1' } });
  });

  it('solicitarComoMotorista resolve o saque do motorista logado, sem driverId no body', async () => {
    mockSvc.solicitarComoMotorista.mockResolvedValue({ id: 's1', driverId: 'mot-1' });
    const dto = { amount: 150, pixKey: 'chave@x.com' };
    const result = await controller.solicitarComoMotorista(dto as any, driver);
    expect(mockSvc.solicitarComoMotorista).toHaveBeenCalledWith('driver-user-1', 150, 'chave@x.com');
    expect(result).toEqual({ success: true, message: 'Saque solicitado', data: { id: 's1', driverId: 'mot-1' } });
  });

  it('listMinhas resolve as solicitações do motorista logado', async () => {
    mockSvc.listMinhas.mockResolvedValue({ data: [{ id: 's1' }], meta: { total: 1 } });
    const result = await controller.listMinhas(driver, undefined, 1, 20);
    expect(mockSvc.listMinhas).toHaveBeenCalledWith('driver-user-1', undefined, 1, 20);
    expect(result).toEqual({ success: true, data: [{ id: 's1' }], meta: { total: 1 } });
  });

  it('list repassa filtros e paginação', async () => {
    mockSvc.list.mockResolvedValue({ data: [], meta: {} });
    await controller.list(user, 't2', undefined, 2, 10);
    expect(mockSvc.list).toHaveBeenCalledWith(user, 't2', undefined, 2, 10);
  });

  it('aprovar/rejeitar/processar/pagar repassam id e user', async () => {
    mockSvc.aprovar.mockResolvedValue({ id: 's1' });
    mockSvc.rejeitar.mockResolvedValue({ id: 's1' });
    mockSvc.processar.mockResolvedValue({ id: 's1' });
    mockSvc.marcarPago.mockResolvedValue({ id: 's1' });

    await controller.aprovar('s1', user);
    await controller.rejeitar('s1', { motivo: 'x', mfaCode: '123456' }, user);
    await controller.processar('s1', user);
    await controller.pagar('s1', '123456', user, '203.0.113.7');

    expect(mockSvc.aprovar).toHaveBeenCalledWith('s1', user);
    expect(mockSvc.rejeitar).toHaveBeenCalledWith('s1', 'x', user, '123456');
    expect(mockSvc.processar).toHaveBeenCalledWith('s1', user);
    // P7 (hardening): IP da requisição precisa chegar até o AuditLog no saque administrativo (operação crítica com step-up de MFA).
    expect(mockSvc.marcarPago).toHaveBeenCalledWith('s1', user, '123456', '203.0.113.7');
  });
});
