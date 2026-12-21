import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, CheckCircle2, ChevronRight, Plus, Settings2, CalendarRange, Car, Medal, Minus, Percent, Receipt, Sparkles, TrendingUp, Users,
  type LucideIcon,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import CardGlow from "../../../components/ui/card-glow";
import DonutBreakdown from "../../../components/ui/donut-breakdown";
import { RankBarChart, TimeSeriesPanel, TrendAreaChart } from "../../dashboard-corporativo/components/TrendChart";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { carregarDashboard, brl, mensagemErro, type DashboardServicos } from "../../../services/servicos-personalizados.service";
import ServicosTopNav from "../components/ServicosTopNav";
import IconeServico from "../components/IconeServico";

/* ─── Período ────────────────────────────────────────────────────────────── */

/** Data local (fuso do navegador) em AAAA-MM-DD. */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

const ATALHOS: Array<{ id: string; rotulo: string; periodo: () => { de: string; ate: string } }> = [
  { id: "hoje", rotulo: "Hoje", periodo: () => ({ de: iso(new Date()), ate: iso(new Date()) }) },
  { id: "7d", rotulo: "7 dias", periodo: () => ({ de: diasAtras(6), ate: iso(new Date()) }) },
  { id: "30d", rotulo: "30 dias", periodo: () => ({ de: diasAtras(29), ate: iso(new Date()) }) },
  { id: "mes", rotulo: "Este mês", periodo: () => { const d = new Date(); return { de: iso(new Date(d.getFullYear(), d.getMonth(), 1)), ate: iso(d) }; } },
  { id: "90d", rotulo: "90 dias", periodo: () => ({ de: diasAtras(89), ate: iso(new Date()) }) },
  { id: "12m", rotulo: "12 meses", periodo: () => ({ de: diasAtras(364), ate: iso(new Date()) }) },
];

const dataBR = (v: string) => v.split("-").reverse().join("/");
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function rotuloIntervalo(inicio: string, g: DashboardServicos["granularidade"]): string {
  const [y, m, d] = inicio.split("-");
  if (g === "mes") return `${MESES[Number(m) - 1]}/${y.slice(2)}`;
  return g === "semana" ? `sem. ${d}/${m}` : `${d}/${m}`;
}
const ROTULO_GRAN = { dia: "por dia", semana: "por semana", mes: "por mês" } as const;

/* ─── Peças visuais ──────────────────────────────────────────────────────── */

const Variacao: React.FC<{ valor: number | null }> = ({ valor }) => {
  if (valor === null) return <span className="text-[11px] text-neutral-500">sem base anterior</span>;
  const Icone = valor > 0 ? ArrowUpRight : valor < 0 ? ArrowDownRight : Minus;
  const cor = valor > 0 ? "text-emerald-300 bg-emerald-500/10" : valor < 0 ? "text-red-300 bg-red-500/10" : "text-neutral-400 bg-neutral-500/10";
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${cor}`} title="Comparado ao período anterior de mesmo tamanho">
      <Icone size={12} /> {valor > 0 ? "+" : ""}{valor.toLocaleString("pt-BR")}%
    </span>
  );
};

const Kpi: React.FC<{ icone: LucideIcon; cor: string; rotulo: string; valor: string; rodape: React.ReactNode }> = ({ icone: Icone, cor, rotulo, valor, rodape }) => (
  <div className="group relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4 transition duration-300 hover:-translate-y-0.5 hover:border-neutral-700">
    <CardGlow accent={cor} />
    <div className="relative">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-neutral-400">{rotulo}</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ backgroundColor: `${cor}1f`, color: cor }}><Icone size={16} /></span>
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{valor}</p>
      <div className="mt-1.5 flex min-h-[20px] items-center gap-2 text-[11px] text-neutral-500">{rodape}</div>
    </div>
  </div>
);

const Secao: React.FC<{ titulo: string; subtitulo?: string; acento?: string; children: React.ReactNode; className?: string }> = ({ titulo, subtitulo, acento = "#3C82FF", children, className = "" }) => (
  <section className={`relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5 ${className}`}>
    <CardGlow accent={acento} />
    <div className="relative">
      <h2 className="text-sm font-semibold">{titulo}</h2>
      {subtitulo && <p className="mt-0.5 text-xs text-neutral-500">{subtitulo}</p>}
      <div className="mt-4">{children}</div>
    </div>
  </section>
);

const CORES_MEDALHA = ["#F5C451", "#C0C7D2", "#D08A4E"];

/* ─── Tela ───────────────────────────────────────────────────────────────── */

const DashboardServicosPersonalizados: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId || undefined;
  const [atalho, setAtalho] = useState<string | null>("30d");
  const [periodo, setPeriodo] = useState(() => ATALHOS[2].periodo());
  const [dados, setDados] = useState<DashboardServicos | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const { loading } = useCarregamento(async (ativo) => {
    setErro(null);
    try {
      const d = await carregarDashboard({ tenantId, de: periodo.de, ate: periodo.ate });
      if (ativo()) setDados(d);
    } catch (e) {
      if (ativo()) setErro(mensagemErro(e, "Não foi possível carregar o dashboard."));
    }
  }, [tenantId, periodo.de, periodo.ate]);

  const escolherAtalho = (id: string) => {
    const a = ATALHOS.find((x) => x.id === id);
    if (!a) return;
    setAtalho(id);
    setPeriodo(a.periodo());
  };
  const mudarData = (campo: "de" | "ate", valor: string) => {
    if (!valor) return;
    setAtalho(null);
    setPeriodo((p) => {
      const novo = { ...p, [campo]: valor };
      // Mantém o intervalo coerente: início nunca depois do fim.
      if (novo.de > novo.ate) return campo === "de" ? { de: valor, ate: valor } : { de: valor, ate: valor };
      return novo;
    });
  };

  const serieReceita = useMemo(
    () => (dados?.serie ?? []).map((s) => ({ label: rotuloIntervalo(s.inicio, dados!.granularidade), value: s.receita })),
    [dados],
  );
  const maisUtilizados = useMemo(
    () => (dados?.porServico ?? []).filter((s) => s.usos > 0).map((s) => ({
      label: dados?.visao === "REDE" && !tenantId ? `${s.nome} · ${s.franquia}` : s.nome, value: s.usos, color: s.cor,
    })),
    [dados, tenantId],
  );
  const top6 = useMemo(() => {
    if (!dados) return [];
    // porServico já vem ordenado por vendas (e receita no desempate).
    return dados.porServico.filter((s) => s.usos > 0).slice(0, 6).map((s) => ({
      servico: s,
      // Acumulada: o cartão mostra o último ponto, que assim é o total do serviço no período.
      data: dados.serie.reduce<Array<{ label: string; value: number }>>((acc, p) => {
        const anterior = acc.length ? acc[acc.length - 1].value : 0;
        acc.push({ label: rotuloIntervalo(p.inicio, dados.granularidade), value: Math.round((anterior + (p.porServico[s.id] ?? 0)) * 100) / 100 });
        return acc;
      }, []),
    }));
  }, [dados]);
  const divisaoReceita = useMemo(() => (dados ? [
    { label: "Motoristas", value: dados.receitaMotoristas, color: "#199e70" },
    { label: dados.visao === "REDE" && !tenantId ? "Franquias" : "Franquia", value: dados.receitaFranquia, color: "#3987e5" },
  ] : []), [dados, tenantId]);

  const catalogo = useMemo(() => {
    const lista = (dados?.porServico ?? [])
      .filter((x) => x.status !== "ARQUIVADO")
      // Ativos primeiro; dentro deles, os sem motorista no topo (pedem ação).
      .sort((a, b) => Number(b.status === "ATIVO") - Number(a.status === "ATIVO") || a.motoristas - b.motoristas || a.nome.localeCompare(b.nome));
    const ativos = lista.filter((x) => x.status === "ATIVO");
    return {
      lista,
      total: lista.length,
      ativos: ativos.length,
      pausados: lista.length - ativos.length,
      semMotorista: ativos.filter((x) => x.motoristas === 0).length,
      precoMedio: lista.length ? lista.reduce((acc, x) => acc + x.valor, 0) / lista.length : 0,
    };
  }, [dados]);
  const atencao = useMemo(() => {
    const rotulo = (x: DashboardServicos["porServico"][number]) => (dados?.visao === "REDE" && !tenantId ? `${x.nome} (${x.franquia})` : x.nome);
    const ativos = (dados?.porServico ?? []).filter((x) => x.status === "ATIVO");
    return [
      ...ativos.filter((x) => x.motoristas === 0).map((x) => ({
        chave: `sem-mot-${x.id}`, titulo: rotulo(x), texto: "está no app, mas nenhum motorista ativou: o passageiro pede e não é atendido.",
      })),
      ...ativos.filter((x) => x.motoristas > 0 && x.usos === 0).map((x) => ({
        chave: `sem-venda-${x.id}`, titulo: rotulo(x), texto: "não teve nenhuma venda no período. Vale divulgar ou rever o preço.",
      })),
      ...(dados && dados.motoristasAtivos > 0 && dados.adesaoMotoristas < 30 && ativos.length > 0 ? [{
        chave: "adesao", titulo: "Adesão baixa:", texto: `só ${dados.adesaoMotoristas.toLocaleString("pt-BR")}% dos motoristas ativos oferecem algum serviço.`,
      }] : []),
    ];
  }, [dados, tenantId]);

  const semDados = !!dados && dados.receita === 0 && dados.corridasComServico === 0;
  const visaoRede = dados?.visao === "REDE";

  return (
    <div className="space-y-6 p-6 text-white">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl space-y-1">
          <h1 className="text-2xl font-bold">Serviços Personalizados</h1>
          <p className="text-sm text-neutral-400">
            {visaoRede
              ? "Centro de operação da rede: receita, evolução, serviços mais utilizados e ranking das franquias."
              : "Centro de operação da franquia: receita, evolução, serviços mais utilizados e adesão dos motoristas."}
          </p>
        </div>
        <button onClick={() => navigate("/servicos-personalizados/servicos")}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
          <Settings2 size={16} /> Gerenciar serviços
        </button>
      </div>

      <ServicosTopNav />
      <RedeVisaoBar />

      {/* Filtro de período */}
      <div className="flex flex-col gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {ATALHOS.map((a) => (
            <button key={a.id} onClick={() => escolherAtalho(a.id)} aria-pressed={atalho === a.id}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${atalho === a.id ? "bg-[#0055FF] text-white shadow-[0_0_10px_#3C82FF88]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
              {a.rotulo}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
          <CalendarRange size={15} className="text-neutral-500" />
          <label className="flex items-center gap-1.5">De
            <input type="date" value={periodo.de} max={periodo.ate} onChange={(e) => mudarData("de", e.target.value)}
              className="rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white [color-scheme:dark]" />
          </label>
          <label className="flex items-center gap-1.5">até
            <input type="date" value={periodo.ate} min={periodo.de} max={iso(new Date())} onChange={(e) => mudarData("ate", e.target.value)}
              className="rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white [color-scheme:dark]" />
          </label>
        </div>
      </div>

      {erro && <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">{erro}</div>}

      {!dados && loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl border border-neutral-800 bg-neutral-900/50" />)}
        </div>
      ) : dados && (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <p className="text-xs text-neutral-500">
            Período: <span className="text-neutral-300">{dataBR(dados.de)} a {dataBR(dados.ate)}</span> · evolução {ROTULO_GRAN[dados.granularidade]}
          </p>

          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icone={TrendingUp} cor="#22C55E" rotulo="Receita com serviços" valor={brl(dados.receita)} rodape={<Variacao valor={dados.variacaoReceita} />} />
            <Kpi icone={Car} cor="#3C82FF" rotulo="Corridas com serviço" valor={dados.corridasComServico.toLocaleString("pt-BR")} rodape={<Variacao valor={dados.variacaoCorridas} />} />
            <Kpi icone={Receipt} cor="#A855F7" rotulo="Ticket médio extra" valor={brl(dados.ticketMedio)}
              rodape={<span>{dados.servicosVendidos.toLocaleString("pt-BR")} serviços vendidos</span>} />
            <Kpi icone={Percent} cor="#F59E0B" rotulo="Corridas com serviço" valor={`${dados.percentualCorridas.toLocaleString("pt-BR")}%`}
              rodape={<span>de {dados.corridasFinalizadas.toLocaleString("pt-BR")} corridas finalizadas</span>} />
            <Kpi icone={Users} cor="#06B6D4" rotulo="Adesão de motoristas" valor={`${dados.adesaoMotoristas.toLocaleString("pt-BR")}%`}
              rodape={<span>{dados.motoristasComServico} de {dados.motoristasAtivos} motoristas ativos</span>} />
          </div>

          {/* Os 6 mais vendidos */}
          {top6.length > 0 && (
            <Secao titulo="Os 6 serviços mais vendidos" subtitulo="Vendas, receita, participação e evolução acumulada de cada um no período" acento="#F5C451">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {top6.map(({ servico: x, data }, i) => {
                  const part = dados.receita > 0 ? (x.receita / dados.receita) * 100 : 0;
                  const medalha = CORES_MEDALHA[i];
                  return (
                    <article key={x.id} className="group relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950/60 px-4 pb-2 pt-3.5 transition duration-300 hover:-translate-y-0.5 hover:border-neutral-700 hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)]">
                      <CardGlow accent={x.cor} />
                      <div className="relative">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition duration-300 group-hover:scale-105"
                            style={{ background: `linear-gradient(135deg, ${x.cor}45, ${x.cor}10)`, color: x.cor, boxShadow: `0 8px 24px -12px ${x.cor}` }}>
                            <IconeServico nome={x.icone} size={17} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-semibold">{x.nome}</h3>
                            <p className="truncate text-xs text-neutral-500">
                              {brl(x.valor)} por corrida{visaoRede && !tenantId ? ` · ${x.franquia}` : ""}
                            </p>
                          </div>
                          <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-xs font-bold"
                            style={medalha ? { backgroundColor: `${medalha}22`, color: medalha } : { backgroundColor: "#ffffff0d", color: "#a3a3a3" }}
                            title={`${i + 1}º mais vendido`}>
                            {medalha ? <Medal size={14} /> : `${i + 1}º`}
                          </span>
                        </div>

                        <div className="mt-3 flex items-end justify-between gap-3">
                          <div>
                            <p className="text-xl font-bold leading-none tabular-nums">{x.usos.toLocaleString("pt-BR")} <span className="text-xs font-medium text-neutral-500">vendas</span></p>
                            <p className="mt-1 text-[11px] text-neutral-500"><Users size={10} className="mr-1 inline" />{x.motoristas} {x.motoristas === 1 ? "motorista" : "motoristas"}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-base font-bold leading-none tabular-nums">{brl(x.receita)}</p>
                            <p className="mt-1 text-[11px] tabular-nums text-neutral-500">{part.toFixed(1).replace(".", ",")}% da receita</p>
                          </div>
                        </div>
                        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-neutral-800">
                          <span className="block h-full rounded-full transition-all duration-700" style={{ width: `${part}%`, backgroundColor: x.cor }} />
                        </span>
                        <div className="-mb-2 mt-1">
                          <TrendAreaChart data={data} color={x.cor} altura={58} formatValue={brl} ariaLabel={`Receita acumulada de ${x.nome}`} />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </Secao>
          )}

          {/* Catálogo e pontos de atenção */}
          <div className="grid gap-6 xl:grid-cols-5">
            <Secao titulo="Catálogo" subtitulo="Serviços cadastrados e quem já oferece cada um" acento="#06B6D4" className="xl:col-span-2">
              {catalogo.total === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm text-neutral-400">Nenhum serviço criado ainda.</p>
                  <button onClick={() => navigate("/servicos-personalizados/servicos")} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3 py-1.5 text-xs font-semibold hover:bg-[#1A6BFF]">
                    <Plus size={13} /> Criar serviço
                  </button>
                </div>
              ) : (
                <>
                  {/* Resumo: total + barra ativos × pausados */}
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-3xl font-bold tabular-nums leading-none">{catalogo.total}</p>
                      <p className="mt-1 text-xs text-neutral-500">{catalogo.total === 1 ? "serviço cadastrado" : "serviços cadastrados"}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums">{brl(catalogo.precoMedio)}</p>
                      <p className="text-xs text-neutral-500">preço médio</p>
                    </div>
                  </div>
                  <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-neutral-800" role="img" aria-label={`${catalogo.ativos} no app, ${catalogo.pausados} pausados`}>
                    <span className="h-full bg-emerald-400 transition-all" style={{ width: `${(catalogo.ativos / catalogo.total) * 100}%` }} />
                    <span className="h-full bg-neutral-600 transition-all" style={{ width: `${(catalogo.pausados / catalogo.total) * 100}%` }} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> {catalogo.ativos} no app</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-neutral-600" /> {catalogo.pausados} pausados</span>
                    <span className={`inline-flex items-center gap-1.5 ${catalogo.semMotorista ? "text-amber-300" : ""}`}>
                      <AlertTriangle size={12} /> {catalogo.semMotorista} sem motorista
                    </span>
                  </div>

                  {/* Lista dos serviços (clique leva à gestão) */}
                  <ul className="mt-4 max-h-64 space-y-1.5 overflow-y-auto pr-1">
                    {catalogo.lista.map((x) => {
                      const ativo = x.status === "ATIVO";
                      return (
                        <li key={x.id}>
                          <button onClick={() => navigate("/servicos-personalizados/servicos")} title="Gerenciar serviço"
                            className="group flex w-full items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-2.5 py-2 text-left transition hover:border-white/10 hover:bg-white/[0.05]">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition group-hover:scale-105"
                              style={{ background: `linear-gradient(135deg, ${x.cor}40, ${x.cor}10)`, color: x.cor }}>
                              <IconeServico nome={x.icone} size={15} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ativo ? "bg-emerald-400" : "bg-neutral-500"}`} title={ativo ? "No app" : "Pausado"} />
                                <span className="truncate text-sm font-medium">{x.nome}</span>
                              </span>
                              {visaoRede && !tenantId && <span className="block truncate text-[11px] text-neutral-500">{x.franquia}</span>}
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-sm font-semibold tabular-nums">{brl(x.valor)}</span>
                              <span className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${ativo && x.motoristas === 0 ? "text-amber-300" : "text-neutral-500"}`}>
                                <Users size={11} /> {x.motoristas}
                              </span>
                            </span>
                            <ChevronRight size={14} className="shrink-0 text-neutral-600 transition group-hover:translate-x-0.5 group-hover:text-neutral-300" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button onClick={() => navigate("/servicos-personalizados/servicos")}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-700 py-2 text-xs font-semibold text-neutral-200 transition hover:border-[#0055FF] hover:text-white">
                    <Plus size={13} /> Novo serviço ou editar preços
                  </button>
                </>
              )}
            </Secao>
            <Secao titulo="Pontos de atenção" subtitulo="O que precisa de ação para vender mais" acento={atencao.length ? "#F59E0B" : "#22C55E"} className="xl:col-span-3">
              {atencao.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} /> Tudo em ordem: todo serviço ativo tem motoristas e vendeu no período.</p>
              ) : (
                <ul className="space-y-2">
                  {atencao.slice(0, 6).map((a) => (
                    <li key={a.chave} className="flex items-start gap-2.5 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] px-3 py-2.5 text-sm">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                      <span><span className="font-semibold">{a.titulo}</span> <span className="text-neutral-400">{a.texto}</span></span>
                    </li>
                  ))}
                  {atencao.length > 6 && <li className="text-xs text-neutral-500">+ {atencao.length - 6} outros pontos</li>}
                </ul>
              )}
            </Secao>
          </div>

          {semDados && (
            <div className="rounded-2xl border border-dashed border-neutral-800 px-6 py-8 text-center">
              <Sparkles className="mx-auto mb-2 text-neutral-600" size={26} />
              <p className="font-semibold">Nenhum serviço vendido neste período</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-neutral-500">
                As métricas aparecem quando corridas com serviços personalizados forem finalizadas. Tente um período maior.
              </p>
            </div>
          )}

          {/* Evolução da receita */}
          <Secao titulo="Evolução da receita" subtitulo={`Receita com serviços personalizados ${ROTULO_GRAN[dados.granularidade]}`} acento="#22C55E">
            <TimeSeriesPanel data={serieReceita} color="#22C55E" formatValue={brl} rotuloMedia={`Média ${ROTULO_GRAN[dados.granularidade]}`} />
          </Secao>

          <div className="grid gap-6 xl:grid-cols-5">
            <Secao titulo="Serviços mais utilizados" subtitulo="Quantas vezes cada serviço foi vendido no período" className="xl:col-span-3">
              <RankBarChart data={maisUtilizados} formatValue={(v) => `${v.toLocaleString("pt-BR")}×`} maxRows={10}
                emptyLabel="Nenhum serviço vendido no período." />
            </Secao>
            <Secao titulo="Para onde vai a receita" subtitulo="Comissão e híbrido: a franquia recebe o % do plano. Mensalista e diarista: 100% do motorista. A Matriz não participa." acento="#199e70" className="xl:col-span-2">
              <DonutBreakdown data={divisaoReceita} unidade="reais" leaderNoun="Destino" formatValue={brl} formatTotal={brl}
                emptyLabel="Sem receita no período." />
            </Secao>
          </div>

          {/* Desempenho por serviço */}
          <Secao titulo="Desempenho por serviço" subtitulo="Todos os serviços, do mais ao menos utilizado no período">
            {dados.porServico.length === 0 ? (
              <p className="py-6 text-center text-sm text-neutral-500">Nenhum serviço criado ainda.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-neutral-800 text-left text-[11px] uppercase tracking-wider text-neutral-500">
                      <th className="pb-2 font-semibold">Serviço</th>
                      {visaoRede && !tenantId && <th className="pb-2 font-semibold">Franquia</th>}
                      <th className="pb-2 text-right font-semibold">Vendidos</th>
                      <th className="pb-2 text-right font-semibold">Receita</th>
                      <th className="pb-2 text-right font-semibold">Participação</th>
                      <th className="pb-2 text-right font-semibold">Motoristas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.porServico.map((s) => {
                      const part = dados.receita > 0 ? (s.receita / dados.receita) * 100 : 0;
                      return (
                        <tr key={s.id} className="border-b border-neutral-800/60 transition hover:bg-white/[0.02]">
                          <td className="py-2.5">
                            <span className="flex items-center gap-2.5">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: `${s.cor}22`, color: s.cor }}><IconeServico nome={s.icone} size={15} /></span>
                              <span className="font-medium">{s.nome}</span>
                              {s.status !== "ATIVO" && <span className="rounded-full bg-neutral-500/15 px-1.5 py-0.5 text-[10px] text-neutral-400">{s.status === "ARQUIVADO" ? "Excluído" : "Pausado"}</span>}
                            </span>
                          </td>
                          {visaoRede && !tenantId && <td className="py-2.5 text-neutral-400">{s.franquia}</td>}
                          <td className="py-2.5 text-right tabular-nums">{s.usos.toLocaleString("pt-BR")}</td>
                          <td className="py-2.5 text-right font-semibold tabular-nums">{brl(s.receita)}</td>
                          <td className="py-2.5">
                            <span className="ml-auto flex w-32 items-center justify-end gap-2">
                              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800"><span className="block h-full rounded-full" style={{ width: `${part}%`, backgroundColor: s.cor }} /></span>
                              <span className="w-10 text-right text-xs tabular-nums text-neutral-400">{part.toFixed(1).replace(".", ",")}%</span>
                            </span>
                          </td>
                          <td className="py-2.5 text-right tabular-nums text-neutral-300">{s.motoristas}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>

          {/* Ranking das franquias — só na visão de rede */}
          {visaoRede && (
            <Secao titulo="Ranking das franquias" subtitulo="Receita com serviços personalizados por franquia no período" acento="#F5C451">
              {dados.porFranquia.length === 0 ? (
                <p className="py-6 text-center text-sm text-neutral-500">Nenhuma franquia em operação.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-sm">
                    <thead>
                      <tr className="border-b border-neutral-800 text-left text-[11px] uppercase tracking-wider text-neutral-500">
                        <th className="w-12 pb-2 font-semibold">#</th>
                        <th className="pb-2 font-semibold">Franquia</th>
                        <th className="pb-2 text-right font-semibold">Receita</th>
                        <th className="pb-2 text-right font-semibold">vs. anterior</th>
                        <th className="pb-2 text-right font-semibold">Participação</th>
                        <th className="pb-2 text-right font-semibold">Corridas</th>
                        <th className="pb-2 text-right font-semibold">Ticket médio</th>
                        <th className="pb-2 text-right font-semibold">Serviços ativos</th>
                        <th className="pb-2 text-right font-semibold">Adesão</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dados.porFranquia.map((f) => {
                        const medalha = f.receita > 0 ? CORES_MEDALHA[f.posicao - 1] : undefined;
                        return (
                          <tr key={f.id} className="border-b border-neutral-800/60 transition hover:bg-white/[0.02]">
                            <td className="py-3">
                              {medalha
                                ? <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: `${medalha}22`, color: medalha }}><Medal size={15} /></span>
                                : <span className="flex h-7 w-7 items-center justify-center text-xs font-semibold text-neutral-500">{f.posicao}º</span>}
                            </td>
                            <td className="py-3">
                              <span className="flex items-center gap-2">
                                <Building2 size={14} className="text-neutral-500" />
                                <span className="font-medium">{f.nome}</span>
                                {f.status !== "ATIVO" && <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">{f.status}</span>}
                              </span>
                            </td>
                            <td className="py-3 text-right font-semibold tabular-nums">{brl(f.receita)}</td>
                            <td className="py-3 text-right"><Variacao valor={f.variacaoReceita} /></td>
                            <td className="py-3">
                              <span className="ml-auto flex w-32 items-center justify-end gap-2">
                                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800"><span className="block h-full rounded-full bg-[#F5C451]" style={{ width: `${f.participacao}%` }} /></span>
                                <span className="w-10 text-right text-xs tabular-nums text-neutral-400">{f.participacao.toLocaleString("pt-BR")}%</span>
                              </span>
                            </td>
                            <td className="py-3 text-right tabular-nums">{f.corridas.toLocaleString("pt-BR")}</td>
                            <td className="py-3 text-right tabular-nums">{brl(f.ticketMedio)}</td>
                            <td className="py-3 text-right tabular-nums">{f.servicosAtivos}</td>
                            <td className="py-3 text-right tabular-nums text-neutral-300" title={`${f.motoristasAtivos} motoristas ativos`}>{f.adesaoMotoristas.toLocaleString("pt-BR")}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Secao>
          )}
        </div>
      )}
    </div>
  );
};

export default DashboardServicosPersonalizados;
