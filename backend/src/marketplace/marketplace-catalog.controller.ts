import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MarketplaceCatalogService } from './marketplace-catalog.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Marketplace — Catálogo')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('marketplace')
@Controller('marketplace')
export class MarketplaceCatalogController {
  constructor(private readonly svc: MarketplaceCatalogService) {}

  // ─── Produtos ───────────────────────────────────────────────────────────
  @Get('products') @ApiQuery({ name: 'tenantId', required: false })
  list1(@Query('tenantId') t?: string) { return this.svc.products.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/products')
  create1(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.products.create(t, dto, u).then((data) => ({ success: true, message: 'Produto criado com sucesso', data })); }
  @Patch('products/:id')
  update1(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.products.update(id, dto, u).then((data) => ({ success: true, message: 'Produto atualizado', data })); }
  @Delete('products/:id')
  async remove1(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.products.remove(id, u); return { success: true, message: 'Produto removido' }; }

  // ─── Serviços ───────────────────────────────────────────────────────────
  @Get('catalog-services') @ApiQuery({ name: 'tenantId', required: false })
  list2(@Query('tenantId') t?: string) { return this.svc.services.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/catalog-services')
  create2(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.services.create(t, dto, u).then((data) => ({ success: true, message: 'Serviço criado com sucesso', data })); }
  @Patch('catalog-services/:id')
  update2(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.services.update(id, dto, u).then((data) => ({ success: true, message: 'Serviço atualizado', data })); }
  @Delete('catalog-services/:id')
  async remove2(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.services.remove(id, u); return { success: true, message: 'Serviço removido' }; }

  // ─── Clube de Benefícios ────────────────────────────────────────────────
  @Get('benefits') @ApiQuery({ name: 'tenantId', required: false })
  list3(@Query('tenantId') t?: string) { return this.svc.benefits.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/benefits')
  create3(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.benefits.create(t, dto, u).then((data) => ({ success: true, message: 'Benefício criado com sucesso', data })); }
  @Patch('benefits/:id')
  update3(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.benefits.update(id, dto, u).then((data) => ({ success: true, message: 'Benefício atualizado', data })); }
  @Delete('benefits/:id')
  async remove3(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.benefits.remove(id, u); return { success: true, message: 'Benefício removido' }; }

  // ─── Convênios ──────────────────────────────────────────────────────────
  @Get('agreements') @ApiQuery({ name: 'tenantId', required: false })
  list4(@Query('tenantId') t?: string) { return this.svc.agreements.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/agreements')
  create4(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.agreements.create(t, dto, u).then((data) => ({ success: true, message: 'Convênio criado com sucesso', data })); }
  @Patch('agreements/:id')
  update4(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.agreements.update(id, dto, u).then((data) => ({ success: true, message: 'Convênio atualizado', data })); }
  @Delete('agreements/:id')
  async remove4(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.agreements.remove(id, u); return { success: true, message: 'Convênio removido' }; }

  // ─── Seguros & Proteções ────────────────────────────────────────────────
  @Get('insurances') @ApiQuery({ name: 'tenantId', required: false })
  list5(@Query('tenantId') t?: string) { return this.svc.insurances.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/insurances')
  create5(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.insurances.create(t, dto, u).then((data) => ({ success: true, message: 'Seguro criado com sucesso', data })); }
  @Patch('insurances/:id')
  update5(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.insurances.update(id, dto, u).then((data) => ({ success: true, message: 'Seguro atualizado', data })); }
  @Delete('insurances/:id')
  async remove5(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.insurances.remove(id, u); return { success: true, message: 'Seguro removido' }; }

  // ─── Cursos & Treinamentos ──────────────────────────────────────────────
  @Get('courses') @ApiQuery({ name: 'tenantId', required: false })
  list6(@Query('tenantId') t?: string) { return this.svc.courses.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/courses')
  create6(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.courses.create(t, dto, u).then((data) => ({ success: true, message: 'Curso criado com sucesso', data })); }
  @Patch('courses/:id')
  update6(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.courses.update(id, dto, u).then((data) => ({ success: true, message: 'Curso atualizado', data })); }
  @Delete('courses/:id')
  async remove6(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.courses.remove(id, u); return { success: true, message: 'Curso removido' }; }

  // ─── Assinaturas ────────────────────────────────────────────────────────
  @Get('marketplace-subscriptions') @ApiQuery({ name: 'tenantId', required: false })
  list7(@Query('tenantId') t?: string) { return this.svc.subscriptions.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/marketplace-subscriptions')
  create7(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.subscriptions.create(t, dto, u).then((data) => ({ success: true, message: 'Assinatura criada com sucesso', data })); }
  @Patch('marketplace-subscriptions/:id')
  update7(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.subscriptions.update(id, dto, u).then((data) => ({ success: true, message: 'Assinatura atualizada', data })); }
  @Delete('marketplace-subscriptions/:id')
  async remove7(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.subscriptions.remove(id, u); return { success: true, message: 'Assinatura removida' }; }

  // ─── Ofertas ────────────────────────────────────────────────────────────
  @Get('offers') @ApiQuery({ name: 'tenantId', required: false })
  list8(@Query('tenantId') t?: string) { return this.svc.offers.list(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/offers')
  create8(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.offers.create(t, dto, u).then((data) => ({ success: true, message: 'Oferta criada com sucesso', data })); }
  @Patch('offers/:id')
  update8(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.offers.update(id, dto, u).then((data) => ({ success: true, message: 'Oferta atualizada', data })); }
  @Delete('offers/:id')
  async remove8(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.offers.remove(id, u); return { success: true, message: 'Oferta removida' }; }

  // ─── Pedidos ────────────────────────────────────────────────────────────
  @Get('orders') @ApiQuery({ name: 'tenantId', required: false })
  listOrders(@Query('tenantId') t?: string) { return this.svc.listOrders(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/orders')
  createOrder(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createOrder(t, dto, u).then((data) => ({ success: true, message: 'Pedido criado com sucesso', data })); }
  @Patch('orders/:id/status')
  updateOrderStatus(@Param('id') id: string, @Body('status') status: any, @CurrentUser('sub') u?: string) { return this.svc.updateOrderStatus(id, status, u).then((data) => ({ success: true, message: 'Status atualizado', data })); }

  // ─── Comissões ──────────────────────────────────────────────────────────
  @Get('commissions') @ApiQuery({ name: 'tenantId', required: false })
  listCommissions(@Query('tenantId') t?: string) { return this.svc.listCommissions(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/commissions')
  createCommission(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createCommission(t, dto, u).then((data) => ({ success: true, message: 'Comissão registrada com sucesso', data })); }
  @Patch('commissions/:id/pagar')
  markCommissionPaid(@Param('id') id: string, @CurrentUser('sub') u?: string) { return this.svc.markCommissionPaid(id, u).then((data) => ({ success: true, message: 'Comissão paga', data })); }
  @Delete('commissions/:id')
  async removeCommission(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.removeCommission(id, u); return { success: true, message: 'Comissão removida' }; }
}
