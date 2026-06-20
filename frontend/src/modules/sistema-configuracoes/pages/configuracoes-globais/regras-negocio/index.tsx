import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Save, CheckCircle } from "lucide-react";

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

interface Regra {
  id: string;
  area: string;
  nome: string;
  descricao: string;
  valor: string;
  tipo: "numero" | "toggle" | "select";
  opcoes?: string[];
}

const regrasDados: Regra[] = [
  { id: "RN-001", area: "Corridas",   nome: "Raio máximo de busca (km)",             descricao: "Raio em km para busca de motoristas próximos",              valor: "15",        tipo: "numero" },
  { id: "RN-002", area: "Corridas",   nome: "Tempo limite de aceite (seg)",          descricao: "Segundos até oferecer a corrida ao próximo motorista",       valor: "30",        tipo: "numero" },
  { id: "RN-003", area: "Corridas",   nome: "Cancelamento gratuito (min)",           descricao: "Minutos após aceite para cancelar sem penalidade",           valor: "5",         tipo: "numero" },
  { id: "RN-004", area: "Corridas",   nome: "Tarifa mínima (R$)",                    descricao: "Valor mínimo cobrado por corrida independente da distância", valor: "5",         tipo: "numero" },
  { id: "RN-005", area: "Motoristas", nome: "Avaliação mínima para operação",        descricao: "Nota mínima para o motorista continuar ativo",              valor: "3.5",       tipo: "numero" },
  { id: "RN-006", area: "Motoristas", nome: "Limite cancelamentos/mês",              descricao: "Máximo de cancelamentos mensais antes de análise",           valor: "20",        tipo: "numero" },
  { id: "RN-007", area: "Financeiro", nome: "Taxa da plataforma (%)",                descricao: "Percentual retido pela plataforma em cada corrida",          valor: "20",        tipo: "numero" },
  { id: "RN-008", area: "Financeiro", nome: "Frequência de repasse",                 descricao: "Periodicidade dos repasses aos motoristas",                  valor: "DIARIO",    tipo: "select", opcoes: ["DIARIO", "SEMANAL", "QUINZENAL"] },
  { id: "RN-009", area: "Sistema",    nome: "Modo de manutenção",                    descricao: "Coloca o sistema em modo de manutenção para todos os usuários",valor: "false",   tipo: "toggle" },
  { id: "RN-010", area: "Sistema",    nome: "Aceitar novos cadastros",               descricao: "Permite que novos motoristas e passageiros se cadastrem",    valor: "true",      tipo: "toggle" },
];

const ConfigGlobaisRegrasNegocio: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [regras, setRegras] = useState(regrasDados);
  const [saved, setSaved] = useState(false);

  const areas = [...new Set(regras.map(r => r.area))];

  const atualizar = (id: string, novoValor: string) => {
    setRegras(prev => prev.map(r => r.id === id ? { ...r, valor: novoValor } : r));
  };

  const salvar = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-8">Configurações Globais — Regras de Negócio</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      <div className="flex flex-col gap-6">
        {areas.map(area => (
          <div key={area} className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-neutral-300 mb-4 uppercase tracking-wide">{area}</h3>
            <div className="flex flex-col divide-y divide-neutral-800">
              {regras.filter(r => r.area === area).map(r => (
                <div key={r.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium">{r.nome}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{r.descricao}</p>
                  </div>
                  <div className="flex-shrink-0">
                    {r.tipo === "numero" && (
                      <input type="number" value={r.valor} onChange={e => atualizar(r.id, e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-sm text-white w-28 text-right focus:outline-none focus:border-[#0055FF]" />
                    )}
                    {r.tipo === "toggle" && (
                      <button onClick={() => atualizar(r.id, r.valor === "true" ? "false" : "true")} className={`w-12 h-6 rounded-full border transition-all relative ${r.valor === "true" ? "bg-green-600 border-green-500" : "bg-neutral-700 border-neutral-600"}`}>
                        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${r.valor === "true" ? "left-6" : "left-0.5"}`} />
                      </button>
                    )}
                    {r.tipo === "select" && r.opcoes && (
                      <select value={r.valor} onChange={e => atualizar(r.id, e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-[#0055FF]">
                        {r.opcoes.map(o => <option key={o} value={o}>{o}</option>)}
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
          <Save size={14} /> Salvar Regras
        </button>
        {saved && <span className="flex items-center gap-1 text-green-400 text-sm"><CheckCircle size={14} /> Salvo com sucesso!</span>}
      </div>
    </div>
  );
};

export default ConfigGlobaisRegrasNegocio;
