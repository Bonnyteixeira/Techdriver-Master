import React, { useEffect, useMemo, useState } from "react";
import { Headset, Send, Route, CheckCircle2, CalendarClock, Users, Building2, Clock3 } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { corridasAgendadasService, CorridaAgendada } from "../../../services/corridas-mock.service";
import { atendimentosService, clientesFrequentesService, conveniosService, AtendimentoManual } from "../../../services/central-atendimento-mock.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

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
    const cores: Record<string, string> = { TELEFONE: "#3C82FF", WHATSAPP: "#00C896", CONVENIO: "#A855F7" };
    const labels: Record<string, string> = { TELEFONE: "Telefone", WHATSAPP: "WhatsApp", CONVENIO: "Convênio" };
    const contagem = new Map<string, number>();
    atendimentos.forEach((a) => contagem.set(a.canal, (contagem.get(a.canal) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([canal, value]) => ({ label: labels[canal] ?? canal, value, color: cores[canal] }));
  }, [atendimentos]);

  const graficoCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    atendimentos.forEach((a) => contagem.set(a.categoriaNome, (contagem.get(a.categoriaNome) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [atendimentos]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader title="Dashboard" subtitle="Visão geral da operação da Central de Atendimento." />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Headset size={18} />} label="Atendimentos Hoje" value={loading ? "—" : atendimentosHoje.length} accent="text-[#3C82FF]" />
        <StatTile icon={<Send size={18} />} label="Corridas Solicitadas" value={loading ? "—" : solicitadas} accent="text-amber-400" />
        <StatTile icon={<Route size={18} />} label="Corridas em Andamento" value={loading ? "—" : emAndamento} accent="text-purple-400" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Corridas Finalizadas" value={loading ? "—" : finalizadas} accent="text-emerald-400" />
        <StatTile icon={<CalendarClock size={18} />} label="Corridas Agendadas" value={loading ? "—" : agendadasAtivas} accent="text-sky-400" />
        <StatTile icon={<Users size={18} />} label="Clientes Frequentes" value={loading ? "—" : clientesFrequentes} accent="text-emerald-400" />
        <StatTile icon={<Building2 size={18} />} label="Empresas Conveniadas" value={loading ? "—" : conveniosAtivos} accent="text-purple-400" />
        <StatTile icon={<Clock3 size={18} />} label="Tempo Médio de Atendimento" value={loading ? "—" : tempoMedioMinutos != null ? `${tempoMedioMinutos.toFixed(0)} min` : "—"} accent="text-[#3C82FF]" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Atendimentos por Período"
          actions={
            <select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as Periodo)}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]"
            >
              {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          }
        >
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPeriodo} formatValue={(v) => `${v} atendimentos`} />}
        </SectionCard>

        <SectionCard title="Solicitações por Canal">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCanal} formatValue={(v) => `${v} solicitações`} />}
        </SectionCard>
      </div>

      <SectionCard title="Corridas por Categoria">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCategoria} formatValue={(v) => `${v} corridas`} />}
      </SectionCard>
    </div>
  );
};

export default CentralAtendimentoDashboard;
