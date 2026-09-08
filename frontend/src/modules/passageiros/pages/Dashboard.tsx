import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, ShieldX, Star, UserPlus, Users, Zap } from "lucide-react";
import { estatisticasPassageiros, listarPassageiros, Passageiro } from "../../../services/passageiros.service";
import { PassageirosTopNav, PassageirosPageHeader, StatTile } from "../components/shared";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";

const PERIODOS = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"] as const;
type Periodo = typeof PERIODOS[number];

function bucketizeCadastros(datas: Date[], filtro: Periodo): { label: string; count: number }[] {
  const agora = new Date();
  if (filtro === "Hoje") {
    return Array.from({ length: 6 }).map((_, i) => {
      const inicio = i * 4, fim = inicio + 4;
      const count = datas.filter((d) => d.toDateString() === agora.toDateString() && d.getHours() >= inicio && d.getHours() < fim).length;
      return { label: `${String(inicio).padStart(2, "0")}h`, count };
    });
  }
  if (filtro === "7 Dias" || filtro === "30 Dias") {
    const dias = filtro === "7 Dias" ? 7 : 30;
    return Array.from({ length: dias }).map((_, i) => {
      const dia = new Date(agora); dia.setDate(agora.getDate() - (dias - 1 - i));
      const count = datas.filter((d) => d.toDateString() === dia.toDateString()).length;
      return { label: dia.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), count };
    });
  }
  if (filtro === "90 Dias") {
    return Array.from({ length: 13 }).map((_, i) => {
      const fimSemana = new Date(agora); fimSemana.setDate(agora.getDate() - (12 - i) * 7);
      const inicioSemana = new Date(fimSemana); inicioSemana.setDate(fimSemana.getDate() - 6);
      const count = datas.filter((d) => d >= inicioSemana && d <= fimSemana).length;
      return { label: fimSemana.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), count };
    });
  }
  return Array.from({ length: 12 }).map((_, i) => {
    const mes = new Date(agora.getFullYear(), agora.getMonth() - (11 - i), 1);
    const count = datas.filter((d) => d.getFullYear() === mes.getFullYear() && d.getMonth() === mes.getMonth()).length;
    return { label: mes.toLocaleDateString("pt-BR", { month: "short" }), count };
  });
}

/**
 * Métrica de status — cartão compacto com valor em destaque, mini-barra de
 * proporção e efeito de cor: fundo tingido pelo status, borda e glow na cor,
 * fio de luz no topo. Mesma linguagem visual do dashboard de Motoristas.
 */
const StatusMetric: React.FC<{ label: string; value: number; max: number; color: string }> = ({ label, value, max, color }) => {
  const pct = max > 0 ? (value / max) * 100 : 0;
  const [on, setOn] = useState(false);
  return (
    <div
      onPointerEnter={() => setOn(true)}
      onPointerLeave={() => setOn(false)}
      className="group/sm relative overflow-hidden rounded-xl border p-3 transition-all duration-300"
      style={{
        borderColor: on ? color : `${color}33`,
        background: `linear-gradient(160deg, ${color}14, ${color}05 55%, transparent)`,
        boxShadow: on ? `0 0 20px ${color}33, inset 0 0 0 1px ${color}22` : undefined,
      }}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
      <span
        className="pointer-events-none absolute -right-6 -top-8 h-16 w-16 rounded-full blur-2xl transition-opacity duration-300"
        style={{ background: color, opacity: on ? 0.35 : 0.16 }}
      />
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] uppercase tracking-[0.08em]" style={{ color: on ? color : "#a3a3a3" }}>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }} />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 text-[10px] font-semibold tabular-nums" style={{ color }}>{pct.toFixed(0)}%</span>
      </div>
      <p className="relative mt-1.5 text-xl font-bold leading-none tabular-nums text-white">{value}</p>
      <div className="relative mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{ width: `${Math.max(value > 0 ? 4 : 0, pct)}%`, background: `linear-gradient(90deg, ${color}88, ${color})`, boxShadow: `0 0 10px ${color}88` }}
        />
      </div>
    </div>
  );
};

const PassageirosDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [amostra, setAmostra] = useState<Passageiro[]>([]);
  const [stats, setStats] = useState({ total: 0, ativos: 0, inativos: 0, bloqueados: 0 });
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("7 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([estatisticasPassageiros(rede.tenantId), listarPassageiros({ tenantId: rede.tenantId, limit: 100 })])
      .then(([statsRes, listaRes]) => { setStats(statsRes); setAmostra(listaRes.data); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const novosCadastros30d = useMemo(() => {
    const limite = new Date(); limite.setDate(limite.getDate() - 30);
    return amostra.filter((p) => new Date(p.createdAt) >= limite).length;
  }, [amostra]);

  const avaliacaoMedia = useMemo(() => {
    const avaliados = amostra.filter((p) => p.rating > 0);
    if (avaliados.length === 0) return 0;
    return avaliados.reduce((s, p) => s + p.rating, 0) / avaliados.length;
  }, [amostra]);

  const comCorridasRecentes = useMemo(() => amostra.filter((p) => p.totalRides > 0).length, [amostra]);

  const cadastrosBucket = useMemo(() => bucketizeCadastros(amostra.map((p) => new Date(p.createdAt)), periodo), [amostra, periodo]);

  const pendentes = useMemo(() => amostra.filter((p) => p.status === "PENDENTE").length, [amostra]);

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Passageiros" subtitle="Central corporativa de gestão de passageiros da rede." />
      <PassageirosTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Users size={16} />} label="Total de Passageiros" value={loading ? "—" : stats.total} accent="#0055FF" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Passageiros Ativos" value={loading ? "—" : stats.ativos} accent="#34D399" />
        <StatTile icon={<AlertCircle size={16} />} label="Passageiros Suspensos" value={loading ? "—" : stats.inativos} accent="#FBBF24" />
        <StatTile icon={<ShieldX size={16} />} label="Passageiros Bloqueados" value={loading ? "—" : stats.bloqueados} accent="#F87171" />
        <StatTile icon={<UserPlus size={16} />} label="Novos Cadastros (30d)" value={loading ? "—" : novosCadastros30d} accent="#38BDF8" />
        <StatTile icon={<Star size={16} />} label="Avaliação Média" value={loading ? "—" : avaliacaoMedia.toFixed(1)} accent="#FACC15" />
        <StatTile icon={<Zap size={16} />} label="Com Corridas Recentes" value={loading ? "—" : comCorridasRecentes} accent="#C084FC" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* GRÁFICO 01 — CADASTROS POR PERÍODO */}
        <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-4 transition-colors duration-300 hover:border-neutral-700 xl:col-span-2">
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: "linear-gradient(90deg, transparent, #0055FF, #22D3EE, #0055FF, transparent)" }}
          />
          <span
            className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40"
            style={{ background: "#0055FF" }}
          />
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200"><Clock size={14} className="text-[#0055FF]" /> Cadastros por Período</h2>
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto">
              {PERIODOS.map((p) => (
                <button key={p} onClick={() => setPeriodo(p)} className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${periodo === p ? "bg-[#0055FF] text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>{p}</button>
              ))}
            </div>
          </div>
          <div className="relative mt-4">
            <TimeSeriesPanel
              data={cadastrosBucket.map((d) => ({ label: d.label, value: d.count }))}
              color="#0055FF"
              formatValue={(v) => Math.round(v).toLocaleString("pt-BR")}
              rotuloMedia="Média"
              altura={200}
              emptyLabel="Nenhum cadastro no período selecionado."
            />
          </div>
          <p className="relative mt-2 text-[10px] text-neutral-600">Baseado nos últimos 100 cadastros carregados.</p>
        </div>

        {/* GRÁFICO 02 — ATIVOS X INATIVOS */}
        <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-4 transition-colors duration-300 hover:border-neutral-700">
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: "linear-gradient(90deg, transparent, #00C896, #F59E0B, transparent)" }}
          />
          <span
            className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40"
            style={{ background: "#00C896" }}
          />
          <h2 className="relative flex items-center gap-1.5 text-sm font-semibold text-neutral-200"><Users size={14} className="text-[#00C896]" /> Passageiros Ativos × Inativos</h2>
          <div className="relative mt-4 grid gap-2.5 sm:grid-cols-2">
            <StatusMetric label="Ativos" value={stats.ativos} max={Math.max(1, stats.total)} color="#00C896" />
            <StatusMetric label="Inativos" value={stats.inativos} max={Math.max(1, stats.total)} color="#6B7280" />
            <StatusMetric label="Bloqueados" value={stats.bloqueados} max={Math.max(1, stats.total)} color="#EF4444" />
            <StatusMetric label="Pendentes" value={pendentes} max={Math.max(1, stats.total)} color="#F59E0B" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PassageirosDashboard;
