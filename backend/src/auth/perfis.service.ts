import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro, PassageiroStatus } from '../passageiros/entities/passageiro.entity';
import { AuthService } from './auth.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { LegalTermsService, AceiteTermo } from '../legal-terms/legal-terms.service';
import { PublicoTermo } from '../legal-terms/entities/legal-term.entity';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';

export const PAPEIS_APP: Role[] = [Role.DRIVER, Role.PASSENGER];

export interface PerfisDaConta {
  ativo: Role;
  disponiveis: Role[];
  podeCriarPassageiro: boolean;
  podeCriarMotorista: boolean;
}

// RN-075 / D8 — alternância de perfil com a mesma conta. `users.role` é o
// contexto ativo (JWT/RolesGuard/RLS intactos); `users.perfis_app` são os
// papéis que a conta possui, cada um com sua entidade (Motorista/Passageiro
// com o mesmo userId, no mesmo tenant).
@Injectable()
export class PerfisService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly auditLogsService: AuditLogsService,
    private readonly legalTermsService: LegalTermsService,
    private readonly tenantReadiness: TenantReadinessService,
  ) {}

  private async carregar(userId: string): Promise<User> {
    const user = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Conta não encontrada');
    return user;
  }

  // Papéis efetivos = os da lista que têm a entidade correspondente.
  private async disponiveis(user: User): Promise<Role[]> {
    const lista = new Set<Role>([...(user.perfisApp ?? []), ...(PAPEIS_APP.includes(user.role) ? [user.role] : [])]);
    const out: Role[] = [];
    if (lista.has(Role.DRIVER) && await this.dataSource.getRepository(Motorista).exists({ where: { userId: user.id } })) out.push(Role.DRIVER);
    if (lista.has(Role.PASSENGER) && await this.dataSource.getRepository(Passageiro).exists({ where: { userId: user.id } })) out.push(Role.PASSENGER);
    return out;
  }

  async listar(userId: string): Promise<PerfisDaConta> {
    const user = await this.carregar(userId);
    const disponiveis = await this.disponiveis(user);
    return {
      ativo: user.role,
      disponiveis,
      podeCriarPassageiro: !disponiveis.includes(Role.PASSENGER),
      podeCriarMotorista: !disponiveis.includes(Role.DRIVER),
    };
  }

  async trocar(userId: string, destino: Role, ip?: string) {
    if (!PAPEIS_APP.includes(destino)) throw new BadRequestException('Perfil inválido');
    const user = await this.carregar(userId);
    if (!(await this.disponiveis(user)).includes(destino)) {
      throw new ForbiddenException('Esta conta não possui esse perfil');
    }
    // Mesma regra do login (RN-036) para o perfil de destino.
    if (user.tenantId) await this.tenantReadiness.assertPronto(user.tenantId, destino === Role.DRIVER ? 'MOTORISTA' : 'PASSAGEIRO');
    if (user.role !== destino) {
      await this.dataSource.getRepository(User).update(user.id, { role: destino });
      void this.auditLogsService.log({
        tenantId: user.tenantId ?? undefined, userId: user.id, action: 'PROFILE_SWITCHED', resource: 'users', resourceId: user.id, ip,
        metadata: { de: user.role, para: destino },
      });
    }
    const tokens = await this.authService.issueTokensForUser({ id: user.id, email: user.email, role: destino, tenantId: user.tenantId });
    return { ...tokens, user: { ...user, role: destino, passwordHash: undefined } };
  }

  // Motorista cria o perfil de passageiro na MESMA conta (mesmo tenant, mesmos
  // dados pessoais já verificados), aceitando os termos vigentes de passageiro.
  async criarPerfilPassageiro(userId: string, termos: AceiteTermo[], ip?: string) {
    const user = await this.carregar(userId);
    if (!user.tenantId) throw new BadRequestException('Conta sem operação');
    const motorista = await this.dataSource.getRepository(Motorista).findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Só um motorista pode criar o perfil de passageiro por aqui');
    if (await this.dataSource.getRepository(Passageiro).exists({ where: { userId } })) throw new ConflictException('Esta conta já tem perfil de passageiro');
    await this.tenantReadiness.assertPronto(user.tenantId, 'PASSAGEIRO');

    await this.dataSource.transaction(async (manager) => {
      const vigentes = await this.legalTermsService.validarAceites(PublicoTermo.PASSAGEIRO, termos, manager);
      const passageiroRepo = manager.getRepository(Passageiro);
      if (motorista.cpf && await passageiroRepo.exists({ where: { cpf: motorista.cpf } })) {
        throw new ConflictException('CPF já cadastrado como passageiro em outra conta');
      }
      await passageiroRepo.save(passageiroRepo.create({
        tenantId: user.tenantId!, userId, name: motorista.name, email: user.email, phone: motorista.phone,
        cpf: motorista.cpf, birthDate: motorista.birthDate, city: motorista.city, state: motorista.state,
        status: PassageiroStatus.ATIVO, referralCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      }));
      await this.legalTermsService.registrarAceites(manager, {
        userId, tenantId: user.tenantId, ip, termos: vigentes.map((t) => ({ documentType: t.documentType, versao: t.versao })),
      });
      await this.adicionarPerfil(manager, userId, Role.PASSENGER);
    });
    void this.auditLogsService.log({ tenantId: user.tenantId, userId, action: 'PROFILE_CREATED', resource: 'users', resourceId: userId, ip, metadata: { perfil: Role.PASSENGER } });
    return this.listar(userId);
  }

  // Usado também pelo autocadastro de motorista com conta de passageiro.
  async adicionarPerfil(manager: { query: (sql: string, params: unknown[]) => Promise<unknown> }, userId: string, perfil: Role): Promise<void> {
    await manager.query(
      `UPDATE users SET perfis_app = (SELECT ARRAY(SELECT DISTINCT unnest(perfis_app || ARRAY[$2::varchar(20)]))) WHERE id = $1`,
      [userId, perfil],
    );
  }
}
