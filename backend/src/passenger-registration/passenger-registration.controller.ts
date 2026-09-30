import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Body, Controller, NotFoundException, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PassengerRegistrationService } from './passenger-registration.service';
import { RegisterPassengerDto } from './dto/register-passenger.dto';

// Controller PÚBLICO (sem JwtAuthGuard/RolesGuard) — deliberado: um passageiro
// se autocadastrando ainda não tem conta, então tudo aqui roda sem sessão.
// Mesmo raciocínio de DriverRegistrationController
// (driver-registration/driver-registration.controller.ts) — não reaproveita
// PassageirosController porque ele é guardado a nível de classe.
@ApiTags('Autocadastro de Passageiro (app mobile)')
@Controller()
@ContextoRlsDaRota('rede', 'autocadastro: valida o tenantId informado (franquia ATIVA) antes de gravar')
export class PassengerRegistrationController {
  constructor(private readonly svc: PassengerRegistrationService) {}

  @Post('passengers/register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Finaliza o autocadastro (Etapa 05→06) — cria User+Passageiro(+Contato de Emergência) e já retorna sessão logada' })
  async register(@Body() dto: RegisterPassengerDto, @Req() req: Request) {
    const data = await this.svc.register(dto, req.ip);
    return { success: true, message: 'Cadastro enviado com sucesso', data };
  }
}
