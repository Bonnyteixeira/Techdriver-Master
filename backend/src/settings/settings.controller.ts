import { Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Settings')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar configurações do tenant' })
  async findAll(@CurrentUser('tenantId') tenantId: string) {
    const data = await this.settingsService.findAll(tenantId);
    return { success: true, data };
  }

  @Put()
  @ApiOperation({ summary: 'Atualizar configurações do tenant' })
  async update(
    @CurrentUser('tenantId') tenantId: string,
    @Body() updates: Record<string, string>,
    @CurrentUser('sub') userId?: string,
  ) {
    const data = await this.settingsService.upsertMany(tenantId, updates, userId);
    return { success: true, data };
  }
}
