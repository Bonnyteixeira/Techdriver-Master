import { useState } from "react";
import { File, Download, Search, Upload } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

type CatDocumento = "SOCIETARIO" | "LICENCA" | "CERTIDAO" | "REGULATORIO" | "FISCAL" | "TRABALHISTA";

interface DocumentoOficial {
  id: string;
  nome: string;
  categoria: CatDocumento;
  dataEmissao: string;
  vencimento: string | null;
  orgaoEmissor: string;
  arquivo: string;
}

const documentos: DocumentoOficial[] = [
  { id: "d1", nome: "Contrato Social",                   categoria: "SOCIETARIO",   dataEmissao: "2020-01-15", vencimento: null,          orgaoEmissor: "Junta Comercial",      arquivo: "contrato_social_v3.pdf" },
  { id: "d2", nome: "Alvará de Funcionamento",            categoria: "LICENCA",      dataEmissao: "2025-12-01", vencimento: "2026-12-01",  orgaoEmissor: "Prefeitura BH",        arquivo: "alvara_2025.pdf" },
  { id: "d3", nome: "Certificado Digital A3",             categoria: "REGULATORIO",  dataEmissao: "2025-06-01", vencimento: "2026-06-01",  orgaoEmissor: "Certisign",            arquivo: "cert_digital.pfx" },
  { id: "d4", nome: "CNPJ",                               categoria: "FISCAL",       dataEmissao: "2020-01-20", vencimento: null,          orgaoEmissor: "Receita Federal",      arquivo: "cnpj_comprovante.pdf" },
  { id: "d5", nome: "Inscrição Estadual",                 categoria: "FISCAL",       dataEmissao: "2020-02-10", vencimento: null,          orgaoEmissor: "SEFAZ-MG",            arquivo: "ie_mg.pdf" },
  { id: "d6", nome: "Licença ANTT — App Transporte",      categoria: "REGULATORIO",  dataEmissao: "2024-03-01", vencimento: "2027-03-01",  orgaoEmissor: "ANTT",                arquivo: "licenca_antt.pdf" },
  { id: "d7", nome: "RAIS 2025",                          categoria: "TRABALHISTA",  dataEmissao: "2026-03-31", vencimento: null,          orgaoEmissor: "Ministério do Trabalho",arquivo: "rais_2025.pdf" },
];

const catCor: Record<CatDocumento, string> = {
  SOCIETARIO:  "text-purple-400 bg-purple-900/20 border-purple-800/40",
  LICENCA:     "text-blue-400 bg-blue-900/20 border-blue-800/40",
  CERTIDAO:    "text-green-400 bg-green-900/20 border-green-800/40",
  REGULATORIO: "text-amber-400 bg-amber-900/20 border-amber-800/40",
  FISCAL:      "text-orange-400 bg-orange-900/20 border-orange-800/40",
  TRABALHISTA: "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const DocumentosOficiais: React.FC = () => {
  const [busca, setBusca] = useState("");

  const filtrados = documentos.filter(d => d.nome.toLowerCase().includes(busca.toLowerCase()) || d.orgaoEmissor.toLowerCase().includes(busca.toLowerCase()));

  const vencendo = documentos.filter(d => {
    if (!d.vencimento) return false;
    return new Date(d.vencimento) <= new Date(Date.now() + 90 * 24 * 3600 * 1000);
  }).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Documentos Oficiais</h2>
          <p className="text-neutral-400 text-sm mt-1">Repositório de documentos oficiais, licenças e certidões.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Upload size={14} /> Upload Documento
        </button>
      </div>

      {vencendo > 0 && (
        <div className="bg-amber-900/20 border border-amber-800/50 rounded-xl px-4 py-3 text-amber-400 text-sm">
          {vencendo} documento{vencendo > 1 ? "s" : ""} vence{vencendo > 1 ? "m" : ""} nos próximos 90 dias — renovação necessária.
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar documento..." className="w-full pl-9 pr-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Documento</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Categoria</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Órgão Emissor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Emissão</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Arquivo</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(d => {
              const venc = d.vencimento ? new Date(d.vencimento) <= new Date(Date.now() + 90 * 24 * 3600 * 1000) : false;
              return (
                <tr key={d.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <File size={14} className="text-neutral-500 flex-shrink-0" />
                      <span className="font-medium">{d.nome}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${catCor[d.categoria]}`}>{d.categoria}</span></td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{d.orgaoEmissor}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{fmtDate(d.dataEmissao)}</td>
                  <td className="px-4 py-3 text-xs">
                    {d.vencimento ? (
                      <span className={venc ? "text-amber-400 font-semibold" : "text-neutral-500"}>{fmtDate(d.vencimento)}{venc ? " ⚠" : ""}</span>
                    ) : <span className="text-neutral-600">Indeterminado</span>}
                  </td>
                  <td className="px-4 py-3">
                    <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                      <Download size={10} /> Baixar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DocumentosOficiais;
