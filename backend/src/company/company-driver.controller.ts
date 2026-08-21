import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CompanyService } from './company.service';
import { AppPlatform } from './entities/app-version.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Tela "Sobre o TechDriver" — app do motorista. Só leitura: todo o conteúdo é
// institucional e gerido pelo Painel Master (company.controller.ts).
// tenantId nunca vem do cliente — sempre resolvido do motorista logado,
// mesmo padrão de help-articles-driver.controller.ts.
@ApiTags('Sobre o TechDriver — App do Motorista')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me/about')
export class CompanyDriverController {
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
    const data = await this.svc.getAboutForDriver(userId, plataforma, versao, build);
    return { success: true, data };
  }

  @Get('policies/:id')
  @ApiOperation({ summary: 'Conteúdo de um termo/política para leitura no app' })
  async policy(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.getPolicy(id, tenantId);
    return { success: true, data };
  }
}
