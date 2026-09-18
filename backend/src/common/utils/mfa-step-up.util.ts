import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { MfaService } from '../../auth/mfa.service';

// P7 (hardening): doc/SECURITY.md §19 exige MFA para operações financeiras
// críticas (estorno, transferência/ajuste de saldo, saque administrativo) —
// antes desta implementação, nenhuma delas verificava nada além do RBAC
// comum. (Edição de gateway saiu desta lista: alinhada a criar/excluir, que
// nunca exigiram MFA — só RBAC + posse do tenant + confirmação de senha no
// cliente.) `MfaService.validateCode()` já devolve `false` para
// conta sem MFA configurado, então essa checagem cobre os dois casos (código
// errado E MFA nunca configurado) com o mesmo caminho.
export async function assertMfaStepUp(mfaService: MfaService, userId: string | undefined, mfaCode: string | undefined): Promise<void> {
  if (!userId) {
    throw new ForbiddenException('Operação exige um usuário autenticado identificável para verificação de MFA.');
  }
  if (!mfaCode) {
    throw new UnauthorizedException('Esta é uma operação financeira crítica — informe o código do autenticador (MFA) para confirmar.');
  }
  const valido = await mfaService.validateCode(userId, mfaCode);
  if (!valido) {
    throw new UnauthorizedException('Código MFA inválido, expirado, ou conta sem MFA configurado.');
  }
}
