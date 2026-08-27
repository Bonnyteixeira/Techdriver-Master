import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CompanyService } from './company.service';
import { AppPlatform } from './entities/app-version.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Tela "Sobre o TechDriver" — app do passageiro. Espelha
// company-driver.controller.ts 1:1 sobre o MESMO conteúdo institucional
// (company_profile/company_social_links/juridico_documentos/tenants,
// administrado no Painel Master) — só resolve o tenant a partir do
// Passageiro dono do JWT em vez do Motorista.
@ApiTags('Sobre o TechDriver — App do Passageiro')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me/about')
export class CompanyPassengerController {
  constructor(private readonly svc: CompanyService) {}

  @Get()
  @ApiOperation({ summary: 'Payload completo da tela Sobre (institucional, contato, redes, políticas, operação)' })
  @ApiQuery({ name: 'plataforma', required: false, enum: AppPlatform })
  @ApiQuery({ name: 'versao', required: false, description: 'Versão do binário instalado (expo-application).' })
  @ApiQuery({ name: 'build', required: false, description: 'Build do binário instalado (expo-application).' })
  async about(
    @CurrentUser('sub') userId: string,
    @Query('plataforma') plataforma?: AppPlatform,
    @Query('versao') versao?: string,
    @Query('build') build?: string,
  ) {
    const data = await this.svc.getAboutForPassenger(userId, plataforma, versao, build);
    return { success: true, data };
  }

  @Get('policies/:id')
  @ApiOperation({ summary: 'Conteúdo de um termo/política para leitura no app' })
  async policy(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { tenantId } = await this.svc.resolvePassageiro(userId);
    const data = await this.svc.getPolicy(id, tenantId);
    return { success: true, data };
  }
}
