import { useState } from "react";
import { Car, Star, MapPin, Check } from "lucide-react";

interface MotoristaDisp {
  id: string;
  nome: string;
  veiculo: string;
  placa: string;
  avaliacao: number;
  distancia: string;
  tempoChegada: string;
  corridasHoje: number;
}

const motoristas: MotoristaDisp[] = [
  { id: "m1", nome: "Carlos Oliveira",  veiculo: "HB20 Prata",    placa: "ABC-1234", avaliacao: 4.9, distancia: "0,8 km",  tempoChegada: "3 min",  corridasHoje: 12 },
  { id: "m2", nome: "Ana Paula",         veiculo: "Onix Branco",   placa: "DEF-5678", avaliacao: 4.7, distancia: "1,2 km",  tempoChegada: "5 min",  corridasHoje: 8 },
  { id: "m3", nome: "Pedro Santos",      veiculo: "Prisma Preto",  placa: "GHI-9012", avaliacao: 4.8, distancia: "1,5 km",  tempoChegada: "6 min",  corridasHoje: 15 },
  { id: "m4", nome: "Fernanda Costa",    veiculo: "Gol Vermelho",  placa: "JKL-3456", avaliacao: 4.6, distancia: "2,1 km",  tempoChegada: "8 min",  corridasHoje: 7 },
];

const EscolherMotorista: React.FC = () => {
  const [selecionado, setSelecionado] = useState<string>("");
  const [criando, setCriando]         = useState(false);
  const [criado, setCriado]           = useState(false);

  const confirmar = () => {
    if (!selecionado) return;
    setCriando(true);
    setTimeout(() => { setCriando(false); setCriado(true); }, 1500);
  };

  if (criado) {
    return (
      <div className="flex flex-col gap-6 text-white items-center justify-center py-16">
        <div className="w-16 h-16 rounded-full bg-green-900/30 border border-green-800/40 flex items-center justify-center">
          <Check size={28} className="text-green-400" />
        </div>
        <div className="text-center">
          <h2 className="text-xl font-bold text-green-400 mb-1">Corrida Criada!</h2>
          <p className="text-neutral-400 text-sm">A corrida foi atribuída ao motorista {motoristas.find(m => m.id === selecionado)?.nome} com sucesso.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Escolher Motorista</h2>
        <p className="text-neutral-400 text-sm mt-1">Etapa 6 de 6 — Selecione o motorista para atribuir a corrida.</p>
      </div>

      <div className="space-y-2">
        {motoristas.map(m => (
          <button key={m.id} onClick={() => setSelecionado(m.id)} className={`w-full text-left rounded-xl p-4 border transition-all flex items-center gap-4 ${selecionado === m.id ? "bg-blue-900/20 border-blue-700/60" : "bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-800/50"}`}>
            <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${selecionado === m.id ? "bg-blue-900/40 border border-blue-800/40" : "bg-neutral-800 border border-neutral-700"}`}>
              <Car size={16} className={selecionado === m.id ? "text-blue-400" : "text-neutral-500"} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className={`font-semibold text-sm ${selecionado === m.id ? "text-blue-300" : "text-neutral-200"}`}>{m.nome}</span>
                <span className="text-xs text-amber-400 flex items-center gap-0.5"><Star size={9} fill="currentColor" />{m.avaliacao.toFixed(1)}</span>
              </div>
              <p className="text-xs text-neutral-500">{m.veiculo} · {m.placa}</p>
              <div className="flex gap-3 text-xs text-neutral-600 mt-0.5">
                <span className="flex items-center gap-0.5"><MapPin size={9} />{m.distancia}</span>
                <span>·</span>
                <span>Chega em ~{m.tempoChegada}</span>
                <span>·</span>
                <span>{m.corridasHoje} corridas hoje</span>
              </div>
            </div>
            {selecionado === m.id && <Check size={16} className="text-blue-400 flex-shrink-0" />}
          </button>
        ))}
      </div>

      <button onClick={confirmar} disabled={!selecionado || criando} className="px-4 py-2.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-semibold">
        {criando ? "Criando corrida..." : "Confirmar e Criar Corrida"}
      </button>
    </div>
  );
};

export default EscolherMotorista;
