import { Controller, Get, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { PaymentProvider } from './entities/payment-provider.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

// Catálogo de provedores suportados pela plataforma — substitui o array
// hardcoded PROVEDORES_GATEWAY do frontend por uma fonte real, já sinalizando
// quais têm adapter de cobrança de verdade (`implementado`) e quais só
// aceitam credencial + teste de conectividade (IntegrationsService.testGateway)
// até ganharem um adapter.
@ApiTags('Payment Providers — Catálogo')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
@Controller('payment-providers/catalog')
export class PaymentProvidersCatalogController {
  constructor(
    @InjectRepository(PaymentProvider)
    private readonly repo: Repository<PaymentProvider>,
  ) {}

  @Get()
  async list() {
    const data = await this.repo.find({ order: { nome: 'ASC' } });
    return { success: true, data };
  }
}
