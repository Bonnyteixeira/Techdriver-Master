import { useState } from "react";
import { ArrowLeft, Brain, Shield, TrendingUp } from "lucide-react";
import { useNavigate } from "react-router-dom";

type AnalysisType = "FRAUD_RISK" | "DYNAMIC_PRICING";
type RiskLevel    = "LOW" | "MEDIUM" | "HIGH";

interface IaLog {
  id: string;
  analysisType: AnalysisType;
  entityType: string;
  entityId: string;
  riskLevel?: RiskLevel;
  multiplier?: number;
  score?: number;
  createdAt: string;
}

const logs: IaLog[] = [
  { id: "IA-001", analysisType: "FRAUD_RISK",       entityType: "payment",    entityId: "PAY-4821", riskLevel: "HIGH",   score: 78, createdAt: "10/06/2026 08:14" },
  { id: "IA-002", analysisType: "DYNAMIC_PRICING",  entityType: "zone",       entityId: "SP-NORTE", multiplier: 2.1,              createdAt: "10/06/2026 08:10" },
  { id: "IA-003", analysisType: "FRAUD_RISK",       entityType: "corrida",    entityId: "COR-2204", riskLevel: "MEDIUM", score: 45, createdAt: "10/06/2026 07:55" },
  { id: "IA-004", analysisType: "DYNAMIC_PRICING",  entityType: "zone",       entityId: "SP-SUL",   multiplier: 1.4,              createdAt: "10/06/2026 07:50" },
  { id: "IA-005", analysisType: "FRAUD_RISK",       entityType: "payment",    entityId: "PAY-9317", riskLevel: "HIGH",   score: 82, createdAt: "10/06/2026 07:40" },
  { id: "IA-006", analysisType: "DYNAMIC_PRICING",  entityType: "zone",       entityId: "SP-LESTE", multiplier: 1.0,              createdAt: "10/06/2026 07:30" },
  { id: "IA-007", analysisType: "FRAUD_RISK",       entityType: "corrida",    entityId: "COR-1103", riskLevel: "LOW",    score: 12, createdAt: "10/06/2026 07:20" },
  { id: "IA-008", analysisType: "FRAUD_RISK",       entityType: "payment",    entityId: "PAY-3301", riskLevel: "MEDIUM", score: 52, createdAt: "09/06/2026 23:58" },
];

const riskConfig: Record<RiskLevel, string> = {
  LOW:    "text-emerald-400 bg-emerald-900/30 border-emerald-800/50",
  MEDIUM: "text-amber-400 bg-amber-900/30 border-amber-800/50",
  HIGH:   "text-red-400 bg-red-900/30 border-red-800/50",
};

const IaLogs = () => {
  const navigate = useNavigate();
  const [filtroType, setFiltroType] = useState<AnalysisType | "">("");

  const fraudHigh    = logs.filter((l) => l.analysisType === "FRAUD_RISK" && l.riskLevel === "HIGH").length;
  const pricingAbove = logs.filter((l) => l.analysisType === "DYNAMIC_PRICING" && (l.multiplier ?? 1) > 1.5).length;
  const totalFraud   = logs.filter((l) => l.analysisType === "FRAUD_RISK").length;

  const filtrados = filtroType ? logs.filter((l) => l.analysisType === filtroType) : logs;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Logs de Análise IA</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Histórico de análises de risco de fraude e precificação dinâmica. (doc/14 §IA/ML — RN-IA-001)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <Shield size={14} className="text-red-400" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Fraude Alto Risco</p>
          </div>
          <p className="text-3xl font-bold text-red-400">{fraudHigh}</p>
          <p className="text-xs text-neutral-500 mt-1">Score ≥ 71 → BLOCK</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp size={14} className="text-amber-400" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Multiplicador &gt; 1.5x</p>
          </div>
          <p className="text-3xl font-bold text-amber-400">{pricingAbove}</p>
          <p className="text-xs text-neutral-500 mt-1">Zonas em demanda elevada</p>
        </div>
        <div className="bg-neutral-900 border border-[#0055FF]/30 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <Brain size={14} className="text-[#5599FF]" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Análises de Fraude</p>
          </div>
          <p className="text-3xl font-bold text-[#5599FF]">{totalFraud}</p>
          <p className="text-xs text-neutral-500 mt-1">últimas 24h</p>
        </div>
      </div>

      {/* Filtro */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">Tipo:</span>
        {(["", "FRAUD_RISK", "DYNAMIC_PRICING"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFiltroType(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtroType === t
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {t === "" ? "Todos" : t === "FRAUD_RISK" ? "Fraude" : "Precificação"}
          </button>
        ))}
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Entidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID Entidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Resultado</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Data/Hora</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((l) => (
              <tr key={l.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{l.id}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${
                    l.analysisType === "FRAUD_RISK"
                      ? "text-red-300 bg-red-900/20 border-red-800/40"
                      : "text-[#5599FF] bg-[#0055FF]/10 border-[#0055FF]/30"
                  }`}>
                    {l.analysisType === "FRAUD_RISK" ? <Shield size={9} /> : <TrendingUp size={9} />}
                    {l.analysisType === "FRAUD_RISK" ? "Fraude" : "Precificação"}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{l.entityType}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-400">{l.entityId}</td>
                <td className="px-4 py-3">
                  {l.analysisType === "FRAUD_RISK" && l.riskLevel ? (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${riskConfig[l.riskLevel]}`}>
                      {l.riskLevel} ({l.score})
                    </span>
                  ) : (
                    <span className="text-white font-semibold">{l.multiplier}x</span>
                  )}
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{l.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600">
        Scoring: 0–30 → LOW (APPROVE) · 31–70 → MEDIUM (REVIEW) · 71–100 → HIGH (BLOCK). RN-IA-001: todos os resultados são persistidos.
      </p>
    </div>
  );
};

export default IaLogs;
