import { useState } from "react";
import { Settings, Save, Bell, Map, CreditCard } from "lucide-react";

interface ConfigEmpresa {
  id: string;
  chave: string;
  label: string;
  valor: string;
  tipo: "text" | "toggle" | "select";
  grupo: string;
  opcoes?: string[];
}

const configs: ConfigEmpresa[] = [
  { id: "c1",  chave: "nome_empresa",         label: "Nome da Empresa",            valor: "TechDriver Brasil",    tipo: "text",   grupo: "Geral" },
  { id: "c2",  chave: "timezone",             label: "Fuso Horário",               valor: "America/Sao_Paulo",    tipo: "select", grupo: "Geral", opcoes: ["America/Sao_Paulo", "America/Manaus", "America/Belem"] },
  { id: "c3",  chave: "moeda",               label: "Moeda",                      valor: "BRL",                  tipo: "select", grupo: "Geral", opcoes: ["BRL", "USD", "EUR"] },
  { id: "c4",  chave: "raio_busca_km",        label: "Raio de Busca (km)",         valor: "10",                   tipo: "text",   grupo: "Operacional" },
  { id: "c5",  chave: "timeout_aceite",       label: "Timeout Aceite (segundos)",  valor: "30",                   tipo: "text",   grupo: "Operacional" },
  { id: "c6",  chave: "notif_motorista",      label: "Notificações ao Motorista",  valor: "true",                 tipo: "toggle", grupo: "Notificações" },
  { id: "c7",  chave: "notif_passageiro",     label: "Notificações ao Passageiro", valor: "true",                 tipo: "toggle", grupo: "Notificações" },
  { id: "c8",  chave: "gateway_pagamento",    label: "Gateway de Pagamento",       valor: "Asaas",                tipo: "select", grupo: "Financeiro", opcoes: ["Asaas", "Stripe", "PagSeguro", "Mercado Pago"] },
  { id: "c9",  chave: "taxa_plataforma",      label: "Taxa da Plataforma (%)",     valor: "15",                   tipo: "text",   grupo: "Financeiro" },
];

const grupos = [...new Set(configs.map(c => c.grupo))];

const grupoIcon: Record<string, React.ReactNode> = {
  Geral:          <Settings size={14} />,
  Operacional:    <Map size={14} />,
  Notificações:   <Bell size={14} />,
  Financeiro:     <CreditCard size={14} />,
};

const ConfiguracoesEmpresas: React.FC = () => {
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(configs.map(c => [c.id, c.valor])));
  const [salvo, setSalvo] = useState(false);

  const set = (id: string, v: string) => setVals(prev => ({ ...prev, [id]: v }));
  const salvar = () => { setSalvo(true); setTimeout(() => setSalvo(false), 2000); };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Configurações das Empresas</h2>
          <p className="text-neutral-400 text-sm mt-1">Parâmetros operacionais e configurações específicas do tenant.</p>
        </div>
        <button onClick={salvar} className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Save size={14} /> {salvo ? "Salvo!" : "Salvar Tudo"}
        </button>
      </div>

      {grupos.map(grupo => (
        <div key={grupo} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-800 bg-neutral-900/50">
            <span className="text-neutral-400">{grupoIcon[grupo]}</span>
            <span className="text-sm font-semibold text-neutral-300">{grupo}</span>
          </div>
          <div className="divide-y divide-neutral-800/50">
            {configs.filter(c => c.grupo === grupo).map(c => (
              <div key={c.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm text-neutral-200">{c.label}</p>
                  <p className="text-xs text-neutral-600 font-mono">{c.chave}</p>
                </div>
                {c.tipo === "toggle" ? (
                  <button onClick={() => set(c.id, vals[c.id] === "true" ? "false" : "true")} className={`w-10 h-5 rounded-full transition-all flex items-center ${vals[c.id] === "true" ? "bg-blue-600 justify-end pr-0.5" : "bg-neutral-700 justify-start pl-0.5"}`}>
                    <span className="w-4 h-4 rounded-full bg-white" />
                  </button>
                ) : c.tipo === "select" ? (
                  <select value={vals[c.id]} onChange={e => set(c.id, e.target.value)} className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500">
                    {c.opcoes?.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input value={vals[c.id]} onChange={e => set(c.id, e.target.value)} className="w-40 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500 text-right" />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

export default ConfiguracoesEmpresas;
