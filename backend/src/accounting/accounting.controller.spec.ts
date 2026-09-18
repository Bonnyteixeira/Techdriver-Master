import { Test, TestingModule } from '@nestjs/testing';
import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';
import { AccountingB2BService } from './accounting-b2b.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  listFirms: jest.fn(), getFirm: jest.fn(), createFirm: jest.fn(), updateFirm: jest.fn(), removeFirm: jest.fn(),
  ativarFirm: jest.fn(), desativarFirm: jest.fn(), bloquearAcesso: jest.fn(), desbloquearAcesso: jest.fn(),
  resetarSenha: jest.fn(), reenviarCredenciais: jest.fn(),
  listAccountingUsers: jest.fn(), createAccountingUser: jest.fn(), updateAccountingUser: jest.fn(), removeAccountingUser: jest.fn(),
  listDocuments: jest.fn(), uploadDocument: jest.fn(), removeDocument: jest.fn(),
  listObligations: jest.fn(), createObligation: jest.fn(), updateObligation: jest.fn(), removeObligation: jest.fn(),
  listPayroll: jest.fn(), createPayrollEntry: jest.fn(), updatePayrollEntry: jest.fn(), removePayrollEntry: jest.fn(),
};

describe('AccountingController', () => {
  let controller: AccountingController;
  const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria', sub: 'u1' };
  const matriz = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u2' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AccountingController],
      providers: [
        { provide: AccountingService, useValue: mockSvc },
        { provide: AccountingB2BService, useValue: {
          listarConvites: jest.fn(), criarConvite: jest.fn(), cancelarConvite: jest.fn(),
          solicitacoesDaFranquia: jest.fn(), responderSolicitacao: jest.fn(),
        } },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AccountingController>(AccountingController);
    jest.clearAllMocks();
  });

  describe('resolução de escopo (Matriz vs Franquia)', () => {
    it('franquia sempre usa o próprio tenantId', async () => {
      mockSvc.listFirms.mockResolvedValue([]);
      await controller.listFirms(franquia, 'outro-tenant');
      expect(mockSvc.listFirms).toHaveBeenCalledWith('t-propria');
    });

    it('Matriz usa o tenantId da query quando informado, ou undefined (rede) quando omitido', async () => {
      mockSvc.listFirms.mockResolvedValue([]);
      await controller.listFirms(matriz, 't-alvo');
      expect(mockSvc.listFirms).toHaveBeenCalledWith('t-alvo');

      await controller.listFirms(matriz, undefined);
      expect(mockSvc.listFirms).toHaveBeenCalledWith(undefined);
    });
  });

  describe('escritórios contábeis', () => {
    it('getFirm retorna o escritório encontrado, repassando o requester', async () => {
      mockSvc.getFirm.mockResolvedValue({ id: 'f1' });
      await expect(controller.getFirm('f1', franquia)).resolves.toEqual({ success: true, data: { id: 'f1' } });
      expect(mockSvc.getFirm).toHaveBeenCalledWith('f1', franquia);
    });

    it('createFirm funde firm + senhaGerada (login provisionado, uma linha por tenant — não multi-tenant)', async () => {
      mockSvc.createFirm.mockResolvedValue({ firm: { id: 'f1', nome: 'Contábil X' }, senhaGerada: 'Xy9#abc1' });

      const result = await controller.createFirm({ nome: 'Contábil X', possuiAcesso: true } as any, franquia, undefined);

      expect(mockSvc.createFirm).toHaveBeenCalledWith('t-propria', { nome: 'Contábil X', possuiAcesso: true }, 'u1');
      expect(result).toEqual({
        success: true,
        message: 'Escritório contábil cadastrado com sucesso',
        data: { id: 'f1', nome: 'Contábil X', senhaGerada: 'Xy9#abc1' },
      });
    });

    it('updateFirm também funde firm + senhaGerada, repassando o requester', async () => {
      mockSvc.updateFirm.mockResolvedValue({ firm: { id: 'f1' }, senhaGerada: undefined });
      const result = await controller.updateFirm('f1', {} as any, franquia);
      expect(result).toEqual({ success: true, message: 'Escritório contábil atualizado', data: { id: 'f1', senhaGerada: undefined } });
      expect(mockSvc.updateFirm).toHaveBeenCalledWith('f1', {}, franquia);
    });

    it('removeFirm remove o escritório', async () => {
      mockSvc.removeFirm.mockResolvedValue(undefined);
      await expect(controller.removeFirm('f1', franquia)).resolves.toEqual({ success: true, message: 'Escritório contábil removido' });
    });

    it('ativarFirm/desativarFirm delegam por id', async () => {
      mockSvc.ativarFirm.mockResolvedValue({ id: 'f1', ativo: true });
      await expect(controller.ativarFirm('f1', franquia)).resolves.toEqual({ success: true, message: 'Escritório ativado', data: { id: 'f1', ativo: true } });

      mockSvc.desativarFirm.mockResolvedValue({ id: 'f1', ativo: false });
      await expect(controller.desativarFirm('f1', franquia)).resolves.toEqual({ success: true, message: 'Escritório desativado', data: { id: 'f1', ativo: false } });
    });

    it('bloquear/desbloquear acesso delegam por id', async () => {
      mockSvc.bloquearAcesso.mockResolvedValue({ id: 'f1', bloqueado: true });
      await expect(controller.bloquear('f1', franquia)).resolves.toEqual({ success: true, message: 'Acesso bloqueado', data: { id: 'f1', bloqueado: true } });

      mockSvc.desbloquearAcesso.mockResolvedValue({ id: 'f1', bloqueado: false });
      await expect(controller.desbloquear('f1', franquia)).resolves.toEqual({ success: true, message: 'Acesso desbloqueado', data: { id: 'f1', bloqueado: false } });
    });

    it('resetarSenha e reenviarCredenciais devolvem o resultado do service (GATE 7.1: senha por usuário)', async () => {
      mockSvc.resetarSenha.mockResolvedValue({ senhaGerada: 'NovaSenh@1', usuarios: 2 });
      await expect(controller.resetarSenha('f1', franquia)).resolves.toEqual({
        success: true, message: 'Senha redefinida e enviada por e-mail', data: { senhaGerada: 'NovaSenh@1', usuarios: 2 },
      });

      mockSvc.reenviarCredenciais.mockResolvedValue({ senhaGerada: 'OutraSenh@1', usuarios: 1 });
      await expect(controller.reenviarCredenciais('f1', franquia)).resolves.toEqual({
        success: true, message: 'Credenciais reenviadas por e-mail', data: { senhaGerada: 'OutraSenh@1', usuarios: 1 },
      });
    });

    it('matriz (MASTER_ADMIN) consegue operar sobre qualquer escritório', async () => {
      mockSvc.resetarSenha.mockResolvedValue({ senhaGerada: 'NovaSenh@1', usuarios: 1 });
      await controller.resetarSenha('f1', matriz);
      expect(mockSvc.resetarSenha).toHaveBeenCalledWith('f1', matriz);
    });
  });

  it('usuários contábeis — list/create/update/remove delegam com o escopo resolvido', async () => {
    mockSvc.listAccountingUsers.mockResolvedValue([]);
    await controller.listAccountingUsers(franquia, undefined);
    expect(mockSvc.listAccountingUsers).toHaveBeenCalledWith('t-propria');

    mockSvc.createAccountingUser.mockResolvedValue({ id: 'au1' });
    const created = await controller.createAccountingUser({ nome: 'Ana' } as any, franquia, undefined);
    expect(mockSvc.createAccountingUser).toHaveBeenCalledWith('t-propria', { nome: 'Ana' }, 'u1');
    expect(created).toEqual({ success: true, message: 'Usuário contábil cadastrado com sucesso', data: { id: 'au1' } });

    mockSvc.updateAccountingUser.mockResolvedValue({ id: 'au1' });
    await controller.updateAccountingUser('au1', {} as any, franquia);
    expect(mockSvc.updateAccountingUser).toHaveBeenCalledWith('au1', {}, franquia);

    mockSvc.removeAccountingUser.mockResolvedValue(undefined);
    await expect(controller.removeAccountingUser('au1', franquia)).resolves.toEqual({ success: true, message: 'Usuário contábil removido' });
  });

  it('documentos contábeis — list/upload/remove delegam com o escopo resolvido', async () => {
    mockSvc.listDocuments.mockResolvedValue([]);
    await controller.listDocuments(franquia, undefined);
    expect(mockSvc.listDocuments).toHaveBeenCalledWith('t-propria');

    mockSvc.uploadDocument.mockResolvedValue({ id: 'doc1' });
    const uploaded = await controller.uploadDocument({ nome: 'balanco.pdf' } as any, franquia, undefined);
    expect(mockSvc.uploadDocument).toHaveBeenCalledWith('t-propria', { nome: 'balanco.pdf' }, 'u1');
    expect(uploaded).toEqual({ success: true, message: 'Documento enviado com sucesso', data: { id: 'doc1' } });

    mockSvc.removeDocument.mockResolvedValue(undefined);
    await expect(controller.removeDocument('doc1', franquia)).resolves.toEqual({ success: true, message: 'Documento removido' });
  });

  it('obrigações fiscais — list/create/update/remove delegam com o escopo resolvido', async () => {
    mockSvc.listObligations.mockResolvedValue([]);
    await controller.listObligations(franquia, undefined);
    expect(mockSvc.listObligations).toHaveBeenCalledWith('t-propria');

    mockSvc.createObligation.mockResolvedValue({ id: 'ob1' });
    const created = await controller.createObligation({ tipo: 'DAS' } as any, franquia, undefined);
    expect(mockSvc.createObligation).toHaveBeenCalledWith('t-propria', { tipo: 'DAS' }, 'u1');
    expect(created).toEqual({ success: true, message: 'Obrigação fiscal cadastrada com sucesso', data: { id: 'ob1' } });

    mockSvc.updateObligation.mockResolvedValue({ id: 'ob1' });
    await controller.updateObligation('ob1', {} as any, franquia);
    expect(mockSvc.updateObligation).toHaveBeenCalledWith('ob1', {}, franquia);

    mockSvc.removeObligation.mockResolvedValue(undefined);
    await expect(controller.removeObligation('ob1', franquia)).resolves.toEqual({ success: true, message: 'Obrigação fiscal removida' });
  });

  it('folha de pagamento — list/create/update/remove delegam com o escopo resolvido', async () => {
    mockSvc.listPayroll.mockResolvedValue([]);
    await controller.listPayroll(franquia, undefined);
    expect(mockSvc.listPayroll).toHaveBeenCalledWith('t-propria');

    mockSvc.createPayrollEntry.mockResolvedValue({ id: 'pay1' });
    const created = await controller.createPayrollEntry({ funcionarioId: 'emp1', salarioBase: 3000 } as any, franquia, undefined);
    expect(mockSvc.createPayrollEntry).toHaveBeenCalledWith('t-propria', { funcionarioId: 'emp1', salarioBase: 3000 }, 'u1');
    expect(created).toEqual({ success: true, message: 'Lançamento de folha criado com sucesso', data: { id: 'pay1' } });

    mockSvc.updatePayrollEntry.mockResolvedValue({ id: 'pay1' });
    await controller.updatePayrollEntry('pay1', {} as any, franquia);
    expect(mockSvc.updatePayrollEntry).toHaveBeenCalledWith('pay1', {}, franquia);

    mockSvc.removePayrollEntry.mockResolvedValue(undefined);
    await expect(controller.removePayrollEntry('pay1', franquia)).resolves.toEqual({ success: true, message: 'Lançamento de folha removido' });
  });
});
