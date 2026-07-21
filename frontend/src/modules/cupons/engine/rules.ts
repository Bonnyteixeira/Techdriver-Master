import { Corrida } from "../../../services/corridas.service";
import { Passageiro } from "../../../services/passageiros.service";
import { Campanha, EventoCalendario } from "../../../services/marketing-mock.service";
import { RecomendacaoMarketing } from "./types";

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const agora = () => new Date().toISOString();

export interface AnaliseMarketingInput {
  campanhas: Campanha[];
  corridas: Corrida[];
  passageiros: Passageiro[];
  eventosCalendario: EventoCalendario[];
}

export function analisarMarketing(input: AnaliseMarketingInput): RecomendacaoMarketing[] {
  const out: RecomendacaoMarketing[] = [];
  const geradoEm = agora();
  const agoraMs = Date.now();

  /* ─── Melhor horário para promoções: pico de demanda ─── */
  const porHora = new Map<number, number>();
  input.corridas.forEach((c) => {
    const hora = new Date(c.createdAt).getHours();
    porHora.set(hora, (porHora.get(hora) ?? 0) + 1);
  });
  if (porHora.size > 0) {
    const [horaPico, qtd] = Array.from(porHora.entries()).sort((a, b) => b[1] - a[1])[0];
    out.push({
      id: id("hor"), categoria: "MELHOR_HORARIO", prioridade: "MEDIA", geradoEm,
      titulo: `Melhor horário para promoções: ${String(horaPico).padStart(2, "0")}h`,
      descricao: `Esse horário concentra o pico de demanda (${qtd} corridas) — campanhas lançadas próximo a ele tendem a ter mais visibilidade.`,
    });
  }

  /* ─── Usuários propensos a abandonar a plataforma ─── */
  const ultimaCorridaPorPassageiro = new Map<string, number>();
  input.corridas.forEach((c) => {
    if (c.status !== "FINALIZADA") return;
    const ts = new Date(c.createdAt).getTime();
    const atual = ultimaCorridaPorPassageiro.get(c.passageiroId);
    if (!atual || ts > atual) ultimaCorridaPorPassageiro.set(c.passageiroId, ts);
  });
  const TRINTA_DIAS_MS = 30 * 24 * 3600 * 1000;
  const propensosAbandono = input.passageiros.filter((p) => {
    if (p.totalRides === 0) return false;
    const ultima = ultimaCorridaPorPassageiro.get(p.id);
    return ultima != null && agoraMs - ultima > TRINTA_DIAS_MS;
  });
  if (propensosAbandono.length > 0) {
    out.push({
      id: id("aband"), categoria: "RISCO_ABANDONO", prioridade: propensosAbandono.length >= 10 ? "ALTA" : "MEDIA", geradoEm,
      titulo: `${propensosAbandono.length} passageiro(s) propenso(s) a abandonar a plataforma`,
      descricao: "Passageiros ativos historicamente, mas sem corrida finalizada há mais de 30 dias — bons candidatos a uma campanha de reativação.",
    });

    const temReativacaoAtiva = input.campanhas.some((c) => c.tipo === "REATIVACAO" && c.status === "ATIVA");
    if (!temReativacaoAtiva) {
      out.push({
        id: id("react"), categoria: "REATIVACAO", prioridade: "ALTA", geradoEm,
        titulo: "Nenhuma campanha de reativação ativa",
        descricao: `Existem ${propensosAbandono.length} usuário(s) inativo(s) e nenhuma campanha do tipo Reativação está ativa no momento — considere criar uma.`,
      });
    }
  }

  /* ─── Promoções por cidade: cidades com passageiros mas pouca demanda recente ─── */
  const corridasPorCidade = new Map<string, number>();
  input.corridas.forEach((c) => {
    const cidade = c.origemEndereco.split(",").pop()?.trim() || "Desconhecida";
    corridasPorCidade.set(cidade, (corridasPorCidade.get(cidade) ?? 0) + 1);
  });
  const passageirosPorCidade = new Map<string, number>();
  input.passageiros.forEach((p) => {
    if (!p.city) return;
    passageirosPorCidade.set(p.city, (passageirosPorCidade.get(p.city) ?? 0) + 1);
  });
  passageirosPorCidade.forEach((totalPassageiros, cidade) => {
    const corridasCidade = corridasPorCidade.get(cidade) ?? 0;
    const mediaPorPassageiro = totalPassageiros > 0 ? corridasCidade / totalPassageiros : 0;
    if (totalPassageiros >= 5 && mediaPorPassageiro < 1) {
      out.push({
        id: id("cid"), categoria: "PROMOCAO_CIDADE", prioridade: "MEDIA", geradoEm,
        titulo: `Baixo engajamento em ${cidade}`,
        descricao: `${totalPassageiros} passageiro(s) cadastrado(s) em ${cidade}, mas poucas corridas recentes — avalie uma promoção local para estimular o uso.`,
      });
    }
  });

  /* ─── Campanhas sazonais: nenhum evento planejado nos próximos 30 dias ─── */
  const proximos30Dias = input.eventosCalendario.filter((e) => {
    const dias = (new Date(e.data).getTime() - agoraMs) / (24 * 3600 * 1000);
    return dias >= 0 && dias <= 30 && e.status !== "ENCERRADO";
  });
  if (proximos30Dias.length === 0) {
    out.push({
      id: id("saz"), categoria: "CAMPANHA_SAZONAL", prioridade: "BAIXA", geradoEm,
      titulo: "Nenhum evento sazonal planejado para os próximos 30 dias",
      descricao: "Considere cadastrar uma data comemorativa relevante no Calendário Promocional para preparar uma campanha com antecedência.",
    });
  }

  return out.sort((a, b) => {
    const peso: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
    return peso[a.prioridade] - peso[b.prioridade];
  });
}
