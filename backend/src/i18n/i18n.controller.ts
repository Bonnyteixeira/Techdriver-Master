import { BadRequestException, Controller, Get, Patch, Body, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { I18nService } from './i18n.service';
import { UpsertLocaleDto } from './dto/upsert-locale.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('i18n — Internacionalização')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('i18n')
export class I18nController {
  constructor(private readonly i18nService: I18nService) {}

  @Get('locale')
  @AllowAnyAuthenticated() // locale do próprio tenant do chamador — consumido pelos apps
  @ApiOperation({ summary: 'Obter configuração de locale do tenant — doc/17 §Fase 8' })
  async getLocale(@CurrentUser('tenantId') tenantId: string) {
    const data = await this.i18nService.getLocale(tenantId);
    return { success: true, data };
  }

  @Patch('locale')
  @Roles(Role.MASTER_ADMIN, Role.TENANT_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Configurar idioma, moeda e fuso horário do tenant — doc/17 §Fase 8' })
  async upsertLocale(
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
    @Body() dto: UpsertLocaleDto,
  ) {
    if (!tenantId) throw new BadRequestException('Usuário sem franquia vinculada — o locale é configurado por franquia');
    const data = await this.i18nService.upsert(tenantId, userId, dto);
    return { success: true, message: 'Locale atualizado com sucesso', data };
  }
}
