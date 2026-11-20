import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { HOLDING_SLUG, Tenant, TenantType } from '../tenants/entities/tenant.entity';
import { TransferFranchiseOwnershipDto } from './dto/transfer-franchise-ownership.dto';
import { UpdateFranchiseWizardDto } from './dto/update-franchise-wizard.dto';
import { BillingType } from '../billing-plans/entities/driver-billing-plan.entity';
import { DriverSubscription } from '../billing-plans/entities/driver-subscription.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { generateTenantSlug } from '../tenants/tenants.service';
import { FranchiseeRoyalty, RoyaltyType } from '../franchisees/entities/franchisee-royalty.entity';
import { DriverBillingPlan } from '../billing-plans/entities/driver-billing-plan.entity';
import { TenantPaymentProvider } from '../payment-providers/entities/tenant-payment-provider.entity';
import { Setting } from '../settings/entities/setting.entity';
import { User, UserStatus } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';
import { hashPassword } from '../common/utils/password.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EmailService } from '../email/email.service';
import { CreateFranchiseOnboardingDto } from './dto/create-franchise-onboarding.dto';
import { sanitizeProviderSecrets } from '../payment-providers/utils/sanitize-provider.util';
import { ReferralsService } from '../referrals/referrals.service';

// P6 (hardening) — achado da auditoria: o wizard de franquia (frontend,
// `Cadastro.tsx` `ativarFranquia`) orquestrava ~6 chamadas HTTP sequenciais
// independentes (createFranchise → configurarRoyalty → billingPlansService.create
// → putTenantSettings → gateways → createFranchiseAdmin). Uma falha no meio
// (ex.: e-mail do admin já cadastrado, timeout de rede) deixava tenant/royalty/
// planos/gateways já criados como órfãos no banco, sem nenhum usuário
// administrador — e reenviar o formulário duplicava o tenant.
//
// `onboardFranchise()` é o endpoint composto que substitui essa orquestração:
// tudo roda dentro de uma ÚNICA transação de banco (`DataSource.transaction`).
// Qualquer erro em qualquer etapa reverte TUDO — nenhum registro parcial fica
// para trás. A lógica de negócio (slug/CNPJ/cidade únicos) é replicada aqui
// deliberadamente em vez de chamar TenantsService.create() porque os serviços
// existentes não são transaction-aware (usam seu próprio repositório
// injetado, não o `manager` desta transação) — duplicação pequena e
// documentada, não descuido.
@Injectable()
export class MasterService {
  private readonly logger = new Logger(MasterService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService,
    private readonly emailService: EmailService,
    private readonly referralsService: ReferralsService,
  ) {}

  async onboardFranchise(dto: CreateFranchiseOnboardingDto, requesterId?: string): Promise<{
    tenant: Tenant;
    royalty: FranchiseeRoyalty | null;
    billingPlans: DriverBillingPlan[];
    gateways: TenantPaymentProvider[];
    adminUserId: string;
    painelUrl: string;
    adminEmail: string;
    welcomeEmailSent: boolean;
  }> {
    const result = await this.dataSource.transaction(async (manager: EntityManager) => {
      const tenantRepo = manager.getRepository(Tenant);
      const royaltyRepo = manager.getRepository(FranchiseeRoyalty);
      const planRepo = manager.getRepository(DriverBillingPlan);
      const gatewayRepo = manager.getRepository(TenantPaymentProvider);
      const settingRepo = manager.getRepository(Setting);
      const userRepo = manager.getRepository(User);

      // ─── 1. Tenant ──────────────────────────────────────────────────────
      const tenantDto = dto.tenant;
      const slug = generateTenantSlug(tenantDto.name);
      if (await tenantRepo.findOne({ where: { slug } })) {
        throw new ConflictException('Já existe uma operação com este nome');
      }
      if (tenantDto.document && (await tenantRepo.findOne({ where: { document: tenantDto.document } }))) {
        throw new ConflictException('Já existe uma operação cadastrada com este CNPJ/documento.');
      }
      const tenantType = tenantDto.tenantType ?? TenantType.FRANQUIA;
      if (tenantType === TenantType.FRANQUIA && tenantDto.city && tenantDto.state) {
        const conflito = await tenantRepo
          .createQueryBuilder('tenant')
          .where('tenant.tenant_type = :franquia', { franquia: TenantType.FRANQUIA })
          .andWhere('tenant.deleted_at IS NULL')
          .andWhere('LOWER(tenant.city) = LOWER(:city)', { city: tenantDto.city })
          .andWhere('LOWER(tenant.state) = LOWER(:state)', { state: tenantDto.state })
          .getOne();
        if (conflito) {
          throw new ConflictException(`Já existe uma franquia operando em ${tenantDto.city}/${tenantDto.state} — a plataforma permite apenas uma franquia por cidade.`);
        }
      }
      const tenant = await tenantRepo.save(tenantRepo.create({ ...tenantDto, tenantType, slug }));

      // ─── 2. Royalty (contrato comercial franquia↔Matriz) ────────────────
      let royalty: FranchiseeRoyalty | null = null;
      if (dto.royalty) {
        royalty = await royaltyRepo.save(
          royaltyRepo.create({ tenantId: tenant.id, royaltyType: dto.royalty.royaltyType ?? RoyaltyType.PERCENTUAL, ...dto.royalty }),
        );
      }

      // ─── 3. Planos de cobrança do motorista (uma franquia pode oferecer
      // mais de um modelo — ex.: Assinatura + Diária, só um `active`) ───────
      // Certificação de produção (achado real — múltiplos planos "active"):
      // a coluna `active` tem default:true — enviar 2+ planos no wizard sem
      // `active:false` explícito nos demais deixava mais de um ativo pro
      // mesmo tenant recém-criado; BillingPlansService.calculateCommission
      // (findActivePlan, ordem createdAt ASC) ignoraria silenciosamente
      // qualquer plano além do primeiro. Mesma regra agora aplicada aqui:
      // um plano marcado ativo (explícito ou por default) desativa os já
      // criados NESTE mesmo lote antes de ser salvo — no máximo um sobrevive.
      const billingPlans: DriverBillingPlan[] = [];
      for (const plano of dto.billingPlans ?? []) {
        const active = plano.active ?? true;
        if (active && billingPlans.length > 0) {
          await planRepo.update({ tenantId: tenant.id }, { active: false });
        }
        billingPlans.push(await planRepo.save(planRepo.create({ tenantId: tenant.id, ...plano, active })));
      }

      // ─── 4. Gateways de pagamento ────────────────────────────────────────
      const gateways: TenantPaymentProvider[] = [];
      for (const g of dto.gateways ?? []) {
        gateways.push(await gatewayRepo.save(gatewayRepo.create({ tenantId: tenant.id, ambiente: 'Sandbox', ...g })));
      }

      // ─── 5. Configurações (Google Maps/WhatsApp/IA — mesmas chaves do wizard) ──
      for (const [key, value] of Object.entries(dto.settings ?? {})) {
        await settingRepo.save(settingRepo.create({ tenantId: tenant.id, key, value }));
      }

      // ─── 6. Administrador da franquia ────────────────────────────────────
      if (await userRepo.findOne({ where: { email: dto.admin.email } })) {
        throw new ConflictException('E-mail do administrador já cadastrado');
      }
      const passwordHash = await hashPassword(dto.admin.password);
      const admin = await userRepo.save(
        userRepo.create({
          tenantId: tenant.id,
          name: dto.admin.name,
          email: dto.admin.email,
          phone: dto.admin.phone,
          passwordHash,
          role: Role.TENANT_ADMIN,
          status: UserStatus.ATIVO,
        }),
      );

      return { tenant, royalty, billingPlans, gateways, adminUserId: admin.id, adminPassword: dto.admin.password };
    });

    // Efeitos colaterais não-transacionais (auditoria/e-mail) — só depois do
    // commit. Uma falha aqui não deveria desfazer a franquia já criada com
    // sucesso; o pior caso é o e-mail de boas-vindas não sair, não o
    // onboarding inteiro falhar.
    // Endereço do painel do franqueado — mostrado na tela de sucesso do Painel
    // Master e enviado por e-mail pro admin da franquia começar a configurar.
    // ?entrada=franquia faz o login encerrar uma sessão já aberta no navegador
    // (ex.: a da Matriz que acabou de copiar o link) em vez de pular pro painel.
    const painelUrl = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/login?entrada=franquia`;
    const welcomeEmailSent = this.emailService.emailEnabled;

    void this.auditLogsService.log({
      tenantId: result.tenant.id,
      userId: requesterId,
      action: 'FRANCHISE_ONBOARDING',
      resource: 'tenants',
      resourceId: result.tenant.id,
      metadata: { adminUserId: result.adminUserId, adminEmail: dto.admin.email, welcomeEmailSent, painelUrl },
    });
    void this.emailService
      .franquiaCriada(dto.admin.email, dto.admin.name, result.tenant.name, dto.admin.email, dto.admin.password, painelUrl)
      .catch((err: Error) => this.logger.warn(`Falha ao enviar e-mail de boas-vindas ao admin da franquia ${result.tenant.id}: ${err.message}`));

    // Certificação Final de Evidências (Item 6) — achado real: este é o
    // fluxo REAL de criação de franquia usado pelo wizard do Painel Master
    // (Cadastro.tsx → onboardFranchise), diferente de TenantsService.create()
    // (usado só por integrações diretas via API). O suporte a
    // `codigoIndicacao` (Indique e Ganhe Franquia→Franquia) já existia em
    // CreateTenantDto e era validado aqui via `tenant: CreateTenantDto`
    // aninhado, mas nunca era de fato consumido — o wizard real nunca
    // registrava a indicação. Mesmo espírito best-effort do e-mail acima:
    // roda depois do commit, nunca desfaz a franquia já criada.
    void this.referralsService.registrarIndicacaoFranquia(dto.tenant.codigoIndicacao, result.tenant.id).catch((err: Error) => {
      this.logger.warn(`Falha ao registrar indicação de franquia (tenant ${result.tenant.id}): ${err.message}`);
    });

    const { adminPassword: _adminPassword, ...publicResult } = result as any;
    // Certificação de produção (2ª passada — achado irmão de FIN-03): este
    // endpoint já tinha o cuidado de tirar `adminPassword` da resposta, mas
    // ainda devolvia `gateways` com secretKey/accessToken/webhookSecret/
    // certificado/chavePix em texto puro — mesmo risco da tela "Gateways",
    // só que na criação em vez da listagem. Nunca confiar em "é o mesmo admin
    // que acabou de digitar" como justificativa: a resposta HTTP pode ficar
    // em log de acesso/APM/histórico do navegador por muito mais tempo do que
    // a sessão de cadastro.
    publicResult.gateways = (publicResult.gateways ?? []).map(sanitizeProviderSecrets);
    return { ...publicResult, painelUrl, adminEmail: dto.admin.email, welcomeEmailSent };
  }

  // Transferência de titularidade — a Matriz passa a franquia para um novo
  // proprietário. Numa única transação:
  //   1. troca empresa titular (CNPJ/razão social/inscrições) + responsável
  //      legal + contato do tenant;
  //   2. BLOQUEIA os administradores atuais (TENANT_ADMIN/MANAGER/FRANCHISEE)
  //      — status BLOQUEADO + refresh token anulado + tokenVersion++ derruba a
  //      sessão já aberta no request seguinte (JwtStrategy revalida status e
  //      versão a cada request), não só no próximo login;
  //   3. cria o administrador do novo proprietário (TENANT_ADMIN).
  // Fica de fora de propósito: cidade, motoristas, passageiros, corridas,
  // carteiras, royalty/mensalidade e módulos — a operação continua a mesma, o
  // contrato é herdado (alterável depois na aba Royalty). Funcionários
  // operacionais (ATTENDANT/CONTADOR) e usuários do app (DRIVER/PASSENGER)
  // não são tocados; o novo dono os gerencia pela aba Usuários.
  async transferOwnership(tenantId: string, dto: TransferFranchiseOwnershipDto, requesterId?: string): Promise<{
    tenant: Tenant;
    adminUserId: string;
    adminEmail: string;
    administradoresBloqueados: { id: string; name: string; email: string; role: Role }[];
    painelUrl: string;
    welcomeEmailSent: boolean;
  }> {
    const result = await this.dataSource.transaction(async (manager: EntityManager) => {
      const tenantRepo = manager.getRepository(Tenant);
      const userRepo = manager.getRepository(User);

      const tenant = await tenantRepo.findOne({ where: { id: tenantId } });
      if (!tenant) throw new NotFoundException('Franquia não encontrada');
      if (tenant.slug === HOLDING_SLUG) {
        throw new BadRequestException('A Holding (Matriz) não pode ser transferida.');
      }

      const novo = dto.novoTitular;
      if (novo.document !== tenant.document) {
        const outro = await tenantRepo.findOne({ where: { document: novo.document } });
        if (outro && outro.id !== tenantId) {
          throw new ConflictException('Já existe outra operação cadastrada com este CNPJ/documento.');
        }
      }
      if (await userRepo.findOne({ where: { email: dto.admin.email } })) {
        throw new ConflictException('E-mail do novo administrador já cadastrado');
      }

      const titularAnterior = {
        legalName: tenant.legalName ?? null,
        document: tenant.document ?? null,
        legalRepName: tenant.legalRepName ?? null,
        legalRepCpf: tenant.legalRepCpf ?? null,
        legalRepEmail: tenant.legalRepEmail ?? null,
        contactEmail: tenant.contactEmail ?? null,
      };

      await tenantRepo.update(tenantId, {
        legalName: novo.legalName,
        document: novo.document,
        stateRegistration: novo.stateRegistration ?? (null as any),
        municipalRegistration: novo.municipalRegistration ?? (null as any),
        legalRepName: novo.legalRepName,
        legalRepCpf: novo.legalRepCpf,
        legalRepRg: novo.legalRepRg ?? (null as any),
        legalRepEmail: novo.legalRepEmail,
        legalRepPhone: novo.legalRepPhone ?? (null as any),
        contactEmail: novo.legalRepEmail,
        contactPhone: novo.legalRepPhone ?? tenant.contactPhone,
      });

      const antigos = await userRepo.find({
        where: { tenantId, role: In(TRANSFER_ROLES_BLOQUEADOS) },
        select: { id: true, name: true, email: true, role: true, status: true },
      });
      const aBloquear = antigos.filter((u) => u.status !== UserStatus.BLOQUEADO);
      if (aBloquear.length > 0) {
        const ids = aBloquear.map((u) => u.id);
        await userRepo
          .createQueryBuilder()
          .update(User)
          .set({ status: UserStatus.BLOQUEADO, refreshToken: null as any, tokenVersion: () => 'token_version + 1' })
          .whereInIds(ids)
          .execute();
      }

      const passwordHash = await hashPassword(dto.admin.password);
      const admin = await userRepo.save(
        userRepo.create({
          tenantId,
          name: dto.admin.name,
          email: dto.admin.email,
          phone: dto.admin.phone,
          passwordHash,
          role: Role.TENANT_ADMIN,
          status: UserStatus.ATIVO,
        }),
      );

      const atualizado = await tenantRepo.findOne({ where: { id: tenantId } });
      return {
        tenant: atualizado as Tenant,
        adminUserId: admin.id,
        titularAnterior,
        administradoresBloqueados: aBloquear.map(({ id, name, email, role }) => ({ id, name, email, role })),
      };
    });

    const painelUrl = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/login?entrada=franquia`;
    const welcomeEmailSent = this.emailService.emailEnabled;

    void this.auditLogsService.log({
      tenantId,
      userId: requesterId,
      action: 'FRANCHISE_OWNERSHIP_TRANSFERRED',
      resource: 'tenants',
      resourceId: tenantId,
      metadata: {
        motivo: dto.motivo ?? null,
        titularAnterior: result.titularAnterior,
        novoTitular: { legalName: dto.novoTitular.legalName, document: dto.novoTitular.document, legalRepName: dto.novoTitular.legalRepName, legalRepEmail: dto.novoTitular.legalRepEmail },
        novoAdminUserId: result.adminUserId,
        novoAdminEmail: dto.admin.email,
        administradoresBloqueados: result.administradoresBloqueados.map((u) => ({ id: u.id, email: u.email, role: u.role })),
      },
    });
    void this.emailService
      .franquiaCriada(dto.admin.email, dto.admin.name, result.tenant.name, dto.admin.email, dto.admin.password, painelUrl)
      .catch((err: Error) => this.logger.warn(`Falha ao enviar credenciais ao novo administrador da franquia ${tenantId}: ${err.message}`));

    return {
      tenant: result.tenant,
      adminUserId: result.adminUserId,
      adminEmail: dto.admin.email,
      administradoresBloqueados: result.administradoresBloqueados,
      painelUrl,
      welcomeEmailSent,
    };
  }

  // ─── Wizard em modo edição ───────────────────────────────────────────────
  // Tudo o que o wizard de cadastro precisa para reabrir preenchido. As
  // configurações vêm só do escopo PRÓPRIO da franquia (findAll mesclaria os
  // defaults globais da Matriz, e o wizard os gravaria de volta como se
  // fossem da franquia). Gateways/roteamento o frontend lê pelas rotas de
  // payment-providers, que já são escopadas por tenant.
  async carregarWizard(tenantId: string): Promise<{
    tenant: Tenant;
    royalty: FranchiseeRoyalty | null;
    billingPlans: DriverBillingPlan[];
    settings: Record<string, string>;
    administradores: { id: string; name: string; email: string; phone: string | null; role: Role; status: UserStatus }[];
  }> {
    const tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Franquia não encontrada');

    const [royalty, billingPlans, settingRows, administradores] = await Promise.all([
      this.dataSource.getRepository(FranchiseeRoyalty).findOne({ where: { tenantId }, order: { createdAt: 'DESC' } }),
      this.dataSource.getRepository(DriverBillingPlan).find({ where: { tenantId }, order: { createdAt: 'ASC' } }),
      this.dataSource.getRepository(Setting).find({ where: { tenantId, key: In([...WIZARD_SETTINGS_KEYS]) } }),
      this.dataSource.getRepository(User).find({
        where: { tenantId, role: In(TRANSFER_ROLES_BLOQUEADOS) },
        select: { id: true, name: true, email: true, phone: true, role: true, status: true },
        order: { createdAt: 'ASC' },
      }),
    ]);

    return {
      tenant,
      royalty,
      billingPlans,
      settings: Object.fromEntries(settingRows.map((s) => [s.key, s.value])),
      administradores: administradores.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone ?? null, role: u.role, status: u.status })),
    };
  }

  async atualizarWizard(tenantId: string, dto: UpdateFranchiseWizardDto, requesterId?: string): Promise<{
    tenant: Tenant;
    gatewaysCriados: TenantPaymentProvider[];
    secoesAlteradas: string[];
  }> {
    const result = await this.dataSource.transaction(async (manager: EntityManager) => {
      const tenantRepo = manager.getRepository(Tenant);
      const royaltyRepo = manager.getRepository(FranchiseeRoyalty);
      const planRepo = manager.getRepository(DriverBillingPlan);
      const gatewayRepo = manager.getRepository(TenantPaymentProvider);
      const settingRepo = manager.getRepository(Setting);
      const secoes: string[] = [];

      const atual = await tenantRepo.findOne({ where: { id: tenantId } });
      if (!atual) throw new NotFoundException('Franquia não encontrada');
      if (atual.slug === HOLDING_SLUG) throw new BadRequestException('A Holding (Matriz) não é editada pelo wizard de franquia.');

      // ─── 1. Dados da operação (empresa, responsável, endereço, módulos, marca) ──
      if (dto.tenant && Object.keys(dto.tenant).length > 0) {
        const t = dto.tenant;
        if (t.document && t.document !== atual.document) {
          const outro = await tenantRepo.findOne({ where: { document: t.document } });
          if (outro && outro.id !== tenantId) throw new ConflictException('Já existe outra operação cadastrada com este CNPJ/documento.');
        }
        const tipo = t.tenantType ?? atual.tenantType;
        const city = t.city ?? atual.city;
        const state = t.state ?? atual.state;
        if (tipo === TenantType.FRANQUIA && city && state) {
          const conflito = await tenantRepo
            .createQueryBuilder('tenant')
            .where('tenant.tenant_type = :franquia', { franquia: TenantType.FRANQUIA })
            .andWhere('tenant.deleted_at IS NULL')
            .andWhere('tenant.id <> :id', { id: tenantId })
            .andWhere('LOWER(tenant.city) = LOWER(:city)', { city })
            .andWhere('LOWER(tenant.state) = LOWER(:state)', { state })
            .getOne();
          if (conflito) {
            throw new ConflictException(`Já existe uma franquia operando em ${city}/${state} — a plataforma permite apenas uma franquia por cidade.`);
          }
        }
        // status/suspensão têm fluxo próprio (ativar/suspender/bloquear) — o wizard não muda.
        const { status: _s, suspensionReason: _r, codigoIndicacao: _c, ...campos } = t as any;
        await tenantRepo.update(tenantId, campos);
        secoes.push('dados');
        if (campos.enabledModules !== undefined) secoes.push('modulos');
      }

      // ─── 2. Contrato comercial (royalty/setup/mensalidade) ───────────────
      if (dto.royalty) {
        const existente = await royaltyRepo.findOne({ where: { tenantId }, order: { createdAt: 'DESC' } });
        if (existente) {
          await royaltyRepo.update(existente.id, { ...dto.royalty } as any);
        } else {
          await royaltyRepo.save(royaltyRepo.create({ tenantId, royaltyType: dto.royalty.royaltyType ?? RoyaltyType.PERCENTUAL, ...dto.royalty }));
        }
        secoes.push('contrato');
      }

      // ─── 3. Modalidades de cobrança do motorista (sincroniza por billingType) ──
      if (dto.billingPlans) {
        const tipos = dto.billingPlans.map((p) => p.billingType);
        if (new Set(tipos).size !== tipos.length) throw new BadRequestException('Cada modalidade de cobrança pode aparecer uma única vez.');
        if (dto.billingPlans.length === 0) throw new BadRequestException('A franquia precisa oferecer ao menos uma modalidade de cobrança ao motorista.');
        if (dto.billingPlans.filter((p) => p.active).length > 1) throw new BadRequestException('Só uma modalidade pode ser a principal.');

        const existentes = await planRepo.find({ where: { tenantId }, order: { createdAt: 'ASC' } });
        const motoristaRepo = manager.getRepository(Motorista);
        const assinaturaRepo = manager.getRepository(DriverSubscription);

        // Remoções primeiro: modalidade fora da lista só sai se ninguém a usa —
        // apagar com motorista vinculado zeraria o billingPlanId dele (FK SET
        // NULL) e mudaria a comissão dele sem ninguém perceber.
        for (const plano of existentes.filter((p) => !tipos.includes(p.billingType))) {
          const [motoristas, assinaturas] = await Promise.all([
            motoristaRepo.count({ where: { billingPlanId: plano.id } }),
            assinaturaRepo.count({ where: { planId: plano.id } }),
          ]);
          if (motoristas > 0 || assinaturas > 0) {
            throw new ConflictException(
              `A modalidade "${BILLING_TYPE_LABEL[plano.billingType]}" não pode ser removida: ${motoristas} motorista(s) e ${assinaturas} assinatura(s) estão vinculados a ela. Migre esses motoristas para outra modalidade antes.`,
            );
          }
          await planRepo.delete(plano.id);
        }

        await planRepo.update({ tenantId }, { active: false });
        const principalInformada = dto.billingPlans.some((p) => p.active);
        for (const [i, plano] of dto.billingPlans.entries()) {
          const active = principalInformada ? !!plano.active : i === 0;
          const existente = existentes.find((p) => p.billingType === plano.billingType);
          const campos = {
            name: plano.name,
            value: plano.value,
            secondaryValue: plano.secondaryValue ?? null,
            paymentConfig: plano.paymentConfig ?? null,
            active,
          };
          if (existente) await planRepo.update(existente.id, campos);
          else await planRepo.save(planRepo.create({ tenantId, billingType: plano.billingType, ...campos }));
        }
        secoes.push('modalidades');
      }

      // ─── 4. Gateways novos ──────────────────────────────────────────────
      const gatewaysCriados: TenantPaymentProvider[] = [];
      for (const g of dto.gatewaysNovos ?? []) {
        gatewaysCriados.push(await gatewayRepo.save(gatewayRepo.create({ tenantId, ambiente: 'Sandbox', ...g })));
      }
      if (gatewaysCriados.length > 0) secoes.push('gateways');

      // ─── 5. Integrações (só as chaves do wizard, só no escopo da franquia) ──
      const permitidas = new Set<string>(WIZARD_SETTINGS_KEYS);
      const settings = Object.entries(dto.settings ?? {});
      const remover = (dto.settingsRemover ?? []).filter((k) => !(dto.settings && k in dto.settings));
      const invalidas = [...settings.map(([k]) => k), ...remover].filter((k) => !permitidas.has(k));
      if (invalidas.length > 0) throw new BadRequestException(`Configuração fora do wizard de franquia: ${invalidas.join(', ')}`);
      if (settings.length > 0 || remover.length > 0) {
        const rows = await settingRepo.find({ where: { tenantId, key: In([...settings.map(([k]) => k), ...remover]) } });
        for (const [key, value] of settings) {
          const row = rows.find((r) => r.key === key);
          if (row) { row.value = value; await settingRepo.save(row); }
          else await settingRepo.save(settingRepo.create({ tenantId, key, value }));
        }
        const idsRemover = rows.filter((r) => remover.includes(r.key)).map((r) => r.id);
        if (idsRemover.length > 0) await settingRepo.delete(idsRemover);
        secoes.push('integracoes');
      }

      const tenant = (await tenantRepo.findOne({ where: { id: tenantId } })) as Tenant;
      return { tenant, gatewaysCriados, secoesAlteradas: secoes, antes: atual };
    });

    void this.auditLogsService.log({
      tenantId,
      userId: requesterId,
      action: 'FRANCHISE_WIZARD_UPDATED',
      resource: 'tenants',
      resourceId: tenantId,
      metadata: {
        secoesAlteradas: result.secoesAlteradas,
        camposTenant: Object.keys(dto.tenant ?? {}),
        // valores de chave de API nunca vão para a trilha — só quais mudaram
        integracoesAlteradas: Object.keys(dto.settings ?? {}),
        integracoesRemovidas: dto.settingsRemover ?? [],
        modalidades: dto.billingPlans?.map((p) => ({ tipo: p.billingType, valor: p.value, principal: !!p.active })),
        gatewaysCriados: result.gatewaysCriados.map((g) => g.id),
        modulosAntes: dto.tenant?.enabledModules !== undefined ? result.antes.enabledModules : undefined,
      },
    });

    return {
      tenant: result.tenant,
      gatewaysCriados: result.gatewaysCriados.map(sanitizeProviderSecrets),
      secoesAlteradas: result.secoesAlteradas,
    };
  }
}

// Chaves de integração que o wizard de franquia lê/grava (etapa Integrações).
// O modo edição só toca nestas — nunca em FCM, Controladoria ou outras
// configurações próprias da franquia que vivem na mesma tabela `settings`.
export const WIZARD_SETTINGS_KEYS = [
  'GOOGLE_MAPS_API_KEY',
  'PAYMENT_GATEWAY_PROVIDER', 'PAYMENT_GATEWAY_ENVIRONMENT', 'PAYMENT_GATEWAY_API_KEY_PRODUCTION', 'PAYMENT_GATEWAY_API_KEY_SANDBOX',
  'WHATSAPP_METHOD', 'WHATSAPP_PROVIDER', 'WHATSAPP_API_KEY', 'WHATSAPP_NUMBER', 'WHATSAPP_BASE_URL', 'WHATSAPP_INSTANCE_NAME',
  'AI_PROVIDER', 'AI_API_KEY', 'AI_MODEL', 'AI_MONTHLY_TOKEN_LIMIT',
] as const;

const BILLING_TYPE_LABEL: Record<BillingType, string> = {
  [BillingType.MONTHLY_SUBSCRIPTION]: 'Assinatura',
  [BillingType.DAILY_FEE]: 'Diária',
  [BillingType.COMMISSION]: 'Porcentagem',
  [BillingType.HYBRID]: 'Híbrido',
};

// Papéis com poder administrativo sobre a franquia — os que o antigo
// proprietário controlava e que perdem acesso na transferência.
export const TRANSFER_ROLES_BLOQUEADOS = [Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];
