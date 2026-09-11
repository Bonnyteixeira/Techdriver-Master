import React, { useEffect, useMemo, useState } from "react";
import { LayoutDashboard, Headset, Send, Route, CheckCircle2, CalendarClock, Users, Building2, Clock3, Database } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { corridasAgendadasService, CorridaAgendada } from "../../../services/corridas-mock.service";
import { atendimentosService, clientesFrequentesService, conveniosService, AtendimentoManual } from "../../../services/central-atendimento-mock.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard, StatTile, PeriodoPills, CANAL_COR } from "../components/shared";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import { DonutBreakdown } from "../../../components/ui/donut-breakdown";

type Periodo = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];

const SOLICITADAS: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA"];
const EM_ANDAMENTO: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

function atendimentosPorPeriodo(atendimentos: AtendimentoManual[], periodo: Periodo): BarDatum[] {
  const agora = new Date();
  const limiteMs: Record<Periodo, number> = {
    "Hoje": 24 * 3600 * 1000, "7 Dias": 7 * 24 * 3600 * 1000, "30 Dias": 30 * 24 * 3600 * 1000,
    "90 Dias": 90 * 24 * 3600 * 1000, "12 Meses": 365 * 24 * 3600 * 1000,
  };
  const buckets = new Map<string, number>();
  atendimentos.forEach((a) => {
    const d = new Date(a.criadoEm);
    if (agora.getTime() - d.getTime() > limiteMs[periodo]) return;
    let chave: string;
    if (periodo === "Hoje") chave = `${d.getHours().toString().padStart(2, "0")}h`;
    else if (periodo === "7 Dias" || periodo === "30 Dias") chave = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    else if (periodo === "90 Dias") {
      const semanas = Math.floor((agora.getTime() - d.getTime()) / (7 * 24 * 3600 * 1000));
      chave = `Há ${semanas} sem.`;
    } else chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(0, 12);
}

const CentralAtendimentoDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [agendadas, setAgendadas] = useState<CorridaAgendada[]>([]);
  const [atendimentos, setAtendimentos] = useState<AtendimentoManual[]>([]);
  const [clientesFrequentes, setClientesFrequentes] = useState(0);
  const [conveniosAtivos, setConveniosAtivos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      corridasAgendadasService.list(rede.tenantId),
      atendimentosService.list(rede.tenantId),
      clientesFrequentesService.list(rede.tenantId),
      conveniosService.list(rede.tenantId),
    ]).then(([c, ag, at, cl, cv]) => {
      setCorridas(c.data);
      setAgendadas(ag);
      setAtendimentos(at);
      setClientesFrequentes(cl.length);
      setConveniosAtivos(cv.filter((x) => x.ativo).length);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  // Os dados são de EXEMPLO enquanto o módulo não tem backend real: o
  // central-atendimento-mock.service devolve o fallback (registros `demo-`)
  // quando o tenant ainda não tem nenhum atendimento próprio.
  const exibindoDemo = atendimentos.length > 0 && String(atendimentos[0].id).startsWith("demo-");

  const hoje = useMemo(() => corridas.filter((c) => isHoje(c.createdAt)), [corridas]);
  const atendimentosHoje = useMemo(() => atendimentos.filter((a) => isHoje(a.criadoEm)), [atendimentos]);

  const solicitadas = hoje.filter((c) => SOLICITADAS.includes(c.status)).length;
  const emAndamento = hoje.filter((c) => EM_ANDAMENTO.includes(c.status)).length;
  const finalizadas = hoje.filter((c) => c.status === "FINALIZADA").length;
  const agendadasAtivas = agendadas.filter((a) => a.status === "AGENDADA" || a.status === "CONFIRMADA").length;

  const tempoMedioMinutos = useMemo(() => {
    const corridaPorId = new Map(corridas.map((c) => [c.id, c]));
    const tempos: number[] = [];
    atendimentosHoje.forEach((a) => {
      const c = corridaPorId.get(a.corridaId);
      if (c?.aceitoAt) tempos.push((new Date(c.aceitoAt).getTime() - new Date(a.criadoEm).getTime()) / 60000);
    });
    if (tempos.length === 0) return null;
    return tempos.reduce((s, v) => s + v, 0) / tempos.length;
  }, [atendimentosHoje, corridas]);

  const graficoPeriodo = useMemo(() => atendimentosPorPeriodo(atendimentos, periodo), [atendimentos, periodo]);

  const graficoCanal: BarDatum[] = useMemo(() => {
    const labels: Record<string, string> = { TELEFONE: "Telefone", WHATSAPP: "WhatsApp", CONVENIO: "Convênio" };
    const contagem = new Map<string, number>();
    atendimentos.forEach((a) => contagem.set(a.canal, (contagem.get(a.canal) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([canal, value]) => ({ label: labels[canal] ?? canal, value, color: CANAL_COR[canal as keyof typeof CANAL_COR] }));
  }, [atendimentos]);

  const graficoCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    atendimentos.forEach((a) => contagem.set(a.categoriaNome, (contagem.get(a.categoriaNome) ?? 0) + 1));
    // Sem cor fixa — o donut usa a paleta categórica validada (skill dataviz).
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [atendimentos]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<LayoutDashboard size={20} />}
        title="Dashboard"
        subtitle="Visão geral da operação da Central de Atendimento."
      />
      <CentralAtendimentoTopNav />
      {exibindoDemo && (
        <p className="flex items-center gap-1.5 rounded-lg border border-[#3C82FF]/25 bg-[#3C82FF]/10 px-3 py-2 text-xs text-[#8CB4FF]">
          <Database size={13} className="shrink-0" />
          Exibindo <strong className="font-semibold">dados de exemplo</strong> — o módulo ainda não tem backend próprio. Some assim que houver atendimentos reais nesta franquia.
        </p>
      )}
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Headset size={18} />} label="Atendimentos Hoje" value={loading ? "—" : atendimentosHoje.length} accent="#3C82FF" />
        <StatTile icon={<Send size={18} />} label="Corridas Solicitadas" value={loading ? "—" : solicitadas} accent="#F59E0B" />
        <StatTile icon={<Route size={18} />} label="Corridas em Andamento" value={loading ? "—" : emAndamento} accent="#38BDF8" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Corridas Finalizadas" value={loading ? "—" : finalizadas} accent="#00C896" />
        <StatTile icon={<CalendarClock size={18} />} label="Corridas Agendadas" value={loading ? "—" : agendadasAtivas} accent="#A855F7" />
        <StatTile icon={<Users size={18} />} label="Clientes Frequentes" value={loading ? "—" : clientesFrequentes} accent="#EC4899" />
        <StatTile icon={<Building2 size={18} />} label="Empresas Conveniadas" value={loading ? "—" : conveniosAtivos} accent="#8B5CF6" />
        <StatTile icon={<Clock3 size={18} />} label="Tempo Médio de Atendimento" value={loading ? "—" : tempoMedioMinutos != null ? `${tempoMedioMinutos.toFixed(0)} min` : "—"} accent="#F97316" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Atendimentos por Período"
          description="Volume de solicitações manuais registradas ao longo do tempo."
          accent
        >
          <PeriodoPills opcoes={PERIODOS} valor={periodo} onChange={(v) => setPeriodo(v as Periodo)} />
          <div className="mt-3.5">
            {loading
              ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
              : <TimeSeriesPanel data={graficoPeriodo} color="#3C82FF" formatValue={(v) => v.toLocaleString("pt-BR")} rotuloMedia="Média" emptyLabel="Sem atendimentos no período." />}
          </div>
        </SectionCard>

        <SectionCard title="Solicitações por Canal" description="Participação de cada canal no total de atendimentos." accent="#00C896">
          {loading
            ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
            : <DonutBreakdown data={graficoCanal} unidade="solicitações" leaderNoun="Canal" formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "solicitação" : "solicitações"}`} emptyLabel="Nenhuma solicitação registrada." />}
        </SectionCard>
      </div>

      <SectionCard title="Corridas por Categoria" description="Distribuição dos atendimentos entre as categorias de serviço." accent="#A855F7">
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <DonutBreakdown data={graficoCategoria} unidade="corridas" leaderNoun="Categoria" formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "corrida" : "corridas"}`} emptyLabel="Nenhum atendimento registrado." />}
      </SectionCard>
    </div>
  );
};

export default CentralAtendimentoDashboard;
