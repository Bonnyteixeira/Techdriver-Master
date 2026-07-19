import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Car, CheckCircle2, Clock, ShieldX, Wrench } from "lucide-react";
import { estatisticasVeiculos, listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { VeiculosTopNav, VeiculosPageHeader, StatTile } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";

const PERIODOS = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"] as const;
type Periodo = typeof PERIODOS[number];

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Conforto", PREMIUM: "Premium", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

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

const VeiculosDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;

  const [amostra, setAmostra] = useState<Veiculo[]>([]);
  const [stats, setStats] = useState({ total: 0, ativos: 0, inativos: 0, bloqueados: 0 });
  const [pendentes, setPendentes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("7 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      estatisticasVeiculos(tenantId),
      listarVeiculos({ tenantId, limit: 100 }),
      listarVeiculos({ tenantId, status: "EM_MANUTENCAO", limit: 1 }),
    ])
      .then(([statsRes, listaRes, manutRes]) => {
        setStats(statsRes);
        setAmostra(listaRes.data);
        setPendentes(manutRes.meta.total);
      })
      .finally(() => setLoading(false));
  }, [tenantId]);

  const documentacao = useMemo(() => {
    const hoje = new Date();
    const em30dias = new Date(); em30dias.setDate(hoje.getDate() + 30);
    let vencendo = 0, vencida = 0;
    amostra.forEach((v) => {
      [v.vistoriaExpiry, v.seguroExpiry].forEach((data) => {
        if (!data) return;
        const d = new Date(data);
        if (d < hoje) vencida += 1;
        else if (d <= em30dias) vencendo += 1;
      });
    });
    return { vencendo, vencida };
  }, [amostra]);

  const porCategoria = useMemo(() => {
    const agrupado: Record<VeiculoCategoria, number> = { ECONOMICO: 0, CONFORTO: 0, PREMIUM: 0, SUV: 0, VAN: 0, MOTO: 0 };
    amostra.forEach((v) => { agrupado[v.categoria] += 1; });
    return agrupado;
  }, [amostra]);

  const statusOperacional = useMemo(() => {
    const agrupado = { ATIVO: 0, INATIVO: 0, EM_MANUTENCAO: 0, BLOQUEADO: 0 };
    amostra.forEach((v) => { agrupado[v.status] += 1; });
    return agrupado;
  }, [amostra]);

  const cadastrosBucket = useMemo(() => bucketizeCadastros(amostra.map((v) => new Date(v.createdAt)), periodo), [amostra, periodo]);
  const maxCategoria = Math.max(1, ...Object.values(porCategoria));

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Veículos" subtitle="Central corporativa de gestão de frota da rede." />
      <VeiculosTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Car size={16} />} label="Total de Veículos" value={loading ? "—" : stats.total} accent="text-[#0055FF]" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Veículos Ativos" value={loading ? "—" : stats.ativos} accent="text-emerald-400" />
        <StatTile icon={<Clock size={16} />} label="Veículos Inativos" value={loading ? "—" : stats.inativos} accent="text-neutral-400" />
        <StatTile icon={<Wrench size={16} />} label="Pendentes de Aprovação" value={loading ? "—" : pendentes} accent="text-amber-400" />
        <StatTile icon={<ShieldX size={16} />} label="Bloqueados" value={loading ? "—" : stats.bloqueados} accent="text-red-400" />
        <StatTile icon={<AlertTriangle size={16} />} label="Documentação Vencendo" value={loading ? "—" : documentacao.vencendo} accent="text-orange-400" />
        <StatTile icon={<AlertTriangle size={16} />} label="Documentação Vencida" value={loading ? "—" : documentacao.vencida} accent="text-red-400" />
        <StatTile icon={<Car size={16} />} label="Categorias Ativas" value={loading ? "—" : Object.values(porCategoria).filter((v) => v > 0).length} accent="text-purple-400" />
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

        {/* GRÁFICO 02 — VEÍCULOS POR CATEGORIA */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-sm font-semibold text-neutral-200">Veículos por Categoria</h2>
          <div className="mt-4 space-y-3">
            {(Object.keys(porCategoria) as VeiculoCategoria[]).map((cat, i) => (
              <HorizontalBar key={cat} label={CATEGORIA_LABEL[cat]} value={porCategoria[cat]} max={maxCategoria} color={["#0055FF", "#00C896", "#F59E0B", "#A855F7", "#EC4899", "#38BDF8"][i]} />
            ))}
          </div>
        </div>
      </div>

      {/* GRÁFICO 03 — STATUS OPERACIONAL DA FROTA */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-200">Status Operacional da Frota</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <HorizontalBar label="Ativo" value={statusOperacional.ATIVO} max={Math.max(1, amostra.length)} color="#00C896" />
          <HorizontalBar label="Inativo" value={statusOperacional.INATIVO} max={Math.max(1, amostra.length)} color="#6B7280" />
          <HorizontalBar label="Em Manutenção" value={statusOperacional.EM_MANUTENCAO} max={Math.max(1, amostra.length)} color="#F59E0B" />
          <HorizontalBar label="Bloqueado" value={statusOperacional.BLOQUEADO} max={Math.max(1, amostra.length)} color="#EF4444" />
        </div>
      </div>
    </div>
  );
};

export default VeiculosDashboard;
