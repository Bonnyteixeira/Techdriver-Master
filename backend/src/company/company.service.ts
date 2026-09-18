import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanySocialLink, SocialNetwork } from './entities/company-social-link.entity';
import { AppVersion, AppPlatform } from './entities/app-version.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { JuridicoDocumento, TipoJuridicoDocumento } from '../juridico-documentos/entities/juridico-documento.entity';
import { UpsertCompanyProfileDto } from './dto/upsert-company-profile.dto';
import { UpsertSocialLinkDto } from './dto/upsert-social-link.dto';
import { UpsertAppVersionDto } from './dto/upsert-app-version.dto';
import { assertTenantAccess, ScopedRequester } from '../common/utils/tenant-scope.util';
import { Role } from '../roles/roles.enum';

// Papéis "Matriz" pro escopo deste módulo — mesmo conjunto usado no
// resolveScope do controller (COMPANY_ADMIN_ROLES inclui TENANT_ADMIN/MANAGER,
// que aqui são papel de franquia, não admin).
const COMPANY_MATRIZ_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN];

export interface AboutPolicy {
  id: string;
  /** "Termos de Uso", "Política de Privacidade", "Política de Segurança", "LGPD"... */
  tipo: string;
  versao: string | null;
  data: string | null;
  /** Texto integral, quando cadastrado no Painel Master. */
  conteudo: string | null;
  /** Documento anexado (PDF etc.) — o app oferece abrir quando não há texto. */
  temArquivo: boolean;
  arquivoNome: string | null;
}

@Injectable()
export class CompanyService {
  constructor(
    @InjectRepository(CompanyProfile) private readonly profileRepo: Repository<CompanyProfile>,
    @InjectRepository(CompanySocialLink) private readonly socialRepo: Repository<CompanySocialLink>,
    @InjectRepository(AppVersion) private readonly versionRepo: Repository<AppVersion>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
    @InjectRepository(Tenant) private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(JuridicoDocumento) private readonly juridicoRepo: Repository<JuridicoDocumento>,
  ) {}

  // Mesmo contrato do HelpArticlesService.resolveMotorista — tenantId nunca
  // vem do cliente, sempre do motorista dono do JWT.
  async resolveMotorista(userId: string): Promise<{ id: string; tenantId: string }> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    return { id: motorista.id, tenantId: motorista.tenantId };
  }

  // Espelha resolveMotorista — tela "Sobre" do app passageiro
  // (company-passenger.controller.ts). Rejeita com o mesmo NotFoundException
  // (nunca cai silenciosamente pro tenant global) quando o userId não tem
  // Passageiro vinculado.
  async resolvePassageiro(userId: string): Promise<{ id: string; tenantId: string }> {
    const passageiro = await this.passageiroRepo.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    return { id: passageiro.id, tenantId: passageiro.tenantId };
  }

  /** Perfil da franquia se existir; senão o padrão da Matriz (tenant_id NULL). */
  async resolveProfile(tenantId: string | null): Promise<CompanyProfile | null> {
    if (tenantId) {
      const own = await this.profileRepo.findOne({ where: { tenantId } });
      if (own) return own;
    }
    return this.profileRepo.findOne({ where: { tenantId: IsNull() } });
  }

  /**
   * Links da franquia se ela tiver cadastrado algum; senão os da Matriz.
   * Substituição em bloco, nunca mesclagem — ver comentário na entidade.
   */
  async resolveSocialLinks(tenantId: string | null): Promise<CompanySocialLink[]> {
    const order = { ordem: 'ASC', rede: 'ASC' } as const;
    if (tenantId) {
      const own = await this.socialRepo.find({ where: { tenantId, ativo: true }, order });
      if (own.length > 0) return own;
    }
    return this.socialRepo.find({ where: { tenantId: IsNull(), ativo: true }, order });
  }

  /**
   * Termos e políticas vigentes do tenant, lidos de `juridico_documentos`
   * (tipo TERMO, ativo=true) — a mesma tabela que o Painel Master já
   * administra em Jurídico & Contratos → Termos e Políticas. Nada é duplicado
   * aqui: só é lido e traduzido para o formato que o app consome.
   */
  async resolvePolicies(tenantId: string): Promise<AboutPolicy[]> {
    const rows = await this.juridicoRepo.find({
      where: { tenantId, tipo: TipoJuridicoDocumento.TERMO, ativo: true },
      order: { createdAt: 'DESC' },
    });
    return rows.map((row) => {
      const meta = (row.metadata ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        tipo: (meta.tipoTermo as string) ?? row.titulo,
        versao: (meta.versao as string) ?? null,
        data: (meta.data as string) ?? null,
        conteudo: (meta.conteudo as string) ?? null,
        temArquivo: Boolean(row.arquivoBase64),
        arquivoNome: row.arquivoNome,
      };
    });
  }

  /** Conteúdo de um termo específico — usado pela tela de leitura do app. */
  async getPolicy(id: string, tenantId: string): Promise<AboutPolicy & { arquivoBase64: string | null }> {
    const row = await this.juridicoRepo.findOne({ where: { id, tenantId, tipo: TipoJuridicoDocumento.TERMO } });
    if (!row) throw new NotFoundException('Documento não encontrado');
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      tipo: (meta.tipoTermo as string) ?? row.titulo,
      versao: (meta.versao as string) ?? null,
      data: (meta.data as string) ?? null,
      conteudo: (meta.conteudo as string) ?? null,
      temArquivo: Boolean(row.arquivoBase64),
      arquivoNome: row.arquivoNome,
      arquivoBase64: row.arquivoBase64,
    };
  }

  /**
   * Payload completo da tela Sobre. Uma chamada só: a tela é uma leitura
   * única e sequencial, então N requisições separadas só multiplicariam a
   * latência e o número de estados de erro parciais a tratar no app.
   */
  async getAboutForDriver(userId: string, plataforma?: AppPlatform, versao?: string, build?: string) {
    const { tenantId } = await this.resolveMotorista(userId);
    return this.buildAboutPayload(tenantId, plataforma, versao, build);
  }

  // Mesmo payload, resolvido a partir do Passageiro dono do JWT — ver
  // company-passenger.controller.ts.
  async getAboutForPassenger(userId: string, plataforma?: AppPlatform, versao?: string, build?: string) {
    const { tenantId } = await this.resolvePassageiro(userId);
    return this.buildAboutPayload(tenantId, plataforma, versao, build);
  }

  private async buildAboutPayload(tenantId: string, plataforma?: AppPlatform, versao?: string, build?: string) {
    const [profile, social, policies, tenant] = await Promise.all([
      this.resolveProfile(tenantId),
      this.resolveSocialLinks(tenantId),
      this.resolvePolicies(tenantId),
      this.tenantRepo.findOne({ where: { id: tenantId } }),
    ]);

    // "Data da versão": casada com o binário que o app informou ter.
    let versionInfo: { dataLancamento: string; notas: string | null } | null = null;
    if (plataforma && versao && build) {
      const row = await this.versionRepo.findOne({ where: { plataforma, versao, build } });
      if (row) versionInfo = { dataLancamento: row.dataLancamento, notas: row.notas };
    }

    return {
      institucional: {
        descricao: profile?.descricao ?? null,
        missao: profile?.missao ?? null,
        tecnologiaItens: profile?.tecnologiaItens ?? [],
        segurancaItens: profile?.segurancaItens ?? [],
        certificacoes: profile?.certificacoes ?? [],
        licenciamentoTexto: profile?.licenciamentoTexto ?? null,
        copyrightTexto: profile?.copyrightTexto ?? null,
      },
      contato: {
        telefone: profile?.contatoTelefone ?? null,
        whatsapp: profile?.contatoWhatsapp ?? null,
        email: profile?.contatoEmail ?? null,
        website: profile?.contatoWebsite ?? null,
      },
      redesSociais: social.map((s) => ({ rede: s.rede, url: s.url })),
      politicas: policies,
      // Consome o tenant que já existe (BR-ABOUT-006) — nada é duplicado.
      operacao: tenant
        ? {
            nome: tenant.name,
            cidade: tenant.city ?? null,
            estado: tenant.state ?? null,
            tipo: tenant.tenantType,
            dataAdesao: tenant.createdAt,
          }
        : null,
      versao: versionInfo,
    };
  }

  // ─── Administração (Painel Master) ──────────────────────────────────────

  async upsertProfile(dto: UpsertCompanyProfileDto): Promise<CompanyProfile> {
    const tenantId = dto.tenantId ?? null;
    const existing = tenantId
      ? await this.profileRepo.findOne({ where: { tenantId } })
      : await this.profileRepo.findOne({ where: { tenantId: IsNull() } });
    const merged = this.profileRepo.create({ ...(existing ?? {}), ...dto, tenantId });
    return this.profileRepo.save(merged);
  }

  async findProfile(tenantId?: string): Promise<CompanyProfile | null> {
    return tenantId
      ? this.profileRepo.findOne({ where: { tenantId } })
      : this.profileRepo.findOne({ where: { tenantId: IsNull() } });
  }

  async listSocialLinks(tenantId?: string): Promise<CompanySocialLink[]> {
    return this.socialRepo.find({
      where: { tenantId: tenantId ?? IsNull() },
      order: { ordem: 'ASC', rede: 'ASC' },
    });
  }

  async upsertSocialLink(dto: UpsertSocialLinkDto): Promise<CompanySocialLink> {
    const tenantId = dto.tenantId ?? null;
    const existing = await this.socialRepo.findOne({
      where: { tenantId: tenantId ?? IsNull(), rede: dto.rede },
    });
    const merged = this.socialRepo.create({ ...(existing ?? {}), ...dto, tenantId });
    return this.socialRepo.save(merged);
  }

  // Achado real (Auditoria Enterprise Platinum): não havia checagem alguma
  // de posse — TENANT_ADMIN/MANAGER (papéis de franquia, incluídos em
  // COMPANY_ADMIN_ROLES) conseguiam excluir o link de rede social de
  // QUALQUER outro tenant (ou o link global da Matriz) só sabendo o UUID.
  async removeSocialLink(id: string, requester: ScopedRequester): Promise<void> {
    const row = await this.socialRepo.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Link não encontrado');
    assertTenantAccess(row.tenantId, requester, { adminRoles: COMPANY_MATRIZ_ROLES });
    await this.socialRepo.remove(row);
  }

  async listVersions(plataforma?: AppPlatform): Promise<AppVersion[]> {
    return this.versionRepo.find({
      where: plataforma ? { plataforma } : {},
      order: { dataLancamento: 'DESC' },
    });
  }

  async upsertVersion(dto: UpsertAppVersionDto): Promise<AppVersion> {
    const existing = await this.versionRepo.findOne({
      where: { plataforma: dto.plataforma, versao: dto.versao, build: dto.build },
    });
    const merged = this.versionRepo.create({ ...(existing ?? {}), ...dto });
    return this.versionRepo.save(merged);
  }

  async removeVersion(id: string): Promise<void> {
    const row = await this.versionRepo.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Versão não encontrada');
    await this.versionRepo.remove(row);
  }

  /** Redes disponíveis — o Painel Master monta o seletor a partir daqui. */
  listNetworks(): SocialNetwork[] {
    return Object.values(SocialNetwork);
  }
}
