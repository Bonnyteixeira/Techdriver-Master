import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Save, CheckCircle, Copy } from "lucide-react";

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

interface Parametro {
  chave: string;
  valor: string;
  descricao: string;
  editavel: boolean;
  grupo: string;
}

const parametrosDados: Parametro[] = [
  { chave: "APP_NAME",                 valor: "TechDriver",                   descricao: "Nome exibido no app e em comunicações",         editavel: true,  grupo: "Identidade" },
  { chave: "APP_VERSION",              valor: "2.5.1",                        descricao: "Versão atual da plataforma",                     editavel: false, grupo: "Identidade" },
  { chave: "SUPPORT_EMAIL",            valor: "suporte@techdriver.com.br",    descricao: "Email de suporte exibido aos usuários",          editavel: true,  grupo: "Identidade" },
  { chave: "SUPPORT_PHONE",            valor: "+55 31 3333-4444",             descricao: "Telefone de suporte",                           editavel: true,  grupo: "Identidade" },
  { chave: "MAX_PASSENGERS",           valor: "4",                            descricao: "Máximo de passageiros por corrida padrão",       editavel: true,  grupo: "Operacional" },
  { chave: "PRICE_PER_KM",             valor: "1.80",                        descricao: "Preço base por km (R$)",                        editavel: true,  grupo: "Operacional" },
  { chave: "PRICE_PER_MIN",            valor: "0.35",                        descricao: "Preço por minuto em espera (R$)",               editavel: true,  grupo: "Operacional" },
  { chave: "SURGE_MAX_MULTIPLIER",     valor: "3.0",                         descricao: "Multiplicador máximo de tarifa dinâmica",        editavel: true,  grupo: "Operacional" },
  { chave: "FCM_SERVER_KEY",           valor: "AAAA...redacted",              descricao: "Chave de servidor Firebase FCM",                editavel: false, grupo: "API Keys" },
  { chave: "ASAAS_ENV",                valor: "production",                   descricao: "Ambiente do gateway Asaas",                     editavel: false, grupo: "API Keys" },
  { chave: "MAPS_API_KEY",             valor: "AIzaSy...redacted",            descricao: "Chave da API do Google Maps",                   editavel: false, grupo: "API Keys" },
];

const ConfigGlobaisParametrizacoes: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useState(parametrosDados);
  const [saved, setSaved] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);

  const grupos = [...new Set(params.map(p => p.grupo))];

  const atualizar = (chave: string, valor: string) => {
    setParams(prev => prev.map(p => p.chave === chave ? { ...p, valor } : p));
  };

  const copiar = (valor: string, chave: string) => {
    void navigator.clipboard.writeText(valor);
    setCopiado(chave);
    setTimeout(() => setCopiado(null), 1000);
  };

  const salvar = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-8">Configurações Globais — Parametrizações</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      <div className="flex flex-col gap-6">
        {grupos.map(grupo => (
          <div key={grupo} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-neutral-800 bg-neutral-800/30">
              <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wide">{grupo}</span>
            </div>
            <div className="divide-y divide-neutral-800">
              {params.filter(p => p.grupo === grupo).map(p => (
                <div key={p.chave} className="flex items-center gap-4 px-5 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-blue-400">{p.chave}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{p.descricao}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {p.editavel ? (
                      <input value={p.valor} onChange={e => atualizar(p.chave, e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-white w-56 focus:outline-none focus:border-[#0055FF] font-mono" />
                    ) : (
                      <code className="px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-xs text-neutral-400 w-56 truncate">{p.valor}</code>
                    )}
                    <button onClick={() => copiar(p.valor, p.chave)} className="p-1.5 text-neutral-500 hover:text-white transition-all"><Copy size={12} className={copiado === p.chave ? "text-green-400" : ""} /></button>
                  </div>
                  {!p.editavel && <span className="text-xs text-neutral-600 bg-neutral-800 border border-neutral-700 px-2 py-0.5 rounded">somente leitura</span>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 mt-6">
        <button onClick={salvar} className="flex items-center gap-2 px-5 py-2.5 bg-[#0055FF] text-white rounded-xl text-sm font-semibold hover:bg-[#1A6BFF] transition-all">
          <Save size={14} /> Salvar Parametrizações
        </button>
        {saved && <span className="flex items-center gap-1 text-green-400 text-sm"><CheckCircle size={14} /> Salvo com sucesso!</span>}
      </div>
    </div>
  );
};

export default ConfigGlobaisParametrizacoes;
