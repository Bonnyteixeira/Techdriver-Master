import { useState } from "react";
import { ArrowLeft, CheckCircle, Clock, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

type SaqueStatus = "PENDING" | "PROCESSED" | "REJECTED";

const saques = [
  { id: "SAQ-001", motorista: "Fernanda Lima",   valor: 500.00, pix: "111.222.333-44", status: "PENDING"   as SaqueStatus, solicitadoEm: "10/06/2026 07:00" },
  { id: "SAQ-002", motorista: "Carlos Silva",    valor: 200.00, pix: "444.555.666-77", status: "PROCESSED" as SaqueStatus, solicitadoEm: "09/06/2026 18:30" },
  { id: "SAQ-003", motorista: "Josué Pereira",   valor: 1000.00,pix: "777.888.999-00", status: "PENDING"   as SaqueStatus, solicitadoEm: "09/06/2026 15:45" },
  { id: "SAQ-004", motorista: "Patricia Costa",  valor: 80.00,  pix: "222.333.444-55", status: "REJECTED"  as SaqueStatus, solicitadoEm: "08/06/2026 10:10" },
];

const statusConfig: Record<SaqueStatus, { label: string; classes: string; icon: React.ReactNode }> = {
  PENDING:   { label: "Pendente",    classes: "text-amber-400 bg-amber-900/30 border-amber-800/50",   icon: <Clock size={10} /> },
  PROCESSED: { label: "Processado",  classes: "text-emerald-400 bg-emerald-900/30 border-emerald-800/50", icon: <CheckCircle size={10} /> },
  REJECTED:  { label: "Rejeitado",   classes: "text-red-400 bg-red-900/30 border-red-800/50",         icon: <XCircle size={10} /> },
};

const SaquesCarteira = () => {
  const navigate = useNavigate();
  const [dados, setDados] = useState(saques);

  const processar = (id: string) =>
    setDados((prev) => prev.map((s) => s.id === id ? { ...s, status: "PROCESSED" as SaqueStatus } : s));

  return (
    <div className="space-y-5">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Chave PIX</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Solicitado em</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {dados.map((s) => {
              const sc = statusConfig[s.status];
              return (
                <tr key={s.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{s.id}</td>
                  <td className="px-4 py-3 text-white font-medium">{s.motorista}</td>
                  <td className="px-4 py-3 font-bold text-white">R$ {s.valor.toFixed(2)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{s.pix}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${sc.classes}`}>
                      {sc.icon} {sc.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{s.solicitadoEm}</td>
                  <td className="px-4 py-3">
                    {s.status === "PENDING" ? (
                      <button
                        onClick={() => processar(s.id)}
                        className="px-3 py-1 text-xs bg-emerald-900/30 text-emerald-400 border border-emerald-800/50 rounded-lg hover:bg-emerald-900/60 transition-all"
                      >
                        Processar
                      </button>
                    ) : (
                      <span className="text-neutral-600 text-xs">—</span>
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
export default SaquesCarteira;
