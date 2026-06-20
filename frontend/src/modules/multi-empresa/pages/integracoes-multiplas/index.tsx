import { useState } from "react";
import { RefreshCw, CheckCircle, AlertTriangle, Plus } from "lucide-react";

type StatusInteg = "ATIVO" | "ERRO" | "INATIVO";

interface IntegracaoMulti {
  id: string;
  nome: string;
  tipo: string;
  empresa: string;
  status: StatusInteg;
  ultimaSync: string;
  versao: string;
}

const integracoes: IntegracaoMulti[] = [
  { id: "i1", nome: "Asaas",           tipo: "PAGAMENTO",     empresa: "Global",           status: "ATIVO",   ultimaSync: "há 2 min",   versao: "v3" },
  { id: "i2", nome: "Google Maps",     tipo: "MAPA",          empresa: "Global",           status: "ATIVO",   ultimaSync: "há 1 min",   versao: "v3.55" },
  { id: "i3", nome: "Firebase FCM",    tipo: "NOTIFICACAO",   empresa: "Global",           status: "ATIVO",   ultimaSync: "há 5 min",   versao: "v10" },
  { id: "i4", nome: "Omie",            tipo: "ERP",           empresa: "TechDriver BH",    status: "ATIVO",   ultimaSync: "há 30 min",  versao: "v1" },
  { id: "i5", nome: "WhatsApp API",    tipo: "COMUNICACAO",   empresa: "Mototaxi SP",      status: "ERRO",    ultimaSync: "há 1h",      versao: "v2.1" },
  { id: "i6", nome: "NFe.io",          tipo: "FISCAL",        empresa: "Global",           status: "ATIVO",   ultimaSync: "há 10 min",  versao: "v1" },
  { id: "i7", nome: "Stripe",          tipo: "PAGAMENTO",     empresa: "RioMov",           status: "INATIVO", ultimaSync: "há 2 dias",  versao: "v2023" },
];

const statusCfg: Record<StatusInteg, { cls: string; icon: React.ReactNode }> = {
  ATIVO:   { cls: "text-green-400 bg-green-900/20 border-green-800/40",  icon: <CheckCircle size={10} /> },
  ERRO:    { cls: "text-red-400 bg-red-900/20 border-red-800/40",         icon: <AlertTriangle size={10} /> },
  INATIVO: { cls: "text-neutral-500 bg-neutral-800 border-neutral-700",  icon: null },
};

const tipoCor: Record<string, string> = {
  PAGAMENTO:   "text-green-400",
  MAPA:        "text-blue-400",
  NOTIFICACAO: "text-amber-400",
  ERP:         "text-purple-400",
  COMUNICACAO: "text-emerald-400",
  FISCAL:      "text-orange-400",
};

const IntegracoesMultiplas: React.FC = () => {
  const [sincronizando, setSincronizando] = useState<string | null>(null);

  const sincronizar = (id: string) => {
    setSincronizando(id);
    setTimeout(() => setSincronizando(null), 1200);
  };

  const ativas = integracoes.filter(i => i.status === "ATIVO").length;
  const comErro = integracoes.filter(i => i.status === "ERRO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Integrações Múltiplas</h2>
          <p className="text-neutral-400 text-sm mt-1">APIs externas, gateways e integrações configuradas por empresa.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Nova Integração
        </button>
      </div>

      {comErro > 0 && (
        <div className="bg-red-900/20 border border-red-800/50 rounded-xl px-4 py-3 flex items-center gap-2 text-red-400 text-sm">
          <AlertTriangle size={14} /> {comErro} integração{comErro > 1 ? "ões com erro" : " com erro"} — requer atenção.
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Ativas</p></div>
          <p className="text-2xl font-bold text-green-400">{ativas}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertTriangle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Com Erro</p></div>
          <p className="text-2xl font-bold text-red-400">{comErro}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total</p>
          <p className="text-2xl font-bold">{integracoes.length}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Integração</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Empresa</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Último Sync</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {integracoes.map(i => {
              const cfg = statusCfg[i.status];
              return (
                <tr key={i.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium">{i.nome}</p>
                    <p className="text-xs text-neutral-600">{i.versao}</p>
                  </td>
                  <td className="px-4 py-3 text-xs"><span className={`font-semibold ${tipoCor[i.tipo] ?? "text-neutral-400"}`}>{i.tipo}</span></td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{i.empresa}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>{cfg.icon}{i.status}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{i.ultimaSync}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => sincronizar(i.id)} disabled={sincronizando === i.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 disabled:opacity-40 transition-all">
                      <RefreshCw size={10} className={sincronizando === i.id ? "animate-spin" : ""} /> Sync
                    </button>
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

export default IntegracoesMultiplas;
