import React, { useEffect, useMemo, useState } from "react";
import {
  Banknote, TrendingDown, TrendingUp, PieChart, Percent, Wallet as WalletIcon, Ticket, Landmark,
  CalendarCheck, Clock3, Sparkles, FileWarning, FileClock, Building2,
} from "lucide-react";
import { estatisticasCorridas, CorridasStats } from "../../../services/corridas.service";
import { receitasManuaisService, ReceitaManual, despesasService, Despesa, configuracoesControladoriaService } from "../../../services/controladoria-mock.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../components/shared";
import { useReceitasAutomaticas } from "../hooks";
import { calcularDRE, somaDespesasValidas } from "../calc";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

function isNesteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}

const ControladoriaDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const { receitas: receitasAuto, despesas: despesasAutoTodas, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
  const [receitasManuais, setReceitasManuais] = useState<ReceitaManual[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [stats, setStats] = useState<CorridasStats | null>(null);
  const [aliquota, setAliquota] = useState(8);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      receitasManuaisService.list(rede.tenantId),
      despesasService.list(rede.tenantId),
      estatisticasCorridas(rede.tenantId),
      configuracoesControladoriaService.get(),
    ]).then(([rm, d, st, cfg]) => { setReceitasManuais(rm); setDespesas(d); setStats(st); setAliquota(cfg.aliquotaPadrao); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const carregando = loading || loadingAuto;

  const receitaAutoMes = receitasAuto.filter((r) => isNesteMes(r.data));
  const receitaManualMes = receitasManuais.filter((r) => isNesteMes(r.data));
  const despesaMes = despesas.filter((d) => isNesteMes(d.competencia + "-01"));
  const despesaAutoMes = despesasAutoTodas.filter((d) => isNesteMes(d.data));

  const receitaMesTotal = receitaAutoMes.reduce((s, r) => s + r.valor, 0) + receitaManualMes.reduce((s, r) => s + r.valor, 0);
  const despesaMesTotal = somaDespesasValidas(despesaMes) + despesaAutoMes.reduce((s, d) => s + d.valor, 0);
  const dre = calcularDRE(receitaMesTotal, aliquota, despesaMesTotal);

  const fluxoCaixa = receitaMesTotal - despesaMesTotal;
  const ticketMedio = stats && stats.finalizadas > 0 ? (stats.receitaTotal / stats.finalizadas) : 0;

  const royaltiesRecebidos = receitasAuto.filter((r) => r.origem === "Royalties").reduce((s, r) => s + r.valor, 0);
  const assinaturasAtivas = receitasAuto.filter((r) => r.origem === "Assinaturas").length;
  const diariasRecebidas = receitasAuto.filter((r) => r.origem === "Diárias").reduce((s, r) => s + r.valor, 0);
  const receitasExtras = receitasManuais.reduce((s, r) => s + r.valor, 0);
  const despesasPendentes = despesas.filter((d) => d.status === "PENDENTE" || d.status === "VENCIDO").length;
  const contasAPagar = despesas.filter((d) => d.status === "PENDENTE" || d.status === "VENCIDO").reduce((s, d) => s + d.valor, 0);

  const graficoReceitaDespesa: BarDatum[] = [
    { label: "Receita", value: receitaMesTotal, color: "#10B981" },
    { label: "Despesa", value: despesaMesTotal, color: "#EF4444" },
  ];

  const graficoResultado: BarDatum[] = [
    { label: "Receita Líquida", value: dre.receitaLiquida, color: "#3C82FF" },
    { label: "Custos", value: dre.custosOperacionais, color: "#F59E0B" },
    { label: "Lucro Operacional", value: dre.lucroOperacional, color: dre.lucroOperacional >= 0 ? "#10B981" : "#EF4444" },
  ];

  const graficoReceitaCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    receitasAuto.forEach((r) => contagem.set(r.categoria, (contagem.get(r.categoria) ?? 0) + r.valor));
    receitasManuais.forEach((r) => contagem.set(r.categoria, (contagem.get(r.categoria) ?? 0) + r.valor));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [receitasAuto, receitasManuais]);

  const graficoDespesaCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    despesas.filter((d) => d.status !== "CANCELADO").forEach((d) => contagem.set(d.categoria, (contagem.get(d.categoria) ?? 0) + d.valor));
    despesasAutoTodas.forEach((d) => contagem.set(d.categoria, (contagem.get(d.categoria) ?? 0) + d.valor));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#EF4444" })).sort((a, b) => b.value - a.value);
  }, [despesas, despesasAutoTodas]);

  const graficoFranquias: BarDatum[] = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return [];
    const contagem = new Map<string, number>();
    receitasAuto.forEach((r) => {
      const nome = rede.tenants.find((t) => t.id === r.tenantId)?.name ?? "Franquia";
      contagem.set(nome, (contagem.get(nome) ?? 0) + r.valor);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [receitasAuto, rede.isMaster, rede.tenantId, rede.tenants]);

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="Dashboard Executivo" subtitle="Visão financeira estratégica e gerencial da operação — Matriz e Franquias." />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Banknote size={18} />} label="Receita do Mês" value={carregando ? "—" : fmtBRL(receitaMesTotal)} accent="text-emerald-400" />
        <StatTile icon={<TrendingDown size={18} />} label="Despesas do Mês" value={carregando ? "—" : fmtBRL(despesaMesTotal)} accent="text-red-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Lucro Operacional" value={carregando ? "—" : fmtBRL(dre.lucroOperacional)} accent={dre.lucroOperacional >= 0 ? "text-[#3C82FF]" : "text-red-400"} />
        <StatTile icon={<Sparkles size={18} />} label="Lucro Líquido" value={carregando ? "—" : fmtBRL(dre.lucroLiquido)} accent={dre.lucroLiquido >= 0 ? "text-emerald-400" : "text-red-400"} />
        <StatTile icon={<PieChart size={18} />} label="EBITDA" value={carregando ? "—" : fmtBRL(dre.ebitda)} accent="text-purple-400" helpKey="controladoria.ebitda" />
        <StatTile icon={<WalletIcon size={18} />} label="Fluxo de Caixa" value={carregando ? "—" : fmtBRL(fluxoCaixa)} accent={fluxoCaixa >= 0 ? "text-emerald-400" : "text-red-400"} />
        <StatTile icon={<Percent size={18} />} label="Margem Líquida" value={carregando ? "—" : `${dre.margemLiquida.toFixed(1)}%`} accent="text-amber-400" helpKey="controladoria.margem_liquida" />
        <StatTile icon={<Ticket size={18} />} label="Ticket Médio" value={carregando ? "—" : fmtBRL(ticketMedio)} accent="text-sky-400" />

        <StatTile icon={<Landmark size={18} />} label="Royalties Recebidos" value={carregando ? "—" : fmtBRL(royaltiesRecebidos)} accent="text-purple-400" />
        <StatTile icon={<CalendarCheck size={18} />} label="Assinaturas Ativas" value={carregando ? "—" : assinaturasAtivas} accent="text-emerald-400" />
        <StatTile icon={<Clock3 size={18} />} label="Diárias Recebidas" value={carregando ? "—" : fmtBRL(diariasRecebidas)} accent="text-sky-400" />
        <StatTile icon={<Building2 size={18} />} label="Receitas Extras" value={carregando ? "—" : fmtBRL(receitasExtras)} accent="text-[#3C82FF]" />
        <StatTile icon={<FileWarning size={18} />} label="Despesas Pendentes" value={carregando ? "—" : despesasPendentes} accent="text-amber-400" />
        <StatTile icon={<FileClock size={18} />} label="Contas a Pagar" value={carregando ? "—" : fmtBRL(contasAPagar)} accent="text-red-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita x Despesa" description="Mês atual.">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoReceitaDespesa} />}
        </SectionCard>
        <SectionCard title="Resultado Operacional" description="Mês atual." helpKey="controladoria.resultado_operacional">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoResultado} />}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receitas por Categoria">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoReceitaCategoria} />}
        </SectionCard>
        <SectionCard title="Despesas por Categoria">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoDespesaCategoria} />}
        </SectionCard>
      </div>

      {rede.isMaster && !rede.tenantId && (
        <SectionCard title="Comparativo entre Franquias" description="Receita total (automática) por franquia.">
          {carregando ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquias} />}
        </SectionCard>
      )}
    </div>
  );
};

export default ControladoriaDashboard;
