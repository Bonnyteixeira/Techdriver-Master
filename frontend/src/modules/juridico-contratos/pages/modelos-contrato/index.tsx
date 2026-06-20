import { useState } from "react";
import { FileText, Download, Edit2, Plus } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

type CategoriaModelo = "FRANQUIA" | "WHITE_LABEL" | "MOTORISTA" | "FORNECEDOR" | "TRABALHISTA";

interface ModeloContrato {
  id: string;
  nome: string;
  categoria: CategoriaModelo;
  versao: string;
  atualizadoEm: string;
  ativo: boolean;
  usos: number;
}

const modelos: ModeloContrato[] = [
  { id: "m1", nome: "Contrato Padrão de Franquia",        categoria: "FRANQUIA",     versao: "v3.2", atualizadoEm: "2026-02-10", ativo: true,  usos: 28 },
  { id: "m2", nome: "Contrato White-Label Básico",         categoria: "WHITE_LABEL",  versao: "v2.1", atualizadoEm: "2026-01-15", ativo: true,  usos: 12 },
  { id: "m3", nome: "Termo de Adesão de Motorista",        categoria: "MOTORISTA",    versao: "v5.0", atualizadoEm: "2026-03-01", ativo: true,  usos: 384 },
  { id: "m4", nome: "Contrato de Fornecedor de TI",        categoria: "FORNECEDOR",   versao: "v1.3", atualizadoEm: "2025-11-20", ativo: true,  usos: 5 },
  { id: "m5", nome: "Contrato de Trabalho CLT",            categoria: "TRABALHISTA",  versao: "v2.0", atualizadoEm: "2025-09-05", ativo: false, usos: 8 },
  { id: "m6", nome: "Contrato White-Label Enterprise",     categoria: "WHITE_LABEL",  versao: "v1.0", atualizadoEm: "2026-04-20", ativo: true,  usos: 3 },
];

const categoriaCor: Record<CategoriaModelo, string> = {
  FRANQUIA:    "text-purple-400 bg-purple-900/20 border-purple-800/40",
  WHITE_LABEL: "text-blue-400 bg-blue-900/20 border-blue-800/40",
  MOTORISTA:   "text-green-400 bg-green-900/20 border-green-800/40",
  FORNECEDOR:  "text-amber-400 bg-amber-900/20 border-amber-800/40",
  TRABALHISTA: "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const ModelosContrato: React.FC = () => {
  const [filtro, setFiltro] = useState<CategoriaModelo | "">("");
  const filtrados = filtro ? modelos.filter(m => m.categoria === filtro) : modelos;
  const categorias = [...new Set(modelos.map(m => m.categoria))] as CategoriaModelo[];

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Modelos de Contrato</h2>
          <p className="text-neutral-400 text-sm mt-1">Templates jurídicos reutilizáveis para geração de contratos.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Modelo
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setFiltro("")} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === "" ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>Todos</button>
        {categorias.map(c => <button key={c} onClick={() => setFiltro(c)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === c ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{c}</button>)}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Modelo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Categoria</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Versão</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Usos</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Atualizado</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(m => (
              <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <FileText size={14} className="text-neutral-500 flex-shrink-0" />
                    <span className="font-medium">{m.nome}</span>
                  </div>
                </td>
                <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${categoriaCor[m.categoria]}`}>{m.categoria}</span></td>
                <td className="px-4 py-3 text-xs font-mono text-neutral-400">{m.versao}</td>
                <td className="px-4 py-3 text-right text-neutral-300">{m.usos}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{fmtDate(m.atualizadoEm)}</td>
                <td className="px-4 py-3"><span className={`text-xs ${m.ativo ? "text-green-400" : "text-neutral-500"}`}>{m.ativo ? "Ativo" : "Inativo"}</span></td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all"><Download size={10} /> PDF</button>
                    <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all"><Edit2 size={10} /> Editar</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ModelosContrato;
