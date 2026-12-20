import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { executarComoTenant } from '../common/rls/rls-context';
import {
  CategoriaRequisito, MotoristaCategoria, MotoristaProgresso, ProgressaoEvento, ProgressaoPolitica,
} from './entities/progressao.entity';
import {
  CriteriosDesempenho, MetricasMotorista, OrigemCategoriaMotorista, PoliticaFranquia, PoliticaProgressao,
  RequisitosVeiculo, SECOES_POLITICA, SecaoPolitica, StatusCategoriaMotorista, TipoEventoProgressao,
} from './progressao.tipos';
import {
  atualizarNivel, avaliarCriterios, beneficiosAtivos, cicloDe, criteriosDaCategoria, decidirManutencao,
  mesclarPolitica, nivelPorPontos, validarCriterios, validarPolitica, veiculoAtende, VeiculoParaRequisito,
} from './progressao.regras';
import { ProgressaoMetricasService } from './progressao-metricas.service';

export interface RequisitanteProgressao { sub?: string; role?: string; tenantId?: string | null }

const CACHE_MS = 30_000;
const LOTE = 200;
const TZ_PADRAO = 'America/Sao_Paulo';

const hojeNoFuso = (tz = TZ_PADRAO) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

interface CatalogoTenant {
  categorias: ServiceCategory[];
  porId: Map<string, ServiceCategory>;
  requisitos: Map<string, CategoriaRequisito>;
  entradas: Set<string>;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Motor da progressão de motoristas. Ver progressao.tipos.ts (modelo) e
//  progressao.regras.ts (decisões puras). Este service lê/grava o banco,
//  dispara push e alimenta o despacho (categoriasDespachaveis/prioridades) e o
//  fechamento (descontoComissaoPp).
// ─────────────────────────────────────────────────────────────────────────────
@Injectable()
export class ProgressaoService {
  private readonly logger = new Logger('Progressao');
  private readonly cachePolitica = new Map<string, { valor: PoliticaProgressao; expira: number }>();
  private readonly cacheCatalogo = new Map<string, { valor: CatalogoTenant; expira: number }>();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ProgressaoPolitica) private readonly politicaRepo: Repository<ProgressaoPolitica>,
    @InjectRepository(CategoriaRequisito) private readonly requisitoRepo: Repository<CategoriaRequisito>,
    @InjectRepository(MotoristaCategoria) private readonly concessaoRepo: Repository<MotoristaCategoria>,
    @InjectRepository(MotoristaProgresso) private readonly progressoRepo: Repository<MotoristaProgresso>,
    @InjectRepository(ProgressaoEvento) private readonly eventoRepo: Repository<ProgressaoEvento>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Veiculo) private readonly veiculoRepo: Repository<Veiculo>,
    @InjectRepository(ServiceCategory) private readonly categoriaRepo: Repository<ServiceCategory>,
    private readonly metricas: ProgressaoMetricasService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  // ═══ Política ═══════════════════════════════════════════════════════════

  private invalidarCaches(tenantId?: string | null) {
    if (tenantId) { this.cachePolitica.delete(tenantId); this.cacheCatalogo.delete(tenantId); }
    else { this.cachePolitica.clear(); this.cacheCatalogo.clear(); }
  }

  private async linhaPolitica(tenantId: string | null): Promise<ProgressaoPolitica | null> {
    return this.politicaRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
  }

  async politicaEfetiva(tenantId: string): Promise<PoliticaProgressao> {
    const c = this.cachePolitica.get(tenantId);
    if (c && c.expira > Date.now()) return c.valor;
    const [matriz, franquia] = await Promise.all([this.linhaPolitica(null), this.linhaPolitica(tenantId)]);
    const valor = mesclarPolitica(matriz?.config, franquia?.config);
    this.cachePolitica.set(tenantId, { valor, expira: Date.now() + CACHE_MS });
    return valor;
  }

  /** Painel: padrão da Matriz (+ o que a franquia personalizou e o efetivo, com tenant). */
  async getPolitica(tenantId: string | null) {
    const matriz = await this.linhaPolitica(null);
    const padrao = mesclarPolitica(matriz?.config, null);
    if (!tenantId) return { escopo: 'MATRIZ' as const, padrao, personalizado: null, efetiva: padrao, secoesPersonalizadas: [] as SecaoPolitica[] };
    const franquia = await this.linhaPolitica(tenantId);
    const personalizado = franquia?.config ?? {};
    return {
      escopo: 'FRANQUIA' as const,
      padrao,
      personalizado,
      efetiva: mesclarPolitica(matriz?.config, personalizado),
      secoesPersonalizadas: SECOES_POLITICA.filter((s) => personalizado[s] !== undefined && personalizado[s] !== null),
    };
  }

  /**
   * Grava seções da política. tenantId null = padrão da Matriz. Para a
   * franquia, uma seção com valor `null` volta a herdar o padrão da Matriz.
   */
  async salvarPolitica(tenantId: string | null, secoes: Partial<Record<SecaoPolitica, unknown>>, user: RequisitanteProgressao) {
    const linha = (await this.linhaPolitica(tenantId)) ?? this.politicaRepo.create({ tenantId, config: {} });
    const antes = { ...(linha.config ?? {}) };
    const novo: PoliticaFranquia = { ...(linha.config ?? {}) };
    for (const s of SECOES_POLITICA) {
      if (!(s in secoes)) continue;
      const v = (secoes as any)[s];
      if (v === null) delete (novo as any)[s];
      else (novo as any)[s] = v;
    }
    const erros = validarPolitica(novo);
    // Perfis removidos que ainda são usados por categorias da franquia (ou de qualquer franquia, na Matriz).
    if ('perfis' in secoes) {
      const efetiva = tenantId ? mesclarPolitica((await this.linhaPolitica(null))?.config, novo) : mesclarPolitica(novo, null);
      const ids = new Set(efetiva.perfis.map((p) => p.id));
      const usados = await this.requisitoRepo.find({ where: tenantId ? { tenantId } : {} });
      const orfaos = [...new Set(usados.filter((r) => r.perfilId && !ids.has(r.perfilId)).map((r) => r.perfilId))];
      if (orfaos.length) erros.push(`Perfis em uso por categorias não podem ser removidos: ${orfaos.join(', ')}.`);
    }
    if (erros.length) throw new BadRequestException(erros);
    linha.config = novo;
    linha.updatedBy = user.sub ?? null;
    await this.politicaRepo.save(linha);
    this.invalidarCaches(tenantId ?? undefined);
    void this.auditLogs.log({
      tenantId: tenantId ?? undefined, userId: user.sub, action: tenantId ? 'PROGRESSAO_POLITICA_FRANQUIA_ATUALIZADA' : 'PROGRESSAO_POLITICA_PADRAO_ATUALIZADA',
      resource: 'progressao_politicas', resourceId: linha.id, metadata: { secoes: Object.keys(secoes), antes, depois: novo },
    });
    return this.getPolitica(tenantId);
  }

  // ═══ Requisitos por categoria ═══════════════════════════════════════════

  private async catalogo(tenantId: string): Promise<CatalogoTenant> {
    const c = this.cacheCatalogo.get(tenantId);
    if (c && c.expira > Date.now()) return c.valor;
    const [categorias, requisitos] = await Promise.all([
      this.categoriaRepo.find({ where: { tenantId, active: true }, order: { name: 'ASC' } }),
      this.requisitoRepo.find({ where: { tenantId } }),
    ]);
    const reqMap = new Map(requisitos.map((r) => [r.categoriaId, r]));
    const valor: CatalogoTenant = {
      categorias,
      porId: new Map(categorias.map((x) => [x.id, x])),
      requisitos: reqMap,
      entradas: new Set(categorias.filter((x) => reqMap.get(x.id)?.entrada).map((x) => x.id)),
    };
    this.cacheCatalogo.set(tenantId, { valor, expira: Date.now() + CACHE_MS });
    return valor;
  }

  async listarRequisitos(tenantId: string) {
    const [pol, cat] = await Promise.all([this.politicaEfetiva(tenantId), this.catalogo(tenantId)]);
    const contagens: Array<{ categoria_id: string; status: string; n: number }> = await this.ds.query(
      `SELECT categoria_id::text AS categoria_id, status, COUNT(*)::int AS n FROM motorista_categorias WHERE tenant_id = $1 GROUP BY 1, 2`,
      [tenantId],
    );
    return cat.categorias
      .map((c) => {
        const r = cat.requisitos.get(c.id) ?? null;
        const cont = (st: string) => contagens.find((x) => x.categoria_id === c.id && x.status === st)?.n ?? 0;
        return {
          categoriaId: c.id, nome: c.name, vehicleType: c.vehicleType,
          entrada: r?.entrada ?? false, perfilId: r?.perfilId ?? null, personalizado: r?.personalizado ?? null,
          veiculo: r?.veiculo ?? null, ordem: r?.ordem ?? 0,
          criteriosEfetivos: r?.entrada ? null : criteriosDaCategoria(r, pol),
          motoristas: { ativos: cont('ATIVA'), emAviso: cont('AVISO'), removidos: cont('REMOVIDA') },
        };
      })
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  }

  async salvarRequisito(tenantId: string, categoriaId: string, dto: {
    entrada: boolean; perfilId?: string | null; personalizado?: CriteriosDesempenho | null; veiculo?: RequisitosVeiculo | null; ordem?: number;
  }, user: RequisitanteProgressao) {
    const categoria = await this.categoriaRepo.findOne({ where: { id: categoriaId, tenantId } });
    if (!categoria) throw new NotFoundException('Categoria não encontrada nesta operação');
    const pol = await this.politicaEfetiva(tenantId);
    const erros: string[] = [];
    if (!dto.entrada) {
      if (dto.personalizado) erros.push(...validarCriterios(dto.personalizado, 'Requisitos personalizados'));
      else if (dto.perfilId && !pol.perfis.some((p) => p.id === dto.perfilId)) erros.push('Perfil de requisitos inexistente.');
    }
    const v = dto.veiculo ?? null;
    if (v) {
      if (v.anoMinimo != null && (!Number.isInteger(v.anoMinimo) || v.anoMinimo < 1980 || v.anoMinimo > new Date().getFullYear() + 1)) erros.push('Ano mínimo do veículo inválido.');
      for (const [campo, rot] of [['modelosAceitos', 'Modelos'], ['coresAceitas', 'Cores'], ['carroceriasAceitas', 'Carrocerias']] as const) {
        const lista = (v as any)[campo];
        if (lista != null && (!Array.isArray(lista) || lista.length > 200 || lista.some((x: unknown) => typeof x !== 'string' || !x.trim() || x.length > 60))) erros.push(`${rot} aceitos: lista inválida.`);
      }
    }
    if (dto.ordem != null && (!Number.isInteger(dto.ordem) || dto.ordem < 0 || dto.ordem > 1000)) erros.push('Ordem inválida.');
    if (erros.length) throw new BadRequestException(erros);

    const atual = await this.requisitoRepo.findOne({ where: { categoriaId } });
    const linha = atual ?? this.requisitoRepo.create({ categoriaId, tenantId });
    const antes = atual ? { entrada: atual.entrada, perfilId: atual.perfilId, personalizado: atual.personalizado, veiculo: atual.veiculo, ordem: atual.ordem } : null;
    linha.entrada = !!dto.entrada;
    linha.perfilId = dto.entrada ? null : (dto.personalizado ? null : dto.perfilId ?? null);
    linha.personalizado = dto.entrada ? null : dto.personalizado ?? null;
    linha.veiculo = v && (v.anoMinimo || v.modelosAceitos?.length || v.coresAceitas?.length || v.carroceriasAceitas?.length) ? {
      anoMinimo: v.anoMinimo ?? null,
      modelosAceitos: (v.modelosAceitos ?? []).map((x) => x.trim()),
      coresAceitas: (v.coresAceitas ?? []).map((x) => x.trim()),
      carroceriasAceitas: v.carroceriasAceitas ?? [],
    } : null;
    linha.ordem = dto.ordem ?? linha.ordem ?? 0;
    linha.updatedBy = user.sub ?? null;
    await this.requisitoRepo.save(linha);
    this.invalidarCaches(tenantId);
    void this.auditLogs.log({
      tenantId, userId: user.sub, action: 'PROGRESSAO_REQUISITO_CATEGORIA_ATUALIZADO', resource: 'categoria_requisitos', resourceId: categoriaId,
      metadata: { categoria: categoria.name, antes, depois: { entrada: linha.entrada, perfilId: linha.perfilId, personalizado: linha.personalizado, veiculo: linha.veiculo, ordem: linha.ordem } },
    });
    return (await this.listarRequisitos(tenantId)).find((x) => x.categoriaId === categoriaId);
  }

  // ═══ Motor ══════════════════════════════════════════════════════════════

  /** Reavalia os motoristas ATIVOS do tenant (todos ou só os informados). */
  async avaliarTenant(tenantId: string, motoristaIds?: string[]): Promise<{ avaliados: number; eventos: number }> {
    const pol = await this.politicaEfetiva(tenantId);
    if (!pol.ativo) return { avaliados: 0, eventos: 0 };
    const where = motoristaIds?.length
      ? { tenantId, status: MotoristaSatus.ATIVO, id: In(motoristaIds) }
      : { tenantId, status: MotoristaSatus.ATIVO };
    const motoristas = await this.motoristaRepo.find({ where, select: { id: true, userId: true, createdAt: true, name: true, tenantId: true } });
    let eventos = 0;
    for (let i = 0; i < motoristas.length; i += LOTE) {
      eventos += await this.avaliarLote(tenantId, pol, motoristas.slice(i, i + LOTE));
    }
    return { avaliados: motoristas.length, eventos };
  }

  private paraRequisito(v: Veiculo, cat: CatalogoTenant): VeiculoParaRequisito {
    return {
      ano: v.ano ?? null, marca: v.marca ?? null, modelo: v.modelo ?? null, cor: v.cor ?? null,
      carroceria: v.carroceria ?? null, tipoBase: v.serviceCategoryId ? cat.porId.get(v.serviceCategoryId)?.vehicleType ?? null : null,
    };
  }

  private veiculoCompativel(veiculos: Veiculo[], categoria: ServiceCategory, cat: CatalogoTenant): { ok: boolean; motivos: string[] } {
    if (veiculos.length === 0) return { ok: false, motivos: ['Nenhum veículo ativo'] };
    let motivos: string[] = [];
    for (const v of veiculos) {
      if (v.serviceCategoryId === categoria.id) return { ok: true, motivos: [] };
      const r = veiculoAtende(this.paraRequisito(v, cat), categoria.vehicleType, cat.requisitos.get(categoria.id)?.veiculo);
      if (r.ok) return r;
      motivos = r.motivos;
    }
    return { ok: false, motivos };
  }

  private async avaliarLote(tenantId: string, pol: PoliticaProgressao, motoristas: Motorista[]): Promise<number> {
    const cat = await this.catalogo(tenantId);
    const ids = motoristas.map((m) => m.id);
    const hoje = hojeNoFuso();
    const ciclo = cicloDe(hoje, pol.niveis.cicloMeses);
    const [metricas, veiculos, concessoes, progressos] = await Promise.all([
      this.metricas.calcular(tenantId, motoristas, pol.avaliacao, ciclo.inicio, pol.niveis.pontosPorCorrida),
      this.veiculoRepo.find({ where: { motoristaId: In(ids), status: VeiculoStatus.ATIVO } }),
      this.concessaoRepo.find({ where: { motoristaId: In(ids) } }),
      this.progressoRepo.find({ where: { motoristaId: In(ids) } }),
    ]);
    const veicPor = new Map<string, Veiculo[]>();
    for (const v of veiculos) veicPor.set(v.motoristaId, [...(veicPor.get(v.motoristaId) ?? []), v]);
    const concPor = new Map<string, MotoristaCategoria[]>();
    for (const c of concessoes) concPor.set(c.motoristaId, [...(concPor.get(c.motoristaId) ?? []), c]);
    const progPor = new Map(progressos.map((p) => [p.motoristaId, p]));
    const desdeAviso = await this.metricas.corridasDesde(tenantId, concessoes
      .filter((c) => c.status === StatusCategoriaMotorista.AVISO && c.avisoEm)
      .map((c) => ({ motoristaId: c.motoristaId, desde: new Date(c.avisoEm as Date) })));

    let eventos = 0;
    for (const m of motoristas) {
      const met = metricas.get(m.id)!;
      const meusVeiculos = veicPor.get(m.id) ?? [];
      const minhas = new Map((concPor.get(m.id) ?? []).map((c) => [c.categoriaId, c]));
      const notificar: Array<{ titulo: string; corpo: string }> = [];

      for (const categoria of cat.categorias) {
        const req = cat.requisitos.get(categoria.id);
        const atual = minhas.get(categoria.id);
        const ehEntrada = !!req?.entrada;

        if (ehEntrada) {
          // Categoria inicial: entra quem tem veículo compatível (uma vez — remoção manual é respeitada).
          if (!atual && this.veiculoCompativel(meusVeiculos, categoria, cat).ok) {
            await this.concessaoRepo.save(this.concessaoRepo.create({ tenantId, motoristaId: m.id, categoriaId: categoria.id, status: StatusCategoriaMotorista.ATIVA, origem: OrigemCategoriaMotorista.ENTRADA }));
            await this.registrarEvento(tenantId, m.id, TipoEventoProgressao.ENTRADA, `Liberado na categoria de entrada ${categoria.name}`, { categoriaId: categoria.id });
            eventos++;
          } else if (atual && atual.status === StatusCategoriaMotorista.AVISO) {
            await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.ATIVA, avisoEm: null, avisoMotivo: null });
          }
          continue;
        }

        const criterios = criteriosDaCategoria(req, pol);
        if (!criterios || atual?.fixada) continue; // categoria sem regra automática, ou decisão manual fixada

        if (!atual || atual.status === StatusCategoriaMotorista.REMOVIDA) {
          const r = avaliarCriterios(met, criterios, pol.avaliacao, 'acesso');
          if (!r.atende) continue;
          if (atual) await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.ATIVA, origem: OrigemCategoriaMotorista.PROMOCAO, avisoEm: null, avisoMotivo: null, removidaEm: null, concedidaEm: new Date() });
          else await this.concessaoRepo.save(this.concessaoRepo.create({ tenantId, motoristaId: m.id, categoriaId: categoria.id, status: StatusCategoriaMotorista.ATIVA, origem: OrigemCategoriaMotorista.PROMOCAO }));
          const veic = this.veiculoCompativel(meusVeiculos, categoria, cat);
          await this.registrarEvento(tenantId, m.id, TipoEventoProgressao.PROMOVIDO, `Promovido para ${categoria.name}`, { categoriaId: categoria.id, detalhe: { veiculoCompativel: veic.ok, motivosVeiculo: veic.motivos } });
          notificar.push(veic.ok
            ? { titulo: `Parabéns! Você agora atende ${categoria.name}`, corpo: `Seu desempenho liberou a categoria ${categoria.name}. As corridas dela já podem chegar para você.` }
            : { titulo: `Você conquistou ${categoria.name}`, corpo: `Seu desempenho liberou ${categoria.name}, mas o seu veículo ainda não atende: ${veic.motivos.join('; ')}.` });
          eventos++;
          continue;
        }

        const manut = avaliarCriterios(met, criterios, pol.avaliacao, 'manutencao');
        const corridasDesdeAviso = atual.avisoEm ? desdeAviso.get(`${m.id}|${new Date(atual.avisoEm).getTime()}`) ?? 0 : 0;
        const decisao = decidirManutencao({
          status: atual.status, ehEntrada: false, fixada: atual.fixada, atendeManutencao: manut.atende,
          corridasDesdeAviso, carenciaCorridas: pol.avaliacao.carenciaCorridas,
        });
        const motivo = manut.itens.filter((i) => !i.ok && !i.soAcesso).map((i) => i.criterio === 'CANCELAMENTO'
          ? `${i.rotulo} ${i.atual}% (máximo ${i.exigido}%)`
          : i.criterio === 'NOTA' ? `${i.rotulo} ${Number(i.atual).toFixed(2)} (mínimo ${i.exigido.toFixed(2)})` : `${i.rotulo} ${i.atual}% (mínimo ${i.exigido}%)`).join('; ');
        if (decisao === 'AVISAR') {
          await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.AVISO, avisoEm: new Date(), avisoMotivo: motivo });
          await this.registrarEvento(tenantId, m.id, TipoEventoProgressao.AVISO, `Aviso em ${categoria.name}: ${motivo}`, { categoriaId: categoria.id, detalhe: { carenciaCorridas: pol.avaliacao.carenciaCorridas } });
          notificar.push({ titulo: `Atenção: categoria ${categoria.name}`, corpo: `${motivo}. Você tem as próximas ${pol.avaliacao.carenciaCorridas} corridas para recuperar e manter ${categoria.name}.` });
          eventos++;
        } else if (decisao === 'RECUPERAR') {
          await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.ATIVA, avisoEm: null, avisoMotivo: null });
          await this.registrarEvento(tenantId, m.id, TipoEventoProgressao.RECUPERADO, `Recuperou o padrão de ${categoria.name}`, { categoriaId: categoria.id });
          notificar.push({ titulo: `Tudo certo em ${categoria.name}`, corpo: `Você voltou ao padrão exigido e mantém a categoria ${categoria.name}.` });
          eventos++;
        } else if (decisao === 'REBAIXAR') {
          await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.REMOVIDA, removidaEm: new Date(), avisoMotivo: motivo });
          await this.registrarEvento(tenantId, m.id, TipoEventoProgressao.REBAIXADO, `Saiu de ${categoria.name} após a carência: ${motivo}`, { categoriaId: categoria.id, detalhe: { corridasDesdeAviso } });
          notificar.push({ titulo: `Você deixou de atender ${categoria.name}`, corpo: `A carência terminou sem recuperar o padrão (${motivo}). Você volta a ${categoria.name} assim que cumprir os requisitos de novo.` });
          eventos++;
        } else if (atual.status === StatusCategoriaMotorista.AVISO && motivo && motivo !== atual.avisoMotivo) {
          await this.concessaoRepo.update(atual.id, { avisoMotivo: motivo });
        }
      }

      // Níveis de fidelidade.
      const prog = progPor.get(m.id);
      let nivelCodigo: string | null = null;
      let garantidoAte: string | null = null;
      let benef = { ativos: false, motivo: null as string | null };
      if (pol.niveis.ativo && pol.niveis.lista.length) {
        const conquistado = nivelPorPontos(met.pontosCiclo, pol.niveis);
        const r = atualizarNivel({ atual: prog?.nivelCodigo ?? null, garantidoAte: prog?.nivelGarantidoAte ?? null, conquistado, hoje, fimProximoCiclo: ciclo.fimProximo, niveis: pol.niveis });
        nivelCodigo = r.codigo;
        garantidoAte = r.garantidoAte;
        const nivel = pol.niveis.lista.find((n) => n.codigo === r.codigo) ?? pol.niveis.lista[0];
        benef = beneficiosAtivos(nivel, met, pol.avaliacao);
        if (r.mudanca && prog) { // primeira avaliação não gera evento de "subiu" para quem só está entrando no programa
          const subiu = r.mudanca === 'SUBIU';
          await this.registrarEvento(tenantId, m.id, subiu ? TipoEventoProgressao.NIVEL_SUBIU : TipoEventoProgressao.NIVEL_CAIU,
            subiu ? `Subiu para o nível ${nivel.nome}` : `Nível passou para ${nivel.nome}`, { nivel: nivel.codigo });
          if (subiu) notificar.push({ titulo: `Você chegou ao nível ${nivel.nome}!`, corpo: `Nível garantido até ${garantidoAte?.split('-').reverse().join('/')}. Veja seus benefícios em Minha evolução.` });
          eventos++;
        }
      }
      await this.progressoRepo.save(this.progressoRepo.create({
        motoristaId: m.id, tenantId, metricas: met, nivelCodigo, nivelGarantidoAte: garantidoAte,
        cicloInicio: ciclo.inicio, cicloFim: ciclo.fim, beneficiosAtivos: benef.ativos, beneficiosMotivo: benef.motivo, calculadoEm: new Date(),
      }));

      if (m.userId && this.notifications) {
        for (const n of notificar) {
          void this.notifications.notifyWithPush(m.userId, tenantId, n.titulo, n.corpo, m.id, 'progressao').catch((e: Error) => this.logger.warn(`push da progressão falhou: ${e.message}`));
        }
      }
    }
    return eventos;
  }

  private async registrarEvento(tenantId: string, motoristaId: string, tipo: TipoEventoProgressao, descricao: string,
    extra: { categoriaId?: string; nivel?: string; detalhe?: Record<string, unknown>; criadoPor?: string } = {}) {
    await this.eventoRepo.save(this.eventoRepo.create({
      tenantId, motoristaId, tipo, descricao, categoriaId: extra.categoriaId ?? null, nivel: extra.nivel ?? null,
      detalhe: extra.detalhe ?? null, criadoPor: extra.criadoPor ?? null,
    }));
  }

  // ═══ Consultas (painel e app) ═══════════════════════════════════════════

  /** Visão completa de um motorista: métricas, categorias (com progresso por critério), nível, eventos. */
  async detalheMotorista(motoristaId: string, opts: { recalcular?: boolean } = {}) {
    const m = await this.motoristaRepo.findOne({ where: { id: motoristaId } });
    if (!m) throw new NotFoundException('Motorista não encontrado');
    const pol = await this.politicaEfetiva(m.tenantId);
    let prog = await this.progressoRepo.findOne({ where: { motoristaId } });
    const velho = !prog || Date.now() - new Date(prog.calculadoEm).getTime() > 10 * 60_000;
    if (pol.ativo && m.status === MotoristaSatus.ATIVO && (opts.recalcular || velho)) {
      await executarComoTenant(m.tenantId, 'progressao:detalhe', () => this.avaliarTenant(m.tenantId, [m.id]));
      prog = await this.progressoRepo.findOne({ where: { motoristaId } });
    }
    const cat = await this.catalogo(m.tenantId);
    const hoje = hojeNoFuso();
    const ciclo = cicloDe(hoje, pol.niveis.cicloMeses);
    const met: MetricasMotorista = prog?.metricas ?? (await this.metricas.calcular(m.tenantId, [m], pol.avaliacao, ciclo.inicio, pol.niveis.pontosPorCorrida)).get(m.id)!;
    const [concessoes, veiculos, eventos] = await Promise.all([
      this.concessaoRepo.find({ where: { motoristaId } }),
      this.veiculoRepo.find({ where: { motoristaId, status: VeiculoStatus.ATIVO } }),
      this.eventoRepo.find({ where: { motoristaId }, order: { createdAt: 'DESC' }, take: 50 }),
    ]);
    const porCat = new Map(concessoes.map((c) => [c.categoriaId, c]));
    const avisos = concessoes.filter((c) => c.status === StatusCategoriaMotorista.AVISO && c.avisoEm);
    const desdeAviso = await this.metricas.corridasDesde(m.tenantId, avisos.map((c) => ({ motoristaId, desde: new Date(c.avisoEm as Date) })));
    const semConcessao = concessoes.length === 0;

    const categorias = cat.categorias.map((categoria) => {
      const req = cat.requisitos.get(categoria.id) ?? null;
      const conc = porCat.get(categoria.id) ?? null;
      const criterios = req?.entrada ? null : criteriosDaCategoria(req, pol);
      const acesso = criterios ? avaliarCriterios(met, criterios, pol.avaliacao, 'acesso') : null;
      const veic = this.veiculoCompativel(veiculos, categoria, cat);
      const legado = semConcessao && (veiculos.some((v) => v.serviceCategoryId === categoria.id) || !!req?.entrada);
      const liberada = conc ? conc.status !== StatusCategoriaMotorista.REMOVIDA : legado;
      const corridasNoAviso = conc?.avisoEm ? desdeAviso.get(`${motoristaId}|${new Date(conc.avisoEm).getTime()}`) ?? 0 : 0;
      return {
        categoriaId: categoria.id, nome: categoria.name, vehicleType: categoria.vehicleType, ordem: req?.ordem ?? 0,
        entrada: !!req?.entrada, automatica: !!criterios,
        status: conc?.status ?? (legado ? StatusCategoriaMotorista.ATIVA : null),
        origem: conc?.origem ?? (legado ? OrigemCategoriaMotorista.LEGADO : null),
        fixada: conc?.fixada ?? false, recebendo: conc?.recebendo ?? true,
        liberada,
        recebeCorridas: liberada && (conc?.recebendo ?? true) && veic.ok,
        veiculoCompativel: veic.ok, motivosVeiculo: veic.motivos,
        criterios: acesso?.itens ?? [],
        elegivel: acesso?.atende ?? false,
        aviso: conc?.status === StatusCategoriaMotorista.AVISO ? {
          desde: conc.avisoEm, motivo: conc.avisoMotivo,
          corridasFeitas: corridasNoAviso, corridasRestantes: Math.max(0, pol.avaliacao.carenciaCorridas - corridasNoAviso),
        } : null,
        concedidaEm: conc?.concedidaEm ?? null, removidaEm: conc?.removidaEm ?? null,
      };
    }).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));

    let nivel: any = null;
    if (pol.niveis.ativo && pol.niveis.lista.length) {
      const atual = pol.niveis.lista.find((n) => n.codigo === prog?.nivelCodigo) ?? nivelPorPontos(met.pontosCiclo, pol.niveis);
      const idx = pol.niveis.lista.findIndex((n) => n.codigo === atual.codigo);
      const conquistadoNoCiclo = nivelPorPontos(met.pontosCiclo, pol.niveis);
      const proximo = pol.niveis.lista.find((n) => n.pontosMin > met.pontosCiclo) ?? null;
      const b = beneficiosAtivos(atual, met, pol.avaliacao);
      nivel = {
        atual, indice: idx, pontosCiclo: met.pontosCiclo, pontosPorCorrida: pol.niveis.pontosPorCorrida,
        conquistadoNoCiclo: conquistadoNoCiclo.codigo,
        proximo: proximo ? { codigo: proximo.codigo, nome: proximo.nome, cor: proximo.cor, pontosMin: proximo.pontosMin, faltam: +(proximo.pontosMin - met.pontosCiclo).toFixed(2) } : null,
        garantidoAte: prog?.nivelGarantidoAte ?? null, ciclo: { inicio: ciclo.inicio, fim: ciclo.fim },
        beneficiosAtivos: b.ativos, motivoPausa: b.motivo,
        niveis: pol.niveis.lista,
      };
    }

    return {
      motorista: { id: m.id, nome: m.name, status: m.status, tenantId: m.tenantId },
      progressaoAtiva: pol.ativo,
      metricas: met,
      calculadoEm: prog?.calculadoEm ?? null,
      regras: { ...pol.avaliacao },
      categorias,
      nivel,
      eventos: eventos.map((e) => ({ id: e.id, tipo: e.tipo, descricao: e.descricao, categoriaId: e.categoriaId, nivel: e.nivel, createdAt: e.createdAt, manual: !!e.criadoPor })),
    };
  }

  async detalheDoUsuarioMotorista(userId: string) {
    const m = await this.motoristaRepo.findOne({ where: { userId }, select: { id: true } });
    if (!m) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.detalheMotorista(m.id);
  }

  async alterarRecebimento(userId: string, categoriaId: string, recebendo: boolean) {
    const m = await this.motoristaRepo.findOne({ where: { userId } });
    if (!m) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    const conc = await this.concessaoRepo.findOne({ where: { motoristaId: m.id, categoriaId } });
    if (!conc || conc.status === StatusCategoriaMotorista.REMOVIDA) throw new BadRequestException('Categoria não liberada para você');
    if (!recebendo) {
      const outras = await this.concessaoRepo.count({ where: { motoristaId: m.id, recebendo: true, status: In([StatusCategoriaMotorista.ATIVA, StatusCategoriaMotorista.AVISO]) } });
      if (outras <= 1) throw new BadRequestException('Mantenha ao menos uma categoria ativa para receber corridas');
    }
    await this.concessaoRepo.update(conc.id, { recebendo });
    return this.detalheMotorista(m.id);
  }

  /** Painel: concede (fixada) uma categoria a um motorista — decisão manual da franquia. */
  async concederManual(motoristaId: string, categoriaId: string, requester: RequisitanteProgressao, motivo?: string) {
    const { m, categoria } = await this.validarAlvo(motoristaId, categoriaId, requester);
    const atual = await this.concessaoRepo.findOne({ where: { motoristaId, categoriaId } });
    if (atual) await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.ATIVA, origem: OrigemCategoriaMotorista.MANUAL, fixada: true, avisoEm: null, avisoMotivo: null, removidaEm: null, concedidaEm: new Date() });
    else await this.concessaoRepo.save(this.concessaoRepo.create({ tenantId: m.tenantId, motoristaId, categoriaId, status: StatusCategoriaMotorista.ATIVA, origem: OrigemCategoriaMotorista.MANUAL, fixada: true }));
    await this.registrarEvento(m.tenantId, motoristaId, TipoEventoProgressao.CONCEDIDO_MANUAL, `Categoria ${categoria.name} liberada pela franquia${motivo ? `: ${motivo}` : ''}`, { categoriaId, criadoPor: requester.sub });
    void this.auditLogs.log({ tenantId: m.tenantId, userId: requester.sub, action: 'PROGRESSAO_CATEGORIA_CONCEDIDA', resource: 'motorista_categorias', resourceId: motoristaId, metadata: { categoriaId, categoria: categoria.name, motivo: motivo ?? null } });
    if (m.userId && this.notifications) void this.notifications.notifyWithPush(m.userId, m.tenantId, `Categoria ${categoria.name} liberada`, `A franquia liberou a categoria ${categoria.name} para você.`, m.id, 'progressao').catch(() => undefined);
    return this.detalheMotorista(motoristaId);
  }

  /** Painel: remove (fixada) uma categoria — o motor não volta a liberar sozinho. */
  async removerManual(motoristaId: string, categoriaId: string, requester: RequisitanteProgressao, motivo?: string) {
    const { m, categoria } = await this.validarAlvo(motoristaId, categoriaId, requester);
    const atual = await this.concessaoRepo.findOne({ where: { motoristaId, categoriaId } });
    if (atual) await this.concessaoRepo.update(atual.id, { status: StatusCategoriaMotorista.REMOVIDA, origem: OrigemCategoriaMotorista.MANUAL, fixada: true, removidaEm: new Date(), avisoMotivo: motivo ?? null });
    else await this.concessaoRepo.save(this.concessaoRepo.create({ tenantId: m.tenantId, motoristaId, categoriaId, status: StatusCategoriaMotorista.REMOVIDA, origem: OrigemCategoriaMotorista.MANUAL, fixada: true, removidaEm: new Date(), avisoMotivo: motivo ?? null }));
    await this.registrarEvento(m.tenantId, motoristaId, TipoEventoProgressao.REMOVIDO_MANUAL, `Categoria ${categoria.name} removida pela franquia${motivo ? `: ${motivo}` : ''}`, { categoriaId, criadoPor: requester.sub });
    void this.auditLogs.log({ tenantId: m.tenantId, userId: requester.sub, action: 'PROGRESSAO_CATEGORIA_REMOVIDA', resource: 'motorista_categorias', resourceId: motoristaId, metadata: { categoriaId, categoria: categoria.name, motivo: motivo ?? null } });
    return this.detalheMotorista(motoristaId);
  }

  /** Painel: devolve a categoria ao controle automático (desfaz a decisão manual). */
  async liberarAutomatico(motoristaId: string, categoriaId: string, requester: RequisitanteProgressao) {
    const { m, categoria } = await this.validarAlvo(motoristaId, categoriaId, requester);
    const atual = await this.concessaoRepo.findOne({ where: { motoristaId, categoriaId } });
    if (atual) await this.concessaoRepo.update(atual.id, { fixada: false });
    void this.auditLogs.log({ tenantId: m.tenantId, userId: requester.sub, action: 'PROGRESSAO_CATEGORIA_AUTOMATICA', resource: 'motorista_categorias', resourceId: motoristaId, metadata: { categoriaId, categoria: categoria.name } });
    return this.detalheMotorista(motoristaId, { recalcular: true });
  }

  private async validarAlvo(motoristaId: string, categoriaId: string, requester: RequisitanteProgressao) {
    const m = await this.motoristaRepo.findOne({ where: { id: motoristaId } });
    if (!m) throw new NotFoundException('Motorista não encontrado');
    this.assertTenant(m.tenantId, requester);
    const categoria = await this.categoriaRepo.findOne({ where: { id: categoriaId, tenantId: m.tenantId } });
    if (!categoria) throw new NotFoundException('Categoria não encontrada na operação do motorista');
    return { m, categoria };
  }

  assertTenant(tenantId: string, requester: RequisitanteProgressao) {
    const franquia = ['TENANT_ADMIN', 'MANAGER', 'FRANCHISEE'].includes(String(requester.role));
    if (franquia && requester.tenantId !== tenantId) throw new ForbiddenException('Motorista de outra operação');
  }

  /** Painel: visão geral da operação. */
  async resumo(tenantId: string) {
    const [pol, cat] = await Promise.all([this.politicaEfetiva(tenantId), this.catalogo(tenantId)]);
    const [porCat, porNivel, avisos, eventos, totais] = await Promise.all([
      this.ds.query(`SELECT categoria_id::text AS categoria_id, status, COUNT(*)::int AS n FROM motorista_categorias WHERE tenant_id = $1 GROUP BY 1, 2`, [tenantId]),
      this.ds.query(`SELECT COALESCE(p.nivel_codigo, '') AS nivel, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE p.beneficios_ativos)::int AS com_beneficio
                       FROM motorista_progresso p JOIN motoristas m ON m.id = p.motorista_id AND m.status = 'ATIVO' WHERE p.tenant_id = $1 GROUP BY 1`, [tenantId]),
      this.ds.query(`SELECT mc.motorista_id::text AS motorista_id, m.name AS motorista, mc.categoria_id::text AS categoria_id, mc.aviso_em, mc.aviso_motivo,
                            (SELECT COUNT(*)::int FROM corridas c WHERE c.motorista_id = mc.motorista_id AND c.status = 'FINALIZADA' AND c.finalizado_at >= mc.aviso_em) AS corridas_feitas
                       FROM motorista_categorias mc JOIN motoristas m ON m.id = mc.motorista_id
                      WHERE mc.tenant_id = $1 AND mc.status = 'AVISO' ORDER BY mc.aviso_em ASC LIMIT 200`, [tenantId]),
      this.ds.query(`SELECT e.id, e.tipo, e.descricao, e.created_at, e.motorista_id::text AS motorista_id, m.name AS motorista
                       FROM progressao_eventos e JOIN motoristas m ON m.id = e.motorista_id
                      WHERE e.tenant_id = $1 ORDER BY e.created_at DESC LIMIT 40`, [tenantId]),
      this.ds.query(`SELECT COUNT(*)::int AS ativos, MAX(p.calculado_em) AS ultima
                       FROM motoristas m LEFT JOIN motorista_progresso p ON p.motorista_id = m.id
                      WHERE m.tenant_id = $1 AND m.status = 'ATIVO' AND m.deleted_at IS NULL`, [tenantId]),
    ]);
    const nome = (id: string) => cat.porId.get(id)?.name ?? 'Categoria removida';
    return {
      progressaoAtiva: pol.ativo,
      niveisAtivos: pol.niveis.ativo,
      motoristasAtivos: Number(totais[0]?.ativos ?? 0),
      ultimaAvaliacao: totais[0]?.ultima ?? null,
      categoriaEntradaConfigurada: cat.entradas.size > 0,
      categorias: cat.categorias.map((c) => {
        const n = (st: string) => porCat.find((x: any) => x.categoria_id === c.id && x.status === st)?.n ?? 0;
        const r = cat.requisitos.get(c.id);
        return { categoriaId: c.id, nome: c.name, entrada: !!r?.entrada, automatica: !r?.entrada && !!criteriosDaCategoria(r, pol), ativos: n('ATIVA'), emAviso: n('AVISO'), removidos: n('REMOVIDA'), ordem: r?.ordem ?? 0 };
      }).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)),
      niveis: pol.niveis.lista.map((nv) => {
        const row = porNivel.find((x: any) => x.nivel === nv.codigo);
        return { codigo: nv.codigo, nome: nv.nome, cor: nv.cor, motoristas: Number(row?.n ?? 0), comBeneficio: Number(row?.com_beneficio ?? 0) };
      }),
      avisos: avisos.map((a: any) => ({
        motoristaId: a.motorista_id, motorista: a.motorista, categoriaId: a.categoria_id, categoria: nome(a.categoria_id),
        desde: a.aviso_em, motivo: a.aviso_motivo, corridasFeitas: Number(a.corridas_feitas), corridasRestantes: Math.max(0, pol.avaliacao.carenciaCorridas - Number(a.corridas_feitas)),
      })),
      eventos: eventos.map((e: any) => ({ id: e.id, tipo: e.tipo, descricao: e.descricao, createdAt: e.created_at, motoristaId: e.motorista_id, motorista: e.motorista })),
    };
  }

  /** Painel: lista de motoristas com suas categorias e nível (tela "Categorias e Níveis"). */
  async listarMotoristas(tenantId: string, filtro: { busca?: string; categoriaId?: string; status?: string; nivel?: string }) {
    const pol = await this.politicaEfetiva(tenantId);
    const cat = await this.catalogo(tenantId);
    const params: unknown[] = [tenantId];
    let where = `m.tenant_id = $1 AND m.deleted_at IS NULL AND m.status = 'ATIVO'`;
    if (filtro.busca?.trim()) { params.push(`%${filtro.busca.trim()}%`); where += ` AND m.name ILIKE $${params.length}`; }
    if (filtro.nivel) { params.push(filtro.nivel); where += ` AND p.nivel_codigo = $${params.length}`; }
    if (filtro.categoriaId) {
      params.push(filtro.categoriaId);
      const st = filtro.status && ['ATIVA', 'AVISO', 'REMOVIDA'].includes(filtro.status) ? filtro.status : null;
      if (st) params.push(st);
      where += ` AND EXISTS (SELECT 1 FROM motorista_categorias x WHERE x.motorista_id = m.id AND x.categoria_id = $${st ? params.length - 1 : params.length}${st ? ` AND x.status = $${params.length}` : ''})`;
    } else if (filtro.status === 'AVISO') {
      where += ` AND EXISTS (SELECT 1 FROM motorista_categorias x WHERE x.motorista_id = m.id AND x.status = 'AVISO')`;
    }
    const linhas: any[] = await this.ds.query(
      `SELECT m.id::text AS id, m.name AS nome, p.nivel_codigo, p.beneficios_ativos, p.metricas, p.calculado_em
         FROM motoristas m LEFT JOIN motorista_progresso p ON p.motorista_id = m.id
        WHERE ${where} ORDER BY m.name ASC LIMIT 500`,
      params,
    );
    const concessoes = linhas.length ? await this.concessaoRepo.find({ where: { motoristaId: In(linhas.map((l) => l.id)) } }) : [];
    return linhas.map((l) => ({
      motoristaId: l.id, nome: l.nome,
      nivel: l.nivel_codigo ? pol.niveis.lista.find((n) => n.codigo === l.nivel_codigo) ?? null : null,
      beneficiosAtivos: !!l.beneficios_ativos,
      metricas: l.metricas ?? null, calculadoEm: l.calculado_em,
      categorias: concessoes.filter((c) => c.motoristaId === l.id).map((c) => ({
        categoriaId: c.categoriaId, nome: cat.porId.get(c.categoriaId)?.name ?? 'Categoria removida', status: c.status, origem: c.origem, fixada: c.fixada, recebendo: c.recebendo,
      })),
    }));
  }

  // ═══ Despacho e fechamento ══════════════════════════════════════════════

  /**
   * Categorias que cada candidato pode atender, ou `null` com a progressão
   * desligada (o despacho mantém a regra antiga: categoria do veículo).
   * Motorista sem nenhuma concessão ainda (aprovado há minutos, antes do
   * motor rodar) atende a categoria do próprio veículo + as de entrada.
   */
  async categoriasDespachaveis(tenantId: string, motoristaIds: string[], veiculosAtivos: Veiculo[]): Promise<Map<string, Set<string>> | null> {
    const pol = await this.politicaEfetiva(tenantId);
    if (!pol.ativo) return null;
    const cat = await this.catalogo(tenantId);
    const concessoes = motoristaIds.length ? await this.concessaoRepo.find({ where: { motoristaId: In(motoristaIds) } }) : [];
    const concPor = new Map<string, MotoristaCategoria[]>();
    for (const c of concessoes) concPor.set(c.motoristaId, [...(concPor.get(c.motoristaId) ?? []), c]);
    const veicPor = new Map<string, Veiculo[]>();
    for (const v of veiculosAtivos) veicPor.set(v.motoristaId, [...(veicPor.get(v.motoristaId) ?? []), v]);

    const resultado = new Map<string, Set<string>>();
    for (const id of motoristaIds) {
      const veics = veicPor.get(id) ?? [];
      const minhas = concPor.get(id) ?? [];
      const base = minhas.length
        ? minhas.filter((c) => c.recebendo && c.status !== StatusCategoriaMotorista.REMOVIDA).map((c) => c.categoriaId)
        : [...new Set([...veics.map((v) => v.serviceCategoryId).filter((x): x is string => !!x), ...cat.entradas])];
      const ok = new Set<string>();
      for (const catId of base) {
        const categoria = cat.porId.get(catId);
        if (categoria && this.veiculoCompativel(veics, categoria, cat).ok) ok.add(catId);
      }
      resultado.set(id, ok);
    }
    return resultado;
  }

  /** Prioridade de nível no despacho (só com benefícios ativos), ou null sem níveis. */
  async prioridades(tenantId: string, motoristaIds: string[]): Promise<{ toleranciaKm: number; mapa: Map<string, number> } | null> {
    const pol = await this.politicaEfetiva(tenantId);
    if (!pol.ativo || !pol.niveis.ativo || motoristaIds.length === 0) return null;
    if (!pol.niveis.lista.some((n) => n.beneficios.prioridadeDespacho > 0)) return null;
    const progs = await this.progressoRepo.find({ where: { motoristaId: In(motoristaIds) }, select: { motoristaId: true, nivelCodigo: true, beneficiosAtivos: true } });
    const mapa = new Map<string, number>();
    for (const p of progs) {
      if (!p.beneficiosAtivos) continue;
      const nv = pol.niveis.lista.find((n) => n.codigo === p.nivelCodigo);
      if (nv?.beneficios.prioridadeDespacho) mapa.set(p.motoristaId, nv.beneficios.prioridadeDespacho);
    }
    return { toleranciaKm: pol.niveis.toleranciaPrioridadeKm, mapa };
  }

  /** Desconto (pontos percentuais) na comissão pelo nível do motorista — 0 sem benefício ativo. */
  async descontoComissao(tenantId: string, motoristaId: string | null | undefined): Promise<{ descontoPp: number; nivel: string | null }> {
    if (!motoristaId) return { descontoPp: 0, nivel: null };
    const pol = await this.politicaEfetiva(tenantId);
    if (!pol.ativo || !pol.niveis.ativo) return { descontoPp: 0, nivel: null };
    const p = await this.progressoRepo.findOne({ where: { motoristaId }, select: { motoristaId: true, nivelCodigo: true, beneficiosAtivos: true } });
    if (!p?.beneficiosAtivos) return { descontoPp: 0, nivel: p?.nivelCodigo ?? null };
    const nv = pol.niveis.lista.find((n) => n.codigo === p.nivelCodigo);
    return { descontoPp: nv?.beneficios.descontoComissaoPp ?? 0, nivel: nv?.codigo ?? null };
  }
}
