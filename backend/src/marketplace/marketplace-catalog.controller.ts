import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MarketplaceCatalogService } from './marketplace-catalog.service';
import {
  ProductDto, ServiceDto, BenefitDto, AgreementDto, InsuranceDto, CourseDto,
  SubscriptionDto, OfferDto, OrderDto, CommissionDto, ChangeStatusDto,
  UpdateProductDto, UpdateServiceDto, UpdateBenefitDto, UpdateAgreementDto,
  UpdateInsuranceDto, UpdateCourseDto, UpdateSubscriptionDto, UpdateOfferDto,
} from './dto/catalog.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

interface RequestingUser { sub?: string; role: Role; tenantId?: string | null }

@ApiTags('Marketplace — Catálogo')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
@RequireModule('marketplace')
@Controller('marketplace')
export class MarketplaceCatalogController {
  constructor(private readonly svc: MarketplaceCatalogService) {}

  // Matriz opera em nome de uma franquia via ?tenantId= / :tenantId (ou rede toda
  // se omitir); franquia sempre travada no próprio tenant do token (fail-closed).
  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    return resolveTenantScope(user, tenantIdParam);
  }

  // ─── Produtos ───────────────────────────────────────────────────────────
  @Get('products') @ApiQuery({ name: 'tenantId', required: false })
  list1(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.products.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/products')
  create1(@Param('tenantId') t: string, @Body() dto: ProductDto, @CurrentUser() user: RequestingUser) { return this.svc.products.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Produto criado com sucesso', data })); }
  @Patch('products/:id')
  update1(@Param('id') id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: RequestingUser) { return this.svc.products.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Produto atualizado', data })); }
  @Delete('products/:id')
  async remove1(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.removeProduct(id, this.resolveScope(user), user.sub); return { success: true, message: 'Produto removido' }; }

  // ─── Serviços ───────────────────────────────────────────────────────────
  @Get('catalog-services') @ApiQuery({ name: 'tenantId', required: false })
  list2(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.services.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/catalog-services')
  create2(@Param('tenantId') t: string, @Body() dto: ServiceDto, @CurrentUser() user: RequestingUser) { return this.svc.services.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Serviço criado com sucesso', data })); }
  @Patch('catalog-services/:id')
  update2(@Param('id') id: string, @Body() dto: UpdateServiceDto, @CurrentUser() user: RequestingUser) { return this.svc.services.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Serviço atualizado', data })); }
  @Delete('catalog-services/:id')
  async remove2(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.removeService(id, this.resolveScope(user), user.sub); return { success: true, message: 'Serviço removido' }; }

  // ─── Clube de Benefícios ────────────────────────────────────────────────
  @Get('benefits') @ApiQuery({ name: 'tenantId', required: false })
  list3(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.benefits.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/benefits')
  create3(@Param('tenantId') t: string, @Body() dto: BenefitDto, @CurrentUser() user: RequestingUser) { return this.svc.benefits.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Benefício criado com sucesso', data })); }
  @Patch('benefits/:id')
  update3(@Param('id') id: string, @Body() dto: UpdateBenefitDto, @CurrentUser() user: RequestingUser) { return this.svc.benefits.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Benefício atualizado', data })); }
  @Delete('benefits/:id')
  async remove3(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.benefits.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Benefício removido' }; }

  // ─── Convênios ──────────────────────────────────────────────────────────
  @Get('agreements') @ApiQuery({ name: 'tenantId', required: false })
  list4(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.agreements.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/agreements')
  create4(@Param('tenantId') t: string, @Body() dto: AgreementDto, @CurrentUser() user: RequestingUser) { return this.svc.agreements.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Convênio criado com sucesso', data })); }
  @Patch('agreements/:id')
  update4(@Param('id') id: string, @Body() dto: UpdateAgreementDto, @CurrentUser() user: RequestingUser) { return this.svc.agreements.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Convênio atualizado', data })); }
  @Delete('agreements/:id')
  async remove4(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.agreements.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Convênio removido' }; }

  // ─── Seguros & Proteções ────────────────────────────────────────────────
  @Get('insurances') @ApiQuery({ name: 'tenantId', required: false })
  list5(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.insurances.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/insurances')
  create5(@Param('tenantId') t: string, @Body() dto: InsuranceDto, @CurrentUser() user: RequestingUser) { return this.svc.insurances.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Seguro criado com sucesso', data })); }
  @Patch('insurances/:id')
  update5(@Param('id') id: string, @Body() dto: UpdateInsuranceDto, @CurrentUser() user: RequestingUser) { return this.svc.insurances.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Seguro atualizado', data })); }
  @Delete('insurances/:id')
  async remove5(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.insurances.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Seguro removido' }; }

  // ─── Cursos & Treinamentos ──────────────────────────────────────────────
  @Get('courses') @ApiQuery({ name: 'tenantId', required: false })
  list6(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.courses.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/courses')
  create6(@Param('tenantId') t: string, @Body() dto: CourseDto, @CurrentUser() user: RequestingUser) { return this.svc.courses.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Curso criado com sucesso', data })); }
  @Patch('courses/:id')
  update6(@Param('id') id: string, @Body() dto: UpdateCourseDto, @CurrentUser() user: RequestingUser) { return this.svc.courses.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Curso atualizado', data })); }
  @Delete('courses/:id')
  async remove6(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.courses.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Curso removido' }; }

  // ─── Assinaturas ────────────────────────────────────────────────────────
  @Get('marketplace-subscriptions') @ApiQuery({ name: 'tenantId', required: false })
  list7(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.subscriptions.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/marketplace-subscriptions')
  create7(@Param('tenantId') t: string, @Body() dto: SubscriptionDto, @CurrentUser() user: RequestingUser) { return this.svc.subscriptions.create(this.resolveScope(user, t) as string, dto as never, user.sub).then((data) => ({ success: true, message: 'Assinatura criada com sucesso', data })); }
  @Patch('marketplace-subscriptions/:id')
  update7(@Param('id') id: string, @Body() dto: UpdateSubscriptionDto, @CurrentUser() user: RequestingUser) { return this.svc.subscriptions.update(id, dto as never, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Assinatura atualizada', data })); }
  @Delete('marketplace-subscriptions/:id')
  async remove7(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.subscriptions.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Assinatura removida' }; }

  // ─── Ofertas ────────────────────────────────────────────────────────────
  @Get('offers') @ApiQuery({ name: 'tenantId', required: false })
  list8(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.offers.list(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/offers')
  create8(@Param('tenantId') t: string, @Body() dto: OfferDto, @CurrentUser() user: RequestingUser) { return this.svc.createOffer(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Oferta criada com sucesso', data })); }
  @Patch('offers/:id')
  update8(@Param('id') id: string, @Body() dto: UpdateOfferDto, @CurrentUser() user: RequestingUser) { return this.svc.updateOffer(id, dto as Record<string, unknown>, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Oferta atualizada', data })); }
  @Delete('offers/:id')
  async remove8(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.offers.remove(id, this.resolveScope(user), user.sub); return { success: true, message: 'Oferta removida' }; }

  // ─── Pedidos ────────────────────────────────────────────────────────────
  @Get('orders') @ApiQuery({ name: 'tenantId', required: false })
  listOrders(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listOrders(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/orders')
  createOrder(@Param('tenantId') t: string, @Body() dto: OrderDto, @CurrentUser() user: RequestingUser) { return this.svc.createOrder(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Pedido criado com sucesso', data })); }
  @Patch('orders/:id/status')
  updateOrderStatus(@Param('id') id: string, @Body() body: ChangeStatusDto, @CurrentUser() user: RequestingUser) { return this.svc.updateOrderStatus(id, body.status, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }

  // ─── Comissões ──────────────────────────────────────────────────────────
  @Get('commissions') @ApiQuery({ name: 'tenantId', required: false })
  listCommissions(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listCommissions(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/commissions')
  createCommission(@Param('tenantId') t: string, @Body() dto: CommissionDto, @CurrentUser() user: RequestingUser) { return this.svc.createCommission(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Comissão registrada com sucesso', data })); }
  @Patch('commissions/:id/pagar')
  markCommissionPaid(@Param('id') id: string, @CurrentUser() user: RequestingUser) { return this.svc.markCommissionPaid(id, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Comissão paga', data })); }
  @Delete('commissions/:id')
  async removeCommission(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.removeCommission(id, this.resolveScope(user), user.sub); return { success: true, message: 'Comissão removida' }; }
}
