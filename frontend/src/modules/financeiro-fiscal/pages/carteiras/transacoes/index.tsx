import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const transacoes = [
  { id: "TXN-001", motorista: "Carlos Silva",   tipo: "CREDITO",  descricao: "Corrida COR-441",    valor: 24.50,  data: "10/06/2026 09:14" },
  { id: "TXN-002", motorista: "Fernanda Lima",  tipo: "CREDITO",  descricao: "Corrida COR-440",    valor: 18.00,  data: "10/06/2026 08:50" },
  { id: "TXN-003", motorista: "Carlos Silva",   tipo: "DEBITO",   descricao: "Saque processado",   valor: -200.00,data: "10/06/2026 08:00" },
  { id: "TXN-004", motorista: "Josué Pereira",  tipo: "CREDITO",  descricao: "Corrida COR-438",    valor: 35.80,  data: "10/06/2026 07:55" },
  { id: "TXN-005", motorista: "Ricardo Santos", tipo: "CREDITO",  descricao: "Bônus produtividade",valor: 50.00,  data: "09/06/2026 18:00" },
];

const TransacoesCarteira = () => {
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
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Data</th>
            </tr>
          </thead>
          <tbody>
            {transacoes.map((t) => (
              <tr key={t.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{t.id}</td>
                <td className="px-4 py-3 text-white text-sm">{t.motorista}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${t.tipo === "CREDITO" ? "text-emerald-400 bg-emerald-900/30 border-emerald-800/50" : "text-red-400 bg-red-900/30 border-red-800/50"}`}>
                    {t.tipo}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-300 text-xs">{t.descricao}</td>
                <td className={`px-4 py-3 font-bold text-sm ${t.valor >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  R$ {Math.abs(t.valor).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{t.data}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default TransacoesCarteira;
