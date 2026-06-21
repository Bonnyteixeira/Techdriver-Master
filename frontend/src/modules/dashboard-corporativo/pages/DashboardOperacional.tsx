import React, { useState, useEffect } from "react";
import { Wifi, Users, Activity, FileWarning, CheckSquare, AlertTriangle, AlertCircle, Info } from "lucide-react";
import {
  MOCK_OP_KPIS, MOCK_CORRIDAS_POR_HORA, MOCK_TAXA_ACEITACAO,
  MOCK_TAXA_CANCELAMENTO, MOCK_ALERTAS_OP, MOCK_FRANQUIAS_LISTA,
  type AlertaMock, type ChartPoint,
} from "./_mocks";

// ─── helpers ─────────────────────────────────────────────────────────────────

const SK = ({ w = "w-20", h = "h-6" }: { w?: string; h?: string }) => (
  <span className={`${w} ${h} bg-neutral-700 rounded animate-pulse inline-block`} />
);

// ─── small vertical bar chart (24h) ──────────────────────────────────────────

const HourChart: React.FC<{ data: ChartPoint[] }> = ({ data }) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-0.5 h-24 w-full">
      {data.map((d) => {
        const pct = Math.max(2, (d.value / max) * 100);
        const isHigh = pct > 70;
        return (
          <div key={d.label} className="flex flex-col items-center flex-1 h-full justify-end" title={`${d.label}: ${d.value} corridas`}>
            <div
              className={`w-full rounded-t-sm transition-all duration-500 ${isHigh ? "bg-[#0055FF]" : "bg-neutral-700"}`}
              style={{ height: `${pct}%` }}
            />
          </div>
        );
      })}
    </div>
  );
};

// ─── gauge bar ───────────────────────────────────────────────────────────────

const GaugeBar: React.FC<{ value: number; color: string; label: string; meta?: string }> = ({
  value, color, label, meta,
}) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex justify-between text-xs">
      <span className="text-neutral-400">{label}</span>
      <span className="text-white font-semibold">{value.toFixed(1)}%{meta && <span className="text-neutral-500 font-normal"> {meta}</span>}</span>
    </div>
    <div className="h-3 bg-neutral-800 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-700 ${color}`}
        style={{ width: `${value}%` }}
      />
    </div>
  </div>
);

// ─── alerta card ─────────────────────────────────────────────────────────────

const NIVEL_CFG: Record<AlertaMock["nivel"], { icon: React.ReactNode; border: string; bg: string; badge: string }> = {
  CRITICO: { icon: <AlertTriangle size={15} className="text-red-400" />,    border: "border-red-800",    bg: "bg-red-950/30",    badge: "bg-red-900/50 text-red-300 border-red-800"    },
  ALTO:    { icon: <AlertCircle   size={15} className="text-orange-400" />, border: "border-orange-800", bg: "bg-orange-950/30", badge: "bg-orange-900/50 text-orange-300 border-orange-800" },
  MEDIO:   { icon: <Info          size={15} className="text-amber-400" />,  border: "border-amber-800",  bg: "bg-amber-950/30",  badge: "bg-amber-900/50 text-amber-300 border-amber-800"    },
};

const AlertaCard: React.FC<{ alerta: AlertaMock }> = ({ alerta }) => {
  const cfg = NIVEL_CFG[alerta.nivel];
  return (
    <div className={`flex items-start gap-3 p-4 rounded-xl border ${cfg.border} ${cfg.bg}`}>
      <div className="mt-0.5 shrink-0">{cfg.icon}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${cfg.badge}`}>{alerta.nivel}</span>
        </div>
        <p className="text-sm font-semibold text-white">{alerta.titulo}</p>
        <p className="text-xs text-neutral-400 mt-0.5">{alerta.descricao}</p>
      </div>
    </div>
  );
};

// ─── filter bar ──────────────────────────────────────────────────────────────

const PERIODOS = ["Hoje", "7 dias", "30 dias", "3 meses"];

interface FilterBarProps {
  periodo: string; setPeriodo: (v: string) => void;
  franquia: string; setFranquia: (v: string) => void;
}

const FilterBar: React.FC<FilterBarProps> = ({ periodo, setPeriodo, franquia, setFranquia }) => (
  <div className="flex flex-wrap gap-3 p-4 bg-neutral-900 border border-neutral-800 rounded-2xl">
    {[
      { label: "Período",  value: periodo,  set: setPeriodo,  opts: PERIODOS             },
      { label: "Franquia", value: franquia, set: setFranquia, opts: MOCK_FRANQUIAS_LISTA },
    ].map(({ label, value, set, opts }) => (
      <div key={label} className="flex flex-col gap-1 min-w-[140px]">
        <label className="text-[10px] text-neutral-500 uppercase tracking-wider">{label}</label>
        <select
          value={value}
          onChange={(e) => set(e.target.value)}
          className="bg-neutral-800 border border-neutral-700 text-white text-sm rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#0055FF]"
        >
          {opts.map((o) => <option key={o}>{o}</option>)}
        </select>
      </div>
    ))}
  </div>
);

// ─── main ─────────────────────────────────────────────────────────────────────

const DashboardOperacional: React.FC = () => {
  const [loading, setLoading]     = useState(true);
  const [periodo, setPeriodo]     = useState("Hoje");
  const [franquia, setFranquia]   = useState("Todas as franquias");
  const [filtroAlerta, setFiltroAlerta] = useState<"TODOS" | AlertaMock["nivel"]>("TODOS");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 900);
    return () => clearTimeout(t);
  }, []);

  const k = MOCK_OP_KPIS;

  const kpiCards = [
    { label: "Motoristas Online",    value: k.motoristasOnline.value,     sub: k.motoristasOnline.sub,     icon: <Wifi size={17} />,         accent: "text-[#00E5FF]"  },
    { label: "Disponíveis",          value: k.motoristasDisponiveis.value, sub: k.motoristasDisponiveis.sub, icon: <Activity size={17} />,    accent: "text-emerald-400"},
    { label: "Ocupados",             value: k.motoristasOcupados.value,   sub: k.motoristasOcupados.sub,   icon: <Users size={17} />,        accent: "text-amber-400"  },
    { label: "Aprovações Pendentes", value: k.aprovacoesPendentes.value,  sub: k.aprovacoesPendentes.sub,  icon: <CheckSquare size={17} />,  accent: "text-orange-400" },
    { label: "Documentos Pendentes", value: k.documentosPendentes.value,  sub: k.documentosPendentes.sub,  icon: <FileWarning size={17} />,  accent: "text-rose-400"   },
  ];

  const alertasFiltrados = filtroAlerta === "TODOS"
    ? MOCK_ALERTAS_OP
    : MOCK_ALERTAS_OP.filter((a) => a.nivel === filtroAlerta);

  const pico = MOCK_CORRIDAS_POR_HORA.reduce((a, b) => (b.value > a.value ? b : a));

  return (
    <div className="flex flex-col gap-6">

      <FilterBar periodo={periodo} setPeriodo={setPeriodo} franquia={franquia} setFranquia={setFranquia} />

      {/* 5 KPI cards */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((c) => (
          <div key={c.label} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-2 hover:border-neutral-700 transition-colors">
            <div className={`p-2 rounded-xl bg-neutral-800 w-fit ${c.accent}`}>{c.icon}</div>
            <p className="text-xs text-neutral-500">{c.label}</p>
            <p className={`text-2xl font-bold ${c.accent}`}>{loading ? <SK /> : c.value}</p>
            <p className="text-xs text-neutral-500">{loading ? <SK w="w-28" h="h-3" /> : c.sub}</p>
          </div>
        ))}
      </div>

      {/* 4 charts */}
      <div className="grid gap-5 md:grid-cols-2">

        {/* Corridas por hora */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4 md:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Corridas por Hora</h3>
              <p className="text-xs text-neutral-500 mt-0.5">Distribuição de volume ao longo do dia</p>
            </div>
            <span className="text-xs text-neutral-500 bg-neutral-800 px-2 py-1 rounded-lg">
              Pico: {pico.label} — {pico.value} corridas
            </span>
          </div>
          {loading
            ? <div className="h-24 bg-neutral-800 rounded-xl animate-pulse" />
            : <HourChart data={MOCK_CORRIDAS_POR_HORA} />
          }
          <div className="flex justify-between text-[10px] text-neutral-600">
            <span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span>
          </div>
        </div>

        {/* Horários de pico */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Horários de Pico</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Top 5 janelas de alta demanda</p>
          </div>
          {loading
            ? <div className="h-36 bg-neutral-800 rounded-xl animate-pulse" />
            : (
              <div className="flex flex-col gap-2.5">
                {[...MOCK_CORRIDAS_POR_HORA]
                  .sort((a, b) => b.value - a.value)
                  .slice(0, 5)
                  .map((d, i) => {
                    const max = 1040;
                    const pct = (d.value / max) * 100;
                    const colors = ["bg-[#0055FF]", "bg-sky-500", "bg-sky-400", "bg-sky-300", "bg-sky-200"];
                    return (
                      <div key={d.label}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-neutral-300">{d.label}</span>
                          <span className="text-neutral-500">{d.value} corridas</span>
                        </div>
                        <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${colors[i]}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )
          }
        </div>

        {/* Taxas */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-5">
          <div>
            <h3 className="text-sm font-semibold text-white">Taxas Operacionais</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Aceitação e cancelamento do período</p>
          </div>
          {loading
            ? <div className="h-36 bg-neutral-800 rounded-xl animate-pulse" />
            : (
              <div className="flex flex-col gap-4">
                <GaugeBar value={MOCK_TAXA_ACEITACAO}   color="bg-emerald-500" label="Taxa de Aceitação"   meta="meta ≥ 90%" />
                <GaugeBar value={MOCK_TAXA_CANCELAMENTO} color="bg-rose-500"    label="Taxa de Cancelamento" meta="meta ≤ 8%"  />

                {/* Summary badges */}
                <div className="flex gap-2 pt-2 border-t border-neutral-800">
                  <div className="flex-1 bg-emerald-950/40 border border-emerald-800 rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-emerald-400">{MOCK_TAXA_ACEITACAO}%</p>
                    <p className="text-[10px] text-emerald-600 mt-0.5">Aceitação</p>
                  </div>
                  <div className="flex-1 bg-rose-950/40 border border-rose-800 rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-rose-400">{MOCK_TAXA_CANCELAMENTO}%</p>
                    <p className="text-[10px] text-rose-600 mt-0.5">Cancelamento</p>
                  </div>
                </div>
              </div>
            )
          }
        </div>

      </div>

      {/* Painel de alertas */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Alertas Operacionais</h3>
            <p className="text-xs text-neutral-500 mt-0.5">{MOCK_ALERTAS_OP.length} alertas ativos na rede</p>
          </div>
          <div className="flex gap-1.5">
            {(["TODOS", "CRITICO", "ALTO", "MEDIO"] as const).map((n) => (
              <button
                key={n}
                onClick={() => setFiltroAlerta(n)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all ${
                  filtroAlerta === n
                    ? "bg-[#0055FF] text-white border-[#0047DD]"
                    : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {loading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 bg-neutral-800 rounded-xl animate-pulse" />
              ))
            : alertasFiltrados.length === 0
            ? (
              <div className="flex items-center justify-center gap-2 py-8 text-neutral-500">
                <CheckSquare size={20} />
                <span className="text-sm">Nenhum alerta neste nível</span>
              </div>
            )
            : alertasFiltrados.map((a, i) => <AlertaCard key={i} alerta={a} />)
          }
        </div>
      </div>

    </div>
  );
};

export default DashboardOperacional;
