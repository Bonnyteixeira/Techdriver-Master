import React, { useEffect, useMemo, useState } from "react";
import { Percent, PieChart, TrendingUp, Scale, Ticket, Car, Users, Building2 } from "lucide-react";
import { estatisticasCorridas, CorridasStats } from "../../../../services/corridas.service";
import { listarMotoristas } from "../../../../services/motoristas.service";
import { receitasManuaisService, ReceitaManual, despesasService, Despesa, centrosCustoService, CentroCusto, configuracoesControladoriaService } from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";
import { calcularDRE, somaDespesasValidas } from "../../calc";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";

const Indicadores: React.FC = () => {
  const rede = useRedeVisao();
  const { receitas: automaticas, despesas: despesasAuto, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
  const [manuais, setManuais] = useState<ReceitaManual[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [stats, setStats] = useState<CorridasStats | null>(null);
  const [motoristasAtivos, setMotoristasAtivos] = useState(0);
  const [aliquota, setAliquota] = useState(8);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      receitasManuaisService.list(rede.tenantId),
      despesasService.list(rede.tenantId),
      centrosCustoService.list(rede.tenantId),
      estatisticasCorridas(rede.tenantId),
      listarMotoristas({ tenantId: rede.tenantId, status: "ATIVO", limit: 1 }),
      configuracoesControladoriaService.get(),
    ]).then(([r, d, c, st, mot, cfg]) => { setManuais(r); setDespesas(d); setCentros(c); setStats(st); setMotoristasAtivos(mot.meta.total); setAliquota(cfg.aliquotaPadrao); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const receitaBrutaTotal = automaticas.reduce((s, r) => s + r.valor, 0) + manuais.reduce((s, r) => s + r.valor, 0);
  const custosTotal = somaDespesasValidas(despesas) + despesasAuto.reduce((s, d) => s + d.valor, 0);
  const dre = calcularDRE(receitaBrutaTotal, aliquota, custosTotal);

  const ticketMedio = stats && stats.finalizadas > 0 ? stats.receitaTotal / stats.finalizadas : 0;
  const receitaPorMotorista = motoristasAtivos > 0 ? receitaBrutaTotal / motoristasAtivos : 0;
  const receitaPorCorrida = stats && stats.finalizadas > 0 ? receitaBrutaTotal / stats.finalizadas : 0;
  const pontoEquilibrio = custosTotal;

  const graficoFranquias: BarDatum[] = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return [];
    const mapa = new Map<string, number>();
    automaticas.forEach((r) => { const nome = rede.tenants.find((t) => t.id === r.tenantId)?.name ?? "Franquia"; mapa.set(nome, (mapa.get(nome) ?? 0) + r.valor); });
    return Array.from(mapa.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [automaticas, rede.isMaster, rede.tenantId, rede.tenants]);

  const graficoDespesaCentro: BarDatum[] = useMemo(() => {
    const nomeCentro = new Map(centros.map((c) => [c.id, c.nome]));
    const mapa = new Map<string, number>();
    despesas.filter((d) => d.status !== "CANCELADO").forEach((d) => {
      const nome = (d.centroCustoId && nomeCentro.get(d.centroCustoId)) ?? "Sem Centro de Custo";
      mapa.set(nome, (mapa.get(nome) ?? 0) + d.valor);
    });
    return Array.from(mapa.entries()).map(([label, value]) => ({ label, value, color: "#EF4444" })).sort((a, b) => b.value - a.value);
  }, [despesas, centros]);

  const carregando = loading || loadingAuto;

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="Indicadores" subtitle="Painel executivo de indicadores financeiros e operacionais." />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Percent size={18} />} label="Margem Líquida" value={carregando ? "—" : `${dre.margemLiquida.toFixed(1)}%`} accent="text-amber-400" helpKey="controladoria.margem_liquida" />
        <StatTile icon={<PieChart size={18} />} label="EBITDA" value={carregando ? "—" : fmtBRL(dre.ebitda)} accent="text-purple-400" helpKey="controladoria.ebitda" />
        <StatTile icon={<TrendingUp size={18} />} label="Resultado Operacional" value={carregando ? "—" : fmtBRL(dre.lucroOperacional)} accent={dre.lucroOperacional >= 0 ? "text-emerald-400" : "text-red-400"} helpKey="controladoria.resultado_operacional" />
        <StatTile icon={<Scale size={18} />} label="Ponto de Equilíbrio" value={carregando ? "—" : fmtBRL(pontoEquilibrio)} accent="text-sky-400" />
        <StatTile icon={<Ticket size={18} />} label="Ticket Médio" value={carregando ? "—" : fmtBRL(ticketMedio)} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Receita por Motorista" value={carregando ? "—" : fmtBRL(receitaPorMotorista)} accent="text-emerald-400" />
        <StatTile icon={<Car size={18} />} label="Receita por Corrida" value={carregando ? "—" : fmtBRL(receitaPorCorrida)} accent="text-sky-400" />
        <StatTile icon={<Building2 size={18} />} label="Despesas por Centro" value={carregando ? "—" : fmtBRL(custosTotal)} accent="text-red-400" />
      </div>

      {rede.isMaster && !rede.tenantId && (
        <SectionCard title="Receita por Franquia">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquias} />}
        </SectionCard>
      )}

      <SectionCard title="Despesas por Centro de Custo">
        {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoDespesaCentro} />}
      </SectionCard>
    </div>
  );
};

export default Indicadores;
