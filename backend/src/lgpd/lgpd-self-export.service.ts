import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'crypto';
import { LgpdExportChallenge, MetodoSegundoFator } from './entities/lgpd-export-challenge.entity';
import { LgpdRequest, LgpdRequestStatus, LgpdRequestType } from './entities/lgpd-request.entity';
import { LgpdService, PacotePortabilidade } from './lgpd.service';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../audit-logs/entities/audit-log.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MfaService } from '../auth/mfa.service';
import { LoginThrottleService } from '../auth/login-throttle.service';
import { EmailService } from '../email/email.service';
import { verifyPassword } from '../common/utils/password.util';

// Portabilidade em AUTOATENDIMENTO (LGPD art. 18, V) — até 2026-09-25 o
// titular só conseguia os próprios dados abrindo uma solicitação que a
// equipe aprovava e exportava à mão (POST /lgpd/requests/:id/export).
//
// Defesas, na ordem em que a request passa:
//   1. JWT válido (JwtAuthGuard) + @Throttle 5/min por usuário (1ª linha).
//   2. Reautenticação: senha atual, E um 2º fator — TOTP se a conta tem MFA,
//      senão código de 6 dígitos enviado ao e-mail da conta (posse do e-mail).
//      Um JWT roubado sozinho não exporta nada.
//   3. Lockout progressivo compartilhado entre réplicas (LoginThrottleService,
//      Redis): 5 falhas de senha/código → 15 min, 10 → 1 h, 15 → 24 h.
//   4. Desafio de uso único: expira (TOTP 5 min, e-mail 10 min), morre após 5
//      códigos errados e é consumido por UPDATE condicional — dois POSTs
//      simultâneos com o mesmo desafio não geram dois exports.
//   5. Cota: 3 exports concluídos por usuário em 24 h, contada no Postgres sob
//      advisory lock (vale igual em todas as réplicas; @Throttle é por réplica).
//   6. Auditoria na MESMA transação do registro da solicitação: não existe
//      export entregue sem linha em audit_logs (quem, quando, IP, protocolo,
//      linhas por tabela e SHA-256 do pacote entregue).
export const COTA_EXPORTS_24H = 3;
export const MAX_TENTATIVAS_DESAFIO = 5;
const TTL_TOTP_MS = 5 * 60 * 1000;
const TTL_EMAIL_MS = 10 * 60 * 1000;

@Injectable()
export class LgpdSelfExportService {
  constructor(
    @InjectRepository(LgpdExportChallenge) private readonly desafios: Repository<LgpdExportChallenge>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly lgpd: LgpdService,
    private readonly mfa: MfaService,
    private readonly throttle: LoginThrottleService,
    private readonly email: EmailService,
    private readonly audit: AuditLogsService,
    private readonly dataSource: DataSource,
  ) {}

  private chaveLockout(userId: string) {
    return `lgpd-export:${userId}`;
  }

  private hashCodigo(desafioId: string, codigo: string): string {
    // HMAC ligado ao id do desafio: o mesmo código em dois desafios gera
    // hashes diferentes, e um dump do banco não vira tabela de 10^6 entradas.
    const segredo = process.env.JWT_SECRET || 'lgpd-export';
    return createHmac('sha256', segredo).update(`${desafioId}:${codigo}`).digest('hex');
  }

  private async falha(userId: string, tenantId: string | undefined, etapa: string, ip?: string, extra?: Record<string, unknown>) {
    const lockMs = await this.throttle.registrarFalha(this.chaveLockout(userId));
    await this.audit.log({
      tenantId, userId, action: 'DATA_EXPORT_SELF_FAILED', resource: 'users', resourceId: userId, ip,
      metadata: { etapa, bloqueado: lockMs > 0, ...extra },
    });
  }

  async iniciarDesafio(userId: string, password: string, ip?: string) {
    await this.throttle.assertNaoBloqueado(this.chaveLockout(userId));
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOne();
    if (!user) throw new UnauthorizedException('Conta não encontrada');

    const senhaOk = await verifyPassword(user.passwordHash, password).catch(() => false);
    if (!senhaOk) {
      await this.falha(userId, user.tenantId ?? undefined, 'senha', ip);
      throw new UnauthorizedException('Senha incorreta');
    }

    // Um desafio aberto por vez: iniciar outro invalida os anteriores.
    await this.desafios.update({ userId, usadoEm: IsNull() }, { usadoEm: new Date() });

    const metodo = user.mfaEnabled ? MetodoSegundoFator.TOTP : MetodoSegundoFator.EMAIL;
    const desafio = await this.desafios.save(this.desafios.create({
      userId, metodo, ip: ip ?? null,
      expiraEm: new Date(Date.now() + (metodo === MetodoSegundoFator.TOTP ? TTL_TOTP_MS : TTL_EMAIL_MS)),
    }));

    if (metodo === MetodoSegundoFator.EMAIL) {
      const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await this.desafios.update(desafio.id, { codigoHash: this.hashCodigo(desafio.id, codigo) });
      await this.email.otpVerificacao(user.email, user.name, codigo, 'exportar uma cópia dos seus dados pessoais (LGPD)');
    }

    await this.audit.log({
      tenantId: user.tenantId ?? undefined, userId, action: 'DATA_EXPORT_SELF_CHALLENGE', resource: 'users', resourceId: userId, ip,
      metadata: { desafioId: desafio.id, metodo },
    });

    return {
      challengeId: desafio.id,
      metodo,
      expiraEm: desafio.expiraEm.toISOString(),
      ...(metodo === MetodoSegundoFator.EMAIL ? { destino: mascararEmail(user.email) } : {}),
    };
  }

  async exportar(userId: string, challengeId: string, codigo: string, ip?: string, userAgent?: string):
    Promise<{ protocolo: string; sha256: string; pacote: PacotePortabilidade }> {
    await this.throttle.assertNaoBloqueado(this.chaveLockout(userId));
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Conta não encontrada');
    const tenantId = user.tenantId ?? undefined;

    const desafio = await this.desafios.findOne({ where: { id: challengeId, userId } });
    if (!desafio || desafio.usadoEm || desafio.expiraEm.getTime() < Date.now() || desafio.tentativas >= MAX_TENTATIVAS_DESAFIO) {
      await this.falha(userId, tenantId, 'desafio_invalido', ip, { challengeId });
      throw new UnauthorizedException('Desafio inválido, expirado ou já usado — confirme a senha novamente');
    }

    const codigoOk = desafio.metodo === MetodoSegundoFator.TOTP
      ? await this.mfa.validateCode(userId, codigo)
      : this.confere(desafio, codigo);
    if (!codigoOk) {
      await this.desafios.increment({ id: desafio.id }, 'tentativas', 1);
      await this.falha(userId, tenantId, 'codigo', ip, { challengeId, metodo: desafio.metodo });
      throw new UnauthorizedException('Código inválido');
    }

    // Consumo atômico: só um POST vence a corrida pelo mesmo desafio.
    const consumido = await this.dataSource.query(
      `UPDATE lgpd_export_challenges SET usado_em = now() WHERE id = $1 AND usado_em IS NULL RETURNING id`,
      [desafio.id],
    );
    // TypeORM/pg devolve [linhas, rowCount] para UPDATE ... RETURNING.
    const linhas = Array.isArray(consumido?.[0]) ? consumido[0] : consumido;
    if (!linhas?.length) {
      throw new UnauthorizedException('Desafio já utilizado');
    }
    await this.throttle.registrarSucesso(this.chaveLockout(userId));

    return this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`lgpd-export:${userId}`]);
      const [{ n }] = await manager.query(
        `SELECT count(*)::int AS n FROM lgpd_requests
          WHERE user_id = $1 AND request_type = 'PORTABILIDADE' AND protocolo LIKE 'POR-%'
            AND created_at > now() - interval '24 hours'`,
        [userId],
      );
      if (n >= COTA_EXPORTS_24H) {
        await this.audit.log({
          tenantId, userId, action: 'DATA_EXPORT_SELF_QUOTA', resource: 'users', resourceId: userId, ip,
          metadata: { cota: COTA_EXPORTS_24H, janelaHoras: 24 },
        });
        throw new HttpException(
          `Limite de ${COTA_EXPORTS_24H} exportações em 24 horas atingido. Tente novamente mais tarde.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const ids = await this.lgpd.resolverTitular(userId);
      const pacote = await this.lgpd.montarPacotePortabilidade(ids);

      const req = manager.getRepository(LgpdRequest).create({
        userId, tenantId, requestType: LgpdRequestType.PORTABILIDADE, status: LgpdRequestStatus.CONCLUIDO,
        description: 'Portabilidade em autoatendimento (senha + 2º fator)', ip, respondedAt: new Date(),
      });
      const salvo = await manager.getRepository(LgpdRequest).save(req);
      const protocolo = `POR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${salvo.id.slice(0, 8).toUpperCase()}`;
      await manager.getRepository(LgpdRequest).update(salvo.id, { protocolo });

      const corpo = { protocolo, ...pacote };
      const sha256 = createHash('sha256').update(JSON.stringify(corpo)).digest('hex');
      const porTabela: Record<string, number> = {};
      for (const s of pacote.secoes) porTabela[`${s.tabela}.${s.vinculo}`] = s.registros.length;

      await manager.getRepository(AuditLog).save(manager.getRepository(AuditLog).create({
        tenantId, userId, action: 'DATA_EXPORT_SELF', resource: 'users', resourceId: userId, ip,
        metadata: {
          protocolo, lgpdRequestId: salvo.id, metodoSegundoFator: desafio.metodo, desafioId: desafio.id,
          sha256, registros: pacote.resumo.registros, porTabela, userAgent: userAgent?.slice(0, 200) ?? null,
        },
      }));

      return { protocolo, sha256, pacote: corpo as PacotePortabilidade & { protocolo: string } };
    });
  }

  private confere(desafio: LgpdExportChallenge, codigo: string): boolean {
    if (!desafio.codigoHash) return false;
    const a = Buffer.from(this.hashCodigo(desafio.id, codigo), 'hex');
    const b = Buffer.from(desafio.codigoHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

export function mascararEmail(email: string): string {
  const [local, dominio] = email.split('@');
  if (!dominio) return '***';
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(1, local.length - 2))}@${dominio}`;
}
