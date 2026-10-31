import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverBankAccount } from './entities/driver-bank-account.entity';
import { DriverPixKey, PixKeyType } from './entities/driver-pix-key.entity';
import { normalizarChavePix, validarContaBancaria } from '../common/utils/conta-recebimento.util';
import { Motorista } from './entities/motorista.entity';
import { CreateBankAccountDto } from './dto/create-bank-account.dto';
import { UpdateBankAccountDto } from './dto/update-bank-account.dto';
import { CreatePixKeyDto } from './dto/create-pix-key.dto';
import { UpdatePixKeyDto } from './dto/update-pix-key.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { NotificationsService } from '../notifications/notifications.service';

// Formas de Recebimento — Contas Bancárias + Chaves Pix, várias por
// motorista, uma marcada Principal de cada tipo (BR-REC-003/004). Sempre
// resolve o motorista pelo JWT (nunca por id vindo do cliente) — mesmo
// cuidado de findMinhas()/resolveMotoristaPeloUsuario() já usado em
// corridas.service.ts/wallets.service.ts (BR-REC-001/002).
@Injectable()
export class DriverPaymentMethodsService {
  constructor(
    @InjectRepository(DriverBankAccount)
    private readonly bankRepo: Repository<DriverBankAccount>,
    @InjectRepository(DriverPixKey)
    private readonly pixRepo: Repository<DriverPixKey>,
    @InjectRepository(Motorista)
    private readonly motoristasRepo: Repository<Motorista>,
    private readonly auditLogsService: AuditLogsService,
    private readonly siemService: SiemService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async resolveMotorista(userId: string): Promise<Motorista> {
    const motorista = await this.motoristasRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return motorista;
  }

  // BR-REC-007/008 — toda mutação gera auditoria + log de segurança (SIEM) +
  // notificação in-app, mesmo trio já usado em outros fluxos financeiros
  // sensíveis do backend (ver MotoristasService.notify()).
  private registrarAlteracao(motorista: Motorista, action: string, metadata: Record<string, unknown>): void {
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId: motorista.userId ?? undefined,
      action, resource: 'driver_payment_method', resourceId: motorista.id, metadata,
    });
    void this.siemService.emit({
      tenantId: motorista.tenantId, userId: motorista.userId ?? undefined,
      action: SiemAction.PAYMENT_METHOD_CHANGED, metadata: { ...metadata, action },
    });
  }

  private notificar(motorista: Motorista, title: string, body: string): void {
    if (!motorista.userId) return;
    void this.notificationsService.create(motorista.userId, motorista.tenantId, title, body, undefined, motorista.id, 'payment_method');
  }

  // BR-REC-009/010 — nunca deixar o motorista sem nenhuma forma de
  // recebimento (conta OU Pix, contadas juntas).
  private async assertNaoUltimaForma(driverId: string): Promise<void> {
    const [bankCount, pixCount] = await Promise.all([
      this.bankRepo.count({ where: { driverId } }),
      this.pixRepo.count({ where: { driverId } }),
    ]);
    if (bankCount + pixCount <= 1) {
      throw new BadRequestException('Não é possível excluir a última forma de recebimento cadastrada');
    }
  }

  // Ao excluir a forma principal, promove a mais antiga restante — prioriza
  // o mesmo tipo que foi excluído, senão o outro tipo — pra nunca ficar sem
  // principal com saldo pra sacar (BR-REC-005/006).
  private async promoverNovaPrincipal(driverId: string, tipoOrigem: 'bank' | 'pix'): Promise<void> {
    const ordem: ('bank' | 'pix')[] = tipoOrigem === 'bank' ? ['bank', 'pix'] : ['pix', 'bank'];
    for (const tipo of ordem) {
      if (tipo === 'bank') {
        const c = await this.bankRepo.findOne({ where: { driverId }, order: { createdAt: 'ASC' } });
        if (c) { await this.bankRepo.update(c.id, { isPrincipal: true }); return; }
      } else {
        const c = await this.pixRepo.findOne({ where: { driverId }, order: { createdAt: 'ASC' } });
        if (c) { await this.pixRepo.update(c.id, { isPrincipal: true }); return; }
      }
    }
  }

  // ─── Contas Bancárias ───────────────────────────────────────────────────

  async listBankAccounts(userId: string): Promise<DriverBankAccount[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.bankRepo.find({ where: { driverId: motorista.id }, order: { isPrincipal: 'DESC', createdAt: 'ASC' } });
  }

  // Conta de recebimento (repasses/saques automáticos): o gateway exige código
  // do banco (COMPE), agência, conta, titular e CPF válidos — validado aqui no
  // servidor (o app também valida, mas o servidor nunca confia nisso).
  private validarConta(c: { bankCode?: string | null; agency?: string | null; account?: string | null; accountDigit?: string | null; holderName?: string | null; holderCpf?: string | null }): void {
    try {
      validarContaBancaria(c, true);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }

  private normalizarPix(keyType: string, keyValue: string): { keyType: PixKeyType; keyValue: string } {
    try {
      const n = normalizarChavePix(keyType, keyValue);
      return { keyType: n.tipo as PixKeyType, keyValue: n.valor };
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }

  async createBankAccount(userId: string, dto: CreateBankAccountDto): Promise<DriverBankAccount> {
    const motorista = await this.resolveMotorista(userId);
    this.validarConta(dto);
    const existentes = await this.bankRepo.count({ where: { driverId: motorista.id } });
    const conta = await this.bankRepo.save(this.bankRepo.create({
      tenantId: motorista.tenantId,
      driverId: motorista.id,
      bankCode: dto.bankCode?.trim() ?? null,
      bankName: dto.bankName,
      accountType: dto.accountType,
      agency: dto.agency.trim(),
      account: dto.account.trim(),
      accountDigit: dto.accountDigit?.trim() || null,
      holderName: dto.holderName.trim(),
      holderCpf: dto.holderCpf.replace(/\D/g, ''),
      isPrincipal: existentes === 0,
    }));
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_BANK_ACCOUNT_CREATED', { id: conta.id, bankName: conta.bankName });
    this.notificar(motorista, 'Nova conta bancária cadastrada', `${conta.bankName} foi adicionada às suas formas de recebimento.`);
    return conta;
  }

  private async findOwnBankAccount(driverId: string, id: string): Promise<DriverBankAccount> {
    const conta = await this.bankRepo.findOne({ where: { id } });
    if (!conta || conta.driverId !== driverId) throw new NotFoundException('Conta bancária não encontrada');
    return conta;
  }

  async updateBankAccount(userId: string, id: string, dto: UpdateBankAccountDto): Promise<DriverBankAccount> {
    const motorista = await this.resolveMotorista(userId);
    const conta = await this.findOwnBankAccount(motorista.id, id);
    // Valida o resultado FINAL (dados atuais + alteração), nunca só o trecho alterado.
    const final = { ...conta, ...dto };
    this.validarConta(final);
    await this.bankRepo.update(id, {
      ...dto,
      ...(dto.holderCpf !== undefined ? { holderCpf: dto.holderCpf.replace(/\D/g, '') } : {}),
      ...(dto.holderName !== undefined ? { holderName: dto.holderName.trim() } : {}),
    });
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_BANK_ACCOUNT_UPDATED', { id });
    this.notificar(motorista, 'Conta bancária atualizada', `Os dados de ${conta.bankName} foram alterados.`);
    return this.findOwnBankAccount(motorista.id, id);
  }

  async deleteBankAccount(userId: string, id: string): Promise<void> {
    const motorista = await this.resolveMotorista(userId);
    const conta = await this.findOwnBankAccount(motorista.id, id);
    await this.assertNaoUltimaForma(motorista.id);
    await this.bankRepo.delete(id);
    if (conta.isPrincipal) await this.promoverNovaPrincipal(motorista.id, 'bank');
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_BANK_ACCOUNT_DELETED', { id, bankName: conta.bankName });
    this.notificar(motorista, 'Conta bancária removida', `${conta.bankName} foi removida das suas formas de recebimento.`);
  }

  async definirContaPrincipal(userId: string, id: string): Promise<DriverBankAccount> {
    const motorista = await this.resolveMotorista(userId);
    const conta = await this.findOwnBankAccount(motorista.id, id);
    await this.bankRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(DriverBankAccount);
      await repo.update({ driverId: motorista.id }, { isPrincipal: false });
      await repo.update(id, { isPrincipal: true });
    });
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_BANK_ACCOUNT_SET_PRINCIPAL', { id });
    this.notificar(motorista, 'Conta principal alterada', `${conta.bankName} agora é sua conta principal de recebimento.`);
    return this.findOwnBankAccount(motorista.id, id);
  }

  // ─── Chaves Pix ─────────────────────────────────────────────────────────

  async listPixKeys(userId: string): Promise<DriverPixKey[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.pixRepo.find({ where: { driverId: motorista.id }, order: { isPrincipal: 'DESC', createdAt: 'ASC' } });
  }

  async createPixKey(userId: string, dto: CreatePixKeyDto): Promise<DriverPixKey> {
    const motorista = await this.resolveMotorista(userId);
    const normalizada = this.normalizarPix(dto.keyType, dto.keyValue);
    const existentes = await this.pixRepo.count({ where: { driverId: motorista.id } });
    const chave = await this.pixRepo.save(this.pixRepo.create({
      tenantId: motorista.tenantId,
      driverId: motorista.id,
      keyType: normalizada.keyType,
      keyValue: normalizada.keyValue,
      isPrincipal: existentes === 0,
    }));
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_PIX_KEY_CREATED', { id: chave.id, keyType: chave.keyType });
    this.notificar(motorista, 'Nova chave Pix cadastrada', 'Uma nova chave Pix foi adicionada às suas formas de recebimento.');
    return chave;
  }

  private async findOwnPixKey(driverId: string, id: string): Promise<DriverPixKey> {
    const chave = await this.pixRepo.findOne({ where: { id } });
    if (!chave || chave.driverId !== driverId) throw new NotFoundException('Chave Pix não encontrada');
    return chave;
  }

  async updatePixKey(userId: string, id: string, dto: UpdatePixKeyDto): Promise<DriverPixKey> {
    const motorista = await this.resolveMotorista(userId);
    const atual = await this.findOwnPixKey(motorista.id, id);
    const normalizada = this.normalizarPix(dto.keyType ?? atual.keyType, dto.keyValue ?? atual.keyValue);
    await this.pixRepo.update(id, normalizada);
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_PIX_KEY_UPDATED', { id });
    this.notificar(motorista, 'Chave Pix atualizada', 'Uma das suas chaves Pix foi alterada.');
    return this.findOwnPixKey(motorista.id, id);
  }

  async deletePixKey(userId: string, id: string): Promise<void> {
    const motorista = await this.resolveMotorista(userId);
    const chave = await this.findOwnPixKey(motorista.id, id);
    await this.assertNaoUltimaForma(motorista.id);
    await this.pixRepo.delete(id);
    if (chave.isPrincipal) await this.promoverNovaPrincipal(motorista.id, 'pix');
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_PIX_KEY_DELETED', { id, keyType: chave.keyType });
    this.notificar(motorista, 'Chave Pix removida', 'Uma chave Pix foi removida das suas formas de recebimento.');
  }

  async definirPixPrincipal(userId: string, id: string): Promise<DriverPixKey> {
    const motorista = await this.resolveMotorista(userId);
    await this.findOwnPixKey(motorista.id, id);
    await this.pixRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(DriverPixKey);
      await repo.update({ driverId: motorista.id }, { isPrincipal: false });
      await repo.update(id, { isPrincipal: true });
    });
    this.registrarAlteracao(motorista, 'PAYMENT_METHOD_PIX_KEY_SET_PRINCIPAL', { id });
    this.notificar(motorista, 'Chave Pix principal alterada', 'Sua chave Pix principal de recebimento foi atualizada.');
    return this.findOwnPixKey(motorista.id, id);
  }
}
