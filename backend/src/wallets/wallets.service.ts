import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Wallet, WalletOwnerType } from './entities/wallet.entity';
import { WalletTransaction, TransactionType, TransactionStatus } from './entities/wallet-transaction.entity';
import { WithdrawDto } from './dto/withdraw.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  tenantId?: string;
  role: Role;
}

@Injectable()
export class WalletsService {
  constructor(
    @InjectRepository(Wallet)            private readonly walletRepo:    Repository<Wallet>,
    @InjectRepository(WalletTransaction) private readonly txRepo:        Repository<WalletTransaction>,
    @InjectRepository(Motorista)         private readonly motoristasRepo: Repository<Motorista>,
    private readonly emailService: EmailService,
    private readonly auditLogsService: AuditLogsService,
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

  /** Não-master sempre é restrito ao próprio tenant — ignora tenantId vindo da query. */
  private scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
    return MASTER_ROLES.includes(requester.role) ? tenantId : requester.tenantId;
  }

  async getBalance(ownerId: string, requester: RequestingUser): Promise<Wallet> {
    const wallet = await this.walletRepo.findOne({ where: { ownerId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    this.assertTenantAccess(wallet, requester);
    return wallet;
  }

  async getTransactions(walletId: string, requester: RequestingUser, page = 1, limit = 20) {
    const wallet = await this.walletRepo.findOne({ where: { id: walletId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    this.assertTenantAccess(wallet, requester);
    const q = this.txRepo.createQueryBuilder('tx')
      .where('tx.wallet_id = :walletId', { walletId })
      .orderBy('tx.created_at', 'DESC');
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
    await this.walletRepo.update(walletId, { balance: Number(wallet.balance) + amount });
    const tx = this.txRepo.create({ walletId, tenantId, type: TransactionType.CREDITO, amount, status: TransactionStatus.CONCLUIDO, referenceId, description });
    return this.txRepo.save(tx);
  }

  async withdraw(dto: WithdrawDto, requester: RequestingUser): Promise<WalletTransaction> {
    const wallet = await this.walletRepo.findOne({ where: { id: dto.walletId } });
    if (!wallet) throw new NotFoundException('Carteira não encontrada');
    this.assertTenantAccess(wallet, requester);
    if (Number(wallet.balance) < dto.amount) throw new BadRequestException('Saldo insuficiente');
    await this.walletRepo.update(dto.walletId, { balance: Number(wallet.balance) - dto.amount });
    const tx = this.txRepo.create({
      walletId: dto.walletId,
      tenantId: wallet.tenantId,
      type: TransactionType.SAQUE,
      amount: dto.amount,
      status: TransactionStatus.PENDENTE,
      description: dto.description ?? `Saque via PIX: ${dto.pixKey}`,
    });
    const saved = await this.txRepo.save(tx);

    // RN-BD-003: auditoria de movimentação financeira
    void this.auditLogsService.log({
      tenantId: wallet.tenantId,
      userId: wallet.ownerId,
      action: 'WALLET_WITHDRAW',
      resource: 'wallet_transactions',
      resourceId: saved.id,
    });

    if (wallet.ownerType === WalletOwnerType.DRIVER) {
      const motorista = await this.motoristasRepo.findOne({ where: { id: wallet.ownerId } });
      if (motorista) {
        void this.emailService.saqueSolicitado(
          motorista.email,
          motorista.name,
          dto.amount,
          saved.id,
        );
      }
    }

    return saved;
  }
}
