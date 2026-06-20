import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Save, CheckCircle, Smartphone } from "lucide-react";

interface ConfigApp {
  id: string;
  grupo: string;
  label: string;
  descricao: string;
  tipo: "texto" | "toggle" | "numero" | "select";
  valor: string;
  opcoes?: string[];
}

const configsDados: ConfigApp[] = [
  { id: "app-name",           grupo: "Identidade",  label: "Nome do App",                 descricao: "Nome exibido na store e na tela inicial",          tipo: "texto",  valor: "TechDriver" },
  { id: "app-slogan",         grupo: "Identidade",  label: "Slogan",                      descricao: "Frase de impacto exibida no onboarding",           tipo: "texto",  valor: "Sua corrida, sua forma." },
  { id: "app-support-email",  grupo: "Identidade",  label: "Email de Suporte",            descricao: "Email exibido na tela 'Fale Conosco'",             tipo: "texto",  valor: "suporte@techdriver.com.br" },
  { id: "app-support-phone",  grupo: "Identidade",  label: "Telefone de Suporte",         descricao: "Número de telefone exibido no app",                tipo: "texto",  valor: "+55 31 3333-4444" },
  { id: "dark-mode",          grupo: "Aparência",   label: "Tema padrão",                 descricao: "Tema inicial ao abrir o app",                     tipo: "select", valor: "ESCURO", opcoes: ["ESCURO", "CLARO", "SISTEMA"] },
  { id: "map-style",          grupo: "Aparência",   label: "Estilo do mapa",              descricao: "Estilo visual do mapa na corrida",                 tipo: "select", valor: "STANDARD", opcoes: ["STANDARD", "SATELLITE", "TERRAIN"] },
  { id: "show-driver-photo",  grupo: "Corridas",    label: "Exibir foto do motorista",    descricao: "Mostra a foto do motorista ao passageiro",         tipo: "toggle", valor: "true" },
  { id: "show-car-details",   grupo: "Corridas",    label: "Exibir detalhes do veículo",  descricao: "Mostra modelo e placa ao passageiro",             tipo: "toggle", valor: "true" },
  { id: "allow-cash",         grupo: "Pagamento",   label: "Aceitar pagamento em dinheiro",descricao: "Ativa a opção de pagar corrida em dinheiro",     tipo: "toggle", valor: "true" },
  { id: "default-tip",        grupo: "Pagamento",   label: "Gorjeta sugerida (%)",        descricao: "Percentual de gorjeta pré-selecionado no app",    tipo: "numero", valor: "10" },
  { id: "rating-prompt",      grupo: "Avaliação",   label: "Solicitar avaliação",         descricao: "Mostra tela de avaliação após cada corrida",       tipo: "toggle", valor: "true" },
  { id: "min-rating-warn",    grupo: "Avaliação",   label: "Aviso de nota baixa (estrelas)",descricao: "Exige comentário se avaliação for igual ou menor", tipo: "numero", valor: "3" },
];

const ConfigsApp: React.FC = () => {
  const navigate = useNavigate();
  const [configs, setConfigs] = useState(configsDados);
  const [saved, setSaved] = useState(false);

  const grupos = [...new Set(configs.map(c => c.grupo))];

  const atualizar = (id: string, valor: string) => {
    setConfigs(prev => prev.map(c => c.id === id ? { ...c, valor } : c));
  };

  const salvar = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>

      <div className="flex items-center gap-3 mb-2">
        <Smartphone size={22} className="text-[#0055FF]" />
        <h1 className="text-3xl font-bold">Configurações do App</h1>
      </div>
      <p className="text-neutral-400 text-sm mb-8">Ajustes do aplicativo mobile para passageiros e motoristas.</p>

      <div className="flex flex-col gap-6">
        {grupos.map(grupo => (
          <div key={grupo} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-neutral-800 bg-neutral-800/30">
              <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wide">{grupo}</span>
            </div>
            <div className="divide-y divide-neutral-800">
              {configs.filter(c => c.grupo === grupo).map(c => (
                <div key={c.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <p className="text-sm font-medium">{c.label}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{c.descricao}</p>
                  </div>
                  <div className="flex-shrink-0">
                    {c.tipo === "texto" && (
                      <input value={c.valor} onChange={e => atualizar(c.id, e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-sm text-white w-48 focus:outline-none focus:border-[#0055FF]" />
                    )}
                    {c.tipo === "numero" && (
                      <input type="number" value={c.valor} onChange={e => atualizar(c.id, e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-sm text-white w-24 text-right focus:outline-none focus:border-[#0055FF]" />
                    )}
                    {c.tipo === "toggle" && (
                      <button onClick={() => atualizar(c.id, c.valor === "true" ? "false" : "true")} className={`w-12 h-6 rounded-full border transition-all relative ${c.valor === "true" ? "bg-green-600 border-green-500" : "bg-neutral-700 border-neutral-600"}`}>
                        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${c.valor === "true" ? "left-6" : "left-0.5"}`} />
                      </button>
                    )}
                    {c.tipo === "select" && c.opcoes && (
                      <select value={c.valor} onChange={e => atualizar(c.id, e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-[#0055FF]">
                        {c.opcoes.map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 mt-6">
        <button onClick={salvar} className="flex items-center gap-2 px-5 py-2.5 bg-[#0055FF] text-white rounded-xl text-sm font-semibold hover:bg-[#1A6BFF] transition-all">
          <Save size={14} /> Salvar Configurações
        </button>
        {saved && <span className="flex items-center gap-1 text-green-400 text-sm"><CheckCircle size={14} /> Salvo com sucesso!</span>}
      </div>
    </div>
  );
};

export default ConfigsApp;
