import { useState } from "react";
import { Check, Edit, Plus } from "lucide-react";
import { fmtBRL } from "../../../../../lib/utils";

interface Plano {
  id: string;
  nome: string;
  preco: number;
  ciclo: "MENSAL" | "ANUAL";
  corridas: number | "ILIMITADO";
  motoristas: number | "ILIMITADO";
  suporte: string;
  recursos: string[];
  ativo: boolean;
  assinantes: number;
}

const planos: Plano[] = [
  {
    id: "p1", nome: "Basic", preco: 980, ciclo: "MENSAL", corridas: 1000, motoristas: 50, suporte: "Email (48h)", assinantes: 2, ativo: true,
    recursos: ["App motorista + passageiro", "Painel admin básico", "Relatórios mensais", "Suporte via email"],
  },
  {
    id: "p2", nome: "Starter", preco: 1800, ciclo: "MENSAL", corridas: 5000, motoristas: 200, suporte: "Email + Chat (24h)", assinantes: 2, ativo: true,
    recursos: ["Tudo do Basic", "Mapa de calor", "Tarifas dinâmicas", "Dashboard avançado", "API de integração"],
  },
  {
    id: "p3", nome: "Pro", preco: 3500, ciclo: "MENSAL", corridas: "ILIMITADO", motoristas: "ILIMITADO", suporte: "Suporte dedicado (8h)", assinantes: 3, ativo: true,
    recursos: ["Tudo do Starter", "Multi-cidade", "White Label completo", "BI e relatórios customizados", "SLA garantido 99.5%", "Gerente de conta dedicado"],
  },
  {
    id: "p4", nome: "Enterprise", preco: 8500, ciclo: "MENSAL", corridas: "ILIMITADO", motoristas: "ILIMITADO", suporte: "24/7 SLA 4h", assinantes: 0, ativo: false,
    recursos: ["Tudo do Pro", "Infraestrutura dedicada", "Integrações customizadas", "Treinamento in-loco", "SLA 99.9%"],
  },
];

const Planos: React.FC = () => {
  const [editando, setEditando] = useState<string | null>(null);

  const mrr = planos.filter(p => p.ativo).reduce((s, p) => s + p.preco * p.assinantes, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Planos White Label</h2>
          <p className="text-neutral-400 text-sm mt-1">Gerencie valores, recursos e limites de cada plano.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Plano
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">MRR Total</p>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(mrr)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Planos Ativos</p>
          <p className="text-2xl font-bold">{planos.filter(p => p.ativo).length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Assinantes</p>
          <p className="text-2xl font-bold text-green-400">{planos.reduce((s, p) => s + p.assinantes, 0)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {planos.map(p => (
          <div key={p.id} className={`bg-neutral-900 border rounded-xl p-5 transition-all ${p.ativo ? "border-neutral-700" : "border-neutral-800 opacity-60"}`}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold">{p.nome}</h3>
                  {!p.ativo && <span className="text-xs text-neutral-500 bg-neutral-800 px-2 py-0.5 rounded">Inativo</span>}
                </div>
                <p className="text-2xl font-bold text-blue-400 mt-1">{fmtBRL(p.preco)}<span className="text-sm text-neutral-500 font-normal">/mês</span></p>
              </div>
              <div className="text-right">
                <p className="text-xs text-neutral-500">{p.assinantes} assinante(s)</p>
                <button onClick={() => setEditando(editando === p.id ? null : p.id)} className="mt-1 flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                  <Edit size={10} /> Editar
                </button>
              </div>
            </div>
            <div className="text-xs text-neutral-500 mb-3 flex gap-3">
              <span>Corridas: <strong className="text-white">{p.corridas === "ILIMITADO" ? "∞" : p.corridas.toLocaleString("pt-BR")}</strong></span>
              <span>Motoristas: <strong className="text-white">{p.motoristas === "ILIMITADO" ? "∞" : p.motoristas}</strong></span>
            </div>
            <ul className="space-y-1.5">
              {p.recursos.map(r => (
                <li key={r} className="flex items-center gap-2 text-xs text-neutral-400">
                  <Check size={11} className="text-green-400 flex-shrink-0" /> {r}
                </li>
              ))}
            </ul>
            <div className="mt-3 pt-3 border-t border-neutral-800 text-xs text-neutral-500">
              Suporte: <span className="text-neutral-300">{p.suporte}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Planos;
