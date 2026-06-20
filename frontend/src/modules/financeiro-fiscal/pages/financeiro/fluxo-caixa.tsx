import { useState, useEffect } from "react";
import { TrendingUp, TrendingDown, RefreshCw, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { estatisticasCorridas } from "../../../../services/corridas.service";
import { fmtBRL } from "../../../../lib/utils";

interface Movimento {
  id: string;
  tipo: "ENTRADA" | "SAIDA";
  descricao: string;
  valor: number;
  data: string;
  categoria: string;
}

const mockMovimentos: Movimento[] = [
  { id: "1", tipo: "ENTRADA", descricao: "Corridas finalizadas",      valor: 18450.00, data: "2026-06-13", categoria: "Corridas" },
  { id: "2", tipo: "SAIDA",   descricao: "Repasse motoristas",        valor: 12915.00, data: "2026-06-13", categoria: "Repasses" },
  { id: "3", tipo: "ENTRADA", descricao: "Taxa plataforma",           valor: 5535.00,  data: "2026-06-12", categoria: "Taxas" },
  { id: "4", tipo: "SAIDA",   descricao: "Royalties franquias",       valor: 2200.00,  data: "2026-06-12", categoria: "Royalties" },
  { id: "5", tipo: "ENTRADA", descricao: "Assinatura White Label",    valor: 3500.00,  data: "2026-06-11", categoria: "Assinaturas" },
  { id: "6", tipo: "SAIDA",   descricao: "Custos operacionais",       valor: 1800.00,  data: "2026-06-11", categoria: "Operacional" },
  { id: "7", tipo: "ENTRADA", descricao: "Corridas agendadas",        valor: 4200.00,  data: "2026-06-10", categoria: "Corridas" },
  { id: "8", tipo: "SAIDA",   descricao: "Infraestrutura cloud",      valor: 950.00,   data: "2026-06-10", categoria: "Infraestrutura" },
];

const FluxoCaixa: React.FC = () => {
  const [stats, setStats] = useState<{ receitaTotal: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<"ENTRADA" | "SAIDA" | "">("");

  useEffect(() => {
    estatisticasCorridas().then(s => setStats(s)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const entradas = mockMovimentos.filter(m => m.tipo === "ENTRADA").reduce((s, m) => s + m.valor, 0);
  const saidas   = mockMovimentos.filter(m => m.tipo === "SAIDA").reduce((s, m) => s + m.valor, 0);
  const saldo    = entradas - saidas;

  const filtrados = filtro ? mockMovimentos.filter(m => m.tipo === filtro) : mockMovimentos;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Fluxo de Caixa</h2>
        <p className="text-neutral-400 text-sm mt-1">Movimentações financeiras — entradas e saídas da operação.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={18} className="text-green-400" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide">Total Entradas</p>
          </div>
          <p className="text-3xl font-bold text-green-400">{fmtBRL(entradas)}</p>
          <p className="text-xs text-neutral-500 mt-1">{loading ? "…" : fmtBRL(stats?.receitaTotal ?? 0)} via corridas</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <TrendingDown size={18} className="text-red-400" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide">Total Saídas</p>
          </div>
          <p className="text-3xl font-bold text-red-400">{fmtBRL(saidas)}</p>
          <p className="text-xs text-neutral-500 mt-1">Repasses + operacional</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <p className="text-xs text-neutral-400 uppercase tracking-wide">Saldo Período</p>
          </div>
          <p className={`text-3xl font-bold ${saldo >= 0 ? "text-blue-400" : "text-red-400"}`}>{fmtBRL(saldo)}</p>
          <p className="text-xs text-neutral-500 mt-1">Entradas − Saídas</p>
        </div>
      </div>

      <div className="flex gap-2">
        {(["", "ENTRADA", "SAIDA"] as const).map(f => (
          <button key={f} onClick={() => setFiltro(f)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === f ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {f || "Todos"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Categoria</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Data</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Valor</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(m => (
              <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  {m.tipo === "ENTRADA"
                    ? <span className="inline-flex items-center gap-1 text-xs text-green-400 font-semibold"><ArrowUpRight size={12} /> Entrada</span>
                    : <span className="inline-flex items-center gap-1 text-xs text-red-400 font-semibold"><ArrowDownRight size={12} /> Saída</span>
                  }
                </td>
                <td className="px-4 py-3 text-neutral-200">{m.descricao}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{m.categoria}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{new Date(m.data).toLocaleDateString("pt-BR")}</td>
                <td className={`px-4 py-3 text-right font-semibold ${m.tipo === "ENTRADA" ? "text-green-400" : "text-red-400"}`}>
                  {m.tipo === "SAIDA" ? "- " : "+ "}{fmtBRL(m.valor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FluxoCaixa;
