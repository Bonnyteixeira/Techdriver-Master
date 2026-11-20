import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Test, TestingModule } from '@nestjs/testing';
import { WithdrawalsController } from './withdrawals.controller';
import { WithdrawalsService } from './withdrawals.service';
import { SaqueAutomaticoService } from './saque-automatico.service';
import { WithdrawalStatus } from './entities/withdrawal-request.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = {
  solicitar: jest.fn(), list: jest.fn(), stats: jest.fn(), marcarEmAnalise: jest.fn(),
  aprovar: jest.fn(), rejeitar: jest.fn(), processar: jest.fn(), marcarPago: jest.fn(),
  solicitarComoMotorista: jest.fn(), listMinhas: jest.fn(),
};
const mockSaque = { solicitarComoMotorista: jest.fn(), elegibilidadeComoMotorista: jest.fn() };
const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
const driver = { role: Role.DRIVER, tenantId: 't1', sub: 'driver-user-1' };

describe('WithdrawalsController', () => {
  let controller: WithdrawalsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WithdrawalsController],
      providers: [{ provide: WithdrawalsService, useValue: mockSvc }, { provide: SaqueAutomaticoService, useValue: mockSaque }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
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

  it('Sacar (motorista) usa o fluxo AUTOMÁTICO; pixKey do body é ignorada; header Idempotency-Key tem precedência', async () => {
    mockSaque.solicitarComoMotorista.mockResolvedValue({ id: 's1', amount: '150', status: WithdrawalStatus.PROCESSANDO, automatico: true, destinoMascarado: 'Pix ***.982.247-**', gatewayStatus: 'PENDING', pixKey: '52998224725' });
    const dto = { amount: 150, pixKey: 'chave-digitada@x.com', idempotencyKey: 'body-key' };
    const result = await controller.solicitarComoMotorista(dto as any, driver, 'header-key');
    expect(mockSaque.solicitarComoMotorista).toHaveBeenCalledWith('driver-user-1', 150, 'header-key');
    expect(mockSvc.solicitarComoMotorista).not.toHaveBeenCalled();
    expect(result.message).toBe('Saque em processamento no gateway');
    // Motorista só vê o destino mascarado — chave completa nunca volta na resposta.
    expect(result.data).toEqual(expect.objectContaining({ id: 's1', amount: 150, destino: 'Pix ***.982.247-**', emConciliacao: false }));
    expect(JSON.stringify(result.data)).not.toContain('52998224725');
  });

  it('mensagens claras por status: PAGO e FALHOU', async () => {
    mockSaque.solicitarComoMotorista.mockResolvedValue({ id: 's1', amount: 10, status: WithdrawalStatus.PAGO });
    expect((await controller.solicitarComoMotorista({ amount: 10 } as any, driver)).message).toBe('Saque concluído');
    mockSaque.solicitarComoMotorista.mockResolvedValue({ id: 's1', amount: 10, status: WithdrawalStatus.FALHOU, motivoFalha: 'Chave inexistente' });
    const r = await controller.solicitarComoMotorista({ amount: 10 } as any, driver);
    expect(r.message).toMatch(/voltou para o seu saldo/);
    expect(r.data.motivoFalha).toBe('Chave inexistente');
  });

  it('elegibilidade do motorista logado', async () => {
    mockSaque.elegibilidadeComoMotorista.mockResolvedValue({ apto: true });
    expect(await controller.elegibilidade(driver)).toEqual({ success: true, data: { apto: true } });
    expect(mockSaque.elegibilidadeComoMotorista).toHaveBeenCalledWith('driver-user-1');
  });

  it('listMinhas resolve as solicitações do motorista logado (destino mascarado)', async () => {
    mockSvc.listMinhas.mockResolvedValue({ data: [{ id: 's1', amount: '20', status: WithdrawalStatus.PAGO, pixKey: 'a@b.com' }], meta: { total: 1 } });
    const result = await controller.listMinhas(driver, undefined, 1, 20);
    expect(mockSvc.listMinhas).toHaveBeenCalledWith('driver-user-1', undefined, 1, 20);
    expect(result.meta).toEqual({ total: 1 });
    expect(result.data[0]).toEqual(expect.objectContaining({ id: 's1', amount: 20, status: WithdrawalStatus.PAGO }));
    expect(result.data[0].destino).not.toBe('a@b.com');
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
