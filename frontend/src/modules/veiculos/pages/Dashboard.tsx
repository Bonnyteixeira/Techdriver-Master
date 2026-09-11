import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Car, CheckCircle2, Clock, ShieldX, Wrench } from "lucide-react";
import { estatisticasVeiculos, listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { VeiculosTopNav, VeiculosPageHeader, StatTile, SectionCard } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
// Mesmos modelos de gráfico e efeitos do Dashboard Corporativo — reaproveitados
// (componentes de apresentação puros, sem busca de dados própria).
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";
import { CompositionChart } from "../../../components/ui/composition-chart";
import { BarDatum } from "../../financeiro/components/MiniBarChart";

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

const STATUS_COR: Record<string, string> = { ATIVO: "#00C896", INATIVO: "#6B7280", EM_MANUTENCAO: "#F59E0B", BLOQUEADO: "#EF4444" };
const STATUS_LABEL: Record<string, string> = { ATIVO: "Ativo", INATIVO: "Inativo", EM_MANUTENCAO: "Em Manutenção", BLOQUEADO: "Bloqueado" };

/** Seletor de período — pílulas sempre numa única linha (rola na horizontal em
 *  telas estreitas). Efeito em cores: trilho sutil, pílula ativa com gradiente +
 *  brilho na cor de destaque, inativas acendem a borda no hover. */
const ACCENT = "#3C82FF";
const PeriodoPills: React.FC<{ valor: Periodo; onChange: (p: Periodo) => void }> = ({ valor, onChange }) => (
  <div
    className="-mx-0.5 flex flex-nowrap gap-1.5 overflow-x-auto rounded-xl border border-neutral-800/70 bg-neutral-950/50 p-1"
    style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}0f` }}
  >
    {PERIODOS.map((p) => {
      const ativo = valor === p;
      return (
        <button
          key={p}
          onClick={() => onChange(p)}
          aria-pressed={ativo}
          className="group relative shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all duration-200"
          style={
            ativo
              ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff, #0044dd)", color: "#fff", boxShadow: `0 0 16px ${ACCENT}66, inset 0 1px 0 #ffffff33` }
              : { borderColor: "#404040", background: "#1f1f1fcc", color: "#a3a3a3" }
          }
        >
          {!ativo && (
            <span
              className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}66, 0 0 12px ${ACCENT}33` }}
            />
          )}
          <span className="relative">{p}</span>
        </button>
      );
    })}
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

  const cadastrosSerie: BarDatum[] = useMemo(
    () => bucketizeCadastros(amostra.map((v) => new Date(v.createdAt)), periodo).map((d) => ({ label: d.label, value: d.count })),
    [amostra, periodo],
  );

  const categoriaSerie: BarDatum[] = useMemo(
    () => (Object.keys(porCategoria) as VeiculoCategoria[]).map((cat) => ({ label: CATEGORIA_LABEL[cat], value: porCategoria[cat] })),
    [porCategoria],
  );

  const statusSerie: BarDatum[] = useMemo(
    () => (Object.keys(statusOperacional) as (keyof typeof statusOperacional)[]).map((s) => ({
      label: STATUS_LABEL[s], value: statusOperacional[s], color: STATUS_COR[s],
    })),
    [statusOperacional],
  );

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Veículos" subtitle="Central corporativa de gestão de frota da rede." />
      <VeiculosTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Car size={16} />} label="Total de Veículos" value={loading ? "—" : stats.total} accent="#3C82FF" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Veículos Ativos" value={loading ? "—" : stats.ativos} accent="#00C896" />
        <StatTile icon={<Clock size={16} />} label="Veículos Inativos" value={loading ? "—" : stats.inativos} accent="#8B96A5" />
        <StatTile icon={<Wrench size={16} />} label="Pendentes de Aprovação" value={loading ? "—" : pendentes} accent="#F59E0B" />
        <StatTile icon={<ShieldX size={16} />} label="Bloqueados" value={loading ? "—" : stats.bloqueados} accent="#EF4444" />
        <StatTile icon={<AlertTriangle size={16} />} label="Documentação Vencendo" value={loading ? "—" : documentacao.vencendo} accent="#FB923C" />
        <StatTile icon={<AlertTriangle size={16} />} label="Documentação Vencida" value={loading ? "—" : documentacao.vencida} accent="#EF4444" />
        <StatTile icon={<Car size={16} />} label="Categorias Ativas" value={loading ? "—" : Object.values(porCategoria).filter((v) => v > 0).length} accent="#A855F7" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* GRÁFICO 01 — CADASTROS POR PERÍODO */}
        <div className="xl:col-span-2">
          <SectionCard
            title="Cadastros por Período"
            description="Novos veículos cadastrados ao longo do tempo (últimos 100 cadastros carregados)."
            accent
          >
            <PeriodoPills valor={periodo} onChange={setPeriodo} />
            <div className="mt-3.5">
              {loading
                ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
                : <TimeSeriesPanel data={cadastrosSerie} color="#3C82FF" rotuloMedia="Média" emptyLabel="Sem cadastros no período." />}
            </div>
          </SectionCard>
        </div>

        {/* GRÁFICO 02 — VEÍCULOS POR CATEGORIA */}
        <SectionCard title="Veículos por Categoria" description="Composição da frota entre as categorias — o ranking lista todas, inclusive as criadas futuramente." accent="#A855F7">
          {loading
            ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
            : <CategoriaBreakdown data={categoriaSerie} unidade="veículos" listaCompleta formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "veículo" : "veículos"}`} emptyLabel="Nenhum veículo cadastrado." />}
        </SectionCard>
      </div>

      {/* GRÁFICO 03 — STATUS OPERACIONAL DA FROTA */}
      <SectionCard title="Status Operacional da Frota" description="Distribuição da frota por situação operacional." accent="#00C896">
        {loading
          ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
          : <CompositionChart data={statusSerie} unidade="veículos" legendaTile={(p) => `${p} da frota`} emptyLabel="Nenhum veículo cadastrado." />}
      </SectionCard>
    </div>
  );
};

export default VeiculosDashboard;
