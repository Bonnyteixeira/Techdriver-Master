import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MarketingService } from './marketing.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { UpdateCashbackValoresDto } from './dto/update-cashback-valores.dto';

interface RequestingUser { sub?: string; role: Role; tenantId?: string | null }

@ApiTags('Marketing & Promoções')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
@RequireModule('marketing-promocoes')
@Controller('marketing')
export class MarketingController {
  constructor(private readonly svc: MarketingService) {}

  // Matriz (ADMIN_ROLES) pode operar em nome de uma franquia específica passando
  // ?tenantId=/:tenantId ou omitir para o escopo de rede/Matriz (undefined). Papel de
  // franquia sempre travado no próprio tenant do token — mesmo padrão de hr/accounting.
  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  // ─── Campanhas ──────────────────────────────────────────────────────────
  @Get('campaigns') @ApiQuery({ name: 'tenantId', required: false })
  list1(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.campaigns.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/campaigns')
  create1(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.campaigns.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Campanha criada com sucesso', data })); }
  @Patch('campaigns/:id')
  update1(@Param('id') id: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.campaigns.update(id, dto, this.resolveScope(user), user.sub, dto.status ? `MARKETING_CAMPANHA_${dto.status}` : undefined).then((data) => ({ success: true, message: 'Campanha atualizada', data })); }
  @Delete('campaigns/:id')
  async remove1(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.campaigns.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Campanha removida' }; }

  // ─── Cashback ───────────────────────────────────────────────────────────
  @Get('cashbacks') @ApiQuery({ name: 'tenantId', required: false })
  list2(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.cashbacks.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/cashbacks')
  create2(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.cashbacks.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Cashback criado com sucesso', data })); }
  @Patch('cashbacks/:id/valores')
  update2(@Param('id') id: string, @Body() dto: UpdateCashbackValoresDto, @CurrentUser() user: RequestingUser) { return this.svc.cashbacks.update(id, dto as any, this.resolveScope(user), user.sub, 'MARKETING_CASHBACK_VALORES').then((data) => ({ success: true, message: 'Valores atualizados', data })); }
  @Patch('cashbacks/:id/ativo')
  toggle2(@Param('id') id: string, @Body('ativo') ativo: boolean, @CurrentUser() user: RequestingUser) { return this.svc.cashbacks.toggleAtivo(id, ativo, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }
  @Delete('cashbacks/:id')
  async remove2(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.cashbacks.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Cashback removido' }; }

  // ─── Fidelidade ─────────────────────────────────────────────────────────
  @Get('loyalty-programs') @ApiQuery({ name: 'tenantId', required: false })
  list3(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.loyaltyPrograms.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/loyalty-programs')
  create3(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.loyaltyPrograms.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Programa criado com sucesso', data })); }
  @Patch('loyalty-programs/:id/ativo')
  toggle3(@Param('id') id: string, @Body('ativo') ativo: boolean, @CurrentUser() user: RequestingUser) { return this.svc.loyaltyPrograms.toggleAtivo(id, ativo, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }
  @Delete('loyalty-programs/:id')
  async remove3(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.loyaltyPrograms.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Programa removido' }; }

  // ─── Indique e Ganhe ────────────────────────────────────────────────────
  @Get('referral-programs') @ApiQuery({ name: 'tenantId', required: false })
  list4(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.referralPrograms.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/referral-programs')
  create4(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.referralPrograms.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Programa criado com sucesso', data })); }
  @Patch('referral-programs/:id/ativo')
  toggle4(@Param('id') id: string, @Body('ativo') ativo: boolean, @CurrentUser() user: RequestingUser) { return this.svc.referralPrograms.toggleAtivo(id, ativo, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }
  @Delete('referral-programs/:id')
  async remove4(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.referralPrograms.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Programa removido' }; }

  // ─── Promoções Automáticas ──────────────────────────────────────────────
  @Get('auto-promotions') @ApiQuery({ name: 'tenantId', required: false })
  list5(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.autoPromotions.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/auto-promotions')
  create5(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.autoPromotions.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Automação criada com sucesso', data })); }
  @Patch('auto-promotions/:id/ativo')
  toggle5(@Param('id') id: string, @Body('ativo') ativo: boolean, @CurrentUser() user: RequestingUser) { return this.svc.autoPromotions.toggleAtivo(id, ativo, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }
  @Delete('auto-promotions/:id')
  async remove5(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.autoPromotions.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Automação removida' }; }

  // ─── Bônus para Motoristas ──────────────────────────────────────────────
  @Get('driver-bonuses') @ApiQuery({ name: 'tenantId', required: false })
  list6(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.driverBonuses.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/driver-bonuses')
  create6(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.driverBonuses.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Bônus criado com sucesso', data })); }
  @Patch('driver-bonuses/:id/ativo')
  toggle6(@Param('id') id: string, @Body('ativo') ativo: boolean, @CurrentUser() user: RequestingUser) { return this.svc.driverBonuses.toggleAtivo(id, ativo, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }
  @Delete('driver-bonuses/:id')
  async remove6(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.driverBonuses.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Bônus removido' }; }

  // ─── Segmentação ────────────────────────────────────────────────────────
  @Get('segments') @ApiQuery({ name: 'tenantId', required: false })
  list7(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.segments.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/segments')
  create7(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.segments.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Segmento criado com sucesso', data })); }
  @Delete('segments/:id')
  async remove7(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.segments.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Segmento removido' }; }

  // ─── Calendário Promocional ─────────────────────────────────────────────
  @Get('calendar-events') @ApiQuery({ name: 'tenantId', required: false })
  list8(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.calendarEvents.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/calendar-events')
  create8(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.calendarEvents.create(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Evento criado com sucesso', data })); }
  @Patch('calendar-events/:id')
  update8(@Param('id') id: string, @Body() dto: any, @CurrentUser() user: RequestingUser) { return this.svc.calendarEvents.update(id, dto, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Evento atualizado', data })); }
  @Post('calendar-events/:id/duplicate')
  duplicate8(@Param('id') id: string, @Body('novaData') novaData: string, @CurrentUser() user: RequestingUser) { return this.svc.duplicateCalendarEvent(id, novaData, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Evento duplicado', data })); }
  @Delete('calendar-events/:id')
  async remove8(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.calendarEvents.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Evento removido' }; }
}
