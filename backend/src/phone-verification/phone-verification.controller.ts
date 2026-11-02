import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsString, IsUUID, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { PhoneVerificationService } from './phone-verification.service';
import { PhoneVerificationPurpose } from './entities/phone-verification.entity';

export class EnviarOtpDto {
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiProperty({ example: '(11) 99999-9999' }) @IsString() phone: string;
  @ApiProperty({ enum: PhoneVerificationPurpose }) @IsEnum(PhoneVerificationPurpose) purpose: PhoneVerificationPurpose;
}

export class VerificarOtpDto {
  @ApiProperty() @IsUUID() verificationId: string;
  @ApiProperty({ example: '123456' }) @Matches(/^\d{6}$/, { message: 'O código tem 6 dígitos' }) code: string;
}

// RN-038 — PÚBLICO (pré-cadastro, sem sessão). Teto por IP aqui; o service
// ainda limita reenvio (60 s) e envios por telefone (3 em 15 min) e
// tentativas por código (5).
@ApiTags('Verificação de telefone (app mobile)')
@Controller('public/phone-verification')
@ContextoRlsDaRota('rede', 'pré-cadastro: valida o tenantId informado (franquia ATIVA) antes de gravar')
export class PhoneVerificationController {
  constructor(private readonly svc: PhoneVerificationService) {}

  @Post('send')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Envia o código OTP para o telefone do cadastro — por WhatsApp (padrão, D4 revisada) ou SMS (OTP_CHANNEL=sms); `canal` na resposta' })
  async enviar(@Body() dto: EnviarOtpDto, @Req() req: Request) {
    return { success: true, data: await this.svc.enviar({ ...dto, ip: req.ip }) };
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Confere o código e devolve o token de telefone verificado (uso único no cadastro)' })
  async verificar(@Body() dto: VerificarOtpDto) {
    return { success: true, data: await this.svc.verificar(dto.verificationId, dto.code) };
  }
}
