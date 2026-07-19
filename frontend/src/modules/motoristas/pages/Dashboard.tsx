import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bike, Car, CheckCircle2, Clock, ShieldAlert, ShieldX, Star, Users, WifiOff } from "lucide-react";
import { estatisticasMotoristas, listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { categoriasHabilitadasService, statusOnlineMock } from "../../../services/motoristas-mock.service";
import { MotoristasTopNav, MotoristasPageHeader, StatTile } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";

const PERIODOS = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"] as const;
type Periodo = typeof PERIODOS[number];

function bucketizeCadastros(datas: Date[], filtro: Periodo): { label: string; count: number }[] {
  const agora = new Date();

  if (filtro === "Hoje") {
    return Array.from({ length: 6 }).map((_, i) => {
      const inicio = i * 4;
      const fim = inicio + 4;
      const count = datas.filter((d) => d.toDateString() === agora.toDateString() && d.getHours() >= inicio && d.getHours() < fim).length;
      return { label: `${String(inicio).padStart(2, "0")}h`, count };
    });
  }

  if (filtro === "7 Dias" || filtro === "30 Dias") {
    const dias = filtro === "7 Dias" ? 7 : 30;
    return Array.from({ length: dias }).map((_, i) => {
      const dia = new Date(agora);
      dia.setDate(agora.getDate() - (dias - 1 - i));
      const count = datas.filter((d) => d.toDateString() === dia.toDateString()).length;
      return { label: dia.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), count };
    });
  }

  if (filtro === "90 Dias") {
    return Array.from({ length: 13 }).map((_, i) => {
      const fimSemana = new Date(agora);
      fimSemana.setDate(agora.getDate() - (12 - i) * 7);
      const inicioSemana = new Date(fimSemana);
      inicioSemana.setDate(fimSemana.getDate() - 6);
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
            <div
              className="w-full rounded-t-sm bg-[#0055FF] transition-all"
              style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 3 : 0 }}
              title={`${d.label}: ${d.count}`}
            />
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

const MotoristasDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;

  const [amostra, setAmostra] = useState<Motorista[]>([]);
  const [bloqueados, setBloqueados] = useState(0);
  const [emAnalise, setEmAnalise] = useState(0);
  const [stats, setStats] = useState({ total: 0, ativos: 0, pendentes: 0, suspensos: 0 });
  const [categoriasCount, setCategoriasCount] = useState({ moto: 0, economico: 0, executivo: 0, suv: 0, taxi: 0 });
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("7 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      estatisticasMotoristas(tenantId),
      listarMotoristas({ tenantId, limit: 100 }),
      listarMotoristas({ tenantId, status: "BLOQUEADO", limit: 1 }),
      listarMotoristas({ tenantId, status: "EM_ANALISE", limit: 1 }),
      categoriasHabilitadasService.list(),
    ])
      .then(([statsRes, listaRes, bloqueadosRes, emAnaliseRes, categorias]) => {
        setStats(statsRes);
        setAmostra(listaRes.data);
        setBloqueados(bloqueadosRes.meta.total);
        setEmAnalise(emAnaliseRes.meta.total);
        setCategoriasCount({
          moto: categorias.filter((c) => c.moto).length,
          economico: categorias.filter((c) => c.economico).length,
          executivo: categorias.filter((c) => c.executivo).length,
          suv: categorias.filter((c) => c.suv).length,
          taxi: categorias.filter((c) => c.taxi).length,
        });
      })
      .finally(() => setLoading(false));
  }, [tenantId]);

  const statusOperacional = useMemo(() => {
    const online = amostra.filter((m) => statusOnlineMock(m.id) === "ONLINE").length;
    const emCorrida = amostra.filter((m) => statusOnlineMock(m.id) === "EM_CORRIDA").length;
    const offline = amostra.length - online - emCorrida;
    return { online, offline, emCorrida };
  }, [amostra]);

  const avaliacaoMedia = useMemo(() => {
    const avaliados = amostra.filter((m) => m.rating > 0);
    if (avaliados.length === 0) return 0;
    return avaliados.reduce((s, m) => s + m.rating, 0) / avaliados.length;
  }, [amostra]);

  const documentosVencendo = useMemo(() => {
    const limite = new Date();
    limite.setDate(limite.getDate() + 30);
    return amostra.filter((m) => m.cnhExpiry && new Date(m.cnhExpiry) <= limite && new Date(m.cnhExpiry) >= new Date()).length;
  }, [amostra]);

  const cadastrosBucket = useMemo(
    () => bucketizeCadastros(amostra.map((m) => new Date(m.createdAt)), periodo),
    [amostra, periodo]
  );

  const maxCategoria = Math.max(1, ...Object.values(categoriasCount));

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Motoristas" subtitle="Central corporativa de gestão de motoristas da rede." />
      <MotoristasTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Users size={16} />} label="Total de Motoristas" value={loading ? "—" : stats.total} accent="text-[#0055FF]" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Motoristas Ativos" value={loading ? "—" : stats.ativos} accent="text-emerald-400" />
        <StatTile icon={<Car size={16} />} label="Online" value={loading ? "—" : statusOperacional.online} accent="text-sky-400" />
        <StatTile icon={<WifiOff size={16} />} label="Offline" value={loading ? "—" : statusOperacional.offline} accent="text-neutral-400" />
        <StatTile icon={<Clock size={16} />} label="Pendentes de Aprovação" value={loading ? "—" : stats.pendentes + emAnalise} accent="text-amber-400" />
        <StatTile icon={<ShieldX size={16} />} label="Bloqueados" value={loading ? "—" : bloqueados} accent="text-red-400" />
        <StatTile icon={<ShieldAlert size={16} />} label="Suspensos" value={loading ? "—" : stats.suspensos} accent="text-amber-400" />
        <StatTile icon={<AlertTriangle size={16} />} label="Documentos Vencendo" value={loading ? "—" : documentosVencendo} accent="text-orange-400" />
        <StatTile icon={<Star size={16} />} label="Avaliação Média" value={loading ? "—" : avaliacaoMedia.toFixed(1)} accent="text-yellow-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* GRÁFICO 01 — CADASTROS POR PERÍODO */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-200">Cadastros por Período</h2>
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto">
              {PERIODOS.map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriodo(p)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${periodo === p ? "bg-[#0055FF] text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <BarChart dados={cadastrosBucket} />
          </div>
          <p className="mt-2 text-[10px] text-neutral-600">Baseado nos últimos 100 cadastros carregados.</p>
        </div>

        {/* GRÁFICO 02 — MOTORISTAS POR CATEGORIA */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-sm font-semibold text-neutral-200 flex items-center gap-1.5"><Bike size={14} /> Motoristas por Categoria</h2>
          <div className="mt-4 space-y-3">
            <HorizontalBar label="Moto" value={categoriasCount.moto} max={maxCategoria} color="#0055FF" />
            <HorizontalBar label="Econômico" value={categoriasCount.economico} max={maxCategoria} color="#00C896" />
            <HorizontalBar label="Executivo" value={categoriasCount.executivo} max={maxCategoria} color="#F59E0B" />
            <HorizontalBar label="SUV" value={categoriasCount.suv} max={maxCategoria} color="#A855F7" />
            <HorizontalBar label="Táxi" value={categoriasCount.taxi} max={maxCategoria} color="#EC4899" />
          </div>
        </div>
      </div>

      {/* GRÁFICO 03 — STATUS OPERACIONAL */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-200">Status Operacional</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-5">
          <HorizontalBar label="Online" value={statusOperacional.online} max={Math.max(1, amostra.length)} color="#0055FF" />
          <HorizontalBar label="Offline" value={statusOperacional.offline} max={Math.max(1, amostra.length)} color="#6B7280" />
          <HorizontalBar label="Em Corrida" value={statusOperacional.emCorrida} max={Math.max(1, amostra.length)} color="#00C896" />
          <HorizontalBar label="Bloqueado" value={bloqueados} max={Math.max(1, amostra.length)} color="#EF4444" />
          <HorizontalBar label="Suspenso" value={stats.suspensos} max={Math.max(1, amostra.length)} color="#F59E0B" />
        </div>
      </div>
    </div>
  );
};

export default MotoristasDashboard;
