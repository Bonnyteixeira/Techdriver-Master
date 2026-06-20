import { useState } from "react";
import { FileText, Plus, CheckCircle, Clock, AlertCircle } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

type StatusAdit = "VIGENTE" | "PENDENTE_ASSINATURA" | "EXPIRADO" | "CANCELADO";

interface Aditivo {
  id: string;
  numero: string;
  contratoRef: string;
  partes: string;
  objeto: string;
  dataAssinatura?: string;
  vigencia: string;
  status: StatusAdit;
}

const aditivos: Aditivo[] = [
  { id: "a1", numero: "ADD-001/2026", contratoRef: "CTR-001/2025", partes: "TechDriver × Franquia BH",       objeto: "Reajuste de royalties para 8% (era 7%)",       dataAssinatura: "2026-01-10", vigencia: "2026-01-10", status: "VIGENTE" },
  { id: "a2", numero: "ADD-002/2026", contratoRef: "CTR-003/2025", partes: "TechDriver × MotoFácil App",    objeto: "Inclusão de módulo de entregas no plano Pro",  dataAssinatura: "2026-03-01", vigencia: "2026-03-01", status: "VIGENTE" },
  { id: "a3", numero: "ADD-003/2026", contratoRef: "CTR-002/2025", partes: "TechDriver × TaxiNow Corp",     objeto: "Suspensão temporária por inadimplência",       vigencia: "2026-06-01",      status: "PENDENTE_ASSINATURA" },
  { id: "a4", numero: "ADD-004/2026", contratoRef: "CTR-005/2025", partes: "TechDriver × Franquia Salvador",objeto: "Prorrogação de contrato por 12 meses",          vigencia: "2026-07-01",      status: "PENDENTE_ASSINATURA" },
  { id: "a5", numero: "ADD-005/2025", contratoRef: "CTR-004/2024", partes: "TechDriver × Franquia Goiânia", objeto: "Ajuste territorial da área de atuação",        dataAssinatura: "2025-08-15", vigencia: "2025-08-15", status: "EXPIRADO" },
];

const statusCfg: Record<StatusAdit, { cls: string; Icon: React.ElementType; label: string }> = {
  VIGENTE:              { cls: "text-green-400 bg-green-900/20 border-green-800/40",   Icon: CheckCircle, label: "Vigente" },
  PENDENTE_ASSINATURA:  { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",   Icon: Clock,       label: "Pend. Assinatura" },
  EXPIRADO:             { cls: "text-neutral-500 bg-neutral-800 border-neutral-700",   Icon: AlertCircle, label: "Expirado" },
  CANCELADO:            { cls: "text-red-400 bg-red-900/20 border-red-800/40",         Icon: AlertCircle, label: "Cancelado" },
};

const Aditivos: React.FC = () => {
  const [filtro, setFiltro] = useState<StatusAdit | "">("");

  const filtrados = filtro ? aditivos.filter(a => a.status === filtro) : aditivos;
  const vigentes  = aditivos.filter(a => a.status === "VIGENTE").length;
  const pendentes = aditivos.filter(a => a.status === "PENDENTE_ASSINATURA").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Aditivos Contratuais</h2>
          <p className="text-neutral-400 text-sm mt-1">Gerenciamento de aditivos e alterações em contratos vigentes.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Aditivo
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Vigentes</p></div>
          <p className="text-2xl font-bold text-green-400">{vigentes}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Pend. Assinatura</p></div>
          <p className="text-2xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><FileText size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total</p></div>
          <p className="text-2xl font-bold">{aditivos.length}</p>
        </div>
      </div>

      <div className="flex gap-2">
        {(["", "VIGENTE", "PENDENTE_ASSINATURA", "EXPIRADO", "CANCELADO"] as const).map(s => (
          <button key={s} onClick={() => setFiltro(s)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === s ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {s === "" ? "Todos" : s === "PENDENTE_ASSINATURA" ? "Pendente" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtrados.map(a => {
          const cfg = statusCfg[a.status];
          const Icon = cfg.Icon;
          return (
            <div key={a.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span className="font-mono text-xs text-neutral-400">{a.numero}</span>
                    <span className="text-xs text-neutral-600">ref: {a.contratoRef}</span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </div>
                  <p className="font-semibold text-sm mb-1">{a.objeto}</p>
                  <p className="text-xs text-neutral-500">Partes: {a.partes}</p>
                  <div className="flex gap-4 mt-2 text-xs text-neutral-600">
                    {a.dataAssinatura && <span>Assinado: {fmtDate(a.dataAssinatura)}</span>}
                    <span>Vigência: {fmtDate(a.vigencia)}</span>
                  </div>
                </div>
                <div className="flex gap-2 ml-4">
                  <button className="px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">Ver PDF</button>
                  {a.status === "PENDENTE_ASSINATURA" && (
                    <button className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-500 transition-all">Assinar</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Aditivos;
