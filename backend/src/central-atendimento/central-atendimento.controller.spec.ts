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
  const attendant = { role: Role.ATTENDANT, tenantId: 't1', sub: 'att-1' };
  const manager = { role: Role.MANAGER, tenantId: 't1', sub: 'mgr-1' };
  const supportAdmin = { role: Role.SUPPORT_ADMIN, tenantId: null, sub: 'sup-1' };
  const superAdmin = { role: Role.SUPER_ADMIN, tenantId: null, sub: 'sa-1' };
  const validUuid = '22222222-2222-2222-2222-222222222222';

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

  it('dashboard repassa tenantId, período e IP (rastreabilidade — Fase 6) ao requester', async () => {
    mockSvc.dashboard.mockResolvedValue({ indicadores: {} });
    const r = await controller.dashboard(franquia as any, 't1', '7 Dias' as any, '203.0.113.5');
    expect(mockSvc.dashboard).toHaveBeenCalledWith(
      't1', expect.objectContaining({ sub: 'u1', role: Role.TENANT_ADMIN, ip: '203.0.113.5' }), '7 Dias',
    );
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

  it('criarAtendimento (Matriz) com tenantId válido no corpo passa adiante', async () => {
    mockSvc.criarAtendimento.mockResolvedValue({ id: 'a1' });
    await controller.criarAtendimento({ canal: 'TELEFONE', tenantId: validUuid } as any, master as any, '203.0.113.9');
    expect(mockSvc.criarAtendimento).toHaveBeenCalled();
  });

  it('criarAtendimento (Matriz) com tenantId malformado no corpo → BadRequest, service não chamado', async () => {
    await expect(
      controller.criarAtendimento({ canal: 'TELEFONE', tenantId: 'nao-uuid' } as any, master as any),
    ).rejects.toThrow(/tenant/i);
    expect(mockSvc.criarAtendimento).not.toHaveBeenCalled();
  });

  it('exportar seta headers de download e devolve o CSV', async () => {
    mockSvc.exportarCsv.mockResolvedValue({ filename: 'atendimentos-2026-09-10.csv', csv: '﻿a;b' });
    const res: any = { setHeader: jest.fn() };
    const out = await controller.exportar({ recurso: 'atendimentos' } as any, franquia as any, res, '198.51.100.2');
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
    expect(res.setHeader).toHaveBeenCalledWith('Content-Disposition', 'attachment; filename="atendimentos-2026-09-10.csv"');
    expect(out).toBe('﻿a;b');
  });

  it('exportar (Matriz) com tenantId válido no corpo passa adiante', async () => {
    mockSvc.exportarCsv.mockResolvedValue({ filename: 'x.csv', csv: 'a' });
    const res: any = { setHeader: jest.fn() };
    await controller.exportar({ recurso: 'atendimentos', tenantId: validUuid } as any, master as any, res);
    expect(mockSvc.exportarCsv).toHaveBeenCalled();
  });

  it('exportar (Matriz) com tenantId malformado no corpo → BadRequest, service não chamado', async () => {
    const res: any = { setHeader: jest.fn() };
    await expect(
      controller.exportar({ recurso: 'atendimentos', tenantId: 'nao-uuid' } as any, master as any, res),
    ).rejects.toThrow(/tenant/i);
    expect(mockSvc.exportarCsv).not.toHaveBeenCalled();
  });

  it('removerCliente devolve envelope de sucesso', async () => {
    mockSvc.removerClienteFrequente.mockResolvedValue(undefined);
    const r = await controller.removerCliente('11111111-1111-1111-1111-111111111111', franquia as any, '1.2.3.4');
    expect(r).toEqual({ success: true, message: 'Cliente frequente removido' });
  });

  // ─── listarAtendimentos ────────────────────────────────────────────────
  describe('listarAtendimentos', () => {
    it('franquia (ATTENDANT) repassa a query, o requester e o IP (rastreabilidade — Fase 6) ao service', async () => {
      mockSvc.listarAtendimentos.mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      const r = await controller.listarAtendimentos({ page: 1 } as any, attendant as any, '203.0.113.5');
      expect(mockSvc.listarAtendimentos).toHaveBeenCalledWith(
        { page: 1 }, expect.objectContaining({ sub: 'att-1', role: Role.ATTENDANT, ip: '203.0.113.5' }),
      );
      expect(r).toEqual({ success: true, data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
    });

    it('Matriz (SUPPORT_ADMIN) com tenantId UUID válido passa adiante', async () => {
      mockSvc.listarAtendimentos.mockResolvedValue({ data: [], meta: {} });
      await controller.listarAtendimentos({ tenantId: validUuid } as any, supportAdmin as any);
      expect(mockSvc.listarAtendimentos).toHaveBeenCalledWith({ tenantId: validUuid }, expect.anything());
    });

    it('Matriz (SUPER_ADMIN) com tenantId malformado → BadRequest, service não chamado', async () => {
      await expect(
        controller.listarAtendimentos({ tenantId: 'nao-uuid' } as any, superAdmin as any),
      ).rejects.toThrow(/tenant/i);
      expect(mockSvc.listarAtendimentos).not.toHaveBeenCalled();
    });
  });

  // ─── cancelarAtendimento ───────────────────────────────────────────────
  it('cancelarAtendimento repassa id, dto e IP ao service', async () => {
    mockSvc.cancelarAtendimento.mockResolvedValue({ id: 'a1', status: 'CANCELADO' });
    const r = await controller.cancelarAtendimento(validUuid, { motivo: 'engano' } as any, manager as any, '1.2.3.4');
    expect(mockSvc.cancelarAtendimento).toHaveBeenCalledWith(
      validUuid, { motivo: 'engano' }, expect.objectContaining({ sub: 'mgr-1', ip: '1.2.3.4' }),
    );
    expect(r).toEqual({ success: true, message: 'Atendimento cancelado', data: { id: 'a1', status: 'CANCELADO' } });
  });

  // ─── listarClientes ─────────────────────────────────────────────────────
  describe('listarClientes', () => {
    it('franquia repassa tenantId (ignorado) e busca ao service', async () => {
      mockSvc.listarClientesFrequentes.mockResolvedValue([{ id: 'c1' }]);
      const r = await controller.listarClientes(franquia as any, 't1', 'ana');
      expect(mockSvc.listarClientesFrequentes).toHaveBeenCalledWith('t1', 'ana', expect.objectContaining({ sub: 'u1' }));
      expect(r).toEqual({ success: true, data: [{ id: 'c1' }] });
    });

    it('Matriz (MASTER_ADMIN) com tenantId malformado → BadRequest', async () => {
      await expect(controller.listarClientes(master as any, 'xx', undefined)).rejects.toThrow(/tenant/i);
      expect(mockSvc.listarClientesFrequentes).not.toHaveBeenCalled();
    });
  });

  // ─── criarCliente ───────────────────────────────────────────────────────
  describe('criarCliente', () => {
    it('cria e devolve envelope de sucesso', async () => {
      mockSvc.criarClienteFrequente.mockResolvedValue({ id: 'c1', nome: 'Ana' });
      const r = await controller.criarCliente({ nome: 'Ana' } as any, attendant as any, '1.2.3.4');
      expect(mockSvc.criarClienteFrequente).toHaveBeenCalledWith({ nome: 'Ana' }, expect.objectContaining({ ip: '1.2.3.4' }));
      expect(r).toEqual({ success: true, message: 'Cliente frequente cadastrado', data: { id: 'c1', nome: 'Ana' } });
    });

    it('Matriz (SUPER_ADMIN) com tenantId no corpo malformado → BadRequest', async () => {
      await expect(
        controller.criarCliente({ nome: 'Ana', tenantId: 'nao-uuid' } as any, superAdmin as any),
      ).rejects.toThrow(/tenant/i);
      expect(mockSvc.criarClienteFrequente).not.toHaveBeenCalled();
    });
  });

  // ─── atualizarCliente ───────────────────────────────────────────────────
  it('atualizarCliente repassa id, dto e IP ao service', async () => {
    mockSvc.atualizarClienteFrequente.mockResolvedValue({ id: 'c1', nome: 'Novo' });
    const r = await controller.atualizarCliente(validUuid, { nome: 'Novo' } as any, franquia as any, '1.2.3.4');
    expect(mockSvc.atualizarClienteFrequente).toHaveBeenCalledWith(validUuid, { nome: 'Novo' }, expect.objectContaining({ ip: '1.2.3.4' }));
    expect(r).toEqual({ success: true, message: 'Cliente frequente atualizado', data: { id: 'c1', nome: 'Novo' } });
  });

  // ─── getConfig / atualizarConfig ────────────────────────────────────────
  describe('configuração', () => {
    it('getConfig repassa tenantId ao service', async () => {
      mockSvc.getConfiguracao.mockResolvedValue({ permitirTelefone: true });
      const r = await controller.getConfig(franquia as any, 't1');
      expect(mockSvc.getConfiguracao).toHaveBeenCalledWith('t1', expect.anything());
      expect(r).toEqual({ success: true, data: { permitirTelefone: true } });
    });

    it('getConfig (Matriz) com tenantId malformado → BadRequest', async () => {
      await expect(controller.getConfig(master as any, 'xx')).rejects.toThrow(/tenant/i);
      expect(mockSvc.getConfiguracao).not.toHaveBeenCalled();
    });

    it('atualizarConfig salva e audita', async () => {
      mockSvc.atualizarConfiguracao.mockResolvedValue({ permitirWhatsapp: false });
      const r = await controller.atualizarConfig({ permitirWhatsapp: false } as any, manager as any, '1.2.3.4');
      expect(mockSvc.atualizarConfiguracao).toHaveBeenCalledWith({ permitirWhatsapp: false }, expect.objectContaining({ ip: '1.2.3.4' }));
      expect(r).toEqual({ success: true, message: 'Configurações salvas', data: { permitirWhatsapp: false } });
    });

    it('atualizarConfig (Matriz) com tenantId no corpo malformado → BadRequest', async () => {
      await expect(
        controller.atualizarConfig({ tenantId: 'nao-uuid' } as any, superAdmin as any),
      ).rejects.toThrow(/tenant/i);
      expect(mockSvc.atualizarConfiguracao).not.toHaveBeenCalled();
    });
  });
});
