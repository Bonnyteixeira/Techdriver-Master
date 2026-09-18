import { Test, TestingModule } from '@nestjs/testing';
import { HrController } from './hr.controller';
import { HrService } from './hr.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  listDepartments: jest.fn(),
  createDepartment: jest.fn(),
  updateDepartment: jest.fn(),
  removeDepartment: jest.fn(),
  listFuncoes: jest.fn(),
  createFuncao: jest.fn(),
  updateFuncao: jest.fn(),
  duplicateFuncao: jest.fn(),
  removeFuncao: jest.fn(),
  listEmployees: jest.fn(),
  getEmployee: jest.fn(),
  createEmployee: jest.fn(),
  updateEmployee: jest.fn(),
  removeEmployee: jest.fn(),
  bloquearAcesso: jest.fn(),
  desbloquearAcesso: jest.fn(),
  resetarSenha: jest.fn(),
  reenviarCredenciais: jest.fn(),
};

describe('HrController', () => {
  let controller: HrController;
  const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria', sub: 'u1' };
  const matriz = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u2' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HrController],
      providers: [{ provide: HrService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<HrController>(HrController);
    jest.clearAllMocks();
  });

  describe('resolução de escopo (Matriz vs Franquia)', () => {
    it('franquia sempre usa o próprio tenantId', async () => {
      mockSvc.listDepartments.mockResolvedValue([]);
      await controller.listDepartments(franquia, 'outro-tenant');
      expect(mockSvc.listDepartments).toHaveBeenCalledWith('t-propria');
    });

    it('Matriz usa o tenantId da query quando informado', async () => {
      mockSvc.listDepartments.mockResolvedValue([]);
      await controller.listDepartments(matriz, 't-alvo');
      expect(mockSvc.listDepartments).toHaveBeenCalledWith('t-alvo');
    });

    it('Matriz sem query cai no escopo global (undefined)', async () => {
      mockSvc.listDepartments.mockResolvedValue([]);
      await controller.listDepartments(matriz, undefined);
      expect(mockSvc.listDepartments).toHaveBeenCalledWith(undefined);
    });
  });

  it('createDepartment cria vinculado ao escopo resolvido e ao usuário', async () => {
    mockSvc.createDepartment.mockResolvedValue({ id: 'dep1' });
    const result = await controller.createDepartment({ nome: 'Financeiro' } as any, franquia, undefined);
    expect(mockSvc.createDepartment).toHaveBeenCalledWith('t-propria', { nome: 'Financeiro' }, 'u1');
    expect(result).toEqual({ success: true, message: 'Departamento criado com sucesso', data: { id: 'dep1' } });
  });

  it('updateDepartment/removeDepartment delegam por id, repassando o requester', async () => {
    mockSvc.updateDepartment.mockResolvedValue({ id: 'dep1', nome: 'Renomeado' });
    await expect(controller.updateDepartment('dep1', { nome: 'Renomeado' } as any, franquia)).resolves.toEqual({
      success: true, message: 'Departamento atualizado', data: { id: 'dep1', nome: 'Renomeado' },
    });
    expect(mockSvc.updateDepartment).toHaveBeenCalledWith('dep1', { nome: 'Renomeado' }, franquia);

    mockSvc.removeDepartment.mockResolvedValue(undefined);
    await expect(controller.removeDepartment('dep1', franquia)).resolves.toEqual({ success: true, message: 'Departamento removido' });
    expect(mockSvc.removeDepartment).toHaveBeenCalledWith('dep1', franquia);
  });

  it('listFuncoes/createFuncao/updateFuncao/duplicateFuncao/removeFuncao delegam com o escopo resolvido e o requester', async () => {
    mockSvc.listFuncoes.mockResolvedValue([]);
    await controller.listFuncoes(franquia, undefined);
    expect(mockSvc.listFuncoes).toHaveBeenCalledWith('t-propria');

    mockSvc.createFuncao.mockResolvedValue({ id: 'fn1' });
    const created = await controller.createFuncao({ nome: 'Analista' } as any, franquia, undefined);
    expect(mockSvc.createFuncao).toHaveBeenCalledWith('t-propria', { nome: 'Analista' }, 'u1');
    expect(created).toEqual({ success: true, message: 'Função criada com sucesso', data: { id: 'fn1' } });

    mockSvc.updateFuncao.mockResolvedValue({ id: 'fn1' });
    await controller.updateFuncao('fn1', {} as any, franquia);
    expect(mockSvc.updateFuncao).toHaveBeenCalledWith('fn1', {}, franquia);

    mockSvc.duplicateFuncao.mockResolvedValue({ id: 'fn2' });
    const duplicated = await controller.duplicateFuncao('fn1', franquia);
    expect(mockSvc.duplicateFuncao).toHaveBeenCalledWith('fn1', franquia);
    expect(duplicated).toEqual({ success: true, message: 'Função duplicada com sucesso', data: { id: 'fn2' } });

    mockSvc.removeFuncao.mockResolvedValue(undefined);
    await expect(controller.removeFuncao('fn1', franquia)).resolves.toEqual({ success: true, message: 'Função removida' });
  });

  describe('funcionários', () => {
    it('listEmployees/getEmployee delegam corretamente, getEmployee repassando o requester', async () => {
      mockSvc.listEmployees.mockResolvedValue([]);
      await controller.listEmployees(franquia, undefined);
      expect(mockSvc.listEmployees).toHaveBeenCalledWith('t-propria');

      mockSvc.getEmployee.mockResolvedValue({ id: 'emp1' });
      await expect(controller.getEmployee('emp1', franquia)).resolves.toEqual({ success: true, data: { id: 'emp1' } });
      expect(mockSvc.getEmployee).toHaveBeenCalledWith('emp1', franquia);
    });

    it('createEmployee funde employee + senhaGerada em um único objeto de dados', async () => {
      mockSvc.createEmployee.mockResolvedValue({ employee: { id: 'emp1', nome: 'Ana' }, senhaGerada: 'Xy9#abc1' });

      const result = await controller.createEmployee({ nome: 'Ana', possuiAcesso: true } as any, franquia, undefined);

      expect(mockSvc.createEmployee).toHaveBeenCalledWith('t-propria', { nome: 'Ana', possuiAcesso: true }, franquia);
      expect(result).toEqual({
        success: true,
        message: 'Funcionário cadastrado com sucesso',
        data: { id: 'emp1', nome: 'Ana', senhaGerada: 'Xy9#abc1' },
      });
    });

    it('updateEmployee também funde employee + senhaGerada', async () => {
      mockSvc.updateEmployee.mockResolvedValue({ employee: { id: 'emp1' }, senhaGerada: undefined });
      const result = await controller.updateEmployee('emp1', {} as any, franquia);
      expect(result).toEqual({ success: true, message: 'Funcionário atualizado', data: { id: 'emp1', senhaGerada: undefined } });
      expect(mockSvc.updateEmployee).toHaveBeenCalledWith('emp1', {}, franquia);
    });

    it('removeEmployee remove o funcionário', async () => {
      mockSvc.removeEmployee.mockResolvedValue(undefined);
      await expect(controller.removeEmployee('emp1', franquia)).resolves.toEqual({ success: true, message: 'Funcionário removido' });
    });

    it('bloquear/desbloquear acesso delegam por id', async () => {
      mockSvc.bloquearAcesso.mockResolvedValue({ id: 'emp1', bloqueado: true });
      await expect(controller.bloquear('emp1', franquia)).resolves.toEqual({ success: true, message: 'Acesso bloqueado', data: { id: 'emp1', bloqueado: true } });

      mockSvc.desbloquearAcesso.mockResolvedValue({ id: 'emp1', bloqueado: false });
      await expect(controller.desbloquear('emp1', franquia)).resolves.toEqual({ success: true, message: 'Acesso desbloqueado', data: { id: 'emp1', bloqueado: false } });
    });

    it('resetarSenha e reenviarCredenciais também fundem employee + senhaGerada', async () => {
      mockSvc.resetarSenha.mockResolvedValue({ employee: { id: 'emp1' }, senhaGerada: 'NovaSenh@1' });
      const reset = await controller.resetarSenha('emp1', franquia);
      expect(reset).toEqual({ success: true, message: 'Senha redefinida e enviada por e-mail', data: { id: 'emp1', senhaGerada: 'NovaSenh@1' } });

      mockSvc.reenviarCredenciais.mockResolvedValue({ employee: { id: 'emp1' }, senhaGerada: 'OutraSenh@1' });
      const resend = await controller.reenviarCredenciais('emp1', franquia);
      expect(resend).toEqual({ success: true, message: 'Credenciais reenviadas por e-mail', data: { id: 'emp1', senhaGerada: 'OutraSenh@1' } });
    });
  });
});
