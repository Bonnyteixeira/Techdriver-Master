import {
  ConfigNiveis, CriteriosDesempenho, MetricasMotorista, NivelFidelidade, POLITICA_PADRAO, PoliticaFranquia,
  PoliticaProgressao, RegrasAvaliacao, RequisitosVeiculo, SECOES_POLITICA, StatusCategoriaMotorista,
} from './progressao.tipos';

// ─────────────────────────────────────────────────────────────────────────────
//  Regras puras da progressão (sem I/O) — o ProgressaoService lê o banco e
//  decide aqui; os testes cobrem cada regra sem montar o service.
// ─────────────────────────────────────────────────────────────────────────────

const clonar = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Padrão do código ← seções da Matriz ← seções da franquia (seção inteira substitui). */
export function mesclarPolitica(matriz: PoliticaFranquia | null | undefined, franquia: PoliticaFranquia | null | undefined): PoliticaProgressao {
  const base: PoliticaProgressao = clonar(POLITICA_PADRAO);
  for (const camada of [matriz, franquia]) {
    if (!camada) continue;
    for (const secao of SECOES_POLITICA) {
      if (camada[secao] !== undefined && camada[secao] !== null) (base as any)[secao] = clonar(camada[secao]);
    }
  }
  return base;
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Validação de uma política (ou de seções dela). Devolve a lista de erros em português. */
export function validarPolitica(p: PoliticaFranquia): string[] {
  const erros: string[] = [];
  if (p.ativo !== undefined && p.ativo !== null && typeof p.ativo !== 'boolean') erros.push('"ativo" deve ser verdadeiro ou falso.');
  if (p.avaliacao) {
    const a = p.avaliacao as RegrasAvaliacao;
    const faixa = (campo: keyof RegrasAvaliacao, min: number, max: number, rotulo: string) => {
      if (!num(a[campo]) || (a[campo] as number) < min || (a[campo] as number) > max) erros.push(`${rotulo} deve estar entre ${min} e ${max}.`);
    };
    faixa('janelaAvaliacoes', 10, 5000, 'Janela de avaliações');
    faixa('janelaDias', 7, 365, 'Janela de dias das taxas');
    faixa('carenciaCorridas', 1, 1000, 'Carência (corridas)');
    faixa('minAmostraTaxas', 0, 1000, 'Amostra mínima das taxas');
    faixa('minAvaliacoesNota', 0, 1000, 'Avaliações mínimas para a nota');
  }
  if (p.perfis) {
    if (!Array.isArray(p.perfis) || p.perfis.length === 0) erros.push('Cadastre ao menos um perfil de requisitos.');
    else {
      const ids = new Set<string>();
      for (const pf of p.perfis) {
        if (!pf?.id || !/^[A-Z0-9_]{2,30}$/.test(pf.id)) erros.push(`Perfil "${pf?.nome ?? '?'}": código inválido (use letras maiúsculas, números e _).`);
        if (ids.has(pf.id)) erros.push(`Perfil com código repetido: ${pf.id}.`);
        ids.add(pf.id);
        if (!pf.nome?.trim()) erros.push(`Perfil ${pf.id}: informe o nome.`);
        erros.push(...validarCriterios(pf, `Perfil ${pf.nome || pf.id}`));
      }
    }
  }
  if (p.niveis) {
    const n = p.niveis as ConfigNiveis;
    if (typeof n.ativo !== 'boolean') erros.push('Níveis: "ativo" deve ser verdadeiro ou falso.');
    if (![1, 2, 3, 4, 6, 12].includes(n.cicloMeses)) erros.push('Ciclo dos níveis deve ser de 1, 2, 3, 4, 6 ou 12 meses.');
    if (!num(n.pontosPorCorrida) || n.pontosPorCorrida <= 0 || n.pontosPorCorrida > 100) erros.push('Pontos por corrida deve estar entre 0,01 e 100.');
    if (!num(n.toleranciaPrioridadeKm) || n.toleranciaPrioridadeKm < 0 || n.toleranciaPrioridadeKm > 20) erros.push('Tolerância de prioridade deve estar entre 0 e 20 km.');
    if (!Array.isArray(n.lista) || n.lista.length < 1 || n.lista.length > 10) erros.push('Cadastre de 1 a 10 níveis.');
    else {
      if (n.lista[0].pontosMin !== 0) erros.push('O primeiro nível (base) deve começar em 0 pontos.');
      const codigos = new Set<string>();
      n.lista.forEach((nv, i) => {
        const r = `Nível ${nv?.nome || i + 1}`;
        if (!nv?.codigo || !/^[A-Z0-9_]{2,30}$/.test(nv.codigo)) erros.push(`${r}: código inválido.`);
        if (codigos.has(nv.codigo)) erros.push(`Nível com código repetido: ${nv.codigo}.`);
        codigos.add(nv.codigo);
        if (!nv.nome?.trim()) erros.push(`${r}: informe o nome.`);
        if (!/^#[0-9A-Fa-f]{6}$/.test(nv.cor ?? '')) erros.push(`${r}: cor inválida (use #RRGGBB).`);
        if (!num(nv.pontosMin) || nv.pontosMin < 0) erros.push(`${r}: pontos mínimos inválidos.`);
        if (i > 0 && nv.pontosMin <= n.lista[i - 1].pontosMin) erros.push(`${r}: os pontos mínimos devem ser maiores que os do nível anterior.`);
        erros.push(...validarCriterios({ ...nv, minCorridas: 0, diasMin: 0 }, r));
        const b = nv.beneficios;
        if (!b) erros.push(`${r}: benefícios ausentes.`);
        else {
          if (!num(b.prioridadeDespacho) || b.prioridadeDespacho < 0 || b.prioridadeDespacho > 10) erros.push(`${r}: prioridade no despacho deve estar entre 0 e 10.`);
          if (!num(b.descontoComissaoPp) || b.descontoComissaoPp < 0 || b.descontoComissaoPp > 100) erros.push(`${r}: desconto na comissão deve estar entre 0 e 100 pontos percentuais.`);
          if (!Array.isArray(b.vantagens) || b.vantagens.length > 20 || b.vantagens.some((v) => typeof v !== 'string' || v.length > 120)) erros.push(`${r}: até 20 vantagens de até 120 caracteres.`);
        }
      });
    }
  }
  return erros;
}

export function validarCriterios(c: Partial<CriteriosDesempenho>, rotulo: string): string[] {
  const erros: string[] = [];
  if (!num(c.minCorridas) || (c.minCorridas as number) < 0 || (c.minCorridas as number) > 100000) erros.push(`${rotulo}: corridas mínimas inválidas.`);
  if (!num(c.notaMin) || (c.notaMin as number) < 0 || (c.notaMin as number) > 5) erros.push(`${rotulo}: nota mínima deve estar entre 0 e 5.`);
  if (!num(c.aceitacaoMin) || (c.aceitacaoMin as number) < 0 || (c.aceitacaoMin as number) > 100) erros.push(`${rotulo}: aceitação mínima deve estar entre 0 e 100%.`);
  if (!num(c.cancelamentoMax) || (c.cancelamentoMax as number) < 0 || (c.cancelamentoMax as number) > 100) erros.push(`${rotulo}: cancelamento máximo deve estar entre 0 e 100%.`);
  if (!num(c.diasMin) || (c.diasMin as number) < 0 || (c.diasMin as number) > 3650) erros.push(`${rotulo}: dias mínimos inválidos.`);
  return erros;
}

/** Critérios efetivos de uma categoria: o perfil escolhido ou os critérios personalizados. */
export function criteriosDaCategoria(
  req: { perfilId?: string | null; personalizado?: CriteriosDesempenho | null } | null | undefined,
  politica: PoliticaProgressao,
): CriteriosDesempenho | null {
  if (!req) return null;
  if (req.personalizado) return req.personalizado;
  if (req.perfilId) return politica.perfis.find((p) => p.id === req.perfilId) ?? null;
  return null;
}

export interface ItemCriterio {
  criterio: 'CORRIDAS' | 'DIAS' | 'NOTA' | 'ACEITACAO' | 'CANCELAMENTO';
  rotulo: string;
  exigido: number;
  atual: number | null;
  ok: boolean;
  /** Atende por falta de amostra (taxa/nota ainda não cobrada). */
  semAmostra: boolean;
  /** Critério que só conta para ganhar o acesso (não derruba quem já tem). */
  soAcesso: boolean;
}

/**
 * Confere métricas × critérios. `modo = 'manutencao'` ignora os critérios que
 * só crescem (corridas, dias) — quem já tem a categoria só a perde por
 * qualidade (nota, aceitação, cancelamento).
 */
export function avaliarCriterios(
  m: MetricasMotorista, c: CriteriosDesempenho, aval: RegrasAvaliacao, modo: 'acesso' | 'manutencao',
): { atende: boolean; itens: ItemCriterio[] } {
  const itens: ItemCriterio[] = [];
  if (c.minCorridas > 0) {
    itens.push({ criterio: 'CORRIDAS', rotulo: 'Corridas concluídas', exigido: c.minCorridas, atual: m.corridasConcluidas, ok: m.corridasConcluidas >= c.minCorridas, semAmostra: false, soAcesso: true });
  }
  if (c.diasMin > 0) {
    itens.push({ criterio: 'DIAS', rotulo: 'Dias na plataforma', exigido: c.diasMin, atual: m.diasPlataforma, ok: m.diasPlataforma >= c.diasMin, semAmostra: false, soAcesso: true });
  }
  if (c.notaMin > 0) {
    const semAmostra = m.nota == null || m.avaliacoes < aval.minAvaliacoesNota;
    itens.push({ criterio: 'NOTA', rotulo: 'Nota média', exigido: c.notaMin, atual: m.nota, ok: semAmostra || (m.nota as number) >= c.notaMin, semAmostra, soAcesso: false });
  }
  if (c.aceitacaoMin > 0) {
    const semAmostra = m.aceitacaoPct == null;
    itens.push({ criterio: 'ACEITACAO', rotulo: 'Taxa de aceitação', exigido: c.aceitacaoMin, atual: m.aceitacaoPct, ok: semAmostra || (m.aceitacaoPct as number) >= c.aceitacaoMin, semAmostra, soAcesso: false });
  }
  if (c.cancelamentoMax < 100) {
    const semAmostra = m.cancelamentoPct == null;
    itens.push({ criterio: 'CANCELAMENTO', rotulo: 'Taxa de cancelamento', exigido: c.cancelamentoMax, atual: m.cancelamentoPct, ok: semAmostra || (m.cancelamentoPct as number) <= c.cancelamentoMax, semAmostra, soAcesso: false });
  }
  const considerados = modo === 'manutencao' ? itens.filter((i) => !i.soAcesso) : itens;
  return { atende: considerados.every((i) => i.ok), itens };
}

/** Grupo de compatibilidade de tipo de veículo: moto só com moto; os demais tipos são "carro". */
export function grupoTipoVeiculo(tipo: string | null | undefined): 'MOTO' | 'CARRO' | null {
  if (!tipo) return null;
  return tipo === 'MOTO' ? 'MOTO' : 'CARRO';
}

const normalizar = (s: string | null | undefined) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export interface VeiculoParaRequisito {
  ano: number | null;
  marca: string | null;
  modelo: string | null;
  cor: string | null;
  carroceria: string | null;
  /** vehicleType da categoria-base do veículo (Veiculo.serviceCategoryId), quando houver. */
  tipoBase: string | null;
}

/** O veículo atende a categoria? Tipo (moto × carro) + requisitos configurados. */
export function veiculoAtende(
  v: VeiculoParaRequisito, tipoCategoria: string | null, req: RequisitosVeiculo | null | undefined,
): { ok: boolean; motivos: string[] } {
  const motivos: string[] = [];
  const gv = grupoTipoVeiculo(v.tipoBase ?? (v.carroceria === 'MOTO' ? 'MOTO' : null));
  const gc = grupoTipoVeiculo(tipoCategoria);
  if (gv && gc && gv !== gc) motivos.push(gc === 'MOTO' ? 'Categoria exclusiva para motos' : 'Categoria exclusiva para carros');
  if (req) {
    if (req.anoMinimo && (!v.ano || v.ano < req.anoMinimo)) motivos.push(`Ano mínimo do veículo: ${req.anoMinimo}`);
    const modelos = (req.modelosAceitos ?? []).map(normalizar).filter(Boolean);
    if (modelos.length) {
      const nome = normalizar(`${v.marca ?? ''} ${v.modelo ?? ''}`);
      if (!modelos.some((m) => nome.includes(m) || m.includes(normalizar(v.modelo)))) motivos.push('Modelo do veículo fora da lista aceita');
    }
    const cores = (req.coresAceitas ?? []).map(normalizar).filter(Boolean);
    if (cores.length && !cores.includes(normalizar(v.cor))) motivos.push(`Cor aceita: ${(req.coresAceitas ?? []).join(', ')}`);
    const carrocerias = (req.carroceriasAceitas ?? []).filter(Boolean);
    if (carrocerias.length && (!v.carroceria || !carrocerias.includes(v.carroceria))) motivos.push(`Carroceria aceita: ${carrocerias.join(', ')}`);
  }
  return { ok: motivos.length === 0, motivos };
}

export type DecisaoManutencao = 'MANTER' | 'AVISAR' | 'RECUPERAR' | 'REBAIXAR';

/**
 * Manutenção de uma categoria já liberada (ATIVA/AVISO):
 *  • categoria de entrada e concessão fixada pela franquia nunca rebaixam;
 *  • ATIVA que deixou de cumprir → AVISO (começa a carência);
 *  • AVISO que voltou a cumprir → ATIVA;
 *  • AVISO que gastou a carência sem recuperar → REMOVIDA.
 */
export function decidirManutencao(p: {
  status: StatusCategoriaMotorista; ehEntrada: boolean; fixada: boolean;
  atendeManutencao: boolean; corridasDesdeAviso: number; carenciaCorridas: number;
}): DecisaoManutencao {
  if (p.status === StatusCategoriaMotorista.REMOVIDA) return 'MANTER';
  if (p.ehEntrada || p.fixada) return p.status === StatusCategoriaMotorista.AVISO ? 'RECUPERAR' : 'MANTER';
  if (p.status === StatusCategoriaMotorista.ATIVA) return p.atendeManutencao ? 'MANTER' : 'AVISAR';
  if (p.atendeManutencao) return 'RECUPERAR';
  return p.corridasDesdeAviso >= p.carenciaCorridas ? 'REBAIXAR' : 'MANTER';
}

// ─── Níveis ──────────────────────────────────────────────────────────────

/** Ciclo (alinhado ao calendário) que contém a data `YYYY-MM-DD`. */
export function cicloDe(dataIso: string, meses: number): { inicio: string; fim: string; fimProximo: string } {
  const [ano, mes] = dataIso.slice(0, 10).split('-').map(Number);
  const idx = Math.floor((mes - 1) / meses);
  const mesInicio = idx * meses + 1;
  const ultimoDia = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate(); // m 1-12
  const somar = (a: number, m: number, n: number) => { const t = a * 12 + (m - 1) + n; return [Math.floor(t / 12), (t % 12) + 1]; };
  const [aFim, mFim] = somar(ano, mesInicio, meses - 1);
  const [aProx, mProx] = somar(ano, mesInicio, 2 * meses - 1);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return {
    inicio: `${ano}-${p2(mesInicio)}-01`,
    fim: `${aFim}-${p2(mFim)}-${p2(ultimoDia(aFim, mFim))}`,
    fimProximo: `${aProx}-${p2(mProx)}-${p2(ultimoDia(aProx, mProx))}`,
  };
}

/** Maior nível cujos pontos mínimos foram atingidos. */
export function nivelPorPontos(pontos: number, niveis: ConfigNiveis): NivelFidelidade {
  let atual = niveis.lista[0];
  for (const n of niveis.lista) if (pontos >= n.pontosMin) atual = n;
  return atual;
}

const rank = (codigo: string | null | undefined, niveis: ConfigNiveis) => Math.max(0, niveis.lista.findIndex((n) => n.codigo === codigo));

/**
 * Status de nível: subiu → vale até o fim do ciclo seguinte. Só cai depois que
 * essa garantia vence (aí assume o nível conquistado no ciclo corrente).
 */
export function atualizarNivel(p: {
  atual: string | null; garantidoAte: string | null; conquistado: NivelFidelidade;
  hoje: string; fimProximoCiclo: string; niveis: ConfigNiveis;
}): { codigo: string; garantidoAte: string | null; mudanca: 'SUBIU' | 'CAIU' | null } {
  const base = p.niveis.lista[0].codigo;
  const rAtual = p.atual && p.niveis.lista.some((n) => n.codigo === p.atual) ? rank(p.atual, p.niveis) : 0;
  const rConq = rank(p.conquistado.codigo, p.niveis);
  const garantia = rConq > 0 ? p.fimProximoCiclo : null;
  if (rConq > rAtual) return { codigo: p.conquistado.codigo, garantidoAte: garantia, mudanca: 'SUBIU' };
  if (rConq === rAtual) {
    // Mesmo nível reconquistado no ciclo corrente estende a garantia.
    const garantidoAte = rConq > 0 ? (p.garantidoAte && p.garantidoAte > garantia! ? p.garantidoAte : garantia) : null;
    return { codigo: p.atual ?? base, garantidoAte, mudanca: null };
  }
  if (p.garantidoAte && p.hoje <= p.garantidoAte) return { codigo: p.atual as string, garantidoAte: p.garantidoAte, mudanca: null };
  return { codigo: p.conquistado.codigo, garantidoAte: garantia, mudanca: 'CAIU' };
}

/** Benefícios do nível ficam ativos só com aceitação/cancelamento/nota dentro da faixa do nível. */
export function beneficiosAtivos(nivel: NivelFidelidade, m: MetricasMotorista, aval: RegrasAvaliacao): { ativos: boolean; motivo: string | null } {
  const r = avaliarCriterios(m, { minCorridas: 0, diasMin: 0, notaMin: nivel.notaMin, aceitacaoMin: nivel.aceitacaoMin, cancelamentoMax: nivel.cancelamentoMax }, aval, 'manutencao');
  if (r.atende) return { ativos: true, motivo: null };
  const falho = r.itens.find((i) => !i.ok)!;
  const fmt = falho.criterio === 'NOTA' ? falho.exigido.toFixed(2) : `${falho.exigido}%`;
  const sentido = falho.criterio === 'CANCELAMENTO' ? 'acima de' : 'abaixo de';
  return { ativos: false, motivo: `${falho.rotulo} ${sentido} ${fmt}` };
}

/**
 * Ordenação do despacho com prioridade de nível: entre motoristas a
 * distâncias equivalentes (diferença ≤ tolerância), o de maior prioridade vem
 * antes; fora da tolerância vale sempre o mais perto (o passageiro não espera
 * mais por causa do programa de fidelidade).
 */
export function compararComPrioridade(
  a: { distanciaKm: number | null; prioridade: number }, b: { distanciaKm: number | null; prioridade: number }, toleranciaKm: number,
): number {
  const da = a.distanciaKm ?? Number.POSITIVE_INFINITY;
  const db = b.distanciaKm ?? Number.POSITIVE_INFINITY;
  if (Number.isFinite(da) && Number.isFinite(db) && Math.abs(da - db) <= toleranciaKm && a.prioridade !== b.prioridade) {
    return b.prioridade - a.prioridade;
  }
  return da - db;
}

/** Comissão com o desconto do nível (pontos percentuais, nunca abaixo de 0). */
export function aplicarDescontoComissao(valor: number, percentual: number, descontoPp: number): { percentual: number; comissao: number; valorMotorista: number } {
  const pct = Math.max(0, +(Number(percentual) - Math.max(0, Number(descontoPp) || 0)).toFixed(4));
  const comissao = +(valor * (pct / 100)).toFixed(2);
  return { percentual: pct, comissao, valorMotorista: +(valor - comissao).toFixed(2) };
}
