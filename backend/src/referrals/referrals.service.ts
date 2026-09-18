import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DriverReferral, DriverReferralRewardStatus, DriverReferralStatus } from './entities/driver-referral.entity';
import { PassengerReferral, PassengerReferralRewardStatus, PassengerReferralStatus } from './entities/passenger-referral.entity';
import { TenantReferral, TenantReferralStatus } from './entities/tenant-referral.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro, PassageiroStatus } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';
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
    @InjectRepository(PassengerReferral) private readonly passengerReferralRepo: Repository<PassengerReferral>,
    @InjectRepository(TenantReferral) private readonly tenantReferralRepo: Repository<TenantReferral>,
    @InjectRepository(Motorista) private readonly motoristasRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageirosRepo: Repository<Passageiro>,
    @InjectRepository(Tenant) private readonly tenantsRepo: Repository<Tenant>,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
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

  // BR-REF-006/007 — texto nunca hardcoded no app: montado aqui a partir do
  // programa configurado pelo Painel Master (Marketing > Indique e Ganhe,
  // backend/src/marketing). Sem programa ativo, a tela mostra o estado
  // "indicações pausadas" ao invés de um texto inventado. O valor/tipo exato
  // da recompensa não entra nesta frase — já vem à parte no bloco "Campanha
  // ativa" (campo `campanha` de getResumo), então aqui só descreve a regra.
  private textoComoFunciona(programa: MarketingReferralProgram | null, publico: 'motoristas' | 'passageiros' = 'motoristas'): string {
    if (!programa) return 'O programa de indicações está temporariamente pausado nesta operação.';
    const condicao = RULE_LABEL[programa.regra](programa.regraValor);
    return `Compartilhe seu código com outros ${publico}. Quando ${condicao}, você recebe a recompensa automaticamente.`;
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
      campanha: programa ? {
        nome: programa.nome,
        recompensaTipo: programa.recompensaTipo,
        recompensaValor: Number(programa.recompensaValor),
      } : null,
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

  /* ═══════════════════ Centro de Indicações — App Passageiro ═════════════ */
  // Mesma lógica de funil/recompensa de cima, só troca o ator — reaproveitado
  // pela mesma tela (mobile/src/modules/shared/referrals). Diferente do
  // motorista, Passageiro.referralCode já é gerado no cadastro (autocadastro
  // e PassageirosService.create() — nunca fica nulo), mas garantirCodigo
  // segue existindo aqui como rede de segurança, mesmo raciocínio do lado
  // motorista.

  private async passageiroPorUserId(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageirosRepo.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Usuário autenticado não corresponde a um passageiro');
    return passageiro;
  }

  private async garantirCodigoPassageiro(passageiro: Passageiro): Promise<string> {
    if (passageiro.referralCode) return passageiro.referralCode;
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const candidato = this.gerarCodigoCandidato(passageiro.name);
      try {
        await this.passageirosRepo.update(passageiro.id, { referralCode: candidato });
        return candidato;
      } catch (err: any) {
        if (err.code !== '23505') throw err;
      }
    }
    throw new Error('Não foi possível gerar um código de indicação único');
  }

  private async programaAtivoPassageiro(tenantId: string): Promise<MarketingReferralProgram | null> {
    return this.programaRepo.findOne({ where: { tenantId, tipo: ReferralType.PASSAGEIRO_PASSAGEIRO, ativo: true }, order: { createdAt: 'DESC' } });
  }

  // Chamado por PassengerRegistrationService após o cadastro do novo
  // passageiro — mesmo espírito de registrarIndicacao acima (efeito colateral
  // não-transacional, silencioso se o código não existir/for de outro
  // tenant). Passageiro.referredBy (campo informativo simples) já é gravado
  // direto no cadastro; esta chamada é quem liga o rastreio de status/
  // recompensa de verdade.
  async registrarIndicacaoPassageiro(codigo: string | undefined | null, tenantId: string, novoPassageiroId: string): Promise<void> {
    if (!codigo) return;
    const indicador = await this.passageirosRepo.findOne({ where: { referralCode: codigo.trim().toUpperCase(), tenantId } });
    if (!indicador || indicador.id === novoPassageiroId) return;

    const referral = await this.passengerReferralRepo.save(this.passengerReferralRepo.create({
      tenantId, referrerPassageiroId: indicador.id, referredPassageiroId: novoPassageiroId,
      codeUsed: indicador.referralCode!, status: PassengerReferralStatus.CADASTRADO,
    }));

    if (indicador.userId) {
      void this.notificationsService.create(
        indicador.userId, tenantId, 'Nova indicação cadastrada',
        'Um passageiro se cadastrou com o seu código de indicação. Acompanhe o progresso em Indicações.',
        undefined, referral.id, 'passenger_referral',
      );
    }

    void this.avaliarIndicacaoPassageiro(referral.id);
  }

  private async avaliarIndicacaoPassageiro(referralId: string): Promise<PassengerReferral> {
    const referral = await this.passengerReferralRepo.findOne({ where: { id: referralId } });
    if (!referral || [PassengerReferralStatus.BONIFICADO, PassengerReferralStatus.REJEITADO].includes(referral.status)) return referral!;

    const [indicado, programa] = await Promise.all([
      this.passageirosRepo.findOne({ where: { id: referral.referredPassageiroId } }),
      this.programaAtivoPassageiro(referral.tenantId),
    ]);
    if (!indicado) return referral;

    // Passageiro não passa por aprovação de documentos (sai ATIVO direto do
    // autocadastro) — o único jeito de "reprovar" uma indicação em andamento
    // é o indicado ter sido bloqueado depois.
    if (indicado.status === PassageiroStatus.BLOQUEADO) {
      await this.passengerReferralRepo.update(referral.id, { status: PassengerReferralStatus.REJEITADO });
      return referral;
    }
    if (!programa) return referral;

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
      if (referral.status === PassengerReferralStatus.CADASTRADO) {
        await this.passengerReferralRepo.update(referral.id, { status: PassengerReferralStatus.EM_ANALISE });
      }
      return referral;
    }

    const indicador = await this.passageirosRepo.findOne({ where: { id: referral.referrerPassageiroId } });
    let walletTransactionId: string | null = null;
    let rewardStatus = PassengerReferralRewardStatus.DISPONIVEL;
    let novoStatus = PassengerReferralStatus.APROVADO;

    if (indicador && programa.recompensaTipo === ReferralReward.BONUS_FINANCEIRO && Number(programa.recompensaValor) > 0) {
      const tx = await this.walletsService.creditSettlement({
        ownerId: indicador.id, ownerType: WalletOwnerType.PASSENGER, tenantId: referral.tenantId,
        amount: Number(programa.recompensaValor), referenceId: referral.id, type: TransactionType.BONUS,
        description: `Bonificação por indicação — ${indicado.name}`,
      });
      if (tx) { walletTransactionId = tx.id; rewardStatus = PassengerReferralRewardStatus.DISPONIVEL; novoStatus = PassengerReferralStatus.BONIFICADO; }
    }

    await this.passengerReferralRepo.update(referral.id, {
      status: novoStatus, rewardType: programa.recompensaTipo, rewardAmount: programa.recompensaValor,
      rewardStatus, walletTransactionId, approvedAt: new Date(),
    });

    if (indicador?.userId) {
      void this.notificationsService.create(
        indicador.userId, referral.tenantId,
        novoStatus === PassengerReferralStatus.BONIFICADO ? 'Bonificação liberada' : `${indicado.name} foi aprovado`,
        novoStatus === PassengerReferralStatus.BONIFICADO
          ? `Sua indicação de ${indicado.name} foi bonificada e o valor já está na sua carteira.`
          : `Sua indicação de ${indicado.name} cumpriu os critérios do programa.`,
        undefined, referral.id, 'passenger_referral',
      );
    }
    void this.auditLogsService.log({
      tenantId: referral.tenantId, action: 'REFERRAL_APROVADO', resource: 'passenger_referrals', resourceId: referral.id,
      metadata: { referrerPassageiroId: referral.referrerPassageiroId, referredPassageiroId: referral.referredPassageiroId, rewardAmount: programa.recompensaValor },
    });

    return (await this.passengerReferralRepo.findOne({ where: { id: referral.id } }))!;
  }

  async getResumoPassageiro(userId: string) {
    const passageiro = await this.passageiroPorUserId(userId);
    const [codigo, programa] = await Promise.all([this.garantirCodigoPassageiro(passageiro), this.programaAtivoPassageiro(passageiro.tenantId)]);

    const indicacoes = await this.passengerReferralRepo.find({ where: { referrerPassageiroId: passageiro.id } });
    await Promise.all(indicacoes.filter((r) => ![PassengerReferralStatus.BONIFICADO, PassengerReferralStatus.REJEITADO].includes(r.status)).map((r) => this.avaliarIndicacaoPassageiro(r.id)));
    const atualizadas = await this.passengerReferralRepo.find({ where: { referrerPassageiroId: passageiro.id } });

    const aprovados = atualizadas.filter((r) => r.status === PassengerReferralStatus.APROVADO || r.status === PassengerReferralStatus.BONIFICADO).length;
    const bonificado = atualizadas.filter((r) => r.status === PassengerReferralStatus.BONIFICADO);
    const pendentes = atualizadas.filter((r) => r.status === PassengerReferralStatus.CADASTRADO || r.status === PassengerReferralStatus.EM_ANALISE);

    const ganhoTotal = bonificado.reduce((soma, r) => soma + Number(r.rewardAmount ?? 0), 0);
    const ganhoPendente = programa ? pendentes.length * Number(programa.recompensaValor ?? 0) : 0;

    return {
      codigo,
      link: `https://techdriver.app/convite/${codigo}`,
      totalIndicacoes: atualizadas.length,
      aprovados,
      ganhos: { total: ganhoTotal, disponivel: ganhoTotal, pendente: ganhoPendente },
      programaAtivo: !!programa,
      comoFunciona: this.textoComoFunciona(programa, 'passageiros'),
      campanha: programa ? {
        nome: programa.nome,
        recompensaTipo: programa.recompensaTipo,
        recompensaValor: Number(programa.recompensaValor),
      } : null,
    };
  }

  async getHistoricoPassageiro(userId: string, filtros: MinhasIndicacoesFiltros) {
    const passageiro = await this.passageiroPorUserId(userId);
    const page = filtros.page && filtros.page > 0 ? filtros.page : 1;
    const limit = filtros.limit && filtros.limit > 0 ? Math.min(filtros.limit, 50) : 20;

    const qb = this.passengerReferralRepo.createQueryBuilder('r')
      .where('r.referrer_passageiro_id = :id', { id: passageiro.id });
    if (filtros.status) qb.andWhere('r.status = :status', { status: filtros.status });
    qb.orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    const [linhas, total] = await qb.getManyAndCount();
    const paraReavaliar = linhas.filter((r) => ![PassengerReferralStatus.BONIFICADO, PassengerReferralStatus.REJEITADO].includes(r.status));
    const atualizadas = paraReavaliar.length
      ? new Map((await Promise.all(paraReavaliar.map((r) => this.avaliarIndicacaoPassageiro(r.id)))).map((r) => [r.id, r]))
      : new Map<string, PassengerReferral>();

    const indicadosIds = linhas.map((r) => r.referredPassageiroId);
    const indicados = indicadosIds.length ? await this.passageirosRepo.find({ where: { id: In(indicadosIds) } }) : [];
    const porId = new Map(indicados.map((m) => [m.id, m]));

    const data = linhas.map((original) => {
      const r = atualizadas.get(original.id) ?? original;
      const indicado = porId.get(r.referredPassageiroId);
      return {
        id: r.id,
        nome: indicado?.name ?? 'Passageiro',
        fotoUrl: indicado?.profilePhotoUrl ?? null,
        tipo: 'PASSAGEIRO',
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

  async registrarCompartilhamentoPassageiro(userId: string): Promise<{ code: string; link: string; message: string }> {
    const passageiro = await this.passageiroPorUserId(userId);
    const codigo = await this.garantirCodigoPassageiro(passageiro);
    void this.auditLogsService.log({ tenantId: passageiro.tenantId, userId, action: 'REFERRAL_COMPARTILHADO', resource: 'passageiros', resourceId: passageiro.id });
    return {
      code: codigo,
      link: `https://techdriver.app/convite/${codigo}`,
      message: `Use meu código ${codigo} para se cadastrar na TechDriver e ganhe seus primeiros bônus!`,
    };
  }

  /* ═══════════════════ Indique e Ganhe — Franquia → Franquia ═════════════ */
  // Achado real (Gate Enterprise Gold Definitivo): FRANQUIA_FRANQUIA existia
  // no enum e na tela de cadastro (Painel Master → Marketing → Indique e
  // Ganhe) desde sempre, mas nenhum motor avaliava — diferente de
  // motorista/passageiro (código próprio, funil, recompensa), uma franquia
  // não tem "corridas" nem um userId único (RH pode dar acesso a vários admins
  // do mesmo tenant), então o funil aqui é mais simples por natureza: o único
  // evento real e não fraudável de "indicação bem-sucedida" é a franquia
  // indicada atingir ATIVO (homologação operacional de verdade — PENDENTE é
  // só uma casca de cadastro que ninguém precisa operar pra existir).

  async garantirCodigoTenant(tenant: Tenant): Promise<string> {
    if (tenant.referralCode) return tenant.referralCode;
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const candidato = this.gerarCodigoCandidato(tenant.name);
      try {
        await this.tenantsRepo.update(tenant.id, { referralCode: candidato });
        return candidato;
      } catch (err: any) {
        if (err.code !== '23505') throw err;
      }
    }
    throw new Error('Não foi possível gerar um código de indicação único para a franquia');
  }

  private async programaAtivoFranquia(referrerTenantId: string): Promise<MarketingReferralProgram | null> {
    return this.programaRepo.findOne({ where: { tenantId: referrerTenantId, tipo: ReferralType.FRANQUIA_FRANQUIA, ativo: true }, order: { createdAt: 'DESC' } });
  }

  // Chamado por TenantsService.create() quando o wizard informa o código de
  // outra franquia. Silencioso se o código não existir/for da própria
  // franquia recém-criada — mesmo espírito de registrarIndicacao (motorista) /
  // registrarIndicacaoPassageiro: um typo no código não pode travar o
  // cadastro da franquia.
  async registrarIndicacaoFranquia(codigo: string | undefined | null, novoTenantId: string): Promise<void> {
    if (!codigo) return;
    const indicador = await this.tenantsRepo.findOne({ where: { referralCode: codigo.trim().toUpperCase() } });
    if (!indicador || indicador.id === novoTenantId) return;

    await this.tenantsRepo.update(novoTenantId, { referredByTenantId: indicador.id });
    const referral = await this.tenantReferralRepo.save(this.tenantReferralRepo.create({
      referrerTenantId: indicador.id, referredTenantId: novoTenantId, codeUsed: indicador.referralCode!, status: TenantReferralStatus.CADASTRADO,
    })).catch((err: any) => { if (err.code === '23505') return null; throw err; }); // UNIQUE referred_tenant_id — defensivo, tenant novo nunca deveria colidir
    if (!referral) return;

    void this.auditLogsService.log({
      tenantId: novoTenantId, action: 'REFERRAL_FRANQUIA_CADASTRADA', resource: 'tenant_referrals', resourceId: referral.id,
      metadata: { referrerTenantId: indicador.id, codeUsed: referral.codeUsed },
    });
  }

  // Chamado por TenantsService.activate() — best-effort, idempotente via
  // creditSettlement (referenceId=referral.id): reativar uma franquia
  // suspensa/reativada nunca credita duas vezes. Só CUPOM/BENEFICIO ficam sem
  // efeito automático (não há como emitir um cupom "pra uma franquia" — a
  // recompensa financeira é a única que este motor executa; as outras ficam
  // registradas no cadastro do programa mas exigem ação manual da Matriz,
  // igual a como CUPOM/BENEFICIO já funcionam no PromotionAction genérico).
  async avaliarIndicacaoFranquiaSeElegivel(tenantId: string): Promise<void> {
    const referral = await this.tenantReferralRepo.findOne({ where: { referredTenantId: tenantId } });
    if (!referral || referral.status === TenantReferralStatus.BONIFICADO) return;

    const programa = await this.programaAtivoFranquia(referral.referrerTenantId);
    if (!programa) return;
    if (programa.recompensaTipo !== ReferralReward.BONUS_FINANCEIRO || !(Number(programa.recompensaValor) > 0)) return;

    const tx = await this.walletsService.creditSettlement({
      ownerId: referral.referrerTenantId, ownerType: WalletOwnerType.TENANT, tenantId: referral.referrerTenantId,
      amount: Number(programa.recompensaValor), referenceId: referral.id, type: TransactionType.BONUS,
      description: 'Bonificação por indicação de franquia (Indique e Ganhe)',
    });
    if (!tx) return;

    await this.tenantReferralRepo.update(referral.id, {
      status: TenantReferralStatus.BONIFICADO, rewardType: programa.recompensaTipo, rewardAmount: programa.recompensaValor,
      walletTransactionId: tx.id, approvedAt: new Date(),
    });
    void this.auditLogsService.log({
      tenantId: referral.referrerTenantId, action: 'REFERRAL_FRANQUIA_BONIFICADA', resource: 'tenant_referrals', resourceId: referral.id,
      metadata: { referredTenantId: tenantId, rewardAmount: Number(programa.recompensaValor), walletTransactionId: tx.id },
    });

    // Uma franquia não tem um único userId dono (RH pode dar acesso a vários
    // admins do mesmo tenant) — diferente de motorista/passageiro, notifica
    // todos os administradores reais (TENANT_ADMIN/MANAGER/FRANCHISEE) do
    // tenant indicador, não um usuário arbitrário.
    const admins = await this.usersRepo.find({ where: { tenantId: referral.referrerTenantId, role: In([Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE]) } });
    for (const admin of admins) {
      void this.notificationsService.create(
        admin.id, referral.referrerTenantId, 'Bonificação de indicação liberada',
        `Sua indicação de franquia foi homologada e ${Number(programa.recompensaValor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} já está na Carteira da operação.`,
        undefined, referral.id, 'tenant_referral',
      );
    }
  }

  // Consulta de rastreabilidade — quem uma franquia já indicou e em que
  // status está cada indicação (Painel Master, auditoria/relatórios).
  async getResumoFranquia(tenantId: string) {
    const tenant = await this.tenantsRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Franquia não encontrada');
    const codigo = await this.garantirCodigoTenant(tenant);
    const indicacoes = await this.tenantReferralRepo.find({ where: { referrerTenantId: tenantId }, order: { createdAt: 'DESC' } });
    const referidosIds = indicacoes.map((r) => r.referredTenantId);
    const referidos = referidosIds.length ? await this.tenantsRepo.find({ where: { id: In(referidosIds) } }) : [];
    const porId = new Map(referidos.map((t) => [t.id, t]));

    return {
      codigo,
      totalIndicacoes: indicacoes.length,
      bonificadas: indicacoes.filter((r) => r.status === TenantReferralStatus.BONIFICADO).length,
      ganhoTotal: indicacoes.filter((r) => r.status === TenantReferralStatus.BONIFICADO).reduce((soma, r) => soma + Number(r.rewardAmount ?? 0), 0),
      indicacoes: indicacoes.map((r) => ({
        id: r.id, franquiaNome: porId.get(r.referredTenantId)?.name ?? 'Franquia', status: r.status,
        valor: r.rewardAmount, dataCadastro: r.createdAt, dataBonificacao: r.approvedAt,
      })),
    };
  }
}
