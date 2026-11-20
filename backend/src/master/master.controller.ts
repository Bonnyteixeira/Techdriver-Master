import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { TenantsService } from '../tenants/tenants.service';
import { CitiesService } from '../cities/cities.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { CorridasService } from '../corridas/corridas.service';
import { PaymentsService } from '../payments/payments.service';
import { SettingsService } from '../settings/settings.service';
import { BrandingService } from '../branding/branding.service';
import { UpdateBrandingDto } from '../branding/dto/update-branding.dto';
import { EnviarBrandAssetDto } from '../branding/dto/enviar-brand-asset.dto';
import { Throttle } from '@nestjs/throttler';
import { CreateTenantDto } from '../tenants/dto/create-tenant.dto';
import { UpdateTenantDto } from '../tenants/dto/update-tenant.dto';
import { CreateCityDto } from '../cities/dto/create-city.dto';
import { HOLDING_SLUG, TenantType } from '../tenants/entities/tenant.entity';
import { MasterService } from './master.service';
import { CreateFranchiseOnboardingDto } from './dto/create-franchise-onboarding.dto';
import { TransferFranchiseOwnershipDto } from './dto/transfer-franchise-ownership.dto';
import { UpdateFranchiseWizardDto } from './dto/update-franchise-wizard.dto';

@ApiTags('Master Panel')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
@Controller('master')
export class MasterController {
  constructor(
    private readonly tenantsService: TenantsService,
    private readonly citiesService: CitiesService,
    private readonly motoService: MotoristasService,
    private readonly passService: PassageirosService,
    private readonly corrService: CorridasService,
    private readonly paymentsService: PaymentsService,
    private readonly settingsService: SettingsService,
    private readonly brandingService: BrandingService,
    private readonly masterService: MasterService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard global — GET /master/dashboard' })
  async dashboard() {
    const [drivers, passengers, rides, financial, cities] = await Promise.all([
      this.motoService.getStats(undefined),
      // getStats de passageiros resolve o escopo por um requisitante; passar
      // `undefined` no lugar dele dava 500. O dashboard é de rede por definição
      // (as outras métricas também) e a classe já restringe o acesso à Matriz —
      // inclusive AUDITOR_ADMIN, que o helper de escopo sozinho barraria.
      this.passService.getStats({ role: Role.MASTER_ADMIN, tenantId: null }),
      this.corrService.getStats(undefined),
      this.paymentsService.getStats(undefined),
      this.citiesService.getStats(),
    ]);
    const tenants = await this.tenantsService.findAll(undefined, 1, 1);
    return {
      success: true,
      data: {
        totalOperations: tenants.meta.total,
        drivers,
        passengers,
        rides,
        financial,
        cities,
      },
    };
  }

  // ─── Tenants (GET /master/tenants, POST /master/tenants, PUT /master/tenants/:id) ───

  @Get('tenants')
  @ApiOperation({ summary: 'Listar todos os tenants — GET /master/tenants' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async tenants(
    @Query('status') status?: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.tenantsService.findAll(status, +page, +limit);
    return { success: true, ...result };
  }

  @Post('tenants')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Criar operação/tenant — POST /master/tenants' })
  async createTenant(@Body() dto: CreateTenantDto) {
    const data = await this.tenantsService.create(dto);
    return { success: true, message: 'Operação criada com sucesso', data };
  }

  @Patch('tenants/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar operação — PATCH /master/tenants/:id' })
  async updateTenant(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTenantDto, @CurrentUser('sub') requesterId: string) {
    const data = await this.tenantsService.update(id, dto, requesterId);
    return { success: true, message: 'Operação atualizada', data };
  }

  // Transferência de titularidade: troca empresa + responsável legal, bloqueia
  // os administradores do antigo dono e cria o admin do novo — numa transação.
  @Post('tenants/:id/transfer-ownership')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Transferir franquia para outro proprietário — POST /master/tenants/:id/transfer-ownership' })
  async transferOwnership(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferFranchiseOwnershipDto,
    @CurrentUser('sub') requesterId: string,
  ) {
    const data = await this.masterService.transferOwnership(id, dto, requesterId);
    return { success: true, message: 'Franquia transferida para o novo proprietário', data };
  }

  @Patch('tenants/:id/suspend')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Suspender operação — doc/9 §Funcionalidades' })
  async suspendTenant(@Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    const data = await this.tenantsService.suspend(id, reason);
    return { success: true, message: 'Operação suspensa', data };
  }

  @Patch('tenants/:id/block')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Bloquear operação — doc/9 §Funcionalidades' })
  async blockTenant(@Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    const data = await this.tenantsService.block(id, reason);
    return { success: true, message: 'Operação bloqueada', data };
  }

  @Get('tenants/:id/activation-readiness')
  @ApiOperation({ summary: 'Checklist de prontidão pra ativação operacional (cidade, categoria...) — GET /master/tenants/:id/activation-readiness' })
  async tenantActivationReadiness(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.tenantsService.getActivationReadiness(id);
    return { success: true, data };
  }

  @Patch('tenants/:id/activate')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Ativação operacional — homologa e coloca a franquia no ar (cidade passa a aparecer no app)' })
  async activateTenant(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') requesterId: string) {
    const data = await this.tenantsService.activate(id, requesterId);
    return { success: true, message: 'Operação ativada', data };
  }

  @Delete('tenants/:id')
  @Roles(Role.MASTER_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Encerrar operação (soft delete) — doc/9 §Funcionalidades' })
  async deleteTenant(@Param('id', ParseUUIDPipe) id: string) {
    await this.tenantsService.softDelete(id);
  }

  // ─── Franchises (GET /master/franchises, POST /master/franchises) ───

  @Get('franchises')
  @ApiOperation({ summary: 'Listar franquias — GET /master/franchises' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async franchises(@Query('page') page = 1, @Query('limit') limit = 20) {
    const result = await this.tenantsService.findAll(undefined, +page, +limit);
    // O módulo Franquias lista as três modalidades (Franquia, Unidade Própria,
    // White Label) — só a Holding fica de fora: ela é a visão da rede, não uma
    // operação. meta.total acompanha o filtro (antes contava a Holding e o card
    // "Total de Franquias" mostrava 1 numa rede vazia). Filtro por página, não no SQL.
    const data = result.data.filter(t => t.slug !== HOLDING_SLUG);
    const total = data.length;
    return { success: true, data, meta: { ...result.meta, total, totalPages: Math.ceil(total / (+limit || 1)) } };
  }

  @Post('franchises')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Cadastrar franquia — POST /master/franchises' })
  async createFranchise(@Body() dto: CreateTenantDto) {
    const data = await this.tenantsService.create({ ...dto, tenantType: TenantType.FRANQUIA } as any);
    return { success: true, message: 'Franquia criada com sucesso', data };
  }

  // P6 (hardening): substitui a orquestração de ~6 chamadas HTTP sequenciais
  // que o wizard de franquia (frontend) fazia sozinho — tenant, royalty, plano
  // de cobrança, gateways, configurações e o usuário administrador nascem
  // dentro de UMA transação de banco. Falha em qualquer etapa reverte tudo,
  // sem tenant/royalty/plano órfão e sem duplicar o cadastro num reenvio.
  @Post('franchises/onboarding')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Cadastro completo e transacional de franquia (wizard) — POST /master/franchises/onboarding' })
  async onboardFranchise(@Body() dto: CreateFranchiseOnboardingDto, @CurrentUser('sub') requesterId: string) {
    const data = await this.masterService.onboardFranchise(dto, requesterId);
    return { success: true, message: 'Franquia cadastrada com sucesso', data };
  }

  // Wizard de cadastro reaberto em modo edição: carrega e salva (numa
  // transação) dados, contrato, modalidades, integrações, módulos e marca.
  @Get('franchises/:id/wizard')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Dados do wizard de franquia para edição — GET /master/franchises/:id/wizard' })
  async carregarWizard(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.masterService.carregarWizard(id);
    return { success: true, data };
  }

  @Put('franchises/:id/wizard')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Salvar o wizard de franquia em modo edição (transacional) — PUT /master/franchises/:id/wizard' })
  async atualizarWizard(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFranchiseWizardDto,
    @CurrentUser('sub') requesterId: string,
  ) {
    const data = await this.masterService.atualizarWizard(id, dto, requesterId);
    return { success: true, message: 'Franquia atualizada', data };
  }

  // ─── White Labels (GET /master/whitelabels, POST /master/whitelabels) ───

  @Get('whitelabels')
  @ApiOperation({ summary: 'Listar White Labels — GET /master/whitelabels' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async whitelabels(@Query('page') page = 1, @Query('limit') limit = 20) {
    const result = await this.tenantsService.findAll(undefined, +page, +limit);
    const wl = { ...result, data: result.data.filter(t => t.tenantType === TenantType.WHITE_LABEL) };
    return { success: true, ...wl };
  }

  @Post('whitelabels')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Cadastrar White Label — POST /master/whitelabels' })
  async createWhiteLabel(@Body() dto: CreateTenantDto) {
    const data = await this.tenantsService.create({ ...dto, tenantType: TenantType.WHITE_LABEL } as any);
    return { success: true, message: 'White Label criado com sucesso', data };
  }

  // ─── Cities (GET /master/cities, POST /master/cities) ───

  @Get('cities')
  @ApiOperation({ summary: 'Listar cidades globais — GET /master/cities' })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async cities(
    @Query('state') state?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    const result = await this.citiesService.findAll(state, undefined, undefined, +page, +limit);
    return { success: true, ...result };
  }

  @Post('cities')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Criar cidade — POST /master/cities (RN-004)' })
  async createCity(@Body() dto: CreateCityDto) {
    const data = await this.citiesService.create(dto);
    return { success: true, message: 'Cidade criada com sucesso', data };
  }

  // ─── Financial (GET /master/financial) ───

  @Get('financial')
  @Roles(Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Financeiro global — GET /master/financial' })
  async financial() {
    const data = await this.paymentsService.getStats(undefined);
    return { success: true, data };
  }

  // ─── Audit (GET /master/audit) ───

  @Get('audit')
  @Roles(Role.MASTER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Auditoria global — GET /master/audit (RN-SEC-001)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async audit(@Query('page') page = 1, @Query('limit') limit = 50) {
    return {
      success: true,
      message: 'Auditoria completa disponível via módulo de logs. Integração com SIEM conforme doc/10.',
      data: { page: +page, limit: +limit, generatedAt: new Date().toISOString() },
    };
  }

  // ─── Configurações/integrações por franquia (GET/PUT /master/tenants/:id/settings) ───
  // Reaproveita o SettingsService (chave/valor por tenant) já usado pelo próprio painel da
  // franquia em GET/PUT /settings — aqui a Matriz pode ler/gravar as configurações de
  // QUALQUER tenant por ID, em vez de ficar restrita ao tenant do usuário logado.

  // Fechamento pra produção (2026-09-22) — sem @Roles próprio aqui, herdava o
  // default da classe (MASTER_ADMIN, SUPER_ADMIN, AUDITOR_ADMIN), deixando
  // AUDITOR_ADMIN ler configurações/integrações operacionais de QUALQUER
  // franquia. AUDITOR_ADMIN é papel de leitura de trilha financeira/SIEM
  // (RN-SEC-001), não de configuração de integrações de tenant — restrito
  // aos mesmos papéis do PUT desta mesma rota.
  @Get('tenants/:id/settings')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Configurações/integrações de uma franquia específica — GET /master/tenants/:id/settings' })
  async tenantSettings(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.settingsService.findAll(id);
    return { success: true, data };
  }

  @Put('tenants/:id/settings')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Atualizar configurações/integrações de uma franquia — PUT /master/tenants/:id/settings' })
  async updateTenantSettings(@Param('id', ParseUUIDPipe) id: string, @Body() updates: Record<string, string>, @CurrentUser('sub') userId?: string) {
    const data = await this.settingsService.upsertMany(id, updates, userId);
    return { success: true, message: 'Configurações atualizadas', data };
  }

  // Governança: a Matriz também pode configurar a marca de uma franquia
  // específica (o franqueado edita a própria via PATCH /branding). Mesmo
  // serviço, mesma auditoria (RN-WL-005) — só muda o tenant alvo.
  @Get('tenants/:id/branding')
  @ApiOperation({ summary: 'Identidade visual de uma franquia — GET /master/tenants/:id/branding' })
  async tenantBranding(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.brandingService.findByTenantId(id);
    return { success: true, data };
  }

  @Patch('tenants/:id/branding')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'A Matriz atualiza a identidade visual de uma franquia — PATCH /master/tenants/:id/branding' })
  async updateTenantBranding(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBrandingDto, @CurrentUser('sub') userId: string) {
    const data = await this.brandingService.update(id, userId, dto);
    return { success: true, message: 'Marca atualizada', data };
  }

  // Minha Marca (exclusiva White Label) operada pela Matriz para uma operação
  // escolhida: envio de logo/ícone/splash e histórico. O serviço recusa (403)
  // tenant que não seja WHITE_LABEL.
  @Post('tenants/:id/branding/assets')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'A Matriz envia logo/ícone/splash de uma operação White Label' })
  async enviarImagemMarca(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EnviarBrandAssetDto, @CurrentUser('sub') userId: string) {
    const data = await this.brandingService.enviarImagem(id, dto.tipo, dto.dataUrl, dto.nome, userId);
    return { success: true, data };
  }

  @Get('tenants/:id/branding/historico')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Histórico de alterações da marca de uma operação (RN-WL-005)' })
  async historicoMarca(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.brandingService.historico(id);
    return { success: true, data };
  }

  // Testes reais de conectividade (Google Maps, gateways, IA, WhatsApp) e pareamento por
  // QR Code vivem em IntegrationsController (POST/GET /master/integrations/*) — módulo dedicado.
}
