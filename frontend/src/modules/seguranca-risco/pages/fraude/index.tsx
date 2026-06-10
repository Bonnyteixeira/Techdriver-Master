import { useState } from "react";
import { ArrowLeft, AlertTriangle, Shield, XCircle, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

type Risco = "BAIXO" | "MÉDIO" | "ALTO";
type StatusAlerta = "ABERTO" | "EM_ANALISE" | "ENCERRADO";

interface Alerta {
  id: string;
  tipo: string;
  descricao: string;
  entidade: string;
  risco: Risco;
  data: string;
  status: StatusAlerta;
}

const alertas: Alerta[] = [
  { id: "FRD-001", tipo: "Corrida Suspeita",     descricao: "Trajeto inconsistente com origem/destino",        entidade: "Motorista M-006",  risco: "ALTO",  data: "07/06/2026 02:14", status: "ABERTO" },
  { id: "FRD-002", tipo: "Conta Duplicada",       descricao: "CPF já cadastrado em outra conta ativa",          entidade: "Passageiro #4821", risco: "ALTO",  data: "06/06/2026 18:45", status: "EM_ANALISE" },
  { id: "FRD-003", tipo: "Pagamento Suspeito",    descricao: "3 pagamentos recusados em sequência rápida",      entidade: "Passageiro #2204", risco: "MÉDIO", data: "06/06/2026 14:22", status: "EM_ANALISE" },
  { id: "FRD-004", tipo: "Comportamento Anormal", descricao: "Motorista aceitou e cancelou 8 corridas em 1h",   entidade: "Motorista M-011",  risco: "MÉDIO", data: "06/06/2026 09:10", status: "ABERTO" },
  { id: "FRD-005", tipo: "Corrida Suspeita",     descricao: "Corrida encerrada antes de iniciar deslocamento", entidade: "Motorista M-003",  risco: "BAIXO", data: "05/06/2026 23:58", status: "ENCERRADO" },
  { id: "FRD-006", tipo: "Conta Duplicada",       descricao: "Mesmo dispositivo registrado em 2 contas",         entidade: "Passageiro #9317", risco: "ALTO",  data: "05/06/2026 16:31", status: "ENCERRADO" },
];

const riscoConfig: Record<Risco, string> = {
  "BAIXO":  "text-emerald-400 bg-emerald-900/30 border-emerald-800/50",
  "MÉDIO":  "text-amber-400 bg-amber-900/30 border-amber-800/50",
  "ALTO":   "text-red-400 bg-red-900/30 border-red-800/50",
};

const statusConfig: Record<StatusAlerta, string> = {
  "ABERTO":      "text-red-300 bg-red-900/20 border-red-800/40",
  "EM_ANALISE":  "text-amber-300 bg-amber-900/20 border-amber-800/40",
  "ENCERRADO":   "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const Fraude = () => {
  const navigate = useNavigate();
  const [dados, setDados] = useState(alertas);
  const [filtroRisco, setFiltroRisco] = useState<Risco | "">("");

  const abertos    = dados.filter((a) => a.status === "ABERTO").length;
  const emAnalise  = dados.filter((a) => a.status === "EM_ANALISE").length;
  const altoRisco  = dados.filter((a) => a.risco === "ALTO" && a.status !== "ENCERRADO").length;

  const filtrados = filtroRisco ? dados.filter((a) => a.risco === filtroRisco) : dados;

  const avancarStatus = (id: string) => {
    setDados((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        if (a.status === "ABERTO")     return { ...a, status: "EM_ANALISE" as StatusAlerta };
        if (a.status === "EM_ANALISE") return { ...a, status: "ENCERRADO"  as StatusAlerta };
        return a;
      })
    );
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
        <h1 className="text-2xl font-bold text-white">Detecção de Fraude</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Monitoramento de corridas suspeitas, contas duplicadas, comportamentos anormais e pagamentos irregulares. (doc/14 — IA de Segurança)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Alertas Abertos</p>
          <p className="text-3xl font-bold text-red-400">{abertos}</p>
          <p className="text-xs text-neutral-500 mt-1">Requerem ação imediata</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Em Análise</p>
          <p className="text-3xl font-bold text-amber-400">{emAnalise}</p>
          <p className="text-xs text-neutral-500 mt-1">Investigação em curso</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Alto Risco Ativos</p>
          <p className="text-3xl font-bold text-red-400">{altoRisco}</p>
          <p className="text-xs text-neutral-500 mt-1">Score ALTO não encerrados</p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">Filtrar por risco:</span>
        {(["", "BAIXO", "MÉDIO", "ALTO"] as const).map((r) => (
          <button
            key={r}
            onClick={() => setFiltroRisco(r)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtroRisco === r
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {r || "Todos"}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Entidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Risco</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Data</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{a.id}</td>
                <td className="px-4 py-3 text-white font-medium">{a.tipo}</td>
                <td className="px-4 py-3 text-neutral-300 text-xs">{a.descricao}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{a.entidade}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${riscoConfig[a.risco]}`}>
                    <Shield size={10} /> {a.risco}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{a.data}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusConfig[a.status]}`}>
                    {a.status === "ABERTO" && <AlertTriangle size={10} className="mr-1" />}
                    {a.status === "ENCERRADO" && <XCircle size={10} className="mr-1" />}
                    {a.status === "EM_ANALISE" && <Eye size={10} className="mr-1" />}
                    {a.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {a.status !== "ENCERRADO" ? (
                    <button
                      onClick={() => avancarStatus(a.id)}
                      className="px-3 py-1 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all"
                    >
                      {a.status === "ABERTO" ? "Analisar" : "Encerrar"}
                    </button>
                  ) : (
                    <span className="text-neutral-600 text-xs">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600">
        RN-SEC-001: Toda ação administrativa é auditada. RN-SEC-006: Nenhum dado sensível aparece em logs.
      </p>
    </div>
  );
};

export default Fraude;
