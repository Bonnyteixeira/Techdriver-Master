import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Body, Controller, Get, NotFoundException, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { DriverRegistrationService } from './driver-registration.service';
import { CompletarCadastroMotoristaDto, RegisterDriverDto, RegisterDriverExistingAccountDto } from './dto/register-driver.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Controller PÚBLICO (sem JwtAuthGuard/RolesGuard) — deliberado: um motorista
// se autocadastrando ainda não tem conta, então tudo aqui roda sem sessão.
// Não reaproveita MotoristasController porque ele é guardado a nível de
// classe (@UseGuards(JwtAuthGuard,...)); ver contexto no plano desta feature.
// `tenantId` obrigatório passa por ParseUUIDPipe: ausente/malformado → 400
// (antes virava `where: { tenantId: undefined }` no TypeORM → 500).
@ApiTags('Autocadastro de Motorista (app mobile)')
@Controller()
@ContextoRlsDaRota('rede', 'autocadastro: valida o tenantId informado (franquia ATIVA) antes de gravar')
export class DriverRegistrationController {
  constructor(private readonly svc: DriverRegistrationService) {}

  // F0-06 — o fallback "1º tenant ATIVO" foi removido: podia ser a Holding
  // (Matriz, ATIVA e sem operação) e cadastrar passageiros/motoristas numa
  // operação que não é a cidade deles. O tenant SEMPRE vem da tela de
  // Localização (GET /public/franchise-locations); sem ele → 400.
  @Get('tenants/public/default')
  @ApiQuery({ name: 'tenantId', required: true, description: 'Tenant já resolvido pela tela de Localização' })
  @ApiOperation({ summary: 'Dados públicos (id/nome/métodos de pagamento) da operação escolhida na Localização' })
  async defaultTenant(@Query('tenantId', ParseUUIDPipe) tenantId: string) {
    // O wizard de passageiro (Etapa 05 — Métodos de Pagamento) reusa este
    // mesmo endpoint pra ler enabledPaymentMethods, mas precisa do tenant
    // REAL já resolvido pela Localização (@store/app.store tenantId) — nunca
    // do "1º ATIVO" quando esse já existe, senão mostraria métodos de
    // pagamento de uma franquia errada.
    const tenant = await this.svc.getTenantById(tenantId);
    if (!tenant) throw new NotFoundException('Operação indisponível para cadastro');
    return { success: true, data: { id: tenant.id, name: tenant.name, enabledPaymentMethods: tenant.enabledPaymentMethods } };
  }

  @Get('drivers/registration/document-types')
  @ApiOperation({ summary: 'Etapa 04 — tipos de documento exigidos pelo tenant' })
  @ApiQuery({ name: 'tenantId', required: true })
  async documentTypes(@Query('tenantId', ParseUUIDPipe) tenantId: string) {
    const data = await this.svc.listDocumentTypes(tenantId);
    return { success: true, data };
  }

  @Get('drivers/registration/vehicle-categories')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Etapa 03 — categorias de veículo do tenant (id/nome/tipo/ícone apenas)' })
  @ApiQuery({ name: 'tenantId', required: true })
  async vehicleCategories(@Query('tenantId', ParseUUIDPipe) tenantId: string) {
    const data = await this.svc.listVehicleCategories(tenantId);
    return { success: true, data };
  }

  @Get('drivers/registration/service-options')
  @ApiOperation({ summary: 'Etapa 05 — Serviços Personalizados disponíveis para motorista, cadastrados pelo tenant (100% dinâmico, sem catálogo fixo)' })
  @ApiQuery({ name: 'tenantId', required: true })
  async serviceOptions(@Query('tenantId', ParseUUIDPipe) tenantId: string) {
    const data = await this.svc.listServiceOptions(tenantId);
    return { success: true, data };
  }

  @Get('drivers/registration/contract')
  @ApiOperation({ summary: 'Etapa 08 — contrato de parceria vigente do tenant' })
  @ApiQuery({ name: 'tenantId', required: true })
  async contract(@Query('tenantId', ParseUUIDPipe) tenantId: string) {
    const data = await this.svc.getContract(tenantId);
    return { success: true, data };
  }

  @Get('drivers/registration/billing-modalities')
  @ApiOperation({ summary: 'Etapa 09 — modalidades operacionais habilitadas pelo tenant' })
  @ApiQuery({ name: 'tenantId', required: true })
  async billingModalities(@Query('tenantId', ParseUUIDPipe) tenantId: string) {
    const { flags, plans } = await this.svc.listBillingModalities(tenantId);
    return { success: true, data: { flags, plans } };
  }

  @Post('drivers/register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Finaliza o autocadastro (Etapa 09→10) — cria User+Motorista+Veiculo+Documentos+Serviços e já retorna sessão logada' })
  async register(@Body() dto: RegisterDriverDto, @Req() req: Request) {
    const data = await this.svc.register(dto, req.ip);
    return { success: true, message: 'Cadastro enviado com sucesso', data };
  }
}

// RN-075 / D8 — passageiro autenticado vira motorista com a MESMA conta
// (sem criar usuário novo). Sempre pelo `sub` do JWT; tenant da conta.
@ApiTags('Autocadastro de Motorista (app mobile)')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('drivers/register')
export class DriverRegistrationExistingAccountController {
  constructor(private readonly svc: DriverRegistrationService) {}

  @Post('existing-account')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'RN-075 — cria o perfil de motorista na conta de passageiro autenticada' })
  async registerExisting(@CurrentUser('sub') userId: string, @Body() dto: RegisterDriverExistingAccountDto, @Req() req: Request) {
    const data = await this.svc.registerExistingAccount(userId, dto, req.ip);
    return { success: true, message: 'Cadastro de motorista enviado para análise', data };
  }

  // "Completar cadastro" — motorista criado pelo painel preenche no app o que
  // faltou. GET devolve o que já existe (pré-preenche o wizard); POST grava.
  // Sempre pelo `sub` do JWT: só mexe no próprio cadastro.
  @Get('completar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Dados já cadastrados pelo painel + o que falta (pré-preenche o "Completar cadastro")' })
  async getCompletar(@CurrentUser('sub') userId: string) {
    return { success: true, data: await this.svc.getCompletarCadastro(userId) };
  }

  @Post('completar')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Completa pelo app o cadastro de motorista iniciado no painel' })
  async completar(@CurrentUser('sub') userId: string, @Body() dto: CompletarCadastroMotoristaDto, @Req() req: Request) {
    const data = await this.svc.completarCadastroPainel(userId, dto, req.ip);
    return { success: true, message: 'Cadastro completo — enviado para análise da franquia', data };
  }
}
