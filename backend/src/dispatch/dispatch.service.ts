import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { DispatchSettings } from './entities/dispatch-settings.entity';
import { DispatchCategoryRule } from './entities/dispatch-category-rule.entity';
import { DispatchModel } from './entities/dispatch-model.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

const aplicabilidadeVazia = () => ({ tipo: 'TODAS', categoriaIds: [] as string[] });

const DEFAULT_METODOS = {
  metodoAtivo: 'OFERTA_ABERTA',
  ofertaAberta: { ativo: true, categoriasAplicaveis: aplicabilidadeVazia(), maxMotoristas: 10, tempoAceiteSeg: 15, expandirAutomaticamente: true, intervaloExpansaoSeg: 10, raioMaximoKm: 10 },
  proximidade: { categoriasAplicaveis: aplicabilidadeVazia(), raioInicialKm: 2, tempoAceiteSeg: 15, expandirAutomaticamente: true, incrementoRaioKm: 1, raioMaximoKm: 8 },
  filaRotativa: { categoriasAplicaveis: aplicabilidadeVazia(), criterio: 'MAIS_TEMPO_SEM_CORRIDA' },
  favorito: { ativo: false, categoriasAplicaveis: aplicabilidadeVazia(), tempoPrioridadeSeg: 30, aposTempoEsgotado: 'OFERTA_ABERTA' },
  especifico: { categoriasAplicaveis: aplicabilidadeVazia(), permiteCentralAtendimento: true, permiteFranquia: true, permiteMatriz: true },
  inteligente: { categoriasAplicaveis: aplicabilidadeVazia() },
};

const DEFAULT_RAIO = {
  raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10,
  expandirAteEncontrar: true, pararAoAtingirMaximo: true, ignorarIndisponiveis: true,
};

const DEFAULT_EXCECOES = {
  exigeOnline: true, exigeAprovado: true, exigeVeiculoAprovado: true, exigeDocumentacaoValida: true, exigeCnhValida: true,
  semBloqueiosAdministrativos: true, semSuspensaoOperacional: true,
  permiteMultiplasCorridasSimultaneas: false, permiteCorridaDurantePausa: false, permiteCorridaSemFotoAprovada: false,
};

const DEFAULT_GERAIS = {
  tempoPadraoAceiteSeg: 15, raioInicialPadraoKm: 3, raioMaximoPadraoKm: 10, expansaoAutomatica: true, tempoEntreExpansoesSeg: 10,
  cancelarAutomaticamenteExpiradas: true, reencaminharRecusadas: true, expandirBuscaAutomaticamente: true, registrarHistoricoDistribuicao: true,
};

// Mescla com os defaults em todos os níveis — protege contra configs salvas antes da
// introdução de um campo novo (mesma função do mock original).
function mesclarMetodos(salvo: Record<string, any> | null | undefined): Record<string, any> {
  if (!salvo) return DEFAULT_METODOS;
  return {
    metodoAtivo: salvo.metodoAtivo ?? DEFAULT_METODOS.metodoAtivo,
    ofertaAberta: { ...DEFAULT_METODOS.ofertaAberta, ...salvo.ofertaAberta, categoriasAplicaveis: salvo.ofertaAberta?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    proximidade: { ...DEFAULT_METODOS.proximidade, ...salvo.proximidade, categoriasAplicaveis: salvo.proximidade?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    filaRotativa: { ...DEFAULT_METODOS.filaRotativa, ...salvo.filaRotativa, categoriasAplicaveis: salvo.filaRotativa?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    favorito: { ...DEFAULT_METODOS.favorito, ...salvo.favorito, categoriasAplicaveis: salvo.favorito?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    especifico: { ...DEFAULT_METODOS.especifico, ...salvo.especifico, categoriasAplicaveis: salvo.especifico?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    inteligente: { ...DEFAULT_METODOS.inteligente, ...salvo.inteligente, categoriasAplicaveis: salvo.inteligente?.categoriasAplicaveis ?? aplicabilidadeVazia() },
  };
}

function modelosPadrao(tenantId: string | null): Partial<DispatchModel>[] {
  const base = (nome: string, descricao: string, metodoPrincipal: string, overrides: Record<string, any> = {}): Partial<DispatchModel> => ({
    tenantId, nome, descricao, metodoPrincipal, padrao: true,
    configuracoes: { ...DEFAULT_METODOS, metodoAtivo: metodoPrincipal, ...overrides },
  });
  return [
    base('Modelo Uber', 'Oferta aberta rápida com expansão automática de raio.', 'OFERTA_ABERTA', { ofertaAberta: { ...DEFAULT_METODOS.ofertaAberta, tempoAceiteSeg: 12, maxMotoristas: 15 } }),
    base('Modelo Oferta Aberta', 'Configuração padrão de oferta aberta da plataforma.', 'OFERTA_ABERTA'),
    base('Modelo Cooperativa', 'Fila rotativa por ordem de entrada, distribuição igualitária.', 'FILA_ROTATIVA', { filaRotativa: { ...DEFAULT_METODOS.filaRotativa, criterio: 'ORDEM_ENTRADA' } }),
    base('Modelo Premium', 'Proximidade com raio inicial reduzido para resposta mais ágil.', 'PROXIMIDADE', { proximidade: { ...DEFAULT_METODOS.proximidade, raioInicialKm: 1, tempoAceiteSeg: 10 } }),
    base('Modelo Executivo', 'Motorista favorito com fallback para proximidade.', 'FAVORITO', { favorito: { ...DEFAULT_METODOS.favorito, ativo: true, tempoPrioridadeSeg: 45, aposTempoEsgotado: 'PROXIMIDADE' } }),
  ];
}

@Injectable()
export class DispatchService {
  constructor(
    @InjectRepository(DispatchSettings) private readonly settingsRepo: Repository<DispatchSettings>,
    @InjectRepository(DispatchCategoryRule) private readonly ruleRepo: Repository<DispatchCategoryRule>,
    @InjectRepository(DispatchModel) private readonly modelRepo: Repository<DispatchModel>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'dispatch', resourceId });
  }

  private async findOrCreateSettings(tenantId: string | null): Promise<DispatchSettings> {
    const existente = await this.settingsRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    if (existente) return existente;
    return this.settingsRepo.save(this.settingsRepo.create({ tenantId, metodos: null, raio: null, excecoes: null, gerais: null }));
  }

  // ─── Métodos de Distribuição ────────────────────────────────────────────

  async getMetodos(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return mesclarMetodos(row.metodos);
  }

  async updateMetodos(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = mesclarMetodos({ ...mesclarMetodos(row.metodos), ...payload });
    await this.settingsRepo.update(row.id, { metodos: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_METODOS_EDICAO', row.id);
    return novo;
  }

  // ─── Raio de Atendimento ─────────────────────────────────────────────────

  async getRaio(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_RAIO, ...row.raio };
  }

  async updateRaio(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_RAIO, ...row.raio, ...payload };
    await this.settingsRepo.update(row.id, { raio: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_RAIO_EDICAO', row.id);
    return novo;
  }

  // ─── Exceções Operacionais ───────────────────────────────────────────────

  async getExcecoes(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_EXCECOES, ...row.excecoes };
  }

  async updateExcecoes(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_EXCECOES, ...row.excecoes, ...payload };
    await this.settingsRepo.update(row.id, { excecoes: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_EXCECOES_EDICAO', row.id);
    return novo;
  }

  // ─── Configurações Gerais ────────────────────────────────────────────────

  async getGerais(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_GERAIS, ...row.gerais };
  }

  async updateGerais(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_GERAIS, ...row.gerais, ...payload };
    await this.settingsRepo.update(row.id, { gerais: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_GERAIS_EDICAO', row.id);
    return novo;
  }

  // ─── Regras por Categoria ────────────────────────────────────────────────

  async listCategoryRules(tenantId: string | null, categorias: { id: string; name: string }[]): Promise<any[]> {
    const salvas = await this.ruleRepo.find({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    const porCategoria = new Map(salvas.map((r) => [r.categoriaId, r]));
    return categorias.map((c) => {
      const r = porCategoria.get(c.id);
      return r
        ? { categoriaId: c.id, categoriaNome: c.name, metodo: r.metodo, tempoAceiteSeg: r.tempoAceiteSeg, raioInicialKm: Number(r.raioInicialKm), raioMaximoKm: Number(r.raioMaximoKm), expansaoAutomatica: r.expansaoAutomatica, ativo: r.ativo }
        : { categoriaId: c.id, categoriaNome: c.name, metodo: 'OFERTA_ABERTA', tempoAceiteSeg: 15, raioInicialKm: 3, raioMaximoKm: 10, expansaoAutomatica: true, ativo: true };
    });
  }

  async upsertCategoryRule(tenantId: string | null, dto: { categoriaId: string; metodo: string; tempoAceiteSeg: number; raioInicialKm: number; raioMaximoKm: number; expansaoAutomatica: boolean; ativo: boolean }, userId?: string): Promise<DispatchCategoryRule> {
    const existente = await this.ruleRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId, categoriaId: dto.categoriaId } });
    const salvo = existente
      ? await this.ruleRepo.save({ ...existente, ...dto })
      : await this.ruleRepo.save(this.ruleRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'DISPATCH_REGRA_CATEGORIA_EDICAO', dto.categoriaId);
    return salvo;
  }

  // ─── Modelos Operacionais ────────────────────────────────────────────────

  async listModels(tenantId: string | null): Promise<DispatchModel[]> {
    const existentes = await this.modelRepo.find({ where: { tenantId: tenantId === null ? IsNull() : tenantId }, order: { criadoEm: 'ASC' } });
    if (existentes.length > 0) return existentes;
    const seeds = modelosPadrao(tenantId).map((s) => this.modelRepo.create(s));
    return this.modelRepo.save(seeds);
  }

  async createModel(tenantId: string | null, dto: { nome: string; descricao?: string; metodoPrincipal: string; configuracoes: Record<string, any> }, userId?: string): Promise<DispatchModel> {
    const novo = await this.modelRepo.save(this.modelRepo.create({ ...dto, tenantId, padrao: false }));
    await this.audit(tenantId, userId, 'DISPATCH_MODELO_CRIACAO', novo.id);
    return novo;
  }

  async removeModel(id: string, requester: RequestingUser): Promise<void> {
    const modelo = await this.modelRepo.findOne({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo não encontrado');
    if (!ADMIN_ROLES.includes(requester.role) && modelo.tenantId !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Acesso negado a modelo de outro tenant');
    }
    if (modelo.padrao) throw new ForbiddenException('Modelos padrão da plataforma não podem ser removidos.');
    await this.modelRepo.delete(id);
    await this.audit(modelo.tenantId, requester.sub, 'DISPATCH_MODELO_EXCLUSAO', id);
  }

  async applyModel(tenantId: string | null, id: string, userId?: string): Promise<Record<string, any>> {
    const modelo = await this.modelRepo.findOne({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo não encontrado');
    const resultado = await this.updateMetodos(tenantId, modelo.configuracoes, userId);
    await this.audit(tenantId, userId, 'DISPATCH_MODELO_APLICADO', id);
    return resultado;
  }
}
