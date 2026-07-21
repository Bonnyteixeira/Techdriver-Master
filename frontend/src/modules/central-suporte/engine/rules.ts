import { SupportTicket, TicketCategory, TicketPriority } from "../../../services/support.service";
import { SlaConfig } from "../../../services/central-suporte-mock.service";
import { InsightSuporte } from "./types";

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const agora = () => new Date().toISOString();

export interface AnaliseSuporteInput {
  tickets: SupportTicket[];
  slaConfigs: SlaConfig[];
}

export function analisarSuporte(input: AnaliseSuporteInput): InsightSuporte[] {
  const out: InsightSuporte[] = [];
  const geradoEm = agora();
  const agoraMs = Date.now();
  const trintaDiasMs = 30 * 24 * 3600 * 1000;

  /* ─── Problemas recorrentes: categoria concentrando chamados recentes ─── */
  const contagemCategoria = new Map<string, number>();
  input.tickets.forEach((t) => {
    if (agoraMs - new Date(t.createdAt).getTime() <= trintaDiasMs) {
      contagemCategoria.set(t.category, (contagemCategoria.get(t.category) ?? 0) + 1);
    }
  });
  contagemCategoria.forEach((qtd, categoria) => {
    if (qtd >= 5) {
      out.push({
        id: id("rec"), categoria: "PROBLEMA_RECORRENTE", prioridade: qtd >= 15 ? "CRITICA" : "ALTA", geradoEm,
        titulo: `Problema recorrente em ${categoria}`,
        descricao: `${qtd} chamados dessa categoria nos últimos 30 dias — considere investigar a causa raiz ou publicar um artigo na Base de Conhecimento.`,
      });
    }
  });

  /* ─── Gargalos: responsável com tempo médio de resolução muito acima da média ─── */
  const temposPorResponsavel = new Map<string, number[]>();
  input.tickets.forEach((t) => {
    if (!t.assignedTo || !t.resolvedAt) return;
    const tempo = new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime();
    temposPorResponsavel.set(t.assignedTo, [...(temposPorResponsavel.get(t.assignedTo) ?? []), tempo]);
  });
  const medias = Array.from(temposPorResponsavel.entries()).map(([resp, tempos]) => ({
    resp, media: tempos.reduce((a, b) => a + b, 0) / tempos.length,
  }));
  if (medias.length >= 2) {
    const mediaGeral = medias.reduce((a, m) => a + m.media, 0) / medias.length;
    medias.filter((m) => m.media > mediaGeral * 2).forEach((m) => {
      out.push({
        id: id("garg"), categoria: "GARGALO", prioridade: "MEDIA", geradoEm,
        titulo: `Possível gargalo de atendimento`,
        descricao: `O tempo médio de resolução do responsável ${m.resp} está bem acima da média da equipe — considere redistribuir chamados ou apoiar esse atendente.`,
      });
    });
  }
  const abertosSemResposta = input.tickets.filter((t) => t.status === "ABERTO" && agoraMs - new Date(t.createdAt).getTime() > 48 * 3600 * 1000);
  if (abertosSemResposta.length > 0) {
    out.push({
      id: id("garg"), categoria: "GARGALO", prioridade: "ALTA", geradoEm,
      titulo: `${abertosSemResposta.length} chamado(s) sem atendimento há mais de 48h`,
      descricao: "Chamados abertos sem qualquer movimentação — risco de violação de SLA e insatisfação do solicitante.",
    });
  }

  /* ─── SLA: taxa de violação por categoria ─── */
  const slaPorCategoria = new Map(input.slaConfigs.map((s) => [s.categoria, s]));
  const resolvidos = input.tickets.filter((t) => t.resolvedAt);
  const violacoesPorCategoria = new Map<string, { violados: number; total: number }>();
  resolvidos.forEach((t) => {
    const sla = slaPorCategoria.get(t.category);
    if (!sla) return;
    const horas = (new Date(t.resolvedAt!).getTime() - new Date(t.createdAt).getTime()) / 3600000;
    const atual = violacoesPorCategoria.get(t.category) ?? { violados: 0, total: 0 };
    atual.total += 1;
    if (horas > sla.tempoResolucaoHoras) atual.violados += 1;
    violacoesPorCategoria.set(t.category, atual);
  });
  violacoesPorCategoria.forEach((v, categoria) => {
    const taxa = v.total > 0 ? (v.violados / v.total) * 100 : 0;
    if (taxa > 20) {
      out.push({
        id: id("sla"), categoria: "SLA", prioridade: taxa > 50 ? "CRITICA" : "ALTA", geradoEm,
        titulo: `SLA violado em ${taxa.toFixed(0)}% dos chamados de ${categoria}`,
        descricao: `${v.violados} de ${v.total} chamados resolvidos dessa categoria ultrapassaram o tempo de resolução configurado.`,
      });
    }
  });

  /* ─── Priorização: críticos abertos sem responsável ─── */
  const criticosSemDono = input.tickets.filter((t) => t.priority === "CRITICA" && t.status !== "RESOLVIDO" && t.status !== "FECHADO" && !t.assignedTo);
  if (criticosSemDono.length > 0) {
    out.push({
      id: id("prio"), categoria: "PRIORIZACAO", prioridade: "CRITICA", geradoEm,
      titulo: `${criticosSemDono.length} chamado(s) crítico(s) sem responsável`,
      descricao: "Priorize a atribuição imediata desses chamados — prioridade crítica sem atendente definido.",
    });
  }

  return out.sort((a, b) => {
    const peso: Record<string, number> = { CRITICA: 0, ALTA: 1, MEDIA: 2, BAIXA: 3 };
    return peso[a.prioridade] - peso[b.prioridade];
  });
}

/* ─── Classificação/priorização sugerida ao abrir um chamado (heurística por palavras-chave) ─── */

const PALAVRAS_CATEGORIA: [RegExp, TicketCategory][] = [
  [/pagamento|pix|cobran[çc]a|estorno|fatura|boleto/i, "FINANCEIRO"],
  [/app|aplicativo|erro|bug|travou|n[ãa]o abre|tela branca/i, "TECNICO"],
  [/contrato|jur[íi]dico|processo|multa/i, "JURIDICO"],
  [/corrida|motorista|passageiro|viagem/i, "OPERACIONAL"],
  [/campanha|cupom|promo[çc][ãa]o|marketing/i, "MARKETING"],
];

const PALAVRAS_PRIORIDADE: [RegExp, TicketPriority][] = [
  [/urgente|cr[íi]tico|fora do ar|parado|sistema ca[íi]do/i, "CRITICA"],
  [/grave|s[ée]rio|impactando v[áa]rios/i, "ALTA"],
];

export function sugerirClassificacao(assunto: string, descricao: string): { categoria: TicketCategory; prioridade: TicketPriority } {
  const texto = `${assunto} ${descricao}`;
  const categoria = PALAVRAS_CATEGORIA.find(([re]) => re.test(texto))?.[1] ?? "OUTRO";
  const prioridade = PALAVRAS_PRIORIDADE.find(([re]) => re.test(texto))?.[1] ?? "MEDIA";
  return { categoria, prioridade };
}
