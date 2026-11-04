import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GorjetaCorrida, GorjetaMetodo, GorjetaStatus } from './entities/gorjeta-corrida.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { WalletsService } from '../wallets/wallets.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-067 — gorjeta. Tinha sido removida do app (RideCompletedScreen) porque
//  não existia modelo, cobrança nem repasse.
//
//  Regras:
//   • só o passageiro dono, só corrida FINALIZADA com motorista, até
//     GORJETA_PRAZO_DIAS depois de finalizado_at; uma por corrida;
//   • valor entre GORJETA_MIN e GORJETA_MAX, conferido aqui e por CHECK no banco
//     (o app só sugere valores — nunca é a fonte);
//   • 100% vai para a carteira do motorista: não passa por liquidarRepasses,
//     não gera comissão da franquia e a Matriz não recebe nada (D1);
//   • CARTEIRA: débito no passageiro + crédito no motorista + gorjeta PAGA numa
//     transação só (WalletsService.transferirGorjeta);
//   • PIX e CARTAO_CREDITO precisam passar pelo roteador de pagamentos
//     (D2/D3: cobrança pelo gateway da regra do tenant, Pix confirmado só por
//     webhook). Dependem da interface de capacidades/cobrança com cartão salvo
//     e do webhook Stripe da Etapa 2 (CAP-01/03/04/08) e das chaves de teste
//     (B-01) — até lá esses métodos são recusados com 409 explícito, nunca
//     simulados como pagos.
// ─────────────────────────────────────────────────────────────────────────────

export const GORJETA_PRAZO_DIAS = 7;
export const GORJETA_MIN = 1;
export const GORJETA_MAX = 200;
/** Valores sugeridos no app (o passageiro pode digitar outro dentro dos limites). */
export const GORJETA_SUGESTOES = [3, 5, 10];
const PRAZO_MS = GORJETA_PRAZO_DIAS * 24 * 60 * 60 * 1000;
/** Métodos com cobrança implementada hoje. */
export const GORJETA_METODOS_DISPONIVEIS: GorjetaMetodo[] = [GorjetaMetodo.CARTEIRA];

const r2 = (v: number) => Math.round(v * 100) / 100;
const reais = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

export interface GorjetaRequester {
  sub: string;
  tenantId?: string | null;
}

export interface GorjetaDaCorrida {
  gorjeta: GorjetaCorrida | null;
  podeDar: boolean;
  motivoIndisponivel: string | null;
  metodosDisponiveis: GorjetaMetodo[];
  saldoCarteira: number;
  minimo: number;
  maximo: number;
  sugestoes: number[];
}

@Injectable()
export class GorjetasService {
  private readonly logger = new Logger(GorjetasService.name);

  constructor(
    @InjectRepository(GorjetaCorrida) private readonly repo: Repository<GorjetaCorrida>,
    @InjectRepository(Corrida) private readonly corridasRepo: Repository<Corrida>,
    @InjectRepository(Passageiro) private readonly passageirosRepo: Repository<Passageiro>,
    @InjectRepository(Motorista) private readonly motoristasRepo: Repository<Motorista>,
    private readonly walletsService: WalletsService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async passageiroDoJwt(userId: string): Promise<Passageiro> {
    const p = await this.passageirosRepo.findOne({ where: { userId } });
    if (!p) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return p;
  }

  private async corridaDoPassageiro(corridaId: string, passageiro: Passageiro): Promise<Corrida> {
    const corrida = await this.corridasRepo.findOne({ where: { id: corridaId } });
    if (!corrida || corrida.passageiroId !== passageiro.id) throw new NotFoundException('Corrida não encontrada');
    return corrida;
  }

  /** Motivo pelo qual a corrida não aceita gorjeta (null = aceita). */
  static motivoIndisponivel(corrida: Pick<Corrida, 'status' | 'motoristaId' | 'finalizadoAt'>, agora = new Date()): string | null {
    if (corrida.status !== CorridaStatus.FINALIZADA) return 'Só é possível dar gorjeta em uma corrida finalizada';
    if (!corrida.motoristaId) return 'Esta corrida não tem motorista';
    const fim = corrida.finalizadoAt ? new Date(corrida.finalizadoAt).getTime() : NaN;
    if (!Number.isFinite(fim) || agora.getTime() - fim > PRAZO_MS) {
      return `O prazo de ${GORJETA_PRAZO_DIAS} dias para dar gorjeta nesta corrida terminou`;
    }
    return null;
  }

  async daCorrida(corridaId: string, requester: GorjetaRequester, agora = new Date()): Promise<GorjetaDaCorrida> {
    const passageiro = await this.passageiroDoJwt(requester.sub);
    const corrida = await this.corridaDoPassageiro(corridaId, passageiro);
    const gorjeta = await this.repo.findOne({ where: { corridaId } });
    const carteira = await this.walletsService.getMinhaCarteiraPassageiro(requester.sub);
    const saldo = r2(Number(carteira.wallet.balance) - Number(carteira.wallet.balanceBlocked ?? 0));
    const motivo = gorjeta ? 'Você já deu gorjeta nesta corrida' : GorjetasService.motivoIndisponivel(corrida, agora);
    return {
      gorjeta,
      podeDar: motivo === null,
      motivoIndisponivel: motivo,
      metodosDisponiveis: GORJETA_METODOS_DISPONIVEIS,
      saldoCarteira: Math.max(0, saldo),
      minimo: GORJETA_MIN,
      maximo: GORJETA_MAX,
      sugestoes: GORJETA_SUGESTOES,
    };
  }

  async dar(corridaId: string, input: { valor: number; metodo: GorjetaMetodo }, requester: GorjetaRequester, agora = new Date()): Promise<GorjetaCorrida> {
    const passageiro = await this.passageiroDoJwt(requester.sub);
    const corrida = await this.corridaDoPassageiro(corridaId, passageiro);
    const motivo = GorjetasService.motivoIndisponivel(corrida, agora);
    if (motivo) throw new BadRequestException(motivo);

    const valor = r2(Number(input.valor));
    if (!Number.isFinite(valor) || valor < GORJETA_MIN || valor > GORJETA_MAX) {
      throw new BadRequestException(`A gorjeta deve ser entre ${reais(GORJETA_MIN)} e ${reais(GORJETA_MAX)}`);
    }
    if (!GORJETA_METODOS_DISPONIVEIS.includes(input.metodo)) {
      throw new ConflictException('Gorjeta por Pix ou cartão ainda não está disponível. Use o saldo da carteira.');
    }
    if (await this.repo.findOne({ where: { corridaId } })) throw new ConflictException('Você já deu gorjeta nesta corrida');

    const motoristaId = corrida.motoristaId!;
    let salva: GorjetaCorrida;
    try {
      salva = await this.repo.manager.transaction(async (manager) => {
        const repo = manager.getRepository(GorjetaCorrida);
        const nova = await repo.save(repo.create({
          tenantId: corrida.tenantId, corridaId, passageiroId: passageiro.id, motoristaId,
          valor, metodo: input.metodo, status: GorjetaStatus.PENDENTE,
        }));
        await this.walletsService.transferirGorjeta({
          tenantId: corrida.tenantId, passageiroId: passageiro.id, motoristaId, valor, gorjetaId: nova.id,
          descricao: `Gorjeta da corrida #${corridaId.slice(0, 8).toUpperCase()}`,
        }, manager);
        await repo.update(nova.id, { status: GorjetaStatus.PAGA, pagaAt: agora });
        return { ...nova, status: GorjetaStatus.PAGA, pagaAt: agora };
      });
    } catch (err) {
      // Dois envios simultâneos: o índice único UQ_gorjetas_corrida_corrida decide.
      if ((err as { code?: string })?.code === '23505') throw new ConflictException('Você já deu gorjeta nesta corrida');
      throw err;
    }

    void this.auditLogsService.log({
      tenantId: corrida.tenantId, userId: requester.sub, action: 'GORJETA_PAGA', resource: 'gorjetas_corrida',
      resourceId: salva.id, metadata: { corridaId, valor, metodo: input.metodo, motoristaId },
    });
    await this.notificarMotorista(salva);
    return salva;
  }

  async minhas(requester: GorjetaRequester): Promise<GorjetaCorrida[]> {
    const passageiro = await this.passageiroDoJwt(requester.sub);
    return this.repo.find({ where: { passageiroId: passageiro.id }, order: { createdAt: 'DESC' }, take: 50 });
  }

  private async notificarMotorista(g: GorjetaCorrida): Promise<void> {
    const motorista = await this.motoristasRepo.findOne({ where: { id: g.motoristaId } });
    if (!motorista?.userId) return;
    await this.notificationsService
      .notifyWithPush(motorista.userId, g.tenantId, 'Você recebeu uma gorjeta!', `${reais(Number(g.valor))} de gorjeta já estão na sua carteira.`, g.id, 'ride_tip')
      .catch((err) => this.logger.warn(`Push da gorjeta ${g.id} falhou: ${(err as Error).message}`));
  }
}
