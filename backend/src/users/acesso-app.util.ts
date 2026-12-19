import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { User, UserStatus } from './entities/user.entity';
import { Role } from '../roles/roles.enum';
import { gerarSenhaTemporariaSegura, hashPassword } from '../common/utils/password.util';
import type { TenantReadinessService } from '../tenants/tenant-readiness.service';

// Acesso ao APP para motorista/passageiro cadastrado MANUALMENTE pelo painel
// (Matriz ou franquia). Regra única dos dois módulos:
//  • gera login (= e-mail do cadastro) + senha temporária (CSPRNG);
//  • a conta nasce com mustChangePassword = true: AuthService.login() devolve
//    { passwordChangeRequired, tempToken } e o app abre a tela "Troca de senha
//    obrigatória" (PasswordChangeRequiredScreen) antes de qualquer sessão;
//  • depois da troca, o motorista cai em "Situação da conta" (pendências e
//    documentos faltantes) e o passageiro nos termos vigentes ainda não aceitos.
//
// RN-075 — se o e-mail já é de uma conta de APP da MESMA operação (ex.: o
// passageiro que agora vira motorista), não cria conta nova nem troca a senha
// dele: só acrescenta o perfil e vincula. Qualquer outro dono do e-mail
// (admin, outra operação) é conflito.

export type PerfilApp = Role.DRIVER | Role.PASSENGER;

export interface CredenciaisAcessoApp {
  login: string;
  /** Só existe quando uma senha nova foi gerada (nunca devolvida de novo depois). */
  senhaTemporaria: string | null;
  /** true = e-mail já era de uma conta do app; o perfil foi só acrescentado. */
  contaExistente: boolean;
  /** true = a senha também saiu por e-mail (RESEND configurado). */
  emailEnviado: boolean;
  /**
   * RN-036 — a operação já atende este perfil pelo app? Se não, o login do app
   * responde 409 TENANT_NOT_PRODUCTION_READY até a franquia concluir a
   * configuração; o painel avisa quem cadastrou e mostra o que falta.
   */
  appLiberado: boolean;
  pendenciasOperacao: string[];
}

export async function prontidaoParaApp(
  readiness: TenantReadinessService | undefined, tenantId: string, perfil: PerfilApp,
): Promise<Pick<CredenciaisAcessoApp, 'appLiberado' | 'pendenciasOperacao'>> {
  if (!readiness) return { appLiberado: true, pendenciasOperacao: [] };
  const publico = perfil === Role.DRIVER ? 'MOTORISTA' : 'PASSAGEIRO';
  const r = await readiness.avaliar(tenantId);
  return {
    appLiberado: publico === 'MOTORISTA' ? r.prontoMotorista : r.prontoPassageiro,
    pendenciasOperacao: r.itens.filter((i) => !i.ok && i.bloqueiaPara.includes(publico)).map((i) => i.descricao),
  };
}

export interface ContaAppProvisionada {
  user: User;
  senhaTemporaria: string | null;
  contaExistente: boolean;
}

export async function provisionarContaApp(
  manager: EntityManager,
  p: { tenantId: string; name: string; email: string; phone?: string | null; perfil: PerfilApp },
): Promise<ContaAppProvisionada> {
  const userRepo = manager.getRepository(User);
  const existente = await userRepo.findOne({ where: { email: p.email } });

  if (existente) {
    const ehContaApp = existente.role === Role.DRIVER || existente.role === Role.PASSENGER;
    if (!ehContaApp || existente.tenantId !== p.tenantId) {
      throw new ConflictException('E-mail já cadastrado');
    }
    await manager.query(
      `UPDATE users SET perfis_app = (SELECT ARRAY(SELECT DISTINCT unnest(perfis_app || ARRAY[$2, role::text]::varchar(20)[]))) WHERE id = $1`,
      [existente.id, p.perfil],
    );
    return { user: existente, senhaTemporaria: null, contaExistente: true };
  }

  const senhaTemporaria = gerarSenhaTemporariaSegura();
  const user = await userRepo.save(
    userRepo.create({
      tenantId: p.tenantId,
      name: p.name,
      email: p.email,
      phone: p.phone ?? undefined,
      passwordHash: await hashPassword(senhaTemporaria),
      role: p.perfil,
      perfisApp: [p.perfil],
      status: UserStatus.ATIVO,
      mustChangePassword: true,
    }),
  );
  return { user, senhaTemporaria, contaExistente: false };
}

// "Gerar nova senha de acesso" no painel: reemite a senha temporária de uma
// conta de app já vinculada e volta a exigir a troca no próximo login. A
// sessão anterior cai (tokenVersion++), mesma semântica de um reset de senha.
export async function redefinirSenhaTemporariaApp(manager: EntityManager, userId: string): Promise<string> {
  const senhaTemporaria = gerarSenhaTemporariaSegura();
  await manager.getRepository(User).update(userId, {
    passwordHash: await hashPassword(senhaTemporaria),
    mustChangePassword: true,
    refreshToken: null,
  } as Partial<User>);
  await manager.getRepository(User).increment({ id: userId }, 'tokenVersion', 1);
  return senhaTemporaria;
}
