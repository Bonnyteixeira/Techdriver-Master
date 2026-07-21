import React, { useEffect, useMemo, useState } from "react";
import { Gift, CheckCircle2, XCircle, Star, DollarSign, Car, TrendingUp, Users, Building2, Landmark, Percent } from "lucide-react";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";
import { ServicosPageHeader, ServicosTopNav, SectionCard, StatTile } from "../components/shared";
import {
  servicosPersonalizadosService, categoriasServicoService, resumoServicos, Servico, CategoriaServico,
} from "../../../services/servicos-personalizados-mock.service";

const PERIODOS = ["7 dias", "30 dias", "90 dias", "12 meses"] as const;

const ServicosDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [categorias, setCategorias] = useState<CategoriaServico[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<typeof PERIODOS[number]>("30 dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      servicosPersonalizadosService.list(rede.tenantId),
      categoriasServicoService.list(rede.tenantId),
    ]).then(([s, c]) => { setServicos(s); setCategorias(c); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const resumo = useMemo(() => resumoServicos(servicos), [servicos]);

  const maisContratados: BarDatum[] = useMemo(
    () => [...servicos].sort((a, b) => b.utilizacao - a.utilizacao).slice(0, 6).map((s) => ({ label: s.nome, value: s.utilizacao, color: s.cor })),
    [servicos]
  );
  const receitaPorServico: BarDatum[] = useMemo(
    () => [...servicos].sort((a, b) => b.receita - a.receita).slice(0, 6).map((s) => ({ label: s.nome, value: s.receita, color: s.cor })),
    [servicos]
  );
  const porCategoria: BarDatum[] = useMemo(() => {
    const map = new Map<string, number>();
    servicos.forEach((s) => {
      const nome = categorias.find((c) => c.id === s.categoriaId)?.nome ?? "Sem categoria";
      map.set(nome, (map.get(nome) ?? 0) + s.utilizacao);
    });
    return [...map.entries()].map(([label, value]) => ({ label, value }));
  }, [servicos, categorias]);

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader
        title="Serviços Personalizados"
        subtitle="Painel executivo — monetização e desempenho dos serviços adicionais da rede."
        actions={
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        }
      />
      <ServicosTopNav />
      <RedeVisaoBar />

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando indicadores...</p>
      ) : (
        <>
          {/* Cards executivos */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatTile icon={<Gift size={16} />} label="Total de Serviços" value={resumo.total} />
            <StatTile icon={<CheckCircle2 size={16} />} label="Serviços Ativos" value={resumo.ativos} accent="text-emerald-400" />
            <StatTile icon={<XCircle size={16} />} label="Serviços Inativos" value={resumo.inativos} accent="text-neutral-400" />
            <StatTile icon={<Star size={16} />} label="Mais Utilizado" value={resumo.maisUtilizado ?? "—"} accent="text-amber-400" />
            <StatTile icon={<Percent size={16} />} label="Taxa de Utilização" value={`${resumo.taxaUtilizacao}%`} accent="text-[#3C82FF]" />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatTile icon={<DollarSign size={16} />} label="Receita Gerada" value={fmtBRL(resumo.receitaTotal)} accent="text-emerald-400" />
            <StatTile icon={<Users size={16} />} label="Receita Motoristas" value={fmtBRL(resumo.receitaMotoristas)} accent="text-sky-400" />
            <StatTile icon={<Building2 size={16} />} label="Receita Franquias" value={fmtBRL(resumo.receitaFranquias)} accent="text-purple-400" />
            <StatTile icon={<Landmark size={16} />} label="Receita Matriz" value={fmtBRL(resumo.receitaMatriz)} accent="text-amber-400" />
            <StatTile icon={<Car size={16} />} label="Corridas c/ Serviços" value={resumo.corridasComServicos} accent="text-[#3C82FF]" />
          </div>

          {/* Gráficos */}
          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Serviços Mais Contratados" description="Volume de utilização no período.">
              <MiniBarChart data={maisContratados} formatValue={(v) => `${v} corridas`} emptyLabel="Nenhum serviço utilizado ainda." />
            </SectionCard>
            <SectionCard title="Receita por Serviço" description="Receita bruta gerada por cada serviço.">
              <MiniBarChart data={receitaPorServico} emptyLabel="Sem receita registrada." />
            </SectionCard>
          </div>

          <SectionCard title="Distribuição por Categoria" description="Utilização agrupada por categoria de serviço.">
            <div className="flex items-center gap-2 text-xs text-neutral-500"><TrendingUp size={14} className="text-[#0055FF]" /> Período: {periodo}</div>
            <div className="mt-3"><MiniBarChart data={porCategoria} formatValue={(v) => `${v} corridas`} emptyLabel="Sem dados por categoria." /></div>
          </SectionCard>
        </>
      )}
    </div>
  );
};

export default ServicosDashboard;
