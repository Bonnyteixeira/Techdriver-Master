import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DriverReferral, DriverReferralRewardStatus, DriverReferralStatus } from './entities/driver-referral.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { MarketingReferralProgram, ReferralReward, ReferralRule, ReferralType } from '../marketing/entities/referral-program.entity';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface MinhasIndicacoesFiltros {
  status?: DriverReferralStatus;
  page?: number;
  limit?: number;
}

const REWARD_LABEL: Record<ReferralReward, string> = {
  [ReferralReward.CUPOM]: 'um cupom',
  [ReferralReward.CASHBACK]: 'cashback',
  [ReferralReward.BONUS_FINANCEIRO]: 'um bônus financeiro',
};

const RULE_LABEL: Record<ReferralRule, (regraValor: number | null) => string> = {
  [ReferralRule.CADASTRO]: () => 'ele concluir o cadastro',
  [ReferralRule.PRIMEIRA_CORRIDA]: () => 'ele completar a primeira corrida',
  [ReferralRule.QUANTIDADE_CORRIDAS]: (v) => `ele completar ${v ?? 0} corridas`,
  [ReferralRule.PERIODO_MINIMO]: (v) => `ele permanecer ativo por ${v ?? 0} dias`,
};

@Injectable()
export class ReferralsService {
  constructor(
    @InjectRepository(DriverReferral) private readonly referralRepo: Repository<DriverReferral>,
    @InjectRepository(Motorista) private readonly motoristasRepo: Repository<Motorista>,
    @InjectRepository(MarketingReferralProgram) private readonly programaRepo: Repository<MarketingReferralProgram>,
    private readonly walletsService: WalletsService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async motoristaPorUserId(userId: string): Promise<Motorista> {
    const motorista = await this.motoristasRepo.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Usuário autenticado não corresponde a um motorista');
    return motorista;
  }

  private gerarCodigoCandidato(nome: string): string {
    const base = (nome || 'MOTORISTA')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'DRIVER';
    const sufixo = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `${base}${sufixo}`;
  }

  // BR-REF-001/003 — código único por motorista; gerado sob demanda no
  // primeiro acesso à tela (mesma filosofia "computed lazily on read" já usada
  // em DiariaStatus.ATRASADA). Retry em caso de colisão real (constraint
  // UNIQUE do banco é a garantia final, não a checagem em memória).
  private async garantirCodigo(motorista: Motorista): Promise<string> {
    if (motorista.referralCode) return motorista.referralCode;
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const candidato = this.gerarCodigoCandidato(motorista.name);
      try {
        await this.motoristasRepo.update(motorista.id, { referralCode: candidato });
        return candidato;
      } catch (err: any) {
        if (err.code !== '23505') throw err;
      }
    }
    throw new Error('Não foi possível gerar um código de indicação único');
  }

  private async programaAtivo(tenantId: string): Promise<MarketingReferralProgram | null> {
    return this.programaRepo.findOne({ where: { tenantId, tipo: ReferralType.MOTORISTA_MOTORISTA, ativo: true }, order: { createdAt: 'DESC' } });
  }

  // BR-REF-006/007 — texto e valores nunca hardcoded no app: montados aqui a
  // partir do programa configurado pelo Painel Master (Marketing > Indique e
  // Ganhe, backend/src/marketing). Sem programa ativo, a tela mostra o estado
  // "indicações pausadas" ao invés de um texto inventado.
  private textoComoFunciona(programa: MarketingReferralProgram | null): string {
    if (!programa) return 'O programa de indicações está temporariamente pausado nesta operação.';
    const condicao = RULE_LABEL[programa.regra](programa.regraValor);
    const recompensa = programa.recompensaTipo === ReferralReward.BONUS_FINANCEIRO
      ? `R$ ${Number(programa.recompensaValor).toFixed(2).replace('.', ',')}`
      : REWARD_LABEL[programa.recompensaTipo];
    return `Compartilhe seu código com outros motoristas. Quando ${condicao}, você recebe ${recompensa} automaticamente.`;
  }

  // Chamado por DriverRegistrationService após o cadastro do novo motorista
  // (efeito colateral não-transacional, mesmo padrão do log de auditoria já
  // usado ali). Silencioso se o código não existir/for do próprio tenant
  // errado — um typo no código não pode travar o cadastro do motorista.
  async registrarIndicacao(codigo: string | undefined | null, tenantId: string, novoMotoristaId: string): Promise<void> {
    if (!codigo) return;
    const indicador = await this.motoristasRepo.findOne({ where: { referralCode: codigo.trim().toUpperCase(), tenantId } });
    if (!indicador || indicador.id === novoMotoristaId) return;

    await this.motoristasRepo.update(novoMotoristaId, { referredByCode: indicador.referralCode, referredByDriverId: indicador.id });
    const referral = await this.referralRepo.save(this.referralRepo.create({
      tenantId, referrerMotoristaId: indicador.id, referredMotoristaId: novoMotoristaId,
      codeUsed: indicador.referralCode!, status: DriverReferralStatus.CADASTRADO,
    }));

    if (indicador.userId) {
      void this.notificationsService.create(
        indicador.userId, tenantId, 'Nova indicação cadastrada',
        'Um motorista se cadastrou com o seu código de indicação. Acompanhe o progresso em Indicações.',
        undefined, referral.id, 'driver_referral',
      );
    }

    void this.avaliarIndicacao(referral.id);
  }

  // Avaliação da regra do programa (BR-REF-005) — reavaliada sob demanda (ao
  // listar/consultar), sem cron dedicado, mesmo raciocínio de
  // OperationalRulesService.resolveComoMotorista. Idempotente: só transiciona
  // pra frente, nunca reavalia uma indicação já BONIFICADA/REJEITADA.
  private async avaliarIndicacao(referralId: string): Promise<DriverReferral> {
    const referral = await this.referralRepo.findOne({ where: { id: referralId } });
    if (!referral || [DriverReferralStatus.BONIFICADO, DriverReferralStatus.REJEITADO].includes(referral.status)) return referral!;

    const [indicado, programa] = await Promise.all([
      this.motoristasRepo.findOne({ where: { id: referral.referredMotoristaId } }),
      this.programaAtivo(referral.tenantId),
    ]);
    if (!indicado) return referral;

    if (indicado.status === 'REPROVADO' || indicado.status === 'BLOQUEADO') {
      await this.referralRepo.update(referral.id, { status: DriverReferralStatus.REJEITADO });
      return referral;
    }
    if (!programa) return referral; // programa pausado — indicação fica esperando, sem regressão de status

    const cumpriu = (() => {
      switch (programa.regra) {
        case ReferralRule.CADASTRO: return true;
        case ReferralRule.PRIMEIRA_CORRIDA: return indicado.totalRides >= 1;
        case ReferralRule.QUANTIDADE_CORRIDAS: return indicado.totalRides >= (programa.regraValor ?? 0);
        case ReferralRule.PERIODO_MINIMO: {
          const dias = (Date.now() - new Date(indicado.createdAt).getTime()) / 86_400_000;
          return dias >= (programa.regraValor ?? 0);
        }
        default: return false;
      }
    })();

    if (!cumpriu) {
      if (referral.status === DriverReferralStatus.CADASTRADO) {
        await this.referralRepo.update(referral.id, { status: DriverReferralStatus.EM_ANALISE });
      }
      return referral;
    }

    // Regra cumprida: aprova e, se a recompensa configurada for financeira,
    // credita direto na Carteira do indicador (BR-REF-008/009) — idempotente
    // via referenceId=referral.id em WalletsService.creditSettlement.
    const indicador = await this.motoristasRepo.findOne({ where: { id: referral.referrerMotoristaId } });
    let walletTransactionId: string | null = null;
    let rewardStatus = DriverReferralRewardStatus.DISPONIVEL;
    let novoStatus = DriverReferralStatus.APROVADO;

    if (indicador && programa.recompensaTipo === ReferralReward.BONUS_FINANCEIRO && Number(programa.recompensaValor) > 0) {
      const tx = await this.walletsService.creditSettlement({
        ownerId: indicador.id, ownerType: WalletOwnerType.DRIVER, tenantId: referral.tenantId,
        amount: Number(programa.recompensaValor), referenceId: referral.id, type: TransactionType.BONUS,
        description: `Bonificação por indicação — ${indicado.name}`,
      });
      if (tx) { walletTransactionId = tx.id; rewardStatus = DriverReferralRewardStatus.DISPONIVEL; novoStatus = DriverReferralStatus.BONIFICADO; }
    }

    await this.referralRepo.update(referral.id, {
      status: novoStatus, rewardType: programa.recompensaTipo, rewardAmount: programa.recompensaValor,
      rewardStatus, walletTransactionId, approvedAt: new Date(),
    });

    if (indicador?.userId) {
      void this.notificationsService.create(
        indicador.userId, referral.tenantId,
        novoStatus === DriverReferralStatus.BONIFICADO ? 'Bonificação liberada' : `${indicado.name} foi aprovado`,
        novoStatus === DriverReferralStatus.BONIFICADO
          ? `Sua indicação de ${indicado.name} foi bonificada e o valor já está na sua carteira.`
          : `Sua indicação de ${indicado.name} cumpriu os critérios do programa.`,
        undefined, referral.id, 'driver_referral',
      );
    }
    void this.auditLogsService.log({
      tenantId: referral.tenantId, action: 'REFERRAL_APROVADO', resource: 'driver_referrals', resourceId: referral.id,
      metadata: { referrerMotoristaId: referral.referrerMotoristaId, referredMotoristaId: referral.referredMotoristaId, rewardAmount: programa.recompensaValor },
    });

    return (await this.referralRepo.findOne({ where: { id: referral.id } }))!;
  }

  async getResumo(userId: string) {
    const motorista = await this.motoristaPorUserId(userId);
    const [codigo, programa] = await Promise.all([this.garantirCodigo(motorista), this.programaAtivo(motorista.tenantId)]);

    const indicacoes = await this.referralRepo.find({ where: { referrerMotoristaId: motorista.id } });
    await Promise.all(indicacoes.filter((r) => ![DriverReferralStatus.BONIFICADO, DriverReferralStatus.REJEITADO].includes(r.status)).map((r) => this.avaliarIndicacao(r.id)));
    const atualizadas = await this.referralRepo.find({ where: { referrerMotoristaId: motorista.id } });

    const aprovados = atualizadas.filter((r) => r.status === DriverReferralStatus.APROVADO || r.status === DriverReferralStatus.BONIFICADO).length;
    const bonificado = atualizadas.filter((r) => r.status === DriverReferralStatus.BONIFICADO);
    const pendentes = atualizadas.filter((r) => r.status === DriverReferralStatus.CADASTRADO || r.status === DriverReferralStatus.EM_ANALISE);

    const ganhoTotal = bonificado.reduce((soma, r) => soma + Number(r.rewardAmount ?? 0), 0);
    const ganhoPendente = programa ? pendentes.length * Number(programa.recompensaValor ?? 0) : 0;

    return {
      codigo,
      link: `https://techdriver.app/convite/${codigo}`,
      totalIndicacoes: atualizadas.length,
      aprovados,
      ganhos: { total: ganhoTotal, disponivel: ganhoTotal, pendente: ganhoPendente },
      programaAtivo: !!programa,
      comoFunciona: this.textoComoFunciona(programa),
    };
  }

  async getHistorico(userId: string, filtros: MinhasIndicacoesFiltros) {
    const motorista = await this.motoristaPorUserId(userId);
    const page = filtros.page && filtros.page > 0 ? filtros.page : 1;
    const limit = filtros.limit && filtros.limit > 0 ? Math.min(filtros.limit, 50) : 20;

    const qb = this.referralRepo.createQueryBuilder('r')
      .where('r.referrer_motorista_id = :id', { id: motorista.id });
    if (filtros.status) qb.andWhere('r.status = :status', { status: filtros.status });
    qb.orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    const [linhas, total] = await qb.getManyAndCount();
    const paraReavaliar = linhas.filter((r) => ![DriverReferralStatus.BONIFICADO, DriverReferralStatus.REJEITADO].includes(r.status));
    const atualizadas = paraReavaliar.length
      ? new Map((await Promise.all(paraReavaliar.map((r) => this.avaliarIndicacao(r.id)))).map((r) => [r.id, r]))
      : new Map<string, DriverReferral>();

    const indicadosIds = linhas.map((r) => r.referredMotoristaId);
    const indicados = indicadosIds.length ? await this.motoristasRepo.find({ where: { id: In(indicadosIds) } }) : [];
    const porId = new Map(indicados.map((m) => [m.id, m]));

    const data = linhas.map((original) => {
      const r = atualizadas.get(original.id) ?? original;
      const indicado = porId.get(r.referredMotoristaId);
      return {
        id: r.id,
        nome: indicado?.name ?? 'Motorista',
        fotoUrl: indicado?.profilePhotoUrl ?? null,
        tipo: 'MOTORISTA',
        dataCadastro: indicado?.createdAt ?? r.createdAt,
        dataAprovacao: r.approvedAt,
        status: r.status,
        valor: r.rewardAmount,
        dataPagamento: r.paidAt,
        observacoes: r.observacoes,
      };
    });

    return { data, meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async registrarCompartilhamento(userId: string): Promise<{ code: string; link: string; message: string }> {
    const motorista = await this.motoristaPorUserId(userId);
    const codigo = await this.garantirCodigo(motorista);
    void this.auditLogsService.log({ tenantId: motorista.tenantId, userId, action: 'REFERRAL_COMPARTILHADO', resource: 'motoristas', resourceId: motorista.id });
    return {
      code: codigo,
      link: `https://techdriver.app/convite/${codigo}`,
      message: `Use meu código ${codigo} para se cadastrar como motorista na TechDriver e ganhe seus primeiros bônus!`,
    };
  }
}
