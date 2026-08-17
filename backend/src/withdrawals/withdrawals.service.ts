import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WithdrawalRequest, WithdrawalStatus } from './entities/withdrawal-request.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { WalletTransaction, TransactionType, TransactionStatus } from '../wallets/entities/wallet-transaction.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { CreateWithdrawalRequestDto } from './dto/create-withdrawal-request.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { RequestingUser, assertTenantAccess, scopedTenantId } from '../billing-plans/billing-plans.service';
import { MfaService } from '../auth/mfa.service';
import { assertMfaStepUp } from '../common/utils/mfa-step-up.util';
import { Role } from '../roles/roles.enum';

export { RequestingUser };

// Submódulo Saques (Gestão Operacional). O valor solicitado é bloqueado na
// carteira assim que a solicitação é criada (balance → balanceBlocked) — só
// sai de fato da carteira quando marcado PAGO; REJEITADO devolve pro saldo
// disponível. Historicamente só um operador administrativo registrava a
// solicitação em nome do motorista — Menu do Motorista (Carteira) adicionou
// solicitarComoMotorista() como trilha self-service real, sem abrir
// solicitar() genérico pra Role.DRIVER (que confia em dto.driverId vindo do
// cliente — mesmo cuidado de findMinhas()/findOneComoMotorista() em
// corridas.service.ts).
@Injectable()
export class WithdrawalsService {
  constructor(
    @InjectRepository(WithdrawalRequest)
    private readonly repo: Repository<WithdrawalRequest>,
    @InjectRepository(Wallet)
    private readonly walletRepo: Repository<Wallet>,
    @InjectRepository(WalletTransaction)
    private readonly txRepo: Repository<WalletTransaction>,
    @InjectRepository(Motorista)
    private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(DriverPixKey)
    private readonly pixKeyRepo: Repository<DriverPixKey>,
    private readonly auditLogsService: AuditLogsService,
    private readonly mfaService: MfaService,
  ) {}

  // P7 (hardening — certificação nacional): achado real por teste de
  // concorrência HTTP contra Postgres real — solicitar/rejeitar/marcarPago
  // faziam findOne() → checagem de saldo em memória → update() em passos
  // separados (mesmo TOCTOU já corrigido em WalletsService.withdraw/
  // bloquearSaldo/liberarSaldo/ajustarSaldo, mas nunca replicado aqui, que é
  // o fluxo que a tela de Saques Administrativos realmente usa). 20
  // solicitações concorrentes de R$10 contra um saldo de R$69,60 geraram 20
  // registros SOLICITADO (R$200) quando só 6 deveriam ter sido aceitos.
  // Corrigido com o mesmo padrão: transação + SELECT ... FOR UPDATE.
  async solicitar(dto: CreateWithdrawalRequestDto, requester: RequestingUser): Promise<WithdrawalRequest> {
    const motorista = await this.motoristaRepo.findOne({ where: { id: dto.driverId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    assertTenantAccess(motorista.tenantId, requester);

    // Formas de Recebimento (BR-REC-006) — a chave Pix principal cadastrada
    // ali tem prioridade sobre os fallbacks legados (wallet.pixKey/
    // motorista.pixKey, que só existem porque nem todo motorista migrou pra
    // ter uma chave marcada Principal na tabela nova ainda).
    const principalPixKey = await this.pixKeyRepo.findOne({ where: { driverId: dto.driverId, isPrincipal: true } });

    return this.repo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const withdrawalRepo = manager.getRepository(WithdrawalRequest);

      const wallet = await walletRepo.findOne({ where: { ownerId: dto.driverId }, lock: { mode: 'pessimistic_write' } });
      if (!wallet) throw new NotFoundException('Motorista ainda não tem carteira');
      if (Number(wallet.balance) < dto.amount) throw new BadRequestException('Saldo disponível insuficiente');

      const pixKey = dto.pixKey || principalPixKey?.keyValue || wallet.pixKey || motorista.pixKey;
      if (!pixKey) throw new BadRequestException('Motorista não tem chave Pix cadastrada — atualize seus dados bancários no cadastro');

      await walletRepo.update(wallet.id, {
        balance: Number(wallet.balance) - dto.amount,
        balanceBlocked: Number(wallet.balanceBlocked) + dto.amount,
      });

      const saved = await withdrawalRepo.save(withdrawalRepo.create({
        tenantId: motorista.tenantId,
        driverId: dto.driverId,
        walletId: wallet.id,
        amount: dto.amount,
        pixKey,
        status: WithdrawalStatus.SOLICITADO,
      }));

      void this.auditLogsService.log({
        tenantId: motorista.tenantId, userId: requester.sub, action: 'WITHDRAWAL_SOLICITADO',
        resource: 'withdrawal_requests', resourceId: saved.id, metadata: { amount: dto.amount, driverId: dto.driverId },
      });
      return saved;
    });
  }

  // Menu do Motorista — Carteira. Resolve o motorista a partir do JWT (nunca
  // confia em driverId vindo do cliente) e reaproveita solicitar() com o
  // requester montado a partir do PRÓPRIO motorista — mesma proteção de
  // findMinhas()/findOneComoMotorista() em corridas.service.ts.
  async solicitarComoMotorista(userId: string, amount: number, pixKey?: string): Promise<WithdrawalRequest> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.solicitar(
      { driverId: motorista.id, amount, pixKey },
      { role: Role.DRIVER, tenantId: motorista.tenantId, sub: userId },
    );
  }

  // Menu do Motorista — Carteira. Saques ainda SOLICITADO/EM_ANALISE não têm
  // WalletTransaction correspondente (só nasce em marcarPago(), ver acima) —
  // sem esta rota o motorista não teria como ver "saque pendente" no app.
  async listMinhas(userId: string, status?: WithdrawalStatus, page = 1, limit = 20) {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    const q = this.repo.createQueryBuilder('w')
      .where('w.driver_id = :driverId', { driverId: motorista.id })
      .orderBy('w.created_at', 'DESC');
    if (status) q.andWhere('w.status = :status', { status });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async list(requester: RequestingUser, tenantId?: string, status?: WithdrawalStatus, page = 1, limit = 20) {
    const scoped = scopedTenantId(requester, tenantId);
    const q = this.repo.createQueryBuilder('w')
      .innerJoin(Motorista, 'mot', 'mot.id = w.driver_id')
      .select('w.id', 'id').addSelect('w.tenantId', 'tenantId').addSelect('w.driverId', 'driverId')
      .addSelect('mot.name', 'motoristaNome').addSelect('mot.cpf', 'motoristaCpf')
      .addSelect('w.amount', 'amount').addSelect('w.pixKey', 'pixKey').addSelect('w.status', 'status')
      .addSelect('w.motivoRejeicao', 'motivoRejeicao').addSelect('w.createdAt', 'createdAt')
      .addSelect('w.aprovadoEm', 'aprovadoEm').addSelect('w.processadoEm', 'processadoEm').addSelect('w.pagoEm', 'pagoEm')
      .orderBy('w.createdAt', 'DESC');
    if (scoped) q.andWhere('w.tenant_id = :tenantId', { tenantId: scoped });
    if (status) q.andWhere('w.status = :status', { status });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).getRawMany();
    return { data: data.map((r) => ({ ...r, amount: Number(r.amount) })), meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string, requester: RequestingUser): Promise<WithdrawalRequest> {
    const saque = await this.repo.findOne({ where: { id } });
    if (!saque) throw new NotFoundException('Solicitação de saque não encontrada');
    assertTenantAccess(saque.tenantId, requester);
    return saque;
  }

  async marcarEmAnalise(id: string, requester: RequestingUser): Promise<WithdrawalRequest> {
    const saque = await this.findOne(id, requester);
    if (saque.status !== WithdrawalStatus.SOLICITADO) throw new BadRequestException('Só um saque SOLICITADO pode entrar em análise');
    saque.status = WithdrawalStatus.EM_ANALISE;
    return this.repo.save(saque);
  }

  async aprovar(id: string, requester: RequestingUser): Promise<WithdrawalRequest> {
    const saque = await this.findOne(id, requester);
    if (![WithdrawalStatus.SOLICITADO, WithdrawalStatus.EM_ANALISE].includes(saque.status)) {
      throw new BadRequestException('Só um saque SOLICITADO ou EM_ANALISE pode ser aprovado');
    }
    saque.status = WithdrawalStatus.APROVADO;
    saque.aprovadoPor = requester.sub ?? null;
    saque.aprovadoEm = new Date();
    const saved = await this.repo.save(saque);
    void this.auditLogsService.log({ tenantId: saque.tenantId, userId: requester.sub, action: 'WITHDRAWAL_APROVADO', resource: 'withdrawal_requests', resourceId: id });
    return saved;
  }

  async rejeitar(id: string, motivo: string, requester: RequestingUser): Promise<WithdrawalRequest> {
    return this.repo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const withdrawalRepo = manager.getRepository(WithdrawalRequest);

      const saque = await withdrawalRepo.findOne({ where: { id } });
      if (!saque) throw new NotFoundException('Solicitação de saque não encontrada');
      assertTenantAccess(saque.tenantId, requester);
      if ([WithdrawalStatus.PAGO, WithdrawalStatus.REJEITADO].includes(saque.status)) {
        throw new BadRequestException('Saque já finalizado — não pode ser rejeitado');
      }
      const wallet = await walletRepo.findOne({ where: { id: saque.walletId }, lock: { mode: 'pessimistic_write' } });
      if (wallet) {
        await walletRepo.update(wallet.id, {
          balance: Number(wallet.balance) + Number(saque.amount),
          balanceBlocked: Number(wallet.balanceBlocked) - Number(saque.amount),
        });
      }
      saque.status = WithdrawalStatus.REJEITADO;
      saque.motivoRejeicao = motivo;
      const saved = await withdrawalRepo.save(saque);
      void this.auditLogsService.log({ tenantId: saque.tenantId, userId: requester.sub, action: 'WITHDRAWAL_REJEITADO', resource: 'withdrawal_requests', resourceId: id, metadata: { motivo } });
      return saved;
    });
  }

  async processar(id: string, requester: RequestingUser): Promise<WithdrawalRequest> {
    const saque = await this.findOne(id, requester);
    if (saque.status !== WithdrawalStatus.APROVADO) throw new BadRequestException('Só um saque APROVADO pode ir pra processamento');
    saque.status = WithdrawalStatus.PROCESSANDO;
    saque.processadoEm = new Date();
    return this.repo.save(saque);
  }

  // P7 (hardening): saque administrativo (débito definitivo da carteira) é
  // operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
  async marcarPago(id: string, requester: RequestingUser, mfaCode?: string, ip?: string): Promise<WithdrawalRequest> {
    await assertMfaStepUp(this.mfaService, requester.sub, mfaCode);
    return this.repo.manager.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const txRepo = manager.getRepository(WalletTransaction);
      const withdrawalRepo = manager.getRepository(WithdrawalRequest);

      const saque = await withdrawalRepo.findOne({ where: { id } });
      if (!saque) throw new NotFoundException('Solicitação de saque não encontrada');
      assertTenantAccess(saque.tenantId, requester);
      if (![WithdrawalStatus.APROVADO, WithdrawalStatus.PROCESSANDO].includes(saque.status)) {
        throw new BadRequestException('Só um saque APROVADO ou PROCESSANDO pode ser marcado como pago');
      }
      const wallet = await walletRepo.findOne({ where: { id: saque.walletId }, lock: { mode: 'pessimistic_write' } });
      if (wallet) {
        await walletRepo.update(wallet.id, { balanceBlocked: Number(wallet.balanceBlocked) - Number(saque.amount) });
        await txRepo.save(txRepo.create({
          walletId: wallet.id, tenantId: saque.tenantId, type: TransactionType.SAQUE, amount: saque.amount,
          balanceAfter: Number(wallet.balance),
          status: TransactionStatus.CONCLUIDO, referenceId: saque.id, description: `Saque via Pix: ${saque.pixKey}`,
        }));
      }
      saque.status = WithdrawalStatus.PAGO;
      saque.pagoEm = new Date();
      const saved = await withdrawalRepo.save(saque);
      void this.auditLogsService.log({ tenantId: saque.tenantId, userId: requester.sub, action: 'WITHDRAWAL_PAGO', resource: 'withdrawal_requests', resourceId: id, metadata: { amount: saque.amount }, ip });
      return saved;
    });
  }

  async stats(requester: RequestingUser, tenantId?: string) {
    const scoped = scopedTenantId(requester, tenantId);
    const base = this.repo.createQueryBuilder('w');
    if (scoped) base.where('w.tenant_id = :tenantId', { tenantId: scoped });

    const pendentesStatus = [WithdrawalStatus.SOLICITADO, WithdrawalStatus.EM_ANALISE, WithdrawalStatus.APROVADO, WithdrawalStatus.PROCESSANDO];
    const [pendentes, pagos] = await Promise.all([
      base.clone().andWhere('w.status IN (:...s)', { s: pendentesStatus }).select('COALESCE(SUM(w.amount),0)', 'total').addSelect('COUNT(*)', 'count').getRawOne(),
      base.clone().andWhere('w.status = :s', { s: WithdrawalStatus.PAGO }).select('COALESCE(SUM(w.amount),0)', 'total').addSelect('COUNT(*)', 'count').getRawOne(),
    ]);

    return {
      pendentesValor: Number(pendentes?.total ?? 0), pendentesCount: Number(pendentes?.count ?? 0),
      pagosValor: Number(pagos?.total ?? 0), pagosCount: Number(pagos?.count ?? 0),
    };
  }
}
