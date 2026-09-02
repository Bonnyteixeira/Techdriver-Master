import React, { useEffect, useState } from "react";
import {
  Banknote, TrendingDown, TrendingUp, PieChart, Percent, Wallet as WalletIcon, Ticket, Landmark, Sparkles, Scale, Car, Users,
} from "lucide-react";
import { controladoriaMotorService, DreResultado, IndicadoresResultado, FluxoCaixaResultado } from "../../../services/controladoria.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

const ControladoriaDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const agora = new Date();
  const [dre, setDre] = useState<DreResultado | null>(null);
  const [ind, setInd] = useState<IndicadoresResultado | null>(null);
  const [fluxo, setFluxo] = useState<FluxoCaixaResultado | null>(null);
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
  const graficoContas: BarDatum[] = dre
    ? dre.linhas.filter((l) => Math.abs(l.valor) > 0).map((l) => ({ label: l.conta.replace(/^\(-\)\s*/, ""), value: Math.abs(l.valor), color: l.valor < 0 ? "#EF4444" : "#0055FF" })).sort((a, b) => b.value - a.value)
    : [];

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="Dashboard Executivo" subtitle="Visão financeira gerencial — mês corrente, agregada no backend e reconciliada." />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Banknote size={18} />} label="Receita Bruta" value={carregando ? "—" : fmtBRL(dre!.receitaBruta)} accent="text-emerald-400" />
        <StatTile icon={<TrendingDown size={18} />} label="Despesas" value={carregando ? "—" : fmtBRL(dre!.despesas + dre!.custos)} accent="text-red-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Resultado Operacional" value={carregando ? "—" : fmtBRL(dre!.resultadoOperacional)} accent={dre && dre.resultadoOperacional >= 0 ? "text-[#3C82FF]" : "text-red-400"} helpKey="controladoria.resultado_operacional" />
        <StatTile icon={<Sparkles size={18} />} label="Lucro Líquido" value={carregando ? "—" : fmtBRL(dre!.lucroLiquido)} accent={dre && dre.lucroLiquido >= 0 ? "text-emerald-400" : "text-red-400"} />
        <StatTile icon={<PieChart size={18} />} label="EBITDA" value={carregando ? "—" : fmtBRL(dre!.ebitda)} accent="text-purple-400" helpKey="controladoria.ebitda" />
        <StatTile icon={<WalletIcon size={18} />} label="Saldo de Caixa (fim)" value={carregando ? "—" : fmtBRL(fluxo!.saldoFinal)} accent={fluxo && fluxo.saldoFinal >= 0 ? "text-emerald-400" : "text-red-400"} />
        <StatTile icon={<Percent size={18} />} label="Margem Líquida" value={carregando ? "—" : `${dre!.margemLiquida.toFixed(1)}%`} accent="text-amber-400" helpKey="controladoria.margem_liquida" />
        <StatTile icon={<Ticket size={18} />} label="Ticket Médio" value={carregando ? "—" : fmtBRL(ind!.ticketMedio)} accent="text-sky-400" />

        <StatTile icon={<Scale size={18} />} label="Ponto de Equilíbrio" value={carregando ? "—" : fmtBRL(ind!.pontoEquilibrio)} accent="text-sky-400" />
        <StatTile icon={<Car size={18} />} label="Corridas Finalizadas" value={carregando ? "—" : ind!.corridasFinalizadas} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={carregando ? "—" : ind!.motoristasAtivos} accent="text-emerald-400" />
        <StatTile icon={<Landmark size={18} />} label="Receita Líquida" value={carregando ? "—" : fmtBRL(dre!.receitaLiquida)} accent="text-purple-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Entradas do Mês" value={carregando ? "—" : fmtBRL(fluxo!.entradas)} accent="text-emerald-400" />
        <StatTile icon={<TrendingDown size={18} />} label="Saídas do Mês" value={carregando ? "—" : fmtBRL(fluxo!.saidas)} accent="text-red-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita x Custos + Despesas" description="Mês corrente.">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoReceitaDespesa} />}
        </SectionCard>
        <SectionCard title="Resultado Operacional" description="Mês corrente." helpKey="controladoria.resultado_operacional">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoResultado} />}
        </SectionCard>
      </div>

      <SectionCard title="Linhas da DRE" description="Todas as contas do resultado do mês.">
        {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoContas} />}
      </SectionCard>
    </div>
  );
};

export default ControladoriaDashboard;
