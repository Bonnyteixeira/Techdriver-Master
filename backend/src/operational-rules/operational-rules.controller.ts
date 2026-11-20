import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery, ApiOperation } from '@nestjs/swagger';
import { OperationalRulesService, RequestingUser } from './operational-rules.service';
import { UpsertOperationalRuleDto } from './dto/upsert-operational-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';

// Leitura: papéis de franquia veem a própria regra (fail-closed no escopo).
const GESTAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN];
// TD-A01: escrita/exclusão de regra operacional = decisão de rede (rateio
// motorista/franquia/matriz). Só Matriz + financeiro da Matriz.
const GESTAO_ESCRITA_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN];

@ApiTags('Gestão Operacional — Regras Operacionais')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('gestao-operacional')
@Roles(...GESTAO_ROLES)
@Controller('operational-rules')
export class OperationalRulesController {
  constructor(private readonly svc: OperationalRulesService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  // Menu do Motorista — Carteira ("Modalidade Operacional" / "Repasse
  // Programado"). Precisa vir ANTES de qualquer rota GET de um segmento com
  // parâmetro (não há hoje, mas segue a convenção do resto do backend) e
  // sobrescreve @Roles(...GESTAO_ROLES) da classe via @Roles no método
  // (RolesGuard usa getAllAndOverride — método sempre vence a classe).
  @Get('me')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Modalidade operacional / percentual / repasse do motorista logado — GET /operational-rules/me' })
  async minhaModalidade(@CurrentUser() user: { sub: string }) {
    const regra = await this.svc.resolveComoMotorista(user.sub);
    return {
      success: true,
      data: {
        modeloOperacao: regra.modeloOperacao,
        percentualMotorista: Number(regra.percentualMotorista),
        timingRepasse: regra.timingRepasse,
      },
    };
  }

  @Get('resolver')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'categoria', required: false })
  @ApiQuery({ name: 'cidade', required: false })
  async resolver(
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @Query('tenantId') tenantId?: string,
    @Query('categoria') categoria?: string,
    @Query('cidade') cidade?: string,
  ) {
    const data = await this.svc.resolve(this.resolveScope(user, tenantId), categoria, cidade);
    return { success: true, data };
  }

  @Post()
  @Roles(...GESTAO_ESCRITA_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  async upsert(@CurrentUser() user: RequestingUser, @Body() dto: UpsertOperationalRuleDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.upsert(this.resolveScope(user, tenantId), dto, user);
    return { success: true, data };
  }

  @Delete(':id')
  @Roles(...GESTAO_ESCRITA_ROLES)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.remove(id, user);
    return { success: true };
  }
}
