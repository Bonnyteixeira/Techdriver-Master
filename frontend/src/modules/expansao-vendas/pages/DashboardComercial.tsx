import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const kpis = [
  { label: "Leads Captados", valor: 127, delta: "↑ +23% vs mês anterior", cor: "text-blue-400" },
  { label: "Leads Qualificados", valor: 84, delta: "↑ +18% vs mês anterior", cor: "text-purple-400" },
  { label: "Propostas Enviadas", valor: 43, delta: "↑ +12% vs mês anterior", cor: "text-yellow-400" },
  { label: "Contratos em Negociação", valor: 18, delta: "→ 4 novos esta semana", cor: "text-orange-400" },
  { label: "Franquias Vendidas", valor: 12, delta: "↑ +3 este mês", cor: "text-green-400" },
  { label: "Franquias Implantadas", valor: 8, delta: "→ 4 em andamento", cor: "text-teal-400" },
];

const funil = [
  { etapa: "Lead", valor: 127, pct: 100 },
  { etapa: "Contato", valor: 98, pct: 77 },
  { etapa: "Qualificado", valor: 84, pct: 66 },
  { etapa: "Apresentação", valor: 61, pct: 48 },
  { etapa: "Proposta", valor: 43, pct: 34 },
  { etapa: "Negociação", valor: 28, pct: 22 },
  { etapa: "Contrato", valor: 18, pct: 14 },
  { etapa: "Implantação", valor: 12, pct: 9 },
  { etapa: "Ativo", valor: 8, pct: 6 },
];

const leadsRecentes = [
  { nome: "Carlos Eduardo Silva", cidade: "São Paulo", estado: "SP", status: "Qualificado", data: "12/06/2026" },
  { nome: "Mariana Costa", cidade: "Belo Horizonte", estado: "MG", status: "Em Contato", data: "11/06/2026" },
  { nome: "Roberto Almeida", cidade: "Curitiba", estado: "PR", status: "Novo", data: "10/06/2026" },
  { nome: "Fernanda Lima", cidade: "Porto Alegre", estado: "RS", status: "Proposta", data: "09/06/2026" },
  { nome: "Diego Nascimento", cidade: "Fortaleza", estado: "CE", status: "Qualificado", data: "08/06/2026" },
];

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    Novo: "bg-blue-500/20 text-blue-400",
    "Em Contato": "bg-yellow-500/20 text-yellow-400",
    Qualificado: "bg-green-500/20 text-green-400",
    Proposta: "bg-purple-500/20 text-purple-400",
    Descartado: "bg-red-500/20 text-red-400",
  };
  return map[status] ?? "bg-neutral-700 text-neutral-300";
};

const DashboardComercial: React.FC = () => {
  const navigate = useNavigate();
  const [periodo, setPeriodo] = useState("30");
  const [estado, setEstado] = useState("todos");

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h1 className="text-3xl font-bold">Dashboard Comercial</h1>
        <div className="flex gap-3">
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            className="bg-neutral-800 border border-neutral-700 text-sm rounded-lg px-3 py-2 text-neutral-200 focus:outline-none"
          >
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="365">Este ano</option>
          </select>
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            className="bg-neutral-800 border border-neutral-700 text-sm rounded-lg px-3 py-2 text-neutral-200 focus:outline-none"
          >
            <option value="todos">Todos os estados</option>
            <option value="SP">São Paulo</option>
            <option value="MG">Minas Gerais</option>
            <option value="RJ">Rio de Janeiro</option>
            <option value="PR">Paraná</option>
            <option value="RS">Rio Grande do Sul</option>
            <option value="BA">Bahia</option>
            <option value="CE">Ceará</option>
          </select>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 mb-8">
        {kpis.map((k) => (
          <div key={k.label} className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">{k.label}</p>
            <h2 className={`text-3xl font-bold mt-2 ${k.cor}`}>{k.valor}</h2>
            <p className="text-neutral-500 text-xs mt-1">{k.delta}</p>
          </div>
        ))}
      </div>

      {/* Funil Comercial */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 mb-8">
        <h2 className="text-lg font-semibold mb-6">Funil Comercial</h2>
        <div className="flex flex-col items-center gap-2">
          {funil.map((item) => (
            <div key={item.etapa} className="flex items-center gap-4 w-full">
              <span className="text-xs text-neutral-400 w-24 text-right">{item.etapa}</span>
              <div className="flex-1 bg-neutral-800 rounded-full h-7 relative overflow-hidden">
                <div
                  className="h-full bg-[#0055FF] rounded-full flex items-center justify-end pr-3 transition-all duration-500"
                  style={{ width: `${item.pct}%` }}
                >
                  <span className="text-xs font-bold text-white">{item.valor}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Leads Recentes */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <h2 className="text-lg font-semibold mb-4">Leads Recentes</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-neutral-400 border-b border-neutral-700">
                <th className="text-left pb-3">Nome</th>
                <th className="text-left pb-3">Cidade</th>
                <th className="text-left pb-3">Estado</th>
                <th className="text-left pb-3">Status</th>
                <th className="text-left pb-3">Data</th>
              </tr>
            </thead>
            <tbody>
              {leadsRecentes.map((lead, i) => (
                <tr key={i} className="border-b border-neutral-800 hover:bg-neutral-800/50">
                  <td className="py-3 font-medium">{lead.nome}</td>
                  <td className="py-3 text-neutral-300">{lead.cidade}</td>
                  <td className="py-3 text-neutral-300">{lead.estado}</td>
                  <td className="py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(lead.status)}`}>
                      {lead.status}
                    </span>
                  </td>
                  <td className="py-3 text-neutral-400">{lead.data}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DashboardComercial;
