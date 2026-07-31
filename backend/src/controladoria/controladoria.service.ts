import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento, TipoLancamentoControladoria } from './entities/controladoria-lancamento.entity';
import { CreateCentroCustoDto, UpdateCentroCustoDto } from './dto/centro-custo.dto';
import { CreateLancamentoControladoriaDto, UpdateLancamentoControladoriaDto } from './dto/lancamento.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { assertTenantAccess, scopedTenantId, RequestingUser } from '../billing-plans/billing-plans.service';

export { RequestingUser };

// P8 (hardening) — módulo Controladoria: antes desta implementação, Centros
// de Custo e os lançamentos manuais de Receitas/Despesas viviam só em
// localStorage (achado do fork financeiro da auditoria) — dado financeiro
// real tratado como preferência de navegador, sem persistência de servidor,
// sem auditoria, perdido ao trocar de dispositivo. "Receitas/Despesas
// Automáticas" (montadas a partir de Payments/Corridas/Assinaturas/Royalties/
// Diárias já reais) não são tocadas aqui — seguem sendo agregadas no
// frontend a partir de dados já reais de outros módulos, o que nunca foi o
// problema.
@Injectable()
export class ControladoriaService {
  constructor(
    @InjectRepository(ControladoriaCentroCusto)
    private readonly centroCustoRepo: Repository<ControladoriaCentroCusto>,
    @InjectRepository(ControladoriaLancamento)
    private readonly lancamentoRepo: Repository<ControladoriaLancamento>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // ─── Centros de Custo ─────────────────────────────────────────────────

  async listCentrosCusto(requester: RequestingUser, tenantId?: string): Promise<ControladoriaCentroCusto[]> {
    const scoped = scopedTenantId(requester, tenantId);
    return this.centroCustoRepo.find({ where: scoped ? { tenantId: scoped } : {}, order: { createdAt: 'DESC' } });
  }

  async createCentroCusto(tenantId: string, dto: CreateCentroCustoDto, requester: RequestingUser): Promise<ControladoriaCentroCusto> {
    assertTenantAccess(tenantId, requester);
    const criado = await this.centroCustoRepo.save(this.centroCustoRepo.create({ ...dto, tenantId }));
    void this.auditLogsService.log({ tenantId, userId: requester.sub, action: 'CONTROLADORIA_CENTRO_CUSTO_CRIACAO', resource: 'controladoria_centro_custo', resourceId: criado.id });
    return criado;
  }

  async updateCentroCusto(id: string, dto: UpdateCentroCustoDto, requester: RequestingUser): Promise<ControladoriaCentroCusto> {
    const atual = await this.findCentroCusto(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.centroCustoRepo.update(id, dto);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'CONTROLADORIA_CENTRO_CUSTO_EDICAO', resource: 'controladoria_centro_custo', resourceId: id });
    return this.findCentroCusto(id);
  }

  async removeCentroCusto(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.findCentroCusto(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.centroCustoRepo.delete(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'CONTROLADORIA_CENTRO_CUSTO_EXCLUSAO', resource: 'controladoria_centro_custo', resourceId: id });
  }

  private async findCentroCusto(id: string): Promise<ControladoriaCentroCusto> {
    const centro = await this.centroCustoRepo.findOne({ where: { id } });
    if (!centro) throw new NotFoundException('Centro de custo não encontrado');
    return centro;
  }

  // ─── Lançamentos (Receitas Manuais / Despesas) ───────────────────────

  async listLancamentos(requester: RequestingUser, tenantId?: string, tipo?: TipoLancamentoControladoria): Promise<ControladoriaLancamento[]> {
    const scoped = scopedTenantId(requester, tenantId);
    const where: Record<string, unknown> = {};
    if (scoped) where.tenantId = scoped;
    if (tipo) where.tipo = tipo;
    return this.lancamentoRepo.find({ where, order: { data: 'DESC', createdAt: 'DESC' } });
  }

  async createLancamento(tenantId: string, dto: CreateLancamentoControladoriaDto, requester: RequestingUser): Promise<ControladoriaLancamento> {
    assertTenantAccess(tenantId, requester);
    const criado = await this.lancamentoRepo.save(this.lancamentoRepo.create({ ...dto, tenantId }));
    void this.auditLogsService.log({
      tenantId, userId: requester.sub,
      action: dto.tipo === TipoLancamentoControladoria.RECEITA ? 'CONTROLADORIA_RECEITA_CRIACAO' : 'CONTROLADORIA_DESPESA_CRIACAO',
      resource: 'controladoria_lancamento', resourceId: criado.id,
    });
    return criado;
  }

  async updateLancamento(id: string, dto: UpdateLancamentoControladoriaDto, requester: RequestingUser): Promise<ControladoriaLancamento> {
    const atual = await this.findLancamento(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.lancamentoRepo.update(id, dto);
    void this.auditLogsService.log({
      tenantId: atual.tenantId, userId: requester.sub,
      action: atual.tipo === TipoLancamentoControladoria.RECEITA ? 'CONTROLADORIA_RECEITA_EDICAO' : 'CONTROLADORIA_DESPESA_EDICAO',
      resource: 'controladoria_lancamento', resourceId: id,
    });
    return this.findLancamento(id);
  }

  async removeLancamento(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.findLancamento(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.lancamentoRepo.delete(id);
    void this.auditLogsService.log({
      tenantId: atual.tenantId, userId: requester.sub,
      action: atual.tipo === TipoLancamentoControladoria.RECEITA ? 'CONTROLADORIA_RECEITA_EXCLUSAO' : 'CONTROLADORIA_DESPESA_EXCLUSAO',
      resource: 'controladoria_lancamento', resourceId: id,
    });
  }

  private async findLancamento(id: string): Promise<ControladoriaLancamento> {
    const lancamento = await this.lancamentoRepo.findOne({ where: { id } });
    if (!lancamento) throw new NotFoundException('Lançamento não encontrado');
    return lancamento;
  }
}
