import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, RefreshCw, CheckCircle, XCircle, AlertTriangle } from "lucide-react";

const TopNav = ({ pathname, navigate }: { pathname: string; navigate: (p: string) => void }) => {
  const buttons = [
    { label: "Integrações",      path: "/sistema-configuracoes/configuracoes-globais/integracoes" },
    { label: "Templates",        path: "/sistema-configuracoes/configuracoes-globais/templates" },
    { label: "Regras de Negócio",path: "/sistema-configuracoes/configuracoes-globais/regras-negocio" },
    { label: "Parametrizações",  path: "/sistema-configuracoes/configuracoes-globais/parametrizacoes" },
  ];
  return (
    <div className="flex flex-wrap gap-3 mb-8">
      {buttons.map(btn => (
        <button key={btn.path} onClick={() => navigate(btn.path)} className={`px-5 py-2 rounded-lg font-semibold text-sm transition-all ${pathname.startsWith(btn.path) ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"}`}>{btn.label}</button>
      ))}
    </div>
  );
};

type StatusInteg = "ATIVO" | "ERRO" | "DESATIVADO";

interface Integracao {
  id: string;
  nome: string;
  tipo: string;
  descricao: string;
  status: StatusInteg;
  ultimoSync: string;
}

const integracoes: Integracao[] = [
  { id: "INT-001", nome: "Asaas",         tipo: "PAGAMENTO",    descricao: "Gateway de pagamento principal (PIX, boleto, cartão)",     status: "ATIVO",      ultimoSync: "Há 2 min" },
  { id: "INT-002", nome: "Google Maps",   tipo: "MAPA",         descricao: "Geocoding, rotas e estimativa de trajeto",                  status: "ATIVO",      ultimoSync: "Há 5 min" },
  { id: "INT-003", nome: "Firebase FCM",  tipo: "NOTIFICACAO",  descricao: "Push notifications para app iOS e Android",                 status: "ATIVO",      ultimoSync: "Há 1 min" },
  { id: "INT-004", nome: "Twilio",        tipo: "SMS",          descricao: "Envio de SMS para verificação e alertas",                   status: "ERRO",       ultimoSync: "Há 3h" },
  { id: "INT-005", nome: "SendGrid",      tipo: "EMAIL",        descricao: "Disparo de emails transacionais e marketing",               status: "ATIVO",      ultimoSync: "Há 10 min" },
  { id: "INT-006", nome: "SEFAZ",         tipo: "FISCAL",       descricao: "Emissão de NF-e e validação fiscal",                       status: "ATIVO",      ultimoSync: "Há 30 min" },
  { id: "INT-007", nome: "Metabase",      tipo: "ANALYTICS",    descricao: "Dashboard analítico embarcado",                            status: "DESATIVADO", ultimoSync: "—" },
];

const statusCfg: Record<StatusInteg, { icon: React.ReactNode; cls: string; label: string }> = {
  ATIVO:      { icon: <CheckCircle size={12} />,   cls: "text-green-400 bg-green-900/20 border-green-800/40",    label: "Ativo" },
  ERRO:       { icon: <XCircle size={12} />,       cls: "text-red-400 bg-red-900/20 border-red-800/40",          label: "Erro" },
  DESATIVADO: { icon: <AlertTriangle size={12} />, cls: "text-neutral-500 bg-neutral-800 border-neutral-700",    label: "Desativado" },
};

const tipoCls: Record<string, string> = {
  PAGAMENTO:   "text-green-400 bg-green-900/20 border-green-800/40",
  MAPA:        "text-blue-400 bg-blue-900/20 border-blue-800/40",
  NOTIFICACAO: "text-purple-400 bg-purple-900/20 border-purple-800/40",
  SMS:         "text-amber-400 bg-amber-900/20 border-amber-800/40",
  EMAIL:       "text-sky-400 bg-sky-900/20 border-sky-800/40",
  FISCAL:      "text-orange-400 bg-orange-900/20 border-orange-800/40",
  ANALYTICS:   "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const ConfigGlobaisIntegracoes: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [sincronizando, setSincronizando] = useState<string | null>(null);

  const sincronizar = (id: string) => {
    setSincronizando(id);
    setTimeout(() => setSincronizando(null), 1200);
  };

  const comErro = integracoes.filter(i => i.status === "ERRO").length;

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-8">Configurações Globais — Integrações</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      {comErro > 0 && (
        <div className="mb-6 bg-red-900/20 border border-red-800/50 rounded-xl px-4 py-3 flex items-center gap-2 text-red-400 text-sm">
          <XCircle size={14} /> {comErro} integração{comErro > 1 ? "ões com erro" : " com erro"} — verifique credenciais e conectividade.
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Integração</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Último Sync</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {integracoes.map(integ => {
              const sc = statusCfg[integ.status];
              return (
                <tr key={integ.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3"><p className="font-semibold">{integ.nome}</p><p className="text-xs text-neutral-600 font-mono">{integ.id}</p></td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCls[integ.tipo] ?? ""}`}>{integ.tipo}</span></td>
                  <td className="px-4 py-3 text-xs text-neutral-400 max-w-xs">{integ.descricao}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{integ.ultimoSync}</td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${sc.cls}`}>{sc.icon}{sc.label}</span></td>
                  <td className="px-4 py-3">
                    {integ.status !== "DESATIVADO" && (
                      <button onClick={() => sincronizar(integ.id)} disabled={sincronizando === integ.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 disabled:opacity-40 transition-all">
                        <RefreshCw size={10} className={sincronizando === integ.id ? "animate-spin" : ""} /> Sync
                      </button>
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

export default ConfigGlobaisIntegracoes;
