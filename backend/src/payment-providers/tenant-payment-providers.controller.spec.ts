import { Test, TestingModule } from '@nestjs/testing';
import { TenantPaymentProvidersController } from './tenant-payment-providers.controller';
import { TenantPaymentProvidersService } from './tenant-payment-providers.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), create: jest.fn(), update: jest.fn(), testar: jest.fn(), remove: jest.fn() };

describe('TenantPaymentProvidersController', () => {
  let controller: TenantPaymentProvidersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TenantPaymentProvidersController],
      providers: [{ provide: TenantPaymentProvidersService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get(TenantPaymentProvidersController);
    jest.clearAllMocks();
  });

  it('list() trava franquia no próprio tenant mesmo passando tenantId de outro', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2');
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
  });

  it('list() usa a rede inteira (null) pra Matriz sem tenantId na query', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.MASTER_ADMIN, tenantId: undefined }, undefined);
    expect(mockSvc.list).toHaveBeenCalledWith(null);
  });

  it('create() resolve o escopo e repassa o userId', async () => {
    mockSvc.create.mockResolvedValue({ id: 'tpp-1' });
    const dto = { nome: 'Asaas', fornecedor: 'ASAAS' } as any;
    const result = await controller.create(dto, { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' }, undefined);
    expect(mockSvc.create).toHaveBeenCalledWith('t1', dto, 'u1');
    expect(result.success).toBe(true);
  });

  it('testar() delega ao service com o usuário autenticado', async () => {
    mockSvc.testar.mockResolvedValue({ provider: { id: 'tpp-1', status: 'ATIVO' }, teste: { valid: true, message: 'ok' } });
    const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
    const result = await controller.testar('tpp-1', user as any);
    expect(mockSvc.testar).toHaveBeenCalledWith('tpp-1', user);
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: 'tpp-1', status: 'ATIVO' });
    expect(result.teste).toEqual({ valid: true, message: 'ok' });
  });

  it('remove() delega ao service com o usuário autenticado', async () => {
    const user = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
    const result = await controller.remove('tpp-1', user as any);
    expect(mockSvc.remove).toHaveBeenCalledWith('tpp-1', user);
    expect(result).toEqual({ success: true, message: 'Gateway removido' });
  });
});
