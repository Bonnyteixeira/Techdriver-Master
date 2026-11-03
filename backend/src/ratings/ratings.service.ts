import { Injectable, BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Rating, RatingTarget } from './entities/rating.entity';
import { CreateRatingDto } from './dto/create-rating.dto';
import { normalizarTags, RATING_TAGS_MAX } from './rating-tags';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RatingRequester {
  sub: string;
  role?: Role;
  tenantId?: string | null;
}

// RN-066 / P1-07: avaliação só depois de FINALIZADA e só dentro deste prazo
// (contado de corridas.finalizado_at). Depois disso o POST é recusado e a
// corrida deixa de aparecer como avaliação pendente.
export const RATING_PRAZO_DIAS = 7;
const RATING_PRAZO_MS = RATING_PRAZO_DIAS * 24 * 60 * 60 * 1000;

export interface RatingPendente {
  rideId: string;
  alvo: RatingTarget;
  nome: string | null;
  origemEndereco: string;
  destinoEndereco: string;
  valorTotal: number | null;
  finalizadoAt: Date;
  prazoAte: Date;
}

export interface RatingListFilters {
  tenantId?: string;
  target?: RatingTarget;
  toUserId?: string;
  rideId?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class RatingsService {
  constructor(
    @InjectRepository(Rating)
    private readonly repo: Repository<Rating>,
    @InjectRepository(Corrida)
    private readonly corridasRepo: Repository<Corrida>,
    @InjectRepository(Motorista)
    private readonly motoristasRepo: Repository<Motorista>,
    @InjectRepository(Passageiro)
    private readonly passageirosRepo: Repository<Passageiro>,
  ) {}

  // P7 hardening: fromUserId/toUserId/tenantId nunca vêm do DTO — resolvidos
  // aqui a partir do JWT (requester.sub) e dos participantes REAIS da corrida
  // (dto.rideId), o mesmo padrão de posse já usado em
  // CorridasService.avaliarComoMotorista/getCorridaComoPassageiro. Sem isso,
  // qualquer usuário autenticado podia forjar uma avaliação em nome de
  // qualquer pessoa, contra qualquer alvo, pra qualquer corrida.
  private async resolveParticipantes(rideId: string, target: RatingTarget, requester: RatingRequester): Promise<{ fromUserId: string; toUserId: string | null; tenantId: string; corrida: Corrida }> {
    const corrida = await this.corridasRepo.findOne({ where: { id: rideId } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');

    if (target === RatingTarget.DRIVER) {
      const passageiro = await this.passageirosRepo.findOne({ where: { userId: requester.sub } });
      if (!passageiro || corrida.passageiroId !== passageiro.id) {
        throw new ForbiddenException('Esta corrida não pertence ao passageiro autenticado');
      }
      if (!corrida.motoristaId) throw new BadRequestException('Corrida ainda não tem motorista atribuído');
      const motorista = await this.motoristasRepo.findOne({ where: { id: corrida.motoristaId } });
      if (!motorista) throw new NotFoundException('Motorista da corrida não encontrado');
      return { fromUserId: requester.sub, toUserId: motorista.userId, tenantId: corrida.tenantId, corrida };
    }

    const motorista = await this.motoristasRepo.findOne({ where: { userId: requester.sub } });
    if (!motorista || corrida.motoristaId !== motorista.id) {
      throw new ForbiddenException('Esta corrida não pertence ao motorista autenticado');
    }
    const passageiro = await this.passageirosRepo.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) throw new NotFoundException('Passageiro da corrida não encontrado');
    // F7-05: passageiro avulso (sem conta) também é avaliável — to_user_id NULL.
    return { fromUserId: requester.sub, toUserId: passageiro.userId ?? null, tenantId: corrida.tenantId, corrida };
  }

  // P1-07: antes aceitava avaliação de corrida em andamento ou cancelada, sem
  // prazo nenhum. Agora só FINALIZADA e até RATING_PRAZO_DIAS depois.
  private assertAvaliavel(corrida: Corrida, agora = new Date()): void {
    if (corrida.status !== CorridaStatus.FINALIZADA) {
      throw new BadRequestException('Só é possível avaliar após a corrida ser finalizada');
    }
    const fim = corrida.finalizadoAt ? new Date(corrida.finalizadoAt).getTime() : NaN;
    if (!Number.isFinite(fim) || agora.getTime() - fim > RATING_PRAZO_MS) {
      throw new BadRequestException(`O prazo de ${RATING_PRAZO_DIAS} dias para avaliar esta corrida terminou`);
    }
  }

  async create(dto: CreateRatingDto, requester: RatingRequester): Promise<Rating> {
    if (dto.score < 1 || dto.score > 5) throw new BadRequestException('Score deve ser entre 1 e 5');

    const { fromUserId, toUserId, tenantId, corrida } = await this.resolveParticipantes(dto.rideId, dto.target, requester);
    this.assertAvaliavel(corrida);
    const { tags, invalidas } = normalizarTags(dto.target, dto.tags);
    if (invalidas.length) throw new BadRequestException(`Tag de avaliação inválida: ${invalidas.join(', ')}`);
    if (tags.length > RATING_TAGS_MAX) throw new BadRequestException(`No máximo ${RATING_TAGS_MAX} tags por avaliação`);

    const existing = await this.repo.findOne({
      where: { rideId: dto.rideId, fromUserId, target: dto.target },
    });
    if (existing) throw new ConflictException('Avaliação já registrada para esta corrida');

    const rating = this.repo.create({
      rideId: dto.rideId,
      tenantId,
      fromUserId,
      toUserId,
      target: dto.target,
      score: dto.score,
      comment: dto.comment,
      tags,
    });
    let saved: Rating;
    try {
      saved = await this.repo.save(rating);
    } catch (err) {
      // P1-07: dois POSTs simultâneos passavam juntos pelo findOne acima e
      // gravavam duas avaliações. O índice único UQ_ratings_ride_from_target
      // fecha a janela; o segundo recebe o mesmo 409 do caminho normal.
      if ((err as { code?: string })?.code === '23505') throw new ConflictException('Avaliação já registrada para esta corrida');
      throw err;
    }

    // F7-02: corridas.rating_motorista existia desde a criação da tabela e
    // nunca era gravado — o detalhe da corrida seguia "sem avaliação". As
    // colunas da corrida são só espelho; a fonte da nota é a tabela ratings.
    if (dto.target === RatingTarget.DRIVER) {
      await this.corridasRepo.update(dto.rideId, { ratingMotorista: dto.score });
    } else {
      await this.corridasRepo.update(dto.rideId, { ratingPassageiro: dto.score, comentarioPassageiro: dto.comment ?? null } as Partial<Corrida>);
    }

    // Achado de auditoria operacional: motoristas.rating/passageiros.rating
    // nunca eram recalculados por este endpoint — o card de nota do motorista
    // ficava travado no default (5.00) pra sempre, mesmo com avaliações reais
    // do passageiro chegando.
    if (dto.target === RatingTarget.DRIVER) {
      await this.motoristasRepo.manager.query(
        `UPDATE motoristas SET rating = (
           SELECT AVG(score) FROM ratings WHERE to_user_id = $1 AND target = 'DRIVER'
         ) WHERE user_id = $1`,
        [toUserId],
      );
    } else {
      // F7-05: fonte única da nota do passageiro. Antes havia duas — PATCH
      // /corridas/:id/avaliar gravava corridas.rating_passageiro e recalculava
      // pela corrida; POST /ratings recalculava pela tabela ratings — e cada
      // uma sobrescrevia passageiros.rating ignorando a outra. Agora as duas
      // rotas passam por aqui e a média sai só de ratings, pela corrida (o
      // passageiro avulso da Central de Atendimento não tem users.id).
      await this.passageirosRepo.manager.query(
        `UPDATE passageiros SET rating = (
           SELECT AVG(r.score) FROM ratings r
           JOIN corridas c ON c.id = r.ride_id
           WHERE c.passageiro_id = $1 AND r.target = 'PASSENGER'
         ) WHERE id = $1`,
        [corrida.passageiroId],
      );
    }

    return saved;
  }

  // RN-076 / D7: a avaliação é pulável, mas fica pendente até avaliar ou o
  // prazo de RATING_PRAZO_DIAS acabar. O app do passageiro usa isto para o
  // lembrete na próxima abertura; o do motorista para "avaliar depois"
  // (TELA-37). O papel ativo do JWT decide de que lado: PASSENGER avalia o
  // motorista, DRIVER avalia o passageiro. Escopo sempre pelo `sub`.
  async pendentes(requester: RatingRequester): Promise<RatingPendente[]> {
    const souMotorista = requester.role === Role.DRIVER;
    if (!souMotorista && requester.role !== Role.PASSENGER) {
      throw new ForbiddenException('Só passageiro ou motorista têm avaliações pendentes');
    }
    const eu = souMotorista
      ? await this.motoristasRepo.findOne({ where: { userId: requester.sub } })
      : await this.passageirosRepo.findOne({ where: { userId: requester.sub } });
    if (!eu) return [];

    const rows: Array<Record<string, unknown>> = await this.corridasRepo.query(
      `SELECT c.id, c.finalizado_at, c.origem_endereco, c.destino_endereco, c.valor_total, o.name AS nome
         FROM corridas c
         JOIN ${souMotorista ? 'passageiros o ON o.id = c.passageiro_id' : 'motoristas o ON o.id = c.motorista_id'}
        WHERE c.${souMotorista ? 'motorista_id' : 'passageiro_id'} = $1
          AND c.status = 'FINALIZADA'
          AND c.finalizado_at >= now() - ($3 || ' days')::interval
          AND NOT EXISTS (
            SELECT 1 FROM ratings r WHERE r.ride_id = c.id AND r.from_user_id = $2 AND r.target = '${souMotorista ? 'PASSENGER' : 'DRIVER'}'
          )
        ORDER BY c.finalizado_at DESC
        LIMIT 20`,
      [eu.id, requester.sub, String(RATING_PRAZO_DIAS)],
    );
    return rows.map((r) => {
      const finalizadoAt = new Date(r.finalizado_at as string);
      return {
        rideId: r.id as string,
        alvo: souMotorista ? RatingTarget.PASSENGER : RatingTarget.DRIVER,
        // Só o primeiro nome do outro lado.
        nome: String(r.nome ?? '').split(' ')[0] || null,
        origemEndereco: r.origem_endereco as string,
        destinoEndereco: r.destino_endereco as string,
        valorTotal: r.valor_total != null ? Number(r.valor_total) : null,
        finalizadoAt,
        prazoAte: new Date(finalizadoAt.getTime() + RATING_PRAZO_MS),
      };
    });
  }

  // M-13: escopo obrigatório por papel. Matriz escolhe o tenant; franquia é
  // travada no próprio; DRIVER/PASSENGER só veem o que eles mesmos emitiram.
  async findAllScoped(requester: RatingRequester, filtros: RatingListFilters) {
    const isMatriz = requester.role != null && MASTER_ROLES.includes(requester.role);
    const isAdmin = requester.role != null && (ADMIN_ROLES.includes(requester.role) || requester.role === Role.TENANT_ADMIN || requester.role === Role.MANAGER || requester.role === Role.FRANCHISEE);

    let tenantId: string | undefined;
    let fromUserId: string | undefined;

    if (isMatriz) {
      tenantId = filtros.tenantId;
    } else if (isAdmin) {
      tenantId = requester.tenantId ?? undefined;
    } else {
      // DRIVER / PASSENGER — só as avaliações que este usuário emitiu.
      fromUserId = requester.sub;
    }

    return this.findAll(tenantId, filtros.target, filtros.toUserId, filtros.rideId, filtros.page ?? 1, filtros.limit ?? 20, fromUserId);
  }

  async findAll(tenantId?: string, target?: RatingTarget, toUserId?: string, rideId?: string, page = 1, limit = 20, fromUserId?: string) {
    const q = this.repo.createQueryBuilder('r');
    if (tenantId) q.where('r.tenant_id = :tenantId', { tenantId });
    if (fromUserId) q.andWhere('r.from_user_id = :fromUserId', { fromUserId });
    if (target) q.andWhere('r.target = :target', { target });
    if (toUserId) q.andWhere('r.to_user_id = :toUserId', { toUserId });
    if (rideId) q.andWhere('r.ride_id = :rideId', { rideId });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).orderBy('r.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Achado de auditoria (Mobility Core, isolamento multi-tenant): este método
  // nunca aplicava escopo de tenant — GET /ratings/average é acessível a
  // TENANT_ADMIN/MANAGER/FRANCHISEE (RATINGS_ADMIN_ROLES no controller), e um
  // userId de outra franquia (UUID enumerado/adivinhado) devolvia a média real
  // de avaliações daquele usuário, cross-tenant — a mesma classe de vazamento
  // que M-13 já tinha fechado para findAllScoped/findAll. Mesmo padrão: Matriz
  // (MASTER_ROLES) segue sem escopo (bypass global já documentado em toda a
  // plataforma); qualquer outro papel administrativo é travado no próprio tenant.
  async getAverageForUser(userId: string, target: RatingTarget, requester?: RatingRequester): Promise<number> {
    const q = this.repo
      .createQueryBuilder('r')
      .select('AVG(r.score)', 'avg')
      .where('r.to_user_id = :userId', { userId })
      .andWhere('r.target = :target', { target });
    if (requester && !(requester.role != null && MASTER_ROLES.includes(requester.role))) {
      if (!requester.tenantId) return 0; // fail-closed: sem tenant vinculado, sem dado de rede nenhum
      q.andWhere('r.tenant_id = :tenantId', { tenantId: requester.tenantId });
    }
    const result = await q.getRawOne();
    return parseFloat(result?.avg ?? '0');
  }
}
