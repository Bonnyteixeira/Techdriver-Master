import { Injectable, NotFoundException } from '@nestjs/common';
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

  async listCompanies(tenantId?: string): Promise<CorporateCompany[]> {
    const q = this.companyRepo.createQueryBuilder('c').orderBy('c.created_at', 'DESC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createCompany(tenantId: string, dto: Partial<CorporateCompany>, userId?: string): Promise<CorporateCompany> {
    const novo = await this.companyRepo.save(this.companyRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'CORPORATE_EMPRESA_CRIACAO', novo.id);
    return novo;
  }

  async updateCompany(id: string, dto: Partial<CorporateCompany>, userId?: string): Promise<CorporateCompany> {
    const empresa = await this.companyRepo.findOne({ where: { id } });
    if (!empresa) throw new NotFoundException('Empresa não encontrada');
    await this.companyRepo.update(id, dto);
    await this.audit(empresa.tenantId, userId, 'CORPORATE_EMPRESA_EDICAO', id);
    return this.companyRepo.findOne({ where: { id } }) as Promise<CorporateCompany>;
  }

  async removeCompany(id: string, userId?: string): Promise<void> {
    const empresa = await this.companyRepo.findOne({ where: { id } });
    if (!empresa) throw new NotFoundException('Empresa não encontrada');
    await this.companyRepo.delete(id);
    await this.audit(empresa.tenantId, userId, 'CORPORATE_EMPRESA_EXCLUSAO', id);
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

  async listContracts(tenantId?: string): Promise<(CorporateContract & { empresaNome: string })[]> {
    const q = this.contractRepo.createQueryBuilder('ct').orderBy('ct.created_at', 'DESC');
    if (tenantId) q.where('ct.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  async createContract(tenantId: string, dto: Partial<CorporateContract>, userId?: string): Promise<CorporateContract> {
    const novo = await this.contractRepo.save(this.contractRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'CORPORATE_CONTRATO_CRIACAO', novo.id);
    return novo;
  }

  async updateContract(id: string, dto: Partial<CorporateContract>, userId?: string): Promise<CorporateContract> {
    const contrato = await this.contractRepo.findOne({ where: { id } });
    if (!contrato) throw new NotFoundException('Contrato não encontrado');
    await this.contractRepo.update(id, dto);
    await this.audit(contrato.tenantId, userId, 'CORPORATE_CONTRATO_EDICAO', id);
    return this.contractRepo.findOne({ where: { id } }) as Promise<CorporateContract>;
  }

  async removeContract(id: string, userId?: string): Promise<void> {
    const contrato = await this.contractRepo.findOne({ where: { id } });
    if (!contrato) throw new NotFoundException('Contrato não encontrado');
    await this.contractRepo.delete(id);
    await this.audit(contrato.tenantId, userId, 'CORPORATE_CONTRATO_EXCLUSAO', id);
  }

  // ─── Centros de Custo ───────────────────────────────────────────────────

  async listCostCenters(tenantId?: string): Promise<(CorporateCostCenter & { empresaNome: string })[]> {
    const q = this.costCenterRepo.createQueryBuilder('cc').orderBy('cc.created_at', 'DESC');
    if (tenantId) q.where('cc.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  async createCostCenter(tenantId: string, dto: Partial<CorporateCostCenter>, userId?: string): Promise<CorporateCostCenter> {
    const novo = await this.costCenterRepo.save(this.costCenterRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'CORPORATE_CENTRO_CUSTO_CRIACAO', novo.id);
    return novo;
  }

  async updateCostCenter(id: string, dto: Partial<CorporateCostCenter>, userId?: string): Promise<CorporateCostCenter> {
    const cc = await this.costCenterRepo.findOne({ where: { id } });
    if (!cc) throw new NotFoundException('Centro de custo não encontrado');
    await this.costCenterRepo.update(id, dto);
    await this.audit(cc.tenantId, userId, 'CORPORATE_CENTRO_CUSTO_EDICAO', id);
    return this.costCenterRepo.findOne({ where: { id } }) as Promise<CorporateCostCenter>;
  }

  async removeCostCenter(id: string, userId?: string): Promise<void> {
    const cc = await this.costCenterRepo.findOne({ where: { id } });
    if (!cc) throw new NotFoundException('Centro de custo não encontrado');
    await this.costCenterRepo.delete(id);
    await this.audit(cc.tenantId, userId, 'CORPORATE_CENTRO_CUSTO_EXCLUSAO', id);
  }

  // ─── Funcionários ───────────────────────────────────────────────────────

  async listEmployees(tenantId?: string): Promise<(CorporateEmployee & { empresaNome: string; centroCustoNome: string | null })[]> {
    const q = this.employeeRepo.createQueryBuilder('f').orderBy('f.created_at', 'DESC');
    if (tenantId) q.where('f.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    const [empresas, centros] = await Promise.all([
      this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]),
      this.costCenterNameMap([...new Set(rows.map((r) => r.centroCustoId).filter((v): v is string => !!v))]),
    ]);
    return rows.map((r) => ({ ...r, empresaNome: empresas.get(r.empresaId) ?? '—', centroCustoNome: r.centroCustoId ? (centros.get(r.centroCustoId) ?? null) : null }));
  }

  async createEmployee(tenantId: string, dto: Partial<CorporateEmployee>, userId?: string): Promise<CorporateEmployee> {
    const novo = await this.employeeRepo.save(this.employeeRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'CORPORATE_FUNCIONARIO_CRIACAO', novo.id);
    return novo;
  }

  async updateEmployee(id: string, dto: Partial<CorporateEmployee>, userId?: string): Promise<CorporateEmployee> {
    const func = await this.employeeRepo.findOne({ where: { id } });
    if (!func) throw new NotFoundException('Funcionário não encontrado');
    await this.employeeRepo.update(id, dto);
    await this.audit(func.tenantId, userId, 'CORPORATE_FUNCIONARIO_EDICAO', id);
    return this.employeeRepo.findOne({ where: { id } }) as Promise<CorporateEmployee>;
  }

  async removeEmployee(id: string, userId?: string): Promise<void> {
    const func = await this.employeeRepo.findOne({ where: { id } });
    if (!func) throw new NotFoundException('Funcionário não encontrado');
    await this.employeeRepo.delete(id);
    await this.audit(func.tenantId, userId, 'CORPORATE_FUNCIONARIO_EXCLUSAO', id);
  }

  // ─── Regras de Utilização ───────────────────────────────────────────────

  async getUsageRule(empresaId: string, tenantId: string): Promise<CorporateUsageRule> {
    const existente = await this.usageRuleRepo.findOne({ where: { empresaId } });
    return existente ?? { empresaId, tenantId, permissoes: { ...PERMISSOES_PADRAO }, restricoes: { ...RESTRICOES_PADRAO } };
  }

  async updateUsageRule(empresaId: string, tenantId: string, permissoes: CorporatePermissoesUtilizacao, restricoes: CorporateRestricoesUtilizacao, userId?: string): Promise<CorporateUsageRule> {
    const existente = await this.usageRuleRepo.findOne({ where: { empresaId } });
    const regra = { empresaId, tenantId, permissoes, restricoes };
    if (existente) await this.usageRuleRepo.update(empresaId, regra);
    else await this.usageRuleRepo.save(this.usageRuleRepo.create(regra));
    await this.audit(tenantId, userId, 'CORPORATE_REGRAS_UTILIZACAO_EDICAO', empresaId);
    return regra;
  }

  // ─── Solicitações ───────────────────────────────────────────────────────

  async listRequests(tenantId?: string): Promise<(CorporateRideRequest & { empresaNome: string; funcionarioNome: string })[]> {
    const q = this.requestRepo.createQueryBuilder('s').orderBy('s.created_at', 'DESC');
    if (tenantId) q.where('s.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    const [empresas, funcs] = await Promise.all([
      this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]),
      this.employeeNameMap([...new Set(rows.map((r) => r.funcionarioId))]),
    ]);
    return rows.map((r) => ({ ...r, empresaNome: empresas.get(r.empresaId) ?? '—', funcionarioNome: funcs.get(r.funcionarioId) ?? '—' }));
  }

  async createRequest(tenantId: string, dto: Partial<CorporateRideRequest>, userId?: string): Promise<CorporateRideRequest> {
    const nova = await this.requestRepo.save(this.requestRepo.create({ ...dto, tenantId, status: CorporateRequestStatus.PENDENTE }));
    await this.audit(tenantId, userId, 'CORPORATE_SOLICITACAO_CRIACAO', nova.id);
    return nova;
  }

  async updateRequestStatus(id: string, status: CorporateRequestStatus, userId?: string): Promise<CorporateRideRequest> {
    const sol = await this.requestRepo.findOne({ where: { id } });
    if (!sol) throw new NotFoundException('Solicitação não encontrada');
    await this.requestRepo.update(id, { status });
    await this.audit(sol.tenantId, userId, `CORPORATE_SOLICITACAO_${status}`, id);
    return this.requestRepo.findOne({ where: { id } }) as Promise<CorporateRideRequest>;
  }

  // ─── Corridas Corporativas ──────────────────────────────────────────────

  async listRides(tenantId?: string): Promise<(CorporateRide & { empresaNome: string; funcionarioNome: string; centroCustoNome: string | null })[]> {
    const q = this.rideRepo.createQueryBuilder('r').orderBy('r.created_at', 'DESC');
    if (tenantId) q.where('r.tenant_id = :tenantId', { tenantId });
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

  async createRide(tenantId: string, dto: Partial<CorporateRide>, userId?: string): Promise<CorporateRide> {
    const nova = await this.rideRepo.save(this.rideRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'CORPORATE_CORRIDA_CRIACAO', nova.id);
    return nova;
  }

  async updateRideStatus(id: string, status: CorporateRideStatus, userId?: string): Promise<CorporateRide> {
    const corrida = await this.rideRepo.findOne({ where: { id } });
    if (!corrida) throw new NotFoundException('Corrida corporativa não encontrada');
    await this.rideRepo.update(id, { status });
    await this.audit(corrida.tenantId, userId, `CORPORATE_CORRIDA_${status}`, id);
    return this.rideRepo.findOne({ where: { id } }) as Promise<CorporateRide>;
  }

  // ─── Faturamento ────────────────────────────────────────────────────────

  async listInvoices(tenantId?: string): Promise<(CorporateInvoice & { empresaNome: string })[]> {
    const q = this.invoiceRepo.createQueryBuilder('inv').orderBy('inv.created_at', 'DESC');
    if (tenantId) q.where('inv.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  async createInvoice(tenantId: string, dto: Partial<CorporateInvoice>, userId?: string): Promise<CorporateInvoice> {
    const count = await this.invoiceRepo.count();
    const numero = `FAT-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
    const nova = await this.invoiceRepo.save(this.invoiceRepo.create({ ...dto, tenantId, numero }));
    await this.audit(tenantId, userId, 'CORPORATE_FATURA_CRIACAO', nova.id);
    return nova;
  }

  async updateInvoiceStatus(id: string, status: CorporateInvoiceStatus, userId?: string): Promise<CorporateInvoice> {
    const fatura = await this.invoiceRepo.findOne({ where: { id } });
    if (!fatura) throw new NotFoundException('Fatura não encontrada');
    await this.invoiceRepo.update(id, { status });
    await this.audit(fatura.tenantId, userId, `CORPORATE_FATURA_${status}`, id);
    return this.invoiceRepo.findOne({ where: { id } }) as Promise<CorporateInvoice>;
  }
}
