import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, FileSpreadsheet, FileText, ArrowUpRight, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail, corpoEmailTabela } from "../../../../lib/reportShare";
import {
  obrigacoesFiscaisService, ObrigacaoFiscal,
  documentosContabeisService, DocumentoContabil,
  folhaPagamentoService, LancamentoFolha,
} from "../../../../services/contabilidade-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate, fmtDateTime, fmtBRL } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, SectionCard, exportarCsv } from "../../components/shared";
import { exportarExcel, exportarPdf } from "../../../financeiro/components/shared";

type TipoRelatorio = "FISCAIS" | "FOLHA" | "DOCUMENTOS";
const TIPOS: { value: TipoRelatorio; label: string }[] = [
  { value: "FISCAIS", label: "Fiscais" },
  { value: "FOLHA", label: "Folha" },
  { value: "DOCUMENTOS", label: "Documentos" },
];

const Relatorios: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();

  const [tipo, setTipo] = useState<TipoRelatorio>("FISCAIS");
  const [obrigacoes, setObrigacoes] = useState<ObrigacaoFiscal[]>([]);
  const [folha, setFolha] = useState<LancamentoFolha[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoContabil[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      obrigacoesFiscaisService.list(rede.tenantId),
      folhaPagamentoService.list(rede.tenantId),
      documentosContabeisService.list(rede.tenantId),
    ]).then(([o, f, d]) => { setObrigacoes(o); setFolha(f); setDocumentos(d); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const relatorio = useMemo(() => {
    switch (tipo) {
      case "FISCAIS":
        return { titulo: "Relatório de Obrigações Fiscais", header: ["Obrigação", "Competência", "Vencimento", "Status", "Responsável"], rows: obrigacoes.map((o) => [o.nome, o.competencia, fmtDate(o.vencimento), o.status, o.responsavel || "—"]) };
      case "FOLHA":
        return { titulo: "Relatório de Folha de Pagamento", header: ["Funcionário", "Competência", "Salário Base", "Valor Líquido", "Status"], rows: folha.map((l) => [l.funcionarioNome, l.competencia, fmtBRL(l.salarioBase), fmtBRL(l.valorLiquido), l.status]) };
      case "DOCUMENTOS":
        return { titulo: "Relatório de Documentos Contábeis", header: ["Nome", "Categoria", "Data", "Autor", "Status"], rows: documentos.map((d) => [d.nome + d.tipoArquivo, d.categoria, fmtDateTime(d.criadoEm), d.autor, d.status]) };
    }
  }, [tipo, obrigacoes, folha, documentos]);

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader
        title="Relatórios"
        subtitle="Central de relatórios contábeis, fiscais e de auditoria."
        actions={<button onClick={imprimirRelatorio} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><Printer size={13} /> Imprimir</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      <SectionCard title="Relatório Financeiro" description="Dados financeiros completos (receitas, repasses, royalties) ficam no módulo Financeiro." accent="#22C55E">
        <button onClick={() => navigate("/financeiro/relatorios")} className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-700">
          Ver Relatórios Financeiros <ArrowUpRight size={14} />
        </button>
      </SectionCard>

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
              {loading ? (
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
