import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, EntityManager } from 'typeorm';
import { Wallet, WalletOwnerType } from './entities/wallet.entity';
import { WalletTransaction, TransactionType, TransactionStatus } from './entities/wallet-transaction.entity';
import { WalletTopup, WalletTopupStatus } from './entities/wallet-topup.entity';
import { AdjustBalanceDto } from './dto/adjust-balance.dto';
import { BlockBalanceDto } from './dto/block-balance.dto';
import { ReleaseBalanceDto } from './dto/release-balance.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { MfaService } from '../auth/mfa.service';
import { assertMfaStepUp } from '../common/utils/mfa-step-up.util';
import { PaymentRouterService, RoutingCandidate } from '../payment-providers/payment-router.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import { CreateChargeParams } from '../payment-providers/interfaces/payment-provider.interface';
import { NotificationsService } from '../notifications/notifications.service';

export interface RequestingUser {
  tenantId?: string;
  role: Role;
  sub?: string;
}

// Gate 6.0 — discriminadores de origem em wallet_transactions.reference_type
// para lançamentos de mesmo `type` mas natureza contábil distinta.
export const ROYALTY_RIDE_SPLIT = 'ROYALTY_RIDE_SPLIT';
export const ROYALTY_MONTHLY = 'ROYALTY_MONTHLY';
// Comissão devida pelo motorista numa corrida paga em dinheiro (débito na carteira dele).
export const COMISSAO_CORRIDA_DINHEIRO = 'COMISSAO_CORRIDA_DINHEIRO';
// P1-09 / RN-068 — efeito financeiro de contestação de valor procedente.
export const CONTESTACAO_CORRIDA = 'CONTESTACAO_CORRIDA';
// RN-067 — gorjeta (débito no passageiro, crédito de 100% no motorista).
export const GORJETA_CORRIDA = 'GORJETA_CORRIDA';

// Filtros do extrato da Carteira (BR-WALLET-011) — mesmo padrão de
// MinhasFiltros em corridas.service.ts.
export interface ExtratoFiltros {
  periodo?: 'hoje' | 'semana' | 'mes';
  dataInicial?: string;
  dataFinal?: string;
  type?: TransactionType;
}

@Injectable()
export class WalletsService {
  constructor(
    @InjectRepository(Wallet)            private readonly walletRepo:    Repository<Wallet>,
    @InjectRepository(WalletTransaction) private readonly txRepo:        Repository<WalletTransaction>,
    @InjectRepository(WalletTopup)       private readonly topupRepo:     Repository<WalletTopup>,
    @InjectRepository(Motorista)         private readonly motoristasRepo: Repository<Motorista>,
    @InjectRepository(DriverPixKey)      private readonly pixKeyRepo: Repository<DriverPixKey>,
    @InjectRepository(Passageiro)        private readonly passageirosRepo: Repository<Passageiro>,
    private readonly emailService: EmailService,
    private readonly auditLogsService: AuditLogsService,
    private readonly mfaService: MfaService,
    private readonly paymentRouterService: PaymentRouterService,
    private readonly asaasAdapter: AsaasAdapter,
    private readonly notificationsService: NotificationsService,
  ) {}

  async findOrCreateWallet(ownerId: string, ownerType: WalletOwnerType, tenantId: string): Promise<Wallet> {
    let wallet = await this.walletRepo.findOne({ where: { ownerId } });
    if (!wallet) {
      wallet = this.walletRepo.create({ ownerId, ownerType, tenantId, balance: 0, balanceBlocked: 0 });
      wallet = await this.walletRepo.save(wallet);
    }
    return wallet;
  }

  private assertTenantAccess(wallet: Wallet, requester: RequestingUser): void {
    if (MASTER_ROLES.includes(requester.role)) return;
    if (wallet.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a carteira de outro tenant');
    }
  }

  /** TD-M03: fail-CLOSED — franquia sem tenant vinculado → 403 (extratos financeiros). */
  private scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
    return resolveTenantScope(requester, tenantId, { adminRoles: MASTER_ROLES });
  }

  async getBalance(ownerId: string, requester: RequestingUser): Promise<Wallet> {
    const wallet = await this.walletRepo.findOne({ where: { ownerId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    this.assertTenantAccess(wallet, requester);
    return wallet;
  }

  private periodRanges(now = new Date()): { hoje: Date; semana: Date; mes: Date } {
    const hoje = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diaSemanaISO = now.getDay() === 0 ? 7 : now.getDay();
    const semana = new Date(hoje);
    semana.setDate(hoje.getDate() - (diaSemanaISO - 1));
    const mes = new Date(now.getFullYear(), now.getMonth(), 1);
    return { hoje, semana, mes };
  }

  private applyExtratoFiltros(q: SelectQueryBuilder<WalletTransaction>, filtros: ExtratoFiltros): void {
    if (filtros.type) q.andWhere('tx.type = :type', { type: filtros.type });
    if (filtros.dataInicial) q.andWhere('tx.created_at >= :desde', { desde: new Date(filtros.dataInicial) });
    if (filtros.dataFinal) q.andWhere('tx.created_at <= :ate', { ate: new Date(filtros.dataFinal) });
    if (!filtros.dataInicial && !filtros.dataFinal && filtros.periodo) {
      const ranges = this.periodRanges();
      q.andWhere('tx.created_at >= :desde', { desde: ranges[filtros.periodo] });
    }
  }

  async getTransactions(walletId: string, requester: RequestingUser, page = 1, limit = 20, filtros: ExtratoFiltros = {}) {
    const wallet = await this.walletRepo.findOne({ where: { id: walletId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    this.assertTenantAccess(wallet, requester);
    const q = this.txRepo.createQueryBuilder('tx')
      .where('tx.wallet_id = :walletId', { walletId })
      .orderBy('tx.created_at', 'DESC');
    this.applyExtratoFiltros(q, filtros);
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Extrato financeiro em rede (multi-tenant) — usado pelo módulo Financeiro para
  // Repasses / Extrato / Fluxo de Caixa, que precisam ver transações de toda a
  // franquia (ou de toda a rede), não apenas de UMA carteira específica.
  // Requester não-master é sempre restrito ao próprio tenant (RN de isolamento multi-tenant).
  async listTransactionsByTenant(requester: RequestingUser, tenantId?: string, type?: TransactionType, page = 1, limit = 20) {
    const scopedTenantId = this.scopedTenantId(requester, tenantId);
    const q = this.txRepo.createQueryBuilder('tx').orderBy('tx.created_at', 'DESC');
    if (scopedTenantId) q.andWhere('tx.tenant_id = :tenantId', { tenantId: scopedTenantId });
    if (type) q.andWhere('tx.type = :type', { type });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async getStats(requester: RequestingUser, tenantId?: string) {
    const scopedTenantId = this.scopedTenantId(requester, tenantId);
    const q = this.txRepo.createQueryBuilder('tx')
      .select('tx.type', 'type')
      .addSelect('SUM(tx.amount)', 'total')
      .addSelect('COUNT(*)', 'count')
      .where('tx.status = :status', { status: TransactionStatus.CONCLUIDO });
    if (scopedTenantId) q.andWhere('tx.tenant_id = :tenantId', { tenantId: scopedTenantId });
    q.groupBy('tx.type');
    const rows: { type: TransactionType; total: string; count: string }[] = await q.getRawMany();

    const porTipo: Record<string, number> = {};
    let entradas = 0;
    let saidas = 0;
    for (const row of rows) {
      const valor = Number(row.total) || 0;
      porTipo[row.type] = valor;
      if (row.type === TransactionType.CREDITO || row.type === TransactionType.COMISSAO) entradas += valor;
      if (row.type === TransactionType.DEBITO || row.type === TransactionType.SAQUE || row.type === TransactionType.ROYALTY || row.type === TransactionType.ESTORNO) saidas += valor;
    }
    return { entradas, saidas, saldoLiquido: entradas - saidas, porTipo };
  }

  async credit(walletId: string, tenantId: string, amount: number, referenceId: string, description: string): Promise<WalletTransaction> {
    const wallet = await this.walletRepo.findOne({ where: { id: walletId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    const novoSaldo = Number(wallet.balance) + amount;
    await this.walletRepo.update(walletId, { balance: novoSaldo });
    const tx = this.txRepo.create({ walletId, tenantId, type: TransactionType.CREDITO, amount, balanceAfter: novoSaldo, status: TransactionStatus.CONCLUIDO, referenceId, description });
    return this.txRepo.save(tx);
  }

  // ─── Financial Settlement Engine ────────────────────────────────────────
  // Crédito automático de carteira por pagamento aprovado (Payment → Wallet).
  // Antes desta implementação nada no sistema chamava WalletsService.credit()
  // a partir de um pagamento real — Saques/Repasses nunca tinham saldo de
  // verdade pra movimentar. Idempotência garantida em duas camadas: (1) checa
  // no service se já existe uma WalletTransaction com este referenceId+type
  // pra esta carteira antes de criar outra — protege o caminho normal de
  // reentrega de webhook; (2) índice único parcial em wallet_transactions
  // (wallet_id, reference_id, type) WHERE reference_id IS NOT NULL — protege
  // contra a corrida de duas requisições concorrentes tentando liquidar o
  // mesmo pagamento ao mesmo tempo (nenhuma das duas camadas sozinha é
  // suficiente: a checagem em código tem uma janela de corrida; o índice
  // sozinho não devolveria a transação já existente, só rejeitaria a segunda
  // tentativa com erro). Tudo dentro de uma única transação de banco —
  // atualização de saldo e criação da transação nunca ficam dessincronizadas.
  // Checagem prévia pra chamadores que têm um efeito colateral NÃO-idempotente
  // pendurado depois do crédito (ex.: MarketingService.aplicarCashbackSeElegivel
  // incrementando contadores agregados da campanha) — creditSettlement sozinho
  // não distingue "criei agora" de "já existia" no valor de retorno, então sem
  // isto esse efeito colateral duplicaria a cada reprocessamento da mesma
  // referência.
  async jaLiquidado(ownerId: string, referenceId: string, type: TransactionType): Promise<boolean> {
    const wallet = await this.walletRepo.findOne({ where: { ownerId } });
    if (!wallet) return false;
    const existente = await this.txRepo.findOne({ where: { walletId: wallet.id, referenceId, type } });
    return !!existente;
  }

  // Certificação de produção (Financeiro, 3ª passada — achado crítico
  // confirmado ao vivo contra um Postgres real, não só por raciocínio): o
  // padrão "catch (err.code === 23505) { devolve o vencedor }" usado abaixo
  // (creditSettlement/debitSettlement/registrarRoyalty/reverseSettlement)
  // parecia suficiente e passava na suíte de testes (mocks não simulam o
  // Postgres real) — mas um INSERT que viola um índice único deixa a
  // transação Postgres INTEIRA em estado "aborted" até um ROLLBACK; qualquer
  // query depois, INCLUSIVE a busca pelo "vencedor" da corrida, também falha
  // com "current transaction is aborted, commands ignored until end of
  // transaction block" (25P02) em vez de devolver o resultado idempotente
  // documentado. Provado com duas sessões `psql` reais concorrentes: a
  // segunda sessão, ao tentar reconsultar após o erro de chave duplicada,
  // recebeu exatamente esse erro. SAVEPOINT delimita só o trecho que precisa
  // ser desfeito (mutação de saldo + INSERT) sem perder o resto da transação
  // — sem isto, uma corrida genuína (dois créditos/débitos/royalties
  // concorrentes pra mesma referência) vira um 500 não tratado no lugar de um
  // no-op idempotente.
  private async withSettlementSavepoint<T>(
    manager: EntityManager,
    attempt: () => Promise<T>,
    onConflict: () => Promise<T | null>,
  ): Promise<T> {
    await manager.query('SAVEPOINT wallet_settlement');
    try {
      const result = await attempt();
      await manager.query('RELEASE SAVEPOINT wallet_settlement');
      return result;
    } catch (err: any) {
      if (err.code === '23505') {
        await manager.query('ROLLBACK TO SAVEPOINT wallet_settlement');
        const winner = await onConflict();
        if (winner) return winner;
      }
      throw err;
    }
  }

  // Lock pessimista na carteira ANTES de ler/mutar o saldo — mesmo padrão já
  // usado em debitSettlement/ajustarSaldo/bloquearSaldo/liberarSaldo/
  // bloquearSaldoInterno/liberarSaldoInterno, agora também em
  // creditSettlement/registrarRoyalty (que antes liam sem lock nenhum). Sem o
  // lock, duas liquidações concorrentes pra MESMA carteira (referências
  // diferentes — ex.: comissão de duas corridas finalizando no mesmo
  // instante) liam o mesmo `wallet.balance` obsoleto antes de qualquer uma
  // commitar: o saldo real da carteira ficava certo (increment/decrement são
  // atômicos no Postgres), mas o `balanceAfter` gravado no razão de UMA das
  // duas transações ficava incorreto — quebra de auditabilidade financeira,
  // não de saldo. Com o lock, a segunda requisição bloqueia até a primeira
  // commitar e só então lê o saldo já atualizado.
  private async findOrCreateWalletLocked(
    manager: EntityManager,
    walletRepo: Repository<Wallet>,
    ownerId: string,
    ownerType: WalletOwnerType,
    tenantId: string,
  ): Promise<Wallet> {
    const existing = await walletRepo.findOne({ where: { ownerId }, lock: { mode: 'pessimistic_write' } });
    if (existing) return existing;
    return this.withSettlementSavepoint(
      manager,
      () => walletRepo.save(walletRepo.create({ ownerId, ownerType, tenantId, balance: 0, balanceBlocked: 0 })),
      () => walletRepo.findOne({ where: { ownerId }, lock: { mode: 'pessimistic_write' } }),
    );
  }

  async creditSettlement(params: {
    ownerId: string;
    ownerType: WalletOwnerType;
    tenantId: string;
    amount: number;
    referenceId: string;
    description: string;
    type?: TransactionType;
  }): Promise<WalletTransaction | null> {
    const amount = Number(params.amount);
    if (!(amount > 0)) return null;
    const type = params.type ?? TransactionType.COMISSAO;

    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await this.findOrCreateWalletLocked(manager, walletRepo, params.ownerId, params.ownerType, params.tenantId);
      const walletId = wallet.id;

      const already = await txRepo.findOne({ where: { walletId, referenceId: params.referenceId, type } });
      if (already) return already; // idempotente: este pagamento já liquidou esta carteira

      return this.withSettlementSavepoint(
        manager,
        async () => {
          await walletRepo.increment({ id: walletId }, 'balance', amount);
          const balanceAfter = Number(wallet.balance) + amount;
          return txRepo.save(
            txRepo.create({
              walletId,
              tenantId: params.tenantId,
              type,
              amount,
              balanceAfter,
              status: TransactionStatus.CONCLUIDO,
              referenceId: params.referenceId,
              description: params.description,
            }),
          );
        },
        () => txRepo.findOne({ where: { walletId, referenceId: params.referenceId, type } }),
      );
    });
  }

  // Débito genérico de carteira por consumo real (ex.: corrida paga com
  // saldo da Carteira — Corrida.PagamentoMetodo.CARTEIRA_DIGITAL). Mesmo
  // padrão de lock pessimista + idempotência por referenceId do
  // creditSettlement acima, na direção oposta: nunca deixa o saldo negativo
  // (BadRequestException se insuficiente — quem chama decide se bloqueia a
  // corrida ou cai pra outra forma de pagamento).
  async debitSettlement(params: {
    ownerId: string;
    tenantId: string;
    amount: number;
    referenceId: string;
    description: string;
    type?: TransactionType;
  }): Promise<WalletTransaction> {
    const amount = Number(params.amount);
    if (!(amount > 0)) throw new BadRequestException('Valor de débito inválido');
    const type = params.type ?? TransactionType.DEBITO;

    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await walletRepo.findOne({ where: { ownerId: params.ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira não encontrada');
      // C-03 (hardening): a carteira debitada precisa ser do mesmo tenant da
      // liquidação — defesa em profundidade contra ownerId de outro tenant.
      if (wallet.tenantId !== params.tenantId) {
        throw new ForbiddenException('Carteira não pertence a esta operação');
      }

      const already = await txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.referenceId, type } });
      if (already) return already; // idempotente: já debitado por este referenceId

      if (Number(wallet.balance) < amount) throw new BadRequestException('Saldo insuficiente na carteira');

      return this.withSettlementSavepoint(
        manager,
        async () => {
          await walletRepo.decrement({ id: wallet.id }, 'balance', amount);
          const balanceAfter = Number(wallet.balance) - amount;
          return txRepo.save(
            txRepo.create({
              walletId: wallet.id, tenantId: params.tenantId, type, amount, balanceAfter,
              status: TransactionStatus.CONCLUIDO, referenceId: params.referenceId, description: params.description,
            }),
          );
        },
        () => txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.referenceId, type } }),
      );
    });
  }

  // Corrida paga em DINHEIRO (regra de negócio confirmada com o produto): o
  // motorista recebeu o valor inteiro em mãos, então a carteira dele NÃO é
  // creditada pelo repasse — e a comissão devida à franquia (Porcentagem/
  // Híbrido, ou a fatia da franquia em serviços personalizados) é DEBITADA da
  // carteira. Diferente de debitSettlement: o saldo PODE ficar negativo — é
  // dívida real do motorista, abatida automaticamente pelos próximos repasses
  // (o saldo é um número só) e que bloqueia saques enquanto negativo
  // (WithdrawalsService exige saldo ≥ valor). Idempotente por corrida:
  // (wallet, referenceId=corrida.id, type=DEBITO) é único no índice parcial —
  // reprocessar a liquidação (outbox/retry) nunca debita duas vezes.
  async debitarComissaoCorridaDinheiro(params: {
    motoristaId: string;
    tenantId: string;
    amount: number;
    corridaId: string;
  }): Promise<WalletTransaction | null> {
    const amount = +Number(params.amount).toFixed(2);
    if (!(amount > 0)) return null;
    const type = TransactionType.DEBITO;

    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await this.findOrCreateWalletLocked(manager, walletRepo, params.motoristaId, WalletOwnerType.DRIVER, params.tenantId);
      if (wallet.tenantId !== params.tenantId) {
        throw new ForbiddenException('Carteira não pertence a esta operação');
      }

      const already = await txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.corridaId, type } });
      if (already) return already;

      return this.withSettlementSavepoint(
        manager,
        async () => {
          await walletRepo.decrement({ id: wallet.id }, 'balance', amount);
          const balanceAfter = +(Number(wallet.balance) - amount).toFixed(2);
          return txRepo.save(txRepo.create({
            walletId: wallet.id, tenantId: params.tenantId, type, amount, balanceAfter,
            status: TransactionStatus.CONCLUIDO, referenceId: params.corridaId,
            referenceType: COMISSAO_CORRIDA_DINHEIRO,
            description: `Comissão da corrida ${params.corridaId} (paga em dinheiro)`,
          }));
        },
        () => txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.corridaId, type } }),
      );
    });
  }

  // Lançamento real de royalty (débito na carteira da franquia). Dois motores
  // chamam este método e precisam ser distinguíveis via `referenceType`
  // (Gate 6.0 — remediação F2/F3):
  //   • ROYALTY_RIDE_SPLIT  — fatia da Matriz retida em cada corrida
  //     (CorridasService.liquidarRepasses). É a receita operacional real da
  //     plataforma por corrida.
  //   • ROYALTY_MONTHLY     — royalty contratual mensal sobre faturamento bruto
  //     (RoyaltiesSchedulerService), já líquido do que foi retido por corrida.
  // Idempotente por referenceId+type, protegido pelo índice único parcial.
  //
  // Gate 6.0 — remediação F2: `decrement` agora tem PISO EM ZERO. Antes o
  // débito era irrestrito e a carteira da franquia ficava negativa todo
  // fechamento (provado em runtime contra Postgres real). O que não couber no
  // saldo é registrado como dívida em audit_logs (mesma filosofia do resíduo
  // de reverseSettlement) e o `amount` da transação reflete só o que foi de
  // fato debitado — receita da Matriz nunca é inflada por um débito que não
  // aconteceu.
  async registrarRoyalty(
    tenantId: string,
    amount: number,
    referenceId: string,
    description: string,
    referenceType: string = ROYALTY_MONTHLY,
  ): Promise<WalletTransaction | null> {
    const value = Number(amount);
    if (!(value > 0)) return null;

    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await this.findOrCreateWalletLocked(manager, walletRepo, tenantId, WalletOwnerType.TENANT, tenantId);

      const already = await txRepo.findOne({ where: { walletId: wallet.id, referenceId, type: TransactionType.ROYALTY } });
      if (already) return already;

      const saldoAtual = Number(wallet.balance);
      const aDebitar = Math.min(value, Math.max(0, saldoAtual));
      const shortfall = +(value - aDebitar).toFixed(2);

      const tx = await this.withSettlementSavepoint(
        manager,
        async () => {
          if (aDebitar > 0) await walletRepo.decrement({ id: wallet.id }, 'balance', aDebitar);
          const balanceAfter = +(saldoAtual - aDebitar).toFixed(2);
          return txRepo.save(
            txRepo.create({
              walletId: wallet.id, tenantId, type: TransactionType.ROYALTY,
              amount: aDebitar, balanceAfter, status: TransactionStatus.CONCLUIDO,
              referenceId, referenceType, description,
            }),
          );
        },
        () => txRepo.findOne({ where: { walletId: wallet.id, referenceId, type: TransactionType.ROYALTY } }),
      );

      if (shortfall > 0) {
        void this.auditLogsService.log({
          tenantId, action: 'ROYALTY_SHORTFALL', resource: 'wallet_transactions', resourceId: tx.id,
          metadata: { referenceId, referenceType, devido: value, debitado: aDebitar, dividaEmAberto: shortfall },
        });
      }
      return tx;
    });
  }

  // Total de royalty já retido POR CORRIDA para um tenant dentro de uma janela
  // (usado pelo fechamento mensal pra não cobrar de novo o que a liquidação por
  // corrida já debitou — Gate 6.0, remediação F2).
  async somaRoyaltyRideSplit(tenantId: string, inicio: Date, fim: Date): Promise<number> {
    const { total } = await this.txRepo.createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount),0)', 'total')
      .where('t.tenant_id = :tenantId', { tenantId })
      .andWhere('t.type = :type', { type: TransactionType.ROYALTY })
      .andWhere('t.reference_type = :rt', { rt: ROYALTY_RIDE_SPLIT })
      .andWhere('t.created_at >= :inicio AND t.created_at < :fim', { inicio, fim })
      .getRawOne<{ total: string }>();
    return Number(total);
  }

  // P1-09 / RN-068 — lançamento de contestação procedente: ESTORNO com
  // referenceId = id da contestação. `sinal` -1 debita (motorista e franquia
  // devolvem a parte proporcional; o saldo PODE ficar negativo — é dívida real,
  // abatida nos próximos repasses, mesmo modelo de debitarComissaoCorridaDinheiro)
  // e +1 credita (reembolso ao passageiro). Idempotente por
  // (carteira, referenceId, ESTORNO): reaplicar o efeito nunca lança duas vezes.
  async lancarContestacao(params: {
    ownerId: string;
    ownerType: WalletOwnerType;
    tenantId: string;
    amount: number;
    sinal: 1 | -1;
    contestacaoId: string;
    description: string;
  }): Promise<WalletTransaction | null> {
    const amount = +Number(params.amount).toFixed(2);
    if (!(amount > 0)) return null;
    const type = TransactionType.ESTORNO;

    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await this.findOrCreateWalletLocked(manager, walletRepo, params.ownerId, params.ownerType, params.tenantId);
      if (wallet.tenantId !== params.tenantId) throw new ForbiddenException('Carteira não pertence a esta operação');

      const already = await txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.contestacaoId, type } });
      if (already) return already;

      return this.withSettlementSavepoint(
        manager,
        async () => {
          if (params.sinal > 0) await walletRepo.increment({ id: wallet.id }, 'balance', amount);
          else await walletRepo.decrement({ id: wallet.id }, 'balance', amount);
          const balanceAfter = +(Number(wallet.balance) + params.sinal * amount).toFixed(2);
          return txRepo.save(txRepo.create({
            walletId: wallet.id, tenantId: params.tenantId, type, amount, balanceAfter,
            status: TransactionStatus.CONCLUIDO, referenceId: params.contestacaoId,
            referenceType: CONTESTACAO_CORRIDA, description: params.description,
          }));
        },
        () => txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.contestacaoId, type } }),
      );
    });
  }

  // RN-067 — gorjeta paga com saldo da carteira do passageiro: débito no
  // passageiro e crédito de 100% no motorista NA MESMA transação (nunca um
  // sem o outro), sem comissão e sem nada para a Matriz (D1). Locks nas duas
  // carteiras em ordem fixa de ownerId (duas gorjetas cruzadas não travam).
  // Saldo disponível = balance − balanceBlocked; insuficiente = 400.
  // Idempotente por (carteira, gorjetaId, tipo). `manager` opcional para o
  // chamador gravar a gorjeta como PAGA na mesma transação.
  async transferirGorjeta(params: {
    tenantId: string;
    passageiroId: string;
    motoristaId: string;
    valor: number;
    gorjetaId: string;
    descricao: string;
  }, manager?: EntityManager): Promise<void> {
    const amount = +Number(params.valor).toFixed(2);
    if (!(amount > 0)) throw new BadRequestException('Valor de gorjeta inválido');

    const executar = async (m: EntityManager) => {
      const walletRepo = m.getRepository(Wallet);
      const txRepo = m.getRepository(WalletTransaction);
      const pares: Array<[string, WalletOwnerType]> = [
        [params.passageiroId, WalletOwnerType.PASSENGER],
        [params.motoristaId, WalletOwnerType.DRIVER],
      ];
      const travadas = new Map<string, Wallet>();
      for (const [ownerId, ownerType] of [...pares].sort((a, b) => a[0].localeCompare(b[0]))) {
        travadas.set(ownerId, await this.findOrCreateWalletLocked(m, walletRepo, ownerId, ownerType, params.tenantId));
      }
      const origem = travadas.get(params.passageiroId)!;
      const destino = travadas.get(params.motoristaId)!;
      if (origem.tenantId !== params.tenantId || destino.tenantId !== params.tenantId) {
        throw new ForbiddenException('Carteira não pertence a esta operação');
      }

      const jaDebitada = await txRepo.findOne({ where: { walletId: origem.id, referenceId: params.gorjetaId, type: TransactionType.DEBITO } });
      if (!jaDebitada) {
        const disponivel = Number(origem.balance) - Number(origem.balanceBlocked ?? 0);
        if (disponivel < amount) throw new BadRequestException('Saldo insuficiente na carteira para esta gorjeta');
        await walletRepo.decrement({ id: origem.id }, 'balance', amount);
        await txRepo.save(txRepo.create({
          walletId: origem.id, tenantId: params.tenantId, type: TransactionType.DEBITO, amount,
          balanceAfter: +(Number(origem.balance) - amount).toFixed(2), status: TransactionStatus.CONCLUIDO,
          referenceId: params.gorjetaId, referenceType: GORJETA_CORRIDA, description: params.descricao,
        }));
      }
      const jaCreditada = await txRepo.findOne({ where: { walletId: destino.id, referenceId: params.gorjetaId, type: TransactionType.CREDITO } });
      if (!jaCreditada) {
        await walletRepo.increment({ id: destino.id }, 'balance', amount);
        await txRepo.save(txRepo.create({
          walletId: destino.id, tenantId: params.tenantId, type: TransactionType.CREDITO, amount,
          balanceAfter: +(Number(destino.balance) + amount).toFixed(2), status: TransactionStatus.CONCLUIDO,
          referenceId: params.gorjetaId, referenceType: GORJETA_CORRIDA, description: params.descricao,
        }));
      }
    };

    if (manager) return executar(manager);
    return this.walletRepo.manager.transaction(executar);
  }

  // Reverte um crédito de liquidação (estorno de pagamento). Só gera o débito
  // se de fato existiu um crédito anterior para este referenceId — sem isso,
  // estornar um pagamento que nunca chegou a liquidar (ex.: falhou antes do
  // webhook de aprovação) não deve mexer em saldo nenhum. Idempotente pelo
  // mesmo padrão do crédito: já existe um ESTORNO com este referenceId → no-op.
  async reverseSettlement(params: {
    ownerId: string;
    tenantId: string;
    amount?: number;
    referenceId: string;
    description: string;
    // TD-M01: qual crédito estamos revertendo. Liquidação de corrida credita
    // motorista/franquia com COMISSAO e o passageiro com CASHBACK — o estorno
    // precisa reverter os dois. Default COMISSAO (compat).
    creditType?: TransactionType;
  }): Promise<WalletTransaction | null> {
    const creditType = params.creditType ?? TransactionType.COMISSAO;

    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await walletRepo.findOne({ where: { ownerId: params.ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) return null;

      // Idempotência: cada carteira só tem um crédito (COMISSAO OU CASHBACK) por
      // referenceId, logo só um ESTORNO por (walletId, referenceId).
      const alreadyReversed = await txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.referenceId, type: TransactionType.ESTORNO } });
      if (alreadyReversed) return alreadyReversed;

      const originalCredit = await txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.referenceId, type: creditType } });
      if (!originalCredit) return null; // nunca foi liquidado/creditado — nada a estornar

      // Se o chamador não informou valor, reverte exatamente o que foi creditado.
      const amount = params.amount && Number(params.amount) > 0 ? Number(params.amount) : Number(originalCredit.amount);
      if (!(amount > 0)) return null;

      // Não deixa o saldo ficar negativo por um estorno (ex.: motorista já sacou
      // parte do repasse) — reverte só até zerar; o resíduo vira dívida a
      // acertar no fechamento, fora do razão da carteira.
      const disponivel = Number(wallet.balance);
      const aReverter = Math.min(amount, Math.max(0, disponivel));
      if (aReverter <= 0) return null;

      return this.withSettlementSavepoint(
        manager,
        async () => {
          await walletRepo.decrement({ id: wallet.id }, 'balance', aReverter);
          const balanceAfter = disponivel - aReverter;
          return txRepo.save(
            txRepo.create({
              walletId: wallet.id,
              tenantId: params.tenantId,
              type: TransactionType.ESTORNO,
              amount: aReverter,
              balanceAfter,
              status: TransactionStatus.CONCLUIDO,
              referenceId: params.referenceId,
              description: params.description,
            }),
          );
        },
        () => txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.referenceId, type: TransactionType.ESTORNO } }),
      );
    });
  }

  // P7 (hardening — auditoria de certificação nacional): withdraw()/bloquearSaldo()/
  // liberarSaldo()/ajustarSaldo() faziam findOne() → checagem de saldo em memória →
  // update() em passos separados (TOCTOU clássico) — duas solicitações concorrentes
  // na mesma carteira podiam ambas passar pelo `if (balance < amount)` antes que a
  // primeira escrita fosse commitada, permitindo bloquear/sacar mais do que o saldo
  // disponível (saldo negativo). Corrigido com `SELECT ... FOR UPDATE` (lock
  // pessimista) dentro de uma transação: a segunda requisição concorrente bloqueia
  // até a primeira commitar, e então lê o saldo já atualizado — mesmo princípio do
  // UPDATE condicional atômico usado em Corrida.aceitar(), adaptado para quando é
  // preciso decidir com base em dois campos (balance/balanceBlocked) na mesma escrita.
  // TD-M02 (Remediação Go-Live): WalletsService.withdraw() foi REMOVIDO — era
  // um caminho de saque paralelo ao módulo `withdrawals`, com débito imediato
  // de saldo, sem aprovação e sem MFA. Todo saque agora passa por
  // WithdrawalsService.solicitar() → workflow de 6 status + MFA em marcarPago.

  // ─── Gestão Operacional — submódulo Carteiras ──────────────────────────

  // amount positivo credita, negativo debita — operação administrativa (ex.:
  // correção de um erro de cálculo de comissão), sempre com motivo obrigatório
  // e auditada, diferente de credit()/withdraw() que representam movimento
  // financeiro real (comissão de corrida, saque).
  async ajustarSaldo(dto: AdjustBalanceDto, requester: RequestingUser, ip?: string): Promise<WalletTransaction> {
    // P7 (hardening): ajuste manual de saldo é operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
    await assertMfaStepUp(this.mfaService, requester.sub, dto.mfaCode);
    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);

      const wallet = await walletRepo.findOne({ where: { id: dto.walletId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira não encontrada');
      this.assertTenantAccess(wallet, requester);
      const novoSaldo = Number(wallet.balance) + dto.amount;
      if (novoSaldo < 0) throw new BadRequestException('Ajuste deixaria o saldo negativo');

      await walletRepo.update(wallet.id, { balance: novoSaldo });
      const tx = await txRepo.save(txRepo.create({
        walletId: wallet.id, tenantId: wallet.tenantId,
        type: dto.amount >= 0 ? TransactionType.CREDITO : TransactionType.DEBITO,
        amount: Math.abs(dto.amount), balanceAfter: novoSaldo, status: TransactionStatus.CONCLUIDO,
        description: `Ajuste manual: ${dto.motivo}`,
      }));

      void this.auditLogsService.log({
        tenantId: wallet.tenantId, userId: requester.sub, action: 'WALLET_AJUSTE', resource: 'wallet_transactions',
        resourceId: tx.id, metadata: { walletId: wallet.id, amount: dto.amount, motivo: dto.motivo }, ip,
      });
      return tx;
    });
  }

  async bloquearSaldo(dto: BlockBalanceDto, requester: RequestingUser): Promise<Wallet> {
    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({ where: { id: dto.walletId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira não encontrada');
      this.assertTenantAccess(wallet, requester);
      if (Number(wallet.balance) < dto.amount) throw new BadRequestException('Saldo disponível insuficiente pra bloquear');

      await walletRepo.update(wallet.id, {
        balance: Number(wallet.balance) - dto.amount,
        balanceBlocked: Number(wallet.balanceBlocked) + dto.amount,
      });
      void this.auditLogsService.log({
        tenantId: wallet.tenantId, userId: requester.sub, action: 'WALLET_BLOQUEIO', resource: 'wallets',
        resourceId: wallet.id, metadata: { amount: dto.amount, motivo: dto.motivo },
      });
      return (await walletRepo.findOne({ where: { id: wallet.id } }))!;
    });
  }

  async liberarSaldo(dto: ReleaseBalanceDto, requester: RequestingUser): Promise<Wallet> {
    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({ where: { id: dto.walletId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira não encontrada');
      this.assertTenantAccess(wallet, requester);
      if (Number(wallet.balanceBlocked) < dto.amount) throw new BadRequestException('Saldo bloqueado insuficiente pra liberar');

      await walletRepo.update(wallet.id, {
        balance: Number(wallet.balance) + dto.amount,
        balanceBlocked: Number(wallet.balanceBlocked) - dto.amount,
      });
      void this.auditLogsService.log({
        tenantId: wallet.tenantId, userId: requester.sub, action: 'WALLET_LIBERACAO', resource: 'wallets',
        resourceId: wallet.id, metadata: { amount: dto.amount },
      });
      return (await walletRepo.findOne({ where: { id: wallet.id } }))!;
    });
  }

  // ─── Reserva de saldo pra corrida paga com Carteira (chamado internamente
  // por CorridasService — mesmo padrão "sem requester" de credit/debitSettlement
  // acima, só que aqui bloqueando/liberando em vez de mover saldo disponível.
  // Confirmação bloqueia (nunca captura antes da corrida); cancelamento
  // libera; finalizar() libera + debita o valor real via debitSettlement. ──
  async bloquearSaldoInterno(ownerId: string, amount: number, motivo: string, expectedTenantId?: string): Promise<void> {
    if (!(amount > 0)) throw new BadRequestException('Valor de reserva inválido');
    await this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({ where: { ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira não encontrada');
      // C-03 (hardening): defesa em profundidade — a carteira precisa ser do
      // mesmo tenant da operação que a chamou (a corrida). Impede que um
      // ownerId de outro tenant seja bloqueado por engano/abuso.
      if (expectedTenantId && wallet.tenantId !== expectedTenantId) {
        throw new ForbiddenException('Carteira não pertence a esta operação');
      }
      if (Number(wallet.balance) < amount) throw new BadRequestException('Saldo da carteira insuficiente');
      await walletRepo.update(wallet.id, {
        balance: Number(wallet.balance) - amount,
        balanceBlocked: Number(wallet.balanceBlocked) + amount,
      });
      void this.auditLogsService.log({
        tenantId: wallet.tenantId, userId: ownerId, action: 'WALLET_BLOQUEIO', resource: 'wallets',
        resourceId: wallet.id, metadata: { amount, motivo },
      });
    });
  }

  async liberarSaldoInterno(ownerId: string, amount: number, motivo: string, expectedTenantId?: string): Promise<void> {
    if (!(amount > 0)) return;
    await this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({ where: { ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) return;
      if (expectedTenantId && wallet.tenantId !== expectedTenantId) {
        throw new ForbiddenException('Carteira não pertence a esta operação');
      }
      const liberar = Math.min(amount, Number(wallet.balanceBlocked));
      if (liberar <= 0) return;
      await walletRepo.update(wallet.id, {
        balance: Number(wallet.balance) + liberar,
        balanceBlocked: Number(wallet.balanceBlocked) - liberar,
      });
      void this.auditLogsService.log({
        tenantId: wallet.tenantId, userId: ownerId, action: 'WALLET_LIBERACAO', resource: 'wallets',
        resourceId: wallet.id, metadata: { amount: liberar, motivo },
      });
    });
  }

  // F6-04 (Etapa 6) — captura da corrida paga com a Carteira, ATÔMICA e
  // IDEMPOTENTE: numa transação com lock na carteira, libera a reserva da
  // confirmação e debita o valor FINAL (DEBITO com referenceId = corrida).
  // Antes eram duas chamadas soltas (liberarSaldoInterno + debitSettlement)
  // fire-and-forget e sem retry: um erro entre as duas liberava a reserva sem
  // cobrar, e saldo insuficiente para um final maior que a reserva perdia a
  // cobrança. Agora roda dentro da liquidação (outbox com retry/DLQ) — repetir
  // nunca libera nem debita duas vezes. Final maior que o saldo deixa a
  // carteira do passageiro NEGATIVA (dívida real, registrada em auditoria);
  // saldo negativo impede nova reserva de corrida pela carteira.
  async capturarReservaCorrida(params: {
    passageiroId: string; tenantId: string; corridaId: string; reserva: number; valorFinal: number;
  }): Promise<WalletTransaction | null> {
    const valorFinal = +Number(params.valorFinal).toFixed(2);
    const reserva = Math.max(0, +Number(params.reserva || 0).toFixed(2));
    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);
      const wallet = await walletRepo.findOne({ where: { ownerId: params.passageiroId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Carteira do passageiro não encontrada');
      if (wallet.tenantId !== params.tenantId) throw new ForbiddenException('Carteira não pertence a esta operação');

      const ja = await txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.corridaId, type: TransactionType.DEBITO } });
      if (ja) return ja;

      const liberar = Math.min(reserva, Number(wallet.balanceBlocked));
      const saldoLiberado = +(Number(wallet.balance) + liberar).toFixed(2);
      const balanceAfter = +(saldoLiberado - valorFinal).toFixed(2);
      return this.withSettlementSavepoint(
        manager,
        async () => {
          await walletRepo.update(wallet.id, {
            balance: balanceAfter, balanceBlocked: +(Number(wallet.balanceBlocked) - liberar).toFixed(2),
          });
          const tx = valorFinal > 0
            ? await txRepo.save(txRepo.create({
              walletId: wallet.id, tenantId: params.tenantId, type: TransactionType.DEBITO, amount: valorFinal, balanceAfter,
              status: TransactionStatus.CONCLUIDO, referenceId: params.corridaId,
              description: `Pagamento da corrida ${params.corridaId} via Carteira`,
            }))
            : null;
          if (balanceAfter < 0) {
            void this.auditLogsService.log({
              tenantId: params.tenantId, userId: params.passageiroId, action: 'WALLET_SALDO_NEGATIVO_CORRIDA', resource: 'wallets',
              resourceId: wallet.id, metadata: { corridaId: params.corridaId, reserva: liberar, valorFinal, divida: -balanceAfter },
            });
          }
          return tx as WalletTransaction;
        },
        () => txRepo.findOne({ where: { walletId: wallet.id, referenceId: params.corridaId, type: TransactionType.DEBITO } }),
      );
    });
  }

  // Missão Enterprise Gold (Serviços Personalizados, achado C2 — Regras
  // Operacionais, `aplicarMulta`) — débito real de multa de cancelamento.
  // Best-effort por natureza (chamado fire-and-forget de
  // CorridasService.cancelar(), mesmo padrão de reverterPagamento — uma
  // falha de cobrança nunca desfaz o cancelamento já persistido): debita o
  // que houver de saldo disponível, nunca deixa a carteira negativa: se o
  // saldo for insuficiente, cobra o que existe e registra a diferença como
  // não cobrada (auditável), em vez de lançar exceção que reverteria uma
  // transação que já não está mais em curso.
  async debitarSaldoInterno(ownerId: string, amount: number, motivo: string, tenantId: string): Promise<number> {
    if (!(amount > 0)) return 0;
    return this.walletRepo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({ where: { ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet || wallet.tenantId !== tenantId) return 0;
      const cobrado = Math.min(amount, Number(wallet.balance));
      if (cobrado <= 0) return 0;
      const balanceAfter = +(Number(wallet.balance) - cobrado).toFixed(2);
      await walletRepo.update(wallet.id, { balance: balanceAfter });
      await manager.getRepository(WalletTransaction).save(manager.getRepository(WalletTransaction).create({
        walletId: wallet.id, tenantId, type: TransactionType.DEBITO, amount: cobrado, balanceAfter,
        description: motivo, status: TransactionStatus.CONCLUIDO,
      }));
      void this.auditLogsService.log({
        tenantId, userId: ownerId, action: 'WALLET_MULTA_CANCELAMENTO', resource: 'wallets',
        resourceId: wallet.id, metadata: { solicitado: amount, cobrado, motivo },
      });
      return cobrado;
    });
  }

  // Menu do Motorista — Carteira. Resolve o motorista a partir do JWT (nunca
  // confia em ownerId/walletId vindo do cliente) e reaproveita
  // resumoCarteiraMotorista()/getTransactions() já existentes — mesmo padrão
  // de auto-resolução usado em corridas.service.ts (findOneComoMotorista).
  private async resolveMotoristaPeloUsuario(userId: string): Promise<Motorista> {
    const motorista = await this.motoristasRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return motorista;
  }

  async getMinhaCarteira(userId: string) {
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const resumo = await this.resumoCarteiraMotorista(motorista.id, { role: Role.DRIVER, tenantId: motorista.tenantId, sub: userId });
    // Mesma cadeia de prioridade de WithdrawalsService.solicitar() (BR-REC-005/006):
    // chave Principal de Formas de Recebimento > wallet.pixKey (legado) >
    // Motorista.pixKey (Etapa 05 do wizard de autocadastro).
    const principal = await this.pixKeyRepo.findOne({ where: { driverId: motorista.id, isPrincipal: true } });
    return { ...resumo, wallet: { ...resumo.wallet, pixKey: principal?.keyValue ?? resumo.wallet.pixKey ?? motorista.pixKey ?? null } };
  }

  async getMinhasTransacoes(userId: string, page = 1, limit = 20, filtros: ExtratoFiltros = {}) {
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const wallet = await this.walletRepo.findOne({ where: { ownerId: motorista.id } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    return this.getTransactions(wallet.id, { role: Role.DRIVER, tenantId: motorista.tenantId, sub: userId }, page, limit, filtros);
  }

  // Menu do Motorista — Carteira/Pix. PixScreen no app era mock (setTimeout,
  // nunca chamava a API) — a chave nunca era persistida em lugar nenhum;
  // WithdrawDto.pixKey só ia pro texto da descrição da transação de saque.
  async atualizarPixKeyComoMotorista(userId: string, pixKey: string): Promise<Wallet> {
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const wallet = await this.walletRepo.findOne({ where: { ownerId: motorista.id } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    await this.walletRepo.update(wallet.id, { pixKey });
    return { ...wallet, pixKey };
  }

  // ─── Carteira do Passageiro (app mobile — tela Solicitar Corrida) ─────────
  // Mesmo padrão de auto-resolução de resolveMotoristaPeloUsuario: nunca
  // confia em passageiroId/walletId vindo do cliente.
  private async resolvePassageiroPeloUsuario(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageirosRepo.findOne({ where: { userId } });
    if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return passageiro;
  }

  async getMinhaCarteiraPassageiro(userId: string): Promise<{
    wallet: Wallet; usarCarteiraAutomaticamente: boolean;
    cashback: { acumulado: number; disponivel: number; utilizado: number };
  }> {
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const wallet = await this.findOrCreateWallet(passageiro.id, WalletOwnerType.PASSENGER, passageiro.tenantId);
    const cashback = await this.getCashbackResumoPassageiro(wallet.id, Number(wallet.balance));
    return { wallet, usarCarteiraAutomaticamente: passageiro.usarCarteiraAutomaticamente, cashback };
  }

  // Carteira — "usar saldo automaticamente" (só a preferência; o motor de
  // pagamento da corrida ainda usa 1 método só, sem split — ver comentário em
  // Passageiro.usarCarteiraAutomaticamente). Mesmo padrão de
  // PassengerPaymentMethodsService.setCashPreference.
  async setUsoAutomatico(userId: string, ativo: boolean): Promise<{ usarCarteiraAutomaticamente: boolean }> {
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    await this.passageirosRepo.update(passageiro.id, { usarCarteiraAutomaticamente: ativo });
    return { usarCarteiraAutomaticamente: ativo };
  }

  // "Cashback Acumulado" é real (soma das transações CASHBACK do próprio
  // passageiro, creditadas por MarketingService.aplicarCashbackSeElegivel).
  // O saldo é fungível (uma vez creditado, mistura com o resto da carteira),
  // então "Disponível"/"Utilizado" são uma aproximação honesta — não existe
  // sub-conta carimbada rastreando fundo por fundo, documentado assim de
  // propósito em vez de fingir uma precisão que o modelo de dados não tem.
  private async getCashbackResumoPassageiro(walletId: string, saldoAtual: number): Promise<{ acumulado: number; disponivel: number; utilizado: number }> {
    const { soma } = await this.txRepo.createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'soma')
      .where('t.wallet_id = :walletId', { walletId })
      .andWhere('t.type = :type', { type: TransactionType.CASHBACK })
      .getRawOne<{ soma: string }>();
    const acumulado = Number(soma);
    const disponivel = Math.min(acumulado, saldoAtual);
    return { acumulado, disponivel, utilizado: acumulado - disponivel };
  }

  async getMinhasTransacoesPassageiro(userId: string, page = 1, limit = 20) {
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const wallet = await this.findOrCreateWallet(passageiro.id, WalletOwnerType.PASSENGER, passageiro.tenantId);
    return this.getTransactions(wallet.id, { role: Role.PASSENGER, tenantId: passageiro.tenantId, sub: userId }, page, limit);
  }

  // Recarga real via Pix — cobrança de cartão nunca foi ligada ao gateway em
  // nenhum lugar do sistema (ver comentário em WalletTopup), então por
  // decisão explícita esta é a única forma de entrada de saldo por enquanto.
  // Mesmo padrão de resolução de gateway do PaymentsService.processarCobranca:
  // Payment Router (ContextoNegocio.OUTROS — recarga de carteira não é
  // corrida/serviço/assinatura/royalty/mensalidade) com fallback pra Asaas em
  // dry-run se o tenant ainda não configurou nenhuma regra de roteamento.
  async criarRecargaPix(userId: string, amount: number): Promise<WalletTopup> {
    if (!(amount > 0)) throw new BadRequestException('Valor de recarga inválido');
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const wallet = await this.findOrCreateWallet(passageiro.id, WalletOwnerType.PASSENGER, passageiro.tenantId);

    const chain = await this.paymentRouterService.resolveChain(passageiro.tenantId, ContextoNegocio.OUTROS, MetodoPagamento.PIX);
    const candidates: RoutingCandidate[] = chain.length > 0 ? chain : [{
      adapter: this.asaasAdapter,
      credentials: { ambiente: 'Sandbox' },
      tenantPaymentProvider: null as any,
    }];

    let topup = await this.topupRepo.save(this.topupRepo.create({
      tenantId: passageiro.tenantId, walletId: wallet.id, passengerId: passageiro.id,
      amount, status: WalletTopupStatus.PENDENTE,
    }));

    const params: CreateChargeParams = {
      externalReference: topup.id,
      value: amount,
      dueDate: new Date().toISOString().split('T')[0],
      description: `Recarga de carteira TechDriver — ${passageiro.name}`,
      customerName: passageiro.name,
      customerDocument: passageiro.cpf ?? undefined,
      customerEmail: passageiro.email ?? undefined,
    };

    let lastError: Error | null = null;
    for (const candidate of candidates) {
      try {
        const result = await candidate.adapter.createPix(candidate.credentials, params);
        topup = await this.topupRepo.save({
          ...topup,
          externalId: result.externalId,
          tenantPaymentProviderId: candidate.tenantPaymentProvider?.id ?? null,
          pixQrCode: result.pixQrCode ?? null,
          pixPayload: result.pixPayload ?? null,
        });
        return topup;
      } catch (err) {
        lastError = err as Error;
      }
    }
    await this.topupRepo.update(topup.id, { status: WalletTopupStatus.CANCELADO });
    throw lastError ?? new BadRequestException('Nenhum gateway de pagamento disponível pra recarga agora');
  }

  // Chamado só pelo WebhooksService (nunca por um endpoint direto — confirmação
  // de dinheiro entrando é sempre gatilho do gateway, nunca o cliente
  // afirmando "paguei"). Idempotente: recarga já APROVADA é no-op seguro.
  async confirmarRecargaPix(topupId: string): Promise<void> {
    const topup = await this.topupRepo.findOne({ where: { id: topupId } });
    if (!topup || topup.status === WalletTopupStatus.APROVADO) return;

    await this.topupRepo.update(topup.id, { status: WalletTopupStatus.APROVADO });
    await this.creditSettlement({
      ownerId: topup.passengerId, ownerType: WalletOwnerType.PASSENGER, tenantId: topup.tenantId,
      amount: Number(topup.amount), referenceId: topup.id, description: 'Recarga de carteira via Pix',
      type: TransactionType.CREDITO,
    });

    void this.auditLogsService.log({
      tenantId: topup.tenantId, userId: topup.passengerId, action: 'WALLET_TOPUP_CONFIRMED',
      resource: 'wallet_topups', resourceId: topup.id, metadata: { amount: topup.amount },
    });

    const passageiro = await this.passageirosRepo.findOne({ where: { id: topup.passengerId } });
    if (passageiro?.userId) {
      void this.notificationsService.notifyPaymentApproved(
        passageiro.fcmToken ?? undefined, passageiro.userId, topup.tenantId, Number(topup.amount).toFixed(2),
      );
    }
  }

  async findTopupByExternalReference(externalReference: string): Promise<WalletTopup | null> {
    return this.topupRepo.findOne({ where: { id: externalReference } });
  }

  async findTopupByExternalId(externalId: string): Promise<WalletTopup | null> {
    return this.topupRepo.findOne({ where: { externalId } });
  }

  // Campos extras da tela "Carteira Motorista" que não vivem na tabela wallets
  // — computados a partir do histórico de transações.
  async resumoCarteiraMotorista(driverId: string, requester: RequestingUser): Promise<{
    wallet: Wallet; totalRecebido: number; totalSacado: number; ultimoSaque: Date | null;
  }> {
    const wallet = await this.walletRepo.findOne({ where: { ownerId: driverId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    this.assertTenantAccess(wallet, requester);

    const [recebido, sacado, ultimo] = await Promise.all([
      this.txRepo.createQueryBuilder('tx')
        .where('tx.wallet_id = :id', { id: wallet.id })
        .andWhere('tx.type IN (:...tipos)', { tipos: [TransactionType.CREDITO, TransactionType.COMISSAO] })
        .andWhere('tx.status = :status', { status: TransactionStatus.CONCLUIDO })
        .select('COALESCE(SUM(tx.amount),0)', 'total').getRawOne(),
      this.txRepo.createQueryBuilder('tx')
        .where('tx.wallet_id = :id', { id: wallet.id })
        .andWhere('tx.type = :tipo', { tipo: TransactionType.SAQUE })
        .andWhere('tx.status = :status', { status: TransactionStatus.CONCLUIDO })
        .select('COALESCE(SUM(tx.amount),0)', 'total').getRawOne(),
      this.txRepo.createQueryBuilder('tx')
        .where('tx.wallet_id = :id', { id: wallet.id })
        .andWhere('tx.type = :tipo', { tipo: TransactionType.SAQUE })
        .andWhere('tx.status = :status', { status: TransactionStatus.CONCLUIDO })
        .orderBy('tx.created_at', 'DESC').limit(1).select('tx.created_at', 'createdAt').getRawOne(),
    ]);

    return {
      wallet, totalRecebido: Number(recebido?.total ?? 0), totalSacado: Number(sacado?.total ?? 0),
      ultimoSaque: ultimo?.createdAt ?? null,
    };
  }

  // Carteira Franquia: saldo da carteira TENANT + receita total de corridas +
  // repasses feitos aos motoristas + royalty pago à Matriz, todos no tenant.
  async resumoFranquia(tenantId: string, requester: RequestingUser): Promise<{
    saldo: number; receitaTotal: number; repasses: number; royalties: number;
  }> {
    if (!MASTER_ROLES.includes(requester.role) && requester.tenantId !== tenantId) {
      throw new ForbiddenException('Acesso negado a dados financeiros de outro tenant');
    }
    const wallet = await this.walletRepo.findOne({ where: { ownerId: tenantId, ownerType: WalletOwnerType.TENANT } });
    const manager = this.walletRepo.manager;

    const [receitaRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE tenant_id = $1 AND status = 'APROVADO'`,
      [tenantId],
    );
    const [repassesRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions WHERE tenant_id = $1 AND type IN ('CREDITO','COMISSAO') AND status = 'CONCLUIDO'`,
      [tenantId],
    );
    const [royaltiesRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions WHERE tenant_id = $1 AND type = 'ROYALTY' AND status = 'CONCLUIDO'`,
      [tenantId],
    );

    return {
      saldo: Number(wallet?.balance ?? 0),
      receitaTotal: Number(receitaRow?.total ?? 0),
      repasses: Number(repassesRow?.total ?? 0),
      royalties: Number(royaltiesRow?.total ?? 0),
    };
  }

  // Carteira Matriz: agregado de toda a rede. Gate 6.0 — remediação F3: os
  // três indicadores agora são MUTUAMENTE EXCLUSIVOS (nada contado duas vezes).
  //   • receitaPlataforma — fatia da Matriz retida POR CORRIDA
  //     (wallet_transactions ROYALTY / reference_type ROYALTY_RIDE_SPLIT).
  //     Antes usava SUM(payments.platform_fee), que inclui TAMBÉM a fatia da
  //     franquia — a parcela da Matriz aparecia aqui E de novo em `royalties`.
  //   • royalties — royalty contratual MENSAL, já líquido do que foi retido por
  //     corrida (reference_type ROYALTY_MONTHLY; NULL = lançamentos legados).
  //   • mensalidades — FranchiseeRoyalty.monthlyFee dos contratos ativos.
  async resumoMatriz(requester: RequestingUser): Promise<{ receitaPlataforma: number; royalties: number; mensalidades: number }> {
    if (!MASTER_ROLES.includes(requester.role)) {
      throw new ForbiddenException('Carteira da Matriz é restrita a papéis de Matriz');
    }
    const manager = this.walletRepo.manager;
    const [receitaRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions
       WHERE type = 'ROYALTY' AND status = 'CONCLUIDO' AND reference_type = $1`,
      [ROYALTY_RIDE_SPLIT],
    );
    const [royaltiesRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions
       WHERE type = 'ROYALTY' AND status = 'CONCLUIDO'
         AND (reference_type = $1 OR reference_type IS NULL)`,
      [ROYALTY_MONTHLY],
    );
    const [mensalidadesRow] = await manager.query(
      `SELECT COALESCE(SUM(monthly_fee),0) AS total FROM franchisee_royalties WHERE active = true`,
    );
    return {
      receitaPlataforma: Number(receitaRow?.total ?? 0),
      royalties: Number(royaltiesRow?.total ?? 0),
      mensalidades: Number(mensalidadesRow?.total ?? 0),
    };
  }
}
