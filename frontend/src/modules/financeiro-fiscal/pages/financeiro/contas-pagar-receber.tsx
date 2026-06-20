import { useState } from "react";
import { CheckCircle, Clock, AlertCircle, Plus } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

type StatusConta = "PENDENTE" | "PAGO" | "VENCIDO";
type TipoConta = "PAGAR" | "RECEBER";

interface Conta {
  id: string;
  tipo: TipoConta;
  descricao: string;
  valor: number;
  vencimento: string;
  status: StatusConta;
  parceiro: string;
}

const mockContas: Conta[] = [
  { id: "C001", tipo: "RECEBER", descricao: "Mensalidade White Label — ClienteA", valor: 3500, vencimento: "2026-06-15", status: "PENDENTE", parceiro: "ClienteA Ltda" },
  { id: "C002", tipo: "PAGAR",   descricao: "Infraestrutura AWS",                 valor: 950,  vencimento: "2026-06-10", status: "PAGO",     parceiro: "Amazon Web Services" },
  { id: "C003", tipo: "RECEBER", descricao: "Royalties franquia — BH",            valor: 2200, vencimento: "2026-06-05", status: "VENCIDO",  parceiro: "Franquia BH" },
  { id: "C004", tipo: "PAGAR",   descricao: "Licença software ERP",               valor: 450,  vencimento: "2026-06-20", status: "PENDENTE", parceiro: "Software SA" },
  { id: "C005", tipo: "RECEBER", descricao: "Taxa plataforma — Junho",            valor: 8200, vencimento: "2026-06-30", status: "PENDENTE", parceiro: "Operação Própria" },
];

const statusCfg: Record<StatusConta, { label: string; cls: string; Icon: React.ElementType }> = {
  PENDENTE: { label: "Pendente", cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", Icon: Clock },
  PAGO:     { label: "Pago",     cls: "text-green-400 bg-green-900/20 border-green-800/40", Icon: CheckCircle },
  VENCIDO:  { label: "Vencido",  cls: "text-red-400 bg-red-900/20 border-red-800/40",       Icon: AlertCircle },
};

const ContasPagarReceber: React.FC = () => {
  const [contas, setContas] = useState<Conta[]>(mockContas);
  const [filtroTipo, setFiltroTipo] = useState<TipoConta | "">("");
  const [filtroStatus, setFiltroStatus] = useState<StatusConta | "">("");

  const pagar = (id: string) => setContas(prev => prev.map(c => c.id === id ? { ...c, status: "PAGO" as StatusConta } : c));

  const filtradas = contas.filter(c => {
    if (filtroTipo && c.tipo !== filtroTipo) return false;
    if (filtroStatus && c.status !== filtroStatus) return false;
    return true;
  });

  const totalReceber = contas.filter(c => c.tipo === "RECEBER" && c.status !== "PAGO").reduce((s, c) => s + c.valor, 0);
  const totalPagar   = contas.filter(c => c.tipo === "PAGAR"   && c.status !== "PAGO").reduce((s, c) => s + c.valor, 0);
  const vencidas     = contas.filter(c => c.status === "VENCIDO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Contas a Pagar / Receber</h2>
          <p className="text-neutral-400 text-sm mt-1">Controle de obrigações financeiras.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Nova Conta
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">A Receber</p>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalReceber)}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">A Pagar</p>
          <p className="text-2xl font-bold text-red-400">{fmtBRL(totalPagar)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Vencidas</p>
          <p className="text-2xl font-bold text-amber-400">{vencidas}</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {(["", "PAGAR", "RECEBER"] as const).map(t => (
          <button key={t} onClick={() => setFiltroTipo(t)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtroTipo === t ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {t || "Todos"}
          </button>
        ))}
        <span className="text-neutral-700 px-1">|</span>
        {(["", "PENDENTE", "PAGO", "VENCIDO"] as const).map(s => (
          <button key={s} onClick={() => setFiltroStatus(s)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtroStatus === s ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {s || "Todos status"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Parceiro</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map(c => {
              const cfg = statusCfg[c.status];
              const Icon = cfg.Icon;
              return (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold ${c.tipo === "RECEBER" ? "text-green-400" : "text-red-400"}`}>{c.tipo}</span>
                  </td>
                  <td className="px-4 py-3 text-neutral-200">{c.descricao}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{c.parceiro}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{new Date(c.vencimento).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtBRL(c.valor)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={11} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {c.status === "PENDENTE" && c.tipo === "PAGAR" && (
                      <button onClick={() => pagar(c.id)} className="px-2 py-1 text-xs bg-green-900/30 text-green-400 border border-green-800/40 rounded-lg hover:bg-green-900/50 transition-all">Marcar Pago</button>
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

export default ContasPagarReceber;
