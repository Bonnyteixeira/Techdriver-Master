import { BadRequestException, ConflictException, Injectable, NotFoundException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { CorporateCompany, CorporateCompanyStatus } from './entities/corporate-company.entity';
import { CorporateContract, CorporateContractStatus } from './entities/corporate-contract.entity';
import { CorporateCostCenter, CorporateStatusItem } from './entities/corporate-cost-center.entity';
import { CorporateEmployee } from './entities/corporate-employee.entity';
import { CorporateUsageRule, PERMISSOES_PADRAO, RESTRICOES_PADRAO, CorporatePermissoesUtilizacao, CorporateRestricoesUtilizacao } from './entities/corporate-usage-rule.entity';
import { CorporateRideRequest, CorporateRequestStatus } from './entities/corporate-ride-request.entity';
import { CorporateRide, CorporateRideStatus } from './entities/corporate-ride.entity';
import { CorporateInvoice, CorporateInvoiceStatus, CorporateInvoiceClosing } from './entities/corporate-invoice.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// ADMIN_ROLES (Matriz) opera globalmente por design — franquia só mexe no próprio tenant.
function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

// Leituras fail-closed: franquia travada no próprio tenant, Matriz escolhe via ?tenantId=.
function scopeLeitura(requester: RequestingUser, tenantIdParam?: string): string | undefined {
  return resolveTenantScope(requester, tenantIdParam, { adminRoles: ADMIN_ROLES });
}

function resolveTenantForCreate(tenantIdParam: string, requester: RequestingUser): string {
  assertTenantAccess(tenantIdParam, requester);
  return tenantIdParam;
}

const digits = (s?: string | null) => (s || '').replace(/\D/g, '');

// ── GATE 8 · máquinas de estado ────────────────────────────────────────────
const REQUEST_TRANSICOES: Record<CorporateRequestStatus, CorporateRequestStatus[]> = {
  [CorporateRequestStatus.PENDENTE]: [CorporateRequestStatus.APROVADA, CorporateRequestStatus.REJEITADA],
  [CorporateRequestStatus.APROVADA]: [CorporateRequestStatus.CONVERTIDA, CorporateRequestStatus.REJEITADA],
  [CorporateRequestStatus.REJEITADA]: [],
  [CorporateRequestStatus.CONVERTIDA]: [],
};
const RIDE_TRANSICOES: Record<CorporateRideStatus, CorporateRideStatus[]> = {
  [CorporateRideStatus.SOLICITADA]: [CorporateRideStatus.EM_ANDAMENTO, CorporateRideStatus.CANCELADA],
  [CorporateRideStatus.EM_ANDAMENTO]: [CorporateRideStatus.CONCLUIDA, CorporateRideStatus.CANCELADA],
  [CorporateRideStatus.CONCLUIDA]: [],
  [CorporateRideStatus.CANCELADA]: [],
};
const INVOICE_TRANSICOES: Record<CorporateInvoiceStatus, CorporateInvoiceStatus[]> = {
  [CorporateInvoiceStatus.ABERTA]: [CorporateInvoiceStatus.EMITIDA, CorporateInvoiceStatus.CANCELADA],
  [CorporateInvoiceStatus.EMITIDA]: [CorporateInvoiceStatus.PAGA, CorporateInvoiceStatus.ATRASADA, CorporateInvoiceStatus.CANCELADA],
  [CorporateInvoiceStatus.ATRASADA]: [CorporateInvoiceStatus.PAGA, CorporateInvoiceStatus.CANCELADA],
  [CorporateInvoiceStatus.PAGA]: [CorporateInvoiceStatus.CANCELADA],
  [CorporateInvoiceStatus.CANCELADA]: [],
};

function assertEnum<T extends Record<string, string>>(e: T, valor: unknown, campo: string): T[keyof T] {
  if (typeof valor !== 'string' || !Object.values(e).includes(valor)) {
    throw new BadRequestException(`${campo} inválido — use ${Object.values(e).join(', ')}`);
  }
  return valor as T[keyof T];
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
    private readonly dataSource: DataSource,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string, metadata?: Record<string, unknown>) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'corporate', resourceId, metadata: metadata ?? null });
  }

  /* ══════════════════════════════ EMPRESAS ══════════════════════════════ */

  async listCompanies(requester: RequestingUser, tenantId?: string): Promise<CorporateCompany[]> {
    const q = this.companyRepo.createQueryBuilder('c').orderBy('c.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('c.tenant_id = :tenantId', { tenantId: escopo });
    return q.getMany();
  }

  async createCompany(tenantId: string, dto: Partial<CorporateCompany>, requester: RequestingUser): Promise<CorporateCompany> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    try {
      const novo = await this.companyRepo.save(this.companyRepo.create({ ...dto, tenantId, cnpj: digits(dto.cnpj) || dto.cnpj }));
      await this.audit(tenantId, requester.sub, 'CORPORATE_EMPRESA_CRIACAO', novo.id);
      return novo;
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') throw new ConflictException('Já existe uma empresa com este CNPJ nesta franquia.');
      throw e;
    }
  }

  async updateCompany(id: string, dto: Partial<CorporateCompany>, requester: RequestingUser): Promise<CorporateCompany> {
    const empresa = await this.companyRepo.findOne({ where: { id } });
    if (!empresa) throw new NotFoundException('Empresa não encontrada');
    assertTenantAccess(empresa.tenantId, requester);
    const patch = { ...dto };
    if (patch.cnpj) patch.cnpj = digits(patch.cnpj) || patch.cnpj;
    try {
      await this.companyRepo.update(id, patch);
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') throw new ConflictException('Já existe uma empresa com este CNPJ nesta franquia.');
      throw e;
    }
    await this.audit(empresa.tenantId, requester.sub, 'CORPORATE_EMPRESA_EDICAO', id);
    return this.companyRepo.findOne({ where: { id } }) as Promise<CorporateCompany>;
  }

  async removeCompany(id: string, requester: RequestingUser): Promise<void> {
    const empresa = await this.companyRepo.findOne({ where: { id } });
    if (!empresa) throw new NotFoundException('Empresa não encontrada');
    assertTenantAccess(empresa.tenantId, requester);
    // GATE 8 — não deletar empresa com dependências (contratos/funcionários/
    // corridas/faturas): quebraria histórico financeiro. Inative a empresa.
    const [contratos, funcs, centros, corridas, faturas] = await Promise.all([
      this.contractRepo.count({ where: { empresaId: id } }),
      this.employeeRepo.count({ where: { empresaId: id } }),
      this.costCenterRepo.count({ where: { empresaId: id } }),
      this.rideRepo.count({ where: { empresaId: id } }),
      this.invoiceRepo.count({ where: { empresaId: id } }),
    ]);
    const deps = contratos + funcs + centros + corridas + faturas;
    if (deps > 0) {
      throw new ConflictException(
        `Empresa possui ${deps} registro(s) vinculado(s) (contratos/funcionários/centros/corridas/faturas). Inative a empresa em vez de excluir.`,
      );
    }
    await this.companyRepo.delete(id);
    await this.audit(empresa.tenantId, requester.sub, 'CORPORATE_EMPRESA_EXCLUSAO', id);
  }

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

  /* ══════════════════════════════ CONTRATOS ═════════════════════════════ */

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
    // a empresa do contrato tem de existir e ser da mesma franquia
    await this.assertEmpresaDoTenant(dto.empresaId as string, tenantId);
    const novo = await this.contractRepo.save(this.contractRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_CONTRATO_CRIACAO', novo.id);
    return novo;
  }

  async updateContract(id: string, dto: Partial<CorporateContract>, requester: RequestingUser): Promise<CorporateContract> {
    const contrato = await this.contractRepo.findOne({ where: { id } });
    if (!contrato) throw new NotFoundException('Contrato não encontrado');
    assertTenantAccess(contrato.tenantId, requester);
    const { empresaId: _e, tenantId: _t, ...patch } = dto as Record<string, unknown>;
    await this.contractRepo.update(id, patch);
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

  /* ═══════════════════════════ CENTROS DE CUSTO ═════════════════════════ */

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
    await this.assertEmpresaDoTenant(dto.empresaId as string, tenantId);
    const novo = await this.costCenterRepo.save(this.costCenterRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_CENTRO_CUSTO_CRIACAO', novo.id);
    return novo;
  }

  async updateCostCenter(id: string, dto: Partial<CorporateCostCenter>, requester: RequestingUser): Promise<CorporateCostCenter> {
    const cc = await this.costCenterRepo.findOne({ where: { id } });
    if (!cc) throw new NotFoundException('Centro de custo não encontrado');
    assertTenantAccess(cc.tenantId, requester);
    const { empresaId: _e, tenantId: _t, ...patch } = dto as Record<string, unknown>;
    await this.costCenterRepo.update(id, patch);
    await this.audit(cc.tenantId, requester.sub, 'CORPORATE_CENTRO_CUSTO_EDICAO', id);
    return this.costCenterRepo.findOne({ where: { id } }) as Promise<CorporateCostCenter>;
  }

  async removeCostCenter(id: string, requester: RequestingUser): Promise<void> {
    const cc = await this.costCenterRepo.findOne({ where: { id } });
    if (!cc) throw new NotFoundException('Centro de custo não encontrado');
    assertTenantAccess(cc.tenantId, requester);
    // GATE 8 — preserva o histórico: solta o vínculo nas corridas/funcionários e desativa.
    await this.dataSource.transaction(async (m) => {
      await m.update(CorporateRide, { centroCustoId: id }, { centroCustoId: null });
      await m.update(CorporateEmployee, { centroCustoId: id }, { centroCustoId: null });
      await m.delete(CorporateCostCenter, id);
    });
    await this.audit(cc.tenantId, requester.sub, 'CORPORATE_CENTRO_CUSTO_EXCLUSAO', id);
  }

  /* ═══════════════════════════════ FUNCIONÁRIOS ═════════════════════════ */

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
    await this.assertEmpresaDoTenant(dto.empresaId as string, tenantId);
    if (dto.centroCustoId) await this.assertCentroDaEmpresa(dto.centroCustoId, dto.empresaId as string, tenantId);
    try {
      const novo = await this.employeeRepo.save(this.employeeRepo.create({ ...dto, tenantId, cpf: dto.cpf ? (digits(dto.cpf) || dto.cpf) : dto.cpf }));
      await this.audit(tenantId, requester.sub, 'CORPORATE_FUNCIONARIO_CRIACAO', novo.id);
      return novo;
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') throw new ConflictException('Já existe um funcionário com este CPF nesta empresa.');
      throw e;
    }
  }

  async updateEmployee(id: string, dto: Partial<CorporateEmployee>, requester: RequestingUser): Promise<CorporateEmployee> {
    const func = await this.employeeRepo.findOne({ where: { id } });
    if (!func) throw new NotFoundException('Funcionário não encontrado');
    assertTenantAccess(func.tenantId, requester);
    const { empresaId: _e, tenantId: _t, ...patch } = dto as Record<string, unknown>;
    if (typeof patch.cpf === 'string' && patch.cpf) patch.cpf = digits(patch.cpf) || patch.cpf;
    if (patch.centroCustoId) await this.assertCentroDaEmpresa(patch.centroCustoId as string, func.empresaId, func.tenantId);
    try {
      await this.employeeRepo.update(id, patch);
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') throw new ConflictException('Já existe um funcionário com este CPF nesta empresa.');
      throw e;
    }
    await this.audit(func.tenantId, requester.sub, 'CORPORATE_FUNCIONARIO_EDICAO', id);
    return this.employeeRepo.findOne({ where: { id } }) as Promise<CorporateEmployee>;
  }

  async removeEmployee(id: string, requester: RequestingUser): Promise<void> {
    const func = await this.employeeRepo.findOne({ where: { id } });
    if (!func) throw new NotFoundException('Funcionário não encontrado');
    assertTenantAccess(func.tenantId, requester);
    const [corridas, sols] = await Promise.all([
      this.rideRepo.count({ where: { funcionarioId: id } }),
      this.requestRepo.count({ where: { funcionarioId: id } }),
    ]);
    if (corridas + sols > 0) {
      throw new ConflictException(`Funcionário possui ${corridas + sols} corrida(s)/solicitação(ões). Inative-o em vez de excluir.`);
    }
    await this.employeeRepo.delete(id);
    await this.audit(func.tenantId, requester.sub, 'CORPORATE_FUNCIONARIO_EXCLUSAO', id);
  }

  /* ═══════════════════════════ REGRAS DE UTILIZAÇÃO ════════════════════ */

  async getUsageRule(empresaId: string, tenantId: string, requester: RequestingUser): Promise<CorporateUsageRule> {
    assertTenantAccess(tenantId, requester);
    await this.assertEmpresaDoTenant(empresaId, tenantId);
    const existente = await this.usageRuleRepo.findOne({ where: { empresaId } });
    return existente ?? { empresaId, tenantId, permissoes: { ...PERMISSOES_PADRAO }, restricoes: { ...RESTRICOES_PADRAO } };
  }

  async updateUsageRule(empresaId: string, tenantId: string, permissoes: CorporatePermissoesUtilizacao, restricoes: CorporateRestricoesUtilizacao, requester: RequestingUser): Promise<CorporateUsageRule> {
    assertTenantAccess(tenantId, requester);
    const empresa = await this.assertEmpresaDoTenant(empresaId, tenantId);
    const regra = {
      empresaId, tenantId: empresa.tenantId,
      permissoes: { ...PERMISSOES_PADRAO, ...(permissoes ?? {}) },
      restricoes: { ...RESTRICOES_PADRAO, ...(restricoes ?? {}) },
    };
    const existente = await this.usageRuleRepo.findOne({ where: { empresaId } });
    if (existente) await this.usageRuleRepo.update(empresaId, regra);
    else await this.usageRuleRepo.save(this.usageRuleRepo.create(regra));
    await this.audit(empresa.tenantId, requester.sub, 'CORPORATE_REGRAS_UTILIZACAO_EDICAO', empresaId);
    return regra as CorporateUsageRule;
  }

  /* ══════════════════════════════ SOLICITAÇÕES ═════════════════════════ */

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
    const empresa = await this.assertEmpresaDoTenant(dto.empresaId as string, tenantId);
    await this.assertFuncionarioDaEmpresa(dto.funcionarioId as string, empresa.id, tenantId);
    const nova = await this.requestRepo.save(this.requestRepo.create({ ...dto, tenantId, status: CorporateRequestStatus.PENDENTE }));
    await this.audit(tenantId, requester.sub, 'CORPORATE_SOLICITACAO_CRIACAO', nova.id);
    return nova;
  }

  // GATE 8 — máquina de estados + conversão idempotente para 1 corrida.
  async updateRequestStatus(id: string, statusRaw: unknown, requester: RequestingUser): Promise<CorporateRideRequest> {
    const alvo = assertEnum(CorporateRequestStatus, statusRaw, 'status');
    return this.dataSource.transaction(async (m) => {
      const sol = await m.createQueryBuilder(CorporateRideRequest, 's').setLock('pessimistic_write').where('s.id = :id', { id }).getOne();
      if (!sol) throw new NotFoundException('Solicitação não encontrada');
      assertTenantAccess(sol.tenantId, requester);
      if (sol.status === alvo) throw new ConflictException(`Solicitação já está em ${alvo}.`);
      if (!REQUEST_TRANSICOES[sol.status].includes(alvo)) {
        throw new UnprocessableEntityException(`Transição ${sol.status} → ${alvo} não permitida.`);
      }

      let corridaId: string | undefined;
      if (alvo === CorporateRequestStatus.CONVERTIDA) {
        const jaTem = await m.findOne(CorporateRide, { where: { requestId: id } });
        if (jaTem) { corridaId = jaTem.id; } // idempotente — não cria uma 2ª
        else {
          await this.validarRegrasCorrida(m, {
            tenantId: sol.tenantId, empresaId: sol.empresaId, funcionarioId: sol.funcionarioId,
            centroCustoId: null, categoria: null, valor: 0, data: sol.dataHora,
          });
          const corrida = await m.save(m.create(CorporateRide, {
            tenantId: sol.tenantId, empresaId: sol.empresaId, funcionarioId: sol.funcionarioId,
            data: sol.dataHora, origem: sol.origem, destino: sol.destino, categoria: null,
            valor: 0, centroCustoId: null, requestId: id, status: CorporateRideStatus.SOLICITADA,
          }));
          corridaId = corrida.id;
        }
      }

      await m.update(CorporateRideRequest, id, { status: alvo });
      void this.audit(sol.tenantId, requester.sub, `CORPORATE_SOLICITACAO_${alvo}`, id, corridaId ? { corridaId } : undefined);
      return { ...sol, status: alvo } as CorporateRideRequest;
    });
  }

  /* ══════════════════════════ CORRIDAS CORPORATIVAS ═══════════════════ */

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
    return this.dataSource.transaction(async (m) => {
      await this.validarRegrasCorrida(m, {
        tenantId, empresaId: dto.empresaId as string, funcionarioId: dto.funcionarioId as string,
        centroCustoId: dto.centroCustoId ?? null, categoria: dto.categoria ?? null,
        valor: Number(dto.valor ?? 0), data: dto.data ? new Date(dto.data) : new Date(),
      });
      const nova = await m.save(m.create(CorporateRide, { ...dto, tenantId, invoiceId: null }));
      void this.audit(tenantId, requester.sub, 'CORPORATE_CORRIDA_CRIACAO', nova.id);
      return nova;
    });
  }

  async updateRideStatus(id: string, statusRaw: unknown, requester: RequestingUser): Promise<CorporateRide> {
    const alvo = assertEnum(CorporateRideStatus, statusRaw, 'status');
    const corrida = await this.rideRepo.findOne({ where: { id } });
    if (!corrida) throw new NotFoundException('Corrida corporativa não encontrada');
    assertTenantAccess(corrida.tenantId, requester);
    if (corrida.status === alvo) throw new ConflictException(`Corrida já está em ${alvo}.`);
    if (!RIDE_TRANSICOES[corrida.status].includes(alvo)) {
      throw new UnprocessableEntityException(`Transição ${corrida.status} → ${alvo} não permitida.`);
    }
    if (corrida.invoiceId && alvo === CorporateRideStatus.CANCELADA) {
      throw new ConflictException('Corrida já faturada não pode ser cancelada — cancele a fatura primeiro.');
    }
    await this.rideRepo.update(id, { status: alvo });
    await this.audit(corrida.tenantId, requester.sub, `CORPORATE_CORRIDA_${alvo}`, id);
    return this.rideRepo.findOne({ where: { id } }) as Promise<CorporateRide>;
  }

  /* ══════════════════════════════ FATURAMENTO ══════════════════════════ */

  async listInvoices(requester: RequestingUser, tenantId?: string): Promise<(CorporateInvoice & { empresaNome: string })[]> {
    const q = this.invoiceRepo.createQueryBuilder('inv').orderBy('inv.created_at', 'DESC');
    const escopo = scopeLeitura(requester, tenantId);
    if (escopo) q.where('inv.tenant_id = :tenantId', { tenantId: escopo });
    const rows = await q.getMany();
    const nomes = await this.companyNameMap([...new Set(rows.map((r) => r.empresaId))]);
    return rows.map((r) => ({ ...r, empresaNome: nomes.get(r.empresaId) ?? '—' }));
  }

  // GATE 8 — fatura: 1 por (tenant, empresa, período); `valor` DERIVADO das
  // corridas CONCLUÍDAS ainda não faturadas no período; numeração por tenant.
  async createInvoice(tenantId: string, dto: Partial<CorporateInvoice> & { tipoFechamento?: string }, requester: RequestingUser): Promise<CorporateInvoice> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const empresa = await this.assertEmpresaDoTenant(dto.empresaId as string, tenantId);
    const ini = String(dto.periodoInicio ?? '');
    const fim = String(dto.periodoFim ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ini) || !/^\d{4}-\d{2}-\d{2}$/.test(fim) || ini > fim) {
      throw new BadRequestException('Informe periodoInicio e periodoFim válidos (AAAA-MM-DD).');
    }
    const fechamento = dto.tipoFechamento ? assertEnum(CorporateInvoiceClosing, dto.tipoFechamento, 'tipoFechamento') : undefined;

    return this.dataSource.transaction(async (m) => {
      // serializa geração concorrente por tenant
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`corp-invoice-${tenantId}`]);

      const corridas = await m.createQueryBuilder(CorporateRide, 'r')
        .setLock('pessimistic_write')
        .where('r.tenant_id = :t AND r.empresa_id = :e AND r.invoice_id IS NULL', { t: tenantId, e: empresa.id })
        .andWhere('r.status = :st', { st: CorporateRideStatus.CONCLUIDA })
        .andWhere('r.data::date BETWEEN :ini AND :fim', { ini, fim })
        .getMany();

      const valor = Math.round(corridas.reduce((s, c) => s + Number(c.valor), 0) * 100) / 100;

      // numeração atômica por tenant
      const [{ n }] = await m.query(
        `SELECT count(*)::int n FROM corporate_invoices WHERE tenant_id = $1`, [tenantId]);
      const numero = `FAT-${new Date().getFullYear()}-${tenantId.slice(0, 8)}-${String(Number(n) + 1).padStart(5, '0')}`;

      let nova: CorporateInvoice;
      try {
        nova = await m.save(m.create(CorporateInvoice, {
          tenantId, empresaId: empresa.id, numero,
          periodoInicio: ini, periodoFim: fim,
          ...(fechamento ? { tipoFechamento: fechamento as never } : {}),
          valor, status: CorporateInvoiceStatus.ABERTA,
        }));
      } catch (e) {
        if ((e as { code?: string })?.code === '23505') {
          throw new ConflictException('Já existe fatura para esta empresa neste período.');
        }
        throw e;
      }
      // vincula as corridas à fatura (não podem ser refaturadas)
      if (corridas.length) {
        await m.update(CorporateRide, { id: In(corridas.map((c) => c.id)) }, { invoiceId: nova.id });
      }
      void this.audit(tenantId, requester.sub, 'CORPORATE_FATURA_CRIACAO', nova.id, { corridas: corridas.length, valor });
      return nova;
    });
  }

  async updateInvoiceStatus(id: string, statusRaw: unknown, requester: RequestingUser): Promise<CorporateInvoice> {
    const alvo = assertEnum(CorporateInvoiceStatus, statusRaw, 'status');
    return this.dataSource.transaction(async (m) => {
      const fatura = await m.createQueryBuilder(CorporateInvoice, 'inv').setLock('pessimistic_write').where('inv.id = :id', { id }).getOne();
      if (!fatura) throw new NotFoundException('Fatura não encontrada');
      assertTenantAccess(fatura.tenantId, requester);
      if (fatura.status === alvo) throw new ConflictException(`Fatura já está em ${alvo}.`);
      if (!INVOICE_TRANSICOES[fatura.status].includes(alvo)) {
        throw new UnprocessableEntityException(`Transição ${fatura.status} → ${alvo} não permitida.`);
      }

      // GATE 8 — ponte com a Controladoria oficial (mesma tabela da tela
      // "Receitas Manuais"). PAGA → cria a RECEITA; CANCELADA depois de PAGA → remove.
      if (alvo === CorporateInvoiceStatus.PAGA) {
        const [row] = await m.query(
          `INSERT INTO controladoria_lancamentos (tenant_id, tipo, descricao, categoria, valor, data, competencia, recorrente)
           VALUES ($1,'RECEITA',$2,'Convênio Corporativo',$3,$4::date,$4::date,false) RETURNING id`,
          [fatura.tenantId, `Fatura corporativa ${fatura.numero}`, Number(fatura.valor), fatura.periodoFim],
        );
        await m.update(CorporateInvoice, id, { status: alvo, pagoEm: new Date(), controladoriaLancamentoId: row.id });
      } else if (alvo === CorporateInvoiceStatus.CANCELADA) {
        if (fatura.controladoriaLancamentoId) {
          await m.query(`DELETE FROM controladoria_lancamentos WHERE id = $1`, [fatura.controladoriaLancamentoId]);
        }
        // devolve as corridas ao pool (podem ser refaturadas)
        await m.update(CorporateRide, { invoiceId: id }, { invoiceId: null });
        await m.update(CorporateInvoice, id, { status: alvo, controladoriaLancamentoId: null });
      } else {
        await m.update(CorporateInvoice, id, { status: alvo });
      }
      void this.audit(fatura.tenantId, requester.sub, `CORPORATE_FATURA_${alvo}`, id);
      return { ...fatura, status: alvo } as CorporateInvoice;
    });
  }

  /* ═══════════════════════ HELPERS DE REGRA DE NEGÓCIO ════════════════ */

  private async assertEmpresaDoTenant(empresaId: string, tenantId: string): Promise<CorporateCompany> {
    if (!empresaId) throw new BadRequestException('empresaId é obrigatório.');
    const empresa = await this.companyRepo.findOne({ where: { id: empresaId } });
    if (!empresa || empresa.tenantId !== tenantId) throw new NotFoundException('Empresa não encontrada nesta franquia.');
    return empresa;
  }

  private async assertFuncionarioDaEmpresa(funcionarioId: string, empresaId: string, tenantId: string): Promise<CorporateEmployee> {
    if (!funcionarioId) throw new BadRequestException('funcionarioId é obrigatório.');
    const func = await this.employeeRepo.findOne({ where: { id: funcionarioId } });
    if (!func || func.tenantId !== tenantId) throw new NotFoundException('Funcionário não encontrado nesta franquia.');
    if (func.empresaId !== empresaId) throw new UnprocessableEntityException('O funcionário não pertence a esta empresa.');
    return func;
  }

  private async assertCentroDaEmpresa(centroCustoId: string, empresaId: string, tenantId: string): Promise<void> {
    const cc = await this.costCenterRepo.findOne({ where: { id: centroCustoId } });
    if (!cc || cc.tenantId !== tenantId) throw new NotFoundException('Centro de custo não encontrado nesta franquia.');
    if (cc.empresaId !== empresaId) throw new UnprocessableEntityException('O centro de custo não pertence a esta empresa.');
    if (cc.status === CorporateStatusItem.INATIVO) throw new UnprocessableEntityException('Centro de custo inativo.');
  }

  // O coração da regra de negócio: uma corrida corporativa só nasce se a
  // empresa está ativa e com contrato vigente, o funcionário pertence a ela e
  // está ativo, a política de uso (categoria/horário/dia) permite e os limites
  // (diário/mensal/quantidade + teto da empresa) não estouram.
  private async validarRegrasCorrida(
    m: import('typeorm').EntityManager,
    p: { tenantId: string; empresaId: string; funcionarioId: string; centroCustoId: string | null; categoria: string | null; valor: number; data: Date },
  ): Promise<void> {
    const empresa = await m.findOne(CorporateCompany, { where: { id: p.empresaId } });
    if (!empresa || empresa.tenantId !== p.tenantId) throw new NotFoundException('Empresa não encontrada nesta franquia.');
    if (empresa.status !== CorporateCompanyStatus.ATIVA) throw new UnprocessableEntityException('Empresa inativa — convênio suspenso.');

    const func = await m.findOne(CorporateEmployee, { where: { id: p.funcionarioId } });
    if (!func || func.tenantId !== p.tenantId) throw new NotFoundException('Funcionário não encontrado nesta franquia.');
    if (func.empresaId !== empresa.id) throw new UnprocessableEntityException('O funcionário não pertence a esta empresa.');
    if (func.status === CorporateStatusItem.INATIVO) throw new UnprocessableEntityException('Funcionário desligado — sem acesso ao convênio.');

    if (p.centroCustoId) {
      const cc = await m.findOne(CorporateCostCenter, { where: { id: p.centroCustoId } });
      if (!cc || cc.tenantId !== p.tenantId || cc.empresaId !== empresa.id) throw new UnprocessableEntityException('Centro de custo inválido para esta empresa.');
    }

    // contrato ATIVO vigente na data da corrida
    const hoje = p.data.toISOString().slice(0, 10);
    const contrato = await m.createQueryBuilder(CorporateContract, 'ct')
      .where('ct.empresa_id = :e AND ct.tenant_id = :t AND ct.status = :s', { e: empresa.id, t: p.tenantId, s: CorporateContractStatus.ATIVO })
      .andWhere(':hoje BETWEEN ct.data_inicial AND ct.data_final', { hoje })
      .getOne();
    if (!contrato) throw new UnprocessableEntityException('Empresa sem contrato ATIVO vigente na data da corrida.');

    // política de uso
    const regra = await m.findOne(CorporateUsageRule, { where: { empresaId: empresa.id } });
    const permissoes = { ...PERMISSOES_PADRAO, ...(regra?.permissoes ?? {}) };
    const restricoes = { ...RESTRICOES_PADRAO, ...(regra?.restricoes ?? {}) };

    if (p.categoria) {
      const chave = String(p.categoria).toLowerCase() as keyof typeof permissoes;
      if (chave in permissoes && permissoes[chave] === false) {
        throw new UnprocessableEntityException(`Categoria "${p.categoria}" não permitida pela política da empresa.`);
      }
    }

    const hhmm = `${String(p.data.getHours()).padStart(2, '0')}:${String(p.data.getMinutes()).padStart(2, '0')}`;
    if (restricoes.horarioInicio && restricoes.horarioFim && (hhmm < restricoes.horarioInicio || hhmm > restricoes.horarioFim)) {
      throw new UnprocessableEntityException(`Corrida fora da janela permitida (${restricoes.horarioInicio}–${restricoes.horarioFim}).`);
    }
    const dow = p.data.getDay(); // 0=domingo
    if (Array.isArray(restricoes.diasSemana) && restricoes.diasSemana.length > 0 && !restricoes.diasSemana.includes(dow)) {
      throw new UnprocessableEntityException('Corrida em dia da semana bloqueado pela política da empresa.');
    }

    // limites financeiros — só valem se > 0 e se a corrida tem valor
    if (p.valor > 0) {
      const diaIni = `${hoje} 00:00:00`, diaFim = `${hoje} 23:59:59`;
      const mesIni = `${hoje.slice(0, 7)}-01 00:00:00`;
      const ativos = [CorporateRideStatus.SOLICITADA, CorporateRideStatus.EM_ANDAMENTO, CorporateRideStatus.CONCLUIDA];

      if (Number(func.limiteValorDiario) > 0) {
        const [{ s }] = await m.query(
          `SELECT COALESCE(SUM(valor),0) s FROM corporate_rides WHERE funcionario_id=$1 AND status = ANY($2) AND data BETWEEN $3 AND $4`,
          [func.id, ativos, diaIni, diaFim]);
        if (Number(s) + p.valor > Number(func.limiteValorDiario)) throw new UnprocessableEntityException('Limite diário do funcionário excedido.');
      }
      if (Number(func.limiteValorMensal) > 0) {
        const [{ s }] = await m.query(
          `SELECT COALESCE(SUM(valor),0) s FROM corporate_rides WHERE funcionario_id=$1 AND status = ANY($2) AND data >= $3`,
          [func.id, ativos, mesIni]);
        if (Number(s) + p.valor > Number(func.limiteValorMensal)) throw new UnprocessableEntityException('Limite mensal do funcionário excedido.');
      }
      if (Number(restricoes.limiteFinanceiroMensal) > 0) {
        const [{ s }] = await m.query(
          `SELECT COALESCE(SUM(valor),0) s FROM corporate_rides WHERE empresa_id=$1 AND status = ANY($2) AND data >= $3`,
          [empresa.id, ativos, mesIni]);
        if (Number(s) + p.valor > Number(restricoes.limiteFinanceiroMensal)) throw new UnprocessableEntityException('Teto financeiro mensal da empresa excedido.');
      }
    }
    if (Number(func.limiteQtdCorridas) > 0) {
      const mesIni = `${hoje.slice(0, 7)}-01 00:00:00`;
      const ativos = [CorporateRideStatus.SOLICITADA, CorporateRideStatus.EM_ANDAMENTO, CorporateRideStatus.CONCLUIDA];
      const [{ c }] = await m.query(
        `SELECT count(*)::int c FROM corporate_rides WHERE funcionario_id=$1 AND status = ANY($2) AND data >= $3`,
        [func.id, ativos, mesIni]);
      if (Number(c) + 1 > Number(func.limiteQtdCorridas)) throw new UnprocessableEntityException('Limite de quantidade de corridas do funcionário excedido.');
    }
  }
}
