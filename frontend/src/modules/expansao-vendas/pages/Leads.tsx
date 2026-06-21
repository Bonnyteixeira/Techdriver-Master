import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Eye, Pencil, Trash2 } from "lucide-react";
import LeadForm from "./LeadForm";

interface Lead {
  id: number;
  nome: string;
  cidade: string;
  estado: string;
  telefone: string;
  email: string;
  status: string;
  data: string;
}

const mockLeads: Lead[] = [
  { id: 1, nome: "Carlos Eduardo Silva", cidade: "São Paulo", estado: "SP", telefone: "(11) 98765-4321", email: "carlos@email.com", status: "Qualificado", data: "12/06/2026" },
  { id: 2, nome: "Mariana Costa", cidade: "Belo Horizonte", estado: "MG", telefone: "(31) 97654-3210", email: "mariana@email.com", status: "Em Contato", data: "11/06/2026" },
  { id: 3, nome: "Roberto Almeida", cidade: "Curitiba", estado: "PR", telefone: "(41) 96543-2109", email: "roberto@email.com", status: "Novo", data: "10/06/2026" },
  { id: 4, nome: "Fernanda Lima", cidade: "Porto Alegre", estado: "RS", telefone: "(51) 95432-1098", email: "fernanda@email.com", status: "Qualificado", data: "09/06/2026" },
  { id: 5, nome: "Diego Nascimento", cidade: "Fortaleza", estado: "CE", telefone: "(85) 94321-0987", email: "diego@email.com", status: "Em Contato", data: "08/06/2026" },
  { id: 6, nome: "Ana Paula Ferreira", cidade: "Salvador", estado: "BA", telefone: "(71) 93210-9876", email: "ana@email.com", status: "Descartado", data: "07/06/2026" },
  { id: 7, nome: "Lucas Mendes", cidade: "Manaus", estado: "AM", telefone: "(92) 92109-8765", email: "lucas@email.com", status: "Novo", data: "06/06/2026" },
  { id: 8, nome: "Patricia Souza", cidade: "Recife", estado: "PE", telefone: "(81) 91098-7654", email: "patricia@email.com", status: "Qualificado", data: "05/06/2026" },
];

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    Novo: "bg-blue-500/20 text-blue-400 border border-blue-500/30",
    "Em Contato": "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
    Qualificado: "bg-green-500/20 text-green-400 border border-green-500/30",
    Descartado: "bg-red-500/20 text-red-400 border border-red-500/30",
  };
  return map[status] ?? "bg-neutral-700 text-neutral-300";
};

const Leads: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editLead, setEditLead] = useState<Lead | undefined>();
  const [filtroNome, setFiltroNome] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [filtroEstado, setFiltroEstado] = useState("todos");

  useEffect(() => {
    const t = setTimeout(() => { setLeads(mockLeads); setLoading(false); }, 800);
    return () => clearTimeout(t);
  }, []);

  const filtered = leads.filter((l) => {
    const matchNome = l.nome.toLowerCase().includes(filtroNome.toLowerCase());
    const matchStatus = filtroStatus === "todos" || l.status === filtroStatus;
    const matchEstado = filtroEstado === "todos" || l.estado === filtroEstado;
    return matchNome && matchStatus && matchEstado;
  });

  const handleDelete = (id: number) => {
    setLeads((prev) => prev.filter((l) => l.id !== id));
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Leads</h1>
        <button
          onClick={() => { setEditLead(undefined); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] hover:bg-[#1A6BFF] rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Novo Lead
        </button>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 mb-6">
        <input
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF] w-56"
          placeholder="Buscar por nome..."
          value={filtroNome}
          onChange={(e) => setFiltroNome(e.target.value)}
        />
        <select
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none"
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value)}
        >
          <option value="todos">Todos os status</option>
          <option value="Novo">Novo</option>
          <option value="Em Contato">Em Contato</option>
          <option value="Qualificado">Qualificado</option>
          <option value="Descartado">Descartado</option>
        </select>
        <select
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none"
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
        >
          <option value="todos">Todos os estados</option>
          {["SP","MG","RJ","PR","RS","BA","CE","AM","PE"].map((uf) => (
            <option key={uf} value={uf}>{uf}</option>
          ))}
        </select>
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-neutral-400">Carregando leads...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-neutral-400 text-lg">Nenhum lead encontrado.</p>
            <p className="text-neutral-600 text-sm mt-1">Ajuste os filtros ou cadastre um novo lead.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-neutral-800">
                <tr className="text-neutral-400">
                  <th className="text-left px-4 py-3">Nome</th>
                  <th className="text-left px-4 py-3">Cidade</th>
                  <th className="text-left px-4 py-3">Estado</th>
                  <th className="text-left px-4 py-3">Telefone</th>
                  <th className="text-left px-4 py-3">E-mail</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Data</th>
                  <th className="text-left px-4 py-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lead) => (
                  <tr key={lead.id} className="border-t border-neutral-800 hover:bg-neutral-800/40">
                    <td className="px-4 py-3 font-medium">{lead.nome}</td>
                    <td className="px-4 py-3 text-neutral-300">{lead.cidade}</td>
                    <td className="px-4 py-3 text-neutral-300">{lead.estado}</td>
                    <td className="px-4 py-3 text-neutral-300">{lead.telefone}</td>
                    <td className="px-4 py-3 text-neutral-300">{lead.email}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(lead.status)}`}>
                        {lead.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-400">{lead.data}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button className="p-1.5 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-neutral-300 hover:text-white transition">
                          <Eye size={14} />
                        </button>
                        <button
                          onClick={() => { setEditLead(lead); setShowForm(true); }}
                          className="p-1.5 rounded-lg bg-neutral-700 hover:bg-blue-600 text-neutral-300 hover:text-white transition"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(lead.id)}
                          className="p-1.5 rounded-lg bg-neutral-700 hover:bg-red-600 text-neutral-300 hover:text-white transition"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <LeadForm isOpen={showForm} onClose={() => setShowForm(false)} lead={editLead} />
    </div>
  );
};

export default Leads;
