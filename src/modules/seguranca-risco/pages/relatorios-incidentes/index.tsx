import { useState } from "react";
import { ArrowLeft, CheckCircle, Clock, AlertTriangle, FileText } from "lucide-react";
import { useNavigate } from "react-router-dom";

type Fase = "DETECÇÃO" | "ANÁLISE" | "CONTENÇÃO" | "CORREÇÃO" | "RECUPERAÇÃO" | "ENCERRADO";
type Severidade = "BAIXA" | "MÉDIA" | "ALTA" | "CRÍTICA";

interface Incidente {
  id: string;
  titulo: string;
  descricao: string;
  severidade: Severidade;
  fase: Fase;
  responsavel: string;
  abertoEm: string;
  atualizadoEm: string;
}

const incidentes: Incidente[] = [
  { id: "INC-001", titulo: "Falha de autenticação em massa",        descricao: "47 tentativas de brute force detectadas no endpoint /auth/login",  severidade: "ALTA",    fase: "CONTENÇÃO",   responsavel: "MASTER_ADMIN",    abertoEm: "07/06/2026 01:33", atualizadoEm: "07/06/2026 02:10" },
  { id: "INC-002", titulo: "Consulta sem validação de tenant_id",   descricao: "Duas consultas sem filtro tenant_id identificadas no módulo de relatórios", severidade: "ALTA",  fase: "CORREÇÃO",    responsavel: "SUPPORT_ADMIN",   abertoEm: "05/06/2026 14:20", atualizadoEm: "06/06/2026 09:00" },
  { id: "INC-003", titulo: "Pico anormal de requisições",           descricao: "3x o volume normal detectado na API Gateway entre 03h–04h",         severidade: "CRÍTICA", fase: "ANÁLISE",     responsavel: "MASTER_ADMIN",    abertoEm: "06/06/2026 03:44", atualizadoEm: "06/06/2026 05:00" },
  { id: "INC-004", titulo: "Upload de arquivo com MIME inválido",   descricao: "8 tentativas de upload com extensão .pdf mas MIME text/html",       severidade: "BAIXA",   fase: "ENCERRADO",   responsavel: "SUPPORT_ADMIN",   abertoEm: "05/06/2026 11:18", atualizadoEm: "05/06/2026 13:00" },
  { id: "INC-005", titulo: "Conta duplicada com mesmo CPF",         descricao: "Dois usuários com CPF idêntico detectados em operações distintas",   severidade: "MÉDIA",   fase: "RECUPERAÇÃO", responsavel: "AUDITOR_ADMIN",   abertoEm: "06/06/2026 18:45", atualizadoEm: "07/06/2026 08:00" },
  { id: "INC-006", titulo: "Token de acesso com validade irregular", descricao: "Access token gerado com TTL de 24h em vez de 15 minutos",          severidade: "ALTA",    fase: "DETECÇÃO",    responsavel: "MASTER_ADMIN",    abertoEm: "07/06/2026 06:50", atualizadoEm: "07/06/2026 06:50" },
];

const faseOrdem: Fase[] = ["DETECÇÃO", "ANÁLISE", "CONTENÇÃO", "CORREÇÃO", "RECUPERAÇÃO", "ENCERRADO"];

const faseConfig: Record<Fase, string> = {
  "DETECÇÃO":    "text-red-400 bg-red-900/20 border-red-800/40",
  "ANÁLISE":     "text-amber-400 bg-amber-900/20 border-amber-800/40",
  "CONTENÇÃO":   "text-orange-400 bg-orange-900/20 border-orange-800/40",
  "CORREÇÃO":    "text-blue-400 bg-blue-900/20 border-blue-800/40",
  "RECUPERAÇÃO": "text-purple-400 bg-purple-900/20 border-purple-800/40",
  "ENCERRADO":   "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const severidadeConfig: Record<Severidade, string> = {
  "BAIXA":   "text-emerald-400 bg-emerald-900/30 border-emerald-800/50",
  "MÉDIA":   "text-amber-400 bg-amber-900/30 border-amber-800/50",
  "ALTA":    "text-orange-400 bg-orange-900/30 border-orange-800/50",
  "CRÍTICA": "text-red-400 bg-red-900/30 border-red-800/50",
};

const RelatoriosIncidentes = () => {
  const navigate = useNavigate();
  const [dados, setDados] = useState(incidentes);
  const [filtroFase, setFiltroFase] = useState<Fase | "">("");

  const abertos    = dados.filter((i) => i.fase !== "ENCERRADO").length;
  const criticos   = dados.filter((i) => i.severidade === "CRÍTICA" && i.fase !== "ENCERRADO").length;
  const encerrados = dados.filter((i) => i.fase === "ENCERRADO").length;

  const filtrados = filtroFase ? dados.filter((i) => i.fase === filtroFase) : dados;

  const avancarFase = (id: string) => {
    setDados((prev) =>
      prev.map((inc) => {
        if (inc.id !== id || inc.fase === "ENCERRADO") return inc;
        const idx = faseOrdem.indexOf(inc.fase);
        const proximaFase = faseOrdem[idx + 1] ?? inc.fase;
        return { ...inc, fase: proximaFase, atualizadoEm: new Date().toLocaleString("pt-BR") };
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
        <h1 className="text-2xl font-bold text-white">Relatórios de Incidentes</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Registro e acompanhamento de incidentes de segurança com fluxo completo: Detecção → Análise → Contenção → Correção → Recuperação → Encerrado. (doc/10 — Resposta a Incidentes)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Em Andamento</p>
          <p className="text-3xl font-bold text-amber-400">{abertos}</p>
          <p className="text-xs text-neutral-500 mt-1">Incidentes ativos</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Críticos Ativos</p>
          <p className="text-3xl font-bold text-red-400">{criticos}</p>
          <p className="text-xs text-neutral-500 mt-1">Máxima prioridade</p>
        </div>
        <div className="bg-neutral-900 border border-emerald-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Encerrados</p>
          <p className="text-3xl font-bold text-emerald-400">{encerrados}</p>
          <p className="text-xs text-neutral-500 mt-1">Resolvidos com relatório</p>
        </div>
      </div>

      {/* Fase filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-neutral-400">Fase:</span>
        {(["", ...faseOrdem] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFiltroFase(f as Fase | "")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all ${
              filtroFase === f
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {f || "Todas"}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Título</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Severidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Fase</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Responsável</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Aberto em</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((inc) => (
              <tr key={inc.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{inc.id}</td>
                <td className="px-4 py-3">
                  <div>
                    <p className="text-white font-medium">{inc.titulo}</p>
                    <p className="text-neutral-500 text-xs mt-0.5 max-w-xs">{inc.descricao}</p>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${severidadeConfig[inc.severidade]}`}>
                    {inc.severidade === "CRÍTICA" ? <AlertTriangle size={10} /> : <FileText size={10} />}
                    {inc.severidade}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${faseConfig[inc.fase]}`}>
                    {inc.fase === "ENCERRADO" ? <CheckCircle size={10} /> : <Clock size={10} />}
                    {inc.fase}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs font-mono">{inc.responsavel}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{inc.abertoEm}</td>
                <td className="px-4 py-3">
                  {inc.fase !== "ENCERRADO" ? (
                    <button
                      onClick={() => avancarFase(inc.id)}
                      className="px-3 py-1.5 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all whitespace-nowrap"
                    >
                      Avançar Fase →
                    </button>
                  ) : (
                    <span className="text-neutral-600 text-xs">Encerrado</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600">
        RN-SEC-001: Toda ação administrativa é auditada. RN-SEC-004: Toda movimentação é rastreável.
      </p>
    </div>
  );
};

export default RelatoriosIncidentes;
