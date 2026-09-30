import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { MetricsService } from './metrics.service';
import { MetricsAccessGuard } from './metrics-access.guard';

// TD-M08 (Remediação Go-Live): @Public() para escapar do JwtAuthGuard padrão,
// mas o MetricsAccessGuard agora exige METRICS_TOKEN / IP allowlist / JWT de
// papel MASTER_ADMIN·SUPER_ADMIN·AUDITOR_ADMIN. Fail-closed em produção.
@ApiExcludeController()
@Controller('metrics')
@UseGuards(MetricsAccessGuard)
@ContextoRlsDaRota('rede', 'scrape do Prometheus (token próprio)')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Public()
  @Get()
  @Header('Content-Type', 'text/plain')
  async get(): Promise<string> {
    return this.metricsService.metricsText();
  }
}
