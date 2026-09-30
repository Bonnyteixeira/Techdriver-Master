import { executarComoRede } from '../common/rls/rls-context';
import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { PassengerPixKey } from '../security/entities/passenger-pix-key.entity';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { TenantPaymentProvider } from '../payment-providers/entities/tenant-payment-provider.entity';
import { PaymentProviderCredentials } from '../payment-providers/interfaces/payment-provider.interface';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { CreatePassengerPixKeyDto } from './dto/create-passenger-pix-key.dto';
import { UpdatePassengerPixKeyDto } from './dto/update-passenger-pix-key.dto';
import { TokenizeCardDto } from './dto/tokenize-card.dto';
import { PagamentoMetodo } from '../corridas/entities/corrida.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { NotificationsService } from '../notifications/notifications.service';

// Formas de Pagamento do passageiro (Onboarding Etapa 05, BR-PASS-011) —
// mesmo padrão de DriverPaymentMethodsService: sempre resolve o passageiro
// pelo JWT (nunca por id vindo do cliente).
@Injectable()
export class PassengerPaymentMethodsService {
  constructor(
    @InjectRepository(PassengerPixKey)
    private readonly pixRepo: Repository<PassengerPixKey>,
    @InjectRepository(PassengerCardToken)
    private readonly cardRepo: Repository<PassengerCardToken>,
    @InjectRepository(Passageiro)
    private readonly passageirosRepo: Repository<Passageiro>,
    @InjectRepository(TenantPaymentProvider)
    private readonly providersRepo: Repository<TenantPaymentProvider>,
    private readonly asaasAdapter: AsaasAdapter,
    private readonly auditLogsService: AuditLogsService,
    private readonly siemService: SiemService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async resolvePassageiro(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageirosRepo.findOne({ where: { userId } });
    if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return passageiro;
  }

  private registrarAlteracao(passageiro: Passageiro, action: string, metadata: Record<string, unknown>): void {
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId: passageiro.userId ?? undefined,
      action, resource: 'passenger_payment_method', resourceId: passageiro.id, metadata,
    });
    void this.siemService.emit({
      tenantId: passageiro.tenantId, userId: passageiro.userId ?? undefined,
      action: SiemAction.PAYMENT_METHOD_CHANGED, metadata: { ...metadata, action },
    });
  }

  private notificar(passageiro: Passageiro, title: string, body: string): void {
    if (!passageiro.userId) return;
    void this.notificationsService.create(passageiro.userId, passageiro.tenantId, title, body, undefined, passageiro.id, 'payment_method');
  }

  // ─── Visão geral ────────────────────────────────────────────────────────

  async listAll(userId: string): Promise<{
    aceitaDinheiro: boolean; metodoPagamentoPadrao: PagamentoMetodo | null;
    pixKeys: PassengerPixKey[]; cards: Omit<PassengerCardToken, 'gatewayToken'>[];
  }> {
    const passageiro = await this.resolvePassageiro(userId);
    const [pixKeys, cards] = await Promise.all([
      this.pixRepo.find({ where: { passengerId: passageiro.id }, order: { isPrincipal: 'DESC', createdAt: 'ASC' } }),
      this.cardRepo.find({ where: { passengerId: passageiro.id }, order: { isPrincipal: 'DESC', createdAt: 'ASC' } }),
    ]);
    // gatewayToken nunca sai do backend, nem mascarado — só o service interno
    // (cobrança) lê a coluna. Removido explicitamente de toda resposta.
    const cardsSemToken = cards.map(({ gatewayToken: _gatewayToken, ...rest }) => rest);
    return {
      aceitaDinheiro: passageiro.aceitaDinheiro,
      metodoPagamentoPadrao: passageiro.metodoPagamentoPadrao,
      pixKeys,
      cards: cardsSemToken,
    };
  }

  // ─── Método padrão (Tela Forma de Pagamento — Seção 1) ───────────────────
  // Só persiste um método que o passageiro REALMENTE consegue usar agora —
  // nunca marca CARTAO_* sem cartão salvo nem DINHEIRO sem aceitar dinheiro
  // (evita a tela mostrar "padrão: Visa final 1234" pra um cartão que já foi
  // excluído, por exemplo). PIX e CARTEIRA_DIGITAL sempre disponíveis: Pix é
  // sempre uma cobrança dinâmica (não depende de nenhuma chave salva) e a
  // Carteira só precisa existir, não precisa ter saldo no momento da escolha.
  async setMetodoPagamentoPadrao(userId: string, metodo: PagamentoMetodo): Promise<{ metodoPagamentoPadrao: PagamentoMetodo }> {
    const passageiro = await this.resolvePassageiro(userId);

    if (metodo === PagamentoMetodo.CARTAO_CREDITO || metodo === PagamentoMetodo.CARTAO_DEBITO) {
      const temCartao = await this.cardRepo.count({ where: { passengerId: passageiro.id } });
      if (temCartao === 0) throw new BadRequestException('Cadastre um cartão antes de defini-lo como método padrão.');
    }
    if (metodo === PagamentoMetodo.DINHEIRO && !passageiro.aceitaDinheiro) {
      throw new BadRequestException('Ative "aceito pagar em dinheiro" antes de definir Dinheiro como método padrão.');
    }

    await this.passageirosRepo.update(passageiro.id, { metodoPagamentoPadrao: metodo });
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_DEFAULT_UPDATED', { metodo });
    return { metodoPagamentoPadrao: metodo };
  }

  // ─── Dinheiro ───────────────────────────────────────────────────────────

  async setCashPreference(userId: string, aceitaDinheiro: boolean): Promise<{ aceitaDinheiro: boolean }> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.passageirosRepo.update(passageiro.id, { aceitaDinheiro });
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_CASH_PREFERENCE_UPDATED', { aceitaDinheiro });
    return { aceitaDinheiro };
  }

  // ─── Chaves Pix (só reembolso/estorno/cashback) ────────────────────────

  async listPixKeys(userId: string): Promise<PassengerPixKey[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.pixRepo.find({ where: { passengerId: passageiro.id }, order: { isPrincipal: 'DESC', createdAt: 'ASC' } });
  }

  async createPixKey(userId: string, dto: CreatePassengerPixKeyDto): Promise<PassengerPixKey> {
    const passageiro = await this.resolvePassageiro(userId);
    const existentes = await this.pixRepo.count({ where: { passengerId: passageiro.id } });
    const chave = await this.pixRepo.save(this.pixRepo.create({
      tenantId: passageiro.tenantId,
      passengerId: passageiro.id,
      keyType: dto.keyType,
      keyValue: dto.keyValue,
      isPrincipal: existentes === 0,
    }));
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_PIX_KEY_CREATED', { id: chave.id, keyType: chave.keyType });
    this.notificar(passageiro, 'Nova chave Pix cadastrada', 'Sua chave Pix para reembolsos foi cadastrada.');
    return chave;
  }

  private async findOwnPixKey(passengerId: string, id: string): Promise<PassengerPixKey> {
    const chave = await this.pixRepo.findOne({ where: { id } });
    if (!chave || chave.passengerId !== passengerId) throw new NotFoundException('Chave Pix não encontrada');
    return chave;
  }

  async updatePixKey(userId: string, id: string, dto: UpdatePassengerPixKeyDto): Promise<PassengerPixKey> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.findOwnPixKey(passageiro.id, id);
    await this.pixRepo.update(id, { ...dto });
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_PIX_KEY_UPDATED', { id });
    return this.findOwnPixKey(passageiro.id, id);
  }

  async deletePixKey(userId: string, id: string): Promise<void> {
    const passageiro = await this.resolvePassageiro(userId);
    const chave = await this.findOwnPixKey(passageiro.id, id);
    await this.pixRepo.delete(id);
    if (chave.isPrincipal) {
      const proxima = await this.pixRepo.findOne({ where: { passengerId: passageiro.id }, order: { createdAt: 'ASC' } });
      if (proxima) await this.pixRepo.update(proxima.id, { isPrincipal: true });
    }
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_PIX_KEY_DELETED', { id, keyType: chave.keyType });
    this.notificar(passageiro, 'Chave Pix removida', 'Uma chave Pix foi removida da sua conta.');
  }

  async definirPixPrincipal(userId: string, id: string): Promise<PassengerPixKey> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.findOwnPixKey(passageiro.id, id);
    await this.pixRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(PassengerPixKey);
      await repo.update({ passengerId: passageiro.id }, { isPrincipal: false });
      await repo.update(id, { isPrincipal: true });
    });
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_PIX_KEY_SET_PRINCIPAL', { id });
    return this.findOwnPixKey(passageiro.id, id);
  }

  // ─── Cartão tokenizado ──────────────────────────────────────────────────

  // Resolve o TenantPaymentProvider ASAAS ativo do tenant, caindo pro
  // default global (tenantId NULL) se a franquia não tiver o próprio —
  // mesma filosofia de merge global+override já usada em SettingsService/
  // PaymentRouterService. Independente do Payment Routing Engine (que
  // resolve por contexto de negócio + método de pagamento pra COBRANÇA) —
  // tokenizar um cartão não é uma cobrança, é cadastro de meio de pagamento.
  private async resolveAsaasProvider(tenantId: string): Promise<TenantPaymentProvider> {
    let provider = await this.providersRepo.findOne({ where: { tenantId, fornecedor: 'ASAAS', status: 'ATIVO' } });
    if (!provider) {
      // RLS Fase C: gateway de REDE (tenant_id NULL, com credenciais) é invisível
      // ao contexto do passageiro — elevação declarada só para este fallback.
      provider = await executarComoRede('pagamentos:gateway-de-rede-tokenizacao',
        () => this.providersRepo.findOne({ where: { tenantId: IsNull(), fornecedor: 'ASAAS', status: 'ATIVO' } }));
    }
    if (!provider) throw new BadRequestException('Nenhum gateway de pagamento configurado para tokenização de cartão');
    return provider;
  }

  private credentialsOf(provider: TenantPaymentProvider): PaymentProviderCredentials {
    return {
      ambiente: provider.ambiente,
      publicKey: provider.publicKey,
      secretKey: provider.secretKey,
      accessToken: provider.accessToken,
      webhookSecret: provider.webhookSecret,
      certificado: provider.certificado,
      chavePix: provider.chavePix,
    };
  }

  async listCards(userId: string): Promise<Omit<PassengerCardToken, 'gatewayToken'>[]> {
    const passageiro = await this.resolvePassageiro(userId);
    const cards = await this.cardRepo.find({ where: { passengerId: passageiro.id }, order: { isPrincipal: 'DESC', createdAt: 'ASC' } });
    return cards.map(({ gatewayToken: _gatewayToken, ...rest }) => rest);
  }

  async tokenizeCard(userId: string, dto: TokenizeCardDto, remoteIp?: string): Promise<Omit<PassengerCardToken, 'gatewayToken'>> {
    const passageiro = await this.resolvePassageiro(userId);
    const provider = await this.resolveAsaasProvider(passageiro.tenantId);

    // Reaproveita o gatewayCustomerId de um cartão anterior no mesmo
    // provedor, em vez de criar um customer novo no Asaas a cada cartão.
    const cartaoExistente = await this.cardRepo.findOne({
      where: { passengerId: passageiro.id, tenantPaymentProviderId: provider.id },
      order: { createdAt: 'ASC' },
    });

    const resultado = await this.asaasAdapter.tokenizeCard(this.credentialsOf(provider), {
      customerId: cartaoExistente?.gatewayCustomerId,
      customerName: passageiro.name,
      customerDocument: passageiro.cpf,
      customerEmail: passageiro.email,
      holderName: dto.holderName,
      number: dto.number,
      expiryMonth: dto.expiryMonth,
      expiryYear: dto.expiryYear,
      ccv: dto.ccv,
      remoteIp: remoteIp ?? '0.0.0.0',
    });

    const brand = resultado.creditCardBrand;
    const last4 = resultado.creditCardNumber?.slice(-4) ?? dto.number.slice(-4);
    const existentes = await this.cardRepo.count({ where: { passengerId: passageiro.id } });

    const card = await this.cardRepo.save(this.cardRepo.create({
      tenantId: passageiro.tenantId,
      passengerId: passageiro.id,
      tenantPaymentProviderId: provider.id,
      gatewayCustomerId: resultado.customerId,
      gatewayToken: resultado.creditCardToken,
      brand,
      last4,
      holderName: dto.holderName,
      tipo: dto.tipo,
      expMonth: Number(dto.expiryMonth),
      expYear: Number(dto.expiryYear),
      isPrincipal: existentes === 0,
    }));

    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_CARD_TOKENIZED', { id: card.id, brand, last4 });
    this.notificar(passageiro, 'Novo cartão cadastrado', `Cartão ${brand ?? ''} final ${last4} adicionado às suas formas de pagamento.`);

    const { gatewayToken: _gatewayToken, ...semToken } = card;
    return semToken;
  }

  private async findOwnCard(passengerId: string, id: string): Promise<PassengerCardToken> {
    const card = await this.cardRepo.findOne({ where: { id } });
    if (!card || card.passengerId !== passengerId) throw new NotFoundException('Cartão não encontrado');
    return card;
  }

  async deleteCard(userId: string, id: string): Promise<void> {
    const passageiro = await this.resolvePassageiro(userId);
    const card = await this.findOwnCard(passageiro.id, id);
    await this.cardRepo.delete(id);
    if (card.isPrincipal) {
      const proximo = await this.cardRepo.findOne({ where: { passengerId: passageiro.id }, order: { createdAt: 'ASC' } });
      if (proximo) await this.cardRepo.update(proximo.id, { isPrincipal: true });
    }
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_CARD_DELETED', { id, brand: card.brand, last4: card.last4 });
    this.notificar(passageiro, 'Cartão removido', `Cartão ${card.brand ?? ''} final ${card.last4} foi removido da sua conta.`);
  }

  async definirCartaoPrincipal(userId: string, id: string): Promise<Omit<PassengerCardToken, 'gatewayToken'>> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.findOwnCard(passageiro.id, id);
    await this.cardRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(PassengerCardToken);
      await repo.update({ passengerId: passageiro.id }, { isPrincipal: false });
      await repo.update(id, { isPrincipal: true });
    });
    this.registrarAlteracao(passageiro, 'PAYMENT_METHOD_CARD_SET_PRINCIPAL', { id });
    const card = await this.findOwnCard(passageiro.id, id);
    const { gatewayToken: _gatewayToken, ...semToken } = card;
    return semToken;
  }
}
