import { useState } from "react";
import { Download, FileSpreadsheet, FileText, Database } from "lucide-react";

interface Exportacao {
  id: string;
  nome: string;
  descricao: string;
  formato: "CSV" | "XLSX" | "PDF" | "XML" | "JSON";
  categoria: "FINANCEIRO" | "FISCAL" | "OPERACIONAL";
  Icon: React.ElementType;
}

const exportacoes: Exportacao[] = [
  { id: "e1", nome: "Lançamentos Contábeis",     descricao: "Extrato completo de lançamentos do período selecionado",       formato: "XLSX", categoria: "FINANCEIRO",   Icon: FileSpreadsheet },
  { id: "e2", nome: "DRE Simplificado",           descricao: "Demonstração do resultado em formato editável",                formato: "XLSX", categoria: "FINANCEIRO",   Icon: FileSpreadsheet },
  { id: "e3", nome: "Fluxo de Caixa",             descricao: "Entradas e saídas consolidadas por categoria",                 formato: "CSV",  categoria: "FINANCEIRO",   Icon: FileSpreadsheet },
  { id: "e4", nome: "NF-e em Lote (XML)",         descricao: "Exportação de XML de notas fiscais para arquivo ZIP",          formato: "XML",  categoria: "FISCAL",       Icon: FileText },
  { id: "e5", nome: "SPED Fiscal",                descricao: "Arquivo TXT no leiaute SPED para envio ao FISCO",              formato: "XML",  categoria: "FISCAL",       Icon: FileText },
  { id: "e6", nome: "Relatório de Impostos",      descricao: "Apuração mensal de tributos com memória de cálculo",          formato: "PDF",  categoria: "FISCAL",       Icon: FileText },
  { id: "e7", nome: "Corridas por Período",       descricao: "Exportação de corridas realizadas com valores e status",       formato: "CSV",  categoria: "OPERACIONAL",  Icon: Database },
  { id: "e8", nome: "Repasses Motoristas",        descricao: "Extrato de repasses realizados por motorista",                 formato: "XLSX", categoria: "OPERACIONAL",  Icon: FileSpreadsheet },
  { id: "e9", nome: "Royalties Franquias",        descricao: "Relatório de royalties por franquia e período",                formato: "PDF",  categoria: "OPERACIONAL",  Icon: FileText },
  { id: "e10",nome: "API — Dados Financeiros",    descricao: "Export em JSON para integrações via API ou BI",                formato: "JSON", categoria: "FINANCEIRO",   Icon: Database },
];

const formatoCor: Record<string, string> = {
  CSV:  "text-green-400 bg-green-900/20 border-green-800/40",
  XLSX: "text-blue-400 bg-blue-900/20 border-blue-800/40",
  PDF:  "text-red-400 bg-red-900/20 border-red-800/40",
  XML:  "text-amber-400 bg-amber-900/20 border-amber-800/40",
  JSON: "text-purple-400 bg-purple-900/20 border-purple-800/40",
};

const categoriaCor: Record<string, string> = {
  FINANCEIRO:  "text-blue-400",
  FISCAL:      "text-amber-400",
  OPERACIONAL: "text-green-400",
};

const Exportacoes: React.FC = () => {
  const [gerando, setGerando] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<string>("");
  const [mes, setMes] = useState("2026-06");

  const gerar = (id: string) => {
    setGerando(id);
    setTimeout(() => setGerando(null), 1500);
  };

  const filtradas = filtro ? exportacoes.filter(e => e.categoria === filtro) : exportacoes;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Exportações</h2>
        <p className="text-neutral-400 text-sm mt-1">Relatórios, planilhas e arquivos fiscais para uso externo.</p>
      </div>

      <div className="flex gap-2 flex-wrap items-center">
        <div>
          <label className="text-xs text-neutral-400 mr-2">Período:</label>
          <input type="month" value={mes} onChange={e => setMes(e.target.value)} className="px-2 py-1 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500" />
        </div>
        <div className="flex gap-1 ml-4">
          {["", "FINANCEIRO", "FISCAL", "OPERACIONAL"].map(c => (
            <button key={c} onClick={() => setFiltro(c)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === c ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
              {c || "Todos"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtradas.map(e => {
          const Icon = e.Icon;
          return (
            <div key={e.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-4 hover:border-neutral-700 transition-all">
              <div className="w-10 h-10 rounded-lg bg-neutral-800 flex items-center justify-center flex-shrink-0">
                <Icon size={18} className={categoriaCor[e.categoria]} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <h3 className="font-semibold text-sm truncate">{e.nome}</h3>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-bold border flex-shrink-0 ${formatoCor[e.formato]}`}>{e.formato}</span>
                </div>
                <p className="text-xs text-neutral-500 truncate">{e.descricao}</p>
              </div>
              <button
                onClick={() => gerar(e.id)}
                disabled={gerando === e.id}
                className="flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-50 transition-all flex-shrink-0"
              >
                <Download size={12} className={gerando === e.id ? "animate-bounce" : ""} />
                {gerando === e.id ? "Gerando..." : "Exportar"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Exportacoes;
