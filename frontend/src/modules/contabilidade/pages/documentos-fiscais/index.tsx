import { useState } from "react";
import { FileText, Download, Search, Filter } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

type TipoDoc = "NF-e" | "NFS-e" | "SPED" | "DCTF" | "GNRE" | "DAS" | "EFD";

interface DocFiscal {
  id: string;
  tipo: TipoDoc;
  descricao: string;
  periodo: string;
  emissao: string;
  tamanho: string;
}

const mockDocs: DocFiscal[] = [
  { id: "d1", tipo: "NF-e",   descricao: "Nota Fiscal — TechDriver BH Jun/2026",       periodo: "Jun/2026", emissao: "2026-06-01", tamanho: "12 KB" },
  { id: "d2", tipo: "NF-e",   descricao: "Nota Fiscal — MotoFácil App Jun/2026",        periodo: "Jun/2026", emissao: "2026-06-05", tamanho: "11 KB" },
  { id: "d3", tipo: "SPED",   descricao: "SPED Fiscal Mai/2026",                         periodo: "Mai/2026", emissao: "2026-06-20", tamanho: "1.4 MB" },
  { id: "d4", tipo: "DCTF",   descricao: "DCTF Mai/2026",                               periodo: "Mai/2026", emissao: "2026-06-15", tamanho: "248 KB" },
  { id: "d5", tipo: "DAS",    descricao: "DAS Simples Nacional Mai/2026",                periodo: "Mai/2026", emissao: "2026-06-20", tamanho: "80 KB" },
  { id: "d6", tipo: "EFD",    descricao: "EFD-Reinf Abr/2026",                          periodo: "Abr/2026", emissao: "2026-05-15", tamanho: "560 KB" },
  { id: "d7", tipo: "NFS-e",  descricao: "NFS-e Consultoria Técnica Jun/2026",          periodo: "Jun/2026", emissao: "2026-06-10", tamanho: "9 KB" },
  { id: "d8", tipo: "GNRE",   descricao: "GNRE ICMS-ST Mai/2026",                       periodo: "Mai/2026", emissao: "2026-06-10", tamanho: "32 KB" },
];

const tipoCor: Record<TipoDoc, string> = {
  "NF-e":  "text-green-400 bg-green-900/20 border-green-800/40",
  "NFS-e": "text-blue-400 bg-blue-900/20 border-blue-800/40",
  SPED:    "text-purple-400 bg-purple-900/20 border-purple-800/40",
  DCTF:    "text-amber-400 bg-amber-900/20 border-amber-800/40",
  GNRE:    "text-orange-400 bg-orange-900/20 border-orange-800/40",
  DAS:     "text-cyan-400 bg-cyan-900/20 border-cyan-800/40",
  EFD:     "text-pink-400 bg-pink-900/20 border-pink-800/40",
};

const DocumentosFiscais: React.FC = () => {
  const [busca, setBusca] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<TipoDoc | "">("");

  const filtrados = mockDocs.filter(d => {
    const matchBusca = d.descricao.toLowerCase().includes(busca.toLowerCase()) || d.periodo.toLowerCase().includes(busca.toLowerCase());
    const matchTipo  = filtroTipo ? d.tipo === filtroTipo : true;
    return matchBusca && matchTipo;
  });

  const tipos = [...new Set(mockDocs.map(d => d.tipo))];

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Documentos Fiscais</h2>
        <p className="text-neutral-400 text-sm mt-1">Armazenamento, consulta e organização de documentos fiscais.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><FileText size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total Documentos</p></div>
          <p className="text-2xl font-bold">{mockDocs.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">NF-e / NFS-e</p>
          <p className="text-2xl font-bold text-green-400">{mockDocs.filter(d => d.tipo === "NF-e" || d.tipo === "NFS-e").length}</p>
        </div>
        <div className="bg-neutral-900 border border-purple-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Obrigações Fiscais</p>
          <p className="text-2xl font-bold text-purple-400">{mockDocs.filter(d => !["NF-e", "NFS-e"].includes(d.tipo)).length}</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            value={busca} onChange={e => setBusca(e.target.value)}
            placeholder="Buscar documentos..."
            className="w-full pl-8 pr-3 py-1.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <Filter size={13} className="text-neutral-500" />
          {(["", ...tipos] as const).map(t => (
            <button key={t} onClick={() => setFiltroTipo(t as TipoDoc | "")} className={`px-2 py-1 text-xs rounded border transition-all ${filtroTipo === t ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
              {t || "Todos"}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Período</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Emissão</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tamanho</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(d => (
              <tr key={d.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCor[d.tipo]}`}>{d.tipo}</span>
                </td>
                <td className="px-4 py-3 text-neutral-200">{d.descricao}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{d.periodo}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDate(d.emissao)}</td>
                <td className="px-4 py-3 text-neutral-500 text-xs">{d.tamanho}</td>
                <td className="px-4 py-3">
                  <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                    <Download size={10} /> Baixar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DocumentosFiscais;
