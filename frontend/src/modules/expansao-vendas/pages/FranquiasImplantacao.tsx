import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Eye } from "lucide-react";

interface FranquiaRow {
  id: number;
  franquia: string;
  cidade: string;
  estado: string;
  responsavel: string;
  etapa: string;
  pct: number;
  status: string;
}

const mockData: FranquiaRow[] = [
  { id: 1, franquia: "TechDriver SP Norte", cidade: "São Paulo", estado: "SP", responsavel: "João Pereira", etapa: "Treinamento", pct: 80, status: "Em Andamento" },
  { id: 2, franquia: "TechDriver BH Centro", cidade: "Belo Horizonte", estado: "MG", responsavel: "Ana Lima", etapa: "Operacional", pct: 45, status: "Em Andamento" },
  { id: 3, franquia: "TechDriver Fortaleza", cidade: "Fortaleza", estado: "CE", responsavel: "Carlos Souza", etapa: "Jurídico", pct: 20, status: "Pausado" },
  { id: 4, franquia: "TechDriver Manaus", cidade: "Manaus", estado: "AM", responsavel: "Patrícia Reis", etapa: "Marketing", pct: 60, status: "Em Andamento" },
  { id: 5, franquia: "TechDriver Recife", cidade: "Recife", estado: "PE", responsavel: "Diego Gomes", etapa: "Concluído", pct: 100, status: "Concluído" },
  { id: 6, franquia: "TechDriver Salvador", cidade: "Salvador", estado: "BA", responsavel: "Fernanda Costa", etapa: "Operacional", pct: 55, status: "Em Andamento" },
];

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    "Em Andamento": "bg-blue-500/20 text-blue-400 border border-blue-500/30",
    "Concluído": "bg-green-500/20 text-green-400 border border-green-500/30",
    "Pausado": "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
  };
  return map[status] ?? "bg-neutral-700 text-neutral-300";
};

const FranquiasImplantacao: React.FC = () => {
  const navigate = useNavigate();
  const [filtroCidade, setFiltroCidade] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("todos");

  const filtered = mockData.filter((r) => {
    const matchCidade = r.cidade.toLowerCase().includes(filtroCidade.toLowerCase());
    const matchEstado = filtroEstado === "todos" || r.estado === filtroEstado;
    const matchStatus = filtroStatus === "todos" || r.status === filtroStatus;
    return matchCidade && matchEstado && matchStatus;
  });

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-6">Franquias em Implantação</h1>

      <div className="flex flex-wrap gap-3 mb-6">
        <input
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF] w-48"
          placeholder="Filtrar por cidade..."
          value={filtroCidade}
          onChange={(e) => setFiltroCidade(e.target.value)}
        />
        <select
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none"
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
        >
          <option value="todos">Todos os estados</option>
          {["SP", "MG", "CE", "AM", "PE", "BA"].map((uf) => <option key={uf} value={uf}>{uf}</option>)}
        </select>
        <select
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none"
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value)}
        >
          <option value="todos">Todos os status</option>
          <option value="Em Andamento">Em Andamento</option>
          <option value="Concluído">Concluído</option>
          <option value="Pausado">Pausado</option>
        </select>
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-800">
              <tr className="text-neutral-400">
                <th className="text-left px-4 py-3">Franquia</th>
                <th className="text-left px-4 py-3">Cidade</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-left px-4 py-3">Responsável</th>
                <th className="text-left px-4 py-3">Etapa Atual</th>
                <th className="text-left px-4 py-3 min-w-[140px]">% Concluído</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-neutral-800 hover:bg-neutral-800/40">
                  <td className="px-4 py-3 font-medium">{r.franquia}</td>
                  <td className="px-4 py-3 text-neutral-300">{r.cidade}</td>
                  <td className="px-4 py-3 text-neutral-300">{r.estado}</td>
                  <td className="px-4 py-3 text-neutral-300">{r.responsavel}</td>
                  <td className="px-4 py-3 text-neutral-300">{r.etapa}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-neutral-700 rounded-full h-2">
                        <div className={`h-2 rounded-full ${r.pct === 100 ? "bg-green-500" : "bg-[#0055FF]"}`} style={{ width: `${r.pct}%` }} />
                      </div>
                      <span className="text-xs text-neutral-400 w-8">{r.pct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(r.status)}`}>{r.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <button className="p-1.5 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-neutral-300 hover:text-white transition"><Eye size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default FranquiasImplantacao;
