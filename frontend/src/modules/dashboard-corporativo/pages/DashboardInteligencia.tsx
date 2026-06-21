import React, { useState, useEffect } from "react";
import {
  TrendingUp, TrendingDown, AlertTriangle, Brain,
  Thermometer, Shield,
} from "lucide-react";
import {
  MOCK_INT_INDICADORES, MOCK_HEATMAP, MOCK_TENDENCIAS,
  MOCK_FRANQUIAS_LISTA, type HeatZona, type TendenciaMock,
} from "./_mocks";

// ─── helpers ─────────────────────────────────────────────────────────────────

const SK = ({ w = "w-20", h = "h-6" }: { w?: string; h?: string }) => (
  <span className={`${w} ${h} bg-neutral-700 rounded animate-pulse inline-block`} />
);

// ─── Indicador card ──────────────────────────────────────────────────────────

interface IndicadorProps {
  label: string;
  value: string;
  sub: string;
  cor: string;
  loading: boolean;
}

const IndicadorCard: React.FC<IndicadorProps> = ({ label, value, sub, cor, loading }) => (
  <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-3 hover:border-neutral-700 transition-colors">
    <p className="text-xs text-neutral-500 uppercase tracking-wider">{label}</p>
    <p className={`text-3xl font-bold ${cor}`}>{loading ? <SK h="h-8" /> : value}</p>
    <p className="text-xs text-neutral-500 leading-relaxed">{loading ? <SK w="w-32" h="h-3" /> : sub}</p>
  </div>
);

// ─── heatmap cell ─────────────────────────────────────────────────────────────

function heatClass(score: number, type: "bg" | "border" | "text"): string {
  if (score >= 85) {
    if (type === "bg")     return "bg-red-950/60";
    if (type === "border") return "border-red-700";
    return "text-red-300";
  }
  if (score >= 70) {
    if (type === "bg")     return "bg-orange-950/50";
    if (type === "border") return "border-orange-700";
    return "text-orange-300";
  }
  if (score >= 55) {
    if (type === "bg")     return "bg-amber-950/40";
    if (type === "border") return "border-amber-700";
    return "text-amber-300";
  }
  if (type === "bg")     return "bg-neutral-900";
  if (type === "border") return "border-neutral-700";
  return "text-neutral-400";
}

function dotColor(score: number): string {
  if (score >= 85) return "bg-red-500";
  if (score >= 70) return "bg-orange-500";
  if (score >= 55) return "bg-amber-400";
  return "bg-neutral-600";
}

function gap(zona: HeatZona): number {
  return zona.demanda - zona.cobertura;
}

const HeatCell: React.FC<{ zona: HeatZona }> = ({ zona }) => {
  const g = gap(zona);
  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-2 hover:scale-[1.02] transition-transform cursor-default ${heatClass(zona.demanda, "bg")} ${heatClass(zona.demanda, "border")}`}>
      <div className="flex items-center justify-between">
        <span className={`w-2 h-2 rounded-full ${dotColor(zona.demanda)} ${zona.demanda >= 70 ? "animate-pulse" : ""}`} />
        <span className="text-[10px] text-neutral-600">{zona.estado}</span>
      </div>
      <p className={`text-xs font-semibold leading-tight ${heatClass(zona.demanda, "text")}`}>{zona.nome}</p>
      <div className="flex gap-3 text-[10px] text-neutral-500 mt-1">
        <span>Dem: <span className="font-semibold text-white">{zona.demanda}%</span></span>
        <span>Cob: <span className={`font-semibold ${zona.cobertura < zona.demanda - 20 ? "text-rose-400" : "text-emerald-400"}`}>{zona.cobertura}%</span></span>
      </div>
      {g > 15 && (
        <span className="text-[9px] font-semibold text-rose-400 bg-rose-950/40 px-1.5 py-0.5 rounded w-fit">
          GAP {g}pp
        </span>
      )}
    </div>
  );
};

// ─── tendência card ───────────────────────────────────────────────────────────

const TEND_CFG: Record<TendenciaMock["tipo"], { icon: React.ReactNode; border: string; bg: string; badge: string; label: string }> = {
  up:    { icon: <TrendingUp    size={15} className="text-emerald-400" />, border: "border-emerald-800", bg: "bg-emerald-950/30", badge: "bg-emerald-900/50 text-emerald-300 border-emerald-700", label: "Crescimento"       },
  down:  { icon: <TrendingDown  size={15} className="text-rose-400"    />, border: "border-rose-800",    bg: "bg-rose-950/30",    badge: "bg-rose-900/50 text-rose-300 border-rose-700",           label: "Queda"             },
  alert: { icon: <AlertTriangle size={15} className="text-amber-400"   />, border: "border-amber-800",   bg: "bg-amber-950/30",   badge: "bg-amber-900/50 text-amber-300 border-amber-700",         label: "Alerta Estratégico"},
};

const TendenciaCard: React.FC<{ t: TendenciaMock }> = ({ t }) => {
  const cfg = TEND_CFG[t.tipo];
  return (
    <div className={`flex items-start gap-3 p-4 rounded-xl border ${cfg.border} ${cfg.bg}`}>
      <div className="mt-0.5 shrink-0">{cfg.icon}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${cfg.badge}`}>{cfg.label}</span>
          {t.valor && (
            <span className="text-xs font-bold text-white bg-neutral-800 px-2 py-0.5 rounded">{t.valor}</span>
          )}
        </div>
        <p className="text-sm font-semibold text-white">{t.titulo}</p>
        <p className="text-xs text-neutral-400 mt-0.5">{t.descricao}</p>
      </div>
    </div>
  );
};

// ─── filter bar ──────────────────────────────────────────────────────────────

const PERIODOS = ["Última semana", "30 dias", "3 meses", "6 meses", "1 ano"];

interface FilterBarProps {
  periodo: string;  setPeriodo:  (v: string) => void;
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

const DashboardInteligencia: React.FC = () => {
  const [loading, setLoading]   = useState(true);
  const [periodo, setPeriodo]   = useState("30 dias");
  const [franquia, setFranquia] = useState("Todas as franquias");
  const [filtroTend, setFiltroTend] = useState<"TODOS" | TendenciaMock["tipo"]>("TODOS");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 900);
    return () => clearTimeout(t);
  }, []);

  const inds = MOCK_INT_INDICADORES;

  const indicadores: IndicadorProps[] = [
    { label: "Crescimento da Plataforma", value: inds.crescimentoPlataforma.value, sub: inds.crescimentoPlataforma.sub, cor: inds.crescimentoPlataforma.cor, loading },
    { label: "Retenção de Motoristas",    value: inds.retencaoMotoristas.value,    sub: inds.retencaoMotoristas.sub,    cor: inds.retencaoMotoristas.cor,    loading },
    { label: "Taxa de Atividade",         value: inds.taxaAtividade.value,         sub: inds.taxaAtividade.sub,         cor: inds.taxaAtividade.cor,         loading },
    { label: "Tempo Médio de Corrida",    value: inds.tempoMedioCorrida.value,     sub: inds.tempoMedioCorrida.sub,     cor: inds.tempoMedioCorrida.cor,     loading },
    { label: "Receita por Motorista/dia", value: inds.receitaPorMotorista.value,   sub: inds.receitaPorMotorista.sub,   cor: inds.receitaPorMotorista.cor,   loading },
  ];

  const tendFiltradas = filtroTend === "TODOS"
    ? MOCK_TENDENCIAS
    : MOCK_TENDENCIAS.filter((t) => t.tipo === filtroTend);

  const zonesOrdenadas = [...MOCK_HEATMAP].sort((a, b) => gap(b) - gap(a));
  const maisDemanda   = [...MOCK_HEATMAP].sort((a, b) => b.demanda  - a.demanda).slice(0, 3);
  const menorCobertura= [...MOCK_HEATMAP].sort((a, b) => a.cobertura - b.cobertura).slice(0, 3);

  return (
    <div className="flex flex-col gap-6">

      <FilterBar periodo={periodo} setPeriodo={setPeriodo} franquia={franquia} setFranquia={setFranquia} />

      {/* 5 indicadores */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {indicadores.map((ind) => <IndicadorCard key={ind.label} {...ind} />)}
      </div>

      {/* Heatmap */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center gap-2">
          <Thermometer size={16} className="text-orange-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">Mapa de Demanda × Cobertura</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Regiões com maior demanda e menor cobertura identificadas</p>
          </div>
        </div>

        {/* Highlights */}
        <div className="px-6 pt-4 pb-2 grid md:grid-cols-2 gap-4">
          <div className="bg-red-950/20 border border-red-800/40 rounded-xl p-4">
            <p className="text-xs font-semibold text-red-400 mb-2.5 flex items-center gap-1.5">
              <Thermometer size={12} /> Maior Demanda
            </p>
            <div className="flex flex-col gap-1.5">
              {maisDemanda.map((z) => (
                <div key={z.nome} className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300">{z.nome}</span>
                  <span className="font-semibold text-red-300">{z.demanda}%</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-amber-950/20 border border-amber-800/40 rounded-xl p-4">
            <p className="text-xs font-semibold text-amber-400 mb-2.5 flex items-center gap-1.5">
              <Shield size={12} /> Menor Cobertura
            </p>
            <div className="flex flex-col gap-1.5">
              {menorCobertura.map((z) => (
                <div key={z.nome} className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300">{z.nome}</span>
                  <span className="font-semibold text-amber-300">{z.cobertura}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {loading
          ? <div className="p-6 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-24 bg-neutral-800 rounded-xl animate-pulse" />)}
            </div>
          : <div className="p-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {zonesOrdenadas.map((zona) => <HeatCell key={zona.nome} zona={zona} />)}
            </div>
        }
      </div>

      {/* Tendências */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Brain size={16} className="text-violet-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Tendências e Alertas Estratégicos</h3>
              <p className="text-xs text-neutral-500 mt-0.5">Insights identificados a partir do comportamento da rede</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {(["TODOS", "up", "down", "alert"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFiltroTend(f)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all ${
                  filtroTend === f
                    ? "bg-[#0055FF] text-white border-[#0047DD]"
                    : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700"
                }`}
              >
                {f === "TODOS" ? "Todos" : f === "up" ? "Crescimento" : f === "down" ? "Queda" : "Alertas"}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 bg-neutral-800 rounded-xl animate-pulse" />)
            : tendFiltradas.length === 0
            ? (
              <div className="flex items-center justify-center gap-2 py-8 text-neutral-500">
                <Brain size={20} />
                <span className="text-sm">Nenhuma tendência neste filtro</span>
              </div>
            )
            : tendFiltradas.map((t, i) => <TendenciaCard key={i} t={t} />)
          }
        </div>
      </div>

    </div>
  );
};

export default DashboardInteligencia;
