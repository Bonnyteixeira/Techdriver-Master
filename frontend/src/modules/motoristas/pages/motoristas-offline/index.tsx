import { useState } from "react";
import { WifiOff, AlertTriangle, Bell, Clock } from "lucide-react";

interface MotoristaOfflinePage {
  id: string;
  nome: string;
  veiculo: string;
  cidade: string;
  ultimoOnline: string;
  corridasHoje: number;
  motivo: string;
  alertar: boolean;
}

const motoristas: MotoristaOfflinePage[] = [
  { id: "m1", nome: "Ricardo Souza",    veiculo: "HB20 Prata",   cidade: "BH",       ultimoOnline: "Hoje 09:42", corridasHoje: 3,  motivo: "App fechado",      alertar: false },
  { id: "m2", nome: "Sandra Lima",      veiculo: "Clio Prata",   cidade: "BH",       ultimoOnline: "Hoje 11:15", corridasHoje: 7,  motivo: "Desconectado",     alertar: false },
  { id: "m3", nome: "Marcos Pereira",   veiculo: "Gol Preto",    cidade: "SP",       ultimoOnline: "Ontem 23:50",corridasHoje: 0,  motivo: "Conta suspensa",   alertar: true  },
  { id: "m4", nome: "Beatriz Carvalho", veiculo: "Ka Plus Branco",cidade: "SP",       ultimoOnline: "Hoje 08:00", corridasHoje: 1,  motivo: "Sem sinal",        alertar: false },
  { id: "m5", nome: "Diego Castro",     veiculo: "Palio Vermelho",cidade: "Recife",   ultimoOnline: "Há 3 dias",  corridasHoje: 0,  motivo: "Inativo",          alertar: true  },
  { id: "m6", nome: "Patrícia Melo",    veiculo: "Kwid Cinza",   cidade: "Fortaleza",ultimoOnline: "Hoje 13:30", corridasHoje: 9,  motivo: "Pausa voluntária",  alertar: false },
  { id: "m7", nome: "Gustavo Faria",    veiculo: "Uno Branco",   cidade: "Natal",    ultimoOnline: "Há 2 dias",  corridasHoje: 0,  motivo: "Sem comunicação",  alertar: true  },
];

const MotoristasOfflinePage: React.FC = () => {
  const [notificando, setNotificando] = useState<string | null>(null);

  const notificar = (id: string) => {
    setNotificando(id);
    setTimeout(() => setNotificando(null), 800);
  };

  const comAlerta  = motoristas.filter(m => m.alertar).length;
  const semCorrida = motoristas.filter(m => m.corridasHoje === 0).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Motoristas Offline</h2>
        <p className="text-neutral-400 text-sm mt-1">Lista de motoristas que estão offline ou indisponíveis no momento.</p>
      </div>

      {comAlerta > 0 && (
        <div className="bg-amber-900/20 border border-amber-800/50 rounded-xl px-4 py-3 flex items-center gap-2 text-amber-400 text-sm">
          <AlertTriangle size={14} /> {comAlerta} motorista{comAlerta > 1 ? "s requerem" : " requer"} atenção — offline há muito tempo ou com conta suspensa.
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
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Veículo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motivo</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas Hoje</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Último Online</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {motoristas.map(m => (
              <tr key={m.id} className={`border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors ${m.alertar ? "bg-amber-900/5" : ""}`}>
                <td className="px-4 py-3">
                  <p className="font-medium">{m.nome}</p>
                  <p className="text-xs text-neutral-500">{m.cidade}</p>
                </td>
                <td className="px-4 py-3 text-xs text-neutral-400">{m.veiculo}</td>
                <td className="px-4 py-3 text-xs">
                  <span className={m.alertar ? "text-amber-400 font-semibold" : "text-neutral-400"}>{m.motivo}</span>
                </td>
                <td className="px-4 py-3 text-right">{m.corridasHoje}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{m.ultimoOnline}</td>
                <td className="px-4 py-3">
                  <button onClick={() => notificar(m.id)} disabled={notificando === m.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 disabled:opacity-40 transition-all">
                    <Bell size={10} /> {notificando === m.id ? "..." : "Notificar"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MotoristasOfflinePage;
