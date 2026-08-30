import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CuponsVinculadosService } from './cupons-vinculados.service';
import { CreateCupomVinculadoDto } from './dto/create-cupom-vinculado.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { RequestingUser } from './passageiros.service';

const PASSAGEIRO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Passageiros — Cupons Vinculados')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...PASSAGEIRO_ROLES)
@RequireModule('passageiros')
@Controller('passageiros/cupons-vinculados')
export class CuponsVinculadosController {
  constructor(private readonly svc: CuponsVinculadosService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'passageiroId', required: false })
  async list(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('passageiroId') passageiroId?: string,
  ) {
    const data = passageiroId
      ? await this.svc.listPorPassageiro(passageiroId, user)
      : await this.svc.listAll(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post()
  async vincular(@Body() dto: CreateCupomVinculadoDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.vincular(dto, user);
    return { success: true, message: 'Cupom vinculado', data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remover(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.remover(id, user);
    return { success: true, message: 'Cupom removido' };
  }
}
