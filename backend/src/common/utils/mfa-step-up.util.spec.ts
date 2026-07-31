import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { assertMfaStepUp } from './mfa-step-up.util';

const mockMfaService: any = { validateCode: jest.fn() };

describe('assertMfaStepUp (P7 — step-up MFA em operações financeiras críticas)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('passa quando o código MFA é válido', async () => {
    mockMfaService.validateCode.mockResolvedValue(true);
    await expect(assertMfaStepUp(mockMfaService, 'user-1', '123456')).resolves.toBeUndefined();
    expect(mockMfaService.validateCode).toHaveBeenCalledWith('user-1', '123456');
  });

  it('rejeita quando nenhum mfaCode é informado', async () => {
    await expect(assertMfaStepUp(mockMfaService, 'user-1', undefined)).rejects.toThrow(UnauthorizedException);
    expect(mockMfaService.validateCode).not.toHaveBeenCalled();
  });

  it('rejeita quando o código é inválido', async () => {
    mockMfaService.validateCode.mockResolvedValue(false);
    await expect(assertMfaStepUp(mockMfaService, 'user-1', '000000')).rejects.toThrow(UnauthorizedException);
  });

  it('rejeita (sem nem chamar o MfaService) quando não há usuário identificável', async () => {
    await expect(assertMfaStepUp(mockMfaService, undefined, '123456')).rejects.toThrow(ForbiddenException);
    expect(mockMfaService.validateCode).not.toHaveBeenCalled();
  });

  it('conta sem MFA configurado (MfaService devolve false) é tratada igual a código errado', async () => {
    mockMfaService.validateCode.mockResolvedValue(false);
    await expect(assertMfaStepUp(mockMfaService, 'user-sem-mfa', '123456')).rejects.toThrow('Código MFA inválido, expirado, ou conta sem MFA configurado.');
  });
});
