import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, LayoutDashboard, Plus, Save, X } from "lucide-react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getExecutivo, ExecutivoData } from "../../../../services/analytics.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

type WidgetTipo = "CARD" | "GRAFICO" | "TABELA" | "MAPA" | "INDICADOR" | "RANKING";

interface WidgetCatalogo {
  id: string;
  tipo: WidgetTipo;
  titulo: string;
  master?: boolean;
}

const CATALOGO: WidgetCatalogo[] = [
  { id: "card-corridas-hoje", tipo: "CARD", titulo: "Corridas Hoje" },
  { id: "card-receita-bruta", tipo: "CARD", titulo: "Receita Bruta" },
  { id: "grafico-corridas-hora", tipo: "GRAFICO", titulo: "Corridas por Hora" },
  { id: "grafico-receita-dia", tipo: "GRAFICO", titulo: "Receita por Dia" },
  { id: "tabela-resumo", tipo: "TABELA", titulo: "Resumo Executivo" },
  { id: "mapa-geografico", tipo: "MAPA", titulo: "Mapa Geográfico" },
  { id: "indicador-aceitacao", tipo: "INDICADOR", titulo: "Taxa de Aceitação" },
  { id: "ranking-franquias", tipo: "RANKING", titulo: "Receita por Franquia", master: true },
];

const STORAGE_KEY = "techdriver-analytics-custom-dashboard";

const LABEL_TIPO: Record<WidgetTipo, string> = {
  CARD: "Card", GRAFICO: "Gráfico", TABELA: "Tabela", MAPA: "Mapa", INDICADOR: "Indicador", RANKING: "Ranking",
};

const ConstrutorDashboardsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<ExecutivoData | null>(null);
  const [layout, setLayout] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"); } catch { return []; }
  });
  const [copiado, setCopiado] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    setLoading(true);
    getExecutivo(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const catalogoDisponivel = useMemo(() => CATALOGO.filter((c) => !c.master || rede.isMaster), [rede.isMaster]);
  const widgets = useMemo(() => layout.map((id) => CATALOGO.find((c) => c.id === id)).filter((w): w is WidgetCatalogo => !!w), [layout]);

  const adicionar = (id: string) => setLayout((prev) => [...prev, id]);
  const remover = (index: number) => setLayout((prev) => prev.filter((_, i) => i !== index));
  const mover = (index: number, direcao: -1 | 1) => setLayout((prev) => {
    const alvo = index + direcao;
    if (alvo < 0 || alvo >= prev.length) return prev;
    const copia = [...prev];
    [copia[index], copia[alvo]] = [copia[alvo], copia[index]];
    return copia;
  });

  const salvar = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  const compartilhar = async () => {
    const resumo = { dashboard: "Analytics — Painel Personalizado", widgets: widgets.map((w) => ({ tipo: w.tipo, titulo: w.titulo })) };
    await navigator.clipboard.writeText(JSON.stringify(resumo, null, 2));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const renderPreview = (id: string) => {
    if (loading || !dados) return <p className="py-6 text-center text-xs text-neutral-500">Carregando...</p>;
    switch (id) {
      case "card-corridas-hoje": return <StatTile icon={<LayoutDashboard size={18} />} label="Corridas Hoje" value={dados.corridasHoje} accent="#3C82FF" />;
      case "card-receita-bruta": return <StatTile icon={<LayoutDashboard size={18} />} label="Receita Bruta" value={fmtBRL(dados.receitaBruta)} accent="#34D399" />;
      case "grafico-corridas-hora": return <AnalyticsBarChart data={dados.corridasPorHora} formatValue={(v) => `${v}`} altura={160} />;
      case "grafico-receita-dia": return <AnalyticsBarChart data={dados.receitaPorDia} altura={160} />;
      case "tabela-resumo": return (
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <tbody>
              <tr className="border-b border-neutral-800"><td className="px-3 py-2 text-neutral-400">Corridas no Mês</td><td className="px-3 py-2 text-right font-semibold text-white">{dados.corridasMes}</td></tr>
              <tr className="border-b border-neutral-800"><td className="px-3 py-2 text-neutral-400">Ticket Médio</td><td className="px-3 py-2 text-right font-semibold text-white">{fmtBRL(dados.ticketMedio)}</td></tr>
              <tr><td className="px-3 py-2 text-neutral-400">Taxa de Cancelamento</td><td className="px-3 py-2 text-right font-semibold text-white">{dados.taxaCancelamento.toFixed(1)}%</td></tr>
            </tbody>
          </table>
        </div>
      );
      case "mapa-geografico": return <p className="rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-6 text-center text-xs text-neutral-500">Veja o mapa completo na aba Geográfico do módulo Analytics.</p>;
      case "indicador-aceitacao": return <StatTile icon={<LayoutDashboard size={18} />} label="Taxa de Aceitação" value={`${dados.taxaAceitacao.toFixed(1)}%`} accent="#38BDF8" />;
      case "ranking-franquias": return <AnalyticsBarChart data={dados.receitaPorFranquia} altura={160} />;
      default: return null;
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader
        title="Construtor de Dashboards"
        subtitle="Monte seu próprio painel combinando cards, gráficos, tabelas, mapas, indicadores e rankings."
        actions={(
          <>
            <button onClick={salvar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800">
              {salvo ? <Check size={15} className="text-emerald-400" /> : <Save size={15} />} {salvo ? "Salvo!" : "Salvar Dashboard"}
            </button>
            <button onClick={compartilhar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800">
              {copiado ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />} {copiado ? "Copiado!" : "Compartilhar Dashboard"}
            </button>
          </>
        )}
      />
      <AnalyticsTopNav />

      <SectionCard title="Widgets Disponíveis" description="Clique para adicionar ao seu painel personalizado." accent="#0055FF">
        <div className="flex flex-wrap gap-2">
          {catalogoDisponivel.map((w) => (
            <button key={w.id} onClick={() => adicionar(w.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#0055FF] hover:bg-[#0055FF] hover:text-white">
              <Plus size={13} /> {LABEL_TIPO[w.tipo]} — {w.titulo}
            </button>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Meu Painel" description={widgets.length ? `${widgets.length} widget(s) no painel.` : "Adicione widgets acima para começar a montar seu painel."} accent="#C084FC">
        {widgets.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">Nenhum widget adicionado ainda.</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {widgets.map((w, index) => (
              <div key={`${w.id}-${index}`} className="rounded-xl border border-neutral-800 bg-neutral-950 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-neutral-400">{LABEL_TIPO[w.tipo]} — {w.titulo}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => mover(index, -1)} disabled={index === 0} className="rounded p-1 text-neutral-500 transition hover:text-white disabled:opacity-30"><ArrowUp size={14} /></button>
                    <button onClick={() => mover(index, 1)} disabled={index === widgets.length - 1} className="rounded p-1 text-neutral-500 transition hover:text-white disabled:opacity-30"><ArrowDown size={14} /></button>
                    <button onClick={() => remover(index)} className="rounded p-1 text-rose-400 transition hover:text-rose-300"><X size={14} /></button>
                  </div>
                </div>
                {renderPreview(w.id)}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default ConstrutorDashboardsPage;
