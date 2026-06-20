import { useState } from "react";
import { Scale, Plus, Clock, CheckCircle, AlertTriangle } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

type StatusProcesso = "ATIVO" | "AGUARDANDO" | "ENCERRADO" | "RECURSO";

interface Processo {
  id: string;
  numero: string;
  tipo: string;
  parteContraria: string;
  advogado: string;
  valorCausa: number;
  dataAjuizamento: string;
  proximaAudiencia: string | null;
  status: StatusProcesso;
}

const processos: Processo[] = [
  { id: "p1", numero: "0012345-67.2024.8.13.0024", tipo: "Trabalhista",     parteContraria: "Carlos Lima (ex-motorista)",       advogado: "Dr. João Santos",    valorCausa: 45000,  dataAjuizamento: "2024-03-15", proximaAudiencia: "2026-07-10", status: "ATIVO" },
  { id: "p2", numero: "0023456-78.2024.8.13.0024", tipo: "Cível",          parteContraria: "Maria Costa (passageira)",         advogado: "Dra. Ana Lima",      valorCausa: 12000,  dataAjuizamento: "2024-06-20", proximaAudiencia: "2026-08-05", status: "AGUARDANDO" },
  { id: "p3", numero: "0034567-89.2023.8.13.0024", tipo: "Regulatório",    parteContraria: "DETRAN-MG",                        advogado: "Dr. João Santos",    valorCausa: 8000,   dataAjuizamento: "2023-11-10", proximaAudiencia: null,         status: "RECURSO" },
  { id: "p4", numero: "0045678-90.2022.8.13.0024", tipo: "Tributário",     parteContraria: "Receita Federal",                  advogado: "Dra. Fernanda Alves",valorCausa: 230000, dataAjuizamento: "2022-08-01", proximaAudiencia: null,         status: "ENCERRADO" },
];

const statusCfg: Record<StatusProcesso, { cls: string; icon: React.ReactNode }> = {
  ATIVO:      { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",    icon: <Scale size={10} /> },
  AGUARDANDO: { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", icon: <Clock size={10} /> },
  ENCERRADO:  { cls: "text-green-400 bg-green-900/20 border-green-800/40", icon: <CheckCircle size={10} /> },
  RECURSO:    { cls: "text-red-400 bg-red-900/20 border-red-800/40",        icon: <AlertTriangle size={10} /> },
};

const fmtBRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const Processos: React.FC = () => {
  const ativos = processos.filter(p => p.status === "ATIVO").length;
  const valorTotal = processos.reduce((s, p) => s + p.valorCausa, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Processos Jurídicos</h2>
          <p className="text-neutral-400 text-sm mt-1">Acompanhamento de processos judiciais e administrativos.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Processo
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Scale size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Ativos</p></div>
          <p className="text-2xl font-bold text-blue-400">{ativos}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Processos</p>
          <p className="text-2xl font-bold">{processos.length}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Valor Total em Causa</p>
          <p className="text-xl font-bold text-red-400">{fmtBRL(valorTotal)}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Número</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Parte Contrária</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Próx. Audiência</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {processos.map(p => {
              const cfg = statusCfg[p.status];
              return (
                <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs text-neutral-400">{p.numero.slice(0, 22)}...</p>
                    <p className="text-xs text-neutral-600">Ajuizado em {fmtDate(p.dataAjuizamento)}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-300">{p.tipo}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400 max-w-48 truncate">{p.parteContraria}</td>
                  <td className="px-4 py-3 text-right text-red-400 font-semibold text-xs">{fmtBRL(p.valorCausa)}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{p.proximaAudiencia ? fmtDate(p.proximaAudiencia) : "—"}</td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>{cfg.icon}{p.status}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Processos;
