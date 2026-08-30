import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { CreateTenantPaymentProviderDto } from './dto/create-tenant-payment-provider.dto';
import { UpdateTenantPaymentProviderDto } from './dto/update-tenant-payment-provider.dto';
import { IntegrationsService } from '../integrations/integrations.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MfaService } from '../auth/mfa.service';
import { assertMfaStepUp } from '../common/utils/mfa-step-up.util';
import { assertTenantAccess, ScopedRequester } from '../common/utils/tenant-scope.util';
import { sanitizeProviderSecrets } from './utils/sanitize-provider.util';

@Injectable()
export class TenantPaymentProvidersService {
  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly repo: Repository<TenantPaymentProvider>,
    private readonly integrationsService: IntegrationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly mfaService: MfaService,
  ) {}

  // Certificação de produção (achado CRÍTICO real — LGPD/Secrets Exposure):
  // `secretKey`/`accessToken`/`webhookSecret`/`certificado`/`chavePix` são
  // colunas criptografadas EM REPOUSO (encryptedColumn, P7) — mas o
  // transformer as DEcriptografa de volta pra texto puro assim que o
  // Repository lê a linha, e list()/create()/update()/testar() devolviam a
  // entidade inteira sem nenhum filtro. Qualquer TENANT_ADMIN/MANAGER/
  // FINANCIAL_ADMIN que abrisse a tela "Gateways" recebia as credenciais reais
  // em texto puro de QUALQUER gateway visível — inclusive `webhookSecret`, o
  // que anula completamente a verificação de assinatura de webhook endurecida
  // em WebhooksService (quem lê a tela consegue forjar uma assinatura
  // perfeita). Nunca retorna o valor de verdade pro cliente — só se está
  // configurado (mesmo padrão já usado em PassengerCardToken, que nunca
  // devolve gatewayToken). 2ª passada: extraído pra sanitizeProviderSecrets()
  // — o mesmo achado existia num segundo lugar (MasterService.onboardFranchise,
  // wizard de franquia), reaproveita a MESMA função em vez de duplicar a lógica.
  private sanitize(provider: TenantPaymentProvider): TenantPaymentProvider {
    return sanitizeProviderSecrets(provider);
  }

  async list(tenantId: string | null): Promise<TenantPaymentProvider[]> {
    const rows = await this.repo.find({ where: { tenantId: tenantId ?? IsNull() }, order: { createdAt: 'DESC' } });
    return rows.map((r) => this.sanitize(r));
  }

  // TD-A05: requester opcional — quando informado, verifica posse de tenant
  // (uma franquia não pode ler/editar/testar/apagar gateway de outra).
  async findOne(id: string, requester?: ScopedRequester): Promise<TenantPaymentProvider> {
    const provider = await this.repo.findOne({ where: { id } });
    if (!provider) throw new NotFoundException('Gateway não encontrado');
    if (requester) assertTenantAccess(provider.tenantId, requester);
    return provider;
  }

  async create(tenantId: string | null, dto: CreateTenantPaymentProviderDto, userId?: string): Promise<TenantPaymentProvider> {
    const provider = this.repo.create({ ...dto, tenantId, servicos: dto.servicos ?? [], status: 'INATIVO' });
    const saved = await this.repo.save(provider);
    void this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action: 'PAYMENT_GATEWAY_CRIACAO', resource: 'tenant_payment_provider', resourceId: saved.id, metadata: { nome: saved.nome, fornecedor: saved.fornecedor } });
    return this.sanitize(saved);
  }

  // P7 (hardening): editar um gateway já configurado ("troca de gateway") é
  // operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
  async update(id: string, dto: UpdateTenantPaymentProviderDto, requester?: ScopedRequester, ip?: string): Promise<TenantPaymentProvider> {
    const userId = requester?.sub;
    await assertMfaStepUp(this.mfaService, userId, dto.mfaCode);
    const atual = await this.findOne(id, requester);
    const { mfaCode: _mfaCode, ...campos } = dto;
    await this.repo.update(id, campos);
    void this.auditLogsService.log({ tenantId: atual.tenantId ?? undefined, userId, action: 'PAYMENT_GATEWAY_EDICAO', resource: 'tenant_payment_provider', resourceId: id, ip });
    return this.sanitize(await this.findOne(id));
  }

  async remove(id: string, requester?: ScopedRequester): Promise<void> {
    const atual = await this.findOne(id, requester);
    await this.repo.delete(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId ?? undefined, userId: requester?.sub, action: 'PAYMENT_GATEWAY_EXCLUSAO', resource: 'tenant_payment_provider', resourceId: id });
  }

  // Reaproveita IntegrationsService.testGateway (mesma checagem real de
  // conectividade já usada pelo wizard de franquia) contra a chave salva.
  async testar(id: string, requester?: ScopedRequester): Promise<TenantPaymentProvider> {
    const provider = await this.findOne(id, requester);
    const chave = provider.secretKey || provider.accessToken || '';
    const resultado = await this.integrationsService.testGateway(provider.fornecedor, chave, provider.ambiente);
    await this.repo.update(id, { status: resultado.valid ? 'ATIVO' : 'ERRO', ultimoTeste: new Date() });
    return this.sanitize(await this.findOne(id));
  }
}
