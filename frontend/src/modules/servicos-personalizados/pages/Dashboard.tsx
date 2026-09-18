import React, { useEffect, useMemo, useState } from "react";
import { Gift, CheckCircle2, XCircle, Star, DollarSign, Car, Users, Building2, Landmark, Percent } from "lucide-react";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";
import { SeletorPeriodo } from "../../dashboard-corporativo/components/shared";
import { ColumnChart } from "../components/ColumnChart";
import { ServicosPageHeader, ServicosTopNav, SectionCard, StatTile, ChartCard, RankingResumo } from "../components/shared";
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
    <div className="space-y-8 p-6 text-white">
      <ServicosPageHeader
        title="Serviços Personalizados"
        subtitle="Painel executivo — monetização e desempenho dos serviços adicionais da rede."
        actions={
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500">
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
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-5">
            <StatTile icon={<Gift size={16} />} label="Total de Serviços" value={resumo.total} accent="#0055FF" />
            <StatTile icon={<CheckCircle2 size={16} />} label="Serviços Ativos" value={resumo.ativos} accent="#34D399" />
            <StatTile icon={<XCircle size={16} />} label="Serviços Inativos" value={resumo.inativos} accent="#A3A3A3" />
            <StatTile icon={<Star size={16} />} label="Mais Utilizado" value={resumo.maisUtilizado ?? "—"} accent="#FBBF24" />
            <StatTile icon={<Percent size={16} />} label="Taxa de Utilização" value={`${resumo.taxaUtilizacao}%`} accent="#3C82FF" />
          </div>

          <div className="grid grid-cols-2 gap-5 lg:grid-cols-5">
            <StatTile icon={<DollarSign size={16} />} label="Receita Gerada" value={fmtBRL(resumo.receitaTotal)} accent="#10B981" />
            <StatTile icon={<Users size={16} />} label="Receita Motoristas" value={fmtBRL(resumo.receitaMotoristas)} accent="#38BDF8" />
            <StatTile icon={<Building2 size={16} />} label="Receita Franquias" value={fmtBRL(resumo.receitaFranquias)} accent="#C084FC" />
            <StatTile icon={<Landmark size={16} />} label="Receita Matriz" value={fmtBRL(resumo.receitaMatriz)} accent="#FBBF24" />
            <StatTile icon={<Car size={16} />} label="Corridas c/ Serviços" value={resumo.corridasComServicos} accent="#3C82FF" />
          </div>

          {/* Gráficos — cards empilhados (não lado a lado) pra dar mais espaço
              horizontal a cada gráfico de colunas. */}
          <div className="space-y-6">
            <ChartCard title="Serviços Mais Contratados" description="Volume de utilização no período." accent="#0055FF">
              <RankingResumo
                itens={[
                  { label: "Total de Utilizações", value: resumo.corridasComServicos.toLocaleString("pt-BR"), sub: `${servicos.length} ${servicos.length === 1 ? "serviço" : "serviços"}`, color: "#0055FF" },
                  { label: "Serviço Líder", value: resumo.maisUtilizado ?? "—", sub: maisContratados[0] ? `${maisContratados[0].value.toLocaleString("pt-BR")} corridas` : undefined, color: maisContratados[0]?.color ?? "#0055FF" },
                  { label: "Média por Serviço", value: servicos.length ? Math.round(resumo.corridasComServicos / servicos.length).toLocaleString("pt-BR") : "—", sub: "corridas", color: "#8B5CF6" },
                ]}
              />
              <ColumnChart data={maisContratados} color="#0055FF" altura={240} formatValue={(v) => `${v}`} emptyLabel="Nenhum serviço utilizado ainda." />
            </ChartCard>
            <ChartCard title="Receita por Serviço" description="Receita bruta gerada por cada serviço." accent="#10B981">
              <RankingResumo
                itens={[
                  { label: "Receita Total", value: fmtBRL(resumo.receitaTotal), sub: `${servicos.length} ${servicos.length === 1 ? "serviço" : "serviços"}`, color: "#10B981" },
                  { label: "Serviço Líder", value: receitaPorServico[0]?.label ?? "—", sub: receitaPorServico[0] ? fmtBRL(receitaPorServico[0].value) : undefined, color: receitaPorServico[0]?.color ?? "#10B981" },
                  { label: "Receita Média", value: fmtBRL(servicos.length ? resumo.receitaTotal / servicos.length : 0), sub: "por serviço", color: "#FBBF24" },
                ]}
              />
              <ColumnChart data={receitaPorServico} color="#10B981" altura={240} formatValue={fmtBRL} emptyLabel="Sem receita registrada." />
            </ChartCard>
          </div>

          <SectionCard
            title="Distribuição por Categoria"
            description="Participação de cada categoria de serviço no volume total de utilização."
            actions={
              <SeletorPeriodo
                opcoes={PERIODOS.map((p) => ({ value: p, label: p }))}
                valor={periodo}
                onChange={(v) => setPeriodo(v as typeof periodo)}
              />
            }
          >
            <CategoriaBreakdown
              data={porCategoria}
              unidade="corridas"
              formatValue={(v) => `${v.toLocaleString("pt-BR")} corridas`}
              emptyLabel="Sem dados por categoria."
            />
          </SectionCard>
        </>
      )}
    </div>
  );
};

export default ServicosDashboard;
