import { fmtBRL, fmtNum } from "../../../lib/utils";
import {
  Alerta, ComercialStats, FinanceiroStats, Insight, JuridicoStats, MotoristasStats,
  Oportunidade, OperacionalStats, PassageirosStats,
} from "./types";

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const agora = () => new Date().toISOString();

export interface Analise {
  insights: Insight[];
  alertas: Alerta[];
  oportunidades: Oportunidade[];
}

const vazio = (): Analise => ({ insights: [], alertas: [], oportunidades: [] });

/* ─── Operacional ─────────────────────────────────────────────────────────── */

export function analisarOperacional(stats: OperacionalStats): Analise {
  const out = vazio();
  const geradoEm = agora();

  if (stats.enderecoTopo) {
    out.insights.push({
      id: id("op"), categoria: "OPERACIONAL", prioridade: "MEDIA", geradoEm,
      titulo: `Região com maior demanda: ${stats.enderecoTopo.label}`,
      descricao: `${fmtNum(stats.enderecoTopo.value)} corridas com origem nessa região no período analisado.`,
    });
  }
  if (stats.horaPico) {
    out.insights.push({
      id: id("op"), categoria: "OPERACIONAL", prioridade: "MEDIA", geradoEm,
      titulo: `Horário de pico às ${String(stats.horaPico.label).padStart(2, "0")}h`,
      descricao: `${fmtNum(stats.horaPico.value)} corridas solicitadas nesse horário — reforce a oferta de motoristas ao redor dele.`,
    });
  }
  if (stats.taxaCancelamento > 15) {
    out.insights.push({
      id: id("op"), categoria: "OPERACIONAL", prioridade: "ALTA", geradoEm,
      titulo: `Cancelamentos em ${stats.taxaCancelamento.toFixed(1)}%`,
      descricao: "Acima do limite saudável de 15% — investigue motivos de cancelamento predominantes.",
    });
    out.alertas.push({
      id: id("al-op"), categoria: "OPERACIONAL", nivel: stats.taxaCancelamento > 25 ? "CRITICA" : "ALTA", geradoEm,
      titulo: "Taxa de cancelamento elevada",
      descricao: `${stats.taxaCancelamento.toFixed(1)}% das corridas foram canceladas no período — acima do recomendado (15%).`,
    });
  } else if (stats.totalCorridas > 0) {
    out.insights.push({
      id: id("op"), categoria: "OPERACIONAL", prioridade: "BAIXA", geradoEm,
      titulo: `Cancelamentos sob controle (${stats.taxaCancelamento.toFixed(1)}%)`,
      descricao: "Taxa de cancelamento dentro do esperado para a operação.",
    });
  }
  if (stats.tempoMedioAceiteMin !== null && stats.tempoMedioAceiteMin > 5) {
    out.alertas.push({
      id: id("al-op"), categoria: "OPERACIONAL", nivel: "MEDIA", geradoEm,
      titulo: "Tempo de aceite acima do ideal",
      descricao: `Motoristas levam em média ${stats.tempoMedioAceiteMin.toFixed(1)} min para aceitar uma corrida — considere reforçar a frota nos horários de pico.`,
    });
  }
  if (stats.demandaPorCategoriaFrota.length > 0) {
    const menorCategoria = [...stats.demandaPorCategoriaFrota].sort((a, b) => a.value - b.value)[0];
    if (menorCategoria && menorCategoria.value > 0) {
      out.oportunidades.push({
        id: id("op-op"), grupo: "Operação", geradoEm,
        titulo: `Categoria ${menorCategoria.label} pouco explorada`,
        recomendacao: `Apenas ${fmtNum(menorCategoria.value)} veículos ativos nessa categoria — avalie campanhas para ampliar a frota ou a demanda.`,
      });
    }
  }
  return out;
}

/* ─── Financeiro ──────────────────────────────────────────────────────────── */

export function analisarFinanceiro(stats: FinanceiroStats): Analise {
  const out = vazio();
  const geradoEm = agora();

  const variacaoReceita = stats.receitaMesAnterior > 0
    ? ((stats.receitaMes - stats.receitaMesAnterior) / stats.receitaMesAnterior) * 100 : 0;
  const variacaoDespesa = stats.despesaMesAnterior > 0
    ? ((stats.despesaMes - stats.despesaMesAnterior) / stats.despesaMesAnterior) * 100 : 0;
  const variacaoMargem = stats.margemLiquidaAnterior !== 0 ? stats.margemLiquida - stats.margemLiquidaAnterior : 0;

  if (stats.receitaMesAnterior > 0) {
    out.insights.push({
      id: id("fin"), categoria: "FINANCEIRO", prioridade: variacaoReceita >= 0 ? "BAIXA" : "ALTA", geradoEm,
      titulo: `Receita ${variacaoReceita >= 0 ? "cresceu" : "caiu"} ${Math.abs(variacaoReceita).toFixed(1)}% no mês`,
      descricao: `De ${fmtBRL(stats.receitaMesAnterior)} para ${fmtBRL(stats.receitaMes)} frente ao mês anterior.`,
    });
  }
  if (variacaoDespesa > 10) {
    out.insights.push({
      id: id("fin"), categoria: "FINANCEIRO", prioridade: "ALTA", geradoEm,
      titulo: `Despesas cresceram ${variacaoDespesa.toFixed(1)}% acima da média`,
      descricao: `De ${fmtBRL(stats.despesaMesAnterior)} para ${fmtBRL(stats.despesaMes)} — revise centros de custo com maior variação.`,
    });
    out.alertas.push({
      id: id("al-fin"), categoria: "FINANCEIRO", nivel: variacaoDespesa > 25 ? "CRITICA" : "ALTA", geradoEm,
      titulo: "Crescimento de despesas fora do padrão",
      descricao: `Despesas do mês ${variacaoDespesa.toFixed(1)}% acima do mês anterior.`,
    });
  }
  if (stats.margemLiquidaAnterior !== 0 && variacaoMargem < -3) {
    out.insights.push({
      id: id("fin"), categoria: "FINANCEIRO", prioridade: "ALTA", geradoEm,
      titulo: `Margem operacional caiu ${Math.abs(variacaoMargem).toFixed(1)} p.p.`,
      descricao: `Margem foi de ${stats.margemLiquidaAnterior.toFixed(1)}% para ${stats.margemLiquida.toFixed(1)}% — acompanhe de perto no próximo fechamento.`,
    });
  }
  out.insights.push({
    id: id("fin"), categoria: "FINANCEIRO", prioridade: stats.fluxoCaixa >= 0 ? "BAIXA" : "CRITICA", geradoEm,
    titulo: stats.fluxoCaixa >= 0 ? "Fluxo de caixa saudável" : "Fluxo de caixa negativo no mês",
    descricao: `Resultado do mês: ${fmtBRL(stats.fluxoCaixa)}.`,
  });
  if (stats.fluxoCaixa < 0) {
    out.alertas.push({
      id: id("al-fin"), categoria: "FINANCEIRO", nivel: "CRITICA", geradoEm,
      titulo: "Fluxo de caixa negativo",
      descricao: `Despesas superaram receitas em ${fmtBRL(Math.abs(stats.fluxoCaixa))} no mês corrente.`,
    });
  }
  return out;
}

/* ─── Comercial ───────────────────────────────────────────────────────────── */

export function analisarComercial(stats: ComercialStats): Analise {
  const out = vazio();
  const geradoEm = agora();
  if (stats.franquias.length === 0) return out;

  const ordenadas = [...stats.franquias].sort((a, b) => b.receitaMes - a.receitaMes);
  const melhor = ordenadas[0];
  const pior = ordenadas[ordenadas.length - 1];

  if (melhor) {
    out.insights.push({
      id: id("com"), categoria: "COMERCIAL", prioridade: "BAIXA", geradoEm, tenantNome: melhor.nome,
      titulo: `${melhor.nome} lidera o desempenho da rede`,
      descricao: `Receita de ${fmtBRL(melhor.receitaMes)} no mês.`,
    });
  }
  if (pior && ordenadas.length > 1) {
    out.insights.push({
      id: id("com"), categoria: "COMERCIAL", prioridade: "ALTA", geradoEm, tenantNome: pior.nome,
      titulo: `${pior.nome} com menor desempenho da rede`,
      descricao: `Receita de ${fmtBRL(pior.receitaMes)} no mês — avalie suporte comercial dedicado.`,
    });
  }

  stats.franquias.forEach((f) => {
    if (f.receitaMesAnterior <= 0) return;
    if (f.variacaoPct >= 20) {
      out.insights.push({
        id: id("com"), categoria: "COMERCIAL", prioridade: "BAIXA", geradoEm, tenantNome: f.nome,
        titulo: `${f.nome} em crescimento acelerado`,
        descricao: `Receita cresceu ${f.variacaoPct.toFixed(1)}% frente ao mês anterior.`,
      });
    } else if (f.variacaoPct <= -20) {
      out.alertas.push({
        id: id("al-com"), categoria: "COMERCIAL", nivel: "ALTA", geradoEm, tenantNome: f.nome,
        titulo: `${f.nome} em queda de receita`,
        descricao: `Receita caiu ${Math.abs(f.variacaoPct).toFixed(1)}% frente ao mês anterior.`,
      });
    }
  });

  if (stats.cidadesInativas.length > 0) {
    out.oportunidades.push({
      id: id("op-com"), grupo: "Expansão", geradoEm,
      titulo: `${stats.cidadesInativas.length} cidade(s) com operação paralisada`,
      recomendacao: `${stats.cidadesInativas.map((c) => c.label).slice(0, 5).join(", ")} — avalie reativação ou repasse a um novo operador.`,
    });
  }
  return out;
}

/* ─── Motoristas ──────────────────────────────────────────────────────────── */

export function analisarMotoristas(stats: MotoristasStats): Analise {
  const out = vazio();
  const geradoEm = agora();

  if (stats.inativos > 0) {
    out.insights.push({
      id: id("mot"), categoria: "MOTORISTAS", prioridade: stats.inativos > stats.ativos ? "ALTA" : "MEDIA", geradoEm,
      titulo: `${fmtNum(stats.inativos)} motorista(s) inativo(s)`,
      descricao: "Motoristas sem atividade recente — considere uma campanha de reativação.",
    });
    out.oportunidades.push({
      id: id("op-mot"), grupo: "Motoristas", geradoEm,
      titulo: "Campanha de reativação de motoristas",
      recomendacao: `${fmtNum(stats.inativos)} motorista(s) parados podem voltar a rodar com um incentivo direcionado.`,
    });
  }
  if (stats.documentacaoVencendo.length > 0) {
    out.alertas.push({
      id: id("al-mot"), categoria: "MOTORISTAS", nivel: "ALTA", geradoEm,
      titulo: `${stats.documentacaoVencendo.length} CNH(s) vencendo ou vencida(s)`,
      descricao: stats.documentacaoVencendo.slice(0, 5).map((m) => m.nome).join(", "),
    });
    out.insights.push({
      id: id("mot"), categoria: "MOTORISTAS", prioridade: "ALTA", geradoEm,
      titulo: `Documentação de ${stats.documentacaoVencendo.length} motorista(s) precisa de atenção`,
      descricao: "Notifique os motoristas para atualizar a CNH antes do vencimento.",
    });
  }
  if (stats.maiorCancelamento.length > 0 && stats.maiorCancelamento[0].taxa > 20) {
    out.insights.push({
      id: id("mot"), categoria: "MOTORISTAS", prioridade: "MEDIA", geradoEm,
      titulo: `${stats.maiorCancelamento[0].nome} com alta taxa de cancelamento`,
      descricao: `${stats.maiorCancelamento[0].taxa.toFixed(1)}% das corridas atribuídas foram canceladas pelo motorista.`,
    });
  }
  if (stats.melhoresAvaliacoes.length > 0) {
    out.insights.push({
      id: id("mot"), categoria: "MOTORISTAS", prioridade: "BAIXA", geradoEm,
      titulo: `${stats.melhoresAvaliacoes[0].nome} é o motorista mais bem avaliado`,
      descricao: `Avaliação média de ${stats.melhoresAvaliacoes[0].rating.toFixed(1)} ★.`,
    });
  }
  return out;
}

/* ─── Passageiros ─────────────────────────────────────────────────────────── */

export function analisarPassageiros(stats: PassageirosStats): Analise {
  const out = vazio();
  const geradoEm = agora();

  out.insights.push({
    id: id("pax"), categoria: "PASSAGEIROS", prioridade: stats.taxaRetencao < 40 ? "ALTA" : "BAIXA", geradoEm,
    titulo: `Taxa de retenção de ${stats.taxaRetencao.toFixed(1)}%`,
    descricao: stats.taxaRetencao < 40 ? "Abaixo do ideal — avalie ações de fidelização." : "Base de passageiros recorrentes saudável.",
  });
  if (stats.novos > 0) {
    out.insights.push({
      id: id("pax"), categoria: "PASSAGEIROS", prioridade: "BAIXA", geradoEm,
      titulo: `${fmtNum(stats.novos)} novo(s) passageiro(s) neste mês`,
      descricao: "Base de usuários em expansão.",
    });
  }
  if (stats.inativos > stats.ativos * 0.3 && stats.ativos > 0) {
    out.alertas.push({
      id: id("al-pax"), categoria: "PASSAGEIROS", nivel: "MEDIA", geradoEm,
      titulo: "Volume relevante de passageiros inativos",
      descricao: `${fmtNum(stats.inativos)} passageiro(s) sem corridas recentes.`,
    });
  }
  if (stats.concentracaoPorCidade.length > 0) {
    out.insights.push({
      id: id("pax"), categoria: "PASSAGEIROS", prioridade: "BAIXA", geradoEm,
      titulo: `Maior concentração em ${stats.concentracaoPorCidade[0].label}`,
      descricao: `${fmtNum(stats.concentracaoPorCidade[0].value)} passageiro(s) cadastrados nessa região.`,
    });
  }
  return out;
}

/* ─── Jurídico ────────────────────────────────────────────────────────────── */

export function analisarJuridico(stats: JuridicoStats): Analise {
  const out = vazio();
  const geradoEm = agora();

  if (stats.licencasVencendo > 0) {
    out.alertas.push({
      id: id("al-jur"), categoria: "JURIDICO", nivel: "ALTA", geradoEm,
      titulo: `${stats.licencasVencendo} licença(s) próxima(s) do vencimento`,
      descricao: "Renove antes do prazo para evitar irregularidade operacional.",
    });
    out.insights.push({
      id: id("jur"), categoria: "JURIDICO", prioridade: "ALTA", geradoEm,
      titulo: `${stats.licencasVencendo} licença(s) vencendo em até 90 dias`,
    });
  }
  if (stats.contratosVencendo > 0) {
    out.alertas.push({
      id: id("al-jur"), categoria: "JURIDICO", nivel: "MEDIA", geradoEm,
      titulo: `${stats.contratosVencendo} contrato(s) próximo(s) do vencimento`,
      descricao: "Avalie renovação ou renegociação com antecedência.",
    });
  }
  const vencidos = stats.pendencias.filter((p) => p.status === "VENCIDO");
  if (vencidos.length > 0) {
    out.alertas.push({
      id: id("al-jur"), categoria: "JURIDICO", nivel: "CRITICA", geradoEm,
      titulo: `${vencidos.length} pendência(s) jurídica(s) vencida(s)`,
      descricao: vencidos.slice(0, 5).map((p) => p.titulo).join(", "),
    });
  }
  if (stats.franquiasIrregulares.length > 0) {
    out.insights.push({
      id: id("jur"), categoria: "JURIDICO", prioridade: "CRITICA", geradoEm,
      titulo: `${stats.franquiasIrregulares.length} franquia(s) com pendência jurídica`,
      descricao: stats.franquiasIrregulares.map((f) => f.label).join(", "),
    });
  }
  if (stats.pendencias.length === 0) {
    out.insights.push({
      id: id("jur"), categoria: "JURIDICO", prioridade: "BAIXA", geradoEm,
      titulo: "Nenhuma pendência jurídica no momento",
    });
  }
  return out;
}

export function combinarAnalises(...analises: Analise[]): Analise {
  return {
    insights: analises.flatMap((a) => a.insights),
    alertas: analises.flatMap((a) => a.alertas),
    oportunidades: analises.flatMap((a) => a.oportunidades),
  };
}

const PESO_PRIORIDADE: Record<string, number> = { CRITICA: 0, ALTA: 1, MEDIA: 2, BAIXA: 3 };

export function ordenarPorPrioridade<T extends { prioridade?: string; nivel?: string; geradoEm: string }>(itens: T[]): T[] {
  return [...itens].sort((a, b) => {
    const pa = PESO_PRIORIDADE[a.prioridade ?? a.nivel ?? "BAIXA"] ?? 3;
    const pb = PESO_PRIORIDADE[b.prioridade ?? b.nivel ?? "BAIXA"] ?? 3;
    if (pa !== pb) return pa - pb;
    return new Date(b.geradoEm).getTime() - new Date(a.geradoEm).getTime();
  });
}
