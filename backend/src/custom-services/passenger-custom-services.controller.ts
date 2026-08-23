import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CustomServicesService } from './custom-services.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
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
  @ApiQuery({ name: 'tenantId', required: true })
  @ApiQuery({ name: 'categoriaId', required: false, description: 'Filtra também por compatibilidade de categoria (serviços sem categoriaId valem pra todas)' })
  @ApiOperation({ summary: 'Serviços adicionais disponíveis pra corrida (ATIVO + PASSAGEIRO/AMBOS) — GET /passengers/me/available-services?tenantId=&categoriaId=' })
  async listAvailable(@Query('tenantId') tenantId: string, @Query('categoriaId') categoriaId?: string) {
    const data = await this.svc.listAvailableForPassenger(tenantId, categoriaId);
    return { success: true, data };
  }
}
