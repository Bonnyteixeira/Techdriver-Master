import { Controller, Get, Patch, Post, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { FranchiseesService } from './franchisees.service';
import { ConfigureRoyaltyDto } from './dto/configure-royalty.dto';
import { CalculateRoyaltyDto } from './dto/calculate-royalty.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Franchisees — Royalties')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('franchisees')
export class FranchiseesController {
  constructor(private readonly franchiseesService: FranchiseesService) {}

  @Get('royalty/:tenantId')
  @Roles(Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Obter configuração de royalty da franquia — RN-MON-004' })
  async getRoyalty(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    const data = await this.franchiseesService.findByTenant(tenantId);
    return { success: true, data };
  }

  @Patch('royalty/:tenantId')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Configurar royalty da franquia — RN-MON-004 + RN-FRQ-004 (auditado)' })
  async configureRoyalty(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: ConfigureRoyaltyDto,
  ) {
    const data = await this.franchiseesService.configure(tenantId, userId, dto);
    return { success: true, message: 'Royalty configurado com sucesso', data };
  }

  @Post('royalty/:tenantId/calculate')
  @Roles(Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Calcular royalty com base no faturamento — RN-MON-004' })
  async calculateRoyalty(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: CalculateRoyaltyDto,
  ) {
    const data = await this.franchiseesService.calculate(tenantId, dto.faturamento);
    return { success: true, data };
  }
}
