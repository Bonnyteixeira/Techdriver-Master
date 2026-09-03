import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, MapPin, TrendingUp, Users } from "lucide-react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { mapaCalorService, FranquiaHeatStats, HeatmapTotais, PERIODOS, PeriodoFiltro, TIPOS_VISUALIZACAO, TipoVisualizacao } from "../../../../services/mapa-calor.service";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const TOTAIS_ZERO: HeatmapTotais = { corridas: 0, finalizadas: 0, canceladas: 0, motoristasEnvolvidos: 0, passageirosEnvolvidos: 0, regioesAtivas: 0 };

const GeograficoAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [cidade, setCidade] = useState("TODAS");
  const [periodo, setPeriodo] = useState<PeriodoFiltro>("Últimos 7 Dias");
  const [dataInicial, setDataInicial] = useState("");
  const [dataFinal, setDataFinal] = useState("");
  const [tipoVisualizacao, setTipoVisualizacao] = useState<TipoVisualizacao>("Todas as Corridas");

  const [franquias, setFranquias] = useState<FranquiaHeatStats[]>([]);
  const [resumo, setResumo] = useState<HeatmapTotais>(TOTAIS_ZERO);
  const [diaMaisMovimentado, setDiaMaisMovimentado] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const tenantIdEscopo = rede.isMaster ? (cidade === "TODAS" ? undefined : cidade) : rede.tenantId;

  useEffect(() => {
    setLoading(true);
    mapaCalorService
      .getHeatmapData({
        tenantId: tenantIdEscopo,
        periodo,
        dataInicial: periodo === "Personalizado" ? dataInicial : undefined,
        dataFinal: periodo === "Personalizado" ? dataFinal : undefined,
        tipoVisualizacao,
      })
      .then((dados) => {
        setFranquias(dados.franquias);
        setResumo(dados.totais ?? TOTAIS_ZERO);
        setDiaMaisMovimentado(dados.diaMaisMovimentado);
      })
      .catch(() => { setFranquias([]); setResumo(TOTAIS_ZERO); setDiaMaisMovimentado(null); })
      .finally(() => setLoading(false));
  }, [tenantIdEscopo, periodo, dataInicial, dataFinal, tipoVisualizacao]);

  // Gate 10 (G10-03): ranking exibido = o que o backend já devolve ordenado
  // (getHeatmapData ordena `franquias` por corridas desc). Sem `.sort()` aqui.
  const top = useMemo(() => franquias.slice(0, 8), [franquias]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader
        title="Geográfico"
        subtitle="Distribuição espacial de corridas, motoristas e passageiros — dados reais por franquia."
        actions={<button onClick={() => navigate("/mapa-calor")} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><ExternalLink size={15} /> Abrir Mapa de Calor Completo</button>}
      />
      <AnalyticsTopNav />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        {rede.isMaster && (
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Franquia / Cidade</label>
            <select value={cidade} onChange={(e) => setCidade(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {rede.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}{t.city ? ` — ${t.city}` : ""}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Período</label>
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value as PeriodoFiltro)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        {periodo === "Personalizado" && (
          <>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Data Inicial</label>
              <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Data Final</label>
              <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </>
        )}
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo de Visualização</label>
          <select value={tipoVisualizacao} onChange={(e) => setTipoVisualizacao(e.target.value as TipoVisualizacao)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {TIPOS_VISUALIZACAO.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<TrendingUp size={18} />} label="Corridas no Período" value={loading ? "—" : resumo.corridas.toLocaleString("pt-BR")} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Passageiros Envolvidos" value={loading ? "—" : resumo.passageirosEnvolvidos.toLocaleString("pt-BR")} accent="text-purple-400" />
        <StatTile icon={<Users size={18} />} label="Motoristas Envolvidos" value={loading ? "—" : resumo.motoristasEnvolvidos.toLocaleString("pt-BR")} accent="text-sky-400" />
        <StatTile icon={<MapPin size={18} />} label="Regiões Ativas" value={loading ? "—" : resumo.regioesAtivas} accent="text-amber-400" />
      </div>

      <SectionCard title="Regiões de Crescimento" description={`Ranking de franquias por volume de demanda no período. ${diaMaisMovimentado ? `Dia mais movimentado: ${diaMaisMovimentado}.` : ""}`}>
        <div className="flex flex-wrap gap-2">
          {loading ? (
            <p className="py-4 text-sm text-neutral-500">Carregando...</p>
          ) : top.length === 0 ? (
            <p className="py-4 text-sm text-neutral-500">Nenhuma corrida com coordenadas para o filtro selecionado.</p>
          ) : (
            top.map((f, idx) => (
              <div key={f.tenantId} className="inline-flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-xs">
                <span className="text-neutral-500">{idx + 1}º</span>
                <span className="text-neutral-200">{f.nome}</span>
                <span className="font-semibold text-white">{f.corridas.toLocaleString("pt-BR")}</span>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
};

export default GeograficoAnalyticsPage;
