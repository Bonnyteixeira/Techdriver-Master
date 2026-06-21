import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Eye, Pencil } from "lucide-react";
import ContratoForm from "./ContratoForm";

interface Contrato {
  id: number;
  numero: string;
  lead: string;
  cidade: string;
  dataAssinatura: string;
  vigencia: string;
  status: string;
}

const mockContratos: Contrato[] = [
  { id: 1, numero: "CTR-2026-001", lead: "Mariana Costa", cidade: "Belo Horizonte / MG", dataAssinatura: "01/06/2026", vigencia: "01/06/2031", status: "Assinado" },
  { id: 2, numero: "CTR-2026-002", lead: "Carlos Eduardo Silva", cidade: "São Paulo / SP", dataAssinatura: "05/06/2026", vigencia: "05/06/2031", status: "Pendente" },
  { id: 3, numero: "CTR-2026-003", lead: "Ana Paula Ferreira", cidade: "Salvador / BA", dataAssinatura: "08/06/2026", vigencia: "08/06/2031", status: "Assinado" },
  { id: 4, numero: "CTR-2026-004", lead: "Rafael Gomes", cidade: "Florianópolis / SC", dataAssinatura: "10/06/2026", vigencia: "10/06/2031", status: "Pendente" },
  { id: 5, numero: "CTR-2025-018", lead: "Patricia Souza", cidade: "Recife / PE", dataAssinatura: "15/12/2025", vigencia: "15/12/2030", status: "Cancelado" },
];

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    Pendente: "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
    Assinado: "bg-green-500/20 text-green-400 border border-green-500/30",
    Cancelado: "bg-red-500/20 text-red-400 border border-red-500/30",
  };
  return map[status] ?? "bg-neutral-700 text-neutral-300";
};

const Contratos: React.FC = () => {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [editContrato, setEditContrato] = useState<Contrato | undefined>();

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Contratos</h1>
        <button
          onClick={() => { setEditContrato(undefined); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] hover:bg-[#1A6BFF] rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Novo Contrato
        </button>
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-800">
              <tr className="text-neutral-400">
                <th className="text-left px-4 py-3">Nº Contrato</th>
                <th className="text-left px-4 py-3">Lead / Franqueado</th>
                <th className="text-left px-4 py-3">Cidade / Estado</th>
                <th className="text-left px-4 py-3">Data Assinatura</th>
                <th className="text-left px-4 py-3">Vigência</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {mockContratos.map((c) => (
                <tr key={c.id} className="border-t border-neutral-800 hover:bg-neutral-800/40">
                  <td className="px-4 py-3 font-mono text-sm text-neutral-300">{c.numero}</td>
                  <td className="px-4 py-3 font-medium">{c.lead}</td>
                  <td className="px-4 py-3 text-neutral-300">{c.cidade}</td>
                  <td className="px-4 py-3 text-neutral-400">{c.dataAssinatura}</td>
                  <td className="px-4 py-3 text-neutral-400">{c.vigencia}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(c.status)}`}>{c.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button className="p-1.5 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-neutral-300 hover:text-white transition"><Eye size={14} /></button>
                      <button onClick={() => { setEditContrato(c); setShowForm(true); }} className="p-1.5 rounded-lg bg-neutral-700 hover:bg-blue-600 text-neutral-300 hover:text-white transition"><Pencil size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ContratoForm isOpen={showForm} onClose={() => setShowForm(false)} contrato={editContrato} />
    </div>
  );
};

export default Contratos;
