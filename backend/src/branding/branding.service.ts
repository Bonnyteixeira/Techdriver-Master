import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Tenant, TenantType } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { nomeArquivoSeguro, validarImagemDataUrl } from '../common/utils/imagem-segura.util';
import { UpdateBrandingDto } from './dto/update-branding.dto';
import { BrandAsset, TipoBrandAsset } from './entities/brand-asset.entity';

export interface BrandingPayload {
  tenantId:       string;
  /** Nome da operação (Tenant.name) — referência, não editável aqui. */
  tenantName:     string;
  tenantType:     TenantType;
  /** Minha Marca é exclusiva de operações White Label. */
  whiteLabel:     boolean;
  appName:        string | null;
  logoUrl:        string | null;
  iconUrl:        string | null;
  splashUrl:      string | null;
  primaryColor:   string;
  secondaryColor: string;
  accentColor:    string | null;
  fontFamily:     string;
  /** White Label: o Painel dos usuários da operação também usa esta marca. */
  painelUsaMarca: boolean;
  slug:           string;
}

export interface HistoricoMarcaItem {
  id: string;
  em: Date;
  autor: string | null;
  camposAlterados: string[];
  diff: Record<string, { de: unknown; para: unknown }>;
}

/** Imagens da marca: até 2 MB (logo/ícone/splash de app não precisam de mais). */
export const BRAND_ASSET_MAX_BYTES = 2 * 1024 * 1024;
export const urlPublicaDoBrandAsset = (id: string) => `/api/v1/branding/public/assets/${id}`;
const MSG_EXCLUSIVO_WL = 'Minha Marca é exclusiva de operações White Label — esta operação usa a marca da rede.';

@Injectable()
export class BrandingService {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(BrandAsset)
    private readonly assetRepo: Repository<BrandAsset>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditLogsService: AuditLogsService,
    private readonly storage: StorageService,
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
    'primaryColor', 'secondaryColor', 'accentColor', 'fontFamily', 'painelUsaMarca',
  ];

  // RN-WL-005: toda alteração visual deve ser versionada → registrada via
  // AuditLog COM o diff (auditoria Minha Marca — MM-06: antes o log não
  // registrava quais campos mudaram nem os valores).
  //
  // `exigirWhiteLabel`: o autosserviço Minha Marca (PATCH /branding) só vale
  // para operação White Label. A Matriz, pela aba de marca do Detalhes da
  // franquia (PATCH /master/tenants/:id/branding), continua configurando
  // qualquer tipo de operação — por isso a regra é opcional aqui.
  async update(tenantId: string, userId: string, dto: UpdateBrandingDto, opts: { exigirWhiteLabel?: boolean } = {}): Promise<BrandingPayload> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant não encontrado');
    if (opts.exigirWhiteLabel) this.assertWhiteLabel(tenant);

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

  /**
   * Envia logo, ícone ou splash (Minha Marca — só White Label). Valida tamanho,
   * tipo real pelos bytes e antivírus; guarda no StorageService e devolve a
   * URL pública curta para gravar no campo da marca (o salvar continua sendo
   * o PATCH auditado — enviar a imagem não altera a marca sozinho).
   */
  async enviarImagem(tenantId: string, tipo: TipoBrandAsset, dataUrl: string, nome: string | undefined, userId: string | undefined) {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant não encontrado');
    this.assertWhiteLabel(tenant);

    const imagem = await validarImagemDataUrl(dataUrl, BRAND_ASSET_MAX_BYTES);
    const nomeLimpo = nomeArquivoSeguro(nome, tipo.toLowerCase());
    const stored = await this.storage.upload({ dataUrl: imagem.dataUrl, fileName: nomeLimpo, mimeType: imagem.mime, folder: `marca/${tenantId}` });
    const salvo = await this.assetRepo.save(this.assetRepo.create({
      tenantId, tipo, nome: nomeLimpo, mime: imagem.mime, tamanho: imagem.buffer.length,
      url: stored.url, storageKey: stored.key, provider: stored.provider, enviadoPor: userId ?? null,
    }));

    void this.auditLogsService.log({
      tenantId, userId, action: 'BRANDING_ASSET_UPLOADED', resource: 'tenants', resourceId: tenantId,
      metadata: { tipo, assetId: salvo.id, nome: nomeLimpo, tamanho: salvo.tamanho },
    });

    return { id: salvo.id, tipo, nome: nomeLimpo, mime: salvo.mime, tamanho: salvo.tamanho, url: urlPublicaDoBrandAsset(salvo.id) };
  }

  /** Bytes (provider local) ou redirecionamento (s3) da imagem — rota pública por id. */
  async arquivo(id: string): Promise<{ mime: string; buffer?: Buffer; redirect?: string }> {
    const asset = await this.assetRepo.createQueryBuilder('a').addSelect('a.url').where('a.id = :id', { id }).getOne();
    if (!asset) throw new NotFoundException('Imagem não encontrada.');
    if (asset.provider === 's3') return { mime: asset.mime, redirect: asset.url };
    const base64 = /^data:[^;,]+;base64,(.*)$/s.exec(asset.url)?.[1] ?? '';
    return { mime: asset.mime, buffer: Buffer.from(base64, 'base64') };
  }

  /** Histórico de alterações da marca (RN-WL-005), do mais recente, com o nome de quem alterou. */
  async historico(tenantId: string, limite = 30): Promise<HistoricoMarcaItem[]> {
    const { data } = await this.auditLogsService.findAll({ tenantId, resource: 'tenants', actions: ['BRANDING_UPDATED'], limit: limite });
    const ids = [...new Set(data.map((l) => l.userId).filter(Boolean))] as string[];
    const usuarios = ids.length ? await this.userRepo.find({ where: { id: In(ids) }, select: { id: true, name: true } }) : [];
    const nomes = new Map(usuarios.map((u) => [u.id, u.name]));
    return data
      .map((l) => {
        const meta = (l.metadata ?? {}) as { camposAlterados?: string[]; diff?: HistoricoMarcaItem['diff'] };
        return {
          id: l.id,
          em: l.createdAt,
          autor: l.userId ? nomes.get(l.userId) ?? null : null,
          camposAlterados: meta.camposAlterados ?? [],
          diff: meta.diff ?? {},
        };
      })
      .filter((h) => h.camposAlterados.length > 0); // "salvar sem mudar nada" não é versão
  }

  private assertWhiteLabel(tenant: Tenant) {
    if (tenant.tenantType !== TenantType.WHITE_LABEL) throw new ForbiddenException(MSG_EXCLUSIVO_WL);
  }

  private toPayload(tenant: Tenant): BrandingPayload {
    return {
      tenantId:       tenant.id,
      tenantName:     tenant.name,
      tenantType:     tenant.tenantType,
      whiteLabel:     tenant.tenantType === TenantType.WHITE_LABEL,
      appName:        tenant.appName   ?? tenant.name,
      logoUrl:        tenant.logoUrl   ?? null,
      iconUrl:        tenant.iconUrl   ?? null,
      splashUrl:      tenant.splashUrl ?? null,
      primaryColor:   tenant.primaryColor,
      secondaryColor: tenant.secondaryColor,
      accentColor:    tenant.accentColor ?? null,
      fontFamily:     tenant.fontFamily,
      painelUsaMarca: !!tenant.painelUsaMarca,
      slug:           tenant.slug,
    };
  }
}
