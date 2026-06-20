import { User, MapPin, Car, CreditCard, FileText, CheckCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

const etapas = [
  { id: "buscar-passageiro", label: "Buscar Passageiro",    icon: User,        path: "/central-atendimento/criar-corrida-manualmente/buscar-passageiro",   desc: "Localizar o passageiro pelo nome, CPF ou telefone" },
  { id: "origem-destino",    label: "Origem e Destino",     icon: MapPin,      path: "/central-atendimento/criar-corrida-manualmente/origem-destino",        desc: "Definir o endereço de partida e destino da corrida" },
  { id: "categoria",         label: "Categoria",            icon: Car,         path: "/central-atendimento/criar-corrida-manualmente/categoria",             desc: "Escolher o tipo de serviço: economia, confort, mototáxi..." },
  { id: "pagamento",         label: "Pagamento",            icon: CreditCard,  path: "/central-atendimento/criar-corrida-manualmente/pagamento",             desc: "Selecionar forma de pagamento: cartão, Pix, dinheiro..." },
  { id: "observacoes",       label: "Observações",          icon: FileText,    path: "/central-atendimento/criar-corrida-manualmente/observacoes",           desc: "Adicionar instruções especiais ou notas para o motorista" },
  { id: "escolher-motorista",label: "Escolher Motorista",   icon: CheckCircle, path: "/central-atendimento/criar-corrida-manualmente/escolher-motorista",    desc: "Atribuir a corrida a um motorista disponível" },
];

const CriarCorridaManualmente: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Criar Corrida Manualmente</h2>
        <p className="text-neutral-400 text-sm mt-1">Siga as etapas abaixo para criar uma corrida a partir da central de atendimento.</p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {etapas.map((e, i) => {
          const Icon = e.icon;
          return (
            <button key={e.id} onClick={() => navigate(e.path)} className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-4 hover:border-blue-800/60 hover:bg-neutral-800/50 transition-all text-left group">
              <div className="w-10 h-10 rounded-xl bg-blue-900/20 border border-blue-800/30 flex items-center justify-center flex-shrink-0 group-hover:bg-blue-900/40 transition-all">
                <Icon size={16} className="text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-neutral-200 group-hover:text-white">{i + 1}. {e.label}</p>
                <p className="text-xs text-neutral-500 mt-0.5">{e.desc}</p>
              </div>
              <span className="text-neutral-700 group-hover:text-neutral-400 transition-all text-lg">›</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CriarCorridaManualmente;
