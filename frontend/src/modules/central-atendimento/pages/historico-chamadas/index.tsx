import { useState } from "react";
import { Phone, PhoneIncoming, PhoneOutgoing, PhoneMissed, Search } from "lucide-react";
import { fmtDateTime } from "../../../../lib/utils";

type TipoChamada = "ENTRADA" | "SAIDA" | "PERDIDA";
type StatusChamada = "ATENDIDA" | "NAO_ATENDIDA" | "EM_ANDAMENTO";

interface Chamada {
  id: string;
  tipo: TipoChamada;
  origem: string;
  destino: string;
  operador: string;
  duracao?: string;
  data: string;
  status: StatusChamada;
  assunto?: string;
}

const chamadas: Chamada[] = [
  { id: "c1", tipo: "ENTRADA",  origem: "+55 31 9 8888-1234", destino: "Central BH",      operador: "Maria Santos",    duracao: "4m 32s",  data: "2026-06-13T14:32:00", status: "ATENDIDA",      assunto: "Reclamação corrida #abc123" },
  { id: "c2", tipo: "SAIDA",   origem: "Central BH",          destino: "+55 11 9 7777-5678",operador: "João Silva",     duracao: "2m 15s",  data: "2026-06-13T14:18:00", status: "ATENDIDA",      assunto: "Confirmação pagamento" },
  { id: "c3", tipo: "PERDIDA", origem: "+55 31 9 9999-0001", destino: "Central BH",      operador: "—",               duracao: undefined,  data: "2026-06-13T13:55:00", status: "NAO_ATENDIDA" },
  { id: "c4", tipo: "ENTRADA",  origem: "+55 31 9 6543-2109", destino: "Central BH",      operador: "Ana Lima",        duracao: "8m 04s",  data: "2026-06-13T13:12:00", status: "ATENDIDA",      assunto: "Motorista não encontrou passageiro" },
  { id: "c5", tipo: "SAIDA",   origem: "Central BH",          destino: "+55 21 9 3333-8887",operador: "Carlos Mendes",  duracao: "1m 48s",  data: "2026-06-13T12:44:00", status: "ATENDIDA",      assunto: "Callback retorno" },
  { id: "c6", tipo: "PERDIDA", origem: "+55 31 9 2222-4444", destino: "Central BH",      operador: "—",               duracao: undefined,  data: "2026-06-13T11:30:00", status: "NAO_ATENDIDA" },
  { id: "c7", tipo: "ENTRADA",  origem: "+55 31 9 1111-6789", destino: "Central BH",      operador: "Maria Santos",    duracao: "12m 10s", data: "2026-06-13T10:05:00", status: "ATENDIDA",      assunto: "Reembolso solicitado" },
];

const tipoCfg = {
  ENTRADA: { Icon: PhoneIncoming,  cls: "text-green-400", label: "Entrada" },
  SAIDA:   { Icon: PhoneOutgoing,  cls: "text-blue-400",  label: "Saída" },
  PERDIDA: { Icon: PhoneMissed,    cls: "text-red-400",   label: "Perdida" },
};

const HistoricoChamadas: React.FC = () => {
  const [busca, setBusca] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<TipoChamada | "">("");

  const filtradas = chamadas.filter(c => {
    const matchBusca = c.origem.includes(busca) || c.destino.includes(busca) || (c.operador ?? "").toLowerCase().includes(busca.toLowerCase()) || (c.assunto ?? "").toLowerCase().includes(busca.toLowerCase());
    const matchTipo  = filtroTipo ? c.tipo === filtroTipo : true;
    return matchBusca && matchTipo;
  });

  const atendidas = chamadas.filter(c => c.status === "ATENDIDA").length;
  const perdidas  = chamadas.filter(c => c.status === "NAO_ATENDIDA").length;
  const taxaAtend = Math.round((atendidas / chamadas.length) * 100);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Histórico de Chamadas</h2>
        <p className="text-neutral-400 text-sm mt-1">Registro de todas as chamadas da central de atendimento.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Phone size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Atendidas</p></div>
          <p className="text-2xl font-bold text-green-400">{atendidas}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><PhoneMissed size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Perdidas</p></div>
          <p className="text-2xl font-bold text-red-400">{perdidas}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Taxa de Atendimento</p>
          <p className="text-2xl font-bold text-blue-400">{taxaAtend}%</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por número, operador ou assunto..." className="w-full pl-8 pr-3 py-1.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500" />
        </div>
        {(["", "ENTRADA", "SAIDA", "PERDIDA"] as const).map(t => (
          <button key={t} onClick={() => setFiltroTipo(t)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtroTipo === t ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {t || "Todas"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Origem / Destino</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Operador</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Assunto</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Duração</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Data</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map(c => {
              const cfg = tipoCfg[c.tipo];
              const Icon = cfg.Icon;
              return (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <span className={`flex items-center gap-1.5 text-xs font-semibold ${cfg.cls}`}>
                      <Icon size={13} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-300">{c.tipo === "SAIDA" ? c.destino : c.origem}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{c.operador}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400 max-w-40 truncate">{c.assunto ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{c.duracao ?? <span className="text-red-400">Não atendida</span>}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{fmtDateTime(c.data)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HistoricoChamadas;
