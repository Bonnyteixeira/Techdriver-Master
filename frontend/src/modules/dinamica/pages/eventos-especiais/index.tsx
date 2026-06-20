import { useState } from "react";
import { Calendar, Plus, MapPin, TrendingUp } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

interface EventoEspecial {
  id: string;
  nome: string;
  tipo: "SHOW" | "ESPORTE" | "FERIADO" | "FESTIVAL" | "CORPORATIVO";
  local: string;
  data: string;
  duracao: string;
  expectativaPessoas: number;
  multiplicador: number;
  ativo: boolean;
}

const eventos: EventoEspecial[] = [
  { id: "e1", nome: "Show Luan Santana",        tipo: "SHOW",        local: "Mineirinho, BH",              data: "2026-06-21", duracao: "6h",  expectativaPessoas: 12000, multiplicador: 2.2, ativo: true },
  { id: "e2", nome: "Copa do Mundo 2026 — Final",tipo: "ESPORTE",     local: "Toda a cidade",               data: "2026-07-19", duracao: "4h",  expectativaPessoas: 50000, multiplicador: 1.8, ativo: true },
  { id: "e3", nome: "São João BH 2026",          tipo: "FESTIVAL",    local: "Praça da Estação, BH",        data: "2026-06-24", duracao: "10h", expectativaPessoas: 30000, multiplicador: 2.0, ativo: true },
  { id: "e4", nome: "Feriado Corpus Christi",    tipo: "FERIADO",     local: "Toda a cidade",               data: "2026-06-04", duracao: "24h", expectativaPessoas: 0,     multiplicador: 1.5, ativo: false },
  { id: "e5", nome: "Congresso Tech 2026",       tipo: "CORPORATIVO", local: "Expominas, BH",               data: "2026-08-10", duracao: "8h",  expectativaPessoas: 5000,  multiplicador: 1.6, ativo: true },
];

const tipoCor: Record<EventoEspecial["tipo"], string> = {
  SHOW:        "text-purple-400 bg-purple-900/20 border-purple-800/40",
  ESPORTE:     "text-green-400 bg-green-900/20 border-green-800/40",
  FERIADO:     "text-amber-400 bg-amber-900/20 border-amber-800/40",
  FESTIVAL:    "text-pink-400 bg-pink-900/20 border-pink-800/40",
  CORPORATIVO: "text-blue-400 bg-blue-900/20 border-blue-800/40",
};

const EventosEspeciais: React.FC = () => {
  const [eventosState, setEventosState] = useState(eventos);

  const toggle = (id: string) => setEventosState(prev => prev.map(e => e.id === id ? { ...e, ativo: !e.ativo } : e));

  const ativos = eventosState.filter(e => e.ativo).length;
  const proximos = eventosState.filter(e => new Date(e.data) >= new Date()).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Eventos Especiais</h2>
          <p className="text-neutral-400 text-sm mt-1">Configuração de tarifas especiais para eventos programados.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Evento
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Calendar size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Ativos</p></div>
          <p className="text-2xl font-bold text-blue-400">{ativos}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Próximos</p>
          <p className="text-2xl font-bold text-green-400">{proximos}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Mult. Médio</p></div>
          <p className="text-2xl font-bold text-amber-400">{(eventosState.filter(e => e.ativo).reduce((s, e) => s + e.multiplicador, 0) / Math.max(1, ativos)).toFixed(1)}×</p>
        </div>
      </div>

      <div className="space-y-3">
        {eventosState.sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime()).map(e => (
          <div key={e.id} className={`bg-neutral-900 border rounded-xl p-4 transition-all ${e.ativo ? "border-neutral-800" : "border-neutral-800/40 opacity-55"}`}>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCor[e.tipo]}`}>{e.tipo}</span>
                  <h3 className="font-semibold text-sm">{e.nome}</h3>
                </div>
                <div className="flex items-center gap-1 text-xs text-neutral-500 mb-2">
                  <MapPin size={10} /> {e.local}
                </div>
                <div className="flex items-center gap-4 text-xs text-neutral-400">
                  <span><Calendar size={10} className="inline mr-1" />{fmtDate(e.data)} · {e.duracao}</span>
                  {e.expectativaPessoas > 0 && <span>~{e.expectativaPessoas.toLocaleString("pt-BR")} pessoas</span>}
                  <span className="text-amber-400 font-semibold">Mult: {e.multiplicador.toFixed(1)}×</span>
                </div>
              </div>
              <button onClick={() => toggle(e.id)} className={`ml-4 px-3 py-1 text-xs rounded-lg border transition-all ${e.ativo ? "bg-green-900/30 text-green-400 border-green-800/40 hover:bg-red-900/30 hover:text-red-400 hover:border-red-800/40" : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-green-900/30 hover:text-green-400 hover:border-green-800/40"}`}>
                {e.ativo ? "Ativo" : "Inativo"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default EventosEspeciais;
