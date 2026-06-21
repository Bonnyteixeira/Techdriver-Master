import React, { useState, useEffect } from "react";
import {
  DollarSign, BadgeDollarSign, TrendingUp, Clock, Award,
  ChevronUp, ChevronDown, ChevronsUpDown,
} from "lucide-react";
import {
  MOCK_FIN_KPIS, MOCK_RECEITA_FRANQUIA, MOCK_RECEITA_CIDADE,
  MOCK_CRESC_FINANCEIRO, MOCK_EVOLUCAO_ROYALTIES, MOCK_RANKING_FINANCEIRO,
  MOCK_FRANQUIAS_LISTA, type FranquiaRow, type ChartPoint,
} from "./_mocks";

// ─── helpers ─────────────────────────────────────────────────────────────────

const SK = ({ w = "w-20", h = "h-6" }: { w?: string; h?: string }) => (
  <span className={`${w} ${h} bg-neutral-700 rounded animate-pulse inline-block`} />
);

const VertBarChart: React.FC<{ data: ChartPoint[]; color: string; formatFn: (v: number) => string }> = ({
  data, color, formatFn,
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

const HorizBarChart: React.FC<{ data: ChartPoint[]; color: string }> = ({ data, color }) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex flex-col gap-2.5">
      {data.map((d) => (
        <div key={d.label}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-neutral-300 truncate max-w-[100px]">{d.label}</span>
            <span className="text-neutral-500">R$ {(d.value / 1000).toFixed(0)}k</span>
          </div>
          <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${color}`} style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── ranking table ────────────────────────────────────────────────────────────

type SortKey = keyof FranquiaRow;

const RankingTable: React.FC<{ data: FranquiaRow[] }> = ({ data }) => {
  const [sortKey,  setSortKey]  = useState<SortKey>("receita");
  const [sortAsc,  setSortAsc]  = useState(false);

  const sorted = [...data].sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
    return sortAsc ? cmp : -cmp;
  });

  const cols: { key: SortKey; label: string }[] = [
    { key: "rank",        label: "#"          },
    { key: "nome",        label: "Franquia"   },
    { key: "estado",      label: "Estado"     },
    { key: "receita",     label: "Receita"    },
    { key: "corridas",    label: "Corridas"   },
    { key: "motoristas",  label: "Motoristas" },
    { key: "crescimento", label: "Cresc. %"   },
  ];

  function toggle(k: SortKey) {
    if (k === sortKey) setSortAsc((v) => !v);
    else { setSortKey(k); setSortAsc(false); }
  }

  function SortIcon({ k }: { k: SortKey }) {
    if (k !== sortKey) return <ChevronsUpDown size={11} className="text-neutral-600" />;
    return sortAsc ? <ChevronUp size={11} className="text-[#00E5FF]" /> : <ChevronDown size={11} className="text-[#00E5FF]" />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-800">
            {cols.map((c) => (
              <th
                key={c.key}
                onClick={() => toggle(c.key)}
                className="text-left py-3 px-4 text-xs text-neutral-500 font-semibold uppercase tracking-wider cursor-pointer hover:text-white transition-colors select-none"
              >
                <span className="inline-flex items-center gap-1">{c.label} <SortIcon k={c.key} /></span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800/50">
          {sorted.map((row) => (
            <tr key={row.rank} className="hover:bg-neutral-800/30 transition-colors">
              <td className="py-3 px-4 text-neutral-500 font-bold text-xs">{row.rank}</td>
              <td className="py-3 px-4 text-white font-medium">{row.nome}</td>
              <td className="py-3 px-4">
                <span className="px-2 py-0.5 rounded bg-neutral-800 text-neutral-400 text-xs font-semibold">{row.estado}</span>
              </td>
              <td className="py-3 px-4 text-emerald-400 font-semibold">
                R$ {(row.receita / 1000).toFixed(0)}k
              </td>
              <td className="py-3 px-4 text-neutral-300">{row.corridas.toLocaleString("pt-BR")}</td>
              <td className="py-3 px-4 text-neutral-300">{row.motoristas}</td>
              <td className="py-3 px-4">
                <span className={`font-semibold ${row.crescimento >= 15 ? "text-emerald-400" : "text-sky-400"}`}>
                  +{row.crescimento}%
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// ─── filter bar ──────────────────────────────────────────────────────────────

const PERIODOS = ["Hoje", "7 dias", "30 dias", "3 meses", "6 meses", "1 ano"];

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

const DashboardFinanceiro: React.FC = () => {
  const [loading, setLoading]   = useState(true);
  const [periodo, setPeriodo]   = useState("30 dias");
  const [franquia, setFranquia] = useState("Todas as franquias");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 900);
    return () => clearTimeout(t);
  }, []);

  const k = MOCK_FIN_KPIS;

  const kpiCards = [
    { label: "Receita Total",        value: k.receitaTotal.value,       sub: k.receitaTotal.sub,       icon: <BadgeDollarSign size={17} />, accent: "text-amber-400"  },
    { label: "Receita Hoje",         value: k.receitaHoje.value,        sub: k.receitaHoje.sub,        icon: <DollarSign size={17} />,      accent: "text-amber-300"  },
    { label: "Receita Mensal",       value: k.receitaMensal.value,      sub: k.receitaMensal.sub,      icon: <TrendingUp size={17} />,      accent: "text-emerald-400"},
    { label: "Royalties Recebidos",  value: k.royaltiesRecebidos.value, sub: k.royaltiesRecebidos.sub, icon: <Award size={17} />,           accent: "text-sky-400"    },
    { label: "Royalties em Aberto",  value: k.royaltiesAberto.value,    sub: k.royaltiesAberto.sub,    icon: <Clock size={17} />,           accent: "text-orange-400" },
  ];

  return (
    <div className="flex flex-col gap-6">

      <FilterBar periodo={periodo} setPeriodo={setPeriodo} franquia={franquia} setFranquia={setFranquia} />

      {/* 5 KPI cards */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((c) => (
          <div key={c.label} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-2 hover:border-neutral-700 transition-colors">
            <div className={`p-2 rounded-xl bg-neutral-800 w-fit ${c.accent}`}>{c.icon}</div>
            <p className="text-xs text-neutral-500">{c.label}</p>
            <p className={`text-xl font-bold ${c.accent}`}>{loading ? <SK /> : c.value}</p>
            <p className="text-xs text-neutral-500">{loading ? <SK w="w-28" h="h-3" /> : c.sub}</p>
          </div>
        ))}
      </div>

      {/* 4 charts */}
      <div className="grid gap-5 md:grid-cols-2">

        {/* Receita por franquia */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Receita por Franquia</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Faturamento por unidade no período</p>
          </div>
          {loading
            ? <div className="h-48 bg-neutral-800 rounded-xl animate-pulse" />
            : <HorizBarChart data={MOCK_RECEITA_FRANQUIA} color="bg-amber-500" />
          }
        </div>

        {/* Receita por cidade */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Receita por Cidade</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Top cidades por volume financeiro</p>
          </div>
          {loading
            ? <div className="h-48 bg-neutral-800 rounded-xl animate-pulse" />
            : <HorizBarChart data={MOCK_RECEITA_CIDADE} color="bg-sky-500" />
          }
        </div>

        {/* Crescimento financeiro */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Crescimento Financeiro</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Evolução mensal da receita bruta</p>
          </div>
          {loading
            ? <div className="h-32 bg-neutral-800 rounded-xl animate-pulse" />
            : <VertBarChart data={MOCK_CRESC_FINANCEIRO} color="bg-emerald-500" formatFn={(v) => `R$${(v/1_000_000).toFixed(1)}M`} />
          }
        </div>

        {/* Evolução de royalties */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Evolução dos Royalties</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Royalties recebidos por mês</p>
          </div>
          {loading
            ? <div className="h-32 bg-neutral-800 rounded-xl animate-pulse" />
            : <VertBarChart data={MOCK_EVOLUCAO_ROYALTIES} color="bg-violet-500" formatFn={(v) => `R$${(v/1000).toFixed(0)}k`} />
          }
        </div>

      </div>

      {/* Ranking table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Ranking de Franquias por Receita</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Clique nos cabeçalhos para ordenar</p>
          </div>
          <span className="text-xs text-neutral-500 bg-neutral-800 px-2 py-1 rounded-lg">
            {MOCK_RANKING_FINANCEIRO.length} franquias
          </span>
        </div>
        {loading
          ? (
            <div className="p-6 flex flex-col gap-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 bg-neutral-800 rounded-lg animate-pulse" />
              ))}
            </div>
          )
          : <RankingTable data={MOCK_RANKING_FINANCEIRO} />
        }
      </div>

    </div>
  );
};

export default DashboardFinanceiro;
