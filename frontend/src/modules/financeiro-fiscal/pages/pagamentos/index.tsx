import { useState } from "react";
import { ArrowLeft, CheckCircle, XCircle, Clock, RotateCcw } from "lucide-react";
import { useNavigate } from "react-router-dom";

type PayStatus = "COMPLETED" | "PENDING" | "FAILED" | "REFUNDED";

interface Pagamento {
  id: string;
  corridaId: string;
  passageiro: string;
  valor: number;
  metodo: string;
  status: PayStatus;
  data: string;
}

const pagamentos: Pagamento[] = [
  { id: "PAY-001", corridaId: "COR-441", passageiro: "Ana Paula S.",    valor: 24.50, metodo: "Cartão",  status: "COMPLETED", data: "10/06/2026 09:14" },
  { id: "PAY-002", corridaId: "COR-440", passageiro: "Lucas M.",         valor: 18.00, metodo: "PIX",     status: "COMPLETED", data: "10/06/2026 08:50" },
  { id: "PAY-003", corridaId: "COR-439", passageiro: "Carla T.",         valor: 35.80, metodo: "Cartão",  status: "PENDING",   data: "10/06/2026 08:30" },
  { id: "PAY-004", corridaId: "COR-438", passageiro: "Marcos R.",        valor: 12.90, metodo: "Dinheiro",status: "COMPLETED", data: "10/06/2026 07:55" },
  { id: "PAY-005", corridaId: "COR-437", passageiro: "Sofia L.",         valor: 67.20, metodo: "Cartão",  status: "FAILED",    data: "10/06/2026 07:40" },
  { id: "PAY-006", corridaId: "COR-436", passageiro: "Pedro N.",         valor: 29.90, metodo: "PIX",     status: "REFUNDED",  data: "09/06/2026 23:10" },
  { id: "PAY-007", corridaId: "COR-435", passageiro: "Isabela C.",       valor: 44.00, metodo: "Cartão",  status: "COMPLETED", data: "09/06/2026 22:30" },
];

const statusConfig: Record<PayStatus, { label: string; classes: string; icon: React.ReactNode }> = {
  COMPLETED: { label: "Concluído", classes: "text-emerald-400 bg-emerald-900/30 border-emerald-800/50", icon: <CheckCircle size={10} /> },
  PENDING:   { label: "Pendente",  classes: "text-amber-400 bg-amber-900/30 border-amber-800/50",       icon: <Clock size={10} /> },
  FAILED:    { label: "Falhou",    classes: "text-red-400 bg-red-900/30 border-red-800/50",             icon: <XCircle size={10} /> },
  REFUNDED:  { label: "Estornado", classes: "text-neutral-400 bg-neutral-800 border-neutral-700",       icon: <RotateCcw size={10} /> },
};

const Pagamentos = () => {
  const navigate = useNavigate();
  const [filtroStatus, setFiltroStatus] = useState<PayStatus | "">("");
  const [estornoId,    setEstornoId]    = useState<string | null>(null);
  const [dados, setDados] = useState(pagamentos);

  const total     = dados.reduce((s, p) => p.status === "COMPLETED" ? s + p.valor : s, 0);
  const pendentes = dados.filter((p) => p.status === "PENDING").length;
  const falhas    = dados.filter((p) => p.status === "FAILED").length;

  const filtrados = filtroStatus ? dados.filter((p) => p.status === filtroStatus) : dados;

  const handleEstorno = (id: string) => {
    setDados((prev) => prev.map((p) => p.id === id ? { ...p, status: "REFUNDED" as PayStatus } : p));
    setEstornoId(id);
    setTimeout(() => setEstornoId(null), 3000);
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
        <h1 className="text-2xl font-bold text-white">Pagamentos</h1>
        <p className="text-neutral-400 text-sm mt-1">Lista de pagamentos e processamento de estornos.</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-emerald-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Receita (concluídos)</p>
          <p className="text-2xl font-bold text-emerald-400">R$ {total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Pendentes</p>
          <p className="text-3xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Falhas</p>
          <p className="text-3xl font-bold text-red-400">{falhas}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">Status:</span>
        {(["", "COMPLETED", "PENDING", "FAILED", "REFUNDED"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFiltroStatus(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtroStatus === s
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {s || "Todos"}
          </button>
        ))}
      </div>

      {estornoId && (
        <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
          <CheckCircle size={15} /> Estorno processado para {estornoId}
        </div>
      )}

      {/* Tabela */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Corrida</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Passageiro</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Método</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Data</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((p) => {
              const sc = statusConfig[p.status];
              return (
                <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{p.id}</td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{p.corridaId}</td>
                  <td className="px-4 py-3 text-white text-sm">{p.passageiro}</td>
                  <td className="px-4 py-3 text-white font-semibold">R$ {p.valor.toFixed(2)}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.metodo}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${sc.classes}`}>
                      {sc.icon} {sc.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.data}</td>
                  <td className="px-4 py-3">
                    {p.status === "COMPLETED" ? (
                      <button
                        onClick={() => handleEstorno(p.id)}
                        className="flex items-center gap-1 px-3 py-1 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-red-900/30 hover:text-red-300 hover:border-red-800/50 transition-all"
                      >
                        <RotateCcw size={11} /> Estornar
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

export default Pagamentos;
