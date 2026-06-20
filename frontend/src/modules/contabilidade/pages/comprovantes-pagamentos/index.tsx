import { useState } from "react";
import { CheckCircle, Download, Search, Upload } from "lucide-react";
import { fmtBRL, fmtDate } from "../../../../lib/utils";

type TipoPagto = "FORNECEDOR" | "COLABORADOR" | "IMPOSTO" | "REPASSE";

interface Comprovante {
  id: string;
  tipo: TipoPagto;
  beneficiario: string;
  descricao: string;
  valor: number;
  dataPagto: string;
  banco: string;
  anexo: boolean;
}

const mockComprovantes: Comprovante[] = [
  { id: "p1", tipo: "FORNECEDOR", beneficiario: "Amazon Web Services",    descricao: "Infraestrutura cloud Jun/2026",     valor: 950,   dataPagto: "2026-06-02", banco: "Bradesco",  anexo: true },
  { id: "p2", tipo: "IMPOSTO",    beneficiario: "Receita Federal",        descricao: "DARF — CSLL/IRPJ Mai/2026",        valor: 12403, dataPagto: "2026-06-15", banco: "Caixa",     anexo: true },
  { id: "p3", tipo: "REPASSE",    beneficiario: "Franquia BH",            descricao: "Repasse motoristas Jun/2026",      valor: 38400, dataPagto: "2026-06-03", banco: "Itaú",      anexo: true },
  { id: "p4", tipo: "COLABORADOR",beneficiario: "Folha de Pagamento",     descricao: "Salários 05/2026",                 valor: 32000, dataPagto: "2026-06-05", banco: "Bradesco",  anexo: true },
  { id: "p5", tipo: "FORNECEDOR", beneficiario: "Software House SA",      descricao: "Licença ERP Mai/2026",             valor: 450,   dataPagto: "2026-06-08", banco: "Nubank",    anexo: false },
  { id: "p6", tipo: "IMPOSTO",    beneficiario: "SEFAZ MG",               descricao: "DAS Simples Mai/2026",             valor: 4216,  dataPagto: "2026-06-20", banco: "Caixa",     anexo: false },
];

const tipoCor: Record<TipoPagto, string> = {
  FORNECEDOR: "text-blue-400 bg-blue-900/20 border-blue-800/40",
  COLABORADOR: "text-green-400 bg-green-900/20 border-green-800/40",
  IMPOSTO:    "text-red-400 bg-red-900/20 border-red-800/40",
  REPASSE:    "text-amber-400 bg-amber-900/20 border-amber-800/40",
};

const ComprovantesPagamentos: React.FC = () => {
  const [busca, setBusca] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<TipoPagto | "">("");

  const filtrados = mockComprovantes.filter(c => {
    const matchBusca = c.beneficiario.toLowerCase().includes(busca.toLowerCase()) || c.descricao.toLowerCase().includes(busca.toLowerCase());
    const matchTipo  = filtroTipo ? c.tipo === filtroTipo : true;
    return matchBusca && matchTipo;
  });

  const totalPago = mockComprovantes.reduce((s, c) => s + c.valor, 0);
  const semAnexo  = mockComprovantes.filter(c => !c.anexo).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Comprovantes de Pagamentos</h2>
          <p className="text-neutral-400 text-sm mt-1">Upload, consulta e exportação de comprovantes da empresa.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Upload size={14} /> Novo Comprovante
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Pago</p>
          <p className="text-2xl font-bold">{fmtBRL(totalPago)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Com Comprovante</p></div>
          <p className="text-2xl font-bold text-green-400">{mockComprovantes.filter(c => c.anexo).length}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Sem Anexo</p>
          <p className="text-2xl font-bold text-amber-400">{semAnexo}</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar..." className="w-full pl-8 pr-3 py-1.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500" />
        </div>
        {(["", "FORNECEDOR", "COLABORADOR", "IMPOSTO", "REPASSE"] as const).map(t => (
          <button key={t} onClick={() => setFiltroTipo(t)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtroTipo === t ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {t || "Todos"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Beneficiário</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Banco</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Data</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Comprovante</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(c => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCor[c.tipo]}`}>{c.tipo}</span>
                </td>
                <td className="px-4 py-3 font-medium">{c.beneficiario}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{c.descricao}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{c.banco}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDate(c.dataPagto)}</td>
                <td className="px-4 py-3 text-right font-semibold">{fmtBRL(c.valor)}</td>
                <td className="px-4 py-3">
                  {c.anexo
                    ? <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all"><Download size={10} /> PDF</button>
                    : <span className="text-xs text-amber-400">Pendente</span>
                  }
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ComprovantesPagamentos;
