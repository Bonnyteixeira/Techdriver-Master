import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Eye, Pencil, Trash2 } from "lucide-react";
import PropostaForm from "./PropostaForm";

interface Proposta {
  id: number;
  lead: string;
  cidade: string;
  valor: string;
  dataEnvio: string;
  validade: string;
  status: string;
}

const mockPropostas: Proposta[] = [
  { id: 1, lead: "Carlos Eduardo Silva", cidade: "São Paulo / SP", valor: "R$ 180.000", dataEnvio: "10/06/2026", validade: "10/07/2026", status: "Em Negociação" },
  { id: 2, lead: "Mariana Costa", cidade: "Belo Horizonte / MG", valor: "R$ 150.000", dataEnvio: "08/06/2026", validade: "08/07/2026", status: "Aceita" },
  { id: 3, lead: "Roberto Almeida", cidade: "Curitiba / PR", valor: "R$ 200.000", dataEnvio: "05/06/2026", validade: "05/07/2026", status: "Pendente" },
  { id: 4, lead: "Fernanda Lima", cidade: "Porto Alegre / RS", valor: "R$ 170.000", dataEnvio: "01/06/2026", validade: "01/07/2026", status: "Recusada" },
  { id: 5, lead: "Diego Nascimento", cidade: "Fortaleza / CE", valor: "R$ 160.000", dataEnvio: "28/05/2026", validade: "28/06/2026", status: "Pendente" },
  { id: 6, lead: "Ana Paula Ferreira", cidade: "Salvador / BA", valor: "R$ 190.000", dataEnvio: "20/05/2026", validade: "20/06/2026", status: "Aceita" },
];

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    Pendente: "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
    Aceita: "bg-green-500/20 text-green-400 border border-green-500/30",
    Recusada: "bg-red-500/20 text-red-400 border border-red-500/30",
    "Em Negociação": "bg-blue-500/20 text-blue-400 border border-blue-500/30",
  };
  return map[status] ?? "bg-neutral-700 text-neutral-300";
};

const Propostas: React.FC = () => {
  const navigate = useNavigate();
  const [propostas, setPropostas] = useState<Proposta[]>(mockPropostas);
  const [showForm, setShowForm] = useState(false);
  const [editProposta, setEditProposta] = useState<Proposta | undefined>();

  const handleDelete = (id: number) => setPropostas((p) => p.filter((x) => x.id !== id));

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Propostas</h1>
        <button
          onClick={() => { setEditProposta(undefined); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] hover:bg-[#1A6BFF] rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Nova Proposta
        </button>
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-800">
              <tr className="text-neutral-400">
                <th className="text-left px-4 py-3">Lead</th>
                <th className="text-left px-4 py-3">Cidade / Estado</th>
                <th className="text-left px-4 py-3">Valor da Franquia</th>
                <th className="text-left px-4 py-3">Data Envio</th>
                <th className="text-left px-4 py-3">Validade</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {propostas.map((p) => (
                <tr key={p.id} className="border-t border-neutral-800 hover:bg-neutral-800/40">
                  <td className="px-4 py-3 font-medium">{p.lead}</td>
                  <td className="px-4 py-3 text-neutral-300">{p.cidade}</td>
                  <td className="px-4 py-3 text-green-400 font-medium">{p.valor}</td>
                  <td className="px-4 py-3 text-neutral-400">{p.dataEnvio}</td>
                  <td className="px-4 py-3 text-neutral-400">{p.validade}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(p.status)}`}>{p.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button className="p-1.5 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-neutral-300 hover:text-white transition"><Eye size={14} /></button>
                      <button onClick={() => { setEditProposta(p); setShowForm(true); }} className="p-1.5 rounded-lg bg-neutral-700 hover:bg-blue-600 text-neutral-300 hover:text-white transition"><Pencil size={14} /></button>
                      <button onClick={() => handleDelete(p.id)} className="p-1.5 rounded-lg bg-neutral-700 hover:bg-red-600 text-neutral-300 hover:text-white transition"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <PropostaForm isOpen={showForm} onClose={() => setShowForm(false)} proposta={editProposta} />
    </div>
  );
};

export default Propostas;
