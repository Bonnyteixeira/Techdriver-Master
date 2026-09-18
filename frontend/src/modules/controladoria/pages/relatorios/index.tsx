import React, { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail, corpoEmailTabela } from "../../../../lib/reportShare";
import {
  receitasManuaisService, ReceitaManual, despesasService, Despesa,
  centrosCustoService, CentroCusto,
} from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";
import { controladoriaMotorService, DreResultado, IndicadoresResultado, FluxoCaixaResultado } from "../../../../services/controladoria.service";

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
  const [loading, setLoading] = useState(true);
  // FASE 2 — DRE / Indicadores / Fluxo dos relatórios vêm do MESMO motor de
  // agregação da tela de DRE (backend, SQL, mês corrente, competência) —
  // bloqueador C25: o relatório exportado passa a bater com a tela.
  const agora = new Date();
  const [motorDre, setMotorDre] = useState<DreResultado | null>(null);
  const [motorInd, setMotorInd] = useState<IndicadoresResultado | null>(null);
  const [motorFluxo, setMotorFluxo] = useState<FluxoCaixaResultado | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      receitasManuaisService.list(rede.tenantId), despesasService.list(rede.tenantId), centrosCustoService.list(rede.tenantId),
      controladoriaMotorService.dre(agora.getFullYear(), agora.getMonth() + 1, "competencia", rede.tenantId).catch(() => null),
      controladoriaMotorService.indicadores(agora.getFullYear(), agora.getMonth() + 1, "competencia", rede.tenantId).catch(() => null),
      controladoriaMotorService.fluxoCaixa(agora.getFullYear(), agora.getMonth() + 1, rede.tenantId).catch(() => null),
    ])
      .then(([r, d, c, dre, ind, fl]) => { setManuais(r); setDespesas(d); setCentros(c); setMotorDre(dre); setMotorInd(ind); setMotorFluxo(fl); })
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
        const d = motorDre;
        return {
          titulo: `DRE Gerencial${d ? ` — ${d.periodo} (${d.regime})` : ""}`, header: ["Conta", "Valor"],
          rows: (d ? [
            ...d.linhas.map((l) => [l.conta, `${l.valor < 0 ? "− " : ""}${fmtBRL(Math.abs(l.valor))}`]),
            ["RECEITA BRUTA", fmtBRL(d.receitaBruta)],
            [`(-) Deduções (impostos ${d.aliquotaImpostos}% + estornos)`, fmtBRL(d.deducoes)],
            ["RECEITA LÍQUIDA", fmtBRL(d.receitaLiquida)],
            ["(-) Custos operacionais", fmtBRL(d.custos)],
            ["(-) Despesas operacionais", fmtBRL(d.despesas)],
            ["RESULTADO OPERACIONAL", fmtBRL(d.resultadoOperacional)],
            ["EBITDA", fmtBRL(d.ebitda)],
            ["LUCRO LÍQUIDO", fmtBRL(d.lucroLiquido)],
          ] : []) as (string | number)[][],
        };
      }
      case "FLUXO_CAIXA": {
        const f = motorFluxo;
        return {
          titulo: `Fluxo de Caixa${f ? ` — ${f.periodo}` : ""}`, header: ["Grupo", "Descrição", "Valor"],
          rows: (f ? [
            ["Saldo inicial", "Acumulado até o início do mês", fmtBRL(f.saldoInicial)],
            ...f.linhas.map((l) => [l.grupo === "ENTRADA" ? "Entrada" : "Saída", l.descricao, `${l.valor < 0 ? "− " : ""}${fmtBRL(Math.abs(l.valor))}`]),
            ["Saldo final", "Saldo inicial + entradas − saídas", fmtBRL(f.saldoFinal)],
          ] : []) as (string | number)[][],
        };
      }
      case "INDICADORES": {
        const i = motorInd;
        return {
          titulo: `Indicadores Financeiros${i ? ` — ${i.periodo} (${i.regime})` : ""}`, header: ["Indicador", "Valor"],
          rows: (i ? [
            ["Margem Líquida", `${i.margemLiquida.toFixed(1)}%`],
            ["Margem Operacional", `${i.margemOperacional.toFixed(1)}%`],
            ["EBITDA", fmtBRL(i.ebitda)],
            ["Resultado Operacional", fmtBRL(i.resultadoOperacional)],
            ["Ponto de Equilíbrio", fmtBRL(i.pontoEquilibrio)],
            ["Ticket Médio", fmtBRL(i.ticketMedio)],
            ["Receita por Motorista", fmtBRL(i.receitaPorMotorista)],
            ["Corridas Finalizadas", String(i.corridasFinalizadas)],
            ["Motoristas Ativos", String(i.motoristasAtivos)],
          ] : []) as (string | number)[][],
        };
      }
      case "CENTROS_CUSTO": {
        const mapa = new Map<string, { receitas: number; despesas: number }>();
        manuais.forEach((r) => { if (!r.centroCustoId) return; const a = mapa.get(r.centroCustoId) ?? { receitas: 0, despesas: 0 }; a.receitas += r.valor; mapa.set(r.centroCustoId, a); });
        despesas.filter((d) => d.status !== "CANCELADO").forEach((d) => { if (!d.centroCustoId) return; const a = mapa.get(d.centroCustoId) ?? { receitas: 0, despesas: 0 }; a.despesas += d.valor; mapa.set(d.centroCustoId, a); });
        return { titulo: "Relatório de Centros de Custos", header: ["Centro de Custo", "Receitas", "Despesas", "Resultado"], rows: centros.map((c) => { const r = mapa.get(c.id) ?? { receitas: 0, despesas: 0 }; return [c.nome, fmtBRL(r.receitas), fmtBRL(r.despesas), fmtBRL(r.receitas - r.despesas)]; }) };
      }
    }
  }, [tipo, automaticas, despesasAuto, manuais, despesas, centros, nomeCentro, motorDre, motorInd, motorFluxo]);

  const carregando = loading || loadingAuto;

  return (
    <div className="space-y-6 p-6 text-white">
      <ControladoriaPageHeader
        title="Relatórios"
        subtitle="Central de relatórios gerenciais — Receitas, Despesas, DRE, Fluxo de Caixa, Indicadores e Centros de Custos."
        actions={<button onClick={imprimirRelatorio} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><Printer size={13} /> Imprimir</button>}
      />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <SectionCard
        title={relatorio.titulo}
        accent="#3C82FF"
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
