import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ContestacaoCorrida, ContestacaoMotivo, ContestacaoStatus } from './entities/contestacao-corrida.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

// ─────────────────────────────────────────────────────────────────────────────
//  P1-09 / RN-068 — contestação de valor da corrida.
//  Antes não existia: o passageiro só podia abrir uma reclamação genérica e o
//  único efeito financeiro possível era o estorno TOTAL feito pelo admin em
//  Pagamentos (com reversão integral da liquidação).
//
//  Regras:
//   • só o passageiro dono, só corrida FINALIZADA com valor, até
//     CONTESTACAO_PRAZO_DIAS depois de finalizado_at; uma por corrida;
//   • ABERTA → EM_ANALISE → PROCEDENTE | IMPROCEDENTE (transições atômicas —
//     duas decisões simultâneas não aplicam o efeito duas vezes);
//   • PROCEDENTE devolve `valorReembolso` (≤ valor da corrida, validado aqui)
//     ao passageiro como crédito na carteira e debita motorista e franquia na
//     proporção do que cada um recebeu da corrida. A Matriz não entra (D1).
//     Estorno no meio de pagamento original (cartão/Pix) depende do estorno
//     parcial na interface do roteador (CAP-05, Etapa 2) — até lá o reembolso
//     é sempre em carteira.
// ─────────────────────────────────────────────────────────────────────────────

export const CONTESTACAO_PRAZO_DIAS = 7;
const PRAZO_MS = CONTESTACAO_PRAZO_DIAS * 24 * 60 * 60 * 1000;

const r2 = (v: number) => Math.round(v * 100) / 100;

export interface ContestacaoRequester {
  sub: string;
  role: Role;
  tenantId?: string | null;
}

export interface AbrirContestacaoInput {
  motivo: ContestacaoMotivo;
  descricao: string;
  valorContestado?: number;
}

export interface DecidirContestacaoInput {
  procedente: boolean;
  valorReembolso?: number;
  resposta: string;
}

/**
 * Divide o reembolso entre motorista e franquia na proporção do que cada um
 * recebeu da corrida (valorMotorista × o resto). Arredonda a parte do
 * motorista e dá à franquia a diferença, então as partes sempre somam o
 * reembolso. Sem motorista (ou sem repasse gravado) tudo sai da franquia.
 */
export function repartirReembolso(valorReembolso: number, valorTotal: number, valorMotorista: number | null): { parteMotorista: number; parteFranquia: number } {
  const total = Number(valorTotal);
  const mot = Math.max(0, Math.min(Number(valorMotorista ?? 0), total));
  const parteMotorista = total > 0 ? r2((valorReembolso * mot) / total) : 0;
  return { parteMotorista, parteFranquia: r2(valorReembolso - parteMotorista) };
}

@Injectable()
export class ContestacoesService {
  private readonly logger = new Logger(ContestacoesService.name);

  constructor(
    @InjectRepository(ContestacaoCorrida) private readonly repo: Repository<ContestacaoCorrida>,
    @InjectRepository(Corrida) private readonly corridasRepo: Repository<Corrida>,
    @InjectRepository(Passageiro) private readonly passageirosRepo: Repository<Passageiro>,
    private readonly walletsService: WalletsService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async passageiroDoJwt(userId: string): Promise<Passageiro> {
    const p = await this.passageirosRepo.findOne({ where: { userId } });
    if (!p) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return p;
  }

  /* ─────────────── Passageiro ─────────────── */

  async abrir(corridaId: string, input: AbrirContestacaoInput, requester: ContestacaoRequester, agora = new Date()): Promise<ContestacaoCorrida> {
    const passageiro = await this.passageiroDoJwt(requester.sub);
    const corrida = await this.corridasRepo.findOne({ where: { id: corridaId } });
    if (!corrida || corrida.passageiroId !== passageiro.id) throw new NotFoundException('Corrida não encontrada');
    if (corrida.status !== CorridaStatus.FINALIZADA) throw new BadRequestException('Só é possível contestar uma corrida finalizada');

    const valorCorrida = r2(Number(corrida.valorTotal ?? 0));
    if (!(valorCorrida > 0)) throw new BadRequestException('Esta corrida não teve cobrança para contestar');

    const fim = corrida.finalizadoAt ? new Date(corrida.finalizadoAt).getTime() : NaN;
    if (!Number.isFinite(fim) || agora.getTime() - fim > PRAZO_MS) {
      throw new BadRequestException(`O prazo de ${CONTESTACAO_PRAZO_DIAS} dias para contestar esta corrida terminou`);
    }

    let valorContestado: number | null = null;
    if (input.valorContestado != null) {
      valorContestado = r2(Number(input.valorContestado));
      if (!(valorContestado > 0) || valorContestado > valorCorrida) {
        throw new BadRequestException('O valor contestado deve ser maior que zero e no máximo o valor da corrida');
      }
    }

    const descricao = String(input.descricao ?? '').trim();
    if (descricao.length < 10) throw new BadRequestException('Descreva o problema com pelo menos 10 caracteres');

    if (await this.repo.findOne({ where: { corridaId } })) throw new ConflictException('Esta corrida já tem uma contestação');
    try {
      const salva = await this.repo.save(this.repo.create({
        tenantId: corrida.tenantId, corridaId, passageiroId: passageiro.id, abertaPor: requester.sub,
        motivo: input.motivo, descricao, valorCorrida, valorContestado, status: ContestacaoStatus.ABERTA,
      }));
      void this.auditLogsService.log({
        tenantId: corrida.tenantId, userId: requester.sub, action: 'CONTESTACAO_ABERTA', resource: 'contestacoes_corrida',
        resourceId: salva.id, metadata: { corridaId, motivo: input.motivo, valorContestado },
      });
      return salva;
    } catch (err) {
      // Dois envios simultâneos: o índice único UQ_contestacoes_corrida_corrida decide.
      if ((err as { code?: string })?.code === '23505') throw new ConflictException('Esta corrida já tem uma contestação');
      throw err;
    }
  }

  async daCorridaComoPassageiro(corridaId: string, requester: ContestacaoRequester): Promise<ContestacaoCorrida | null> {
    const passageiro = await this.passageiroDoJwt(requester.sub);
    const c = await this.repo.findOne({ where: { corridaId } });
    if (c && c.passageiroId !== passageiro.id) throw new NotFoundException('Contestação não encontrada');
    return c ?? null;
  }

  async minhas(requester: ContestacaoRequester): Promise<ContestacaoCorrida[]> {
    const passageiro = await this.passageiroDoJwt(requester.sub);
    return this.repo.find({ where: { passageiroId: passageiro.id }, order: { createdAt: 'DESC' }, take: 50 });
  }

  /* ─────────────── Administração ─────────────── */

  // Matriz escolhe o tenant (ou rede toda); franquia travada no tenant do JWT.
  private escopo(requester: ContestacaoRequester, tenantIdParam?: string): string | undefined {
    if (ADMIN_ROLES.includes(requester.role)) return tenantIdParam || undefined;
    if (!requester.tenantId) throw new ForbiddenException('Usuário sem operação vinculada');
    return requester.tenantId;
  }

  async listar(requester: ContestacaoRequester, filtros: { tenantId?: string; status?: ContestacaoStatus; page?: number; limit?: number }) {
    const tenantId = this.escopo(requester, filtros.tenantId);
    const page = Math.max(1, filtros.page ?? 1);
    const limit = Math.min(100, Math.max(1, filtros.limit ?? 20));
    const where: Record<string, unknown> = {};
    if (tenantId) where.tenantId = tenantId;
    if (filtros.status) where.status = filtros.status;
    const [data, total] = await this.repo.findAndCount({ where, order: { createdAt: 'DESC' }, skip: (page - 1) * limit, take: limit });
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  private async carregarAdmin(id: string, requester: ContestacaoRequester): Promise<ContestacaoCorrida> {
    const c = await this.repo.findOne({ where: { id } });
    const tenantId = this.escopo(requester);
    if (!c || (tenantId && c.tenantId !== tenantId)) throw new NotFoundException('Contestação não encontrada');
    return c;
  }

  async iniciarAnalise(id: string, requester: ContestacaoRequester): Promise<ContestacaoCorrida> {
    const c = await this.carregarAdmin(id, requester);
    const claim = await this.repo.update({ id, status: ContestacaoStatus.ABERTA }, { status: ContestacaoStatus.EM_ANALISE });
    if (!claim.affected) throw new BadRequestException('Só uma contestação aberta pode entrar em análise');
    void this.auditLogsService.log({ tenantId: c.tenantId, userId: requester.sub, action: 'CONTESTACAO_EM_ANALISE', resource: 'contestacoes_corrida', resourceId: id });
    return this.carregarAdmin(id, requester);
  }

  async decidir(id: string, input: DecidirContestacaoInput, requester: ContestacaoRequester): Promise<ContestacaoCorrida> {
    const c = await this.carregarAdmin(id, requester);
    const resposta = String(input.resposta ?? '').trim();
    if (resposta.length < 5) throw new BadRequestException('Informe a resposta ao passageiro');

    let patch: Partial<ContestacaoCorrida> = { status: ContestacaoStatus.IMPROCEDENTE, resposta, decididaPor: requester.sub, decididaAt: new Date() };
    if (input.procedente) {
      const valorReembolso = r2(Number(input.valorReembolso));
      if (!(valorReembolso > 0) || valorReembolso > Number(c.valorCorrida)) {
        throw new BadRequestException('O valor do reembolso deve ser maior que zero e no máximo o valor da corrida');
      }
      const corrida = await this.corridasRepo.findOne({ where: { id: c.corridaId } });
      if (!corrida) throw new NotFoundException('Corrida não encontrada');
      const partes = repartirReembolso(valorReembolso, Number(corrida.valorTotal ?? c.valorCorrida), corrida.motoristaId ? Number(corrida.valorMotorista ?? 0) : 0);
      patch = { ...patch, status: ContestacaoStatus.PROCEDENTE, valorReembolso, ...partes };
    }

    // Transição atômica: só uma decisão vence; a outra recebe 400 e não
    // chega a lançar nada nas carteiras.
    const claim = await this.repo.update({ id, status: In([ContestacaoStatus.ABERTA, ContestacaoStatus.EM_ANALISE]) }, patch);
    if (!claim.affected) throw new BadRequestException('Esta contestação já foi decidida');

    const decidida = await this.carregarAdmin(id, requester);
    void this.auditLogsService.log({
      tenantId: c.tenantId, userId: requester.sub, action: input.procedente ? 'CONTESTACAO_PROCEDENTE' : 'CONTESTACAO_IMPROCEDENTE',
      resource: 'contestacoes_corrida', resourceId: id,
      metadata: { valorReembolso: decidida.valorReembolso, parteMotorista: decidida.parteMotorista, parteFranquia: decidida.parteFranquia },
    });

    if (decidida.status === ContestacaoStatus.PROCEDENTE) await this.aplicarEfeitoFinanceiro(decidida);
    await this.notificarPassageiro(decidida);
    return this.carregarAdmin(id, requester);
  }

  /** Reaplica os lançamentos de uma contestação PROCEDENTE que falhou no meio (idempotente). */
  async reaplicarEfeito(id: string, requester: ContestacaoRequester): Promise<ContestacaoCorrida> {
    const c = await this.carregarAdmin(id, requester);
    if (c.status !== ContestacaoStatus.PROCEDENTE) throw new BadRequestException('Só contestação procedente tem efeito financeiro');
    if (c.reembolsadaAt) return c;
    await this.aplicarEfeitoFinanceiro(c);
    return this.carregarAdmin(id, requester);
  }

  // Três lançamentos idempotentes por (carteira, id da contestação): crédito ao
  // passageiro e débito proporcional em motorista e franquia. Se algum falhar,
  // reembolsada_at fica nulo e "reaplicar" completa só o que faltou.
  private async aplicarEfeitoFinanceiro(c: ContestacaoCorrida): Promise<void> {
    const corrida = await this.corridasRepo.findOne({ where: { id: c.corridaId } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');
    const codigo = corrida.id.slice(0, 8).toUpperCase();
    try {
      await this.walletsService.lancarContestacao({
        ownerId: c.passageiroId, ownerType: WalletOwnerType.PASSENGER, tenantId: c.tenantId, amount: Number(c.valorReembolso), sinal: 1,
        contestacaoId: c.id, description: `Reembolso da contestação da corrida #${codigo}`,
      });
      if (corrida.motoristaId && Number(c.parteMotorista) > 0) {
        await this.walletsService.lancarContestacao({
          ownerId: corrida.motoristaId, ownerType: WalletOwnerType.DRIVER, tenantId: c.tenantId, amount: Number(c.parteMotorista), sinal: -1,
          contestacaoId: c.id, description: `Contestação procedente da corrida #${codigo}`,
        });
      }
      if (Number(c.parteFranquia) > 0) {
        await this.walletsService.lancarContestacao({
          ownerId: c.tenantId, ownerType: WalletOwnerType.TENANT, tenantId: c.tenantId, amount: Number(c.parteFranquia), sinal: -1,
          contestacaoId: c.id, description: `Contestação procedente da corrida #${codigo}`,
        });
      }
      await this.repo.update(c.id, { reembolsadaAt: new Date() });
    } catch (err) {
      this.logger.error(`Efeito financeiro da contestação ${c.id} incompleto: ${(err as Error).message}`);
      throw err;
    }
  }

  // RN-070: decisão vai por push ao passageiro.
  private async notificarPassageiro(c: ContestacaoCorrida): Promise<void> {
    const passageiro = await this.passageirosRepo.findOne({ where: { id: c.passageiroId } });
    if (!passageiro?.userId) return;
    const procedente = c.status === ContestacaoStatus.PROCEDENTE;
    const titulo = procedente ? 'Contestação aceita' : 'Contestação analisada';
    const corpo = procedente
      ? `Devolvemos R$ ${Number(c.valorReembolso).toFixed(2).replace('.', ',')} na sua carteira. ${c.resposta ?? ''}`.trim()
      : (c.resposta ?? 'Sua contestação foi analisada.');
    await this.notificationsService.notifyWithPush(passageiro.userId, c.tenantId, titulo, corpo, c.id, 'fare_dispute').catch(() => undefined);
  }
}
