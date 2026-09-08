import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { CreateTenantPaymentProviderDto } from './dto/create-tenant-payment-provider.dto';
import { UpdateTenantPaymentProviderDto } from './dto/update-tenant-payment-provider.dto';
import { IntegrationsService, TestResult } from '../integrations/integrations.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { assertTenantAccess, ScopedRequester } from '../common/utils/tenant-scope.util';
import { sanitizeProviderSecrets } from './utils/sanitize-provider.util';

@Injectable()
export class TenantPaymentProvidersService {
  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly repo: Repository<TenantPaymentProvider>,
    private readonly integrationsService: IntegrationsService,
    private readonly auditLogsService: AuditLogsService,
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

  // Editar um gateway segue a mesma trava de criar/excluir: papel de gestão
  // (RolesGuard no controller) + posse do tenant (assertTenantAccess via
  // findOne). A confirmação de senha acontece no cliente (ConfirmarSenhaModal),
  // igual ao cadastro. Toda edição é auditada (PAYMENT_GATEWAY_EDICAO).
  async update(id: string, dto: UpdateTenantPaymentProviderDto, requester?: ScopedRequester, ip?: string): Promise<TenantPaymentProvider> {
    const userId = requester?.sub;
    const atual = await this.findOne(id, requester);
    // Campos de credencial vazios/mascarados não sobrescrevem o valor já salvo —
    // a tela devolve "••••••••" como placeholder do que está configurado.
    const MASK = '••••••••';
    const campos: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dto)) {
      if (k === 'mfaCode') continue;
      if (['secretKey', 'accessToken', 'webhookSecret', 'certificado', 'chavePix'].includes(k) && (v === '' || v === MASK || v == null)) continue;
      campos[k] = v;
    }
    if (Object.keys(campos).length > 0) await this.repo.update(id, campos);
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
  async testar(id: string, requester?: ScopedRequester): Promise<{ provider: TenantPaymentProvider; teste: TestResult }> {
    const provider = await this.findOne(id, requester);
    const chave = provider.secretKey || provider.accessToken || '';
    // Diagnóstico real quando a tela mostra só "ERRO": sem chave salva o teste
    // nem chega no provedor — devolve a causa em vez de um erro genérico.
    const teste = chave
      ? await this.integrationsService.testGateway(provider.fornecedor, chave, provider.ambiente)
      : { valid: false, message: 'Nenhuma Secret Key / Access Token salvo neste gateway — edite o gateway e informe a credencial.' };
    await this.repo.update(id, { status: teste.valid ? 'ATIVO' : 'ERRO', ultimoTeste: new Date() });
    return { provider: this.sanitize(await this.findOne(id)), teste };
  }
}
