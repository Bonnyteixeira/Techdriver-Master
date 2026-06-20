import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Save, CheckCircle, RotateCcw } from "lucide-react";

const TopNav = ({ pathname, navigate }: { pathname: string; navigate: (p: string) => void }) => {
  const buttons = [
    { label: "Logos",    path: "/sistema-configuracoes/personalizacao-white-label/logos" },
    { label: "Cores",    path: "/sistema-configuracoes/personalizacao-white-label/cores" },
    { label: "Domínios", path: "/sistema-configuracoes/personalizacao-white-label/dominios" },
  ];
  return (
    <div className="flex flex-wrap gap-3 mb-8">
      {buttons.map(btn => (
        <button key={btn.path} onClick={() => navigate(btn.path)} className={`px-5 py-2 rounded-lg font-semibold text-sm transition-all ${pathname === btn.path || pathname.startsWith(btn.path + "/") ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"}`}>{btn.label}</button>
      ))}
    </div>
  );
};

interface Cor {
  id: string;
  nome: string;
  descricao: string;
  valor: string;
  padrao: string;
}

const coresPadrao: Cor[] = [
  { id: "primary",        nome: "Cor Primária",            descricao: "Botões, links e destaques principais",       valor: "#0055FF", padrao: "#0055FF" },
  { id: "primary-hover",  nome: "Cor Primária (hover)",    descricao: "Estado hover da cor primária",               valor: "#1A6BFF", padrao: "#1A6BFF" },
  { id: "accent",         nome: "Cor de Destaque",         descricao: "Badges, alertas positivos e CTAs secundários",valor: "#00C48C", padrao: "#00C48C" },
  { id: "danger",         nome: "Cor de Perigo",           descricao: "Erros, exclusões e alertas críticos",        valor: "#EF4444", padrao: "#EF4444" },
  { id: "warning",        nome: "Cor de Aviso",            descricao: "Avisos, estados de atenção",                 valor: "#F59E0B", padrao: "#F59E0B" },
  { id: "bg-main",        nome: "Fundo Principal",         descricao: "Cor de fundo da aplicação",                  valor: "#0A0A0A", padrao: "#0A0A0A" },
  { id: "bg-card",        nome: "Fundo de Cards",          descricao: "Cor de fundo de cards e painéis",            valor: "#171717", padrao: "#171717" },
  { id: "border",         nome: "Cor de Borda",            descricao: "Bordas de elementos e separadores",          valor: "#262626", padrao: "#262626" },
  { id: "text-main",      nome: "Texto Principal",         descricao: "Cor do texto padrão",                        valor: "#FFFFFF", padrao: "#FFFFFF" },
  { id: "text-muted",     nome: "Texto Secundário",        descricao: "Textos de suporte e descrições",             valor: "#737373", padrao: "#737373" },
];

const Cores: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [cores, setCores] = useState(coresPadrao);
  const [saved, setSaved] = useState(false);

  const atualizar = (id: string, valor: string) => {
    setCores(prev => prev.map(c => c.id === id ? { ...c, valor } : c));
  };

  const restaurar = () => setCores(coresPadrao);

  const salvar = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-2">Personalização — Cores</h1>
      <p className="text-neutral-400 text-sm mb-8">Defina a paleta de cores do sistema white label. As alterações afetam admin, portal e apps.</p>
      <TopNav pathname={pathname} navigate={navigate} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {cores.map(cor => (
          <div key={cor.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-4">
            <div className="relative flex-shrink-0">
              <div className="w-10 h-10 rounded-lg border border-neutral-700" style={{ backgroundColor: cor.valor }} />
              <input type="color" value={cor.valor} onChange={e => atualizar(cor.id, e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{cor.nome}</p>
              <p className="text-xs text-neutral-500 mt-0.5">{cor.descricao}</p>
            </div>
            <input type="text" value={cor.valor} onChange={e => atualizar(cor.id, e.target.value)} className="w-28 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono text-center focus:outline-none focus:border-[#0055FF]" maxLength={7} />
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <button onClick={salvar} className="flex items-center gap-2 px-5 py-2.5 bg-[#0055FF] text-white rounded-xl text-sm font-semibold hover:bg-[#1A6BFF] transition-all">
          <Save size={14} /> Salvar Paleta
        </button>
        <button onClick={restaurar} className="flex items-center gap-2 px-5 py-2.5 bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-xl text-sm hover:bg-neutral-700 transition-all">
          <RotateCcw size={14} /> Restaurar Padrão
        </button>
        {saved && <span className="flex items-center gap-1 text-green-400 text-sm"><CheckCircle size={14} /> Salvo com sucesso!</span>}
      </div>
    </div>
  );
};

export default Cores;
