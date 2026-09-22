import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ModuleRef } from '@nestjs/core';
import { Repository } from 'typeorm';
import { Tenant, TenantStatus, TenantType } from './entities/tenant.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { UsersService } from '../users/users.service';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CancelamentoMotivo } from '../corridas/entities/corrida.entity';
// Só o TIPO — um import de valor aqui (`import { CorridasService } from
// '../corridas/corridas.service'`) quebrou em runtime: cria um ciclo de
// require() do Node (tenants.service → corridas.service → motoristas.module
// → ... → tenants novamente) que deixava MotoristasService com uma
// dependência `undefined` no boot (Nest: "argument at index [13]..."),
// mesmo sem TenantsModule.imports:[CorridasModule] no grafo do Nest — o
// problema é do Node/CommonJS, não do Nest. Ver require() tardio dentro de
// cancelarCorridasPendentes(), resolvido só depois do app já ter bootado.
import type { CorridasService } from '../corridas/corridas.service';
// Só o TIPO, mesmo raciocínio do import de CorridasService acima —
// ReferralsModule não importa TenantsModule (usa Tenant/User só via
// TypeOrmModule.forFeature), então isto não é estritamente um ciclo de
// require() hoje, mas TenantsModule é @Global() e carrega muito cedo no boot;
// resolver via ModuleRef.get(..., {strict:false}) em runtime (mesmo padrão já
// usado abaixo pra CorridasService) evita depender da ordem de inicialização
// dos dois módulos.
import type { ReferralsService } from '../referrals/referrals.service';

// Exportada (não só método privado) pra ser reaproveitada por MasterService
// no onboarding transacional de franquia (P6) sem duplicar a lógica de slug.
export function generateTenantSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantsRepository: Repository<Tenant>,
    @InjectRepository(ServiceCategory)
    private readonly serviceCategoriesRepository: Repository<ServiceCategory>,
    private readonly siemService: SiemService,
    private readonly usersService: UsersService,
    private readonly auditLogsService: AuditLogsService,
    private readonly moduleRef: ModuleRef,
  ) {}

  // Gate 7 (Production Readiness): decisão de produto pra corridas em curso
  // quando uma franquia é suspensa/bloqueada — BUSCANDO_MOTORISTA (e todo
  // estágio anterior ao embarque) é cancelado automaticamente, já que nenhum
  // passageiro está fisicamente no veículo ainda; EM_ANDAMENTO NUNCA é
  // interrompida à força (deixa terminar normalmente) — só suspend()/block()
  // já bloqueiam corrida NOVA (tenant fora de ATIVO cai fora do fluxo de
  // criação). Best-effort: nunca deixa uma falha aqui impedir a suspensão/
  // bloqueio em si (a ação principal já foi persistida antes desta chamada).
  private async cancelarCorridasPendentes(tenantId: string, motivo: 'TENANT_SUSPENDED' | 'TENANT_BLOCKED'): Promise<void> {
    try {
      // require() tardio (não no topo do arquivo) — ver comentário no import
      // de tipo acima. Chamado bem depois do boot, quando o cache de módulos
      // do Node já tem corridas.service.ts completo, sem ciclo.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { CorridasService } = require('../corridas/corridas.service') as { CorridasService: new (...args: unknown[]) => CorridasService };
      const corridasService = this.moduleRef.get(CorridasService, { strict: false });
      const n = await corridasService.cancelarPendentesDoTenant(tenantId, CancelamentoMotivo.FRANQUIA_SUSPENSA);
      if (n > 0) {
        void this.auditLogsService.log({
          tenantId, action: `${motivo}_CORRIDAS_CANCELADAS`,
          resource: 'corridas', resourceId: tenantId,
          metadata: { quantidade: n },
        });
      }
    } catch (err) {
      // Nunca deixa a suspensão/bloqueio falhar por causa disto.
      this.logger.warn(`Falha ao cancelar corridas pendentes do tenant ${tenantId}: ${(err as Error).message}`);
    }
  }

  // require() tardio (não no topo do arquivo) — mesmo raciocínio do
  // getCorridasService acima: evita qualquer risco de ciclo do Node/CommonJS
  // entre TenantsModule (@Global()) e ReferralsModule. `moduleRef.get(...)`
  // lança SÍNCRONO quando o provider não existe no container (ex.: testes
  // unitários de TenantsService, que não montam ReferralsModule) — devolve
  // `null` em vez de deixar o throw escapar antes de quem chama conseguir
  // encadear `.catch()`, mesmo espírito best-effort do resto do arquivo.
  private getReferralsService(): ReferralsService | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ReferralsService } = require('../referrals/referrals.service') as { ReferralsService: new (...args: unknown[]) => ReferralsService };
      return this.moduleRef.get(ReferralsService, { strict: false });
    } catch {
      return null;
    }
  }

  // RN (doc/BUSINESS_RULES.md §4 — "uma cidade = uma franquia"): antes desta
  // checagem, nada no serviço nem no banco impedia cadastrar duas franquias
  // na mesma cidade. Escopo deliberado a `tenantType = FRANQUIA` — unidade
  // própria e White Label não competem pelo mesmo território de franquia.
  // Comparação case-insensitive (sem normalizar acento — mesmo nível de
  // normalização já usado no resto do projeto, ver generateSlug). Backup real
  // contra corrida de concorrência: índice único parcial no banco (mesmo
  // par de colunas, mesmo escopo), que vira ConflictException no catch do 23505.
  private async assertCidadeUnica(
    city: string | null | undefined,
    state: string | null | undefined,
    tenantType: TenantType | undefined,
    excludeId?: string,
  ): Promise<void> {
    if (tenantType !== TenantType.FRANQUIA) return;
    if (!city || !state) return;
    const q = this.tenantsRepository
      .createQueryBuilder('tenant')
      .where('tenant.tenant_type = :franquia', { franquia: TenantType.FRANQUIA })
      .andWhere('tenant.deleted_at IS NULL')
      .andWhere('LOWER(tenant.city) = LOWER(:city)', { city })
      .andWhere('LOWER(tenant.state) = LOWER(:state)', { state });
    if (excludeId) q.andWhere('tenant.id != :excludeId', { excludeId });
    const existing = await q.getOne();
    if (existing) {
      throw new ConflictException(`Já existe uma franquia operando em ${city}/${state} — a plataforma permite apenas uma franquia por cidade.`);
    }
  }

  private generateSlug(name: string): string {
    return generateTenantSlug(name);
  }

  async findAll(status?: TenantStatus, page = 1, limit = 20) {
    const query = this.tenantsRepository.createQueryBuilder('tenant').where('tenant.deleted_at IS NULL');
    if (status) query.andWhere('tenant.status = :status', { status });
    const total = await query.getCount();
    const data = await query.skip((page - 1) * limit).take(limit).orderBy('tenant.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Lookup em lote (não lança se algum id não existir) — usado por módulos que
  // resolvem nome de franquia por referência em vez de denormalizar a coluna
  // (ex.: Mapa de Calor, mesmo padrão de CitiesService.findByIds).
  async findByIds(ids: string[]): Promise<Tenant[]> {
    if (ids.length === 0) return [];
    return this.tenantsRepository.createQueryBuilder('tenant').where('tenant.id IN (:...ids)', { ids: [...new Set(ids)] }).getMany();
  }

  async findOne(id: string): Promise<Tenant> {
    const tenant = await this.tenantsRepository.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Operação não encontrada');
    return tenant;
  }

  async findBySlug(slug: string): Promise<Tenant> {
    const tenant = await this.tenantsRepository.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException('Operação não encontrada');
    return tenant;
  }

  async create(dto: CreateTenantDto): Promise<Tenant> {
    const slug = this.generateSlug(dto.name);
    const existing = await this.tenantsRepository.findOne({ where: { slug } });
    if (existing) throw new ConflictException('Já existe uma operação com este nome');
    if (dto.document) {
      const cnpjExistente = await this.tenantsRepository.findOne({ where: { document: dto.document } });
      if (cnpjExistente) throw new ConflictException('Já existe uma operação cadastrada com este CNPJ/documento.');
    }
    await this.assertCidadeUnica(dto.city, dto.state, dto.tenantType);
    // codigoIndicacao é transiente (Indique e Ganhe Franquia→Franquia) — nunca
    // vira coluna direta, resolvido à parte depois do save (precisa do id novo).
    const { codigoIndicacao, ...dadosTenant } = dto;
    const tenant = this.tenantsRepository.create({ ...dadosTenant, slug });
    let salvo: Tenant;
    try {
      salvo = await this.tenantsRepository.save(tenant);
    } catch (err: any) {
      if (err.code === '23505' && err.constraint === 'idx_tenants_uma_cidade_uma_franquia') {
        throw new ConflictException(`Já existe uma franquia operando em ${dto.city}/${dto.state} — a plataforma permite apenas uma franquia por cidade.`);
      }
      if (err.code === '23505' && err.constraint === 'idx_tenants_cnpj_unico') {
        throw new ConflictException('Já existe uma operação cadastrada com este CNPJ/documento.');
      }
      // Fechamento pra produção (2026-09-22) — achado real de concorrência
      // (Passo 2, teste 3): o pre-check de slug (linha ~168) só evita a
      // colisão no caso não-concorrente. Duas criações simultâneas com o
      // mesmo `name` (slug igual) passam as duas pelo pre-check antes de
      // qualquer uma commitar, e a que perde a corrida batia na constraint
      // de slug sem tratamento — 500 cru em vez de erro claro. Reproduzido
      // ao vivo: 2 POST /master/tenants simultâneos com o mesmo nome, um
      // 201, o outro "Erro interno do servidor" (UQ_2310ecc5cb8be427097154b18fc).
      if (err.code === '23505' && err.constraint === 'UQ_2310ecc5cb8be427097154b18fc') {
        throw new ConflictException('Já existe uma operação com este nome.');
      }
      throw err;
    }
    if (codigoIndicacao) {
      // Best-effort — um typo no código (ou ReferralsService indisponível,
      // ex.: contexto de teste unitário) não pode travar o cadastro da franquia.
      let vinculado = false;
      await this.getReferralsService()?.registrarIndicacaoFranquia(codigoIndicacao, salvo.id).then(
        () => { vinculado = true; },
        (err) => this.logger.warn(`Falha ao registrar indicação de franquia (tenant ${salvo.id}): ${(err as Error).message}`),
      );
      // registrarIndicacaoFranquia grava referredByTenantId direto no banco —
      // `salvo` (em memória) ficaria desatualizado sem este refetch.
      if (vinculado) return this.findOne(salvo.id);
    }
    return salvo;
  }

  async update(id: string, dto: UpdateTenantDto, requesterId?: string): Promise<Tenant> {
    const atual = await this.findOne(id);
    const cityFinal = dto.city ?? atual.city;
    const stateFinal = dto.state ?? atual.state;
    const tipoFinal = dto.tenantType ?? atual.tenantType;
    await this.assertCidadeUnica(cityFinal, stateFinal, tipoFinal, id);
    try {
      await this.tenantsRepository.update(id, dto);
    } catch (err: any) {
      if (err.code === '23505' && err.constraint === 'idx_tenants_uma_cidade_uma_franquia') {
        throw new ConflictException(`Já existe uma franquia operando em ${cityFinal}/${stateFinal} — a plataforma permite apenas uma franquia por cidade.`);
      }
      throw err;
    }
    const depois = await this.findOne(id);
    // TD-M15 (Remediação Go-Live): edição de franquia (renome, enabledModules,
    // billing, status) agora deixa trilha em audit_logs — antes só activate()/
    // markUnderReview() eram auditados; update/suspend/block não.
    const camposSensiveis = ['status', 'enabledModules', 'name', 'tenantType'] as const;
    const diff: Record<string, { de: unknown; para: unknown }> = {};
    for (const c of camposSensiveis) {
      if (dto[c] !== undefined && JSON.stringify((atual as any)[c]) !== JSON.stringify((depois as any)[c])) {
        diff[c] = { de: (atual as any)[c], para: (depois as any)[c] };
      }
    }
    void this.auditLogsService.log({
      tenantId: id, userId: requesterId, action: 'TENANT_UPDATED', resource: 'tenants', resourceId: id,
      metadata: { camposAlterados: Object.keys(dto), diff },
    }).catch(() => undefined);
    return depois;
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.tenantsRepository.softDelete(id);
  }

  // Ciclo de vida de uma franquia na TechDriver — CADASTRO ≠ OPERAÇÃO:
  //
  //   PENDENTE            Matriz cadastrou (wizard). O painel da franquia já é
  //                       acessível (o admin criado no onboarding faz login
  //                       normalmente — auth só barra SUSPENSO/BLOQUEADO/
  //                       ENCERRADO). O franqueado configura a PRÓPRIA operação:
  //                       categorias, tarifas, motoristas, financeiro, marca...
  //                       Nada disso é criado no cadastro Master de propósito.
  //   EM_ANALISE          (opcional) franquia sinaliza pronta / Matriz analisando.
  //   ATIVO               ativação OPERACIONAL — homologada pela Matriz. Só aqui
  //                       a cidade entra em GET /public/franchise-locations e o
  //                       app passa a oferecê-la a passageiros/motoristas.
  //
  // Checklist de prontidão pra ativação operacional de uma FRANQUIA — mesma
  // regra usada por activate() (bloqueio) e exposta como consulta pro painel
  // da franquia ("o que ainda falta?") e pra Matriz (pré-voo da homologação).
  // Unidade própria / White Label não passam por isto → sempre `ready: true`.
  async getActivationReadiness(id: string): Promise<{ ready: boolean; missing: string[]; checks: Record<string, boolean> }> {
    const tenant = await this.findOne(id);
    if (tenant.tenantType !== TenantType.FRANQUIA) {
      return { ready: true, missing: [], checks: {} };
    }
    const temCidade = !!tenant.city?.trim() && !!tenant.state?.trim();
    const categoriasAtivas = await this.serviceCategoriesRepository.count({ where: { tenantId: id, active: true } });
    const temCategoria = categoriasAtivas > 0;

    const missing: string[] = [];
    if (!temCidade) missing.push('Cidade e estado da franquia');
    if (!temCategoria) missing.push('Ao menos uma categoria de corrida ativa (configurada no painel da franquia)');

    return { ready: missing.length === 0, missing, checks: { cidadeEstado: temCidade, categoriaAtiva: temCategoria } };
  }

  // ATIVAÇÃO OPERACIONAL. Para FRANQUIA exige o checklist mínimo de
  // getActivationReadiness — antes disso dava pra "ativar" uma franquia
  // fantasma (sem cidade → invisível no app; sem categoria → o passageiro
  // escolhe a cidade e trava) e a Matriz não tinha como perceber.
  async activate(id: string, requesterId?: string): Promise<Tenant> {
    const tenant = await this.findOne(id);

    if (tenant.tenantType === TenantType.FRANQUIA) {
      const { ready, checks } = await this.getActivationReadiness(id);
      if (!ready && !checks.cidadeEstado) {
        throw new BadRequestException(
          'Defina a cidade e o estado da franquia antes da ativação operacional — sem isso ela não aparece no app para os passageiros.',
        );
      }
      if (!ready && !checks.categoriaAtiva) {
        throw new BadRequestException(
          'A franquia ainda não configurou nenhuma categoria de corrida ativa. Essa configuração é feita no painel da própria franquia — a ativação operacional fica bloqueada até existir ao menos uma, senão o passageiro seleciona a cidade mas não consegue solicitar corridas.',
        );
      }
    }

    await this.tenantsRepository.update(id, { status: TenantStatus.ATIVO, suspensionReason: null });
    void this.auditLogsService.log({
      tenantId: id,
      userId: requesterId,
      action: 'TENANT_ACTIVATED',
      resource: 'tenants',
      resourceId: id,
      metadata: { previousStatus: tenant.status, tenantType: tenant.tenantType, city: tenant.city, state: tenant.state },
    });

    // Indique e Ganhe — Franquia→Franquia: só ATIVO (homologação operacional
    // real) conta como indicação bem-sucedida — ver referrals.service.ts.
    // Best-effort: nunca desfaz a ativação em si.
    void this.getReferralsService()?.avaliarIndicacaoFranquiaSeElegivel(id).catch((err) => {
      this.logger.warn(`Falha ao avaliar indicação de franquia na ativação do tenant ${id}: ${(err as Error).message}`);
    });

    return this.findOne(id);
  }

  // Franquia sinaliza que terminou a configuração e quer homologação da
  // Matriz — PENDENTE/EM_ANALISE → EM_ANALISE (idempotente). Não exige o
  // checklist completo de propósito: a franquia pode pedir cedo, e a resposta
  // devolve o que ainda falta pra Matriz decidir. Ativar de fato continua
  // sendo ação exclusiva da Matriz (activate()).
  async markUnderReview(id: string, requesterId?: string): Promise<{ tenant: Tenant; readiness: Awaited<ReturnType<TenantsService['getActivationReadiness']>> }> {
    const tenant = await this.findOne(id);
    if (tenant.tenantType !== TenantType.FRANQUIA) {
      throw new BadRequestException('Homologação de operação só se aplica a franquias.');
    }
    if (![TenantStatus.PENDENTE, TenantStatus.EM_ANALISE].includes(tenant.status)) {
      throw new BadRequestException(`Não é possível solicitar homologação de uma franquia com status ${tenant.status}.`);
    }
    if (tenant.status !== TenantStatus.EM_ANALISE) {
      await this.tenantsRepository.update(id, { status: TenantStatus.EM_ANALISE });
    }
    void this.auditLogsService.log({
      tenantId: id, userId: requesterId, action: 'TENANT_HOMOLOGATION_REQUESTED', resource: 'tenants', resourceId: id,
    });
    const readiness = await this.getActivationReadiness(id);
    return { tenant: await this.findOne(id), readiness };
  }

  async suspend(id: string, reason: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, { status: TenantStatus.SUSPENSO, suspensionReason: reason });
    // P5 (hardening): sem isso, um usuário já logado da franquia continuava
    // renovando a sessão via refresh token indefinidamente — "suspender" era
    // cosmético pra quem já estava dentro.
    await this.usersService.invalidateRefreshTokensByTenant(id);
    void this.siemService.emit({ tenantId: id, action: SiemAction.TENANT_SUSPENDED, metadata: { reason } });
    // Gate 7: sem isto, corridas BUSCANDO_MOTORISTA/MOTORISTA_ACEITO/etc. do
    // tenant continuavam rodando normalmente após a suspensão (achado real
    // da auditoria enterprise) — best-effort, nunca bloqueia a suspensão.
    void this.cancelarCorridasPendentes(id, 'TENANT_SUSPENDED');
    return this.findOne(id);
  }

  async block(id: string, reason: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, { status: TenantStatus.BLOQUEADO, suspensionReason: reason });
    await this.usersService.invalidateRefreshTokensByTenant(id);
    void this.siemService.emit({ tenantId: id, action: SiemAction.TENANT_BLOCKED, metadata: { reason } });
    void this.cancelarCorridasPendentes(id, 'TENANT_BLOCKED');
    return this.findOne(id);
  }
}
