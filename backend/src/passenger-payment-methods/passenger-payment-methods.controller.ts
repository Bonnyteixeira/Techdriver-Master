import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PassengerPaymentMethodsService } from './passenger-payment-methods.service';
import { CreatePassengerPixKeyDto } from './dto/create-passenger-pix-key.dto';
import { UpdatePassengerPixKeyDto } from './dto/update-passenger-pix-key.dto';
import { UpdateCashPreferenceDto } from './dto/update-cash-preference.dto';
import { ConfirmarCartaoDto } from './dto/confirmar-cartao.dto';
import { UpdateDefaultPaymentMethodDto } from './dto/update-default-payment-method.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Formas de Pagamento do passageiro — self-service, resolvido pelo JWT
// dentro do service (nunca por id vindo do cliente). Prefixo em inglês
// (passengers/me) — mesmo escolhido em passenger-registration.controller.ts
// (passengers/register), distinto do passageiros/ em português usado pelo
// CRUD administrativo.
@ApiTags('Passageiros — Formas de Pagamento')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me')
export class PassengerPaymentMethodsController {
  constructor(private readonly svc: PassengerPaymentMethodsService) {}

  @Get('payment-methods')
  @ApiOperation({ summary: 'Visão geral — dinheiro + chaves Pix + cartões (sem token) — GET /passengers/me/payment-methods' })
  async listAll(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.listAll(user.sub);
    return { success: true, data };
  }

  @Patch('cash')
  @ApiOperation({ summary: 'Liga/desliga "aceito pagar em dinheiro" — PATCH /passengers/me/cash' })
  async setCashPreference(@CurrentUser() user: { sub: string }, @Body() dto: UpdateCashPreferenceDto) {
    const data = await this.svc.setCashPreference(user.sub, dto.aceitaDinheiro);
    return { success: true, data };
  }

  @Patch('default-payment-method')
  @ApiOperation({ summary: 'Define o método usado por padrão em toda solicitação de corrida — PATCH /passengers/me/default-payment-method' })
  async setDefaultPaymentMethod(@CurrentUser() user: { sub: string }, @Body() dto: UpdateDefaultPaymentMethodDto) {
    const data = await this.svc.setMetodoPagamentoPadrao(user.sub, dto.metodo);
    return { success: true, data };
  }

  @Get('pix-keys')
  @ApiOperation({ summary: 'Listar as próprias chaves Pix (reembolso/estorno) — GET /passengers/me/pix-keys' })
  async listPixKeys(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.listPixKeys(user.sub);
    return { success: true, data };
  }

  @Post('pix-keys')
  @ApiOperation({ summary: 'Cadastrar nova chave Pix — POST /passengers/me/pix-keys' })
  async createPixKey(@CurrentUser() user: { sub: string }, @Body() dto: CreatePassengerPixKeyDto) {
    const data = await this.svc.createPixKey(user.sub, dto);
    return { success: true, data };
  }

  @Patch('pix-keys/:id')
  @ApiOperation({ summary: 'Atualizar chave Pix — PATCH /passengers/me/pix-keys/:id' })
  async updatePixKey(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePassengerPixKeyDto) {
    const data = await this.svc.updatePixKey(user.sub, id, dto);
    return { success: true, data };
  }

  @Delete('pix-keys/:id')
  @ApiOperation({ summary: 'Excluir chave Pix — DELETE /passengers/me/pix-keys/:id' })
  async deletePixKey(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.deletePixKey(user.sub, id);
    return { success: true };
  }

  @Patch('pix-keys/:id/principal')
  @ApiOperation({ summary: 'Definir chave Pix como principal — PATCH /passengers/me/pix-keys/:id/principal' })
  async definirPixPrincipal(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.definirPixPrincipal(user.sub, id);
    return { success: true, data };
  }

  @Get('cards')
  @ApiOperation({ summary: 'Listar os próprios cartões tokenizados (sem token) — GET /passengers/me/cards' })
  async listCards(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.listCards(user.sub);
    return { success: true, data };
  }

  // CAP-02 — métodos da corrida disponíveis no tenant do JWT, provider de
  // cartão resolvido pelo roteador e a chave PÚBLICA dele (nunca a secreta).
  @Get('payment-config')
  @ApiOperation({ summary: 'Configuração de pagamento da corrida para o app — GET /passengers/me/payment-config' })
  async paymentConfig(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.paymentConfig(user.sub);
    return { success: true, data };
  }

  // P0-01 / CAP-03 — o cartão é digitado no SDK do gateway no aparelho; o
  // backend só prepara a intenção (SetupIntent) e confirma o resultado.
  @Post('cards/setup')
  @ApiOperation({ summary: 'Preparar o cadastro de cartão no SDK do gateway — POST /passengers/me/cards/setup' })
  async prepararCadastroCartao(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.prepararCadastroCartao(user.sub);
    return { success: true, data };
  }

  @Post('cards')
  @ApiOperation({ summary: 'Confirmar o cartão cadastrado no aparelho (só o id do SetupIntent) — POST /passengers/me/cards' })
  async confirmarCadastroCartao(@CurrentUser() user: { sub: string }, @Body() dto: ConfirmarCartaoDto) {
    const data = await this.svc.confirmarCadastroCartao(user.sub, dto);
    return { success: true, data };
  }

  @Delete('cards/:id')
  @ApiOperation({ summary: 'Excluir cartão — DELETE /passengers/me/cards/:id' })
  async deleteCard(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.deleteCard(user.sub, id);
    return { success: true };
  }

  @Patch('cards/:id/principal')
  @ApiOperation({ summary: 'Definir cartão como principal — PATCH /passengers/me/cards/:id/principal' })
  async definirCartaoPrincipal(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.definirCartaoPrincipal(user.sub, id);
    return { success: true, data };
  }
}
