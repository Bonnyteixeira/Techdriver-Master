import { Controller, Post, Get, Body, Query, UseGuards, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { AssessRiskDto } from './dto/assess-risk.dto';
import { DynamicPricingDto } from './dto/dynamic-pricing.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

@ApiTags('AI — Inteligência Artificial')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  // doc/14 §Score de Risco / §Detecção de Fraudes — RN-IA-001 a RN-IA-005
  @Post('risk/assess')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Avaliar score de risco de uma entidade — doc/14 §Detecção de Fraudes' })
  async assessRisk(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: AssessRiskDto,
  ) {
    const data = await this.aiService.assessRisk({ tenantId, ...dto });
    return { success: true, data };
  }

  // doc/14 §Precificação Inteligente — multiplica tarifas por oferta/demanda
  @Post('pricing/multiplier')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Calcular multiplicador de surto por oferta/demanda — doc/14 §Precificação Inteligente' })
  async getDynamicMultiplier(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: DynamicPricingDto,
  ) {
    const data = await this.aiService.getDynamicMultiplier({ tenantId, ...dto });
    return { success: true, data };
  }

  // Relatórios inteligentes — resumo consolidado com recomendações automáticas.
  // Matriz (ADMIN_ROLES) pode passar ?tenantId= pra inspecionar uma franquia
  // específica ou omitir pra ver a rede inteira agregada — mesma convenção de
  // AnalyticsController.scope(). Papel de franquia sempre travado no próprio tenant.
  @Get('insights')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Dashboard de insights inteligentes com recomendações — doc/14 §Relatórios' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getInsights(
    @CurrentUser() user: { role: Role; tenantId?: string | null },
    @Query('tenantId') queryTenantId?: string,
  ) {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    // Gate 10 (G10-10): ?tenantId não-UUID → 400, não 500 no cast ::uuid do SQL.
    if (queryTenantId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(queryTenantId)) {
      throw new BadRequestException('tenantId inválido — deve ser um UUID');
    }
    // Gate 10 (G10-02) — fail-CLOSED, igual a AnalyticsController.scope():
    // papel de franquia sem operação vinculada NÃO recebe a rede inteira via
    // fallback silencioso (`user.tenantId ?? undefined` → undefined → tudo).
    if (!isAdmin && !user.tenantId) {
      throw new ForbiddenException('Usuário sem operação vinculada não pode consultar insights');
    }
    const tenantId = isAdmin ? (queryTenantId || undefined) : (user.tenantId ?? undefined);
    const data = await this.aiService.getInsights(tenantId);
    return { success: true, data };
  }

  // RN-IA-001 + RN-IA-002: histórico auditável de todas as análises.
  //
  // Fechamento pra produção (2026-09-22) — achado real: todos os 4 papéis
  // permitidos aqui são Matriz (nenhum papel de franquia tem acesso), e o
  // JWT deles carrega tenantId: null (jwt.strategy.ts). Repassar isso pra
  // `where: { tenantId: null }` no service nunca casava com um log real
  // (ai_logs.tenant_id sempre é o tenant real que disparou a análise, nunca
  // NULL) — GET /ai/logs sempre devolvia uma lista vazia pra Matriz, o único
  // público deste endpoint. Mesmo padrão já usado em getInsights: Matriz
  // pode passar ?tenantId= pra inspecionar uma franquia específica ou omitir
  // pra ver o histórico de toda a rede.
  @Get('logs')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Histórico de análises de IA (auditável) — RN-IA-001/002' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getLogs(
    @CurrentUser() user: { role: Role; tenantId?: string | null },
    @Query('tenantId') queryTenantId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    if (queryTenantId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(queryTenantId)) {
      throw new BadRequestException('tenantId inválido — deve ser um UUID');
    }
    // Auditoria de fechamento (2026-09-25): o escopo dependia só do @Roles
    // acima — incluir um papel de franquia ali no futuro abriria o histórico
    // de IA da rede inteira (?tenantId= livre ou omitido). resolveTenantScope
    // trava papel não-Matriz no tenant do JWT (fail-closed), independente da
    // lista de papéis; para a Matriz o comportamento é o mesmo de antes.
    const escopo = resolveTenantScope(user, queryTenantId);
    const result = await this.aiService.getLogs(escopo, +page, +limit);
    return { success: true, ...result };
  }
}
