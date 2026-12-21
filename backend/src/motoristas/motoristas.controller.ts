import {
  Controller, Get, Post, Put, Patch, Delete, Body, Param, Query, Req,
  UseGuards, ParseUUIDPipe, ParseEnumPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { GrupoAtividade } from './atividades.catalogo';
import { dataDaQuery } from '../common/historico-atividades/historico-atividades';
import { MotoristasService, RequestingUser, scopedTenantId } from './motoristas.service';
import { CreateMotoristaDto } from './dto/create-motorista.dto';
import { UpdateMotoristaDto } from './dto/update-motorista.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UpdateMyPhotoDto } from './dto/update-my-photo.dto';
import { RequestPhoneChangeDto, RequestEmailChangeDto, ConfirmOtpDto } from '../passageiros/dto/change-contact.dto';
import { SubmitDriverDocumentDto } from './dto/submit-document.dto';
import { UpdateMeusServicosDto } from './dto/update-meus-servicos.dto';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { assertValidTenantIdParam, resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';
import { MotoristaSatus, MotoristaOnlineStatus } from './entities/motorista.entity';

const MOTORISTA_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];
// Fechamento pra produção (2026-09-22) — Central Operacional Live (achado do
// Gate Adversarial: "FRANCHISEE 403") consome GET /motoristas pra montar o
// dashboard ao vivo da própria franquia. FRANCHISEE só entra na LISTAGEM
// (leitura, sempre travada no próprio tenant por scopedTenantId) — nunca nos
// endpoints de gestão/aprovação de cadastro, que continuam só pra
// TENANT_ADMIN/MANAGER.
const MOTORISTA_READ_ROLES = [...MOTORISTA_MGMT_ROLES, Role.FRANCHISEE];

@ApiTags('Motoristas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('motoristas')
@Controller('motoristas')
export class MotoristasController {
  constructor(private readonly motoService: MotoristasService) {}

  @Get()
  @Roles(...MOTORISTA_READ_ROLES)
  @ApiOperation({ summary: 'Listar motoristas' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: MotoristaSatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    // Gate adversarial Central Operacional Live (F-03): status inválido
    // ("'", "1 OR 1=1", etc.) chegava intacto até a query TypeORM contra a
    // coluna enum — nunca era SQL injection (bind parametrizado), mas
    // Postgres rejeitava o valor e o QueryFailedError subia como 500 não
    // capturado. ParseEnumPipe({optional:true}) valida ANTES do service:
    // ausente passa `undefined`, valor fora do enum vira 400 limpo.
    @Query('status', new ParseEnumPipe(MotoristaSatus, { optional: true })) status?: MotoristaSatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz
    // (MASTER_ROLES, mesmo `adminRoles` usado pelo scopedTenantId local deste
    // módulo) → 400, não 500. Franquia tem o parâmetro ignorado de qualquer forma.
    if (MASTER_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const result = await this.motoService.findAll(user, tenantId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Estatísticas de motoristas' })
  async getStats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.motoService.getStats(scopedTenantId(user, tenantId));
    return { success: true, data };
  }

  @Get('atividades')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Histórico de atividades dos motoristas' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'motoristaId', required: false })
  @ApiQuery({ name: 'grupo', required: false, description: 'CADASTRO | DOCUMENTOS | STATUS | DADOS | CATEGORIAS | FINANCEIRO | ACESSOS | OUTROS' })
  @ApiQuery({ name: 'busca', required: false, description: 'Nome, e-mail ou telefone do motorista' })
  @ApiQuery({ name: 'de', required: false, description: 'ISO 8601 — padrão: 7 dias atrás' })
  @ApiQuery({ name: 'ate', required: false, description: 'ISO 8601 — padrão: agora (janela máx. 366 dias)' })
  async listActivities(
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @Query('tenantId') tenantId?: string,
    @Query('motoristaId') motoristaId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 25,
    @Query('grupo') grupo?: string,
    @Query('busca') busca?: string,
    @Query('de') de?: string,
    @Query('ate') ate?: string,
  ) {
    const scope = resolveTenantScopeOrNull(user, tenantId); // item 3 §10: fail-CLOSED
    const result = await this.motoService.listActivities(scope, {
      alvoId: motoristaId || undefined,
      grupo: (grupo || undefined) as GrupoAtividade | undefined,
      busca: busca?.slice(0, 100) || undefined,
      de: dataDaQuery(de),
      ate: dataDaQuery(ate),
      page: +page,
      limit: +limit,
    });
    return { success: true, ...result };
  }

  // Rota de UM segmento — precisa vir ANTES de GET ':id' no registro, senão o
  // Express casa "me" como se fosse um :id (mesmo achado real já documentado
  // em CorridasController pra 'oferta-pendente'/'aceita-atual').
  //
  // Sem isso, o app do motorista não tinha nenhum jeito de saber o próprio
  // Motorista.id/tenantId pra montar o payload de POST /tracking/location
  // (que exige {driverId, tenantId} explícitos) enquanto só "Online"
  // aguardando corrida — só descobria isso de carona em telas que já
  // dependiam de uma corrida existir (oferta/aceita). Por isso o Home nunca
  // reportava GPS sozinho, e o motor de despacho nunca via o motorista como
  // candidato até ele já estar dentro de uma corrida.
  @Get('me')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Perfil mínimo (id/tenantId) do motorista logado — pro app montar POST /tracking/location' })
  async getMe(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.motoService.getMe(user.sub);
    return { success: true, data };
  }

  // P0-16 / TELA-05 — situação da conta (status, motivo, pendências). Rota
  // fixa: vem antes de GET ':id'.
  @Get('me/account-status')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Situação da conta do motorista logado — só ATIVO entra no modo operacional (RN-037)' })
  async getMyAccountStatus(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.motoService.getAccountStatus(user.sub);
    return { success: true, data };
  }

  // Mesmo motivo do getMe acima — rota de UM segmento fixo, precisa vir
  // ANTES de GET ':id'/':id/servicos-personalizados' no registro.
  @Get('me/servicos-personalizados')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Serviços Personalizados selecionados pelo motorista logado no autocadastro' })
  async getMeusServicosPersonalizados(@CurrentUser() user: RequestingUser & { sub: string }) {
    const motorista = await this.motoService.getMe(user.sub);
    const data = await this.motoService.listServiceOptions(motorista.id);
    return { success: true, data };
  }

  // "Meus serviços" — todos os serviços ativos da franquia com o que o
  // motorista já aceita oferecer. Rotas de 3 segmentos fixos: não colidem
  // com ':id/servicos-personalizados'.
  @Get('me/servicos-personalizados/disponiveis')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Serviços personalizados da franquia do motorista logado, com "aceito" por serviço' })
  async listarMeusServicos(@CurrentUser('sub') userId: string) {
    const data = await this.motoService.listarMeusServicos(userId);
    return { success: true, data };
  }

  @Put('me/servicos-personalizados')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Define os serviços personalizados que o motorista logado aceita oferecer (lista completa)' })
  async salvarMeusServicos(@CurrentUser('sub') userId: string, @Body() dto: UpdateMeusServicosDto) {
    const data = await this.motoService.salvarMeusServicos(userId, dto.servicoIds);
    return { success: true, message: 'Serviços atualizados', data };
  }

  @Get('me/atividades')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Histórico de aprovações/alterações do motorista logado' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getMinhasAtividades(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    const result = await this.motoService.listMinhasAtividades(user.sub, +page, +limit);
    return { success: true, ...result };
  }

  // "Editar Perfil" (app motorista) — BR-PROF-*. Rotas de segmento fixo,
  // mesmo motivo de ordenação de 'me'/'me/atividades' acima: precisam vir
  // antes de GET/PATCH ':id'.
  @Get('me/profile')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Perfil completo do motorista logado — Editar Perfil' })
  async getMyProfile(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.motoService.getMyProfile(user.sub);
    return { success: true, data };
  }

  @Patch('me/profile')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Atualizar perfil do motorista logado (nunca CPF/data de nascimento/status)' })
  async updateMyProfile(@Body() dto: UpdateMyProfileDto, @CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    const data = await this.motoService.updateMyProfile(user.sub, dto, req.ip);
    return { success: true, message: 'Perfil atualizado com sucesso.', data };
  }

  @Post('me/profile/photo')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Atualizar foto de perfil do motorista logado' })
  async updateMyPhoto(@Body() dto: UpdateMyPhotoDto, @CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    const data = await this.motoService.updateMyPhoto(user.sub, dto.photoBase64, req.ip);
    return { success: true, message: 'Foto de perfil atualizada com sucesso.', data };
  }

  @Delete('me/profile/photo')
  @Roles(Role.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover foto de perfil do motorista logado' })
  async deleteMyPhoto(@CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    await this.motoService.deleteMyPhoto(user.sub, req.ip);
    return { success: true, message: 'Foto de perfil removida.' };
  }

  // ─── "Meu Perfil" — Troca de telefone/e-mail (BR-PERFIL-004/005) ──────────
  // Espelha 1:1 as rotas equivalentes de PassengerProfileController.

  @Post('me/profile/phone/request-otp')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Passo 1 da troca de telefone — envia código de confirmação por e-mail' })
  async requestPhoneChange(@Body() dto: RequestPhoneChangeDto, @CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    const data = await this.motoService.requestPhoneChange(user.sub, dto, req.ip);
    return { success: true, message: `Código enviado para ${data.sentTo}.`, data };
  }

  @Post('me/profile/phone/confirm-otp')
  @Roles(Role.DRIVER)
  // M-19: trava de força-bruta no OTP (6 dígitos). 5 tentativas / 5 min por
  // usuário, somada ao código de uso único + expiração de 10 min já existentes.
  @Throttle({ default: { limit: 5, ttl: 300000 } })
  @ApiOperation({ summary: 'Passo 2 da troca de telefone — confirma o código e grava o novo telefone' })
  async confirmPhoneChange(@Body() dto: ConfirmOtpDto, @CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    const data = await this.motoService.confirmPhoneChange(user.sub, dto, req.ip);
    return { success: true, message: 'Telefone atualizado com sucesso.', data };
  }

  @Post('me/profile/email/request-otp')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Passo 1 da troca de e-mail — envia código de confirmação ao e-mail novo' })
  async requestEmailChange(@Body() dto: RequestEmailChangeDto, @CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    const data = await this.motoService.requestEmailChange(user.sub, dto, req.ip);
    return { success: true, message: `Código enviado para ${data.sentTo}.`, data };
  }

  @Post('me/profile/email/confirm-otp')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 5, ttl: 300000 } })
  @ApiOperation({ summary: 'Passo 2 da troca de e-mail — confirma o código e grava o novo e-mail' })
  async confirmEmailChange(@Body() dto: ConfirmOtpDto, @CurrentUser() user: RequestingUser & { sub: string }, @Req() req: Request) {
    const data = await this.motoService.confirmEmailChange(user.sub, dto, req.ip);
    return { success: true, message: 'E-mail atualizado com sucesso.', data };
  }

  @Get(':id')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Buscar motorista por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.findOne(id, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Cadastrar motorista' })
  async create(@Body() dto: CreateMotoristaDto, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.create(dto, user);
    return { success: true, message: 'Motorista cadastrado com sucesso', data };
  }

  @Patch(':id')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Atualizar motorista' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMotoristaDto, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.update(id, dto, user);
    return { success: true, message: 'Motorista atualizado', data };
  }

  // Gera (ou redefine) o login do app com senha temporária — troca obrigatória
  // no próximo acesso. A senha só aparece nesta resposta (e no e-mail, se ativo).
  @Post(':id/acesso-app')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Gerar login e senha temporária do app para o motorista' })
  async gerarAcessoApp(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.gerarAcessoApp(id, user);
    return { success: true, message: 'Acesso ao app gerado', data };
  }

  @Patch(':id/approve')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Aprovar motorista' })
  async approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.approve(id, user);
    return { success: true, message: 'Motorista aprovado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Ativar motorista' })
  async activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.activate(id, user);
    return { success: true, message: 'Motorista ativado', data };
  }

  @Post(':id/iniciar-analise')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Abre a análise de um cadastro pendente (PENDENTE → EM_ANALISE)' })
  async iniciarAnalise(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.iniciarAnalise(id, user);
    return { success: true, data };
  }

  @Post(':id/mensagem')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Envia uma mensagem in-app avulsa ao motorista (tela de Análise de Cadastro)' })
  async enviarMensagem(@Param('id', ParseUUIDPipe) id: string, @Body() body: { assunto: string; mensagem: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.enviarMensagem(id, body.assunto, body.mensagem, user);
    return { success: true, message: 'Mensagem enviada', data };
  }

  @Patch(':id/reprovar-cadastro')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Recusa o cadastro do motorista (status → REPROVADO)' })
  async reprovarCadastro(@Param('id', ParseUUIDPipe) id: string, @Body() body: { motivo: string; observacao?: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.reprovarCadastro(id, body.motivo, body.observacao, user);
    return { success: true, message: 'Cadastro reprovado', data };
  }

  @Patch(':id/suspend')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Suspender motorista' })
  async suspend(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.suspend(id, body.reason, user);
    return { success: true, message: 'Motorista suspenso', data };
  }

  @Patch(':id/block')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Bloquear motorista' })
  async block(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.block(id, body.reason, user);
    return { success: true, message: 'Motorista bloqueado', data };
  }

  @Post(':id/status')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Alterar status online do motorista — POST /drivers/status (ONLINE/OFFLINE/BUSY)' })
  async setOnlineStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: MotoristaOnlineStatus },
    @CurrentUser() user: RequestingUser,
  ) {
    const data = await this.motoService.setOnlineStatus(id, body.status, user);
    return { success: true, message: `Motorista ${body.status.toLowerCase()}`, data };
  }

  @Post(':id/documents')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Enviar documentos do motorista — POST /drivers/documents' })
  async submitDocuments(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SubmitDriverDocumentDto,
    @CurrentUser() user: RequestingUser,
  ) {
    const data = await this.motoService.addDocument(id, body.documentType, body.documentUrl, user);
    return { success: true, message: 'Documento enviado para análise', data };
  }

  @Get(':id/categorias')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Categorias de serviço habilitadas para o motorista' })
  async getCategorias(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.motoService.getEnabledCategories(id);
    return { success: true, data };
  }

  @Patch(':id/categorias')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Atualizar categorias de serviço habilitadas para o motorista' })
  async updateCategorias(@Param('id', ParseUUIDPipe) id: string, @Body() patch: Record<string, boolean>, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.updateEnabledCategories(id, patch, user);
    return { success: true, message: 'Categorias atualizadas', data };
  }

  @Get(':id/servicos-personalizados')
  @Roles(...MOTORISTA_MGMT_ROLES)
  @ApiOperation({ summary: 'Serviços Personalizados que o motorista selecionou no autocadastro (Etapa 05)' })
  async getServicosPersonalizados(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.motoService.listServiceOptions(id, user);
    return { success: true, data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover motorista (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.motoService.softDelete(id, user);
    return { success: true, message: 'Motorista removido' };
  }
}
