import { Test, TestingModule } from '@nestjs/testing';
import { CentralAtendimentoController } from './central-atendimento.controller';
import { CentralAtendimentoService } from './central-atendimento.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { CENTRAL_ATENDIMENTO_ROLES, Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { Reflector } from '@nestjs/core';

const allow = { canActivate: () => true };

const mockSvc = {
  dashboard: jest.fn(),
  criarAtendimento: jest.fn(),
  listarAtendimentos: jest.fn(),
  cancelarAtendimento: jest.fn(),
  listarClientesFrequentes: jest.fn(),
  criarClienteFrequente: jest.fn(),
  atualizarClienteFrequente: jest.fn(),
  removerClienteFrequente: jest.fn(),
  getConfiguracao: jest.fn(),
  atualizarConfiguracao: jest.fn(),
  exportarCsv: jest.fn(),
};

describe('CentralAtendimentoController', () => {
  let controller: CentralAtendimentoController;
  const franquia = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' };
  const master = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'm1' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CentralAtendimentoController],
      providers: [{ provide: CentralAtendimentoService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allow)
      .overrideGuard(RolesGuard).useValue(allow)
      .overrideGuard(ModuleAccessGuard).useValue(allow)
      .compile();
    controller = module.get(CentralAtendimentoController);
    jest.clearAllMocks();
  });

  it('só operadores autorizados no @Roles (inclui ATTENDANT, exclui DRIVER/PASSENGER/FRANCHISEE)', () => {
    const roles = new Reflector().get<Role[]>(ROLES_KEY, CentralAtendimentoController);
    expect(roles).toEqual(CENTRAL_ATENDIMENTO_ROLES);
    expect(roles).toContain(Role.ATTENDANT);
    expect(roles).toContain(Role.SUPPORT_ADMIN);
    expect(roles).not.toContain(Role.DRIVER);
    expect(roles).not.toContain(Role.PASSENGER);
    expect(roles).not.toContain(Role.FRANCHISEE);
  });

  it('dashboard repassa tenantId e requester', async () => {
    mockSvc.dashboard.mockResolvedValue({ indicadores: {} });
    const r = await controller.dashboard(franquia as any, 't1', '7 Dias' as any);
    expect(mockSvc.dashboard).toHaveBeenCalledWith('t1', expect.objectContaining({ sub: 'u1', role: Role.TENANT_ADMIN }), '7 Dias');
    expect(r).toEqual({ success: true, data: { indicadores: {} } });
  });

  it('dashboard (Matriz) valida tenantId malformado → BadRequest, service não chamado', async () => {
    await expect(controller.dashboard(master as any, 'nao-uuid')).rejects.toThrow(/tenant/i);
    expect(mockSvc.dashboard).not.toHaveBeenCalled();
  });

  it('criarAtendimento propaga o IP para a trilha de auditoria', async () => {
    mockSvc.criarAtendimento.mockResolvedValue({ id: 'a1' });
    await controller.criarAtendimento({ canal: 'TELEFONE' } as any, franquia as any, '203.0.113.9');
    expect(mockSvc.criarAtendimento).toHaveBeenCalledWith(
      { canal: 'TELEFONE' },
      expect.objectContaining({ ip: '203.0.113.9', sub: 'u1' }),
    );
  });

  it('exportar seta headers de download e devolve o CSV', async () => {
    mockSvc.exportarCsv.mockResolvedValue({ filename: 'atendimentos-2026-09-10.csv', csv: '﻿a;b' });
    const res: any = { setHeader: jest.fn() };
    const out = await controller.exportar({ recurso: 'atendimentos' } as any, franquia as any, res, '198.51.100.2');
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
    expect(res.setHeader).toHaveBeenCalledWith('Content-Disposition', 'attachment; filename="atendimentos-2026-09-10.csv"');
    expect(out).toBe('﻿a;b');
  });

  it('removerCliente devolve envelope de sucesso', async () => {
    mockSvc.removerClienteFrequente.mockResolvedValue(undefined);
    const r = await controller.removerCliente('11111111-1111-1111-1111-111111111111', franquia as any, '1.2.3.4');
    expect(r).toEqual({ success: true, message: 'Cliente frequente removido' });
  });
});
