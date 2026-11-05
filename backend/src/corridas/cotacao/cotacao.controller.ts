import { Body, Controller, ForbiddenException, HttpException, Post, UnprocessableEntityException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ModuleAccessGuard } from '../../common/guards/module-access.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequireModule } from '../../common/decorators/require-module.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../roles/roles.enum';
import { CorridasService, RequestingUser, scopedTenantId } from '../corridas.service';
import { EstimarCorridaDto, EstimarLoteDto } from '../dto/estimar-corrida.dto';
import { CotacaoService, COTACAO_TTL_SEGUNDOS } from './cotacao.service';

const PAPEIS_ESTIMATIVA = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.PASSENGER];

type Solicitante = RequestingUser & { sub?: string };

/** RN-078 — horário agendado do corpo (ISO já validado no DTO) → Date. */
const paraData = (iso?: string | null): Date | null => (iso ? new Date(iso) : null);

// ─── POST /corridas/estimar — estimativa + cotação travada (RN-041) ─────────
// Saiu do CorridasController quando a estimativa passou a EMITIR uma cotação
// (quoteId + expiraEm) que o create consome. Mesmo RBAC/escopo de antes.
@ApiTags('Corridas — Cotação')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('corridas')
@Controller('corridas')
export class CotacaoController {
  constructor(
    private readonly corridas: CorridasService,
    private readonly cotacoes: CotacaoService,
  ) {}

  // C-07 (hardening): papéis franquia (PASSENGER/TENANT_ADMIN/MANAGER) só
  // estimam no PRÓPRIO tenant — o `tenantId` do corpo é ignorado. Só papéis
  // Matriz escolhem o tenant alvo. PASSAGEIRO: o tenant e o dono da cotação
  // vêm do perfil de passageiro do JWT (mesma regra de create()).
  private async contexto(user: Solicitante, tenantIdCorpo: string): Promise<{ tenantId: string; passageiroId: string | null }> {
    if (user.role === Role.PASSENGER) {
      const passageiro = await this.cotacoes.passageiroDoUsuario(user.sub);
      if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
      return { tenantId: passageiro.tenantId, passageiroId: passageiro.id };
    }
    return { tenantId: scopedTenantId(user, tenantIdCorpo) ?? tenantIdCorpo, passageiroId: null };
  }

  @Post('estimar')
  @Roles(...PAPEIS_ESTIMATIVA)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Estimar distância/tempo/valor ANTES de solicitar e emitir a cotação travada (quoteId, RN-041)' })
  async estimar(@Body() dto: EstimarCorridaDto, @CurrentUser() user: Solicitante) {
    const { tenantId, passageiroId } = await this.contexto(user, dto.tenantId);
    // Com o passageiro resolvido, o limite de uso por usuário do cupom também
    // entra na pré-visualização (antes só create()/finalizar() conferiam).
    const estimativa = await this.corridas.estimarCorrida({
      ...dto, tenantId, passageiroId: passageiroId ?? undefined, agendadoPara: paraData(dto.agendadoPara),
    });
    const { quoteId, expiraEm } = await this.cotacoes.emitir({
      tenantId, passageiroId, solicitanteUserId: user.sub ?? null,
      entrada: dto,
      resultado: estimativa,
    });
    return { success: true, data: { ...estimativa, quoteId, expiraEm, validadeSegundos: COTACAO_TTL_SEGUNDOS } };
  }

  // P2-08 — lista de categorias da tela de corrida numa chamada só (antes: N
  // POST /estimar, um por categoria, cada um sujeito ao throttle). A rota é a
  // mesma para todas (RotaEstimativaService tem cache por pontos → uma chamada
  // ao Google), e cada categoria sai com a PRÓPRIA cotação travada: escolher a
  // categoria na lista já dá um quoteId válido para o create.
  // Falha da origem (fora da área, 422) vale para todas → derruba o lote;
  // falha de UMA categoria (inválida, cerca proíbe) vira `erro` só na linha
  // dela, para o app mostrar a categoria indisponível em vez de sumir com ela.
  @Post('estimar/lote')
  @Roles(...PAPEIS_ESTIMATIVA)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Estimativa + cotação travada de várias categorias de uma vez (lista de categorias do app)' })
  async estimarLote(@Body() dto: EstimarLoteDto, @CurrentUser() user: Solicitante) {
    const { tenantId, passageiroId } = await this.contexto(user, dto.tenantId);
    const { categoriaIds, ...pontos } = dto;
    const ids = [...new Set(categoriaIds)];
    // F2-07 — chegada do motorista mais próximo de cada categoria (a lista
    // mostrava a duração da VIAGEM como se fosse o tempo de espera). Agendamento
    // não tem ETA de chegada: o motorista é buscado no horário marcado.
    const etas = pontos.agendadoPara
      ? new Map<string, null>()
      : this.corridas.etaMotoristaPorCategoria(tenantId, { lat: pontos.origemLat, lng: pontos.origemLng }, ids);
    const itens = await Promise.all(ids.map(async (categoriaId) => {
      try {
        const entrada = { ...pontos, categoriaId };
        const estimativa = await this.corridas.estimarCorrida({
          ...entrada, tenantId, passageiroId: passageiroId ?? undefined, agendadoPara: paraData(entrada.agendadoPara),
        });
        const { quoteId, expiraEm } = await this.cotacoes.emitir({
          tenantId, passageiroId, solicitanteUserId: user.sub ?? null, entrada, resultado: estimativa,
        });
        return { categoriaId, estimativa: { ...estimativa, quoteId, expiraEm, validadeSegundos: COTACAO_TTL_SEGUNDOS }, erro: null };
      } catch (err) {
        if (err instanceof UnprocessableEntityException || !(err instanceof HttpException)) throw err;
        const corpo = err.getResponse() as { message?: string | string[]; code?: string } | string;
        const mensagem = typeof corpo === 'string' ? corpo : [corpo.message].flat().filter(Boolean).join(' ') || err.message;
        return { categoriaId, estimativa: null, erro: { status: err.getStatus(), code: typeof corpo === 'string' ? null : corpo.code ?? null, mensagem } };
      }
    }));
    const etaPorCategoria = await etas;
    return { success: true, data: itens.map((i) => ({ ...i, etaMotorista: etaPorCategoria.get(i.categoriaId) ?? null })) };
  }
}
