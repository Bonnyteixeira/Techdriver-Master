import { Test, TestingModule } from '@nestjs/testing';
import { DriverPaymentMethodsController } from './driver-payment-methods.controller';
import { DriverPaymentMethodsService } from './driver-payment-methods.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };
const mockSvc = {
  listBankAccounts: jest.fn(), createBankAccount: jest.fn(), updateBankAccount: jest.fn(),
  deleteBankAccount: jest.fn(), definirContaPrincipal: jest.fn(),
  listPixKeys: jest.fn(), createPixKey: jest.fn(), updatePixKey: jest.fn(),
  deletePixKey: jest.fn(), definirPixPrincipal: jest.fn(),
};
const user = { sub: 'user-1' };

describe('DriverPaymentMethodsController', () => {
  let controller: DriverPaymentMethodsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DriverPaymentMethodsController],
      providers: [{ provide: DriverPaymentMethodsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get(DriverPaymentMethodsController);
    jest.clearAllMocks();
  });

  it('listBankAccounts() resolve pelo motorista logado', async () => {
    mockSvc.listBankAccounts.mockResolvedValue([{ id: 'bank-1' }]);
    const result = await controller.listBankAccounts(user);
    expect(mockSvc.listBankAccounts).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({ success: true, data: [{ id: 'bank-1' }] });
  });

  it('createBankAccount() repassa o dto', async () => {
    const dto = { bankName: 'Inter' } as any;
    mockSvc.createBankAccount.mockResolvedValue({ id: 'bank-1' });
    await controller.createBankAccount(user, dto);
    expect(mockSvc.createBankAccount).toHaveBeenCalledWith('user-1', dto);
  });

  it('updateBankAccount() repassa id e dto', async () => {
    const dto = { agency: '0002' } as any;
    mockSvc.updateBankAccount.mockResolvedValue({ id: 'bank-1' });
    await controller.updateBankAccount(user, 'bank-1', dto);
    expect(mockSvc.updateBankAccount).toHaveBeenCalledWith('user-1', 'bank-1', dto);
  });

  it('deleteBankAccount() retorna success sem data', async () => {
    mockSvc.deleteBankAccount.mockResolvedValue(undefined);
    const result = await controller.deleteBankAccount(user, 'bank-1');
    expect(mockSvc.deleteBankAccount).toHaveBeenCalledWith('user-1', 'bank-1');
    expect(result).toEqual({ success: true });
  });

  it('definirContaPrincipal() repassa o id', async () => {
    mockSvc.definirContaPrincipal.mockResolvedValue({ id: 'bank-1', isPrincipal: true });
    await controller.definirContaPrincipal(user, 'bank-1');
    expect(mockSvc.definirContaPrincipal).toHaveBeenCalledWith('user-1', 'bank-1');
  });

  it('listPixKeys() resolve pelo motorista logado', async () => {
    mockSvc.listPixKeys.mockResolvedValue([{ id: 'pix-1' }]);
    const result = await controller.listPixKeys(user);
    expect(mockSvc.listPixKeys).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({ success: true, data: [{ id: 'pix-1' }] });
  });

  it('createPixKey() repassa o dto', async () => {
    const dto = { keyType: 'EMAIL', keyValue: 'a@b.com' } as any;
    mockSvc.createPixKey.mockResolvedValue({ id: 'pix-1' });
    await controller.createPixKey(user, dto);
    expect(mockSvc.createPixKey).toHaveBeenCalledWith('user-1', dto);
  });

  it('updatePixKey() repassa id e dto', async () => {
    const dto = { keyValue: 'novo@b.com' } as any;
    mockSvc.updatePixKey.mockResolvedValue({ id: 'pix-1' });
    await controller.updatePixKey(user, 'pix-1', dto);
    expect(mockSvc.updatePixKey).toHaveBeenCalledWith('user-1', 'pix-1', dto);
  });

  it('deletePixKey() retorna success sem data', async () => {
    mockSvc.deletePixKey.mockResolvedValue(undefined);
    const result = await controller.deletePixKey(user, 'pix-1');
    expect(mockSvc.deletePixKey).toHaveBeenCalledWith('user-1', 'pix-1');
    expect(result).toEqual({ success: true });
  });

  it('definirPixPrincipal() repassa o id', async () => {
    mockSvc.definirPixPrincipal.mockResolvedValue({ id: 'pix-1', isPrincipal: true });
    await controller.definirPixPrincipal(user, 'pix-1');
    expect(mockSvc.definirPixPrincipal).toHaveBeenCalledWith('user-1', 'pix-1');
  });
});
