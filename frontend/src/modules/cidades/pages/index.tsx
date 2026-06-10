import React, { useEffect, useState, useCallback } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";
import {
  listarCidades,
  estatisticasCidades,
  type City,
  type CityStatus,
  type CidadesStats,
} from "../../../services/cities.service";

const tabs = [
  { label: "Criar Cidade", to: "/cidades/criar" },
  { label: "Editar Cidade", to: "/cidades/editar" },
  { label: "Ativar / Desativar", to: "/cidades/ativar-desativar" },
  { label: "Transferir Cidade", to: "/cidades/transferir" },
];

const TIPO_CONFIG = {
  PROPRIA:     { label: "Própria",     bg: "bg-violet-900/50", text: "text-violet-300" },
  FRANQUIA:    { label: "Franquia",    bg: "bg-sky-900/50",    text: "text-sky-300"    },
  WHITE_LABEL: { label: "White Label", bg: "bg-amber-900/50",  text: "text-amber-300"  },
};

const STATUS_CONFIG: Record<CityStatus, { label: string; bg: string; text: string }> = {
  ATIVA:     { label: "Ativa",     bg: "bg-emerald-900/50", text: "text-emerald-400" },
  INATIVA:   { label: "Inativa",   bg: "bg-neutral-700/50", text: "text-neutral-400" },
  ENCERRADA: { label: "Encerrada", bg: "bg-red-900/50",     text: "text-red-400"     },
};

const CidadesIndex: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [cidades, setCidades] = useState<City[]>([]);
  const [stats, setStats] = useState<CidadesStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isInSubpage = tabs.some((t) => location.pathname.startsWith(t.to));

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cidadesRes, statsRes] = await Promise.all([
        listarCidades(),
        estatisticasCidades(),
      ]);
      setCidades(cidadesRes);
      setStats(statsRes);
    } catch {
      setError("Não foi possível carregar as cidades. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const kpiCards = [
    {
      label: "Total de Cidades Ativas",
      value: stats ? String(stats.ativas) : "—",
      color: "text-emerald-400",
      desc: "Cidades atualmente operando na plataforma",
    },
    {
      label: "Franquias",
      value: stats ? String(stats.franquias) : "—",
      color: "text-sky-400",
      desc: "Cidades vinculadas a operações franqueadas",
    },
    {
      label: "Unidades Próprias",
      value: stats ? String(stats.proprias) : "—",
      color: "text-violet-400",
      desc: "Cidades administradas diretamente pela TechDriver",
    },
    {
      label: "White Labels",
      value: stats ? String(stats.whiteLabels) : "—",
      color: "text-amber-400",
      desc: "Cidades operadas sob marcas parceiras",
    },
  ];

  const renderHome = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 mt-6">

      {/* KPI cards */}
      {kpiCards.map((card) => (
        <div
          key={card.label}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md"
        >
          <p className="text-xs text-neutral-400 uppercase tracking-wide mb-1">
            {card.label}
          </p>
          {loading ? (
            <div className="h-8 w-16 bg-neutral-700 rounded animate-pulse my-1" />
          ) : (
            <p className={`text-3xl font-bold ${card.color}`}>{card.value}</p>
          )}
          <p className="text-xs text-neutral-500 mt-2">{card.desc}</p>
        </div>
      ))}

      {/* Tabela */}
      <div className="col-span-full bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Cidades Cadastradas
            {!loading && stats && (
              <span className="ml-2 text-neutral-500 font-normal">({stats.total} total)</span>
            )}
          </h3>
          <button
            onClick={() => fetchData()}
            disabled={loading}
            className="text-neutral-400 hover:text-white transition disabled:opacity-40"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>

        {error && (
          <p className="px-6 py-8 text-center text-red-400 text-sm">{error}</p>
        )}

        {!error && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
                <th className="px-6 py-3 text-left">Cidade</th>
                <th className="px-6 py-3 text-left">Estado</th>
                <th className="px-6 py-3 text-left">Tipo</th>
                <th className="px-6 py-3 text-left">Status</th>
                <th className="px-6 py-3 text-left">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-neutral-800/50">
                    {Array.from({ length: 5 }).map((_, j) => (
                      <td key={j} className="px-6 py-3">
                        <div className="h-4 bg-neutral-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              }

              {!loading && cidades.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-neutral-500">
                    Nenhuma cidade cadastrada.
                  </td>
                </tr>
              )}

              {!loading &&
                cidades.map((cidade) => {
                  const tipo = TIPO_CONFIG[cidade.cityType] ?? TIPO_CONFIG.PROPRIA;
                  const st = STATUS_CONFIG[cidade.status] ?? STATUS_CONFIG.INATIVA;

                  return (
                    <tr
                      key={cidade.id}
                      className="border-b border-neutral-800/50 hover:bg-neutral-800/40 transition-colors"
                    >
                      <td className="px-6 py-3 text-white font-medium">{cidade.name}</td>
                      <td className="px-6 py-3 text-neutral-300">{cidade.state}</td>
                      <td className="px-6 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${tipo.bg} ${tipo.text}`}>
                          {tipo.label}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${st.bg} ${st.text}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex gap-2">
                          <button
                            onClick={() => navigate("/cidades/editar")}
                            className="text-xs px-3 py-1 rounded bg-neutral-700 text-neutral-200 hover:bg-neutral-600 transition-colors"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => navigate("/cidades/transferir")}
                            className="text-xs px-3 py-1 rounded bg-neutral-700 text-neutral-200 hover:bg-neutral-600 transition-colors"
                          >
                            Transferir
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              }
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      {isInSubpage && (
        <button
          onClick={() => navigate("/cidades")}
          className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all duration-200"
        >
          <ArrowLeft size={18} />
          Voltar para Cidades
        </button>
      )}

      <div>
        <h1 className="text-4xl font-bold tracking-tight">Gestão de Cidades</h1>
        <p className="text-neutral-400 mt-1 text-sm">
          Toda cidade deve estar vinculada a um tenant ativo (RN-PM-003).
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `px-5 py-2.5 rounded-xl text-sm font-semibold border transition-all duration-200 shadow-md ${
                isActive
                  ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_12px_#3C82FFAA]"
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      <div>{isInSubpage ? <Outlet /> : renderHome()}</div>
    </div>
  );
};

export default CidadesIndex;
