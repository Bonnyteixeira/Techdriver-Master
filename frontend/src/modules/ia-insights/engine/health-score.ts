// Score de Saúde da Franquia — combina os 5 domínios do motor (Financeiro,
// Operacional, Jurídico, Motoristas, Passageiros) numa nota única 0-100.
// Mesma filosofia do resto do engine: regra determinística sobre dado real já
// calculado em engine/hooks.ts, nada de peso "aprendido" nem número mágico
// sem explicação — cada dimensão documenta a fórmula usada.
import {
  ComercialStats, FinanceiroStats, JuridicoStats, MotoristasStats, OperacionalStats,
  PassageirosStats, ScoreSaude, DimensaoSaude, ClassificacaoSaude,
} from "./types";

// Pesos somam 100. Financeiro e Operacional pesam mais — são os dois domínios
// que mais rápido colocam uma franquia em risco de fechar; Jurídico pesa menos
// porque uma pendência isolada é normalmente resolvível em dias, não uma crise.
const PESOS = { financeiro: 30, operacional: 25, motoristas: 15, passageiros: 15, juridico: 15 } as const;

function clamp(valor: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, valor));
}

// Margem líquida >= 20% pontua 100; margem <= 0% pontua 0; interpolado linear
// entre os dois. Fluxo de caixa negativo no mês corrente aplica uma penalidade
// fixa de 25 pontos por cima (um mês de margem ok mas caixa negativo ainda é
// sinal de alerta, não pode mascarar como "financeiro saudável").
function scoreFinanceiro(stats: FinanceiroStats): DimensaoSaude {
  const margemScore = clamp((stats.margemLiquida / 20) * 100);
  const penalidadeFluxo = stats.fluxoCaixa < 0 ? 25 : 0;
  const pontuacao = clamp(margemScore - penalidadeFluxo);
  const motivo = stats.fluxoCaixa < 0
    ? `Margem de ${stats.margemLiquida.toFixed(1)}% com fluxo de caixa negativo no mês`
    : `Margem líquida de ${stats.margemLiquida.toFixed(1)}%`;
  return { nome: "Financeiro", peso: PESOS.financeiro, pontuacao, motivo };
}

// Cancelamento <= 5% pontua 100 nesse componente; >= 30% pontua 0 (mesma faixa
// usada pelas regras de alerta em rules.ts, que já tratam >15% como atenção e
// >25% como crítico — aqui só convertido pra uma nota contínua). Tempo médio
// de aceite <= 2min pontua 100; >= 10min pontua 0. Os dois componentes pesam
// igual dentro da dimensão Operacional.
function scoreOperacional(stats: OperacionalStats): DimensaoSaude {
  const cancelamentoScore = clamp(100 - ((stats.taxaCancelamento - 5) / 25) * 100);
  const aceiteScore = stats.tempoMedioAceiteMin == null
    ? 100 // sem corridas aceitas ainda não é motivo pra penalizar — sem dado, não presume o pior
    : clamp(100 - ((stats.tempoMedioAceiteMin - 2) / 8) * 100);
  const pontuacao = clamp((cancelamentoScore + aceiteScore) / 2);
  const motivo = `Cancelamento em ${stats.taxaCancelamento.toFixed(1)}%${stats.tempoMedioAceiteMin != null ? `, aceite médio de ${stats.tempoMedioAceiteMin.toFixed(1)} min` : ""}`;
  return { nome: "Operacional", peso: PESOS.operacional, pontuacao, motivo };
}

// Cada licença/contrato vencido pesa 25 pontos; cada um "vencendo" (ainda não
// vencido, dentro da janela de alerta) pesa 10. Sem nenhuma pendência, nota
// cheia. Pendência jurídica não tem gradiente contínuo como financeiro/
// operacional — ou está em dia, ou não está.
function scoreJuridico(stats: JuridicoStats): DimensaoSaude {
  const vencidos = stats.pendencias.filter((p) => p.status === "VENCIDO").length;
  const vencendo = stats.pendencias.filter((p) => p.status === "VENCENDO").length;
  const pontuacao = clamp(100 - vencidos * 25 - vencendo * 10);
  const motivo = vencidos > 0
    ? `${vencidos} pendência(s) jurídica(s) vencida(s)`
    : vencendo > 0
      ? `${vencendo} pendência(s) vencendo em breve`
      : "Sem pendências jurídicas";
  return { nome: "Jurídico", peso: PESOS.juridico, pontuacao, motivo };
}

// Proporção de motoristas ativos sobre o total pontua até 60 dos 100 pontos
// possíveis; documentação vencendo tira até 20 (2 pontos por CNH vencendo,
// capado); maior taxa de cancelamento entre os top-5 tira até 20 (proporcional
// à pior taxa encontrada).
function scoreMotoristas(stats: MotoristasStats): DimensaoSaude {
  const proporcaoAtivos = stats.total > 0 ? (stats.ativos / stats.total) : 1;
  const baseAtivos = proporcaoAtivos * 60;
  const penalidadeDocumentacao = Math.min(20, stats.documentacaoVencendo.length * 2);
  const piorCancelamento = stats.maiorCancelamento[0]?.taxa ?? 0;
  const penalidadeCancelamento = clamp((piorCancelamento / 50) * 20, 0, 20);
  const pontuacao = clamp(baseAtivos + 40 - penalidadeDocumentacao - penalidadeCancelamento);
  const motivo = `${stats.ativos}/${stats.total} motoristas ativos${stats.documentacaoVencendo.length > 0 ? `, ${stats.documentacaoVencendo.length} CNH(s) vencendo` : ""}`;
  return { nome: "Motoristas", peso: PESOS.motoristas, pontuacao, motivo };
}

// Retenção >= 60% pontua 100; retenção <= 10% pontua 0 (mesmo limiar de
// atenção já usado por analisarPassageiros, que trata <40% como abaixo do
// ideal — aqui convertido em nota contínua na mesma faixa).
function scorePassageiros(stats: PassageirosStats): DimensaoSaude {
  const pontuacao = clamp(((stats.taxaRetencao - 10) / 50) * 100);
  const motivo = `Retenção de ${stats.taxaRetencao.toFixed(1)}%`;
  return { nome: "Passageiros", peso: PESOS.passageiros, pontuacao, motivo };
}

function classificar(total: number): ClassificacaoSaude {
  if (total >= 80) return "Excelente";
  if (total >= 60) return "Bom";
  if (total >= 40) return "Atenção";
  return "Crítico";
}

export function calcularScoreSaude(
  operacional: OperacionalStats,
  financeiro: FinanceiroStats,
  juridico: JuridicoStats,
  motoristas: MotoristasStats,
  passageiros: PassageirosStats,
  // Comercial não entra como dimensão própria (peso 0) — "receita por
  // franquia" já é o que Financeiro mede; incluir os dois duplicaria o mesmo
  // sinal com pesos diferentes. Recebido só por assinatura de conveniência
  // pros chamadores que já têm os 6 domínios em mãos.
  _comercial?: ComercialStats,
): ScoreSaude {
  const dimensoes = [
    scoreFinanceiro(financeiro),
    scoreOperacional(operacional),
    scoreJuridico(juridico),
    scoreMotoristas(motoristas),
    scorePassageiros(passageiros),
  ];
  const total = Math.round(dimensoes.reduce((acc, d) => acc + (d.pontuacao * d.peso) / 100, 0));
  return { total, classificacao: classificar(total), dimensoes };
}
