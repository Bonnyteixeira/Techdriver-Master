import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bike, Car, CheckCircle2, Clock, ShieldAlert, ShieldX, Star, Users, WifiOff } from "lucide-react";
import { estatisticasMotoristas, listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { listarPosicoesMotoristas, DriverPosition } from "../../../services/tracking.service";
import { listarCorridas, CorridaStatus } from "../../../services/corridas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import { listarVeiculos } from "../../../services/veiculos.service";
import { MotoristasTopNav, MotoristasPageHeader, StatTile } from "../components/shared";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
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

/**
 * Métrica de status operacional — cartão compacto com valor em destaque e uma
 * mini-barra de proporção (em degradê, com leve glow na cor do status). Substitui
 * a barra horizontal simples por algo mais moderno e legível num painel executivo.
 */
const StatusMetric: React.FC<{ label: string; value: number; max: number; color: string }> = ({ label, value, max, color }) => {
  const pct = max > 0 ? (value / max) * 100 : 0;
  const [on, setOn] = useState(false);
  return (
    <div
      onPointerEnter={() => setOn(true)}
      onPointerLeave={() => setOn(false)}
      className="group/sm relative overflow-hidden rounded-xl border p-3 transition-all duration-300"
      style={{
        borderColor: on ? color : `${color}33`,
        background: `linear-gradient(160deg, ${color}14, ${color}05 55%, transparent)`,
        boxShadow: on ? `0 0 20px ${color}33, inset 0 0 0 1px ${color}22` : undefined,
      }}
    >
      {/* fio de cor no topo */}
      <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
      {/* brilho difuso no canto */}
      <span
        className="pointer-events-none absolute -right-6 -top-8 h-16 w-16 rounded-full blur-2xl transition-opacity duration-300"
        style={{ background: color, opacity: on ? 0.35 : 0.16 }}
      />
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] uppercase tracking-[0.08em]" style={{ color: on ? color : "#a3a3a3" }}>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }} />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 text-[10px] font-semibold tabular-nums" style={{ color: `${color}` }}>{pct.toFixed(0)}%</span>
      </div>
      <p className="relative mt-1.5 text-xl font-bold leading-none tabular-nums text-white">{value}</p>
      <div className="relative mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{ width: `${Math.max(value > 0 ? 4 : 0, pct)}%`, background: `linear-gradient(90deg, ${color}88, ${color})`, boxShadow: `0 0 10px ${color}88` }}
        />
      </div>
    </div>
  );
};

/**
 * Distribuição de motoristas por categoria — gráfico em rosca (SVG puro; o
 * projeto não usa lib de gráficos) com a lista de categorias logo abaixo.
 * Mostra SEMPRE todas as categorias cadastradas para o tenant, ordenadas por
 * quantidade. O ângulo do arco e o percentual são sobre o total da rede.
 * Efeito de cor: cada arco tem a cor da categoria; passar o mouse (no anel ou
 * na lista) realça o segmento com glow e escurece os demais.
 */
const CategoriaDonut: React.FC<{ data: { label: string; value: number; color: string }[] }> = ({ data }) => {
  const [ativo, setAtivo] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);

  const SIZE = 140;
  const STROKE = 18;
  const R = (SIZE - STROKE) / 2;
  const C = 2 * Math.PI * R;
  const nSegs = data.filter((d) => d.value > 0).length;
  const GAP = nSegs > 1 ? 4 : 0;

  const itens = useMemo(
    () => [...data].sort((a, b) => b.value - a.value).map((d) => ({ ...d, pct: total > 0 ? (d.value / total) * 100 : 0 })),
    [data, total],
  );

  const segmentos = useMemo(() => {
    if (total === 0) return [];
    let acc = 0;
    return itens
      .filter((d) => d.value > 0)
      .map((d) => {
        const frac = d.value / total;
        const seg = { label: d.label, color: d.color, dash: Math.max(0, frac * C - GAP), rot: (acc / total) * 360 };
        acc += d.value;
        return seg;
      });
  }, [itens, total, C, GAP]);

  const valorAtivo = ativo ? (itens.find((d) => d.label === ativo)?.value ?? 0) : null;

  return (
    <div className="flex flex-col items-center gap-4" onPointerLeave={() => setAtivo(null)}>
      {/* gráfico em círculo */}
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="overflow-visible">
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="#ffffff" strokeOpacity={0.06} strokeWidth={STROKE} />
            {segmentos.map((s) => {
              const dim = ativo != null && ativo !== s.label;
              return (
                <circle
                  key={s.label}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={ativo === s.label ? STROKE + 5 : STROKE}
                  strokeDasharray={`${s.dash} ${C - s.dash}`}
                  strokeDashoffset={-((s.rot / 360) * C)}
                  className="cursor-pointer transition-all duration-300"
                  style={{ opacity: dim ? 0.25 : 1, filter: ativo === s.label ? `drop-shadow(0 0 6px ${s.color})` : undefined }}
                  onPointerEnter={() => setAtivo(s.label)}
                />
              );
            })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {ativo ? (
            <>
              <span className="text-xl font-bold leading-none text-white">{valorAtivo}</span>
              <span className="mt-1 max-w-full truncate text-[10px] uppercase tracking-[0.08em] text-neutral-400">{ativo}</span>
            </>
          ) : (
            <>
              <span className="text-xl font-bold leading-none text-white">{total}</span>
              <span className="mt-1 text-[10px] uppercase tracking-[0.08em] text-neutral-500">{total === 1 ? "motorista" : "motoristas"}</span>
            </>
          )}
        </div>
      </div>

      {/* categorias abaixo */}
      <ul className="flex w-full flex-col gap-1">
        {itens.map((d) => {
          const dim = ativo != null && ativo !== d.label;
          const on = ativo === d.label;
          const zerado = d.value === 0;
          return (
            <li
              key={d.label}
              onPointerEnter={() => setAtivo(d.label)}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
              style={{ opacity: dim ? 0.4 : 1 }}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: zerado ? "transparent" : d.color,
                  border: zerado ? `1.5px solid ${d.color}66` : undefined,
                  boxShadow: on && !zerado ? `0 0 8px ${d.color}` : undefined,
                }}
              />
              <span className={`min-w-0 flex-1 truncate text-xs ${zerado ? "text-neutral-500" : "text-neutral-300"}`}>{d.label}</span>
              <span className={`shrink-0 text-xs font-semibold tabular-nums ${zerado ? "text-neutral-600" : "text-white"}`}>{d.value}</span>
              <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-neutral-500">{d.pct.toFixed(0)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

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
      serviceCategoriesService.list(tenantId, false), // activeOnly=false → toda categoria cadastrada aparece na aba, não só as ativas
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

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Motoristas" subtitle="Central corporativa de gestão de motoristas da rede." />
      <MotoristasTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Users size={16} />} label="Total de Motoristas" value={loading ? "—" : stats.total} accent="#0055FF" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Motoristas Ativos" value={loading ? "—" : stats.ativos} accent="#34D399" />
        <StatTile icon={<Car size={16} />} label="Online" value={loading ? "—" : statusOperacional.online} accent="#38BDF8" />
        <StatTile icon={<WifiOff size={16} />} label="Offline" value={loading ? "—" : statusOperacional.offline} accent="#9CA3AF" />
        <StatTile icon={<Clock size={16} />} label="Pendentes de Aprovação" value={loading ? "—" : stats.pendentes + emAnalise} accent="#FBBF24" />
        <StatTile icon={<ShieldX size={16} />} label="Bloqueados" value={loading ? "—" : bloqueados} accent="#F87171" />
        <StatTile icon={<ShieldAlert size={16} />} label="Suspensos" value={loading ? "—" : stats.suspensos} accent="#FBBF24" />
        <StatTile icon={<AlertTriangle size={16} />} label="Documentos Vencendo" value={loading ? "—" : documentosVencendo} accent="#FB923C" />
        <StatTile icon={<Star size={16} />} label="Avaliação Média" value={loading ? "—" : avaliacaoMedia.toFixed(1)} accent="#FACC15" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* GRÁFICO 01 — CADASTROS POR PERÍODO */}
        <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-4 transition-colors duration-300 hover:border-neutral-700 xl:col-span-2">
          {/* faixa de cor no topo — mesma linguagem visual do card de categorias */}
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: `linear-gradient(90deg, transparent, ${CATEGORIA_CORES[0]}, ${CATEGORIA_CORES[5]}, ${CATEGORIA_CORES[0]}, transparent)` }}
          />
          <span
            className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40"
            style={{ background: CATEGORIA_CORES[0] }}
          />
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200"><Clock size={14} className="text-[#0055FF]" /> Cadastros por Período</h2>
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
          <div className="relative mt-4">
            <TimeSeriesPanel
              data={cadastrosBucket.map((d) => ({ label: d.label, value: d.count }))}
              color="#0055FF"
              formatValue={(v) => Math.round(v).toLocaleString("pt-BR")}
              rotuloMedia="Média"
              altura={200}
              emptyLabel="Nenhum cadastro no período selecionado."
            />
          </div>
          <p className="relative mt-2 text-[10px] text-neutral-600">Baseado nos últimos 100 cadastros carregados.</p>
        </div>

        {/* GRÁFICO 02 — MOTORISTAS POR CATEGORIA (categorias reais, criadas
            pela própria franquia em Categorias — nunca uma lista fixa; a aba
            reflete automaticamente toda categoria cadastrada para o tenant) */}
        <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-4 transition-colors duration-300 hover:border-neutral-700">
          {/* faixa de cor no topo — colhe a paleta das categorias */}
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: `linear-gradient(90deg, transparent, ${CATEGORIA_CORES[0]}, ${CATEGORIA_CORES[2]}, ${CATEGORIA_CORES[3]}, transparent)` }}
          />
          <span
            className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40"
            style={{ background: CATEGORIA_CORES[3] }}
          />
          <h2 className="relative flex items-center gap-1.5 text-sm font-semibold text-neutral-200"><Bike size={14} className="text-[#0055FF]" /> Motoristas por Categoria</h2>
          <div className="relative mt-4">
            {loading ? (
              <p className="text-xs text-neutral-500">Carregando...</p>
            ) : categorias.length === 0 ? (
              <p className="text-xs text-neutral-500">Nenhuma categoria de corrida cadastrada ainda para esta operação.</p>
            ) : (
              <CategoriaDonut
                data={categorias.map((c, i) => ({
                  label: c.name,
                  value: categoriasCount[c.id] ?? 0,
                  color: CATEGORIA_CORES[i % CATEGORIA_CORES.length],
                }))}
              />
            )}
          </div>
        </div>
      </div>

      {/* GRÁFICO 03 — STATUS OPERACIONAL */}
      <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-4 transition-colors duration-300 hover:border-neutral-700">
        {/* faixa de cor no topo — mesma linguagem visual dos demais cards */}
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, #0055FF, #00C896, #F59E0B, transparent)` }}
        />
        <span
          className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40"
          style={{ background: "#00C896" }}
        />
        <div className="relative flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200"><Car size={14} className="text-[#00C896]" /> Status Operacional</h2>
          <span className="text-[10px] text-neutral-500">amostra de {amostra.length} {amostra.length === 1 ? "motorista" : "motoristas"}</span>
        </div>
        <div className="relative mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <StatusMetric label="Online" value={statusOperacional.online} max={Math.max(1, amostra.length)} color="#0055FF" />
          <StatusMetric label="Offline" value={statusOperacional.offline} max={Math.max(1, amostra.length)} color="#6B7280" />
          <StatusMetric label="Em Corrida" value={statusOperacional.emCorrida} max={Math.max(1, amostra.length)} color="#00C896" />
          <StatusMetric label="Bloqueado" value={bloqueados} max={Math.max(1, amostra.length)} color="#EF4444" />
          <StatusMetric label="Suspenso" value={stats.suspensos} max={Math.max(1, amostra.length)} color="#F59E0B" />
        </div>
      </div>
    </div>
  );
};

export default MotoristasDashboard;
