import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const motoristas = [
  { id: "MOT-001", nome: "Carlos Silva",    saldo: 480.50,  corridas: 42, ultimaAtualizacao: "10/06/2026 09:14" },
  { id: "MOT-002", nome: "Fernanda Lima",   saldo: 1240.00, corridas: 87, ultimaAtualizacao: "10/06/2026 08:50" },
  { id: "MOT-003", nome: "Ricardo Santos",  saldo: 320.75,  corridas: 29, ultimaAtualizacao: "10/06/2026 08:30" },
  { id: "MOT-004", nome: "Patricia Costa",  saldo: 0.00,    corridas: 5,  ultimaAtualizacao: "09/06/2026 21:00" },
  { id: "MOT-005", nome: "Josué Pereira",   saldo: 2150.30, corridas: 155, ultimaAtualizacao: "10/06/2026 07:55" },
];

const SaldoMotoristas = () => {
  const navigate = useNavigate();
  return (
    <div className="space-y-5">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Saldo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Corridas</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Última atualização</th>
            </tr>
          </thead>
          <tbody>
            {motoristas.map((m) => (
              <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 text-white font-medium">{m.nome}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{m.id}</td>
                <td className="px-4 py-3 font-bold text-emerald-400">R$ {m.saldo.toFixed(2)}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{m.corridas}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{m.ultimaAtualizacao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default SaldoMotoristas;
