import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { MetricsService } from './metrics.service';

// Sem @Roles/RolesGuard de propósito — um coletor Prometheus não carrega JWT.
// @Public() é seguro aqui porque o endpoint só expõe contadores agregados
// (nenhum dado de tenant/usuário individual) — em produção real, a
// recomendação (fora do escopo deste código) é nunca expor `/metrics` num
// ingress público, e sim só para a rede interna do coletor Prometheus.
@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Public()
  @Get()
  @Header('Content-Type', 'text/plain')
  async get(): Promise<string> {
    return this.metricsService.metricsText();
  }
}
