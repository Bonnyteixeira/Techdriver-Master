import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PassengerRegistrationService } from './passenger-registration.service';
import { CompletarCadastroPassageiroDto, RegisterPassengerDto } from './dto/register-passenger.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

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

// "Completar cadastro" — passageiro criado pelo painel preenche no app o que
// faltou (CPF, nascimento, endereço, telefone confirmado, foto, contato de
// emergência). Sempre pelo `sub` do JWT: só mexe no próprio cadastro.
@ApiTags('Autocadastro de Passageiro (app mobile)')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('passengers/register')
export class PassengerCompletarCadastroController {
  constructor(private readonly svc: PassengerRegistrationService) {}

  @Get('completar')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Dados já cadastrados pelo painel + o que falta (pré-preenche o "Completar cadastro")' })
  async getCompletar(@CurrentUser('sub') userId: string) {
    return { success: true, data: await this.svc.getCompletarCadastro(userId) };
  }

  @Post('completar')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Completa pelo app o cadastro de passageiro iniciado no painel' })
  async completar(@CurrentUser('sub') userId: string, @Body() dto: CompletarCadastroPassageiroDto, @Req() req: Request) {
    const data = await this.svc.completarCadastroPainel(userId, dto, req.ip);
    return { success: true, message: 'Cadastro completo', data };
  }
}