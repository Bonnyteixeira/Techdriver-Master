import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, ShieldX, Star, UserPlus, Users, Zap } from "lucide-react";
import { estatisticasPassageiros, listarPassageiros, Passageiro } from "../../../services/passageiros.service";
import { origemCadastroMock } from "../../../services/passageiros-mock.service";
import { PassageirosTopNav, PassageirosPageHeader, StatTile } from "../components/shared";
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

const BarChart: React.FC<{ dados: { label: string; count: number }[] }> = ({ dados }) => {
  const max = Math.max(1, ...dados.map((d) => d.count));
  return (
    <div className="flex h-40 items-end gap-1.5 overflow-x-auto">
      {dados.map((d) => (
        <div key={d.label} className="flex min-w-[22px] flex-1 flex-col items-center gap-1.5">
          <div className="flex h-32 w-full items-end">
            <div className="w-full rounded-t-sm bg-[#0055FF] transition-all" style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 3 : 0 }} title={`${d.label}: ${d.count}`} />
          </div>
          <span className="whitespace-nowrap text-[9px] text-neutral-500">{d.label}</span>
        </div>
      ))}
    </div>
  );
};

const HorizontalBar: React.FC<{ label: string; value: number; max: number; color: string }> = ({ label, value, max, color }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-neutral-300">{label}</span>
      <span className="font-semibold text-white">{value}</span>
    </div>
    <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
      <div className="h-full rounded-full" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%`, backgroundColor: color }} />
    </div>
  </div>
);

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

  const origem = useMemo(() => {
    const agrupado = { "Aplicativo": 0, "Cadastro Manual": 0, "Importação": 0 };
    amostra.forEach((p) => { agrupado[origemCadastroMock(p.id)] += 1; });
    return agrupado;
  }, [amostra]);

  const cadastrosBucket = useMemo(() => bucketizeCadastros(amostra.map((p) => new Date(p.createdAt)), periodo), [amostra, periodo]);

  const maxOrigem = Math.max(1, ...Object.values(origem));
  const pendentes = useMemo(() => amostra.filter((p) => p.status === "PENDENTE").length, [amostra]);

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Passageiros" subtitle="Central corporativa de gestão de passageiros da rede." />
      <PassageirosTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Users size={16} />} label="Total de Passageiros" value={loading ? "—" : stats.total} accent="text-[#0055FF]" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Passageiros Ativos" value={loading ? "—" : stats.ativos} accent="text-emerald-400" />
        <StatTile icon={<Clock size={16} />} label="Passageiros Inativos" value={loading ? "—" : stats.inativos} accent="text-neutral-400" />
        <StatTile icon={<ShieldX size={16} />} label="Passageiros Bloqueados" value={loading ? "—" : stats.bloqueados} accent="text-red-400" />
        <StatTile icon={<AlertCircle size={16} />} label="Passageiros Suspensos" value="0" accent="text-amber-400" />
        <StatTile icon={<UserPlus size={16} />} label="Novos Cadastros (30d)" value={loading ? "—" : novosCadastros30d} accent="text-sky-400" />
        <StatTile icon={<Star size={16} />} label="Avaliação Média" value={loading ? "—" : avaliacaoMedia.toFixed(1)} accent="text-yellow-400" />
        <StatTile icon={<Zap size={16} />} label="Com Corridas Recentes" value={loading ? "—" : comCorridasRecentes} accent="text-purple-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* GRÁFICO 01 — CADASTROS POR PERÍODO */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-200">Cadastros por Período</h2>
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto">
              {PERIODOS.map((p) => (
                <button key={p} onClick={() => setPeriodo(p)} className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${periodo === p ? "bg-[#0055FF] text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>{p}</button>
              ))}
            </div>
          </div>
          <div className="mt-4"><BarChart dados={cadastrosBucket} /></div>
          <p className="mt-2 text-[10px] text-neutral-600">Baseado nos últimos 100 cadastros carregados.</p>
        </div>

        {/* GRÁFICO 02 — ATIVOS X INATIVOS */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-sm font-semibold text-neutral-200">Passageiros Ativos × Inativos</h2>
          <div className="mt-4 space-y-3">
            <HorizontalBar label="Ativos" value={stats.ativos} max={Math.max(1, stats.total)} color="#00C896" />
            <HorizontalBar label="Inativos" value={stats.inativos} max={Math.max(1, stats.total)} color="#6B7280" />
            <HorizontalBar label="Bloqueados" value={stats.bloqueados} max={Math.max(1, stats.total)} color="#EF4444" />
            <HorizontalBar label="Pendentes" value={pendentes} max={Math.max(1, stats.total)} color="#F59E0B" />
          </div>
        </div>
      </div>

      {/* GRÁFICO 03 — ORIGEM DOS CADASTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-200">Origem dos Cadastros</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <HorizontalBar label="Aplicativo" value={origem["Aplicativo"]} max={maxOrigem} color="#0055FF" />
          <HorizontalBar label="Cadastro Manual" value={origem["Cadastro Manual"]} max={maxOrigem} color="#00C896" />
          <HorizontalBar label="Importação" value={origem["Importação"]} max={maxOrigem} color="#A855F7" />
        </div>
      </div>
    </div>
  );
};

export default PassageirosDashboard;
