import { Controller, ForbiddenException, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CustomServicesService, RequestingUser } from './custom-services.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Serviços Adicionais na tela de Solicitar Corrida — controller próprio
// (sem ModuleAccessGuard/RequireModule, que é pra liberação de módulo do
// Painel Master pra staff, não faz sentido pro app do passageiro) e sem
// @Roles(...CUSTOM_SERVICES_ROLES) de CustomServicesController (que é
// classe fechada pra staff administrativo). BR-RIDE-021/022/023.
@ApiTags('Passageiros — Serviços Adicionais')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me')
export class PassengerCustomServicesController {
  constructor(private readonly svc: CustomServicesService) {}

  @Get('available-services')
  @ApiQuery({ name: 'tenantId', required: false, description: 'Ignorado se divergir do tenant do próprio JWT — um PASSENGER nunca escolhe o tenant, ver Gate Final Achado A' })
  @ApiQuery({ name: 'categoriaId', required: false, description: 'Filtra também por compatibilidade de categoria (serviços sem categoriaId valem pra todas)' })
  @ApiOperation({ summary: 'Serviços adicionais disponíveis pra corrida (ATIVO + PASSAGEIRO/AMBOS) — GET /passengers/me/available-services?categoriaId=' })
  async listAvailable(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId: string | undefined, @Query('categoriaId') categoriaId?: string) {
    // Gate Final (Achado A — CRÍTICO): `tenantId` vinha DA QUERY STRING,
    // nunca validado contra o JWT — qualquer passageiro conseguia enxergar
    // (e, via corrida real, faturar contra) o catálogo de QUALQUER outra
    // franquia. Papel PASSENGER é sempre travado no próprio `user.tenantId`
    // (mesma regra de governança Matriz×Franqueado já aplicada a
    // FRANCHISEE/TENANT_ADMIN/MANAGER no resto do módulo) — o parâmetro da
    // query nunca é usado como fonte do escopo; só é comparado pra rejeitar
    // com clareza uma tentativa explícita de escopo divergente.
    if (!user.tenantId) throw new ForbiddenException('Passageiro sem tenant associado');
    if (tenantId && tenantId !== user.tenantId) {
      throw new ForbiddenException('Acesso negado a catálogo de outro tenant');
    }
    const data = await this.svc.listAvailableForPassenger(user.tenantId, categoriaId);
    return { success: true, data };
  }
}
