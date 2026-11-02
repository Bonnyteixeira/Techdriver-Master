import {
  BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager } from 'typeorm';
import { createHash, randomInt } from 'crypto';
import { PhoneVerification, PhoneVerificationPurpose } from './entities/phone-verification.entity';
import { HOLDING_SLUG, Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { CanalOtp } from './sms/sms-provider';
import { OtpCanalService } from './canal/otp-canal.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';

const VALIDADE_MIN = 10;
const MAX_TENTATIVAS = 5;
const REENVIO_MIN_SEG = 60;
const MAX_ENVIOS_JANELA = 3;
const JANELA_ENVIOS_MIN = 15;
const TOKEN_VALIDADE = '30m';

// Normaliza para E.164 (+55 para números brasileiros de 10/11 dígitos).
export function normalizarTelefone(raw: string): string {
  const digitos = String(raw ?? '').replace(/\D/g, '');
  if (digitos.length === 10 || digitos.length === 11) return `+55${digitos}`;
  if (digitos.length >= 12 && digitos.length <= 15) return `+${digitos}`;
  throw new BadRequestException('Telefone inválido');
}

export function hashCodigo(id: string, codigo: string): string {
  return createHash('sha256').update(`${id}:${codigo}`).digest('hex');
}

export interface PhoneVerifiedClaims {
  type: 'phone-verified';
  vid: string;
  phone: string;
  tenantId: string;
  purpose: PhoneVerificationPurpose;
}

// RN-038 — OTP de telefone no cadastro (passageiro e motorista), telefone
// único por tenant. COMP-F0-02 — o cadastro só conclui com um telefone
// provado (token de uso único emitido aqui).
@Injectable()
export class PhoneVerificationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly canais: OtpCanalService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly tenantReadiness: TenantReadinessService,
  ) {}

  // Telefone único por operação (comparado só pelos dígitos — o legado grava
  // com máscara).
  async telefoneEmUso(tenantId: string, telefoneE164: string, manager?: EntityManager): Promise<boolean> {
    const nacional = telefoneE164.startsWith('+55') ? telefoneE164.slice(3) : telefoneE164.slice(1);
    const rows = await (manager ?? this.dataSource.manager).query(
      `SELECT 1 FROM users
        WHERE tenant_id = $1
          AND regexp_replace(coalesce(phone, ''), '\\D', '', 'g') IN ($2, $3)
        LIMIT 1`,
      [tenantId, nacional, telefoneE164.slice(1)],
    );
    return rows.length > 0;
  }

  async enviar(params: { tenantId: string; phone: string; purpose: PhoneVerificationPurpose; ip?: string }): Promise<{ verificationId: string; expiresAt: Date; reenviarEmSegundos: number; canal: CanalOtp }> {
    const telefone = normalizarTelefone(params.phone);
    const tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { id: params.tenantId, status: TenantStatus.ATIVO } });
    if (!tenant || tenant.slug === HOLDING_SLUG) throw new NotFoundException('Operação inválida ou indisponível para cadastro');
    // RN-036 — não gasta envio com cadastro que seria recusado na prontidão.
    await this.tenantReadiness.assertPronto(params.tenantId, params.purpose === PhoneVerificationPurpose.CADASTRO_MOTORISTA ? 'MOTORISTA' : 'PASSAGEIRO');
    if (await this.telefoneEmUso(params.tenantId, telefone)) throw new ConflictException('Telefone já cadastrado nesta operação');
    // D4 revisada — WhatsApp da franquia → da Matriz (ou SMS, se optado).
    const canal = await this.canais.resolver(params.tenantId);
    if (!canal) {
      throw new ServiceUnavailableException({
        code: this.canais.codigoIndisponivel,
        canal: this.canais.canal,
        message: this.canais.canal === 'WHATSAPP'
          ? 'Envio do código por WhatsApp indisponível no momento. Tente mais tarde.'
          : 'Envio de SMS indisponível no momento. Tente mais tarde.',
      });
    }

    const repo = this.dataSource.getRepository(PhoneVerification);
    const recentes = await repo
      .createQueryBuilder('v')
      .where('v.tenant_id = :t AND v.phone = :p', { t: params.tenantId, p: telefone })
      .andWhere(`v.created_at > now() - interval '${JANELA_ENVIOS_MIN} minutes'`)
      .orderBy('v.created_at', 'DESC')
      .getMany();
    if (recentes[0] && Date.now() - new Date(recentes[0].createdAt).getTime() < REENVIO_MIN_SEG * 1000) {
      throw new HttpException({ code: 'OTP_RESEND_TOO_SOON', message: 'Aguarde um minuto para pedir outro código.' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (recentes.length >= MAX_ENVIOS_JANELA) {
      throw new HttpException({ code: 'OTP_TOO_MANY_SENDS', message: 'Muitos códigos pedidos para este telefone. Tente novamente em alguns minutos.' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + VALIDADE_MIN * 60_000);
    const criado = await repo.save(repo.create({
      tenantId: params.tenantId, phone: telefone, purpose: params.purpose,
      codeHash: 'pendente', expiresAt, maxAttempts: MAX_TENTATIVAS, ip: params.ip ?? null,
    }));
    await repo.update(criado.id, { codeHash: hashCodigo(criado.id, codigo) });
    try {
      await canal.enviar(telefone, `TechDriver: seu código de verificação é ${codigo}. Válido por ${VALIDADE_MIN} minutos. Não compartilhe este código.`, { codigo, validadeMin: VALIDADE_MIN });
    } catch {
      // Código que não chegou não pode ficar válido nem contar na janela de
      // reenvio (o usuário tentaria de novo e levaria 429). O adapter já
      // registrou o motivo (sem o código).
      await repo.delete(criado.id);
      throw new ServiceUnavailableException({
        code: 'OTP_SEND_FAILED',
        canal: canal.canal,
        message: canal.canal === 'WHATSAPP'
          ? 'Não foi possível enviar o código por WhatsApp. Confira se o número tem WhatsApp e tente de novo.'
          : 'Não foi possível enviar o código por SMS. Tente de novo.',
      });
    }
    return { verificationId: criado.id, expiresAt, reenviarEmSegundos: REENVIO_MIN_SEG, canal: canal.canal };
  }

  async verificar(verificationId: string, codigo: string): Promise<{ phoneVerificationToken: string; phone: string }> {
    const repo = this.dataSource.getRepository(PhoneVerification);
    const v = await repo.createQueryBuilder('v').addSelect('v.codeHash').where('v.id = :id', { id: verificationId }).getOne();
    if (!v || v.consumedAt) throw new BadRequestException({ code: 'OTP_INVALID', message: 'Código inválido. Peça um novo código.' });
    if (new Date(v.expiresAt).getTime() < Date.now()) throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'Código expirado. Peça um novo código.' });
    if (v.attempts >= v.maxAttempts) throw new BadRequestException({ code: 'OTP_TOO_MANY_ATTEMPTS', message: 'Muitas tentativas. Peça um novo código.' });

    // Conta a tentativa de forma atômica antes de comparar (corrida entre
    // requisições paralelas não ganha tentativas extras).
    const inc = await repo.createQueryBuilder().update(PhoneVerification)
      .set({ attempts: () => 'attempts + 1' })
      .where('id = :id AND attempts < max_attempts AND consumed_at IS NULL', { id: v.id })
      .execute();
    if (!inc.affected) throw new BadRequestException({ code: 'OTP_TOO_MANY_ATTEMPTS', message: 'Muitas tentativas. Peça um novo código.' });

    if (hashCodigo(v.id, String(codigo ?? '').trim()) !== v.codeHash) {
      throw new BadRequestException({ code: 'OTP_INVALID', message: 'Código incorreto.' });
    }
    await repo.update(v.id, { verifiedAt: new Date() });
    const claims: PhoneVerifiedClaims = { type: 'phone-verified', vid: v.id, phone: v.phone, tenantId: v.tenantId, purpose: v.purpose };
    const phoneVerificationToken = await this.jwtService.signAsync(claims, { secret: this.configService.get('JWT_SECRET'), expiresIn: TOKEN_VALIDADE });
    return { phoneVerificationToken, phone: v.phone };
  }

  // Chamado DENTRO da transação do cadastro: valida o token, confere telefone
  // e tenant do formulário e consome a verificação (uso único — UPDATE
  // condicional, uma segunda tentativa com o mesmo token falha).
  async consumir(manager: EntityManager, token: string | undefined, esperado: { tenantId: string; phone: string; purpose: PhoneVerificationPurpose }): Promise<string> {
    if (!token) throw new BadRequestException({ code: 'PHONE_NOT_VERIFIED', message: 'Confirme seu telefone com o código de verificação.' });
    let claims: PhoneVerifiedClaims;
    try {
      claims = await this.jwtService.verifyAsync(token, { secret: this.configService.get('JWT_SECRET') });
    } catch {
      throw new UnauthorizedException({ code: 'PHONE_VERIFICATION_EXPIRED', message: 'A verificação do telefone expirou. Confirme o telefone de novo.' });
    }
    const telefone = normalizarTelefone(esperado.phone);
    if (claims.type !== 'phone-verified' || claims.tenantId !== esperado.tenantId || claims.phone !== telefone || claims.purpose !== esperado.purpose) {
      throw new BadRequestException({ code: 'PHONE_NOT_VERIFIED', message: 'O telefone informado não é o que foi verificado.' });
    }
    const r = await manager.createQueryBuilder().update(PhoneVerification)
      .set({ consumedAt: () => 'now()' })
      .where('id = :id AND verified_at IS NOT NULL AND consumed_at IS NULL', { id: claims.vid })
      .execute();
    if (!r.affected) throw new BadRequestException({ code: 'PHONE_NOT_VERIFIED', message: 'Esta verificação de telefone já foi usada. Confirme o telefone de novo.' });
    if (await this.telefoneEmUso(esperado.tenantId, telefone, manager)) throw new ConflictException('Telefone já cadastrado nesta operação');
    return telefone;
  }
}
