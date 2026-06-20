import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Upload, Image, CheckCircle } from "lucide-react";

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

interface SlotLogo {
  id: string;
  nome: string;
  descricao: string;
  formato: string;
  dimensao: string;
  atual?: string;
}

const slots: SlotLogo[] = [
  { id: "logo-principal",   nome: "Logo Principal",        descricao: "Exibida no header do admin e portal franqueado",    formato: "SVG / PNG",  dimensao: "240×60px",  atual: "techdriver-logo.svg" },
  { id: "logo-app-light",   nome: "Logo App (fundo claro)", descricao: "Usada no app mobile em modo claro",               formato: "PNG / WEBP",  dimensao: "512×512px", atual: "logo-light.png" },
  { id: "logo-app-dark",    nome: "Logo App (fundo escuro)","descricao": "Usada no app mobile em modo escuro",            formato: "PNG / WEBP",  dimensao: "512×512px", atual: "logo-dark.png" },
  { id: "favicon",          nome: "Favicon",               descricao: "Ícone do browser e aba",                           formato: "ICO / PNG",   dimensao: "32×32px",   atual: "favicon.ico" },
  { id: "logo-email",       nome: "Logo Email",            descricao: "Incluída no cabeçalho dos emails transacionais",   formato: "PNG",        dimensao: "320×80px",  atual: undefined },
  { id: "logo-relatorio",   nome: "Logo Relatório",        descricao: "Cabeçalho de PDFs e relatórios exportados",        formato: "PNG / SVG",   dimensao: "240×60px",  atual: undefined },
];

const Logos: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [saved, setSaved] = useState<string | null>(null);

  const simularUpload = (id: string) => {
    setSaved(id);
    setTimeout(() => setSaved(null), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-2">Personalização — Logos</h1>
      <p className="text-neutral-400 text-sm mb-8">Gerencie as logomarcas usadas em todo o sistema white label.</p>
      <TopNav pathname={pathname} navigate={navigate} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {slots.map(slot => (
          <div key={slot.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="font-semibold">{slot.nome}</p>
                <p className="text-xs text-neutral-500 mt-0.5">{slot.descricao}</p>
              </div>
              {slot.atual ? <CheckCircle size={14} className="text-green-400 flex-shrink-0 mt-0.5" /> : <span className="text-xs text-amber-400 bg-amber-900/20 border border-amber-800/40 px-2 py-0.5 rounded-full">Não configurada</span>}
            </div>

            <div className="flex items-center justify-between gap-3 bg-neutral-800 border border-neutral-700 rounded-xl p-3 mb-3">
              <div className="flex items-center gap-2">
                <Image size={14} className="text-neutral-500" />
                <span className="text-xs text-neutral-400">{slot.atual ?? "Nenhum arquivo"}</span>
              </div>
              <div className="text-xs text-neutral-600">{slot.dimensao}</div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-neutral-600">{slot.formato}</span>
              <button onClick={() => simularUpload(slot.id)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">
                {saved === slot.id ? <><CheckCircle size={10} className="text-green-400" /> Enviado!</> : <><Upload size={10} /> Fazer Upload</>}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Logos;
