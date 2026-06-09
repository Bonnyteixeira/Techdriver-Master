import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, TrendingUp, DollarSign, Receipt, BarChart2, RefreshCw, XCircle } from "lucide-react";
import { estatisticasCorridas, type CorridasStats } from "../../../../services/corridas.service";
import { estatisticasPagamentos, type PaymentsStats } from "../../../../services/payments.service";
import { estatisticasMotoristas, type MotoristasStats } from "../../../../services/motoristas.service";

interface FinanceiroData {
  corridas: CorridasStats | null;
  pagamentos: PaymentsStats | null;
  motoristas: MotoristasStats | null;
}

function fmt(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function Skeleton() {
  return <div className="h-8 w-28 bg-neutral-700 rounded animate-pulse" />;
}

const ResumoFinanceiro: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<FinanceiroData>({ corridas: null, pagamentos: null, motoristas: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [corridas, pagamentos, motoristas] = await Promise.allSettled([
        estatisticasCorridas(),
        estatisticasPagamentos(),
        estatisticasMotoristas(),
      ]);
      setData({
        corridas:   corridas.status   === "fulfilled" ? corridas.value   : null,
        pagamentos: pagamentos.status === "fulfilled" ? pagamentos.value : null,
        motoristas: motoristas.status === "fulfilled" ? motoristas.value : null,
      });
    } catch {
      setError("Não foi possível carregar os dados financeiros.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const receitaTotal   = data.corridas?.receitaTotal ?? 0;
  const comissao       = receitaTotal * 0.2;
  const repasseMotoristas = receitaTotal * 0.8;
  const totalPagamentos = parseFloat(data.pagamentos?.total ?? "0");
  const qtdPagamentos   = parseInt(data.pagamentos?.count ?? "0", 10);
  const ticketMedio    = qtdPagamentos > 0 ? totalPagamentos / qtdPagamentos : 0;
  const taxaCancelamento = data.corridas && data.corridas.total > 0
    ? ((data.corridas.canceladas / data.corridas.total) * 100).toFixed(1)
    : "0.0";

  const kpis = [
    {
      icon: <DollarSign size={20} className="text-emerald-400" />,
      label: "Receita Total (corridas)",
      value: fmt(receitaTotal),
      sub: `${data.corridas?.finalizadas ?? 0} corridas finalizadas`,
      color: "text-emerald-400",
    },
    {
      icon: <TrendingUp size={20} className="text-sky-400" />,
      label: "Comissão Plataforma (20%)",
      value: fmt(comissao),
      sub: "retido pelo TechDriver",
      color: "text-sky-400",
    },
    {
      icon: <Receipt size={20} className="text-violet-400" />,
      label: "Repasse Motoristas (80%)",
      value: fmt(repasseMotoristas),
      sub: `para ${data.motoristas?.ativos ?? 0} motoristas ativos`,
      color: "text-violet-400",
    },
    {
      icon: <BarChart2 size={20} className="text-amber-400" />,
      label: "Ticket Médio por Corrida",
      value: fmt(ticketMedio),
      sub: `${qtdPagamentos} pagamentos aprovados`,
      color: "text-amber-400",
    },
    {
      icon: <TrendingUp size={20} className="text-emerald-400" />,
      label: "Corridas em Andamento",
      value: String(data.corridas?.emAndamento ?? 0),
      sub: "operações ativas agora",
      color: "text-emerald-400",
    },
    {
      icon: <XCircle size={20} className="text-red-400" />,
      label: "Taxa de Cancelamento",
      value: `${taxaCancelamento}%`,
      sub: `${data.corridas?.canceladas ?? 0} corridas canceladas`,
      color: "text-red-400",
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
        <h2 className="text-2xl font-bold tracking-tight">Resumo Financeiro</h2>
        <p className="text-neutral-400 text-sm mt-1">
          Consolidado de todas as operações da plataforma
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
            className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              {k.icon}
              <span className="text-sm text-neutral-400">{k.label}</span>
            </div>
            <p className={`text-2xl font-bold ${k.color}`}>
              {loading ? <Skeleton /> : k.value}
            </p>
            <span className="text-xs text-neutral-500">
              {loading ? <span className="h-3 w-24 bg-neutral-700 rounded animate-pulse inline-block" /> : k.sub}
            </span>
          </div>
        ))}
      </div>

      {/* Tabela de resumo por status */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800">
          <h3 className="text-sm font-semibold text-white">Status das Corridas</h3>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-6 py-3 text-left">Status</th>
              <th className="px-6 py-3 text-right">Quantidade</th>
              <th className="px-6 py-3 text-right">% do Total</th>
            </tr>
          </thead>
          <tbody>
            {[
              { label: "Em Andamento", key: "emAndamento",  color: "text-sky-400"     },
              { label: "Finalizadas",  key: "finalizadas",  color: "text-emerald-400" },
              { label: "Canceladas",   key: "canceladas",   color: "text-red-400"     },
            ].map((row) => {
              const qty   = data.corridas ? (data.corridas as any)[row.key] as number : 0;
              const total = data.corridas?.total ?? 0;
              const pct   = total > 0 ? ((qty / total) * 100).toFixed(1) : "0.0";
              return (
                <tr key={row.key} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className={`px-6 py-3 font-medium ${row.color}`}>{row.label}</td>
                  <td className="px-6 py-3 text-right text-white">
                    {loading ? <span className="h-4 w-8 bg-neutral-700 rounded animate-pulse inline-block" /> : qty}
                  </td>
                  <td className="px-6 py-3 text-right text-neutral-400">
                    {loading ? "—" : `${pct}%`}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-neutral-800/20">
              <td className="px-6 py-3 font-semibold text-white">Total</td>
              <td className="px-6 py-3 text-right font-semibold text-white">
                {loading ? <span className="h-4 w-8 bg-neutral-700 rounded animate-pulse inline-block" /> : data.corridas?.total ?? 0}
              </td>
              <td className="px-6 py-3 text-right text-neutral-400">100%</td>
            </tr>
          </tbody>
        </table>
      </div>

    </div>
  );
};

export default ResumoFinanceiro;
