import { useState } from "react";
import { Link2, CheckCircle, XCircle, RefreshCw, Settings } from "lucide-react";

interface Integracao {
  id: string;
  sistema: string;
  descricao: string;
  tipo: "ERP" | "CONTABIL" | "BANCARIO" | "FISCAL";
  status: "ATIVO" | "INATIVO" | "ERRO";
  ultimaSync?: string;
}

const mockIntegracoes: Integracao[] = [
  { id: "i1", sistema: "Omie ERP",         descricao: "Sincronização de lançamentos contábeis e NF-e",            tipo: "ERP",      status: "ATIVO",   ultimaSync: "2026-06-13T08:32:00" },
  { id: "i2", sistema: "Conta Azul",       descricao: "Gestão financeira e fluxo de caixa automático",            tipo: "CONTABIL", status: "INATIVO"  },
  { id: "i3", sistema: "Fortes Tecnologia",descricao: "Escrituração fiscal SPED e obrigações acessórias",         tipo: "FISCAL",   status: "ATIVO",   ultimaSync: "2026-06-12T23:00:00" },
  { id: "i4", sistema: "Domínio Sistemas", descricao: "Integração com escritório contábil externo",               tipo: "CONTABIL", status: "ERRO",    ultimaSync: "2026-06-10T14:15:00" },
  { id: "i5", sistema: "Banco Santander",  descricao: "Open Banking — conciliação bancária automática",           tipo: "BANCARIO", status: "ATIVO",   ultimaSync: "2026-06-13T06:00:00" },
  { id: "i6", sistema: "Prosoft",          descricao: "Importação de XML e geração de guias GNRE",                tipo: "FISCAL",   status: "INATIVO"  },
];

const statusCfg = {
  ATIVO:   { cls: "text-green-400 bg-green-900/20 border-green-800/40", Icon: CheckCircle, label: "Ativo" },
  INATIVO: { cls: "text-neutral-400 bg-neutral-800 border-neutral-700", Icon: XCircle,     label: "Inativo" },
  ERRO:    { cls: "text-red-400 bg-red-900/20 border-red-800/40",       Icon: XCircle,     label: "Erro" },
};

const tipoCor: Record<Integracao["tipo"], string> = {
  ERP:      "text-blue-400 bg-blue-900/20 border-blue-800/40",
  CONTABIL: "text-purple-400 bg-purple-900/20 border-purple-800/40",
  BANCARIO: "text-green-400 bg-green-900/20 border-green-800/40",
  FISCAL:   "text-amber-400 bg-amber-900/20 border-amber-800/40",
};

const IntegracoesContabeis: React.FC = () => {
  const [integracoes, setIntegracoes] = useState<Integracao[]>(mockIntegracoes);
  const [syncing, setSyncing] = useState<string | null>(null);

  const syncNow = (id: string) => {
    setSyncing(id);
    setTimeout(() => {
      setIntegracoes(prev => prev.map(i => i.id === id ? { ...i, status: "ATIVO", ultimaSync: new Date().toISOString() } : i));
      setSyncing(null);
    }, 1200);
  };

  const ativas   = integracoes.filter(i => i.status === "ATIVO").length;
  const comErro  = integracoes.filter(i => i.status === "ERRO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Integrações Contábeis</h2>
        <p className="text-neutral-400 text-sm mt-1">Conexão com sistemas contábeis externos e automações fiscais.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Ativas</p></div>
          <p className="text-2xl font-bold text-green-400">{ativas}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><XCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Com Erro</p></div>
          <p className="text-2xl font-bold text-red-400">{comErro}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Link2 size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total</p></div>
          <p className="text-2xl font-bold">{integracoes.length}</p>
        </div>
      </div>

      <div className="space-y-3">
        {integracoes.map(i => {
          const cfg = statusCfg[i.status];
          const Icon = cfg.Icon;
          return (
            <div key={i.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCor[i.tipo]}`}>{i.tipo}</span>
                    <h3 className="font-semibold text-sm">{i.sistema}</h3>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 mb-1">{i.descricao}</p>
                  {i.ultimaSync && (
                    <p className="text-xs text-neutral-600">Última sync: {new Date(i.ultimaSync).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <button onClick={() => syncNow(i.id)} disabled={syncing === i.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">
                    <RefreshCw size={11} className={syncing === i.id ? "animate-spin" : ""} /> Sync
                  </button>
                  <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">
                    <Settings size={11} /> Config
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default IntegracoesContabeis;
