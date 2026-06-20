import { Car, MapPin, Star, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

interface MotoristaOnline {
  id: string;
  nome: string;
  veiculo: string;
  cidade: string;
  status: "DISPONIVEL" | "OCUPADO" | "PAUSA";
  corridasHoje: number;
  avaliacao: number;
  onlineHa: string;
}

const mockMotoristas: MotoristaOnline[] = [
  { id: "m1",  nome: "Carlos Oliveira",  veiculo: "HB20 Prata",     cidade: "BH",       status: "DISPONIVEL", corridasHoje: 12, avaliacao: 4.9, onlineHa: "3h 20min" },
  { id: "m2",  nome: "Ana Paula",         veiculo: "Onix Branco",    cidade: "BH",       status: "OCUPADO",    corridasHoje: 8,  avaliacao: 4.7, onlineHa: "5h 10min" },
  { id: "m3",  nome: "Pedro Santos",      veiculo: "Prisma Preto",   cidade: "SP",       status: "DISPONIVEL", corridasHoje: 15, avaliacao: 4.8, onlineHa: "6h 00min" },
  { id: "m4",  nome: "Maria Lima",        veiculo: "Gol Branco",     cidade: "SP",       status: "OCUPADO",    corridasHoje: 20, avaliacao: 4.6, onlineHa: "7h 30min" },
  { id: "m5",  nome: "João Costa",        veiculo: "Argo Prata",     cidade: "SP",       status: "PAUSA",      corridasHoje: 6,  avaliacao: 4.5, onlineHa: "2h 45min" },
  { id: "m6",  nome: "Lúcia Martins",     veiculo: "HB20 Azul",     cidade: "Recife",   status: "DISPONIVEL", corridasHoje: 9,  avaliacao: 5.0, onlineHa: "4h 00min" },
  { id: "m7",  nome: "Roberto Alves",     veiculo: "Onix Preto",     cidade: "Fortaleza",status: "OCUPADO",    corridasHoje: 11, avaliacao: 4.4, onlineHa: "5h 20min" },
  { id: "m8",  nome: "Fernanda Souza",    veiculo: "Renegade Branco", cidade: "BH",      status: "DISPONIVEL", corridasHoje: 7,  avaliacao: 4.8, onlineHa: "1h 50min" },
  { id: "m9",  nome: "Marcos Vieira",     veiculo: "HB20 Vermelho", cidade: "SP",       status: "OCUPADO",    corridasHoje: 18, avaliacao: 4.7, onlineHa: "8h 00min" },
  { id: "m10", nome: "Júlia Neves",       veiculo: "Clio Prata",    cidade: "Natal",    status: "DISPONIVEL", corridasHoje: 5,  avaliacao: 4.9, onlineHa: "2h 00min" },
];

const statusCfg = {
  DISPONIVEL: { cls: "text-green-400 bg-green-900/20 border-green-800/40", dot: "bg-green-400 animate-pulse", label: "Disponível" },
  OCUPADO:    { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",    dot: "bg-blue-400",                label: "Ocupado" },
  PAUSA:      { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", dot: "bg-amber-400",               label: "Pausa" },
};

const MotoristasOnlinePage: React.FC = () => {
  const [filtro, setFiltro] = useState<"TODOS" | "DISPONIVEL" | "OCUPADO" | "PAUSA">("TODOS");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick(t => t + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const lista = filtro === "TODOS" ? mockMotoristas : mockMotoristas.filter(m => m.status === filtro);
  const disp = mockMotoristas.filter(m => m.status === "DISPONIVEL").length;
  const ocup = mockMotoristas.filter(m => m.status === "OCUPADO").length;
  const paus = mockMotoristas.filter(m => m.status === "PAUSA").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Motoristas Online</h2>
          <p className="text-neutral-400 text-sm mt-1">Lista de motoristas online agora — atualização a cada 15s.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-green-400"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> Ao vivo</span>
          <button className="flex items-center gap-1 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">
            <RefreshCw size={12} /> Atualizar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Total Online</p></div>
          <p className="text-2xl font-bold">{mockMotoristas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Disponíveis</p>
          <p className="text-2xl font-bold text-green-400">{disp}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Ocupados</p>
          <p className="text-2xl font-bold text-blue-400">{ocup}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Em Pausa</p>
          <p className="text-2xl font-bold text-amber-400">{paus}</p>
        </div>
      </div>

      <div className="flex gap-2">
        {(["TODOS", "DISPONIVEL", "OCUPADO", "PAUSA"] as const).map(f => (
          <button key={f} onClick={() => setFiltro(f)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === f ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{f}</button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Veículo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas Hoje</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Online há</th>
            </tr>
          </thead>
          <tbody>
            {lista.map(m => {
              const cfg = statusCfg[m.status];
              return (
                <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{m.nome}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500 flex items-center gap-1"><Car size={11} />{m.veiculo}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400"><span className="flex items-center gap-1"><MapPin size={9} />{m.cidade}</span></td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}><span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />{cfg.label}</span></td>
                  <td className="px-4 py-3 text-right font-bold">{m.corridasHoje}</td>
                  <td className="px-4 py-3 text-right text-amber-400 flex items-center justify-end gap-1"><Star size={10} fill="currentColor" />{m.avaliacao.toFixed(1)}</td>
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

export default MotoristasOnlinePage;
