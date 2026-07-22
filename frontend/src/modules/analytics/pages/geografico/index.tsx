import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, MapPin, TrendingUp, Users } from "lucide-react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FRANQUIAS, PERIODOS, PeriodoFiltro, buildRegioes, topRegioes } from "../../../mapa-calor/pages/data";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const CATEGORIAS = ["Todas", "Econômico", "Executivo", "Premium", "SUV", "Moto"];
const STATUS_FILTROS = ["Todos", "Finalizadas", "Canceladas"];

const GeograficoAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [cidade, setCidade] = useState("TODAS");
  const [categoria, setCategoria] = useState("Todas");
  const [periodo, setPeriodo] = useState<PeriodoFiltro>("Últimos 7 Dias");
  const [status, setStatus] = useState("Todos");

  const franquiasEscopo = useMemo(() => {
    if (!rede.isMaster) return FRANQUIAS.slice(0, 1);
    if (cidade === "TODAS") return FRANQUIAS;
    return FRANQUIAS.filter((f) => f.id === cidade);
  }, [rede.isMaster, cidade]);

  const regioes = useMemo(() => buildRegioes(franquiasEscopo, periodo, categoria === "Todas" ? [] : [categoria]), [franquiasEscopo, periodo, categoria]);

  const metrica = (r: (typeof regioes)[number]) => (status === "Finalizadas" ? r.finalizadas : status === "Canceladas" ? r.canceladas : r.corridas);

  const resumo = useMemo(() => {
    const totalCorridas = regioes.reduce((s, r) => s + metrica(r), 0);
    const totalPassageiros = regioes.reduce((s, r) => s + r.passageirosAtivos, 0);
    const totalMotoristas = regioes.reduce((s, r) => s + r.motoristasAtivos, 0);
    return { totalCorridas, totalPassageiros, totalMotoristas, regioesAtivas: regioes.length };
  }, [regioes, status]);

  const top = useMemo(() => topRegioes(regioes, 8), [regioes]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader
        title="Geográfico"
        subtitle="Distribuição espacial de corridas, motoristas, passageiros e receita."
        actions={<button onClick={() => navigate("/mapa-calor")} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><ExternalLink size={15} /> Abrir Mapa de Calor Completo</button>}
      />
      <AnalyticsTopNav />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        {rede.isMaster && (
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Franquia / Cidade</label>
            <select value={cidade} onChange={(e) => setCidade(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {FRANQUIAS.map((f) => <option key={f.id} value={f.id}>{f.cidade}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Período</label>
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value as PeriodoFiltro)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {STATUS_FILTROS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<TrendingUp size={18} />} label="Corridas no Período" value={resumo.totalCorridas.toLocaleString("pt-BR")} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Passageiros Ativos" value={resumo.totalPassageiros.toLocaleString("pt-BR")} accent="text-purple-400" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={resumo.totalMotoristas.toLocaleString("pt-BR")} accent="text-sky-400" />
        <StatTile icon={<MapPin size={18} />} label="Regiões Ativas" value={resumo.regioesAtivas} accent="text-amber-400" />
      </div>

      <SectionCard title="Regiões de Crescimento" description="Ranking de regiões por volume de demanda, considerando os filtros aplicados.">
        <div className="flex flex-wrap gap-2">
          {top.map((r, idx) => (
            <div key={r.id} className="inline-flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-xs">
              <span className="text-neutral-500">{idx + 1}º</span>
              <span className="text-neutral-200">{r.nome} — {r.franquiaNome}</span>
              <span className="font-semibold text-white">{metrica(r).toLocaleString("pt-BR")}</span>
            </div>
          ))}
          {top.length === 0 && <p className="py-4 text-sm text-neutral-500">Sem dados para o filtro selecionado.</p>}
        </div>
      </SectionCard>
    </div>
  );
};

export default GeograficoAnalyticsPage;
