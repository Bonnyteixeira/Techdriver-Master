import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import MetaForm from "./MetaForm";

interface Meta {
  id: number;
  meta: string;
  tipo: string;
  periodo: string;
  objetivo: number;
  realizado: number;
  status: string;
}

const mockMetas: Meta[] = [
  { id: 1, meta: "Franquias Q2 2026", tipo: "Franquias Vendidas", periodo: "Abr - Jun 2026", objetivo: 12, realizado: 9, status: "Em Andamento" },
  { id: 2, meta: "Leads Junho", tipo: "Leads Qualificados", periodo: "Jun 2026", objetivo: 50, realizado: 43, status: "Em Andamento" },
  { id: 3, meta: "Receita Maio", tipo: "Receita Mensal", periodo: "Mai 2026", objetivo: 8, realizado: 8, status: "Concluída" },
  { id: 4, meta: "Contratos Q1 2026", tipo: "Contratos Assinados", periodo: "Jan - Mar 2026", objetivo: 10, realizado: 7, status: "Concluída" },
];

const resumo = [
  { label: "Meta do Mês", valor: "12 franquias", cor: "text-blue-400" },
  { label: "Realizado", valor: "9 franquias", cor: "text-green-400" },
  { label: "% Atingido", valor: "75%", cor: "text-yellow-400" },
  { label: "Status", valor: "Em Andamento", cor: "text-orange-400" },
];

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    "Em Andamento": "bg-blue-500/20 text-blue-400 border border-blue-500/30",
    "Concluída": "bg-green-500/20 text-green-400 border border-green-500/30",
    "Não Atingida": "bg-red-500/20 text-red-400 border border-red-500/30",
  };
  return map[status] ?? "bg-neutral-700 text-neutral-300";
};

const MetasComerciais: React.FC = () => {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Metas Comerciais</h1>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] hover:bg-[#1A6BFF] rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Nova Meta
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">
        {resumo.map((r) => (
          <div key={r.label} className="bg-neutral-900 border border-neutral-700 rounded-xl p-5">
            <p className="text-neutral-400 text-sm">{r.label}</p>
            <p className={`text-2xl font-bold mt-2 ${r.cor}`}>{r.valor}</p>
          </div>
        ))}
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-800">
              <tr className="text-neutral-400">
                <th className="text-left px-4 py-3">Meta</th>
                <th className="text-left px-4 py-3">Tipo</th>
                <th className="text-left px-4 py-3">Período</th>
                <th className="text-left px-4 py-3">Objetivo</th>
                <th className="text-left px-4 py-3">Realizado</th>
                <th className="text-left px-4 py-3 min-w-[140px]">% Atingido</th>
                <th className="text-left px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {mockMetas.map((m) => {
                const pct = Math.round((m.realizado / m.objetivo) * 100);
                return (
                  <tr key={m.id} className="border-t border-neutral-800 hover:bg-neutral-800/40">
                    <td className="px-4 py-3 font-medium">{m.meta}</td>
                    <td className="px-4 py-3 text-neutral-300">{m.tipo}</td>
                    <td className="px-4 py-3 text-neutral-400">{m.periodo}</td>
                    <td className="px-4 py-3 text-neutral-300">{m.objetivo}</td>
                    <td className="px-4 py-3 text-neutral-300">{m.realizado}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-neutral-700 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${pct >= 100 ? "bg-green-500" : pct >= 70 ? "bg-[#0055FF]" : "bg-yellow-500"}`}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-neutral-400 w-8">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(m.status)}`}>{m.status}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <MetaForm isOpen={showForm} onClose={() => setShowForm(false)} />
    </div>
  );
};

export default MetasComerciais;
