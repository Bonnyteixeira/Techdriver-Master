import React, { useEffect, useState } from "react";
import { Percent, PieChart, TrendingUp, Scale, Ticket, Car, Users, Landmark } from "lucide-react";
import { controladoriaMotorService, IndicadoresResultado, RegimeContabil } from "../../../../services/controladoria.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../../components/shared";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const Indicadores: React.FC = () => {
  const rede = useRedeVisao();
  const agora = new Date();
  const [mes, setMes] = useState(agora.getMonth());
  const [ano, setAno] = useState(agora.getFullYear());
  const [regime, setRegime] = useState<RegimeContabil>("competencia");
  const [ind, setInd] = useState<IndicadoresResultado | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    controladoriaMotorService.indicadores(ano, mes + 1, regime, rede.tenantId)
      .then(setInd).finally(() => setLoading(false));
  }, [ano, mes, regime, rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="Indicadores" subtitle="Painel executivo — mesmo período e regime da DRE oficial." />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Mês</label>
          <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Ano</label>
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {[agora.getFullYear(), agora.getFullYear() - 1, agora.getFullYear() - 2].map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Regime</label>
          <select value={regime} onChange={(e) => setRegime(e.target.value as RegimeContabil)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="competencia">Competência</option>
            <option value="caixa">Caixa</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Percent size={18} />} label="Margem Líquida" value={loading || !ind ? "—" : `${ind.margemLiquida.toFixed(1)}%`} accent="text-amber-400" helpKey="controladoria.margem_liquida" />
        <StatTile icon={<Percent size={18} />} label="Margem Operacional" value={loading || !ind ? "—" : `${ind.margemOperacional.toFixed(1)}%`} accent="text-amber-400" />
        <StatTile icon={<PieChart size={18} />} label="EBITDA" value={loading || !ind ? "—" : fmtBRL(ind.ebitda)} accent="text-purple-400" helpKey="controladoria.ebitda" />
        <StatTile icon={<TrendingUp size={18} />} label="Resultado Operacional" value={loading || !ind ? "—" : fmtBRL(ind.resultadoOperacional)} accent={ind && ind.resultadoOperacional >= 0 ? "text-emerald-400" : "text-red-400"} helpKey="controladoria.resultado_operacional" />
        <StatTile icon={<Scale size={18} />} label="Ponto de Equilíbrio" value={loading || !ind ? "—" : fmtBRL(ind.pontoEquilibrio)} accent="text-sky-400" />
        <StatTile icon={<Ticket size={18} />} label="Ticket Médio" value={loading || !ind ? "—" : fmtBRL(ind.ticketMedio)} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Receita por Motorista" value={loading || !ind ? "—" : fmtBRL(ind.receitaPorMotorista)} accent="text-emerald-400" />
        <StatTile icon={<Landmark size={18} />} label="Receita Líquida" value={loading || !ind ? "—" : fmtBRL(ind.receitaLiquida)} accent="text-purple-400" />
        <StatTile icon={<Car size={18} />} label="Corridas Finalizadas" value={loading || !ind ? "—" : ind.corridasFinalizadas} accent="text-sky-400" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={loading || !ind ? "—" : ind.motoristasAtivos} accent="text-emerald-400" />
      </div>

      <SectionCard title="Como estes indicadores são calculados">
        <p className="text-sm text-neutral-400">
          Todos os valores vêm do mesmo motor de agregação da DRE (backend, SQL), no período <b>{MESES[mes]}/{ano}</b> e regime de <b>{regime}</b>.
          Nenhum é recalculado no navegador — Dashboard, DRE, Indicadores e Relatórios mostram exatamente os mesmos números para o mesmo período/regime.
        </p>
      </SectionCard>
    </div>
  );
};

export default Indicadores;
