import React, { useMemo, useState } from "react";
import {
  Inbox, Loader2, CheckCircle2, AlarmClock, ShieldAlert, Clock3, Timer, Star, ShieldCheck, ShieldX, Sparkles,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { supportService, SupportTicket, TicketCategory } from "../../../services/support.service";
import { slaConfigService, SlaConfig, CATEGORIAS_TICKET } from "../../../services/central-suporte-mock.service";
import { analisarSuporte } from "../engine/rules";
import { InsightSuporte } from "../engine/types";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";
import { SectionCard, SuportePageHeader, SuporteTopNav, StatTile } from "../components/shared";
import { useCarregamento } from "../../../hooks/useCarregamento";

const PRIORIDADE_COR: Record<InsightSuporte["prioridade"], string> = {
  CRITICA: "text-red-300 bg-red-500/10 border-red-800/40",
  ALTA: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  MEDIA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  BAIXA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
};

function horasEntre(a: string, b: string): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
}

const CentralSuporteDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [slaConfigs, setSlaConfigs] = useState<SlaConfig[]>([]);
  const [categoriaFiltro, setCategoriaFiltro] = useState<TicketCategory | "">("");
  const [tempoMedioResposta, setTempoMedioResposta] = useState<number | null>(null);

  // Tempo médio de resposta = 1ª mensagem de cada ticket já tocado. Calculado a
  // partir da MESMA lista que acabou de chegar (antes um effect sobre `tickets`
  // disparava isso num segundo passo, com setState síncrono no corpo).
  const calcularTempoMedioResposta = (tk: SupportTicket[], ativo: () => boolean) => {
    const tocados = tk.filter((t) => t.status !== "ABERTO").slice(0, 40);
    if (tocados.length === 0) { setTempoMedioResposta(null); return; }
    Promise.all(tocados.map((t) => supportService.getMessages(t.id).then((msgs) => ({ t, msgs })))).then((resultados) => {
      if (!ativo()) return;
      const tempos = resultados
        .filter((r) => r.msgs.length > 0)
        .map((r) => horasEntre(r.t.createdAt, r.msgs[0].createdAt));
      setTempoMedioResposta(tempos.length > 0 ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null);
    }).catch(() => { if (ativo()) setTempoMedioResposta(null); });
  };

  const { loading } = useCarregamento((ativo) => {
    return Promise.all([
      supportService.list({ tenantId: rede.tenantId }),
      rede.isMaster ? listarTenants() : Promise.resolve([]),
      slaConfigService.list(rede.tenantId),
    ]).then(([tk, tn, sla]) => {
      setTickets(tk); setTenants(tn); setSlaConfigs(sla);
      calcularTempoMedioResposta(tk, ativo);
    });
  }, [rede.tenantId, rede.isMaster]);

  const filtrados = useMemo(() => categoriaFiltro ? tickets.filter((t) => t.category === categoriaFiltro) : tickets, [tickets, categoriaFiltro]);

  const abertos = filtrados.filter((t) => t.status === "ABERTO").length;
  const emAndamento = filtrados.filter((t) => t.status === "EM_ATENDIMENTO" || t.status === "AGUARDANDO_CLIENTE").length;
  const resolvidos = filtrados.filter((t) => t.status === "RESOLVIDO" || t.status === "FECHADO").length;
  const atrasados = filtrados.filter((t) => t.slaDeadline && t.status !== "RESOLVIDO" && t.status !== "FECHADO" && new Date(t.slaDeadline) < new Date()).length;
  const incidentesCriticos = filtrados.filter((t) => t.tipo === "INCIDENTE" && t.priority === "CRITICA" && t.status !== "RESOLVIDO" && t.status !== "FECHADO").length;

  const resolvidosComTempo = filtrados.filter((t) => t.resolvedAt);
  const tempoMedioResolucao = resolvidosComTempo.length > 0
    ? resolvidosComTempo.reduce((acc, t) => acc + horasEntre(t.createdAt, t.resolvedAt!), 0) / resolvidosComTempo.length
    : null;

  const avaliados = filtrados.filter((t) => t.satisfactionRating != null);
  const satisfacaoMedia = avaliados.length > 0 ? avaliados.reduce((acc, t) => acc + (t.satisfactionRating ?? 0), 0) / avaliados.length : null;

  const slaPorCategoria = useMemo(() => new Map(slaConfigs.map((s) => [s.categoria, s])), [slaConfigs]);
  const { slaCumprido, slaViolado } = useMemo(() => {
    let cumprido = 0, violado = 0;
    resolvidosComTempo.forEach((t) => {
      const sla = slaPorCategoria.get(t.category);
      if (!sla) return;
      const horas = horasEntre(t.createdAt, t.resolvedAt!);
      if (horas > sla.tempoResolucaoHoras) violado++; else cumprido++;
    });
    return { slaCumprido: cumprido, slaViolado: violado };
  }, [resolvidosComTempo, slaPorCategoria]);

  const insights = useMemo(() => analisarSuporte({ tickets: filtrados, slaConfigs }), [filtrados, slaConfigs]);

  const graficoCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    filtrados.forEach((t) => contagem.set(t.category, (contagem.get(t.category) ?? 0) + 1));
    return CATEGORIAS_TICKET.filter((c) => contagem.has(c.value)).map((c) => ({ label: c.label, value: contagem.get(c.value) ?? 0, color: "#0055FF" }));
  }, [filtrados]);

  const graficoFranquia: BarDatum[] = useMemo(() => {
    if (!rede.isMaster) return [];
    const nomes = new Map(tenants.map((t) => [t.id, t.name]));
    const contagem = new Map<string, number>();
    filtrados.forEach((t) => { const nome = nomes.get(t.tenantId ?? "") ?? t.tenantId ?? "—"; contagem.set(nome, (contagem.get(nome) ?? 0) + 1); });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [filtrados, tenants, rede.isMaster]);

  const graficoPrioridade: BarDatum[] = useMemo(() => {
    const cores: Record<string, string> = { BAIXA: "#6B7280", MEDIA: "#38BDF8", ALTA: "#F59E0B", CRITICA: "#EF4444" };
    const labels: Record<string, string> = { BAIXA: "Baixa", MEDIA: "Normal", ALTA: "Alta", CRITICA: "Crítica" };
    const contagem = new Map<string, number>();
    filtrados.forEach((t) => contagem.set(t.priority, (contagem.get(t.priority) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([p, value]) => ({ label: labels[p], value, color: cores[p] }));
  }, [filtrados]);

  const graficoTempoAtendimento: BarDatum[] = useMemo(() => {
    const somaPorCategoria = new Map<string, { soma: number; qtd: number }>();
    resolvidosComTempo.forEach((t) => {
      const atual = somaPorCategoria.get(t.category) ?? { soma: 0, qtd: 0 };
      atual.soma += horasEntre(t.createdAt, t.resolvedAt!);
      atual.qtd += 1;
      somaPorCategoria.set(t.category, atual);
    });
    return CATEGORIAS_TICKET.filter((c) => somaPorCategoria.has(c.value)).map((c) => {
      const { soma, qtd } = somaPorCategoria.get(c.value)!;
      return { label: c.label, value: Math.round(soma / qtd), color: "#00C896" };
    });
  }, [resolvidosComTempo]);

  const volumeDiario: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    filtrados.forEach((t) => {
      const chave = new Date(t.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-14);
  }, [filtrados]);

  const volumeMensal: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    filtrados.forEach((t) => {
      const chave = new Date(t.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-12);
  }, [filtrados]);

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader title="Dashboard" subtitle="Painel executivo do Service Desk corporativo TechDriver." />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value as TicketCategory | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {CATEGORIAS_TICKET.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Inbox size={18} />} label="Chamados Abertos" value={loading ? "—" : abertos} accent="text-red-400" />
        <StatTile icon={<Loader2 size={18} />} label="Chamados em Andamento" value={loading ? "—" : emAndamento} accent="text-amber-400" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Chamados Resolvidos" value={loading ? "—" : resolvidos} accent="text-emerald-400" />
        <StatTile icon={<AlarmClock size={18} />} label="Chamados Atrasados" value={loading ? "—" : atrasados} accent="text-red-400" />
        <StatTile icon={<ShieldAlert size={18} />} label="Incidentes Críticos" value={loading ? "—" : incidentesCriticos} accent="text-red-400" />
        <StatTile icon={<Clock3 size={18} />} label="Tempo Médio de Resposta" value={loading ? "—" : tempoMedioResposta != null ? `${tempoMedioResposta.toFixed(1)}h` : "—"} accent="text-neutral-300" />
        <StatTile icon={<Timer size={18} />} label="Tempo Médio de Resolução" value={loading ? "—" : tempoMedioResolucao != null ? `${tempoMedioResolucao.toFixed(1)}h` : "—"} accent="text-[#3C82FF]" />
        <StatTile icon={<Star size={18} />} label="Satisfação dos Usuários" value={loading ? "—" : satisfacaoMedia != null ? `${satisfacaoMedia.toFixed(1)}/5` : "—"} accent="text-amber-400" />
        <StatTile icon={<ShieldCheck size={18} />} label="SLA Cumprido" value={loading ? "—" : slaCumprido} accent="text-emerald-400" />
        <StatTile icon={<ShieldX size={18} />} label="SLA Violado" value={loading ? "—" : slaViolado} accent="text-red-400" />
      </div>

      {insights.length > 0 && (
        <SectionCard title="Inteligência do Service Desk" description="Padrões, gargalos e indicadores de SLA gerados automaticamente (motor analítico — sem chatbot).">
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {insights.slice(0, 9).map((ins) => (
              <div key={ins.id} className={`rounded-lg border p-3 ${PRIORIDADE_COR[ins.prioridade]}`}>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"><Sparkles size={12} /> {ins.prioridade}</div>
                <p className="mt-1 text-sm font-semibold text-white">{ins.titulo}</p>
                <p className="mt-0.5 text-xs text-neutral-300">{ins.descricao}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Chamados por Categoria">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCategoria} formatValue={(v) => `${v}`} />}</SectionCard>
        {rede.isMaster ? (
          <SectionCard title="Chamados por Franquia">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquia} formatValue={(v) => `${v}`} />}</SectionCard>
        ) : (
          <SectionCard title="Chamados por Prioridade">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPrioridade} formatValue={(v) => `${v}`} />}</SectionCard>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {rede.isMaster && <SectionCard title="Chamados por Prioridade">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPrioridade} formatValue={(v) => `${v}`} />}</SectionCard>}
        <SectionCard title="Tempo Médio de Atendimento por Categoria">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoTempoAtendimento} formatValue={(v) => `${v}h`} />}</SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Volume Diário">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={volumeDiario} formatValue={(v) => `${v} chamados`} />}</SectionCard>
        <SectionCard title="Volume Mensal">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={volumeMensal} formatValue={(v) => `${v} chamados`} />}</SectionCard>
      </div>
    </div>
  );
};

export default CentralSuporteDashboard;
