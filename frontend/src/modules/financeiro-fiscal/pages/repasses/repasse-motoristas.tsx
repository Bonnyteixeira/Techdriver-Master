import { useState, useEffect } from "react";
import { RefreshCw, CheckCircle, Clock } from "lucide-react";
import { listarMotoristas, type Motorista } from "../../../../services/motoristas.service";
import { fmtBRL } from "../../../../lib/utils";

interface RepasseMotorista {
  motorista: Motorista;
  corridasNoMes: number;
  valorBruto: number;
  comissaoPlataforma: number;
  valorRepasse: number;
  status: "PENDENTE" | "PROCESSADO";
}

const RepasseMotoristas: React.FC = () => {
  const [repasses, setRepasses] = useState<RepasseMotorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);

  useEffect(() => {
    listarMotoristas({ status: "ATIVO", limit: 30 })
      .then(({ data }) => {
        setRepasses(data.map(m => {
          const corridasNoMes = Math.floor(Math.random() * 80) + 10;
          const valorBruto = corridasNoMes * (Math.random() * 20 + 15);
          const comissaoPlataforma = valorBruto * 0.3;
          return {
            motorista: m,
            corridasNoMes,
            valorBruto,
            comissaoPlataforma,
            valorRepasse: valorBruto - comissaoPlataforma,
            status: Math.random() > 0.5 ? "PROCESSADO" : "PENDENTE",
          } as RepasseMotorista;
        }));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const processar = (id: string) => {
    setProcessando(id);
    setTimeout(() => {
      setRepasses(prev => prev.map(r => r.motorista.id === id ? { ...r, status: "PROCESSADO" } : r));
      setProcessando(null);
    }, 800);
  };

  const totalPendente   = repasses.filter(r => r.status === "PENDENTE").reduce((s, r) => s + r.valorRepasse, 0);
  const totalProcessado = repasses.filter(r => r.status === "PROCESSADO").reduce((s, r) => s + r.valorRepasse, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Repasse Motoristas</h2>
        <p className="text-neutral-400 text-sm mt-1">Gestão dos repasses mensais aos motoristas.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Pendente de Repasse</p></div>
          <p className="text-2xl font-bold text-amber-400">{fmtBRL(totalPendente)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Processado</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalProcessado)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Motoristas</p>
          <p className="text-2xl font-bold">{repasses.length}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Corridas/Mês</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor Bruto</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Comissão (30%)</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Repasse</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500"><RefreshCw size={14} className="animate-spin inline mr-2" />Carregando...</td></tr>
            ) : repasses.map(r => (
              <tr key={r.motorista.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium">{r.motorista.nome}<br /><span className="text-xs text-neutral-500">{r.motorista.cidade}</span></td>
                <td className="px-4 py-3 text-neutral-300">{r.corridasNoMes}</td>
                <td className="px-4 py-3 text-right">{fmtBRL(r.valorBruto)}</td>
                <td className="px-4 py-3 text-right text-red-400">- {fmtBRL(r.comissaoPlataforma)}</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(r.valorRepasse)}</td>
                <td className="px-4 py-3">
                  {r.status === "PROCESSADO"
                    ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border text-green-400 bg-green-900/20 border-green-800/40"><CheckCircle size={11} /> Processado</span>
                    : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border text-amber-400 bg-amber-900/20 border-amber-800/40"><Clock size={11} /> Pendente</span>
                  }
                </td>
                <td className="px-4 py-3">
                  {r.status === "PENDENTE" && (
                    <button onClick={() => processar(r.motorista.id)} disabled={processando === r.motorista.id} className="px-2 py-1 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 transition-all">
                      {processando === r.motorista.id ? <RefreshCw size={12} className="animate-spin" /> : "Processar"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RepasseMotoristas;
