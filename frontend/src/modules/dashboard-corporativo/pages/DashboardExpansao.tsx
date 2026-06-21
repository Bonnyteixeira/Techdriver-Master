import React, { useState, useEffect } from "react";
import { Building2, Wrench, ShieldAlert, Car, DollarSign, TrendingUp } from "lucide-react";
import {
  MOCK_EXP_KPIS, MOCK_CRESC_REDE, MOCK_FRANQUIAS_ESTADO, MOCK_FRANQUIAS_REGIAO,
  MOCK_RANK_MOTORISTAS, MOCK_RANKING_FINANCEIRO, MOCK_RANK_CRESCIMENTO,
  MOCK_FRANQUIAS_LISTA, type FranquiaRow, type ChartPoint,
} from "./_mocks";

// ─── helpers ─────────────────────────────────────────────────────────────────

const SK = ({ w = "w-20", h = "h-6" }: { w?: string; h?: string }) => (
  <span className={`${w} ${h} bg-neutral-700 rounded animate-pulse inline-block`} />
);

// ─── VertBarChart ─────────────────────────────────────────────────────────────

const VertBarChart: React.FC<{ data: ChartPoint[]; color: string; formatFn?: (v: number) => string }> = ({
  data, color, formatFn = String,
}) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-1.5 h-32 w-full">
      {data.map((d) => (
        <div key={d.label} className="flex flex-col items-center flex-1 h-full justify-end gap-1">
          <span className="text-[9px] text-neutral-600">{formatFn(d.value)}</span>
          <div className={`w-full rounded-t-sm ${color}`} style={{ height: `${Math.max(4, (d.value / max) * 100)}%` }} />
          <span className="text-[10px] text-neutral-500">{d.label}</span>
        </div>
      ))}
    </div>
  );
};

// ─── HorizBarChart ────────────────────────────────────────────────────────────

const HorizBarChart: React.FC<{ data: ChartPoint[]; color: string; formatFn?: (v: number) => string }> = ({
  data, color, formatFn = String,
}) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex flex-col gap-2.5">
      {data.map((d) => (
        <div key={d.label}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-neutral-300 truncate max-w-[120px]">{d.label}</span>
            <span className="text-neutral-500">{formatFn(d.value)}</span>
          </div>
          <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${color}`} style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Donut (CSS + SVG) ────────────────────────────────────────────────────────

const DonutChart: React.FC<{ data: ChartPoint[] }> = ({ data }) => {
  const total = data.reduce((s, d) => s + d.value, 0);
  const COLORS = ["#0055FF", "#00E5FF", "#8B5CF6", "#F59E0B", "#10B981"];
  let cumPct = 0;

  const segments = data.map((d, i) => {
    const pct   = d.value / total;
    const start = cumPct;
    cumPct += pct;
    return { ...d, pct, start, color: COLORS[i % COLORS.length] };
  });

  const r = 40;
  const cx = 50;
  const cy = 50;
  const circumference = 2 * Math.PI * r;

  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 100 100" className="w-28 h-28 shrink-0 -rotate-90">
        {segments.map((s, i) => (
          <circle
            key={i}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={s.color}
            strokeWidth="18"
            strokeDasharray={`${s.pct * circumference} ${circumference}`}
            strokeDashoffset={-s.start * circumference}
          />
        ))}
      </svg>
      <div className="flex flex-col gap-2">
        {segments.map((s, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
            <span className="text-xs text-neutral-300 truncate max-w-[100px]">{s.label}</span>
            <span className="text-xs text-neutral-500 ml-auto">{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ─── ranking mini ─────────────────────────────────────────────────────────────

interface RankingMiniProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  data: FranquiaRow[];
  valueKey: keyof FranquiaRow;
  format: (v: number) => string;
  color: string;
}

const RankingMini: React.FC<RankingMiniProps> = ({ title, subtitle, icon, data, valueKey, format, color }) => (
  <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
    <div className="px-5 py-4 border-b border-neutral-800 flex items-center gap-2">
      <div className={`p-1.5 rounded-lg bg-neutral-800 ${color}`}>{icon}</div>
      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="text-xs text-neutral-500">{subtitle}</p>
      </div>
    </div>
    <div className="divide-y divide-neutral-800/50">
      {data.map((row, i) => {
        const val = row[valueKey] as number;
        const medals = ["🥇", "🥈", "🥉", "4°", "5°"];
        return (
          <div key={row.rank} className="flex items-center gap-3 px-5 py-3 hover:bg-neutral-800/30 transition-colors">
            <span className="text-sm w-6 text-center">{medals[i]}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{row.nome}</p>
              <p className="text-xs text-neutral-500">{row.estado} · {row.regiao}</p>
            </div>
            <span className={`text-sm font-bold ${color}`}>{format(val)}</span>
          </div>
        );
      })}
    </div>
  </div>
);

// ─── filter bar ──────────────────────────────────────────────────────────────

const PERIODOS = ["30 dias", "3 meses", "6 meses", "1 ano"];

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

const DashboardExpansao: React.FC = () => {
  const [loading, setLoading]   = useState(true);
  const [periodo, setPeriodo]   = useState("6 meses");
  const [franquia, setFranquia] = useState("Todas as franquias");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 900);
    return () => clearTimeout(t);
  }, []);

  const k = MOCK_EXP_KPIS;

  const kpiCards = [
    { label: "Franquias Ativas",       value: k.franquiasAtivas.value,      sub: k.franquiasAtivas.sub,      icon: <Building2    size={17} />, accent: "text-emerald-400" },
    { label: "Em Implantação",         value: k.franquiasImplantacao.value,  sub: k.franquiasImplantacao.sub,  icon: <Wrench       size={17} />, accent: "text-amber-400"   },
    { label: "Franquias Suspensas",    value: k.franquiasSuspensas.value,    sub: k.franquiasSuspensas.sub,    icon: <ShieldAlert  size={17} />, accent: "text-rose-400"    },
  ];

  return (
    <div className="flex flex-col gap-6">

      <FilterBar periodo={periodo} setPeriodo={setPeriodo} franquia={franquia} setFranquia={setFranquia} />

      {/* 3 KPI cards */}
      <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
        {kpiCards.map((c) => (
          <div key={c.label} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 flex flex-col gap-3 hover:border-neutral-700 transition-colors">
            <div className={`p-2.5 rounded-xl bg-neutral-800 w-fit ${c.accent}`}>{c.icon}</div>
            <div>
              <p className="text-xs text-neutral-500 mb-1">{c.label}</p>
              <p className={`text-4xl font-bold ${c.accent}`}>{loading ? <SK h="h-10" w="w-16" /> : c.value}</p>
              <p className="text-xs text-neutral-500 mt-2">{loading ? <SK w="w-32" h="h-3" /> : c.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 3 charts */}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">

        {/* Crescimento da rede */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Crescimento da Rede</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Franquias ativas ao longo dos meses</p>
          </div>
          {loading
            ? <div className="h-32 bg-neutral-800 rounded-xl animate-pulse" />
            : <VertBarChart data={MOCK_CRESC_REDE} color="bg-emerald-500" formatFn={String} />
          }
        </div>

        {/* Franquias por estado */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Franquias por Estado</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Distribuição geográfica da rede</p>
          </div>
          {loading
            ? <div className="h-52 bg-neutral-800 rounded-xl animate-pulse" />
            : <HorizBarChart data={MOCK_FRANQUIAS_ESTADO} color="bg-sky-500" formatFn={String} />
          }
        </div>

        {/* Franquias por região */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Franquias por Região</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Proporção regional do total</p>
          </div>
          {loading
            ? <div className="h-28 bg-neutral-800 rounded-xl animate-pulse" />
            : <DonutChart data={MOCK_FRANQUIAS_REGIAO} />
          }
        </div>

      </div>

      {/* 3 rankings */}
      <div className="grid gap-5 md:grid-cols-3">
        <RankingMini
          title="Mais Motoristas"
          subtitle="Top franquias por frota"
          icon={<Car size={15} />}
          data={MOCK_RANK_MOTORISTAS}
          valueKey="motoristas"
          format={(v) => String(v)}
          color="text-sky-400"
        />
        <RankingMini
          title="Maior Receita"
          subtitle="Top franquias por faturamento"
          icon={<DollarSign size={15} />}
          data={MOCK_RANKING_FINANCEIRO.slice(0, 5)}
          valueKey="receita"
          format={(v) => `R$ ${(v / 1000).toFixed(0)}k`}
          color="text-amber-400"
        />
        <RankingMini
          title="Maior Crescimento"
          subtitle="Top franquias com mais crescimento"
          icon={<TrendingUp size={15} />}
          data={MOCK_RANK_CRESCIMENTO}
          valueKey="crescimento"
          format={(v) => `+${v}%`}
          color="text-emerald-400"
        />
      </div>

    </div>
  );
};

export default DashboardExpansao;
