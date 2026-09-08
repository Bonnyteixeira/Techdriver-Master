import { Body, Controller, Get, Post, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { assertValidTenantIdParam } from '../common/utils/tenant-scope.util';
import { CorridaStatus } from '../corridas/entities/corrida.entity';
import { HeatmapService, HeatmapRequester } from './heatmap.service';
import { HeatmapSnapshotSchedulerService } from './heatmap-snapshot.scheduler';

const LAYERS_VALIDAS = new Set(['franquias', 'motoristas', 'passageiros', 'motoristas-cadastrados', 'passageiros-cadastrados']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Gate Mapa de Calor Enterprise — validação isolada (mesmo espírito de
// assertValidHeatmapFilters em CorridasController): valores fora do enum/
// formato viram 400 de validação, NUNCA 500 vazando driver.
function assertFiltros(dataInicial?: string, dataFinal?: string, status?: string): void {
  if (dataInicial && Number.isNaN(Date.parse(dataInicial))) throw new BadRequestException('dataInicial inválida — informe ISO 8601.');
  if (dataFinal && Number.isNaN(Date.parse(dataFinal))) throw new BadRequestException('dataFinal inválida — informe ISO 8601.');
  if (status && status !== 'Todas' && !(Object.values(CorridaStatus) as string[]).includes(status)) {
    throw new BadRequestException('status inválido — valor fora do enum CorridaStatus.');
  }
}

// Parameter pollution: ?x=a&x=b entrega um array. Nenhum parâmetro do Mapa de
// Calor aceita multiplicidade — array vira 400 determinístico, nunca cai num
// caminho ambíguo (nem despeja a rede, nem executa metade de um valor).
function umaString(v: unknown, nome: string): string | undefined {
  if (v == null) return undefined;
  if (typeof v !== 'string') throw new BadRequestException(`${nome} não aceita múltiplos valores.`);
  return v;
}

function parseLayers(raw?: string): string[] {
  if (!raw) return ['franquias'];
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  for (const p of parts) if (!LAYERS_VALIDAS.has(p)) throw new BadRequestException(`camada inválida: ${p}`);
  return parts.length ? [...new Set(parts)] : ['franquias'];
}

class RebuildDto {
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde deve ser AAAA-MM-DD' }) desde?: string;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'ate deve ser AAAA-MM-DD' }) ate?: string;
}

@ApiTags('Mapa de Calor')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('mapa-calor', 'central-inteligencia-urbana')
@Controller('heatmap')
export class HeatmapController {
  constructor(
    private readonly heatmap: HeatmapService,
    private readonly scheduler: HeatmapSnapshotSchedulerService,
  ) {}

  // MODO 1 (Rede Completa — papéis Matriz sem tenantId) e MODO 2 (Franquia
  // Específica — Matriz com ?tenantId= / franquia travada no próprio tenant).
  @Get()
  @AllowAnyAuthenticated() // resolveHeatmapScope fail-closed + só agregação/camadas do próprio escopo
  // Leitura barata (servida de snapshot + cache Redis). Um painel de mapa com
  // troca de modo/camada/período legitimamente faz várias req/min por usuário —
  // o teto global de 100/min derrubava o uso normal. 240/min é folgado e ainda
  // barra abuso.
  @Throttle({ default: { limit: 240, ttl: 60_000 } })
  @ApiOperation({ summary: 'Mapa de Calor — snapshots agregados (rede ou franquia) + camadas' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'layers', required: false, description: 'csv: franquias,motoristas,passageiros,motoristas-cadastrados,passageiros-cadastrados' })
  async getHeatmap(
    @CurrentUser() user: HeatmapRequester,
    @Query('tenantId') tenantId?: string,
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    @Query('status') status?: string,
    @Query('layers') layers?: string,
  ) {
    const tId = umaString(tenantId, 'tenantId');
    const dI = umaString(dataInicial, 'dataInicial');
    const dF = umaString(dataFinal, 'dataFinal');
    const st = umaString(status, 'status');
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tId);
    assertFiltros(dI, dF, st);
    const parsed = parseLayers(umaString(layers, 'layers'));
    const data = await this.heatmap.getHeatmap({ user, tenantIdParam: tId, dataInicial: dI, dataFinal: dF, status: st, layers: parsed });
    return { success: true, data };
  }

  // MODO 3 (Comparativo — exclusivo Matriz).
  @Get('comparativo')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Comparativo entre 2 a 6 franquias — exclusivo de papéis Matriz' })
  @ApiQuery({ name: 'tenantIds', required: true, description: 'csv de UUIDs (2 a 6)' })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  async getComparativo(
    @CurrentUser() user: HeatmapRequester,
    @Query('tenantIds') tenantIds?: string,
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
  ) {
    const dI = umaString(dataInicial, 'dataInicial');
    const dF = umaString(dataFinal, 'dataFinal');
    const tIds = umaString(tenantIds, 'tenantIds');
    assertFiltros(dI, dF);
    const ids = (tIds ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0) throw new BadRequestException('tenantIds é obrigatório (csv de 2 a 6 UUIDs).');
    for (const id of ids) if (!UUID_RE.test(id)) throw new BadRequestException('tenantIds contém um valor que não é UUID.');
    const data = await this.heatmap.getComparativo({ user, tenantIds: ids, dataInicial: dI, dataFinal: dF });
    return { success: true, data };
  }

  // Observabilidade operacional do engine + cache.
  @Get('status')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Estado dos snapshots do Mapa de Calor + cache (observabilidade)' })
  async status() {
    return { success: true, data: await this.heatmap.snapshotStatus() };
  }

  // Backfill/recompute manual — enfileirado (job de background retomável).
  @Post('rebuild')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Enfileira o backfill/recompute dos snapshots do Mapa de Calor' })
  async rebuild(@Body() dto: RebuildDto) {
    if (dto.desde && dto.ate && dto.desde > dto.ate) throw new BadRequestException('desde posterior a ate.');
    const r = await this.scheduler.enfileirarBackfill({ desde: dto.desde, ate: dto.ate });
    return { success: true, data: { ...r, emAndamento: await this.scheduler.backfillEmAndamento() } };
  }
}
