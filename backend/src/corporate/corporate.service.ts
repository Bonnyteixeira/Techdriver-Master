import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CorporateCompany } from './entities/corporate-company.entity';
import { CorporateContract } from './entities/corporate-contract.entity';
import { CorporateCostCenter } from './entities/corporate-cost-center.entity';
import { CorporateEmployee } from './entities/corporate-employee.entity';
import { CorporateUsageRule, PERMISSOES_PADRAO, RESTRICOES_PADRAO, CorporatePermissoesUtilizacao, CorporateRestricoesUtilizacao } from './entities/corporate-usage-rule.entity';
import { CorporateRideRequest, CorporateRequestStatus } from './entities/corporate-ride-request.entity';
import { CorporateRide, CorporateRideStatus } from './entities/corporate-ride.entity';
import { CorporateInvoice, CorporateInvoiceStatus } from './entities/corporate-invoice.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// ADMIN_ROLES (Matriz) opera globalmente por design (mesma convenção de HR/dispatch/wallets)
// — franquia só mexe no próprio tenant.
function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

// TD-A07 (Remediação Go-Live): antes, as listagens GET recebiam tenantId cru
// (if (tenantId) …) — um TENANT_ADMIN sem ?tenantId enxergava CPF/CNPJ/
// contratos/faturas de TODA a rede. Agora fail-closed: franquia travada no
// próprio tenant, Matriz escolhe via ?tenantId=.
function scopeLeitura(requester: RequestingUser, tenantIdParam?: string): string | undefined {
  return resolveTenantScope(requester, tenantIdParam, { adminRoles: ADMIN_ROLES });
}

// Para criação via POST /:tenantId — não-master não pode criar em tenant alheio.
function resolveTenantForCreate(tenantIdParam: string, requester: RequestingUser): string {
  assertTenantAccess(tenantIdParam, requester);
  return tenantIdParam;
}

@Injectable()
export class CorporateService {
  constructor(
    @InjectRepository(CorporateCompany) private readonly companyRepo: Repository<CorporateCompany>,
    @InjectRepository(CorporateContract) private readonly contractRepo: Repository<CorporateContract>,
    @InjectRepository(CorporateCostCenter) private readonly costCenterRepo: Repository<CorporateCostCenter>,
    @InjectRepository(CorporateEmployee) private readonly employeeRepo: Repository<CorporateEmployee>,
    @InjectRepository(CorporateUsageRule) private readonly usageRuleRepo: Repository<CorporateUsageRule>,
    @InjectRepository(CorporateRideRequest) private readonly requestRepo: Repository<CorporateRideRequest>,
    @InjectRepository(CorporateRide) private readonly rideRepo: Repository<CorporateRide>,
    @InjectRepository(CorporateInvoice) private readonly invoiceRepo: Repository<CorporateInvoice>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'corporate', resourceId });
  }

  // ─── Empresas ───────────────────────────────────────────────────────────

  async listCompanies(requester: RequestingUser, tenantId?: string): Promise<CorporateCompany[]> {
    const q = this.companyRepo.createQueryBuilder('c').orderBy('c.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('c.tenant_id = :tenantId', { tenantId: escopo });
    return q.getMany();
  }

  async createCompany(tenantId: string, dto: Partial<CorporateCompany>, requester: RequestingUser): Promise<CorporateCompany> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const novo = await this.companyRepo.save(this.companyRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_EMPRESA_CRIACAO', novo.id);
    return novo;
  }

  async updateCompany(id: string, dto: Partial<CorporateCompany>, requester: RequestingUser): Promise<CorporateCompany> {
    const empresa = await this.companyRepo.findOne({ where: { id } });
    if (!empresa) throw new NotFoundException('Empresa não encontrada');
    assertTenantAccess(empresa.tenantId, requester);
    await this.companyRepo.update(id, dto);
    await this.audit(empresa.tenantId, requester.sub, 'CORPORATE_EMPRESA_EDICAO', id);
    return this.companyRepo.findOne({ where: { id } }) as Promise<CorporateCompany>;
  }

  async removeCompany(id: string, requester: RequestingUser): Promise<void> {
    const empresa = await this.companyRepo.findOne({ where: { id } });
    if (!empresa) throw new NotFoundException('Empresa não encontrada');
    assertTenantAccess(empresa.tenantId, requester);
    await this.companyRepo.delete(id);
    await this.audit(empresa.tenantId, requester.sub, 'CORPORATE_EMPRESA_EXCLUSAO', id);
  }

  // Nomes de empresa/centro de custo/funcionário são resolvidos aqui (uma
  // query .find() + um Map), não via getRawMany() — getRawMany() devolve
  // nome de coluna cru do Postgres (snake_case), não a propriedade da
  // entidade (camelCase), o que quebraria o adapter do frontend.
  private async companyNameMap(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.companyRepo.find({ where: { id: In(ids) } });
    return new Map(rows.map((r) => [r.id, r.nomeFantasia]));
  }
  private async costCenterNameMap(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.costCenterRepo.find({ where: { id: In(ids) } });
    return new Map(rows.map((r) => [r.id, r.nome]));
  }
  private async employeeNameMap(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.employeeRepo.find({ where: { id: In(ids) } });
    return new Map(rows.map((r) => [r.id, r.nome]));
  }

  // ─── Contratos ──────────────────────────────────────────────────────────

  async listContracts(requester: RequestingUser, tenantId?: string): Promise<(CorporateContract & { empresaNome: string })[]> {
    const q = this.contractRepo.createQueryBuilder('ct').orderBy('ct.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('ct.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  async createContract(tenantId: string, dto: Partial<CorporateContract>, requester: RequestingUser): Promise<CorporateContract> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const novo = await this.contractRepo.save(this.contractRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_CONTRATO_CRIACAO', novo.id);
    return novo;
  }

  async updateContract(id: string, dto: Partial<CorporateContract>, requester: RequestingUser): Promise<CorporateContract> {
    const contrato = await this.contractRepo.findOne({ where: { id } });
    if (!contrato) throw new NotFoundException('Contrato não encontrado');
    assertTenantAccess(contrato.tenantId, requester);
    await this.contractRepo.update(id, dto);
    await this.audit(contrato.tenantId, requester.sub, 'CORPORATE_CONTRATO_EDICAO', id);
    return this.contractRepo.findOne({ where: { id } }) as Promise<CorporateContract>;
  }

  async removeContract(id: string, requester: RequestingUser): Promise<void> {
    const contrato = await this.contractRepo.findOne({ where: { id } });
    if (!contrato) throw new NotFoundException('Contrato não encontrado');
    assertTenantAccess(contrato.tenantId, requester);
    await this.contractRepo.delete(id);
    await this.audit(contrato.tenantId, requester.sub, 'CORPORATE_CONTRATO_EXCLUSAO', id);
  }

  // ─── Centros de Custo ───────────────────────────────────────────────────

  async listCostCenters(requester: RequestingUser, tenantId?: string): Promise<(CorporateCostCenter & { empresaNome: string })[]> {
    const q = this.costCenterRepo.createQueryBuilder('cc').orderBy('cc.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('cc.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  async createCostCenter(tenantId: string, dto: Partial<CorporateCostCenter>, requester: RequestingUser): Promise<CorporateCostCenter> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const novo = await this.costCenterRepo.save(this.costCenterRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_CENTRO_CUSTO_CRIACAO', novo.id);
    return novo;
  }

  async updateCostCenter(id: string, dto: Partial<CorporateCostCenter>, requester: RequestingUser): Promise<CorporateCostCenter> {
    const cc = await this.costCenterRepo.findOne({ where: { id } });
    if (!cc) throw new NotFoundException('Centro de custo não encontrado');
    assertTenantAccess(cc.tenantId, requester);
    await this.costCenterRepo.update(id, dto);
    await this.audit(cc.tenantId, requester.sub, 'CORPORATE_CENTRO_CUSTO_EDICAO', id);
    return this.costCenterRepo.findOne({ where: { id } }) as Promise<CorporateCostCenter>;
  }

  async removeCostCenter(id: string, requester: RequestingUser): Promise<void> {
    const cc = await this.costCenterRepo.findOne({ where: { id } });
    if (!cc) throw new NotFoundException('Centro de custo não encontrado');
    assertTenantAccess(cc.tenantId, requester);
    await this.costCenterRepo.delete(id);
    await this.audit(cc.tenantId, requester.sub, 'CORPORATE_CENTRO_CUSTO_EXCLUSAO', id);
  }

  // ─── Funcionários ───────────────────────────────────────────────────────

  async listEmployees(requester: RequestingUser, tenantId?: string): Promise<(CorporateEmployee & { empresaNome: string; centroCustoNome: string | null })[]> {
    const q = this.employeeRepo.createQueryBuilder('f').orderBy('f.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('f.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const [empresas, centros] = await Promise.all([
      this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]),
      this.costCenterNameMap([...new Set(rows.map((r) => r.centroCustoId).filter((v): v is string => !!v))]),
    ]);
    return rows.map((r) => ({ ...r, empresaNome: empresas.get(r.empresaId) ?? '—', centroCustoNome: r.centroCustoId ? (centros.get(r.centroCustoId) ?? null) : null }));
  }

  async createEmployee(tenantId: string, dto: Partial<CorporateEmployee>, requester: RequestingUser): Promise<CorporateEmployee> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const novo = await this.employeeRepo.save(this.employeeRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_FUNCIONARIO_CRIACAO', novo.id);
    return novo;
  }

  async updateEmployee(id: string, dto: Partial<CorporateEmployee>, requester: RequestingUser): Promise<CorporateEmployee> {
    const func = await this.employeeRepo.findOne({ where: { id } });
    if (!func) throw new NotFoundException('Funcionário não encontrado');
    assertTenantAccess(func.tenantId, requester);
    await this.employeeRepo.update(id, dto);
    await this.audit(func.tenantId, requester.sub, 'CORPORATE_FUNCIONARIO_EDICAO', id);
    return this.employeeRepo.findOne({ where: { id } }) as Promise<CorporateEmployee>;
  }

  async removeEmployee(id: string, requester: RequestingUser): Promise<void> {
    const func = await this.employeeRepo.findOne({ where: { id } });
    if (!func) throw new NotFoundException('Funcionário não encontrado');
    assertTenantAccess(func.tenantId, requester);
    await this.employeeRepo.delete(id);
    await this.audit(func.tenantId, requester.sub, 'CORPORATE_FUNCIONARIO_EXCLUSAO', id);
  }

  // ─── Regras de Utilização ───────────────────────────────────────────────

  async getUsageRule(empresaId: string, tenantId: string, requester: RequestingUser): Promise<CorporateUsageRule> {
    assertTenantAccess(tenantId, requester);
    const existente = await this.usageRuleRepo.findOne({ where: { empresaId } });
    return existente ?? { empresaId, tenantId, permissoes: { ...PERMISSOES_PADRAO }, restricoes: { ...RESTRICOES_PADRAO } };
  }

  async updateUsageRule(empresaId: string, tenantId: string, permissoes: CorporatePermissoesUtilizacao, restricoes: CorporateRestricoesUtilizacao, requester: RequestingUser): Promise<CorporateUsageRule> {
    assertTenantAccess(tenantId, requester);
    const existente = await this.usageRuleRepo.findOne({ where: { empresaId } });
    const regra = { empresaId, tenantId, permissoes, restricoes };
    if (existente) await this.usageRuleRepo.update(empresaId, regra);
    else await this.usageRuleRepo.save(this.usageRuleRepo.create(regra));
    await this.audit(tenantId, requester.sub, 'CORPORATE_REGRAS_UTILIZACAO_EDICAO', empresaId);
    return regra;
  }

  // ─── Solicitações ───────────────────────────────────────────────────────

  async listRequests(requester: RequestingUser, tenantId?: string): Promise<(CorporateRideRequest & { empresaNome: string; funcionarioNome: string })[]> {
    const q = this.requestRepo.createQueryBuilder('s').orderBy('s.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('s.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const [empresas, funcs] = await Promise.all([
      this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]),
      this.employeeNameMap([...new Set(rows.map((r) => r.funcionarioId))]),
    ]);
    return rows.map((r) => ({ ...r, empresaNome: empresas.get(r.empresaId) ?? '—', funcionarioNome: funcs.get(r.funcionarioId) ?? '—' }));
  }

  async createRequest(tenantId: string, dto: Partial<CorporateRideRequest>, requester: RequestingUser): Promise<CorporateRideRequest> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const nova = await this.requestRepo.save(this.requestRepo.create({ ...dto, tenantId, status: CorporateRequestStatus.PENDENTE }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_SOLICITACAO_CRIACAO', nova.id);
    return nova;
  }

  async updateRequestStatus(id: string, status: CorporateRequestStatus, requester: RequestingUser): Promise<CorporateRideRequest> {
    const sol = await this.requestRepo.findOne({ where: { id } });
    if (!sol) throw new NotFoundException('Solicitação não encontrada');
    assertTenantAccess(sol.tenantId, requester);
    await this.requestRepo.update(id, { status });
    await this.audit(sol.tenantId, requester.sub, `CORPORATE_SOLICITACAO_${status}`, id);
    return this.requestRepo.findOne({ where: { id } }) as Promise<CorporateRideRequest>;
  }

  // ─── Corridas Corporativas ──────────────────────────────────────────────

  async listRides(requester: RequestingUser, tenantId?: string): Promise<(CorporateRide & { empresaNome: string; funcionarioNome: string; centroCustoNome: string | null })[]> {
    const q = this.rideRepo.createQueryBuilder('r').orderBy('r.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('r.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const [empresas, funcs, centros] = await Promise.all([
      this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]),
      this.employeeNameMap([...new Set(rows.map((r) => r.funcionarioId))]),
      this.costCenterNameMap([...new Set(rows.map((r) => r.centroCustoId).filter((v): v is string => !!v))]),
    ]);
    return rows.map((r) => ({
      ...r, empresaNome: empresas.get(r.empresaId) ?? '—', funcionarioNome: funcs.get(r.funcionarioId) ?? '—',
      centroCustoNome: r.centroCustoId ? (centros.get(r.centroCustoId) ?? null) : null,
    }));
  }

  async createRide(tenantId: string, dto: Partial<CorporateRide>, requester: RequestingUser): Promise<CorporateRide> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const nova = await this.rideRepo.save(this.rideRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_CORRIDA_CRIACAO', nova.id);
    return nova;
  }

  async updateRideStatus(id: string, status: CorporateRideStatus, requester: RequestingUser): Promise<CorporateRide> {
    const corrida = await this.rideRepo.findOne({ where: { id } });
    if (!corrida) throw new NotFoundException('Corrida corporativa não encontrada');
    assertTenantAccess(corrida.tenantId, requester);
    await this.rideRepo.update(id, { status });
    await this.audit(corrida.tenantId, requester.sub, `CORPORATE_CORRIDA_${status}`, id);
    return this.rideRepo.findOne({ where: { id } }) as Promise<CorporateRide>;
  }

  // ─── Faturamento ────────────────────────────────────────────────────────

  async listInvoices(requester: RequestingUser, tenantId?: string): Promise<(CorporateInvoice & { empresaNome: string })[]> {
    const q = this.invoiceRepo.createQueryBuilder('inv').orderBy('inv.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('inv.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  async createInvoice(tenantId: string, dto: Partial<CorporateInvoice>, requester: RequestingUser): Promise<CorporateInvoice> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const count = await this.invoiceRepo.count();
    const numero = `FAT-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
    const nova = await this.invoiceRepo.save(this.invoiceRepo.create({ ...dto, tenantId, numero }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_FATURA_CRIACAO', nova.id);
    return nova;
  }

  async updateInvoiceStatus(id: string, status: CorporateInvoiceStatus, requester: RequestingUser): Promise<CorporateInvoice> {
    const fatura = await this.invoiceRepo.findOne({ where: { id } });
    if (!fatura) throw new NotFoundException('Fatura não encontrada');
    assertTenantAccess(fatura.tenantId, requester);
    await this.invoiceRepo.update(id, { status });
    await this.audit(fatura.tenantId, requester.sub, `CORPORATE_FATURA_${status}`, id);
    return this.invoiceRepo.findOne({ where: { id } }) as Promise<CorporateInvoice>;
  }
}
