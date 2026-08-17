import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery, ApiOperation } from '@nestjs/swagger';
import { OperationalRulesService } from './operational-rules.service';
import { UpsertOperationalRuleDto } from './dto/upsert-operational-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

const GESTAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN];

@ApiTags('Gestão Operacional — Regras Operacionais')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...GESTAO_ROLES)
@Controller('operational-rules')
export class OperationalRulesController {
  constructor(private readonly svc: OperationalRulesService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || null;
    return user.tenantId ?? null;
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
  @ApiQuery({ name: 'tenantId', required: false })
  async upsert(@CurrentUser() user: { role: string; tenantId?: string | null }, @Body() dto: UpsertOperationalRuleDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.upsert(this.resolveScope(user, tenantId), dto);
    return { success: true, data };
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.svc.remove(id);
    return { success: true };
  }
}
