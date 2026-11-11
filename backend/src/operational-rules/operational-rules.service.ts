import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { OperationalRule, ModeloOperacao, ModoSaque, TimingRepasse } from './entities/operational-rule.entity';
import { UpsertOperationalRuleDto } from './dto/upsert-operational-rule.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

// TD-A01 (Remediação Go-Live): quem pode alterar/apagar regra operacional.
// O rateio motorista/franquia/matriz é decisão de REDE (governança
// Matriz × Franqueado) — nunca decisão comercial local da unidade. Papéis de
// franquia (TENANT_ADMIN/MANAGER/FRANCHISEE) só LEEM. FINANCIAL_ADMIN é papel
// financeiro da Matriz e pode configurar.
export interface RequestingUser {
  sub?: string;
  role: Role | string;
  tenantId?: string | null;
}
const ROLES_ESCRITA: readonly (Role | string)[] = [...MASTER_ROLES, Role.FINANCIAL_ADMIN];

// Regra padrão quando a Matriz nunca configurou nada ainda (nem global, nem
// por tenant) — evita que o resto do sistema (bloqueio automático, cálculo de
// repasse) trave por falta de configuração. Mesmo espírito do fallback Asaas
// dry-run do Payment Routing Engine: nunca quebra, só fica no "padrão de
// fábrica" até alguém configurar de verdade.
const REGRA_PADRAO: Omit<OperationalRule, 'id' | 'tenantId' | 'categoria' | 'cidade' | 'createdAt' | 'updatedAt'> = {
  modeloOperacao: ModeloOperacao.PERCENTUAL,
  // D1 / DEC-01 — a Matriz não recebe por corrida: o rateio é motorista +
  // franquia (percentual da Matriz sempre 0; a coluna guarda só o histórico
  // anterior à decisão — migration 1700000290000).
  percentualMotorista: 80, percentualFranquia: 20, percentualMatriz: 0,
  modoSaque: ModoSaque.MANUAL,
  limiteDiario: null, limiteSemanal: null, limiteMensal: null, quantidadeMaximaSaques: null,
  horarioInicioSaque: null, horarioFimSaque: null, valorMinimoAprovacao: null,
  timingRepasse: TimingRepasse.SEMANAL,
  bloqueioSemDocumento: false, bloqueioAssinaturaVencida: false, bloqueioDiariaAtrasada: false, bloqueioContaSuspensa: true,
  ativo: true,
};

@Injectable()
export class OperationalRulesService {
  constructor(
    @InjectRepository(OperationalRule)
    private readonly repo: Repository<OperationalRule>,
    @InjectRepository(Motorista)
    private readonly motoristasRepo: Repository<Motorista>,
    @InjectRepository(ServiceCategory)
    private readonly serviceCategoriesRepo: Repository<ServiceCategory>,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private assertPodeEscrever(requester: RequestingUser): void {
    if (!ROLES_ESCRITA.includes(requester.role)) {
      throw new ForbiddenException('Somente a Matriz pode configurar regras operacionais (rateio/limites são decisão de rede)');
    }
  }

  // Ressalva 1 — `operational_rules.categoria` guarda um `service_categories.id`
  // (é isso que `CorridasService.finalizar` passa pra resolve()). Antes a UI
  // mandava texto livre (nome), que NUNCA batia com o id da corrida → a regra
  // por categoria caía silenciosamente no fallback do tenant. Aqui validamos
  // no upsert: a categoria tem que existir, ser do MESMO tenant e não estar
  // arquivada (@DeleteDateColumn exclui as soft-deleted automaticamente).
  // `resolve()` continua casando por string crua — uma corrida antiga de uma
  // categoria depois arquivada continua resolvendo a regra que existia.
  private static readonly UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  private async assertCategoriaValida(tenantId: string | null, categoria: string | null): Promise<void> {
    if (!categoria) return;
    if (!tenantId) {
      throw new BadRequestException('Regra por categoria exige uma franquia — selecione a franquia antes de escopar por categoria.');
    }
    if (!OperationalRulesService.UUID_RE.test(categoria)) {
      throw new BadRequestException('Categoria inválida: informe o identificador de uma categoria de corrida desta operação.');
    }
    const existe = await this.serviceCategoriesRepo.findOne({ where: { id: categoria, tenantId } });
    if (!existe) {
      throw new BadRequestException('Categoria inválida: não existe, não pertence a esta operação ou está arquivada.');
    }
  }

  // Menu do Motorista — Carteira ("Modalidade Operacional" / "Repasse
  // Programado"). Reaproveita resolve() (mesma cascata já usada por
  // corridas.service.ts) sem categoria/cidade — é a regra geral do tenant do
  // motorista, sempre com fallback de fábrica, nunca 404.
  async resolveComoMotorista(userId: string): Promise<OperationalRule> {
    const motorista = await this.motoristasRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.resolve(motorista.tenantId, null, null);
  }

  // Cascata do mais específico pro mais genérico: (tenant+categoria+cidade) →
  // (tenant+categoria) → (tenant+cidade) → (tenant) → global (Matriz) → padrão
  // de fábrica se nada foi configurado ainda.
  async resolve(tenantId: string | null, categoria?: string | null, cidade?: string | null): Promise<OperationalRule> {
    const tentativas: Array<{ tenantId: string | null; categoria: string | null; cidade: string | null }> = [];
    if (tenantId && categoria && cidade) tentativas.push({ tenantId, categoria, cidade });
    if (tenantId && categoria) tentativas.push({ tenantId, categoria, cidade: null });
    if (tenantId && cidade) tentativas.push({ tenantId, categoria: null, cidade });
    if (tenantId) tentativas.push({ tenantId, categoria: null, cidade: null });
    tentativas.push({ tenantId: null, categoria: null, cidade: null });

    for (const t of tentativas) {
      const regra = await this.repo.findOne({
        where: { tenantId: t.tenantId ?? IsNull(), categoria: t.categoria ?? IsNull(), cidade: t.cidade ?? IsNull(), ativo: true },
      });
      if (regra) return regra;
    }
    return { id: 'padrao', tenantId: tenantId ?? null, categoria: null, cidade: null, ...REGRA_PADRAO } as OperationalRule;
  }

  async list(tenantId: string | null): Promise<OperationalRule[]> {
    return this.repo.find({ where: { tenantId: tenantId ?? IsNull() }, order: { categoria: 'ASC', cidade: 'ASC' } });
  }

  // D1 / DEC-01 — a Matriz recebe só mensalidade e taxas fixas, nunca uma
  // fatia por corrida: percentual da Matriz diferente de 0 é recusado e o
  // rateio que precisa fechar 100% é motorista + franquia.
  private validarPercentuais(motorista: number, franquia: number, matriz: number): void {
    if (Math.abs(Number(matriz) || 0) > 0.0001) {
      throw new BadRequestException('A Matriz não recebe por corrida — o percentual da Matriz deve ser 0 (rateio só entre motorista e franquia).');
    }
    const soma = Number(motorista) + Number(franquia);
    if (Math.abs(soma - 100) > 0.01) {
      throw new BadRequestException(`Percentual motorista + franquia deve somar 100% (soma atual: ${soma}%)`);
    }
  }

  async upsert(tenantId: string | null, dto: UpsertOperationalRuleDto, requester: RequestingUser): Promise<OperationalRule> {
    this.assertPodeEscrever(requester);
    const categoria = dto.categoria ?? null;
    const cidade = dto.cidade ?? null;
    await this.assertCategoriaValida(tenantId, categoria);
    const existente = await this.repo.findOne({ where: { tenantId: tenantId ?? IsNull(), categoria: categoria ?? IsNull(), cidade: cidade ?? IsNull() } });

    const percentualMotorista = dto.percentualMotorista ?? existente?.percentualMotorista ?? REGRA_PADRAO.percentualMotorista;
    const percentualFranquia = dto.percentualFranquia ?? existente?.percentualFranquia ?? REGRA_PADRAO.percentualFranquia;
    const percentualMatriz = dto.percentualMatriz ?? REGRA_PADRAO.percentualMatriz;
    this.validarPercentuais(percentualMotorista, percentualFranquia, percentualMatriz);

    const payload = { ...REGRA_PADRAO, ...existente, ...dto, tenantId, categoria, cidade, percentualMotorista, percentualFranquia, percentualMatriz };
    delete (payload as any).id; delete (payload as any).createdAt; delete (payload as any).updatedAt;

    let saved: OperationalRule;
    if (existente) {
      await this.repo.update(existente.id, payload);
      saved = (await this.repo.findOne({ where: { id: existente.id } }))!;
    } else {
      saved = await this.repo.save(this.repo.create(payload));
    }

    // TD-A01 / TD-I03: auditoria de toda alteração de regra operacional, com o
    // antes/depois dos percentuais de rateio.
    await this.auditLogs.log({
      tenantId: tenantId ?? undefined,
      userId: requester.sub,
      action: existente ? 'OPERATIONAL_RULE_UPDATED' : 'OPERATIONAL_RULE_CREATED',
      resource: 'operational_rules',
      resourceId: saved.id,
      metadata: {
        escopo: { tenantId, categoria, cidade },
        percentuaisAntes: existente
          ? { motorista: Number(existente.percentualMotorista), franquia: Number(existente.percentualFranquia), matriz: Number(existente.percentualMatriz) }
          : null,
        percentuaisDepois: { motorista: Number(percentualMotorista), franquia: Number(percentualFranquia), matriz: Number(percentualMatriz) },
      },
    }).catch(() => undefined);

    return saved;
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    this.assertPodeEscrever(requester);
    const regra = await this.repo.findOne({ where: { id } });
    if (!regra) throw new NotFoundException('Regra operacional não encontrada');
    await this.repo.delete(id);
    await this.auditLogs.log({
      tenantId: regra.tenantId ?? undefined,
      userId: requester.sub,
      action: 'OPERATIONAL_RULE_DELETED',
      resource: 'operational_rules',
      resourceId: id,
      metadata: {
        escopo: { tenantId: regra.tenantId, categoria: regra.categoria, cidade: regra.cidade },
        percentuais: { motorista: Number(regra.percentualMotorista), franquia: Number(regra.percentualFranquia), matriz: Number(regra.percentualMatriz) },
      },
    }).catch(() => undefined);
  }
}
