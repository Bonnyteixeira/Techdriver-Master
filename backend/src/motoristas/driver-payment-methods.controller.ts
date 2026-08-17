import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { DriverPaymentMethodsService } from './driver-payment-methods.service';
import { CreateBankAccountDto } from './dto/create-bank-account.dto';
import { UpdateBankAccountDto } from './dto/update-bank-account.dto';
import { CreatePixKeyDto } from './dto/create-pix-key.dto';
import { UpdatePixKeyDto } from './dto/update-pix-key.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Formas de Recebimento (Menu do Motorista — Carteira). Todas as rotas são
// self-service do motorista logado — resolvido pelo JWT dentro do service,
// nunca por id vindo do cliente (BR-REC-001/002).
@ApiTags('Motoristas — Formas de Recebimento')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me')
export class DriverPaymentMethodsController {
  constructor(private readonly svc: DriverPaymentMethodsService) {}

  @Get('bank-accounts')
  @ApiOperation({ summary: 'Listar as próprias contas bancárias — GET /motoristas/me/bank-accounts' })
  async listBankAccounts(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.listBankAccounts(user.sub);
    return { success: true, data };
  }

  @Post('bank-accounts')
  @ApiOperation({ summary: 'Cadastrar nova conta bancária — POST /motoristas/me/bank-accounts' })
  async createBankAccount(@CurrentUser() user: { sub: string }, @Body() dto: CreateBankAccountDto) {
    const data = await this.svc.createBankAccount(user.sub, dto);
    return { success: true, data };
  }

  @Patch('bank-accounts/:id')
  @ApiOperation({ summary: 'Atualizar conta bancária — PATCH /motoristas/me/bank-accounts/:id' })
  async updateBankAccount(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBankAccountDto) {
    const data = await this.svc.updateBankAccount(user.sub, id, dto);
    return { success: true, data };
  }

  @Delete('bank-accounts/:id')
  @ApiOperation({ summary: 'Excluir conta bancária — DELETE /motoristas/me/bank-accounts/:id' })
  async deleteBankAccount(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.deleteBankAccount(user.sub, id);
    return { success: true };
  }

  @Patch('bank-accounts/:id/principal')
  @ApiOperation({ summary: 'Definir conta bancária como principal — PATCH /motoristas/me/bank-accounts/:id/principal' })
  async definirContaPrincipal(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.definirContaPrincipal(user.sub, id);
    return { success: true, data };
  }

  @Get('pix-keys')
  @ApiOperation({ summary: 'Listar as próprias chaves Pix — GET /motoristas/me/pix-keys' })
  async listPixKeys(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.listPixKeys(user.sub);
    return { success: true, data };
  }

  @Post('pix-keys')
  @ApiOperation({ summary: 'Cadastrar nova chave Pix — POST /motoristas/me/pix-keys' })
  async createPixKey(@CurrentUser() user: { sub: string }, @Body() dto: CreatePixKeyDto) {
    const data = await this.svc.createPixKey(user.sub, dto);
    return { success: true, data };
  }

  @Patch('pix-keys/:id')
  @ApiOperation({ summary: 'Atualizar chave Pix — PATCH /motoristas/me/pix-keys/:id' })
  async updatePixKey(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePixKeyDto) {
    const data = await this.svc.updatePixKey(user.sub, id, dto);
    return { success: true, data };
  }

  @Delete('pix-keys/:id')
  @ApiOperation({ summary: 'Excluir chave Pix — DELETE /motoristas/me/pix-keys/:id' })
  async deletePixKey(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.deletePixKey(user.sub, id);
    return { success: true };
  }

  @Patch('pix-keys/:id/principal')
  @ApiOperation({ summary: 'Definir chave Pix como principal — PATCH /motoristas/me/pix-keys/:id/principal' })
  async definirPixPrincipal(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.definirPixPrincipal(user.sub, id);
    return { success: true, data };
  }
}
