import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Tenant, TenantType } from '../tenants/entities/tenant.entity';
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
}
