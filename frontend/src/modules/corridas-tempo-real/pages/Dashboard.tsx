import React, { useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, Clock, MapPin, Navigation, Timer, XCircle } from "lucide-react";
import { estatisticasCorridas, listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { corridasAgendadasService } from "../../../services/corridas-mock.service";
import { CorridasTopNav, CorridasPageHeader, StatTile, SectionCard, STATUS_LABEL } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
// Mesmos modelos de gráfico e efeitos do Dashboard Corporativo.
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";
import { CompositionChart } from "../../../components/ui/composition-chart";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { useCarregamento } from "../../../hooks/useCarregamento";

const PERIODOS = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"] as const;
type Periodo = typeof PERIODOS[number];

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

// Cor de status da corrida (hex) — na ordem de STATUS_LABEL.
const STATUS_COR: Record<CorridaStatus, string> = {
  SOLICITADA: "#9CA3AF",
  AGUARDANDO_PAGAMENTO: "#9CA3AF",
  BUSCANDO_MOTORISTA: "#F59E0B",
  MOTORISTA_ACEITO: "#38BDF8",
  MOTORISTA_A_CAMINHO: "#38BDF8",
  MOTORISTA_CHEGOU: "#A855F7",
  EM_ANDAMENTO: "#0055FF",
  FINALIZADA: "#00C896",
  CANCELADA: "#EF4444",
};

function bucketize(datas: Date[], filtro: Periodo): { label: string; count: number }[] {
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

// Amostra usada APENAS em desenvolvimento (`npm run dev`) quando ainda não há
// corridas para agregar — permite visualizar os 3 gráficos no painel sem seed.
// Nunca entra em build de produção (`import.meta.env.DEV` é `false` lá).
const AMOSTRA_PERIODO_DEV: BarDatum[] = [
  { label: "seg", value: 182 }, { label: "ter", value: 214 }, { label: "qua", value: 240 },
  { label: "qui", value: 268 }, { label: "sex", value: 331 }, { label: "sáb", value: 297 }, { label: "dom", value: 205 },
];
const AMOSTRA_CATEGORIA_DEV: BarDatum[] = [
  { label: "Econômico", value: 1240 }, { label: "Executivo", value: 520 }, { label: "Moto", value: 410 },
  { label: "SUV", value: 180 }, { label: "Taxi", value: 95 }, { label: "Van", value: 32 },
];
const AMOSTRA_STATUS_DEV: BarDatum[] = [
  { label: "Solicitada", value: 40, color: "#9CA3AF" },
  { label: "Buscando Motorista", value: 28, color: "#F59E0B" },
  { label: "Motorista Aceito", value: 22, color: "#38BDF8" },
  { label: "Motorista a Caminho", value: 31, color: "#38BDF8" },
  { label: "Motorista no Local", value: 14, color: "#A855F7" },
  { label: "Em Viagem", value: 58, color: "#0055FF" },
  { label: "Finalizada", value: 1980, color: "#00C896" },
  { label: "Cancelada", value: 132, color: "#EF4444" },
];

const ACCENT = "#3C82FF";
/** Seletor de período — pílulas sempre numa única linha, com efeito em cores. */
const PeriodoPills: React.FC<{ valor: Periodo; onChange: (p: Periodo) => void }> = ({ valor, onChange }) => (
  <div
    className="-mx-0.5 flex flex-nowrap gap-1.5 overflow-x-auto rounded-xl border border-neutral-800/70 bg-neutral-950/50 p-1"
    style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}0f` }}
  >
    {PERIODOS.map((p) => {
      const on = valor === p;
      return (
        <button
          key={p}
          onClick={() => onChange(p)}
          aria-pressed={on}
          className="group relative shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all duration-200"
          style={
            on
              ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff, #0044dd)", color: "#fff", boxShadow: `0 0 16px ${ACCENT}66, inset 0 1px 0 #ffffff33` }
              : { borderColor: "#404040", background: "#1f1f1fcc", color: "#a3a3a3" }
          }
        >
          {!on && <span className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-200 group-hover:opacity-100" style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}66, 0 0 12px ${ACCENT}33` }} />}
          <span className="relative">{p}</span>
        </button>
      );
    })}
  </div>
);

const CorridasDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [amostra, setAmostra] = useState<Corrida[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [stats, setStats] = useState({ total: 0, emAndamento: 0, finalizadas: 0, canceladas: 0, receitaTotal: 0 });
  const [agendadasCount, setAgendadasCount] = useState(0);
  const [periodo, setPeriodo] = useState<Periodo>("7 Dias");

  const { loading } = useCarregamento(() => {
    return Promise.all([
      estatisticasCorridas(rede.tenantId),
      listarCorridas({ tenantId: rede.tenantId, limit: 100 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
      corridasAgendadasService.list(rede.tenantId),
    ])
      .then(([statsRes, corridasRes, veiculosRes, agendadas]) => {
        setStats(statsRes);
        setAmostra(corridasRes.data);
        setVeiculos(veiculosRes.data);
        setAgendadasCount(agendadas.filter((a) => a.status === "AGENDADA" || a.status === "CONFIRMADA").length);
      });
  }, [rede.tenantId]);

  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const corridasHoje = useMemo(() => amostra.filter((c) => new Date(c.createdAt).toDateString() === new Date().toDateString()).length, [amostra]);

  const tempoMedioAtendimento = useMemo(() => {
    const comAceite = amostra.filter((c) => c.aceitoAt);
    if (comAceite.length === 0) return 0;
    const total = comAceite.reduce((s, c) => s + (new Date(c.aceitoAt!).getTime() - new Date(c.createdAt).getTime()), 0);
    return Math.round(total / comAceite.length / 60000);
  }, [amostra]);

  const tempoMedioViagem = useMemo(() => {
    const finalizadas = amostra.filter((c) => c.duracaoMinutos != null);
    if (finalizadas.length === 0) return 0;
    return Math.round(finalizadas.reduce((s, c) => s + (c.duracaoMinutos ?? 0), 0) / finalizadas.length);
  }, [amostra]);

  const porCategoria = useMemo(() => {
    const agrupado: Record<VeiculoCategoria, number> = { ECONOMICO: 0, CONFORTO: 0, PREMIUM: 0, SUV: 0, VAN: 0, MOTO: 0 };
    amostra.forEach((c) => {
      const veiculo = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
      if (veiculo) agrupado[veiculo.categoria] += 1;
    });
    return agrupado;
  }, [amostra, veiculoPorId]);

  const porStatus = useMemo(() => {
    const agrupado = {} as Record<CorridaStatus, number>;
    (Object.keys(STATUS_LABEL) as CorridaStatus[]).forEach((s) => { agrupado[s] = 0; });
    amostra.forEach((c) => { agrupado[c.status] += 1; });
    return agrupado;
  }, [amostra]);

  const cadastrosSerie: BarDatum[] = useMemo(
    () => bucketize(amostra.map((c) => new Date(c.createdAt)), periodo).map((d) => ({ label: d.label, value: d.count })),
    [amostra, periodo],
  );

  const categoriaSerie: BarDatum[] = useMemo(
    () => (Object.keys(porCategoria) as VeiculoCategoria[]).map((cat) => ({ label: CATEGORIA_LABEL[cat], value: porCategoria[cat] })),
    [porCategoria],
  );

  const statusSerie: BarDatum[] = useMemo(
    () => (Object.keys(STATUS_LABEL) as CorridaStatus[]).map((s) => ({ label: STATUS_LABEL[s], value: porStatus[s], color: STATUS_COR[s] })),
    [porStatus],
  );

  // Fallback de desenvolvimento — POR GRÁFICO: cada um cai na amostra quando os
  // SEUS dados vêm zerados (ex.: há corridas, mas nenhuma vinculada a um veículo,
  // então "por categoria" fica vazio mesmo com corridas). Nunca em produção.
  const DEV = import.meta.env.DEV && !loading;
  const soma = (s: BarDatum[]) => s.reduce((a, d) => a + d.value, 0);
  const cadastrosView = DEV && soma(cadastrosSerie) === 0 ? AMOSTRA_PERIODO_DEV : cadastrosSerie;
  const categoriaView = DEV && soma(categoriaSerie) === 0 ? AMOSTRA_CATEGORIA_DEV : categoriaSerie;
  const statusView = DEV && soma(statusSerie) === 0 ? AMOSTRA_STATUS_DEV : statusSerie;
  useEffect(() => {
    // eslint-disable-next-line no-console
    if (DEV && (soma(categoriaSerie) === 0 || soma(statusSerie) === 0 || soma(cadastrosSerie) === 0)) {
      console.info("[corridas] Gráfico(s) sem dados reais — exibindo amostra de desenvolvimento.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [DEV, categoriaSerie, statusSerie, cadastrosSerie]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Corridas" subtitle="Central operacional de monitoramento da rede." />
      <CorridasTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Navigation size={16} />} label="Total de Corridas" value={loading ? "—" : stats.total} accent="#3C82FF" />
        <StatTile icon={<Calendar size={16} />} label="Corridas Hoje" value={loading ? "—" : corridasHoje} accent="#38BDF8" />
        <StatTile icon={<Clock size={16} />} label="Em Andamento" value={loading ? "—" : stats.emAndamento} accent="#F59E0B" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Finalizadas" value={loading ? "—" : stats.finalizadas} accent="#00C896" />
        <StatTile icon={<XCircle size={16} />} label="Canceladas" value={loading ? "—" : stats.canceladas} accent="#EF4444" helpKey="corridas.canceladas" />
        <StatTile icon={<Calendar size={16} />} label="Agendadas" value={loading ? "—" : agendadasCount} accent="#A855F7" />
        <StatTile icon={<Timer size={16} />} label="Tempo Médio de Atendimento" value={loading ? "—" : `${tempoMedioAtendimento} min`} accent="#FB923C" />
        <StatTile icon={<MapPin size={16} />} label="Tempo Médio de Viagem" value={loading ? "—" : `${tempoMedioViagem} min`} accent="#22D3EE" />
      </div>

      {/* GRÁFICO 01 — CORRIDAS POR PERÍODO (largura total) */}
      <SectionCard title="Corridas por Período" description="Volume de corridas ao longo do tempo (últimas 100 carregadas)." accent>
        <PeriodoPills valor={periodo} onChange={setPeriodo} />
        <div className="mt-3.5">
          {loading
            ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
            : <TimeSeriesPanel data={cadastrosView} color="#3C82FF" rotuloMedia="Média" emptyLabel="Sem corridas no período." />}
        </div>
      </SectionCard>

      {/* GRÁFICO 02 — CORRIDAS POR CATEGORIA (largura total, abaixo do card acima) */}
      <SectionCard title="Corridas por Categoria" description="Composição entre categorias — o ranking lista todas." accent="#A855F7">
        {loading
          ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
          : <CategoriaBreakdown data={categoriaView} unidade="corridas" listaCompleta formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "corrida" : "corridas"}`} emptyLabel="Sem corridas com categoria." />}
      </SectionCard>

      {/* GRÁFICO 03 — STATUS DAS CORRIDAS */}
      <SectionCard title="Status das Corridas" description="Distribuição da amostra pelo estágio do ciclo de vida." accent="#00C896">
        {loading
          ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
          : <CompositionChart data={statusView} unidade="corridas" legendaTile={(p) => `${p} da amostra`} emptyLabel="Sem corridas na amostra." />}
      </SectionCard>
    </div>
  );
};

export default CorridasDashboard;
