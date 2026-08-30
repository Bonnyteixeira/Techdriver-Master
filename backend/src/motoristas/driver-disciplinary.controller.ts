import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DriverDisciplinaryService } from './driver-disciplinary.service';
import { CreateDisciplinaryActionDto } from './dto/create-disciplinary-action.dto';
import { RequestingUser } from './motoristas.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';

const MOTORISTA_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Motoristas — Disciplina')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...MOTORISTA_MGMT_ROLES)
@RequireModule('motoristas')
@Controller('motoristas/disciplina')
export class DriverDisciplinaryController {
  constructor(private readonly svc: DriverDisciplinaryService) {}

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

  @Post()
  async create(@Body() dto: CreateDisciplinaryActionDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.create(dto, user);
    return { success: true, message: 'Ação disciplinar registrada', data };
  }
}
