import { WifiOff, Clock, AlertTriangle } from "lucide-react";

interface MotoristaOffline {
  id: string;
  nome: string;
  cidade: string;
  ultimaVezOnline: string;
  corridasHoje: number;
  motivoOffline: string;
  alertar: boolean;
}

const motoristas: MotoristaOffline[] = [
  { id: "m1", nome: "Ricardo Souza",    cidade: "BH",       ultimaVezOnline: "hoje 09:42", corridasHoje: 3,  motivoOffline: "App fechado",     alertar: false },
  { id: "m2", nome: "Sandra Lima",      cidade: "BH",       ultimaVezOnline: "hoje 11:15", corridasHoje: 7,  motivoOffline: "Desconectado",     alertar: false },
  { id: "m3", nome: "Marcos Pereira",   cidade: "SP",       ultimaVezOnline: "ontem 23:50",corridasHoje: 0,  motivoOffline: "Conta suspensa",   alertar: true  },
  { id: "m4", nome: "Beatriz Carvalho", cidade: "SP",       ultimaVezOnline: "hoje 08:00", corridasHoje: 1,  motivoOffline: "Sem sinal",        alertar: false },
  { id: "m5", nome: "Diego Castro",     cidade: "Recife",   ultimaVezOnline: "há 3 dias",  corridasHoje: 0,  motivoOffline: "Inativo",          alertar: true  },
  { id: "m6", nome: "Patrícia Melo",    cidade: "Fortaleza",ultimaVezOnline: "hoje 13:30", corridasHoje: 9,  motivoOffline: "Pausa voluntária",  alertar: false },
  { id: "m7", nome: "Gustavo Faria",    cidade: "Natal",    ultimaVezOnline: "há 2 dias",  corridasHoje: 0,  motivoOffline: "Sem comunicação",  alertar: true  },
];

const MotoristasOffline: React.FC = () => {
  const comAlerta  = motoristas.filter(m => m.alertar).length;
  const semCorrida = motoristas.filter(m => m.corridasHoje === 0).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Motoristas Offline</h2>
        <p className="text-neutral-400 text-sm mt-1">Lista dos motoristas que estão offline ou indisponíveis no momento.</p>
      </div>

      {comAlerta > 0 && (
        <div className="bg-amber-900/20 border border-amber-800/50 rounded-xl px-4 py-3 flex items-center gap-2 text-amber-400 text-sm">
          <AlertTriangle size={14} /> {comAlerta} motorista{comAlerta > 1 ? "s requerem" : " requer"} atenção — offline há muito tempo.
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><WifiOff size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Total Offline</p></div>
          <p className="text-2xl font-bold">{motoristas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertTriangle size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Com Alerta</p></div>
          <p className="text-2xl font-bold text-amber-400">{comAlerta}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Sem Corrida Hoje</p></div>
          <p className="text-2xl font-bold">{semCorrida}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motivo</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas Hoje</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Último Online</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Alerta</th>
            </tr>
          </thead>
          <tbody>
            {motoristas.map(m => (
              <tr key={m.id} className={`border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors ${m.alertar ? "bg-amber-900/5" : ""}`}>
                <td className="px-4 py-3 font-medium">{m.nome}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{m.cidade}</td>
                <td className="px-4 py-3 text-xs text-neutral-400">{m.motivoOffline}</td>
                <td className="px-4 py-3 text-right">{m.corridasHoje}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{m.ultimaVezOnline}</td>
                <td className="px-4 py-3">
                  {m.alertar ? (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-400"><AlertTriangle size={10} /> Atenção</span>
                  ) : (
                    <span className="text-xs text-neutral-600">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MotoristasOffline;
