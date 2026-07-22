import React, { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail, corpoEmailTabela } from "../../../../lib/reportShare";
import {
  receitasManuaisService, ReceitaManual, despesasService, Despesa,
  centrosCustoService, CentroCusto, configuracoesControladoriaService,
} from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";
import { calcularDRE, somaDespesasValidas } from "../../calc";

type TipoRelatorio = "RECEITAS" | "DESPESAS" | "DRE" | "FLUXO_CAIXA" | "INDICADORES" | "CENTROS_CUSTO";
const TIPOS: { value: TipoRelatorio; label: string }[] = [
  { value: "RECEITAS", label: "Receitas" },
  { value: "DESPESAS", label: "Despesas" },
  { value: "DRE", label: "DRE" },
  { value: "FLUXO_CAIXA", label: "Fluxo de Caixa" },
  { value: "INDICADORES", label: "Indicadores" },
  { value: "CENTROS_CUSTO", label: "Centros de Custos" },
];

const Relatorios: React.FC = () => {
  const rede = useRedeVisao();
  const [tipo, setTipo] = useState<TipoRelatorio>("RECEITAS");
  const { receitas: automaticas, despesas: despesasAuto, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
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

  const nomeCentro = useMemo(() => new Map(centros.map((c) => [c.id, c.nome])), [centros]);

  const relatorio = useMemo(() => {
    switch (tipo) {
      case "RECEITAS": {
        const auto = automaticas.map((r) => [r.descricao, r.categoria, "—", fmtBRL(r.valor), fmtDate(r.data), r.origem]);
        const man = manuais.map((r) => [r.descricao, r.categoria, (r.centroCustoId && nomeCentro.get(r.centroCustoId)) ?? "—", fmtBRL(r.valor), fmtDate(r.data), "Manual"]);
        return { titulo: "Relatório de Receitas", header: ["Descrição", "Categoria", "Centro de Custo", "Valor", "Data", "Origem"], rows: [...auto, ...man] };
      }
      case "DESPESAS": {
        const man = despesas.map((d) => [d.descricao, d.categoria, (d.centroCustoId && nomeCentro.get(d.centroCustoId)) ?? "—", fmtBRL(d.valor), fmtDate(d.vencimento), d.status]);
        const auto = despesasAuto.map((d) => [d.descricao, d.categoria, "—", fmtBRL(d.valor), fmtDate(d.data), "Automática"]);
        return { titulo: "Relatório de Despesas", header: ["Descrição", "Categoria", "Centro de Custo", "Valor", "Vencimento", "Status"], rows: [...man, ...auto] };
      }
      case "DRE": {
        const receitaBruta = automaticas.reduce((s, r) => s + r.valor, 0) + manuais.reduce((s, r) => s + r.valor, 0);
        const custos = somaDespesasValidas(despesas) + despesasAuto.reduce((s, d) => s + d.valor, 0);
        const dre = calcularDRE(receitaBruta, aliquota, custos);
        return {
          titulo: "DRE Gerencial", header: ["Conta", "Valor"],
          rows: [
            ["Receita Bruta", fmtBRL(dre.receitaBruta)], [`Impostos (${aliquota}%)`, fmtBRL(dre.impostos)], ["Receita Líquida", fmtBRL(dre.receitaLiquida)],
            ["Custos Operacionais", fmtBRL(dre.custosOperacionais)], ["Lucro Operacional", fmtBRL(dre.lucroOperacional)], ["EBITDA", fmtBRL(dre.ebitda)], ["Lucro Líquido", fmtBRL(dre.lucroLiquido)],
          ] as (string | number)[][],
        };
      }
      case "FLUXO_CAIXA": {
        const entradas = [...automaticas.map((r) => ({ data: r.data, descricao: r.descricao, valor: r.valor, tipo: "Entrada" })), ...manuais.map((r) => ({ data: r.data, descricao: r.descricao, valor: r.valor, tipo: "Entrada" }))];
        const saidas = [
          ...despesas.filter((d) => d.status === "PAGO" && d.dataPagamento).map((d) => ({ data: d.dataPagamento!, descricao: d.descricao, valor: d.valor, tipo: "Saída" })),
          ...despesasAuto.map((d) => ({ data: d.data, descricao: d.descricao, valor: d.valor, tipo: "Saída" })),
        ];
        const todos = [...entradas, ...saidas].sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime());
        return { titulo: "Fluxo de Caixa", header: ["Data", "Descrição", "Tipo", "Valor"], rows: todos.map((t) => [fmtDate(t.data), t.descricao, t.tipo, fmtBRL(t.valor)]) };
      }
      case "INDICADORES": {
        const receitaBruta = automaticas.reduce((s, r) => s + r.valor, 0) + manuais.reduce((s, r) => s + r.valor, 0);
        const custos = somaDespesasValidas(despesas) + despesasAuto.reduce((s, d) => s + d.valor, 0);
        const dre = calcularDRE(receitaBruta, aliquota, custos);
        return { titulo: "Indicadores Financeiros", header: ["Indicador", "Valor"], rows: [["Margem Líquida", `${dre.margemLiquida.toFixed(1)}%`], ["EBITDA", fmtBRL(dre.ebitda)], ["Resultado Operacional", fmtBRL(dre.lucroOperacional)], ["Ponto de Equilíbrio", fmtBRL(custos)]] as (string | number)[][] };
      }
      case "CENTROS_CUSTO": {
        const mapa = new Map<string, { receitas: number; despesas: number }>();
        manuais.forEach((r) => { if (!r.centroCustoId) return; const a = mapa.get(r.centroCustoId) ?? { receitas: 0, despesas: 0 }; a.receitas += r.valor; mapa.set(r.centroCustoId, a); });
        despesas.filter((d) => d.status !== "CANCELADO").forEach((d) => { if (!d.centroCustoId) return; const a = mapa.get(d.centroCustoId) ?? { receitas: 0, despesas: 0 }; a.despesas += d.valor; mapa.set(d.centroCustoId, a); });
        return { titulo: "Relatório de Centros de Custos", header: ["Centro de Custo", "Receitas", "Despesas", "Resultado"], rows: centros.map((c) => { const r = mapa.get(c.id) ?? { receitas: 0, despesas: 0 }; return [c.nome, fmtBRL(r.receitas), fmtBRL(r.despesas), fmtBRL(r.receitas - r.despesas)]; }) };
      }
    }
  }, [tipo, automaticas, despesasAuto, manuais, despesas, centros, nomeCentro, aliquota]);

  const carregando = loading || loadingAuto;

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader
        title="Relatórios"
        subtitle="Central de relatórios gerenciais — Receitas, Despesas, DRE, Fluxo de Caixa, Indicadores e Centros de Custos."
        actions={<button onClick={imprimirRelatorio} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><Printer size={13} /> Imprimir</button>}
      />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <SectionCard
        title={relatorio.titulo}
        actions={
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoRelatorio)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]">
            {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        }
      >
        <div className="mb-3.5 flex flex-wrap gap-2">
          <button onClick={() => exportarCsv(relatorio.titulo, relatorio.header, relatorio.rows)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><Download size={13} /> CSV</button>
          <button onClick={() => exportarExcel(relatorio.titulo, relatorio.header, relatorio.rows)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><FileSpreadsheet size={13} /> Excel</button>
          <button onClick={() => void exportarPdf(relatorio.titulo, relatorio.titulo, relatorio.header, relatorio.rows)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><FileText size={13} /> PDF</button>
          <button onClick={() => compartilharRelatorioPorEmail(relatorio.titulo, corpoEmailTabela(relatorio.titulo, relatorio.header, relatorio.rows))} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><Mail size={13} /> E-mail</button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>{relatorio.header.map((h) => <th key={h} className="px-4 py-2.5">{h}</th>)}</tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={relatorio.header.length} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : relatorio.rows.length === 0 ? (
                <tr><td colSpan={relatorio.header.length} className="px-4 py-8 text-center text-neutral-400">Sem dados para este relatório.</td></tr>
              ) : relatorio.rows.map((row, i) => (
                <tr key={i} className="border-b border-neutral-800">
                  {row.map((cell, j) => <td key={j} className={`px-4 py-2.5 ${j === 0 ? "font-semibold text-white" : "text-neutral-400"}`}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Relatorios;
