import { useState } from "react";
import { Search, XCircle, AlertTriangle, CheckCircle } from "lucide-react";
import { fmtBRL } from "../../../../../lib/utils";

interface CorridaInfo {
  id: string;
  passageiro: string;
  motorista: string;
  origem: string;
  destino: string;
  valor: number;
  duracao: string;
}

const mockCorridas: CorridaInfo[] = [
  { id: "abc12345", passageiro: "Ana Lima",       motorista: "Carlos Mendes",  origem: "Savassi, BH",     destino: "Aeroporto",    valor: 67.50, duracao: "28 min" },
  { id: "def56789", passageiro: "Bruno Costa",    motorista: "Fernanda Souza", origem: "Shopping",         destino: "UFMG",         valor: 18.00, duracao: "12 min" },
  { id: "ghi01234", passageiro: "Carla Ferreira", motorista: "Diego Alves",    origem: "Centro",           destino: "Del Rey",      valor: 24.50, duracao: "5 min" },
];

type Motivo = "SOLICITADO_PASSAGEIRO" | "SOLICITADO_MOTORISTA" | "EMERGENCIA" | "PROBLEMA_TECNICO" | "OUTRO";

const motivoLabel: Record<Motivo, string> = {
  SOLICITADO_PASSAGEIRO: "Solicitado pelo passageiro",
  SOLICITADO_MOTORISTA:  "Solicitado pelo motorista",
  EMERGENCIA:            "Emergência",
  PROBLEMA_TECNICO:      "Problema técnico",
  OUTRO:                 "Outro motivo",
};

const EncerrarCorrida: React.FC = () => {
  const [busca, setBusca] = useState("");
  const [corridaSel, setCorridaSel] = useState<CorridaInfo | null>(null);
  const [motivo, setMotivo] = useState<Motivo>("OUTRO");
  const [obs, setObs] = useState("");
  const [encerrando, setEncerrando] = useState(false);
  const [encerrada, setEncerrada]   = useState(false);

  const corridasFiltradas = busca ? mockCorridas.filter(c => c.id.includes(busca) || c.motorista.toLowerCase().includes(busca.toLowerCase()) || c.passageiro.toLowerCase().includes(busca.toLowerCase())) : mockCorridas;

  const encerrar = async () => {
    if (!corridaSel) return;
    setEncerrando(true);
    await new Promise(r => setTimeout(r, 1200));
    setEncerrando(false);
    setEncerrada(true);
    setTimeout(() => { setEncerrada(false); setCorridaSel(null); setBusca(""); setObs(""); }, 3000);
  };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Encerrar Corrida</h2>
        <p className="text-neutral-400 text-sm mt-1">Finalize manualmente uma corrida em caso de necessidade operacional.</p>
      </div>

      <div className="bg-amber-900/10 border border-amber-800/30 rounded-xl p-4 flex items-start gap-3 text-amber-300/90 text-xs">
        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
        <p>Esta ação encerrará a corrida imediatamente e notificará motorista e passageiro. Use somente em situações de emergência ou problema técnico. A ação é registrada em auditoria.</p>
      </div>

      {encerrada && (
        <div className="flex items-center gap-2 bg-green-900/20 border border-green-800/40 rounded-xl p-4 text-green-400 text-sm">
          <CheckCircle size={16} /> Corrida encerrada com sucesso. Motorista e passageiro notificados.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="flex flex-col gap-4">
          <div>
            <label className="text-xs text-neutral-400 mb-1.5 block">Buscar corrida</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="ID, motorista ou passageiro..." className="w-full pl-8 pr-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500" />
            </div>
          </div>

          <div className="space-y-2">
            {corridasFiltradas.map(c => (
              <button key={c.id} onClick={() => setCorridaSel(c)} className={`w-full text-left p-3 rounded-xl border transition-all text-sm ${corridaSel?.id === c.id ? "border-blue-600 bg-blue-900/10" : "border-neutral-800 bg-neutral-900 hover:border-neutral-700"}`}>
                <div className="flex justify-between mb-1">
                  <span className="font-mono text-xs text-neutral-400">{c.id}</span>
                  <span className="text-green-400 text-xs">{fmtBRL(c.valor)}</span>
                </div>
                <p className="font-medium text-xs">{c.motorista} → {c.passageiro}</p>
                <p className="text-xs text-neutral-500">{c.origem} → {c.destino} · {c.duracao}</p>
              </button>
            ))}
          </div>
        </div>

        {corridaSel && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 flex flex-col gap-4">
            <div>
              <p className="text-xs text-neutral-500 mb-1">Corrida selecionada</p>
              <p className="font-semibold">{corridaSel.motorista}</p>
              <p className="text-xs text-neutral-400">{corridaSel.passageiro} · {fmtBRL(corridaSel.valor)} · {corridaSel.duracao}</p>
            </div>

            <div>
              <label className="text-xs text-neutral-400 mb-1.5 block">Motivo do encerramento</label>
              <div className="space-y-1.5">
                {(Object.entries(motivoLabel) as [Motivo, string][]).map(([k, v]) => (
                  <label key={k} className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={motivo === k} onChange={() => setMotivo(k)} className="accent-blue-500" />
                    <span className="text-xs text-neutral-300">{v}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-neutral-400 mb-1.5 block">Observações</label>
              <textarea value={obs} onChange={e => setObs(e.target.value)} rows={3} placeholder="Descreva a situação..." className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none" />
            </div>

            <button onClick={encerrar} disabled={encerrando} className="flex items-center justify-center gap-2 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-500 disabled:opacity-40 transition-all font-semibold">
              <XCircle size={14} /> {encerrando ? "Encerrando..." : "Encerrar Corrida"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default EncerrarCorrida;
