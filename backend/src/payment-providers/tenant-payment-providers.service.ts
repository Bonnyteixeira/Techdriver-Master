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

@Injectable()
export class TenantPaymentProvidersService {
  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly repo: Repository<TenantPaymentProvider>,
    private readonly integrationsService: IntegrationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly mfaService: MfaService,
  ) {}

  async list(tenantId: string | null): Promise<TenantPaymentProvider[]> {
    return this.repo.find({ where: { tenantId: tenantId ?? IsNull() }, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<TenantPaymentProvider> {
    const provider = await this.repo.findOne({ where: { id } });
    if (!provider) throw new NotFoundException('Gateway não encontrado');
    return provider;
  }

  async create(tenantId: string | null, dto: CreateTenantPaymentProviderDto, userId?: string): Promise<TenantPaymentProvider> {
    const provider = this.repo.create({ ...dto, tenantId, servicos: dto.servicos ?? [], status: 'INATIVO' });
    const saved = await this.repo.save(provider);
    void this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action: 'PAYMENT_GATEWAY_CRIACAO', resource: 'tenant_payment_provider', resourceId: saved.id, metadata: { nome: saved.nome, fornecedor: saved.fornecedor } });
    return saved;
  }

  // P7 (hardening): editar um gateway já configurado ("troca de gateway") é
  // operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
  async update(id: string, dto: UpdateTenantPaymentProviderDto, userId?: string, ip?: string): Promise<TenantPaymentProvider> {
    await assertMfaStepUp(this.mfaService, userId, dto.mfaCode);
    const atual = await this.findOne(id);
    const { mfaCode: _mfaCode, ...campos } = dto;
    await this.repo.update(id, campos);
    void this.auditLogsService.log({ tenantId: atual.tenantId ?? undefined, userId, action: 'PAYMENT_GATEWAY_EDICAO', resource: 'tenant_payment_provider', resourceId: id, ip });
    return this.findOne(id);
  }

  async remove(id: string, userId?: string): Promise<void> {
    const atual = await this.findOne(id);
    await this.repo.delete(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId ?? undefined, userId, action: 'PAYMENT_GATEWAY_EXCLUSAO', resource: 'tenant_payment_provider', resourceId: id });
  }

  // Reaproveita IntegrationsService.testGateway (mesma checagem real de
  // conectividade já usada pelo wizard de franquia) contra a chave salva.
  async testar(id: string): Promise<TenantPaymentProvider> {
    const provider = await this.findOne(id);
    const chave = provider.secretKey || provider.accessToken || '';
    const resultado = await this.integrationsService.testGateway(provider.fornecedor, chave, provider.ambiente);
    await this.repo.update(id, { status: resultado.valid ? 'ATIVO' : 'ERRO', ultimoTeste: new Date() });
    return this.findOne(id);
  }
}
