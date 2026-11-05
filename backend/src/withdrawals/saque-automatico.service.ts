import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, Not, Repository } from 'typeorm';
import { WithdrawalRequest, WithdrawalStatus } from './entities/withdrawal-request.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { WalletTransaction, TransactionStatus, TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { DriverBankAccount } from '../motoristas/entities/driver-bank-account.entity';
import { DriverDailyPayment, DiariaStatus } from '../billing-plans/entities/driver-daily-payment.entity';
import { DriverSubscription, SubscriptionStatus } from '../billing-plans/entities/driver-subscription.entity';
import { DriverDocument, DriverDocumentStatus } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { OperationalRule } from '../operational-rules/entities/operational-rule.entity';
import { PaymentRouterService, RoutingCandidate } from '../payment-providers/payment-router.service';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import {
  DestinoTransferencia, TransferResult, TransferWebhookResult, TransferenciaRecusadaError,
} from '../payment-providers/interfaces/payment-provider.interface';
import {
  canonizarTipoChavePix, mascararChavePix, mascararConta, normalizarChavePix, validarContaBancaria,
} from '../common/utils/conta-recebimento.util';

/** Destino resolvido + exibição mascarada. */
export interface DestinoResolvido {
  destino: DestinoTransferencia;
  mascarado: string;
  origem: 'PIX_PRINCIPAL' | 'CONTA_PRINCIPAL' | 'PIX_CADASTRO';
}

export interface Elegibilidade {
  apto: boolean;
  /** Mensagem para o motorista quando não apto. */
  motivo: string | null;
  saldoDisponivel: number;
  saldoBloqueado: number;
  destino: { tipo: 'PIX' | 'CONTA'; mascarado: string } | null;
  limites: { diario: number | null; semanal: number | null; mensal: number | null; quantidadeDiaria: number | null; horarioInicio: string | null; horarioFim: string | null };
}

const STATUS_QUE_CONTAM_LIMITE = [
  WithdrawalStatus.SOLICITADO, WithdrawalStatus.EM_ANALISE, WithdrawalStatus.APROVADO,
  WithdrawalStatus.PROCESSANDO, WithdrawalStatus.PAGO,
];

const arred = (v: number) => Math.round(v * 100) / 100;

/**
 * Saque automático do motorista (regra confirmada com o produto): o motorista
 * informa o valor e clica em Sacar; o sistema valida conta de recebimento,
 * saldo, regras operacionais (limites/horário/bloqueios configurados pela
 * Matriz) e envia a transferência pelo gateway configurado para SAQUE —
 * sem aprovação humana.
 *
 * Garantias:
 *  • Saldo: o valor sai do disponível para o bloqueado na mesma transação
 *    (SELECT … FOR UPDATE na carteira) que cria o saque; só é debitado de vez
 *    quando o gateway CONFIRMA (PAGO); falha confirmada devolve ao disponível.
 *  • Idempotência: chave do app por clique (índice único driver+chave);
 *    toda mudança de status é UPDATE condicional (… WHERE status=PROCESSANDO),
 *    então webhook repetido/concorrente com a conciliação aplica UMA vez; a
 *    transação SAQUE na carteira é única por saque (índice de idempotência).
 *  • Nunca simula: sem gateway real configurado o pedido é recusado antes de
 *    tocar no saldo; resposta incerta do gateway (timeout/5xx) deixa o saque
 *    em processamento para conciliação — nunca devolve nem confirma às cegas.
 */
@Injectable()
export class SaqueAutomaticoService {
  private readonly logger = new Logger(SaqueAutomaticoService.name);

  constructor(
    @InjectRepository(WithdrawalRequest) private readonly repo: Repository<WithdrawalRequest>,
    @InjectRepository(Wallet) private readonly walletRepo: Repository<Wallet>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(DriverPixKey) private readonly pixKeyRepo: Repository<DriverPixKey>,
    @InjectRepository(DriverBankAccount) private readonly bankRepo: Repository<DriverBankAccount>,
    @InjectRepository(DriverDailyPayment) private readonly diariaRepo: Repository<DriverDailyPayment>,
    @InjectRepository(DriverSubscription) private readonly assinaturaRepo: Repository<DriverSubscription>,
    @InjectRepository(DriverDocument) private readonly documentoRepo: Repository<DriverDocument>,
    @InjectRepository(DriverDocumentType) private readonly tipoDocumentoRepo: Repository<DriverDocumentType>,
    private readonly auditLogsService: AuditLogsService,
    private readonly notificationsService: NotificationsService,
    private readonly operationalRulesService: OperationalRulesService,
    private readonly paymentRouterService: PaymentRouterService,
    private readonly providerRegistry: PaymentProviderRegistry,
  ) {}

  /* ─── Conta de recebimento ────────────────────────────────────────────── */

  /**
   * Destino da transferência, em ordem: chave Pix PRINCIPAL (Formas de
   * Recebimento) → conta bancária PRINCIPAL (se não houver chave Pix) →
   * chave Pix do cadastro (colunas legadas do motorista). Lança 400 com
   * mensagem clara quando o dado existe mas não é utilizável pelo gateway.
   */
  async resolverDestino(motorista: Motorista): Promise<DestinoResolvido> {
    const pixPrincipal = await this.pixKeyRepo.findOne({ where: { driverId: motorista.id, isPrincipal: true } });
    if (pixPrincipal) {
      try {
        const n = normalizarChavePix(pixPrincipal.keyType, pixPrincipal.keyValue);
        return { destino: { tipo: 'PIX', chaveTipo: n.tipo, chave: n.valor }, mascarado: `Pix ${mascararChavePix(n.tipo, n.valor)}`, origem: 'PIX_PRINCIPAL' };
      } catch (err) {
        throw new BadRequestException(`Sua chave Pix principal não pode receber transferências: ${(err as Error).message} Atualize em Formas de Recebimento.`);
      }
    }
    const contaPrincipal = await this.bankRepo.findOne({ where: { driverId: motorista.id, isPrincipal: true } });
    if (contaPrincipal) {
      try {
        validarContaBancaria(contaPrincipal, true);
        if (contaPrincipal.accountType !== 'CORRENTE' && contaPrincipal.accountType !== 'POUPANCA') {
          throw new Error('Conta de pagamento não recebe transferência bancária — cadastre uma chave Pix.');
        }
      } catch (err) {
        throw new BadRequestException(`Sua conta bancária principal não pode receber transferências: ${(err as Error).message} Atualize em Formas de Recebimento.`);
      }
      return {
        destino: {
          tipo: 'CONTA', bankCode: contaPrincipal.bankCode!.trim(), agency: contaPrincipal.agency, account: contaPrincipal.account,
          accountDigit: contaPrincipal.accountDigit, holderName: contaPrincipal.holderName.trim(), holderCpf: contaPrincipal.holderCpf,
          accountType: contaPrincipal.accountType === 'POUPANCA' ? 'POUPANCA' : 'CORRENTE',
        },
        mascarado: `${contaPrincipal.bankName} · conta ${mascararConta(contaPrincipal.account)}`,
        origem: 'CONTA_PRINCIPAL',
      };
    }
    if (motorista.pixKey && canonizarTipoChavePix(motorista.pixKeyType)) {
      try {
        const n = normalizarChavePix(motorista.pixKeyType, motorista.pixKey);
        return { destino: { tipo: 'PIX', chaveTipo: n.tipo, chave: n.valor }, mascarado: `Pix ${mascararChavePix(n.tipo, n.valor)}`, origem: 'PIX_CADASTRO' };
      } catch (err) {
        throw new BadRequestException(`A chave Pix do seu cadastro não pode receber transferências: ${(err as Error).message} Cadastre uma chave válida em Formas de Recebimento.`);
      }
    }
    throw new BadRequestException('Você ainda não tem uma conta de recebimento válida. Cadastre uma chave Pix ou conta bancária em Formas de Recebimento para poder sacar.');
  }

  /* ─── Gateway de repasse ──────────────────────────────────────────────── */

  /** Primeiro gateway da cadeia SAQUE/TRANSFERENCIA do tenant (ou da rede) que de fato transfere para este destino. */
  private async resolverGateway(tenantId: string, destino: DestinoTransferencia): Promise<RoutingCandidate> {
    const cadeia = await this.paymentRouterService.resolveChain(tenantId, ContextoNegocio.SAQUE, MetodoPagamento.TRANSFERENCIA);
    const candidato = cadeia.find((c) => typeof c.adapter.transfer === 'function' && c.adapter.podeTransferir?.(c.credentials, destino));
    if (!candidato) {
      throw new BadRequestException('Saque automático indisponível no momento: a operação ainda não configurou um gateway de repasse. Fale com o suporte da sua franquia.');
    }
    return candidato;
  }

  private async candidatoDoSaque(saque: WithdrawalRequest): Promise<RoutingCandidate | null> {
    if (!saque.gatewayProviderId) return null;
    const provider = await this.paymentRouterService.findProviderById(saque.gatewayProviderId);
    if (!provider) return null;
    const adapter = this.providerRegistry.get(provider.fornecedor);
    if (!adapter) return null;
    return {
      tenantPaymentProvider: provider, adapter,
      credentials: {
        ambiente: provider.ambiente, publicKey: provider.publicKey, secretKey: provider.secretKey, accessToken: provider.accessToken,
        webhookSecret: provider.webhookSecret, certificado: provider.certificado, chavePix: provider.chavePix,
      },
    };
  }

  /* ─── Regras operacionais (configuradas pela Matriz) ─────────────────── */

  private inicioDoDia(agora: Date) { return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()); }

  private async assertBloqueios(motorista: Motorista, regra: OperationalRule): Promise<void> {
    if (regra.bloqueioContaSuspensa && [MotoristaSatus.SUSPENSO, MotoristaSatus.BLOQUEADO].includes(motorista.status)) {
      throw new BadRequestException('Saque indisponível: sua conta está suspensa ou bloqueada. Fale com a sua franquia.');
    }
    if (regra.bloqueioDiariaAtrasada) {
      const atrasadas = await this.diariaRepo.count({ where: { driverId: motorista.id, status: In([DiariaStatus.ATRASADA]) } });
      const pendentesVencidas = await this.diariaRepo.createQueryBuilder('d')
        .where('d.driver_id = :id', { id: motorista.id }).andWhere('d.status = :s', { s: DiariaStatus.PENDENTE })
        .andWhere('d.reference_date < CURRENT_DATE').getCount();
      if (atrasadas + pendentesVencidas > 0) throw new BadRequestException('Saque indisponível: há diária em atraso. Regularize para liberar o saque.');
    }
    if (regra.bloqueioAssinaturaVencida) {
      const vencidas = await this.assinaturaRepo.createQueryBuilder('s')
        .where('s.driver_id = :id', { id: motorista.id })
        .andWhere('(s.status = :inad OR (s.status = :ativo AND s.expires_at IS NOT NULL AND s.expires_at < NOW()))', { inad: SubscriptionStatus.INADIMPLENTE, ativo: SubscriptionStatus.ATIVO })
        .getCount();
      if (vencidas > 0) throw new BadRequestException('Saque indisponível: sua mensalidade está vencida. Regularize para liberar o saque.');
    }
    if (regra.bloqueioSemDocumento) {
      const obrigatorios = await this.tipoDocumentoRepo.find({ where: { tenantId: motorista.tenantId, obrigatorio: true, ativo: true } });
      if (obrigatorios.length) {
        const aprovados = await this.documentoRepo.createQueryBuilder('d')
          .select('DISTINCT d.tipo_documento_id', 'tipo')
          .where('d.motorista_id = :id', { id: motorista.id }).andWhere('d.status = :s', { s: DriverDocumentStatus.APROVADO })
          .getRawMany<{ tipo: string }>();
        const ok = new Set(aprovados.map((a) => a.tipo));
        if (obrigatorios.some((t) => !ok.has(t.id))) throw new BadRequestException('Saque indisponível: há documento obrigatório pendente de aprovação.');
      }
    }
  }

  private assertHorario(regra: OperationalRule, agora: Date): void {
    const { horarioInicioSaque: ini, horarioFimSaque: fim } = regra;
    if (!ini || !fim) return;
    const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
    const dentro = ini <= fim ? hhmm >= ini && hhmm <= fim : hhmm >= ini || hhmm <= fim; // janela pode cruzar a meia-noite
    if (!dentro) throw new BadRequestException(`Saques são permitidos das ${ini} às ${fim}.`);
  }

  /** Limites diário/semanal/mensal e quantidade diária — somando saques não rejeitados/falhos. Roda com a carteira travada. */
  private async assertLimites(manager: import('typeorm').EntityManager, driverId: string, valor: number, regra: OperationalRule, agora: Date): Promise<void> {
    const hoje = this.inicioDoDia(agora);
    const semana = new Date(hoje); semana.setDate(hoje.getDate() - ((agora.getDay() + 6) % 7));
    const mes = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const somar = async (desde: Date) => {
      const r = await manager.getRepository(WithdrawalRequest).createQueryBuilder('w')
        .select('COALESCE(SUM(w.amount),0)', 'total').addSelect('COUNT(*)', 'qtd')
        .where('w.driver_id = :driverId', { driverId }).andWhere('w.status IN (:...st)', { st: STATUS_QUE_CONTAM_LIMITE })
        .andWhere('w.created_at >= :desde', { desde }).getRawOne<{ total: string; qtd: string }>();
      return { total: Number(r?.total ?? 0), qtd: Number(r?.qtd ?? 0) };
    };
    const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    if (regra.limiteDiario != null || regra.quantidadeMaximaSaques != null) {
      const d = await somar(hoje);
      if (regra.quantidadeMaximaSaques != null && d.qtd + 1 > regra.quantidadeMaximaSaques) {
        throw new BadRequestException(`Limite de ${regra.quantidadeMaximaSaques} saque(s) por dia atingido.`);
      }
      if (regra.limiteDiario != null && arred(d.total + valor) > Number(regra.limiteDiario)) {
        throw new BadRequestException(`Limite diário de saque é ${fmt(Number(regra.limiteDiario))} — você ainda pode sacar ${fmt(Math.max(0, Number(regra.limiteDiario) - d.total))} hoje.`);
      }
    }
    if (regra.limiteSemanal != null) {
      const s = await somar(semana);
      if (arred(s.total + valor) > Number(regra.limiteSemanal)) {
        throw new BadRequestException(`Limite semanal de saque é ${fmt(Number(regra.limiteSemanal))} — disponível nesta semana: ${fmt(Math.max(0, Number(regra.limiteSemanal) - s.total))}.`);
      }
    }
    if (regra.limiteMensal != null) {
      const m = await somar(mes);
      if (arred(m.total + valor) > Number(regra.limiteMensal)) {
        throw new BadRequestException(`Limite mensal de saque é ${fmt(Number(regra.limiteMensal))} — disponível neste mês: ${fmt(Math.max(0, Number(regra.limiteMensal) - m.total))}.`);
      }
    }
  }

  /* ─── Elegibilidade (tela do app, antes de digitar o valor) ───────────── */

  async elegibilidadeComoMotorista(userId: string): Promise<Elegibilidade> {
    const motorista = await this.motoristaPeloUsuario(userId);
    const wallet = await this.walletRepo.findOne({ where: { ownerId: motorista.id } });
    const regra = await this.operationalRulesService.resolve(motorista.tenantId, null, null);
    const base: Elegibilidade = {
      apto: false, motivo: null,
      saldoDisponivel: Number(wallet?.balance ?? 0), saldoBloqueado: Number(wallet?.balanceBlocked ?? 0), destino: null,
      limites: {
        diario: regra.limiteDiario != null ? Number(regra.limiteDiario) : null, semanal: regra.limiteSemanal != null ? Number(regra.limiteSemanal) : null,
        mensal: regra.limiteMensal != null ? Number(regra.limiteMensal) : null, quantidadeDiaria: regra.quantidadeMaximaSaques ?? null,
        horarioInicio: regra.horarioInicioSaque, horarioFim: regra.horarioFimSaque,
      },
    };
    try {
      const d = await this.resolverDestino(motorista);
      base.destino = { tipo: d.destino.tipo, mascarado: d.mascarado };
      await this.resolverGateway(motorista.tenantId, d.destino);
      await this.assertBloqueios(motorista, regra);
      this.assertHorario(regra, new Date());
      if (base.saldoDisponivel < 0) {
        base.motivo = 'Seu saldo está negativo por comissões de corridas pagas em dinheiro. Ele é abatido automaticamente pelos próximos repasses.';
      } else if (base.saldoDisponivel <= 0) {
        base.motivo = 'Você não tem saldo disponível para saque.';
      } else {
        base.apto = true;
      }
    } catch (err) {
      base.motivo = (err as Error).message;
    }
    return base;
  }

  /* ─── Solicitação (clique em "Sacar") ─────────────────────────────────── */

  async solicitarComoMotorista(userId: string, valorBruto: number, idempotencyKey?: string): Promise<WithdrawalRequest> {
    const motorista = await this.motoristaPeloUsuario(userId);
    const valor = arred(Number(valorBruto));
    if (!(valor > 0) || Math.abs(valor - Number(valorBruto)) > 1e-9) {
      throw new BadRequestException('Informe um valor positivo, com no máximo 2 casas decimais.');
    }
    const chave = idempotencyKey?.trim() || null;
    if (chave && (chave.length > 80 || !/^[\w-]+$/.test(chave))) throw new BadRequestException('Chave de idempotência inválida.');

    // Clique repetido (rede instável, duplo toque): devolve o MESMO saque.
    if (chave) {
      const existente = await this.repo.findOne({ where: { driverId: motorista.id, idempotencyKey: chave } });
      if (existente) return existente;
    }

    const regra = await this.operationalRulesService.resolve(motorista.tenantId, null, null);
    const destino = await this.resolverDestino(motorista);
    const candidato = await this.resolverGateway(motorista.tenantId, destino.destino);
    await this.assertBloqueios(motorista, regra);
    const agora = new Date();
    this.assertHorario(regra, agora);

    let saque: WithdrawalRequest;
    try {
      saque = await this.repo.manager.transaction(async (manager) => {
        const walletRepo = manager.getRepository(Wallet);
        const wRepo = manager.getRepository(WithdrawalRequest);
        // Lock da carteira serializa saques concorrentes do mesmo motorista
        // (saldo + limites lidos e gravados atomicamente).
        const wallet = await walletRepo.findOne({ where: { ownerId: motorista.id }, lock: { mode: 'pessimistic_write' } });
        if (!wallet) throw new BadRequestException('Você ainda não tem saldo para sacar.');
        if (wallet.tenantId !== motorista.tenantId) throw new ForbiddenException('Carteira não pertence a esta operação');
        const saldo = Number(wallet.balance);
        if (saldo < 0) throw new BadRequestException('Seu saldo está negativo por comissões de corridas pagas em dinheiro — não é possível sacar até ele ser abatido pelos próximos repasses.');
        if (valor > saldo) {
          throw new BadRequestException(`Saldo insuficiente: disponível ${saldo.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`);
        }
        await this.assertLimites(manager, motorista.id, valor, regra, agora);

        await walletRepo.update(wallet.id, {
          balance: arred(saldo - valor),
          balanceBlocked: arred(Number(wallet.balanceBlocked) + valor),
        });
        return wRepo.save(wRepo.create({
          tenantId: motorista.tenantId, driverId: motorista.id, walletId: wallet.id, amount: valor,
          pixKey: destino.destino.tipo === 'PIX' ? destino.destino.chave : null,
          pixKeyDivergente: false,
          status: WithdrawalStatus.PROCESSANDO,
          processadoEm: agora,
          automatico: true,
          gatewayProviderId: candidato.tenantPaymentProvider.id,
          idempotencyKey: chave,
          destinoTipo: destino.destino.tipo,
          destinoMascarado: destino.mascarado.slice(0, 80),
        }));
      });
    } catch (err: any) {
      // Corrida entre dois cliques com a MESMA chave: o índice único decide; devolve o vencedor.
      if (err?.code === '23505' && chave) {
        const vencedor = await this.repo.findOne({ where: { driverId: motorista.id, idempotencyKey: chave } });
        if (vencedor) return vencedor;
      }
      throw err;
    }

    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'WITHDRAWAL_AUTOMATICO_SOLICITADO', resource: 'withdrawal_requests', resourceId: saque.id,
      metadata: { amount: valor, driverId: motorista.id, destino: destino.mascarado, origemDestino: destino.origem, gatewayProviderId: candidato.tenantPaymentProvider.id, gateway: candidato.adapter.code },
    });

    await this.executarTransferencia(saque, destino.destino, candidato);
    return (await this.repo.findOne({ where: { id: saque.id } }))!;
  }

  /** Envia ao gateway e aplica a resposta. Nunca lança — o resultado fica no próprio saque. */
  private async executarTransferencia(saque: WithdrawalRequest, destino: DestinoTransferencia, candidato: RoutingCandidate): Promise<void> {
    let resultado: TransferResult;
    try {
      resultado = await candidato.adapter.transfer!(candidato.credentials, {
        externalReference: saque.id, value: Number(saque.amount),
        description: `Saque TechDriver ${saque.id.slice(0, 8)}`, destino,
      });
    } catch (err) {
      if (err instanceof TransferenciaRecusadaError) {
        await this.aplicarFalha(saque.id, err.message, 'RECUSADO');
        return;
      }
      // Resultado INCERTO (timeout/5xx/rede): a transferência pode ter sido criada.
      // Não devolve nem confirma — fica em processamento para conciliação.
      await this.repo.update({ id: saque.id, status: WithdrawalStatus.PROCESSANDO }, {
        gatewayStatus: 'INDETERMINADO',
        motivoFalha: `Sem confirmação do gateway (${(err as Error).message.slice(0, 200)}) — em conciliação.`,
      });
      void this.auditLogsService.log({
        tenantId: saque.tenantId, action: 'WITHDRAWAL_AUTOMATICO_INDETERMINADO', resource: 'withdrawal_requests', resourceId: saque.id,
        metadata: { erro: (err as Error).message.slice(0, 500) },
      });
      this.logger.warn(`Saque ${saque.id}: resposta incerta do gateway ${candidato.adapter.code} — mantido em PROCESSANDO para conciliação: ${(err as Error).message}`);
      return;
    }
    await this.aplicarResultado(saque.id, resultado);
  }

  /* ─── Aplicação de resultado (gateway síncrono, webhook, conciliação) ── */

  async aplicarResultado(saqueId: string, r: TransferResult): Promise<void> {
    // Grava o id/estado do gateway enquanto o saque ainda está em processamento.
    await this.repo.update({ id: saqueId, status: WithdrawalStatus.PROCESSANDO }, {
      externalId: r.externalId, gatewayStatus: r.gatewayStatus.slice(0, 40),
      ...(r.comprovanteUrl ? { comprovanteUrl: r.comprovanteUrl } : {}),
    });
    if (r.status === 'CONCLUIDA') await this.aplicarConclusao(saqueId, r);
    else if (r.status === 'FALHOU') await this.aplicarFalha(saqueId, r.motivoFalha || `Transferência não realizada pelo gateway (${r.gatewayStatus}).`, r.gatewayStatus);
  }

  /** PROCESSANDO → PAGO: debita de vez o valor bloqueado e lança SAQUE no extrato. Idempotente. */
  private async aplicarConclusao(saqueId: string, r: TransferResult): Promise<void> {
    const aplicado = await this.repo.manager.transaction(async (manager) => {
      const wRepo = manager.getRepository(WithdrawalRequest);
      const claim = await wRepo.update({ id: saqueId, status: WithdrawalStatus.PROCESSANDO }, {
        status: WithdrawalStatus.PAGO, pagoEm: new Date(), gatewayStatus: r.gatewayStatus.slice(0, 40), motivoFalha: null,
        ...(r.comprovanteUrl ? { comprovanteUrl: r.comprovanteUrl } : {}),
      });
      if (!claim.affected) return null; // já aplicado por outro caminho (webhook × conciliação × resposta síncrona)
      const saque = (await wRepo.findOne({ where: { id: saqueId } }))!;
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);
      const wallet = await walletRepo.findOne({ where: { id: saque.walletId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira do saque não encontrada');
      await walletRepo.update(wallet.id, { balanceBlocked: arred(Number(wallet.balanceBlocked) - Number(saque.amount)) });
      await txRepo.save(txRepo.create({
        walletId: wallet.id, tenantId: saque.tenantId, type: TransactionType.SAQUE, amount: saque.amount,
        balanceAfter: Number(wallet.balance), status: TransactionStatus.CONCLUIDO, referenceId: saque.id,
        referenceType: 'SAQUE_AUTOMATICO', description: `Saque para ${saque.destinoMascarado ?? 'conta cadastrada'}`,
      }));
      return saque;
    });
    if (!aplicado) return;
    void this.auditLogsService.log({
      tenantId: aplicado.tenantId, action: 'WITHDRAWAL_AUTOMATICO_PAGO', resource: 'withdrawal_requests', resourceId: saqueId,
      metadata: { amount: Number(aplicado.amount), externalId: r.externalId, gatewayStatus: r.gatewayStatus },
    });
    void this.notificar(aplicado, 'Saque concluído', `${Number(aplicado.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} enviados para ${aplicado.destinoMascarado ?? 'sua conta'}.`);
  }

  /** PROCESSANDO → FALHOU: devolve o valor bloqueado ao saldo disponível. Idempotente. */
  async aplicarFalha(saqueId: string, motivo: string, gatewayStatus: string): Promise<void> {
    const aplicado = await this.repo.manager.transaction(async (manager) => {
      const wRepo = manager.getRepository(WithdrawalRequest);
      const claim = await wRepo.update({ id: saqueId, status: WithdrawalStatus.PROCESSANDO, automatico: true }, {
        status: WithdrawalStatus.FALHOU, falhouEm: new Date(), motivoFalha: motivo.slice(0, 1000), gatewayStatus: gatewayStatus.slice(0, 40),
      });
      if (!claim.affected) return null;
      const saque = (await wRepo.findOne({ where: { id: saqueId } }))!;
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({ where: { id: saque.walletId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira do saque não encontrada');
      await walletRepo.update(wallet.id, {
        balance: arred(Number(wallet.balance) + Number(saque.amount)),
        balanceBlocked: arred(Number(wallet.balanceBlocked) - Number(saque.amount)),
      });
      return saque;
    });
    if (!aplicado) return;
    void this.auditLogsService.log({
      tenantId: aplicado.tenantId, action: 'WITHDRAWAL_AUTOMATICO_FALHOU', resource: 'withdrawal_requests', resourceId: saqueId,
      metadata: { amount: Number(aplicado.amount), motivo, gatewayStatus },
    });
    void this.notificar(aplicado, 'Saque não realizado', `O saque de ${Number(aplicado.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} não foi concluído e o valor voltou para o seu saldo. Motivo: ${motivo.slice(0, 160)}`);
  }

  /**
   * Webhook de transferência. `providerId` = gateway que assinou o webhook
   * (rota por gateway) — só atualiza saques EXECUTADOS por ele (um gateway de
   * uma franquia nunca confirma saque de outra). null = webhook global Asaas
   * (token da Matriz) → só saques executados por um gateway Asaas.
   */
  async processarWebhook(providerId: string | null, fornecedor: string, r: TransferWebhookResult): Promise<boolean> {
    const idDoSaque = this.idDoSaquePorReferencia(r.externalReference) ?? this.idDoSaquePorReferencia(r.externalId);
    const saque = (r.externalId ? await this.repo.findOne({ where: { externalId: r.externalId, automatico: true } }) : null)
      ?? (idDoSaque ? await this.repo.findOne({ where: { id: idDoSaque, automatico: true } }) : null);
    if (!saque) return false;
    if (providerId) {
      if (saque.gatewayProviderId !== providerId) {
        this.logger.warn(`Webhook de transferência do gateway ${providerId} tentou atualizar saque ${saque.id} executado por outro gateway (${saque.gatewayProviderId}) — rejeitado.`);
        return false;
      }
    } else {
      const provider = saque.gatewayProviderId ? await this.paymentRouterService.findProviderById(saque.gatewayProviderId) : null;
      if (!provider || provider.fornecedor !== fornecedor) return false;
    }
    if (saque.externalId && r.externalId && saque.externalId !== r.externalId) {
      this.logger.warn(`Webhook de transferência ${r.externalId} não corresponde ao saque ${saque.id} (${saque.externalId}) — ignorado.`);
      return false;
    }
    if (saque.status !== WithdrawalStatus.PROCESSANDO) return true; // já terminal: reentrega idempotente
    await this.aplicarResultado(saque.id, r);
    return true;
  }

  /** externalReference = id do saque (uuid) ou idEnvio Efí (uuid sem hífens). */
  private idDoSaquePorReferencia(ref: string | null | undefined): string | null {
    if (!ref) return null;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) return ref.toLowerCase();
    if (/^[0-9a-f]{32}$/i.test(ref)) {
      const h = ref.toLowerCase();
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }
    return null;
  }

  /**
   * Conciliação periódica: saques automáticos em processamento com id no
   * gateway são consultados (fallback do webhook). Sem id externo (resposta
   * incerta antes do gateway devolver o id) ficam visíveis para a operação
   * (gatewayStatus=INDETERMINADO) — nunca resolvidos às cegas.
   */
  async conciliarPendentes(lote = 30): Promise<{ consultados: number; resolvidos: number }> {
    const limite = new Date(Date.now() - 60_000);
    const pendentes = await this.repo.find({
      where: [
        { status: WithdrawalStatus.PROCESSANDO, automatico: true, externalId: Not(IsNull()), ultimaConciliacaoEm: IsNull(), createdAt: LessThan(limite) },
        { status: WithdrawalStatus.PROCESSANDO, automatico: true, externalId: Not(IsNull()), ultimaConciliacaoEm: LessThan(new Date(Date.now() - 120_000)) },
      ],
      order: { createdAt: 'ASC' }, take: lote,
    });
    let resolvidos = 0;
    for (const saque of pendentes) {
      await this.repo.update(saque.id, { ultimaConciliacaoEm: new Date(), tentativasConciliacao: saque.tentativasConciliacao + 1 });
      try {
        const candidato = await this.candidatoDoSaque(saque);
        if (!candidato?.adapter.getTransfer) continue;
        const r = await candidato.adapter.getTransfer(candidato.credentials, saque.externalId!);
        await this.aplicarResultado(saque.id, r);
        if (r.status !== 'PENDENTE') resolvidos++;
      } catch (err) {
        this.logger.warn(`Conciliação do saque ${saque.id} falhou (tentativa ${saque.tentativasConciliacao + 1}): ${(err as Error).message}`);
      }
    }
    return { consultados: pendentes.length, resolvidos };
  }

  /* ─── util ─────────────────────────────────────────────────────────────── */

  private async motoristaPeloUsuario(userId: string): Promise<Motorista> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return motorista;
  }

  private async notificar(saque: WithdrawalRequest, titulo: string, corpo: string): Promise<void> {
    try {
      const motorista = await this.motoristaRepo.findOne({ where: { id: saque.driverId } });
      if (motorista?.userId) await this.notificationsService.notifyWithPush(motorista.userId, saque.tenantId, titulo, corpo, saque.id, 'withdrawal'); // PUSH-07
    } catch (err) {
      this.logger.warn(`Notificação do saque ${saque.id} falhou: ${(err as Error).message}`);
    }
  }
}
