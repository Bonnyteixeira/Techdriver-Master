import { AreaRisco, Bloqueio, Fraude, Incidente, Ocorrencia, PanicoEvento } from "../../../services/seguranca-risco-mock.service";
import { InsightSeguranca } from "./types";

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const agora = () => new Date().toISOString();

export interface AnaliseSegurancaInput {
  ocorrencias: Ocorrencia[];
  fraudes: Fraude[];
  incidentes: Incidente[];
  panicos: PanicoEvento[];
  bloqueios: Bloqueio[];
  areasRisco: AreaRisco[];
}

export function analisarSeguranca(input: AnaliseSegurancaInput): InsightSeguranca[] {
  const out: InsightSeguranca[] = [];
  const geradoEm = agora();
  const trintaDiasMs = 30 * 24 * 3600 * 1000;
  const agoraMs = Date.now();

  /* ─── Padrões suspeitos: mesmo motorista concentrando ocorrências/fraudes ─── */
  const contagemPorAlvo = new Map<string, number>();
  input.ocorrencias.forEach((o) => {
    if (o.motoristaId && agoraMs - new Date(o.createdAt).getTime() <= trintaDiasMs) {
      contagemPorAlvo.set(o.motoristaId, (contagemPorAlvo.get(o.motoristaId) ?? 0) + 1);
    }
  });
  input.fraudes.forEach((f) => {
    if (f.alvoId && agoraMs - new Date(f.createdAt).getTime() <= trintaDiasMs) {
      contagemPorAlvo.set(f.alvoId, (contagemPorAlvo.get(f.alvoId) ?? 0) + 1);
    }
  });
  contagemPorAlvo.forEach((qtd, alvoId) => {
    if (qtd >= 3) {
      out.push({
        id: id("pad"), categoria: "PADRAO_SUSPEITO", prioridade: qtd >= 5 ? "CRITICA" : "ALTA", geradoEm,
        titulo: `Padrão suspeito identificado`,
        descricao: `Um mesmo motorista/veículo concentrou ${qtd} registros de ocorrência ou fraude nos últimos 30 dias (ID ${alvoId}) — recomenda-se investigação e monitoramento ativo.`,
      });
    }
  });

  /* ─── Risco operacional: pânico ativo e ocorrências em aberto ─── */
  const panicosAtivos = input.panicos.filter((p) => p.status === "ATIVO").length;
  if (panicosAtivos > 0) {
    out.push({
      id: id("risc"), categoria: "RISCO_OPERACIONAL", prioridade: "CRITICA", geradoEm,
      titulo: `${panicosAtivos} botão(ões) de pânico ativo(s)`,
      descricao: "Existem acionamentos de pânico sem reconhecimento — priorize o atendimento imediato na Central Operacional Live.",
    });
  }
  const ocorrenciasAbertas = input.ocorrencias.filter((o) => o.status === "ABERTA").length;
  if (ocorrenciasAbertas > 5) {
    out.push({
      id: id("risc"), categoria: "RISCO_OPERACIONAL", prioridade: "ALTA", geradoEm,
      titulo: `${ocorrenciasAbertas} ocorrências em aberto`,
      descricao: "Volume de ocorrências sem tratativa acima do esperado — reforce a equipe de análise.",
    });
  }

  /* ─── Fraude recorrente: tipo de fraude concentrado ─── */
  const contagemPorTipoFraude = new Map<string, number>();
  input.fraudes.forEach((f) => contagemPorTipoFraude.set(f.tipo, (contagemPorTipoFraude.get(f.tipo) ?? 0) + 1));
  contagemPorTipoFraude.forEach((qtd, tipo) => {
    if (qtd >= 3) {
      out.push({
        id: id("frd"), categoria: "FRAUDE_RECORRENTE", prioridade: qtd >= 6 ? "CRITICA" : "ALTA", geradoEm,
        titulo: `Fraude recorrente: ${tipo.replace(/_/g, " ").toLowerCase()}`,
        descricao: `${qtd} ocorrências desse tipo de fraude foram registradas — avalie reforçar as regras automáticas de bloqueio.`,
      });
    }
  });

  /* ─── Previsão de incidentes: áreas de risco críticas sem monitoramento automático ─── */
  input.areasRisco
    .filter((a) => a.ativo && (a.nivel === "ALTO" || a.nivel === "CRITICO") && !a.acoes.monitorarAutomaticamente)
    .forEach((a) => {
      out.push({
        id: id("prev"), categoria: "PREVISAO_INCIDENTE", prioridade: a.nivel === "CRITICO" ? "CRITICA" : "ALTA", geradoEm,
        titulo: `Área de risco sem monitoramento automático`,
        descricao: `"${a.nome}" (${a.cidade}) está classificada como ${a.nivel.toLowerCase()} mas não tem monitoramento automático ativo — risco de incidentes não detectados em tempo real.`,
      });
    });

  /* ─── Análise comportamental: alvo com múltiplos bloqueios históricos ─── */
  const contagemBloqueiosPorAlvo = new Map<string, number>();
  input.bloqueios.forEach((b) => contagemBloqueiosPorAlvo.set(b.alvoId, (contagemBloqueiosPorAlvo.get(b.alvoId) ?? 0) + 1));
  contagemBloqueiosPorAlvo.forEach((qtd, alvoId) => {
    if (qtd >= 2) {
      const nome = input.bloqueios.find((b) => b.alvoId === alvoId)?.alvoNome ?? alvoId;
      out.push({
        id: id("comp"), categoria: "ANALISE_COMPORTAMENTAL", prioridade: "MEDIA", geradoEm,
        titulo: `Reincidência de bloqueios: ${nome}`,
        descricao: `${nome} já foi bloqueado(a) ${qtd} vezes — considere avaliação para bloqueio permanente ou desligamento da base.`,
      });
    }
  });

  return out.sort((a, b) => {
    const peso: Record<string, number> = { CRITICA: 0, ALTA: 1, MEDIA: 2, BAIXA: 3 };
    return peso[a.prioridade] - peso[b.prioridade];
  });
}
