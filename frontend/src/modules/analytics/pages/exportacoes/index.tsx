import React, { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, ImageOff, Table, Printer, Mail } from "lucide-react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getExecutivo, ExecutivoData, getFinanceiroReal, FinanceiroRealData } from "../../../../services/analytics.service";
import { auditoriaAnalyticsService } from "../../../../services/analytics-mock.service";
import { despesasService } from "../../../../services/controladoria-mock.service";
import { fmtBRL } from "../../../../lib/utils";
import { imprimirRelatorio, compartilharRelatorioPorEmail, corpoEmailTabela } from "../../../../lib/reportShare";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

interface RelatorioDef {
  titulo: string;
  descricao: string;
  header: string[];
  rows: (string | number)[][];
  arquivo: string;
}

const ExportacoesPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [executivo, setExecutivo] = useState<ExecutivoData | null>(null);
  const [financeiro, setFinanceiro] = useState<FinanceiroRealData | null>(null);
  const [despesasTotal, setDespesasTotal] = useState(0);
  const [impostos, setImpostos] = useState(0);
  const [inadimplencia, setInadimplencia] = useState(0);

  useEffect(() => {
    setLoading(true);
    Promise.all([getExecutivo(rede.tenantId), getFinanceiroReal(rede.tenantId), despesasService.list(rede.tenantId)])
      .then(([e, f, desp]) => {
        setExecutivo(e); setFinanceiro(f);
        const pagas = desp.filter((d) => d.status === "PAGO");
        setDespesasTotal(pagas.reduce((acc, d) => acc + d.valor, 0));
        setImpostos(pagas.filter((d) => d.categoria.toLowerCase().includes("imposto")).reduce((acc, d) => acc + d.valor, 0));
        setInadimplencia(desp.filter((d) => d.status === "VENCIDO").reduce((acc, d) => acc + d.valor, 0));
      })
      .finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const registrar = (nomeRelatorio: string, formato: string) => {
    void auditoriaAnalyticsService.registrar({
      tenantId: rede.tenantId, autor: "Usuário Atual",
      acao: `Exportação (${formato})`, modulo: "Exportações", registroAfetado: nomeRelatorio,
    });
  };

  const relatorios: RelatorioDef[] = executivo && financeiro ? [
    {
      titulo: "Relatório Executivo",
      descricao: "Indicadores estratégicos consolidados do Dashboard Executivo.",
      arquivo: "analytics-relatorio-executivo",
      header: ["Indicador", "Valor"],
      rows: [
        ["Corridas Hoje", executivo.corridasHoje], ["Corridas no Mês", executivo.corridasMes],
        ["Motoristas Ativos", executivo.motoristasAtivos], ["Motoristas Online", executivo.motoristasOnline],
        ["Passageiros Ativos", executivo.passageirosAtivos], ["Receita Bruta", fmtBRL(executivo.receitaBruta)],
        ["Receita Líquida", fmtBRL(executivo.receitaLiquida)], ["Ticket Médio", fmtBRL(executivo.ticketMedio)],
        ["Taxa de Aceitação", `${executivo.taxaAceitacao.toFixed(1)}%`], ["Taxa de Cancelamento", `${executivo.taxaCancelamento.toFixed(1)}%`],
      ],
    },
    {
      titulo: "Relatório Financeiro",
      descricao: "DRE simplificado — receita, despesas, impostos e lucro operacional.",
      arquivo: "analytics-relatorio-financeiro",
      header: ["Linha", "Valor"],
      rows: (() => {
        const lucroOperacional = financeiro.receitaLiquida - despesasTotal;
        const margemOperacional = financeiro.receitaBruta ? (lucroOperacional / financeiro.receitaBruta) * 100 : 0;
        return [
          ["Receita Bruta", fmtBRL(financeiro.receitaBruta)], ["Receita Líquida", fmtBRL(financeiro.receitaLiquida)],
          ["Despesas", fmtBRL(despesasTotal)], ["Impostos", fmtBRL(impostos)],
          ["Lucro Operacional", fmtBRL(lucroOperacional)], ["Margem Operacional", `${margemOperacional.toFixed(1)}%`],
          ["Inadimplência", fmtBRL(inadimplencia)],
        ];
      })(),
    },
  ] : [];

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader
        title="Exportações"
        subtitle="Exporte os relatórios do Analytics em CSV, Excel, PDF ou como Relatório Executivo."
        actions={<button onClick={imprimirRelatorio} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>}
      />
      <AnalyticsTopNav />

      {loading ? (
        <p className="py-8 text-center text-sm text-neutral-500">Carregando relatórios...</p>
      ) : relatorios.map((r) => (
        <SectionCard key={r.arquivo} title={r.titulo} description={r.descricao}>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => { exportarCsv(r.arquivo, r.header, r.rows); registrar(r.titulo, "CSV"); }}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
            >
              <FileSpreadsheet size={15} /> CSV
            </button>
            <button
              onClick={() => { exportarExcel(r.arquivo, r.header, r.rows); registrar(r.titulo, "Excel"); }}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
            >
              <Table size={15} /> Excel
            </button>
            <button
              onClick={() => { void exportarPdf(r.arquivo, r.titulo, r.header, r.rows); registrar(r.titulo, "PDF"); }}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
            >
              <FileText size={15} /> PDF
            </button>
            <button
              onClick={() => { void exportarPdf(r.arquivo, `${r.titulo} — Relatório Executivo`, r.header, r.rows); registrar(r.titulo, "Relatório Executivo (PDF)"); }}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
            >
              <FileText size={15} /> Relatório Executivo
            </button>
            <button
              disabled
              title="Exportação em imagem indisponível neste ambiente — não há biblioteca de captura de tela instalada no projeto."
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/50 px-4 py-2 text-sm font-semibold text-neutral-600"
            >
              <ImageOff size={15} /> Imagem
            </button>
            <button
              onClick={() => { compartilharRelatorioPorEmail(r.titulo, corpoEmailTabela(r.titulo, r.header, r.rows)); registrar(r.titulo, "E-mail"); }}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
            >
              <Mail size={15} /> E-mail
            </button>
          </div>
        </SectionCard>
      ))}
    </div>
  );
};

export default ExportacoesPage;
