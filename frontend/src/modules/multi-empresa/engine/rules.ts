import { Contrato, CorridaCorporativa, Empresa, Fatura } from "../../../services/corporativo-mock.service";
import { InsightCorporativo } from "./types";

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const agora = () => new Date().toISOString();

export interface AnaliseCorporativoInput {
  empresas: Empresa[];
  contratos: Contrato[];
  corridas: CorridaCorporativa[];
  faturas: Fatura[];
}

function mesAtras(n: number): { inicio: number; fim: number } {
  const hoje = new Date();
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - n, 1).getTime();
  const fim = new Date(hoje.getFullYear(), hoje.getMonth() - n + 1, 1).getTime();
  return { inicio, fim };
}

export function analisarCorporativo(input: AnaliseCorporativoInput): InsightCorporativo[] {
  const out: InsightCorporativo[] = [];
  const geradoEm = agora();
  const concluidas = input.corridas.filter((c) => c.status === "CONCLUIDA");

  /* ─── Empresas mais rentáveis ─── */
  const receitaPorEmpresa = new Map<string, { nome: string; total: number }>();
  concluidas.forEach((c) => {
    const atual = receitaPorEmpresa.get(c.empresaId) ?? { nome: c.empresaNome, total: 0 };
    atual.total += c.valor;
    receitaPorEmpresa.set(c.empresaId, atual);
  });
  const topEmpresa = Array.from(receitaPorEmpresa.values()).sort((a, b) => b.total - a.total)[0];
  if (topEmpresa && topEmpresa.total > 0) {
    out.push({
      id: id("rent"), categoria: "EMPRESA_RENTAVEL", prioridade: "MEDIA", geradoEm,
      titulo: `Empresa mais rentável: ${topEmpresa.nome}`,
      descricao: "Maior receita gerada em corridas corporativas concluídas — bom candidato para um plano de fidelização ou upsell de contrato.",
    });
  }

  /* ─── Previsão de consumo: tendência dos últimos 3 meses ─── */
  const mes0 = mesAtras(0), mes1 = mesAtras(1), mes2 = mesAtras(2);
  const contarNoPeriodo = (p: { inicio: number; fim: number }) => input.corridas.filter((c) => {
    const t = new Date(c.data).getTime();
    return t >= p.inicio && t < p.fim;
  }).length;
  const qtdMesAtual = contarNoPeriodo(mes0), qtdMesAnterior = contarNoPeriodo(mes1), qtdDoisMesesAtras = contarNoPeriodo(mes2);
  if (qtdMesAnterior > 0 && qtdDoisMesesAtras > 0) {
    const crescimento = ((qtdMesAtual - qtdMesAnterior) / qtdMesAnterior) * 100;
    if (Math.abs(crescimento) >= 15) {
      out.push({
        id: id("prev"), categoria: "PREVISAO_CONSUMO", prioridade: crescimento < 0 ? "ALTA" : "MEDIA", geradoEm,
        titulo: crescimento >= 0 ? `Consumo corporativo em alta (${crescimento.toFixed(0)}%)` : `Queda de consumo corporativo (${crescimento.toFixed(0)}%)`,
        descricao: `Comparado ao mês anterior, o volume de corridas corporativas ${crescimento >= 0 ? "cresceu" : "caiu"} de forma expressiva — ${crescimento >= 0 ? "reforce a capacidade operacional para atender a demanda" : "avalie contato ativo com as empresas para entender o motivo"}.`,
      });
    }
  }

  /* ─── Empresas em risco de cancelamento ─── */
  const corridasPorEmpresaMesAtual = new Map<string, number>();
  const corridasPorEmpresaMesAnterior = new Map<string, number>();
  input.corridas.forEach((c) => {
    const t = new Date(c.data).getTime();
    if (t >= mes0.inicio && t < mes0.fim) corridasPorEmpresaMesAtual.set(c.empresaId, (corridasPorEmpresaMesAtual.get(c.empresaId) ?? 0) + 1);
    if (t >= mes1.inicio && t < mes1.fim) corridasPorEmpresaMesAnterior.set(c.empresaId, (corridasPorEmpresaMesAnterior.get(c.empresaId) ?? 0) + 1);
  });
  input.empresas.filter((e) => e.status === "ATIVA").forEach((e) => {
    const anterior = corridasPorEmpresaMesAnterior.get(e.id) ?? 0;
    const atual = corridasPorEmpresaMesAtual.get(e.id) ?? 0;
    if (anterior >= 5 && atual <= anterior * 0.4) {
      out.push({
        id: id("risco"), categoria: "RISCO_CANCELAMENTO", prioridade: "ALTA", geradoEm,
        titulo: `${e.nomeFantasia} em risco de cancelamento`,
        descricao: `Queda acentuada no uso de corridas corporativas (${anterior} → ${atual} no mês) — recomenda-se contato do gestor de contas.`,
      });
    }
  });

  const agoraMs = Date.now();
  input.contratos.filter((c) => c.status === "ATIVO").forEach((c) => {
    const diasParaVencer = (new Date(c.dataFinal).getTime() - agoraMs) / (24 * 3600 * 1000);
    if (diasParaVencer >= 0 && diasParaVencer <= 30) {
      out.push({
        id: id("risco"), categoria: "RISCO_CANCELAMENTO", prioridade: "MEDIA", geradoEm,
        titulo: `Contrato de ${c.empresaNome} vence em ${Math.ceil(diasParaVencer)} dia(s)`,
        descricao: "Inicie a negociação de renovação com antecedência para evitar interrupção do convênio.",
      });
    }
  });

  /* ─── Análise de custos: faturas atrasadas ─── */
  const atrasadas = input.faturas.filter((f) => f.status === "ATRASADA");
  if (atrasadas.length > 0) {
    const total = atrasadas.reduce((acc, f) => acc + f.valor, 0);
    out.push({
      id: id("custo"), categoria: "ANALISE_CUSTOS", prioridade: "ALTA", geradoEm,
      titulo: `${atrasadas.length} fatura(s) em atraso`,
      descricao: `Total em atraso: ${total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} — priorize a cobrança para reduzir a inadimplência.`,
    });
  }

  /* ─── Oportunidades comerciais: empresas ativas sem contrato ativo ─── */
  const empresasComContratoAtivo = new Set(input.contratos.filter((c) => c.status === "ATIVO").map((c) => c.empresaId));
  const semContrato = input.empresas.filter((e) => e.status === "ATIVA" && !empresasComContratoAtivo.has(e.id));
  if (semContrato.length > 0) {
    out.push({
      id: id("op"), categoria: "OPORTUNIDADE_COMERCIAL", prioridade: "MEDIA", geradoEm,
      titulo: `${semContrato.length} empresa(s) ativa(s) sem contrato vigente`,
      descricao: "Formalizar um contrato reduz risco jurídico e viabiliza faturamento consolidado — priorize a formalização dessas contas.",
    });
  }

  return out.sort((a, b) => {
    const peso: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
    return peso[a.prioridade] - peso[b.prioridade];
  });
}
