import { useState } from "react";
import { TrendingUp, Plus, Edit2 } from "lucide-react";

interface Multiplicador {
  id: string;
  nome: string;
  fator: number;
  horarioInicio: string;
  horarioFim: string;
  diasSemana: string[];
  condicao: string;
  ativo: boolean;
}

const diasLabel = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const multiplicadores: Multiplicador[] = [
  { id: "m1", nome: "Pico Matinal",         fator: 1.8, horarioInicio: "07:00", horarioFim: "09:00", diasSemana: ["Seg","Ter","Qua","Qui","Sex"], condicao: "Demanda > 150% da média",  ativo: true },
  { id: "m2", nome: "Pico Vespertino",       fator: 2.0, horarioInicio: "17:00", horarioFim: "19:30", diasSemana: ["Seg","Ter","Qua","Qui","Sex"], condicao: "Demanda > 180% da média",  ativo: true },
  { id: "m3", nome: "Madrugada Fim Semana",  fator: 2.5, horarioInicio: "00:00", horarioFim: "03:00", diasSemana: ["Sáb","Dom"],                    condicao: "Qualquer demanda",          ativo: true },
  { id: "m4", nome: "Feriados Nacionais",    fator: 1.6, horarioInicio: "10:00", horarioFim: "22:00", diasSemana: diasLabel,                        condicao: "Feriado registrado",        ativo: false },
  { id: "m5", nome: "Chuva Intensa",         fator: 1.4, horarioInicio: "00:00", horarioFim: "23:59", diasSemana: diasLabel,                        condicao: "Precipitação > 10mm/h",     ativo: true },
];

const fatorCor = (f: number) => {
  if (f >= 2.0) return "text-red-400";
  if (f >= 1.5) return "text-amber-400";
  return "text-green-400";
};

const Multiplicadores: React.FC = () => {
  const [mults, setMults] = useState(multiplicadores);

  const toggleAtivo = (id: string) => {
    setMults(prev => prev.map(m => m.id === id ? { ...m, ativo: !m.ativo } : m));
  };

  const ativos = mults.filter(m => m.ativo).length;
  const fatorMax = Math.max(...mults.filter(m => m.ativo).map(m => m.fator));

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Multiplicadores de Tarifa</h2>
          <p className="text-neutral-400 text-sm mt-1">Configuração de multiplicadores dinâmicos por horário e demanda.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Multiplicador
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Ativos</p></div>
          <p className="text-2xl font-bold text-blue-400">{ativos}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Fator Máximo Ativo</p>
          <p className="text-2xl font-bold text-red-400">{fatorMax.toFixed(1)}×</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Regras</p>
          <p className="text-2xl font-bold">{mults.length}</p>
        </div>
      </div>

      <div className="space-y-3">
        {mults.map(m => (
          <div key={m.id} className={`bg-neutral-900 border rounded-xl p-4 transition-all ${m.ativo ? "border-neutral-800" : "border-neutral-800/40 opacity-55"}`}>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <span className={`text-2xl font-black ${fatorCor(m.fator)}`}>{m.fator.toFixed(1)}×</span>
                  <div>
                    <h3 className="font-semibold text-sm">{m.nome}</h3>
                    <p className="text-xs text-neutral-500">{m.condicao}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-2 text-xs text-neutral-400">
                  <span className="bg-neutral-800 px-2 py-0.5 rounded">{m.horarioInicio} – {m.horarioFim}</span>
                  <div className="flex gap-1">
                    {diasLabel.map(d => (
                      <span key={d} className={`w-6 h-5 flex items-center justify-center rounded text-xs ${m.diasSemana.includes(d) ? "bg-blue-900/40 text-blue-300" : "text-neutral-700"}`}>{d.slice(0, 1)}</span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 ml-4">
                <button className="px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                  <Edit2 size={10} />
                </button>
                <button onClick={() => toggleAtivo(m.id)} className={`px-3 py-1 text-xs rounded-lg border transition-all ${m.ativo ? "bg-green-900/30 text-green-400 border-green-800/40 hover:bg-red-900/30 hover:text-red-400 hover:border-red-800/40" : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-green-900/30 hover:text-green-400 hover:border-green-800/40"}`}>
                  {m.ativo ? "Ativo" : "Inativo"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Multiplicadores;
