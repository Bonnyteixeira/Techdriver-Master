import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, CheckCircle, XCircle, Plus } from "lucide-react";

type TipoPenalidade = "AVISO" | "SUSPENSÃO" | "BLOQUEIO";
type StatusPenalidade = "ATIVA" | "ENCERRADA" | "CONTESTADA";

interface Penalidade {
  id: string;
  motorista: string;
  cpf: string;
  tipo: TipoPenalidade;
  motivo: string;
  aplicadoEm: string;
  expiraEm: string | null;
  status: StatusPenalidade;
}

const penalidades: Penalidade[] = [
  { id: "PEN-001", motorista: "Bruno Martins Rocha",    cpf: "567.890.123-44", tipo: "SUSPENSÃO", motivo: "Avaliação média abaixo de 3.0 (RN-021)",                status: "ATIVA",      aplicadoEm: "06/06/2026", expiraEm: "13/06/2026" },
  { id: "PEN-002", motorista: "Marcelo Ferreira Gomes", cpf: "678.901.234-55", tipo: "BLOQUEIO",  motivo: "3 cancelamentos consecutivos sem justificativa (RN-019)", status: "ATIVA",   aplicadoEm: "04/06/2026", expiraEm: null },
  { id: "PEN-003", motorista: "Fernando Lima Costa",    cpf: "345.678.901-22", tipo: "AVISO",     motivo: "Corrida encerrada antes do início do deslocamento",    status: "ATIVA",      aplicadoEm: "05/06/2026", expiraEm: null },
  { id: "PEN-004", motorista: "Rafael Santos Silva",    cpf: "234.567.890-11", tipo: "AVISO",     motivo: "Descumprimento de rota acordada",                       status: "ENCERRADA",  aplicadoEm: "01/06/2026", expiraEm: "03/06/2026" },
  { id: "PEN-005", motorista: "Diego Henrique Campos",  cpf: "789.012.345-66", tipo: "SUSPENSÃO", motivo: "Comportamento inadequado relatado por passageiro",      status: "CONTESTADA", aplicadoEm: "30/05/2026", expiraEm: "06/06/2026" },
];

const tipoConfig: Record<TipoPenalidade, string> = {
  AVISO:     "text-amber-400 bg-amber-900/20 border-amber-800/40",
  SUSPENSÃO: "text-orange-400 bg-orange-900/20 border-orange-800/40",
  BLOQUEIO:  "text-red-400 bg-red-900/20 border-red-800/40",
};

const statusConfig: Record<StatusPenalidade, { color: string; Icon: React.ElementType }> = {
  ATIVA:      { color: "text-red-400 bg-red-900/20 border-red-800/40",             Icon: AlertTriangle },
  ENCERRADA:  { color: "text-neutral-400 bg-neutral-800 border-neutral-700",        Icon: CheckCircle },
  CONTESTADA: { color: "text-purple-400 bg-purple-900/20 border-purple-800/40",     Icon: XCircle },
};

const Penalidades = () => {
  const navigate = useNavigate();
  const [dados, setDados] = useState(penalidades);
  const [filtrando, setFiltrando] = useState<StatusPenalidade | "">("");

  const ativas     = dados.filter((p) => p.status === "ATIVA").length;
  const bloqueios  = dados.filter((p) => p.tipo === "BLOQUEIO" && p.status === "ATIVA").length;
  const contestadas = dados.filter((p) => p.status === "CONTESTADA").length;

  const filtrados = filtrando ? dados.filter((p) => p.status === filtrando) : dados;

  const encerrar = (id: string) => {
    setDados((prev) => prev.map((p) => p.id === id ? { ...p, status: "ENCERRADA" as StatusPenalidade } : p));
  };

  return (
    <div className="p-8 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-2">
        <h1 className="text-3xl font-bold">Penalidades</h1>
        <button className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all">
          <Plus size={16} /> Aplicar Penalidade
        </button>
      </div>
      <p className="text-neutral-400 text-sm mb-6">
        Avisos, suspensões e bloqueios aplicados a motoristas. Avisos e suspensões podem ser encerrados manualmente; bloqueios requerem decisão do MASTER_ADMIN.
      </p>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Penalidades Ativas</p>
          <p className="text-3xl font-bold text-red-400">{ativas}</p>
          <p className="text-xs text-neutral-500 mt-1">Em vigor agora</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Bloqueios Ativos</p>
          <p className="text-3xl font-bold text-red-400">{bloqueios}</p>
          <p className="text-xs text-neutral-500 mt-1">Sem prazo definido</p>
        </div>
        <div className="bg-neutral-900 border border-purple-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Contestações</p>
          <p className="text-3xl font-bold text-purple-400">{contestadas}</p>
          <p className="text-xs text-neutral-500 mt-1">Aguardam revisão</p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3 mb-6">
        <span className="text-xs text-neutral-400">Status:</span>
        {(["", "ATIVA", "ENCERRADA", "CONTESTADA"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFiltrando(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtrando === s
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {s || "Todas"}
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
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Motivo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Aplicado em</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Expira em</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((p) => {
              const tipoCfg = tipoConfig[p.tipo];
              const statusCfg = statusConfig[p.status];
              const Icon = statusCfg.Icon;
              return (
                <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{p.id}</td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="text-white font-medium text-sm">{p.motorista}</p>
                      <p className="text-neutral-500 text-xs font-mono">{p.cpf}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold border ${tipoCfg}`}>
                      {p.tipo}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300 text-xs max-w-xs">{p.motivo}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.aplicadoEm}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.expiraEm ?? <span className="text-neutral-600">Indeterminado</span>}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusCfg.color}`}>
                      <Icon size={11} /> {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {p.status === "ATIVA" && p.tipo !== "BLOQUEIO" && (
                      <button
                        onClick={() => encerrar(p.id)}
                        className="px-3 py-1.5 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all"
                      >
                        Encerrar
                      </button>
                    )}
                    {p.tipo === "BLOQUEIO" && p.status === "ATIVA" && (
                      <span className="text-xs text-neutral-600">MASTER_ADMIN</span>
                    )}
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

export default Penalidades;
