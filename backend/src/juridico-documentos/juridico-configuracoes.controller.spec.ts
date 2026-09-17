import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { JuridicoConfiguracoesController } from './juridico-configuracoes.controller';
import { JuridicoConfiguracoesService } from './juridico-configuracoes.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };
const mockSvc = { get: jest.fn(), update: jest.fn() };

describe('JuridicoConfiguracoesController — RBAC e escopo multi-tenant', () => {
  let controller: JuridicoConfiguracoesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [JuridicoConfiguracoesController],
      providers: [{ provide: JuridicoConfiguracoesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(JuridicoConfiguracoesController);
    jest.resetAllMocks();
  });

  const master = { role: 'MASTER_ADMIN' as any, sub: 'admin1' };
  const franquiaA = { role: 'TENANT_ADMIN' as any, sub: 'u-a', tenantId: 'tenant-a' };
  const T_OUTRO = '22222222-2222-4222-8222-222222222222';

  it('franquia sempre consulta o PRÓPRIO tenant, mesmo pedindo outro via query', async () => {
    mockSvc.get.mockResolvedValue({ tenantId: 'tenant-a' });
    await controller.get(franquiaA, T_OUTRO);
    expect(mockSvc.get).toHaveBeenCalledWith('tenant-a');
  });

  it('Matriz sem tenantId informado é rejeitada (400) — configuração é sempre por franquia', async () => {
    await expect(controller.get(master, undefined)).rejects.toThrow(BadRequestException);
    expect(mockSvc.get).not.toHaveBeenCalled();
  });

  it('Matriz com tenantId explícito consulta o tenant pedido', async () => {
    mockSvc.get.mockResolvedValue({ tenantId: T_OUTRO });
    await controller.get(master, T_OUTRO);
    expect(mockSvc.get).toHaveBeenCalledWith(T_OUTRO);
  });

  it('update() de uma franquia nunca escreve na configuração de outro tenant', async () => {
    mockSvc.update.mockResolvedValue({ tenantId: 'tenant-a' });
    await controller.update(franquiaA as any, { alerta90Dias: false }, T_OUTRO);
    expect(mockSvc.update).toHaveBeenCalledWith('tenant-a', { alerta90Dias: false }, 'u-a');
  });
});
