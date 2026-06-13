import { Controller, Post, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Royalties')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('royalties')
export class RoyaltiesController {
  constructor(private readonly scheduler: RoyaltiesSchedulerService) {}

  @Post('calculate-monthly')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Disparar cálculo mensal de royalties manualmente' })
  @ApiQuery({ name: 'month', required: false, description: '1-12, padrão = mês anterior' })
  @ApiQuery({ name: 'year', required: false, description: 'YYYY, padrão = ano atual' })
  async calculateMonthly(@Query('month') month?: string, @Query('year') year?: string) {
    const m = month ? parseInt(month, 10) : undefined;
    const y = year ? parseInt(year, 10) : undefined;
    const data = await this.scheduler.runMonthlyCalculation(m, y);
    return { success: true, message: `Cálculo realizado para ${data.length} franquia(s)`, data };
  }

  @Get('status')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Status do scheduler de royalties' })
  status() {
    return {
      success: true,
      data: {
        active: true,
        schedule: 'Dia 1 de cada mês às 00h (verificação horária)',
        nextRun: this.getNextRun(),
      },
    };
  }

  private getNextRun(): string {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0);
    return next.toISOString();
  }
}
