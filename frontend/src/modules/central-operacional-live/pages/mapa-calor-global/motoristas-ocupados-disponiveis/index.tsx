import { Car, CheckCircle, Clock } from "lucide-react";

interface MotoristaStatus {
  id: string;
  nome: string;
  cidade: string;
  status: "DISPONIVEL" | "OCUPADO" | "PAUSA";
  corridasHoje: number;
  avaliacao: number;
  onlineHa: string;
}

const motoristas: MotoristaStatus[] = [
  { id: "m1",  nome: "Carlos Oliveira", cidade: "BH",       status: "DISPONIVEL", corridasHoje: 12, avaliacao: 4.9, onlineHa: "3h 20min" },
  { id: "m2",  nome: "Ana Paula",       cidade: "BH",       status: "OCUPADO",    corridasHoje: 8,  avaliacao: 4.7, onlineHa: "5h 10min" },
  { id: "m3",  nome: "Pedro Santos",    cidade: "SP",       status: "DISPONIVEL", corridasHoje: 15, avaliacao: 4.8, onlineHa: "6h 00min" },
  { id: "m4",  nome: "Maria Lima",      cidade: "SP",       status: "OCUPADO",    corridasHoje: 20, avaliacao: 4.6, onlineHa: "7h 30min" },
  { id: "m5",  nome: "João Costa",      cidade: "SP",       status: "PAUSA",      corridasHoje: 6,  avaliacao: 4.5, onlineHa: "2h 45min" },
  { id: "m6",  nome: "Lúcia Martins",   cidade: "Recife",   status: "DISPONIVEL", corridasHoje: 9,  avaliacao: 5.0, onlineHa: "4h 00min" },
  { id: "m7",  nome: "Roberto Alves",   cidade: "Fortaleza",status: "OCUPADO",    corridasHoje: 11, avaliacao: 4.4, onlineHa: "5h 20min" },
  { id: "m8",  nome: "Fernanda Souza",  cidade: "BH",       status: "DISPONIVEL", corridasHoje: 7,  avaliacao: 4.8, onlineHa: "1h 50min" },
  { id: "m9",  nome: "Marcos Vieira",   cidade: "SP",       status: "OCUPADO",    corridasHoje: 18, avaliacao: 4.7, onlineHa: "8h 00min" },
  { id: "m10", nome: "Júlia Neves",     cidade: "Natal",    status: "DISPONIVEL", corridasHoje: 5,  avaliacao: 4.9, onlineHa: "2h 00min" },
];

const statusCfg = {
  DISPONIVEL: { cls: "text-green-400 bg-green-900/20 border-green-800/40", dot: "bg-green-400", label: "Disponível" },
  OCUPADO:    { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",    dot: "bg-blue-400",  label: "Ocupado" },
  PAUSA:      { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", dot: "bg-amber-400", label: "Pausa" },
};

const MotoristasOcupadosDisponiveis: React.FC = () => {
  const disponiveis = motoristas.filter(m => m.status === "DISPONIVEL").length;
  const ocupados    = motoristas.filter(m => m.status === "OCUPADO").length;
  const pausa       = motoristas.filter(m => m.status === "PAUSA").length;
  const taxaOcup    = Math.round((ocupados / motoristas.length) * 100);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Motoristas Ocupados / Disponíveis</h2>
          <p className="text-neutral-400 text-sm mt-1">Visão em tempo real da disponibilidade de motoristas online.</p>
        </div>
        <span className="flex items-center gap-1.5 text-xs text-green-400"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> Ao vivo</span>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Disponíveis</p></div>
          <p className="text-2xl font-bold text-green-400">{disponiveis}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Ocupados</p></div>
          <p className="text-2xl font-bold text-blue-400">{ocupados}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Em Pausa</p></div>
          <p className="text-2xl font-bold text-amber-400">{pausa}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Taxa Ocupação</p>
          <p className="text-2xl font-bold">{taxaOcup}%</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <p className="text-xs text-neutral-400 mb-2">Distribuição de Status</p>
        <div className="h-3 rounded-full overflow-hidden flex">
          <div className="bg-green-500 h-full" style={{ width: `${(disponiveis / motoristas.length) * 100}%` }} />
          <div className="bg-blue-500 h-full" style={{ width: `${(ocupados / motoristas.length) * 100}%` }} />
          <div className="bg-amber-500 h-full" style={{ width: `${(pausa / motoristas.length) * 100}%` }} />
        </div>
        <div className="flex gap-4 mt-2 text-xs">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500" />Disponíveis {Math.round((disponiveis / motoristas.length) * 100)}%</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500" />Ocupados {Math.round((ocupados / motoristas.length) * 100)}%</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" />Pausa {Math.round((pausa / motoristas.length) * 100)}%</span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas Hoje</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Online há</th>
            </tr>
          </thead>
          <tbody>
            {motoristas.sort((a, b) => (a.status === "DISPONIVEL" ? -1 : 1)).map(m => {
              const cfg = statusCfg[m.status];
              return (
                <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{m.nome}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{m.cidade}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${m.status === "DISPONIVEL" ? "animate-pulse" : ""}`} />{cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold">{m.corridasHoje}</td>
                  <td className="px-4 py-3 text-right text-amber-400 font-semibold">{m.avaliacao.toFixed(1)} ★</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{m.onlineHa}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MotoristasOcupadosDisponiveis;
