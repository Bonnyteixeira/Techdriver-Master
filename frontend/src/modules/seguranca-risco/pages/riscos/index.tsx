import { useState } from "react";
import { ArrowLeft, TrendingUp, TrendingDown, Minus, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";

type NivelRisco = "BAIXO" | "MÉDIO" | "ALTO" | "CRÍTICO";

interface ItemRisco {
  id: string;
  categoria: string;
  descricao: string;
  nivel: NivelRisco;
  ocorrencias: number;
  tendencia: "UP" | "DOWN" | "STABLE";
  ultimaOcorrencia: string;
}

const itens: ItemRisco[] = [
  { id: "RSK-001", categoria: "Autenticação",    descricao: "Falhas de autenticação consecutivas (brute force)",          nivel: "ALTO",    ocorrencias: 47,  tendencia: "UP",     ultimaOcorrencia: "07/06/2026 01:33" },
  { id: "RSK-002", categoria: "Acesso",          descricao: "Tentativas de acesso a recursos fora da permissão",           nivel: "MÉDIO",   ocorrencias: 12,  tendencia: "STABLE", ultimaOcorrencia: "06/06/2026 20:15" },
  { id: "RSK-003", categoria: "Infraestrutura",  descricao: "Pico anormal de requisições — possível ataque DDoS",          nivel: "CRÍTICO", ocorrencias: 3,   tendencia: "UP",     ultimaOcorrencia: "06/06/2026 03:44" },
  { id: "RSK-004", categoria: "Dados",           descricao: "Consultas sem validação de tenant_id detectadas",             nivel: "ALTO",    ocorrencias: 2,   tendencia: "DOWN",   ultimaOcorrencia: "05/06/2026 14:20" },
  { id: "RSK-005", categoria: "Comportamento",   descricao: "Comportamento suspeito em horário incomum (3h–5h)",           nivel: "MÉDIO",   ocorrencias: 29,  tendencia: "UP",     ultimaOcorrencia: "07/06/2026 04:01" },
  { id: "RSK-006", categoria: "Upload",          descricao: "Arquivo com MIME type inválido rejeitado no upload",          nivel: "BAIXO",   ocorrencias: 8,   tendencia: "STABLE", ultimaOcorrencia: "05/06/2026 11:18" },
];

const nivelConfig: Record<NivelRisco, { color: string; bg: string }> = {
  "BAIXO":   { color: "text-emerald-400", bg: "bg-emerald-900/30 border-emerald-800/50" },
  "MÉDIO":   { color: "text-amber-400",   bg: "bg-amber-900/30 border-amber-800/50" },
  "ALTO":    { color: "text-orange-400",  bg: "bg-orange-900/30 border-orange-800/50" },
  "CRÍTICO": { color: "text-red-400",     bg: "bg-red-900/30 border-red-800/50" },
};

const Riscos = () => {
  const navigate = useNavigate();
  const [filtro, setFiltro] = useState<NivelRisco | "">("");

  const criticos = itens.filter((i) => i.nivel === "CRÍTICO").length;
  const altos    = itens.filter((i) => i.nivel === "ALTO").length;
  const subindo  = itens.filter((i) => i.tendencia === "UP").length;

  const filtrados = filtro ? itens.filter((i) => i.nivel === filtro) : itens;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Riscos Operacionais</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Monitoramento contínuo de tentativas de invasão, picos anormais, comportamentos suspeitos e falhas de autenticação. (doc/10 — Monitoramento de Segurança)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Críticos</p>
          <p className="text-3xl font-bold text-red-400">{criticos}</p>
          <p className="text-xs text-neutral-500 mt-1">Requerem ação imediata</p>
        </div>
        <div className="bg-neutral-900 border border-orange-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Alto Risco</p>
          <p className="text-3xl font-bold text-orange-400">{altos}</p>
          <p className="text-xs text-neutral-500 mt-1">Prioridade alta</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Tendência Crescente</p>
          <p className="text-3xl font-bold text-amber-400">{subindo}</p>
          <p className="text-xs text-neutral-500 mt-1">Riscos em escalada</p>
        </div>
      </div>

      {/* Fluxo de Resposta */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-3">Fluxo de Resposta a Incidentes (RN-SEC-001)</p>
        <div className="flex items-center gap-2 flex-wrap">
          {["Detecção", "Análise", "Contenção", "Correção", "Recuperação", "Relatório Final"].map((etapa, i, arr) => (
            <div key={etapa} className="flex items-center gap-2">
              <span className="px-3 py-1 bg-neutral-800 border border-neutral-700 rounded-lg text-xs text-neutral-300 font-medium">{etapa}</span>
              {i < arr.length - 1 && <span className="text-neutral-600 text-xs">→</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">Filtrar:</span>
        {(["", "BAIXO", "MÉDIO", "ALTO", "CRÍTICO"] as const).map((n) => (
          <button
            key={n}
            onClick={() => setFiltro(n)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtro === n
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {n || "Todos"}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Categoria</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Nível</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ocorrências</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tendência</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Última Ocorrência</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((item) => {
              const cfg = nivelConfig[item.nivel];
              return (
                <tr key={item.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{item.id}</td>
                  <td className="px-4 py-3 text-white font-medium">{item.categoria}</td>
                  <td className="px-4 py-3 text-neutral-300 text-xs max-w-xs">{item.descricao}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.bg} ${cfg.color}`}>
                      <AlertTriangle size={10} /> {item.nivel}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300 font-mono text-sm">{item.ocorrencias}</td>
                  <td className="px-4 py-3">
                    {item.tendencia === "UP"     && <TrendingUp   size={16} className="text-red-400" />}
                    {item.tendencia === "DOWN"   && <TrendingDown size={16} className="text-emerald-400" />}
                    {item.tendencia === "STABLE" && <Minus        size={16} className="text-neutral-500" />}
                  </td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{item.ultimaOcorrencia}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Riscos;
