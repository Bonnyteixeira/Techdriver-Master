import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Car, Users, Activity, MapPin, Clock, TrendingUp, RefreshCw,
} from "lucide-react";
import { estatisticasCorridas, type CorridasStats } from "../../../../services/corridas.service";
import { estatisticasMotoristas, type MotoristasStats } from "../../../../services/motoristas.service";
import { estatisticasPassageiros, type PassageirosStats } from "../../../../services/passageiros.service";
import { estatisticasCidades, type CidadesStats } from "../../../../services/cities.service";

interface MobilidadeData {
  corridas:   CorridasStats    | null;
  motoristas: MotoristasStats  | null;
  passageiros: PassageirosStats | null;
  cidades:    CidadesStats     | null;
}

function fmt(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function Skeleton() {
  return <div className="h-8 w-20 bg-neutral-700 rounded animate-pulse" />;
}

const IndicadoresMobilidade: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<MobilidadeData>({
    corridas: null, motoristas: null, passageiros: null, cidades: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [corridas, motoristas, passageiros, cidades] = await Promise.allSettled([
        estatisticasCorridas(),
        estatisticasMotoristas(),
        estatisticasPassageiros(),
        estatisticasCidades(),
      ]);
      setData({
        corridas:    corridas.status    === "fulfilled" ? corridas.value    : null,
        motoristas:  motoristas.status  === "fulfilled" ? motoristas.value  : null,
        passageiros: passageiros.status === "fulfilled" ? passageiros.value : null,
        cidades:     cidades.status     === "fulfilled" ? cidades.value     : null,
      });
    } catch {
      setError("Não foi possível carregar os indicadores.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const taxaOcupacao = data.motoristas && data.motoristas.ativos > 0 && data.corridas
    ? ((data.corridas.emAndamento / data.motoristas.ativos) * 100).toFixed(1)
    : "0.0";

  const taxaCancelamento = data.corridas && data.corridas.total > 0
    ? ((data.corridas.canceladas / data.corridas.total) * 100).toFixed(1)
    : "0.0";

  const kpis = [
    {
      icon: <Car size={22} className="text-sky-400" />,
      label: "Corridas em Andamento",
      value: data.corridas?.emAndamento ?? 0,
      sub: `${data.corridas?.total ?? 0} total na base`,
      color: "text-sky-400",
      highlight: true,
    },
    {
      icon: <TrendingUp size={22} className="text-emerald-400" />,
      label: "Corridas Finalizadas",
      value: data.corridas?.finalizadas ?? 0,
      sub: `Receita: ${fmt(data.corridas?.receitaTotal ?? 0)}`,
      color: "text-emerald-400",
      highlight: false,
    },
    {
      icon: <Users size={22} className="text-violet-400" />,
      label: "Motoristas Ativos",
      value: data.motoristas?.ativos ?? 0,
      sub: `${data.motoristas?.pendentes ?? 0} aguardando aprovação`,
      color: "text-violet-400",
      highlight: false,
    },
    {
      icon: <Users size={22} className="text-amber-400" />,
      label: "Passageiros Ativos",
      value: data.passageiros?.ativos ?? 0,
      sub: `${data.passageiros?.total ?? 0} total cadastrados`,
      color: "text-amber-400",
      highlight: false,
    },
    {
      icon: <MapPin size={22} className="text-rose-400" />,
      label: "Cidades Operando",
      value: data.cidades?.ativas ?? 0,
      sub: `${data.cidades?.franquias ?? 0} franquias · ${data.cidades?.proprias ?? 0} próprias`,
      color: "text-rose-400",
      highlight: false,
    },
    {
      icon: <Activity size={22} className="text-cyan-400" />,
      label: "Taxa de Ocupação",
      value: `${taxaOcupacao}%`,
      sub: "corridas ativas / motoristas ativos",
      color: "text-cyan-400",
      highlight: false,
    },
  ];

  return (
    <div className="flex flex-col gap-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <button
          onClick={() => navigate("/dashboard-corporativo")}
          className="inline-flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all duration-200"
        >
          <ArrowLeft size={18} />
          Voltar
        </button>

        <button
          onClick={fetchData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm bg-neutral-800 text-neutral-400 border border-neutral-700 hover:bg-neutral-700 transition disabled:opacity-40"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Atualizar
        </button>
      </div>

      <div>
        <h2 className="text-2xl font-bold tracking-tight">Indicadores de Mobilidade</h2>
        <p className="text-neutral-400 text-sm mt-1">
          Visão consolidada da operação em todas as cidades
        </p>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-900/30 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {kpis.map((k) => (
          <div
            key={k.label}
            className={`bg-neutral-900 border rounded-2xl p-5 shadow-md flex flex-col gap-2 ${
              k.highlight ? "border-sky-800/60 shadow-sky-900/20" : "border-neutral-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {k.icon}
              <span className="text-sm text-neutral-400">{k.label}</span>
            </div>
            <p className={`text-3xl font-bold ${k.color}`}>
              {loading ? <Skeleton /> : k.value}
            </p>
            <span className="text-xs text-neutral-500">
              {loading ? <span className="h-3 w-28 bg-neutral-700 rounded animate-pulse inline-block" /> : k.sub}
            </span>
          </div>
        ))}
      </div>

      {/* Painel de saúde operacional */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800">
          <h3 className="text-sm font-semibold text-white">Saúde Operacional</h3>
        </div>
        <div className="divide-y divide-neutral-800/50">
          {[
            {
              label: "Taxa de Cancelamento",
              value: loading ? "—" : `${taxaCancelamento}%`,
              status: parseFloat(taxaCancelamento) < 10 ? "ok" : parseFloat(taxaCancelamento) < 20 ? "warn" : "bad",
            },
            {
              label: "Motoristas Suspensos",
              value: loading ? "—" : String(data.motoristas?.suspensos ?? 0),
              status: (data.motoristas?.suspensos ?? 0) === 0 ? "ok" : "warn",
            },
            {
              label: "Passageiros Bloqueados",
              value: loading ? "—" : String(data.passageiros?.bloqueados ?? 0),
              status: (data.passageiros?.bloqueados ?? 0) === 0 ? "ok" : "warn",
            },
            {
              label: "Motoristas Pendentes Aprovação",
              value: loading ? "—" : String(data.motoristas?.pendentes ?? 0),
              status: (data.motoristas?.pendentes ?? 0) === 0 ? "ok" : "warn",
            },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between px-6 py-3 hover:bg-neutral-800/30 transition-colors">
              <span className="text-sm text-neutral-300">{row.label}</span>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-white">{row.value}</span>
                <span className={`w-2 h-2 rounded-full ${
                  row.status === "ok" ? "bg-emerald-400" :
                  row.status === "warn" ? "bg-amber-400" : "bg-red-400"
                }`} />
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default IndicadoresMobilidade;
