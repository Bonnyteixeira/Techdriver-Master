import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { SupportSlaConfig } from './entities/support-sla-config.entity';
import { SupportTeamMember } from './entities/support-team-member.entity';
import { SupportKnowledgeArticle, KnowledgeStatus } from './entities/support-knowledge-article.entity';
import { SupportFaqItem } from './entities/support-faq-item.entity';
import { TicketCategory } from './entities/support-ticket.entity';
import { HrEmployee, HrStatusFuncionario } from '../hr/entities/hr-employee.entity';
import { UpsertSlaConfigDto } from './dto/sla-config.dto';
import { UpsertTeamMemberDto } from './dto/team-member.dto';
import { CreateKnowledgeArticleDto, UpdateKnowledgeArticleDto } from './dto/knowledge-article.dto';
import { CreateFaqItemDto, UpdateFaqItemDto } from './dto/faq-item.dto';
import { assertTenantAccess, ScopedRequester } from '../common/utils/tenant-scope.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Gate Final Enterprise (2026-09) — SLA/Equipes/Base de Conhecimento/FAQ
// migrados de localStorage pro backend real. Mesmo padrão de isolamento e
// auditoria já usado em SupportService (findOneForRequester/assertTenantAccess
// + AuditLogsService.log), pra fechar as 4 ressalvas apontadas no gate
// anterior. `registrarAuditoriaSuporte()` (localStorage) foi removido do
// frontend — audit_logs agora é a única fonte de auditoria do módulo.
const SLA_PADRAO: Record<TicketCategory, { resposta: number; resolucao: number }> = {
  [TicketCategory.TECNICO]: { resposta: 4, resolucao: 24 },
  [TicketCategory.FINANCEIRO]: { resposta: 4, resolucao: 24 },
  [TicketCategory.OPERACIONAL]: { resposta: 2, resolucao: 8 },
  [TicketCategory.JURIDICO]: { resposta: 8, resolucao: 48 },
  [TicketCategory.MARKETING]: { resposta: 8, resolucao: 48 },
  [TicketCategory.OUTRO]: { resposta: 8, resolucao: 24 },
};

@Injectable()
export class SupportOpsService {
  constructor(
    @InjectRepository(SupportSlaConfig) private readonly slaRepo: Repository<SupportSlaConfig>,
    @InjectRepository(SupportTeamMember) private readonly teamRepo: Repository<SupportTeamMember>,
    @InjectRepository(SupportKnowledgeArticle) private readonly articleRepo: Repository<SupportKnowledgeArticle>,
    @InjectRepository(SupportFaqItem) private readonly faqRepo: Repository<SupportFaqItem>,
    @InjectRepository(HrEmployee) private readonly hrEmployeeRepo: Repository<HrEmployee>,
    private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string | null | undefined, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'support', resourceId });
  }

  /* ═══════════════════════════════════ SLA ══════════════════════════════════ */
  // scope=null (Matriz sem filtro): devolve as configs globais (linhas com
  // tenant_id IS NULL). scope=<tenantId>: devolve o efetivo por categoria —
  // linha da própria franquia, senão a global, senão o hardcoded de fábrica.

  async listSlaConfigs(scope: string | null): Promise<SupportSlaConfig[]> {
    if (!scope) {
      // Achado real (Gate Final, execução HTTP real): TypeORM's find() nunca
      // traduz `{ tenantId: null }` pra "IS NULL" sozinho — precisa de
      // IsNull() explícito, senão lança TypeORMError em runtime (500). Um
      // mock de unit test não capturava isso por não replicar essa validação
      // real do ORM — só a chamada HTTP contra o Postgres de verdade revelou.
      const globais = await this.slaRepo.find({ where: { tenantId: IsNull() } });
      return Object.values(TicketCategory).map((categoria) => globais.find((g) => g.categoria === categoria) ?? this.slaFabrica(null, categoria));
    }
    const [proprias, globais] = await Promise.all([
      this.slaRepo.find({ where: { tenantId: scope } }),
      this.slaRepo.find({ where: { tenantId: IsNull() } }),
    ]);
    return Object.values(TicketCategory).map((categoria) =>
      proprias.find((p) => p.categoria === categoria) ?? globais.find((g) => g.categoria === categoria) ?? this.slaFabrica(scope, categoria));
  }

  private slaFabrica(tenantId: string | null, categoria: TicketCategory): SupportSlaConfig {
    const padrao = SLA_PADRAO[categoria];
    return { id: '', tenantId, categoria, tempoRespostaHoras: padrao.resposta, tempoResolucaoHoras: padrao.resolucao, ativo: true } as SupportSlaConfig;
  }

  async upsertSlaConfig(scope: string | null, dto: UpsertSlaConfigDto, requester: ScopedRequester): Promise<SupportSlaConfig> {
    const existente = await this.slaRepo.findOne({ where: { tenantId: scope ?? IsNull(), categoria: dto.categoria } });
    const salvo = await this.slaRepo.save(this.slaRepo.create({
      ...existente,
      tenantId: scope,
      categoria: dto.categoria,
      tempoRespostaHoras: dto.tempoRespostaHoras,
      tempoResolucaoHoras: dto.tempoResolucaoHoras,
      ativo: dto.ativo ?? true,
    }));
    await this.audit(scope, requester.sub, `SUPPORT_SLA_ATUALIZACAO_${dto.categoria}`, salvo.id);
    return salvo;
  }

  /* ═══════════════════════════════════ Equipes ═══════════════════════════════ */

  async listTeamMembers(scope: string | null): Promise<SupportTeamMember[]> {
    return this.teamRepo.find({ where: scope ? { tenantId: scope } : {}, order: { createdAt: 'DESC' } });
  }

  // tenantId NUNCA vem do cliente — sempre resolvido a partir do próprio
  // funcionário no RH, e checado contra o escopo do requisitante (franquia só
  // pode montar equipe com funcionários do próprio tenant; Matriz, de
  // qualquer um). Funcionário desligado (INATIVO) não pode ser escalado.
  async upsertTeamMember(scope: string | null, dto: UpsertTeamMemberDto, requester: ScopedRequester): Promise<SupportTeamMember> {
    const funcionario = await this.hrEmployeeRepo.findOne({ where: { id: dto.funcionarioId } });
    if (!funcionario) throw new NotFoundException('Funcionário não encontrado.');
    assertTenantAccess(funcionario.tenantId, requester);
    if (scope && funcionario.tenantId !== scope) {
      throw new BadRequestException('Funcionário não pertence à franquia informada.');
    }
    if (funcionario.status === HrStatusFuncionario.INATIVO) {
      throw new BadRequestException('Funcionário desligado não pode ser escalado para a equipe de suporte.');
    }
    const existente = await this.teamRepo.findOne({ where: { funcionarioId: dto.funcionarioId } });
    const salvo = await this.teamRepo.save(this.teamRepo.create({
      ...existente,
      tenantId: funcionario.tenantId ?? scope ?? undefined,
      funcionarioId: dto.funcionarioId,
      area: dto.area,
      disponivel: dto.disponivel,
    }));
    await this.audit(salvo.tenantId, requester.sub, 'SUPPORT_EQUIPE_ATUALIZACAO', salvo.id);
    return salvo;
  }

  async removeTeamMember(funcionarioId: string, requester: ScopedRequester): Promise<void> {
    const atual = await this.teamRepo.findOne({ where: { funcionarioId } });
    if (!atual) throw new NotFoundException('Registro de equipe não encontrado.');
    assertTenantAccess(atual.tenantId, requester);
    await this.teamRepo.delete(atual.id);
    await this.audit(atual.tenantId, requester.sub, 'SUPPORT_EQUIPE_REMOCAO', atual.id);
  }

  /* ═══════════════════════════ Base de Conhecimento ══════════════════════════ */

  async listKnowledgeArticles(scope: string | null): Promise<SupportKnowledgeArticle[]> {
    const q = this.articleRepo.createQueryBuilder('a').orderBy('a.updated_at', 'DESC');
    if (scope) q.where('(a.tenant_id IS NULL OR a.tenant_id = :tenantId)', { tenantId: scope });
    return q.getMany();
  }

  async createKnowledgeArticle(scope: string | null, dto: CreateKnowledgeArticleDto, autor: string, requester: ScopedRequester): Promise<SupportKnowledgeArticle> {
    const salvo = await this.articleRepo.save(this.articleRepo.create({
      tenantId: scope, titulo: dto.titulo, categoria: dto.categoria, conteudo: dto.conteudo,
      tags: dto.tags ?? [], status: dto.status ?? KnowledgeStatus.RASCUNHO, autor,
    }));
    await this.audit(scope, requester.sub, 'SUPPORT_BASE_CONHECIMENTO_CRIACAO', salvo.id);
    return salvo;
  }

  async updateKnowledgeArticle(id: string, dto: UpdateKnowledgeArticleDto, requester: ScopedRequester): Promise<SupportKnowledgeArticle> {
    const atual = await this.articleRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Artigo não encontrado.');
    assertTenantAccess(atual.tenantId, requester);
    await this.articleRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'SUPPORT_BASE_CONHECIMENTO_ALTERACAO', id);
    return this.articleRepo.findOne({ where: { id } }) as Promise<SupportKnowledgeArticle>;
  }

  async removeKnowledgeArticle(id: string, requester: ScopedRequester): Promise<void> {
    const atual = await this.articleRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Artigo não encontrado.');
    assertTenantAccess(atual.tenantId, requester);
    await this.articleRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'SUPPORT_BASE_CONHECIMENTO_EXCLUSAO', id);
  }

  /* ═════════════════════════════════════ FAQ ═════════════════════════════════ */

  async listFaqItems(scope: string | null): Promise<SupportFaqItem[]> {
    const q = this.faqRepo.createQueryBuilder('f').orderBy('f.ordem', 'ASC');
    if (scope) q.where('(f.tenant_id IS NULL OR f.tenant_id = :tenantId)', { tenantId: scope });
    return q.getMany();
  }

  async createFaqItem(scope: string | null, dto: CreateFaqItemDto, requester: ScopedRequester): Promise<SupportFaqItem> {
    const total = await this.faqRepo.count({ where: scope ? { tenantId: scope } : {} });
    const salvo = await this.faqRepo.save(this.faqRepo.create({
      tenantId: scope, pergunta: dto.pergunta, resposta: dto.resposta, categoria: dto.categoria, ordem: dto.ordem ?? total,
    }));
    await this.audit(scope, requester.sub, 'SUPPORT_FAQ_CRIACAO', salvo.id);
    return salvo;
  }

  async updateFaqItem(id: string, dto: UpdateFaqItemDto, requester: ScopedRequester): Promise<SupportFaqItem> {
    const atual = await this.faqRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Pergunta não encontrada.');
    assertTenantAccess(atual.tenantId, requester);
    await this.faqRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'SUPPORT_FAQ_ALTERACAO', id);
    return this.faqRepo.findOne({ where: { id } }) as Promise<SupportFaqItem>;
  }

  async removeFaqItem(id: string, requester: ScopedRequester): Promise<void> {
    const atual = await this.faqRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Pergunta não encontrada.');
    assertTenantAccess(atual.tenantId, requester);
    await this.faqRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'SUPPORT_FAQ_EXCLUSAO', id);
  }

  // Troca a `ordem` de dois itens atomicamente (mover pra cima/baixo) — uma
  // única transação evita que uma reordenação concorrente deixe os dois itens
  // com a mesma `ordem` (inofensivo pro dado, mas visualmente instável).
  async swapFaqOrder(idA: string, idB: string, requester: ScopedRequester): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(SupportFaqItem);
      const [a, b] = await Promise.all([repo.findOne({ where: { id: idA } }), repo.findOne({ where: { id: idB } })]);
      if (!a || !b) throw new NotFoundException('Pergunta não encontrada.');
      assertTenantAccess(a.tenantId, requester);
      assertTenantAccess(b.tenantId, requester);
      const ordemA = a.ordem;
      await repo.update(a.id, { ordem: b.ordem });
      await repo.update(b.id, { ordem: ordemA });
    });
    await this.audit(requester.tenantId, requester.sub, 'SUPPORT_FAQ_REORDENACAO', idA);
  }
}
