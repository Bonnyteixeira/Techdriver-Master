import React, { useState, useEffect } from "react";
import {
  Building2, ShieldAlert, Car, Wifi, WifiOff, Users,
  DollarSign, BadgeDollarSign, Clock, TrendingUp, TrendingDown,
  Minus, RefreshCw, Layers,
} from "lucide-react";
import {
  MOCK_VG_KPIS, MOCK_CRESC_MOTORISTAS, MOCK_CRESC_USUARIOS,
  MOCK_RECEITA_PERIODO, MOCK_TOP_FRANQUIAS, MOCK_FRANQUIAS_LISTA,
  type Tendencia, type ChartPoint,
} from "./_mocks";

// ─── helpers ─────────────────────────────────────────────────────────────────

const SK = ({ w = "w-20", h = "h-6" }: { w?: string; h?: string }) => (
  <span className={`${w} ${h} bg-neutral-700 rounded animate-pulse inline-block`} />
);

function TrendIcon({ trend }: { trend: Tendencia }) {
  if (trend === "up")     return <TrendingUp  size={14} className="text-emerald-400" />;
  if (trend === "down")   return <TrendingDown size={14} className="text-rose-400"   />;
  return <Minus size={14} className="text-neutral-500" />;
}

function fmt(n: number): string {
  return n >= 1_000_000
    ? `R$ ${(n / 1_000_000).toFixed(2).replace(".", ",")}M`
    : n >= 1_000
    ? `${(n / 1_000).toFixed(0)}k`
    : String(n);
}

// ─── KpiCard ─────────────────────────────────────────────────────────────────

interface KpiCardProps {
  label: string;
  value: string;
  sub: string;
  trend: Tendencia;
  icon: React.ReactNode;
  accent: string;
  loading: boolean;
}

const KpiCard: React.FC<KpiCardProps> = ({ label, value, sub, trend, icon, accent, loading }) => (
  <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-3 hover:border-neutral-700 transition-colors">
    <div className="flex items-center justify-between">
      <div className={`p-2 rounded-xl bg-neutral-800 ${accent}`}>{icon}</div>
      <TrendIcon trend={trend} />
    </div>
    <div>
      <p className="text-xs text-neutral-500 mb-1">{label}</p>
      <p className={`text-2xl font-bold ${accent}`}>{loading ? <SK /> : value}</p>
      <p className="text-xs text-neutral-500 mt-1">{loading ? <SK w="w-24" h="h-3" /> : sub}</p>
    </div>
  </div>
);

// ─── BarChart (vertical) ──────────────────────────────────────────────────────

const VertBarChart: React.FC<{ data: ChartPoint[]; color: string; formatFn?: (v: number) => string }> = ({
  data, color, formatFn = fmt,
}) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-1.5 h-36 w-full">
      {data.map((d) => (
        <div key={d.label} className="flex flex-col items-center gap-1 flex-1 h-full justify-end">
          <span className="text-[9px] text-neutral-500 rotate-[-25deg] origin-bottom-left translate-y-1 hidden sm:block">
            {formatFn(d.value)}
          </span>
          <div
            className={`w-full rounded-t-sm transition-all duration-700 ${color}`}
            style={{ height: `${Math.max(4, (d.value / max) * 100)}%` }}
          />
          <span className="text-[10px] text-neutral-500 whitespace-nowrap">{d.label}</span>
        </div>
      ))}
    </div>
  );
};

// ─── HorizBarChart ────────────────────────────────────────────────────────────

const HorizBarChart: React.FC<{ data: ChartPoint[]; color: string }> = ({ data, color }) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex flex-col gap-2.5 w-full">
      {data.map((d) => (
        <div key={d.label}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-neutral-300 truncate max-w-[120px]">{d.label}</span>
            <span className="text-neutral-500 shrink-0 ml-2">{(d.value / 1000).toFixed(0)}k</span>
          </div>
          <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${color}`}
              style={{ width: `${(d.value / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── FilterBar ────────────────────────────────────────────────────────────────

interface FilterBarProps {
  periodo: string; setPeriodo: (v: string) => void;
  franquia: string; setFranquia: (v: string) => void;
}

const PERIODOS = ["Hoje", "7 dias", "30 dias", "3 meses", "6 meses", "1 ano"];

const FilterBar: React.FC<FilterBarProps> = ({ periodo, setPeriodo, franquia, setFranquia }) => (
  <div className="flex flex-wrap gap-3 p-4 bg-neutral-900 border border-neutral-800 rounded-2xl">
    <div className="flex flex-col gap-1 min-w-[120px]">
      <label className="text-[10px] text-neutral-500 uppercase tracking-wider">Período</label>
      <select
        value={periodo}
        onChange={(e) => setPeriodo(e.target.value)}
        className="bg-neutral-800 border border-neutral-700 text-white text-sm rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#0055FF]"
      >
        {PERIODOS.map((p) => <option key={p}>{p}</option>)}
      </select>
    </div>
    <div className="flex flex-col gap-1 min-w-[160px]">
      <label className="text-[10px] text-neutral-500 uppercase tracking-wider">Franquia</label>
      <select
        value={franquia}
        onChange={(e) => setFranquia(e.target.value)}
        className="bg-neutral-800 border border-neutral-700 text-white text-sm rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#0055FF]"
      >
        {MOCK_FRANQUIAS_LISTA.map((f) => <option key={f}>{f}</option>)}
      </select>
    </div>
  </div>
);

// ─── main ─────────────────────────────────────────────────────────────────────

const VisaoGeral: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo]   = useState("30 dias");
  const [franquia, setFranquia] = useState("Todas as franquias");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 900);
    return () => clearTimeout(t);
  }, []);

  const k = MOCK_VG_KPIS;

  const kpiCards: KpiCardProps[] = [
    { label: "Franquias Ativas",     value: k.franquiasAtivas.value,     sub: k.franquiasAtivas.sub,     trend: k.franquiasAtivas.trend,     icon: <Building2 size={17} />,      accent: "text-emerald-400", loading },
    { label: "Franquias Bloqueadas", value: k.franquiasBloqueadas.value, sub: k.franquiasBloqueadas.sub, trend: k.franquiasBloqueadas.trend, icon: <ShieldAlert size={17} />,    accent: "text-rose-400",    loading },
    { label: "Motoristas Cadastrados",value:k.motoristasCad.value,       sub: k.motoristasCad.sub,       trend: k.motoristasCad.trend,       icon: <Car size={17} />,            accent: "text-sky-400",     loading },
    { label: "Motoristas Online",    value: k.motoristasOnline.value,    sub: k.motoristasOnline.sub,    trend: k.motoristasOnline.trend,    icon: <Wifi size={17} />,           accent: "text-[#00E5FF]",   loading },
    { label: "Motoristas Offline",   value: k.motoristasOffline.value,   sub: k.motoristasOffline.sub,   trend: k.motoristasOffline.trend,   icon: <WifiOff size={17} />,        accent: "text-neutral-400", loading },
    { label: "Usuários Cadastrados", value: k.usuariosCad.value,         sub: k.usuariosCad.sub,         trend: k.usuariosCad.trend,         icon: <Users size={17} />,          accent: "text-violet-400",  loading },
    { label: "Receita Hoje",         value: k.receitaHoje.value,         sub: k.receitaHoje.sub,         trend: k.receitaHoje.trend,         icon: <DollarSign size={17} />,     accent: "text-amber-400",   loading },
    { label: "Receita do Mês",       value: k.receitaMes.value,          sub: k.receitaMes.sub,          trend: k.receitaMes.trend,          icon: <BadgeDollarSign size={17} />,accent: "text-amber-300",   loading },
    { label: "Royalties Recebidos",  value: k.royaltiesRecebidos.value,  sub: k.royaltiesRecebidos.sub,  trend: k.royaltiesRecebidos.trend,  icon: <TrendingUp size={17} />,     accent: "text-emerald-400", loading },
    { label: "Royalties Pendentes",  value: k.royaltiesPendentes.value,  sub: k.royaltiesPendentes.sub,  trend: k.royaltiesPendentes.trend,  icon: <Clock size={17} />,          accent: "text-orange-400",  loading },
    { label: "Corridas Hoje",        value: k.corridasHoje.value,        sub: k.corridasHoje.sub,        trend: k.corridasHoje.trend,        icon: <Layers size={17} />,         accent: "text-sky-400",     loading },
    { label: "Em Andamento",         value: k.corridasAndamento.value,   sub: k.corridasAndamento.sub,   trend: k.corridasAndamento.trend,   icon: <RefreshCw size={17} />,      accent: "text-[#00E5FF]",   loading },
    { label: "Finalizadas",          value: k.corridasFinalizadas.value, sub: k.corridasFinalizadas.sub, trend: k.corridasFinalizadas.trend, icon: <TrendingUp size={17} />,     accent: "text-emerald-400", loading },
    { label: "Canceladas",           value: k.corridasCanceladas.value,  sub: k.corridasCanceladas.sub,  trend: k.corridasCanceladas.trend,  icon: <ShieldAlert size={17} />,    accent: "text-rose-400",    loading },
  ];

  return (
    <div className="flex flex-col gap-6">

      {/* Filters */}
      <FilterBar periodo={periodo} setPeriodo={setPeriodo} franquia={franquia} setFranquia={setFranquia} />

      {/* 14 KPI cards */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
        {kpiCards.map((c) => (
          <KpiCard key={c.label} {...c} />
        ))}
      </div>

      {/* 4 Charts */}
      <div className="grid gap-5 md:grid-cols-2">

        {/* Crescimento de Motoristas */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Crescimento de Motoristas</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Evolução mensal da base cadastrada</p>
          </div>
          {loading
            ? <div className="h-36 bg-neutral-800 rounded-xl animate-pulse" />
            : <VertBarChart data={MOCK_CRESC_MOTORISTAS} color="bg-sky-500" formatFn={(v) => `${(v/1000).toFixed(1)}k`} />
          }
        </div>

        {/* Crescimento de Usuários */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Crescimento de Usuários</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Evolução mensal de passageiros cadastrados</p>
          </div>
          {loading
            ? <div className="h-36 bg-neutral-800 rounded-xl animate-pulse" />
            : <VertBarChart data={MOCK_CRESC_USUARIOS} color="bg-violet-500" formatFn={(v) => `${(v/1000).toFixed(0)}k`} />
          }
        </div>

        {/* Receita por Período */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Receita por Período</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Faturamento bruto acumulado por mês</p>
          </div>
          {loading
            ? <div className="h-36 bg-neutral-800 rounded-xl animate-pulse" />
            : <VertBarChart data={MOCK_RECEITA_PERIODO} color="bg-amber-500" formatFn={(v) => `R$${(v/1_000_000).toFixed(1)}M`} />
          }
        </div>

        {/* Top Franquias */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Top Franquias por Receita</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Ranking mensal por faturamento</p>
          </div>
          {loading
            ? <div className="h-36 bg-neutral-800 rounded-xl animate-pulse" />
            : <HorizBarChart data={MOCK_TOP_FRANQUIAS} color="bg-emerald-500" />
          }
        </div>

      </div>
    </div>
  );
};

export default VisaoGeral;
