import React, { useEffect, useMemo, useState } from "react";
import { Receipt } from "lucide-react";
import {
  receitasManuaisService, ReceitaManual, despesasService, Despesa, configuracoesControladoriaService,
  centrosCustoService, CentroCusto,
} from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatusDespesaBadge, AutomaticaBadge } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";
import { somaDespesasValidas } from "../../calc";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

interface LinhaConta { conta: string; valor: number; indent?: boolean; destaque?: boolean; negativo?: boolean; }

const Dre: React.FC = () => {
  const rede = useRedeVisao();
  const agora = new Date();
  const [mes, setMes] = useState(agora.getMonth());
  const [ano, setAno] = useState(agora.getFullYear());
  const { receitas: automaticas, despesas: despesasAutoTodas, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
  const [manuais, setManuais] = useState<ReceitaManual[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [aliquota, setAliquota] = useState(8);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([receitasManuaisService.list(rede.tenantId), despesasService.list(rede.tenantId), centrosCustoService.list(rede.tenantId), configuracoesControladoriaService.get()])
      .then(([r, d, c, cfg]) => { setManuais(r); setDespesas(d); setCentros(c); setAliquota(cfg.aliquotaPadrao); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const noPeriodo = (iso: string) => { const d = new Date(iso); return d.getMonth() === mes && d.getFullYear() === ano; };

  const receitasAutoPeriodo = useMemo(() => automaticas.filter((r) => noPeriodo(r.data)), [automaticas, mes, ano]);
  const receitasManuaisPeriodo = useMemo(() => manuais.filter((r) => noPeriodo(r.data)), [manuais, mes, ano]);
  const despesasPeriodo = useMemo(() => despesas.filter((d) => d.competencia === `${ano}-${String(mes + 1).padStart(2, "0")}`), [despesas, mes, ano]);
  const despesasAutoPeriodo = useMemo(() => despesasAutoTodas.filter((d) => noPeriodo(d.data)), [despesasAutoTodas, mes, ano]);

  const receitaPorCategoria = useMemo(() => {
    const mapa = new Map<string, number>();
    receitasAutoPeriodo.forEach((r) => mapa.set(r.categoria, (mapa.get(r.categoria) ?? 0) + r.valor));
    const outras = receitasManuaisPeriodo.reduce((s, r) => s + r.valor, 0);
    if (outras > 0) mapa.set("Outras Receitas", (mapa.get("Outras Receitas") ?? 0) + outras);
    return mapa;
  }, [receitasAutoPeriodo, receitasManuaisPeriodo]);

  const receitaBruta = Array.from(receitaPorCategoria.values()).reduce((s, v) => s + v, 0);
  const impostos = receitaBruta * (aliquota / 100);
  const receitaLiquida = receitaBruta - impostos;

  const custosPorCategoria = useMemo(() => {
    const mapa = new Map<string, number>();
    despesasPeriodo.filter((d) => d.status !== "CANCELADO").forEach((d) => mapa.set(d.categoria, (mapa.get(d.categoria) ?? 0) + d.valor));
    despesasAutoPeriodo.forEach((d) => mapa.set(d.categoria, (mapa.get(d.categoria) ?? 0) + d.valor));
    return mapa;
  }, [despesasPeriodo, despesasAutoPeriodo]);

  const custosOperacionais = somaDespesasValidas(despesasPeriodo) + despesasAutoPeriodo.reduce((s, d) => s + d.valor, 0);
  const lucroOperacional = receitaLiquida - custosOperacionais;
  const ebitda = lucroOperacional;
  const lucroLiquido = lucroOperacional;

  const linhas: LinhaConta[] = [
    ...Array.from(receitaPorCategoria.entries()).map(([conta, valor]) => ({ conta, valor, indent: true })),
    { conta: "TOTAL RECEITA BRUTA", valor: receitaBruta, destaque: true },
    { conta: `(-) Impostos (${aliquota}%)`, valor: impostos, negativo: true },
    { conta: "RECEITA LÍQUIDA", valor: receitaLiquida, destaque: true },
    ...Array.from(custosPorCategoria.entries()).map(([conta, valor]) => ({ conta: `(-) ${conta}`, valor, indent: true, negativo: true })),
    { conta: "(-) TOTAL CUSTOS OPERACIONAIS", valor: custosOperacionais, negativo: true },
    { conta: "LUCRO OPERACIONAL", valor: lucroOperacional, destaque: true },
    { conta: "EBITDA", valor: ebitda, destaque: true },
    { conta: "LUCRO LÍQUIDO", valor: lucroLiquido, destaque: true },
  ];

  const nomeCentro = useMemo(() => new Map(centros.map((c) => [c.id, c.nome])), [centros]);
  const despesasOrdenadas = useMemo(() => {
    const manuais = despesasPeriodo.map((d) => ({
      id: d.id, descricao: d.descricao, categoria: d.categoria, centro: (d.centroCustoId && nomeCentro.get(d.centroCustoId)) ?? "—",
      fornecedor: d.fornecedor || "—", vencimento: fmtDate(d.vencimento), valor: d.valor, status: <StatusDespesaBadge status={d.status} />,
    }));
    const automaticas = despesasAutoPeriodo.map((d) => ({
      id: d.id, descricao: d.descricao, categoria: d.categoria, centro: "—", fornecedor: "—", vencimento: "—", valor: d.valor, status: <AutomaticaBadge />,
    }));
    return [...manuais, ...automaticas].sort((a, b) => b.valor - a.valor);
  }, [despesasPeriodo, despesasAutoPeriodo, nomeCentro]);

  const carregando = loading || loadingAuto;

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="DRE Gerencial" subtitle="Demonstrativo de Resultado do Exercício — visão gerencial, atualizada automaticamente." helpKey="controladoria.dre" />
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
      </div>

      <SectionCard title="Demonstrativo de Resultado" description={`${MESES[mes]} / ${ano}${rede.franquiaSelecionadaNome ? ` — ${rede.franquiaSelecionadaNome}` : ""}`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-2.5">Conta</th><th className="px-4 py-2.5 text-right">Valor</th><th className="px-4 py-2.5 text-right">Participação %</th></tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : linhas.map((l, i) => (
                <tr key={i} className={`border-b border-neutral-800 ${l.destaque ? "bg-neutral-900/80" : ""}`}>
                  <td className={`px-4 py-2.5 ${l.destaque ? "font-bold text-white" : l.indent ? "pl-8 text-neutral-400" : "text-neutral-300"}`}>{l.conta}</td>
                  <td className={`px-4 py-2.5 text-right font-mono ${l.destaque ? "font-bold" : ""} ${l.negativo ? "text-red-400" : l.destaque && l.valor < 0 ? "text-red-400" : l.destaque ? "text-emerald-400" : "text-neutral-300"}`}>
                    {l.negativo ? "− " : ""}{fmtBRL(Math.abs(l.valor))}
                  </td>
                  <td className="px-4 py-2.5 text-right text-neutral-500">{receitaBruta > 0 ? `${((Math.abs(l.valor) / receitaBruta) * 100).toFixed(1)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Despesas do Mês" description={`Detalhamento individual — ${MESES[mes]} / ${ano}. ${despesasOrdenadas.length} lançamento(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Despesa</th>
                <th className="px-4 py-2.5">Categoria</th>
                <th className="px-4 py-2.5">Centro de Custo</th>
                <th className="px-4 py-2.5">Fornecedor</th>
                <th className="px-4 py-2.5">Vencimento</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : despesasOrdenadas.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">Nenhuma despesa lançada neste período.</td></tr>
              ) : despesasOrdenadas.map((d) => (
                <tr key={d.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><Receipt size={13} className="text-neutral-500" /> {d.descricao}</span></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.categoria}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.centro}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.fornecedor}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.vencimento}</td>
                  <td className="px-4 py-2.5 align-middle">{d.status}</td>
                  <td className="px-4 py-2.5 align-middle text-right font-mono font-semibold text-red-400">{fmtBRL(d.valor)}</td>
                </tr>
              ))}
            </tbody>
            {despesasOrdenadas.length > 0 && (
              <tfoot>
                <tr className="bg-neutral-900/80">
                  <td colSpan={6} className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">Total do Período</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-red-400">{fmtBRL(custosOperacionais)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Dre;
