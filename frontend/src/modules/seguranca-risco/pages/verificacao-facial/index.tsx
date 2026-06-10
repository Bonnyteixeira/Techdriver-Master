import { useState } from "react";
import { ArrowLeft, CheckCircle, XCircle, Clock, User } from "lucide-react";
import { useNavigate } from "react-router-dom";

type StatusVerif = "PENDENTE" | "APROVADO" | "REJEITADO";

interface Verificacao {
  id: string;
  motorista: string;
  cpf: string;
  cidade: string;
  tipo: string;
  data: string;
  status: StatusVerif;
}

const verificacoes: Verificacao[] = [
  { id: "VF-001", motorista: "Carlos Eduardo Oliveira", cpf: "123.456.789-00", cidade: "Catanduva/SP",          tipo: "Cadastro inicial",      data: "07/06/2026 08:30", status: "PENDENTE" },
  { id: "VF-002", motorista: "João Pedro Almeida",      cpf: "456.789.012-33", cidade: "Ribeirão Preto/SP",     tipo: "Revalidação periódica", data: "07/06/2026 07:12", status: "PENDENTE" },
  { id: "VF-003", motorista: "Fernando Lima Costa",     cpf: "345.678.901-22", cidade: "Catanduva/SP",          tipo: "Cadastro inicial",      data: "06/06/2026 22:44", status: "APROVADO" },
  { id: "VF-004", motorista: "Diego Henrique Campos",   cpf: "789.012.345-66", cidade: "Campinas/SP",           tipo: "Revalidação periódica", data: "06/06/2026 19:55", status: "APROVADO" },
  { id: "VF-005", motorista: "Bruno Martins Rocha",     cpf: "567.890.123-44", cidade: "Catanduva/SP",          tipo: "Contestação",           data: "06/06/2026 11:30", status: "REJEITADO" },
  { id: "VF-006", motorista: "Paulo Roberto Nunes",     cpf: "890.123.456-77", cidade: "Bauru/SP",              tipo: "Cadastro inicial",      data: "05/06/2026 16:00", status: "REJEITADO" },
];

const statusConfig: Record<StatusVerif, { label: string; color: string; Icon: React.ElementType }> = {
  PENDENTE:  { label: "Pendente",  color: "text-amber-400 bg-amber-900/30 border-amber-800/50",     Icon: Clock },
  APROVADO:  { label: "Aprovado",  color: "text-emerald-400 bg-emerald-900/30 border-emerald-800/50", Icon: CheckCircle },
  REJEITADO: { label: "Rejeitado", color: "text-red-400 bg-red-900/30 border-red-800/50",             Icon: XCircle },
};

const VerificacaoFacial = () => {
  const navigate = useNavigate();
  const [dados, setDados] = useState(verificacoes);
  const [filtro, setFiltro] = useState<StatusVerif | "">("");

  const pendentes  = dados.filter((v) => v.status === "PENDENTE").length;
  const aprovados  = dados.filter((v) => v.status === "APROVADO").length;
  const rejeitados = dados.filter((v) => v.status === "REJEITADO").length;

  const filtrados = filtro ? dados.filter((v) => v.status === filtro) : dados;

  const mudarStatus = (id: string, novoStatus: StatusVerif) => {
    setDados((prev) => prev.map((v) => v.id === id ? { ...v, status: novoStatus } : v));
  };

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Verificação Facial</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Gerenciamento de validações biométricas de motoristas. Documentos são criptografados conforme RN-SEC-003. (doc/10 — Segurança dos Arquivos)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Pendentes</p>
          <p className="text-3xl font-bold text-amber-400">{pendentes}</p>
          <p className="text-xs text-neutral-500 mt-1">Aguardam análise</p>
        </div>
        <div className="bg-neutral-900 border border-emerald-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Aprovadas</p>
          <p className="text-3xl font-bold text-emerald-400">{aprovados}</p>
          <p className="text-xs text-neutral-500 mt-1">Verificações válidas</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Rejeitadas</p>
          <p className="text-3xl font-bold text-red-400">{rejeitados}</p>
          <p className="text-xs text-neutral-500 mt-1">Biometria não confirmada</p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">Filtrar:</span>
        {(["", "PENDENTE", "APROVADO", "REJEITADO"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFiltro(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtro === s
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {s || "Todos"}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">CPF</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Enviado em</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((v) => {
              const cfg = statusConfig[v.status];
              const Icon = cfg.Icon;
              return (
                <tr key={v.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{v.id}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-neutral-700 flex items-center justify-center flex-shrink-0">
                        <User size={12} className="text-neutral-400" />
                      </div>
                      <span className="text-white font-medium text-sm">{v.motorista}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{v.cpf}</td>
                  <td className="px-4 py-3 text-neutral-300 text-xs">{v.cidade}</td>
                  <td className="px-4 py-3 text-neutral-300 text-xs">{v.tipo}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{v.data}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.color}`}>
                      <Icon size={11} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {v.status === "PENDENTE" && (
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => mudarStatus(v.id, "APROVADO")}
                          className="px-2.5 py-1 text-xs bg-emerald-900/30 text-emerald-400 border border-emerald-800/50 rounded-lg hover:bg-emerald-900/50 transition-all"
                        >
                          Aprovar
                        </button>
                        <button
                          onClick={() => mudarStatus(v.id, "REJEITADO")}
                          className="px-2.5 py-1 text-xs bg-red-900/20 text-red-400 border border-red-800/40 rounded-lg hover:bg-red-900/40 transition-all"
                        >
                          Rejeitar
                        </button>
                      </div>
                    )}
                    {v.status !== "PENDENTE" && <span className="text-neutral-600 text-xs">—</span>}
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

export default VerificacaoFacial;
