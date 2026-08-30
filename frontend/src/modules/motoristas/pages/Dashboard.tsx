import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bike, Car, CheckCircle2, Clock, ShieldAlert, ShieldX, Star, Users, WifiOff } from "lucide-react";
import { estatisticasMotoristas, listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { listarPosicoesMotoristas, DriverPosition } from "../../../services/tracking.service";
import { listarCorridas, CorridaStatus } from "../../../services/corridas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import { listarVeiculos } from "../../../services/veiculos.service";
import { MotoristasTopNav, MotoristasPageHeader, StatTile } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";

const ATIVAS_COM_MOTORISTA: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

// Paleta cíclica pro gráfico "Motoristas por Categoria" — as categorias são
// dinâmicas (cada franquia cria as suas, ver backend/src/service-categories),
// então não há como mapear cor fixa por nome de categoria como antes.
const CATEGORIA_CORES = ["#0055FF", "#00C896", "#F59E0B", "#A855F7", "#EC4899", "#22D3EE", "#F97316", "#84CC16"];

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
  const [posicoes, setPosicoes] = useState<DriverPosition[]>([]);
  const [corridasAtivas, setCorridasAtivas] = useState<{ motoristaId: string | null; status: CorridaStatus }[]>([]);
  const [bloqueados, setBloqueados] = useState(0);
  const [emAnalise, setEmAnalise] = useState(0);
  const [stats, setStats] = useState({ total: 0, ativos: 0, pendentes: 0, suspensos: 0 });
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [categoriasCount, setCategoriasCount] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("7 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      estatisticasMotoristas(tenantId),
      listarMotoristas({ tenantId, limit: 100 }),
      listarMotoristas({ tenantId, status: "BLOQUEADO", limit: 1 }),
      listarMotoristas({ tenantId, status: "EM_ANALISE", limit: 1 }),
      serviceCategoriesService.list(tenantId, true),
      listarVeiculos({ tenantId, limit: 300 }),
      listarPosicoesMotoristas(tenantId),
      listarCorridas({ tenantId, limit: 300 }),
    ])
      .then(([statsRes, listaRes, bloqueadosRes, emAnaliseRes, categoriasRes, veiculosRes, posicoesRes, corridasRes]) => {
        setStats(statsRes);
        setAmostra(listaRes.data);
        setPosicoes(posicoesRes);
        setCorridasAtivas(corridasRes.data.filter((c) => ATIVAS_COM_MOTORISTA.includes(c.status)));
        setBloqueados(bloqueadosRes.meta.total);
        setEmAnalise(emAnaliseRes.meta.total);
        setCategorias(categoriasRes);
        // As categorias são cadastradas por cada franquia (não existe categoria
        // fixa) — a contagem vem de veículos com motorista vinculado cujo
        // serviceCategoryId real bate com a categoria, nunca de um enum fixo.
        const contagem: Record<string, number> = {};
        categoriasRes.forEach((c) => { contagem[c.id] = 0; });
        veiculosRes.data.forEach((v) => {
          if (v.motoristaId && v.serviceCategoryId && contagem[v.serviceCategoryId] !== undefined) {
            contagem[v.serviceCategoryId] += 1;
          }
        });
        setCategoriasCount(contagem);
      })
      .finally(() => setLoading(false));
  }, [tenantId]);

  const statusOperacional = useMemo(() => {
    const posicaoPorMotoristaId = new Map(posicoes.map((p) => [p.driverId, p]));
    const motoristaComCorridaAtiva = new Set(corridasAtivas.filter((c) => c.motoristaId).map((c) => c.motoristaId as string));
    let online = 0, emCorrida = 0, offline = 0;
    amostra.forEach((m) => {
      const pos = posicaoPorMotoristaId.get(m.id);
      if (!pos || pos.onlineSinceMinutes === null) { offline += 1; return; }
      if (motoristaComCorridaAtiva.has(m.id)) emCorrida += 1; else online += 1;
    });
    return { online, offline, emCorrida };
  }, [amostra, posicoes, corridasAtivas]);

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

        {/* GRÁFICO 02 — MOTORISTAS POR CATEGORIA (categorias reais, criadas
            pela própria franquia em Categorias — nunca uma lista fixa) */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-sm font-semibold text-neutral-200 flex items-center gap-1.5"><Bike size={14} /> Motoristas por Categoria</h2>
          <div className="mt-4 space-y-3">
            {loading ? (
              <p className="text-xs text-neutral-500">Carregando...</p>
            ) : categorias.length === 0 ? (
              <p className="text-xs text-neutral-500">Nenhuma categoria de corrida cadastrada ainda para esta operação.</p>
            ) : (
              categorias.map((c, i) => (
                <HorizontalBar
                  key={c.id}
                  label={c.name}
                  value={categoriasCount[c.id] ?? 0}
                  max={maxCategoria}
                  color={CATEGORIA_CORES[i % CATEGORIA_CORES.length]}
                />
              ))
            )}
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
