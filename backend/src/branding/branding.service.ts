import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpdateBrandingDto } from './dto/update-branding.dto';

export interface BrandingPayload {
  tenantId:       string;
  appName:        string | null;
  logoUrl:        string | null;
  iconUrl:        string | null;
  splashUrl:      string | null;
  primaryColor:   string;
  secondaryColor: string;
  accentColor:    string | null;
  fontFamily:     string;
  slug:           string;
}

@Injectable()
export class BrandingService {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findByTenantId(tenantId: string): Promise<BrandingPayload> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant não encontrado');
    return this.toPayload(tenant);
  }

  // Endpoint público — app/painel carrega marca pelo slug sem auth (doc/8)
  async findBySlug(slug: string): Promise<BrandingPayload> {
    const tenant = await this.tenantRepo.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException('Operação não encontrada');
    return this.toPayload(tenant);
  }

  // Campos de branding que podem ser alterados por este serviço — barreira
  // extra de segurança sobre o `whitelist` do ValidationPipe: mesmo que o DTO
  // um dia ganhe um campo a mais por engano, só estes chegam ao UPDATE.
  private static readonly CAMPOS_BRANDING: (keyof UpdateBrandingDto & keyof Tenant)[] = [
    'appName', 'logoUrl', 'iconUrl', 'splashUrl',
    'primaryColor', 'secondaryColor', 'accentColor', 'fontFamily',
  ];

  // RN-WL-005: toda alteração visual deve ser versionada → registrada via
  // AuditLog COM o diff (auditoria Minha Marca — MM-06: antes o log não
  // registrava quais campos mudaram nem os valores).
  async update(tenantId: string, userId: string, dto: UpdateBrandingDto): Promise<BrandingPayload> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant não encontrado');

    const patch: Partial<Tenant> = {};
    const diff: Record<string, { de: unknown; para: unknown }> = {};
    const dtoRec = dto as unknown as Record<string, unknown>;
    const tenantRec = tenant as unknown as Record<string, unknown>;
    for (const campo of BrandingService.CAMPOS_BRANDING) {
      const novo = dtoRec[campo];
      if (novo === undefined) continue;
      (patch as Record<string, unknown>)[campo] = novo;
      if (tenantRec[campo] !== novo) {
        diff[campo] = { de: tenantRec[campo] ?? null, para: novo };
      }
    }

    if (Object.keys(patch).length > 0) {
      await this.tenantRepo.update(tenantId, patch);
    }

    void this.auditLogsService.log({
      tenantId,
      userId,
      action: 'BRANDING_UPDATED',
      resource: 'tenants',
      resourceId: tenantId,
      metadata: {
        camposAlterados: Object.keys(diff),
        diff,
      },
    });

    const updated = await this.tenantRepo.findOne({ where: { id: tenantId } });
    return this.toPayload(updated!);
  }

  private toPayload(tenant: Tenant): BrandingPayload {
    return {
      tenantId:       tenant.id,
      appName:        tenant.appName   ?? tenant.name,
      logoUrl:        tenant.logoUrl   ?? null,
      iconUrl:        tenant.iconUrl   ?? null,
      splashUrl:      tenant.splashUrl ?? null,
      primaryColor:   tenant.primaryColor,
      secondaryColor: tenant.secondaryColor,
      accentColor:    tenant.accentColor ?? null,
      fontFamily:     tenant.fontFamily,
      slug:           tenant.slug,
    };
  }
}
