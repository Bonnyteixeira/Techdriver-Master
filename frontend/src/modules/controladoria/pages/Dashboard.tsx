import React, { useEffect, useState } from "react";
import {
  Banknote, TrendingDown, TrendingUp, PieChart, Percent, Wallet as WalletIcon, Ticket, Landmark, Sparkles, Scale, Car, Users,
} from "lucide-react";
import { controladoriaMotorService, DreResultado, IndicadoresResultado, FluxoCaixaResultado } from "../../../services/controladoria.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../components/shared";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { RankBarChart } from "../../dashboard-corporativo/components/TrendChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";

const ControladoriaDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const agora = new Date();
  const [dreReal, setDre] = useState<DreResultado | null>(null);
  const [indReal, setInd] = useState<IndicadoresResultado | null>(null);
  const [fluxoReal, setFluxo] = useState<FluxoCaixaResultado | null>(null);
  const [loading, setLoading] = useState(true);

  const ano = agora.getFullYear();
  const mes = agora.getMonth() + 1;

  useEffect(() => {
    setLoading(true);
    Promise.all([
      controladoriaMotorService.dre(ano, mes, "competencia", rede.tenantId),
      controladoriaMotorService.indicadores(ano, mes, "competencia", rede.tenantId),
      controladoriaMotorService.fluxoCaixa(ano, mes, rede.tenantId),
    ]).then(([d, i, f]) => { setDre(d); setInd(i); setFluxo(f); }).finally(() => setLoading(false));
  }, [rede.tenantId, ano, mes]);

  const carregandoReal = loading || !dreReal || !indReal || !fluxoReal;

  // Amostra usada APENAS em desenvolvimento (`npm run dev`) quando o mês
  // corrente ainda não tem movimento suficiente para popular a DRE — permite
  // validar/aprovar o layout de TODOS os cards (StatTiles + gráficos) sem
  // depender de seed. Só entra quando a resposta real veio genuinamente vazia
  // (receita e corridas zeradas) e nunca em build de produção
  // (`import.meta.env.DEV` é `false` lá) — mesmo padrão do Dashboard
  // Financeiro (AMOSTRA_CATEGORIA_DEV / AMOSTRA_FRANQUIA_DEV).
  const DEV = import.meta.env.DEV;
  const usandoAmostra = DEV && !carregandoReal && dreReal!.receitaBruta === 0 && indReal!.corridasFinalizadas === 0;

  const DRE_AMOSTRA_DEV: DreResultado = {
    escopo: "TENANT", tenantId: rede.tenantId ?? null, periodo: `${ano}-${String(mes).padStart(2, "0")}`, regime: "competencia",
    receitaBruta: 342000, deducoes: 58000, impostos: 41000, estornos: 4200,
    receitaLiquida: 284000, custos: 42600, despesas: 61800,
    resultadoOperacional: 179600, ebitda: 195200, lucroLiquido: 156800,
    margemBruta: 83.0, margemOperacional: 63.2, margemLiquida: 55.2, aliquotaImpostos: 12,
    linhas: [
      { conta: "Receita de Corridas", valor: 284000, grupo: "RECEITA" },
      { conta: "(-) Comissão da Plataforma", valor: -56800 },
      { conta: "(-) Custos com Motoristas", valor: -42600 },
      { conta: "(-) Despesas Administrativas", valor: -18900 },
      { conta: "(-) Marketing e Promoções", valor: -12400 },
      { conta: "(-) Despesas com Tecnologia", valor: -9800 },
      { conta: "(-) Royalties de Franquia", valor: -7200 },
    ],
  };
  const IND_AMOSTRA_DEV: IndicadoresResultado = {
    periodo: DRE_AMOSTRA_DEV.periodo, regime: "competencia", receitaBruta: 342000, receitaLiquida: 284000,
    custos: 42600, despesas: 61800, resultadoOperacional: 179600, ebitda: 195200,
    margemBruta: 83.0, margemOperacional: 63.2, margemLiquida: 55.2,
    corridasFinalizadas: 4820, motoristasAtivos: 312, ticketMedio: 58.9,
    receitaPorMotorista: 910.3, pontoEquilibrio: 104200,
  };
  const FLUXO_AMOSTRA_DEV: FluxoCaixaResultado = {
    periodo: DRE_AMOSTRA_DEV.periodo, saldoInicial: 84500, entradas: 298200, saidas: 176300, saldoFinal: 206400,
    linhas: [
      { grupo: "Entradas", descricao: "Recebimentos de Corridas", valor: 284000 },
      { grupo: "Entradas", descricao: "Outras Receitas", valor: 14200 },
      { grupo: "Saídas", descricao: "Repasses a Motoristas", valor: 98200 },
      { grupo: "Saídas", descricao: "Despesas Operacionais", valor: 61800 },
      { grupo: "Saídas", descricao: "Impostos", valor: 16300 },
    ],
  };

  const dre = usandoAmostra ? DRE_AMOSTRA_DEV : dreReal;
  const ind = usandoAmostra ? IND_AMOSTRA_DEV : indReal;
  const fluxo = usandoAmostra ? FLUXO_AMOSTRA_DEV : fluxoReal;
  const carregando = loading || !dre || !ind || !fluxo;

  const graficoReceitaDespesa: BarDatum[] = dre ? [
    { label: "Receita Líquida", value: dre.receitaLiquida, color: "#10B981" },
    { label: "Custos + Despesas", value: dre.custos + dre.despesas, color: "#EF4444" },
  ] : [];
  const graficoResultado: BarDatum[] = dre ? [
    { label: "Receita Líquida", value: dre.receitaLiquida, color: "#3C82FF" },
    { label: "Despesas", value: dre.despesas, color: "#F59E0B" },
    { label: "Resultado Operacional", value: dre.resultadoOperacional, color: dre.resultadoOperacional >= 0 ? "#10B981" : "#EF4444" },
  ] : [];
  // Decomposição exata da Receita Líquida (Custos + Despesas + Resultado
  // Operacional = Receita Líquida, mesma matemática da DRE) — só é uma "parte
  // do todo" legítima para o donut quando o resultado é positivo; com prejuízo
  // a fatia negativa não existe visualmente, então o card cai de volta na
  // comparação em barras (graficoResultado) nesse caso.
  const graficoResultadoComposicao: BarDatum[] = dre && dre.resultadoOperacional >= 0 ? [
    { label: "Custos Operacionais", value: dre.custos, color: "#F59E0B" },
    { label: "Despesas Operacionais", value: dre.despesas, color: "#EF4444" },
    { label: "Resultado Operacional", value: dre.resultadoOperacional, color: "#22C55E" },
  ] : [];
  const graficoContas: BarDatum[] = dre
    ? dre.linhas.filter((l) => Math.abs(l.valor) > 0).map((l) => ({ label: l.conta.replace(/^\(-\)\s*/, ""), value: Math.abs(l.valor), color: l.valor < 0 ? "#EF4444" : "#0055FF" })).sort((a, b) => b.value - a.value)
    : [];

  return (
    <div className="space-y-8 p-6 text-white">
      <ControladoriaPageHeader title="Dashboard Executivo" subtitle="Visão financeira gerencial — mês corrente, agregada no backend e reconciliada." />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Banknote size={18} />} label="Receita Bruta" value={carregando ? "—" : fmtBRL(dre!.receitaBruta)} accent="#22C55E" />
        <StatTile icon={<TrendingDown size={18} />} label="Despesas" value={carregando ? "—" : fmtBRL(dre!.despesas + dre!.custos)} accent="#EF4444" />
        <StatTile icon={<TrendingUp size={18} />} label="Resultado Operacional" value={carregando ? "—" : fmtBRL(dre!.resultadoOperacional)} accent={dre && dre.resultadoOperacional >= 0 ? "#3C82FF" : "#EF4444"} helpKey="controladoria.resultado_operacional" />
        <StatTile icon={<Sparkles size={18} />} label="Lucro Líquido" value={carregando ? "—" : fmtBRL(dre!.lucroLiquido)} accent={dre && dre.lucroLiquido >= 0 ? "#22C55E" : "#EF4444"} />
        <StatTile icon={<PieChart size={18} />} label="EBITDA" value={carregando ? "—" : fmtBRL(dre!.ebitda)} accent="#A855F7" helpKey="controladoria.ebitda" />
        <StatTile icon={<WalletIcon size={18} />} label="Saldo de Caixa (fim)" value={carregando ? "—" : fmtBRL(fluxo!.saldoFinal)} accent={fluxo && fluxo.saldoFinal >= 0 ? "#22C55E" : "#EF4444"} />
        <StatTile icon={<Percent size={18} />} label="Margem Líquida" value={carregando ? "—" : `${dre!.margemLiquida.toFixed(1)}%`} accent="#F59E0B" helpKey="controladoria.margem_liquida" />
        <StatTile icon={<Ticket size={18} />} label="Ticket Médio" value={carregando ? "—" : fmtBRL(ind!.ticketMedio)} accent="#38BDF8" />

        <StatTile icon={<Scale size={18} />} label="Ponto de Equilíbrio" value={carregando ? "—" : fmtBRL(ind!.pontoEquilibrio)} accent="#38BDF8" />
        <StatTile icon={<Car size={18} />} label="Corridas Finalizadas" value={carregando ? "—" : ind!.corridasFinalizadas} accent="#3C82FF" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={carregando ? "—" : ind!.motoristasAtivos} accent="#22C55E" />
        <StatTile icon={<Landmark size={18} />} label="Receita Líquida" value={carregando ? "—" : fmtBRL(dre!.receitaLiquida)} accent="#A855F7" />
        <StatTile icon={<TrendingUp size={18} />} label="Entradas do Mês" value={carregando ? "—" : fmtBRL(fluxo!.entradas)} accent="#22C55E" />
        <StatTile icon={<TrendingDown size={18} />} label="Saídas do Mês" value={carregando ? "—" : fmtBRL(fluxo!.saidas)} accent="#EF4444" />
      </div>

      <SectionCard title="Receita x Custos + Despesas" description="Proporção entre o que sobrou e o que foi consumido pela operação no mês." accent="#22C55E">
        {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
          <CategoriaBreakdown data={graficoReceitaDespesa} unidade="receita" formatValue={fmtBRL} formatTotal={fmtBRL} emptyLabel="Sem dados no período." />
        )}
      </SectionCard>

      <SectionCard title="Resultado Operacional" description="Como a Receita Líquida se dividiu entre custos, despesas e resultado." helpKey="controladoria.resultado_operacional" accent="#3C82FF">
        {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : dre && dre.resultadoOperacional >= 0 ? (
          <CategoriaBreakdown data={graficoResultadoComposicao} unidade="receita" formatValue={fmtBRL} formatTotal={fmtBRL} emptyLabel="Sem dados no período." />
        ) : (
          <RankBarChart data={graficoResultado} formatValue={fmtBRL} />
        )}
      </SectionCard>

      <SectionCard title="Linhas da DRE" description="Participação de cada conta no total do resultado do mês." accent="#A855F7">
        {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
          <CategoriaBreakdown data={graficoContas} unidade="receita" listaCompleta formatValue={fmtBRL} formatTotal={fmtBRL} emptyLabel="Sem contas para o período." />
        )}
      </SectionCard>
    </div>
  );
};

export default ControladoriaDashboard;
