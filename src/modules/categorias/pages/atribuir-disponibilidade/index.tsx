import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";

const categorias = ["TechDriver Econômico", "TechDriver Executivo", "TechDriver Premium", "TechDriver Mototáxi", "TechDriver Entrega"];

const diasSemana = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

const AtribuirDisponibilidade: React.FC = () => {
  const navigate = useNavigate();
  const [categoriaSelecionada, setCategoriaSelecionada] = useState(categorias[0]);
  const [diasAtivos, setDiasAtivos] = useState<string[]>(["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]);
  const [horaInicio, setHoraInicio] = useState("06:00");
  const [horaFim, setHoraFim] = useState("23:00");
  const [disponivelSempre, setDisponivelSempre] = useState(false);
  const [saved, setSaved] = useState(false);

  const toggleDia = (dia: string) => {
    setDiasAtivos((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    );
  };

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-6 space-y-6 text-white max-w-lg">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold">Atribuir Disponibilidade</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Configure os horários e dias em que cada categoria está disponível para corridas.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Categoria</label>
        <select
          value={categoriaSelecionada}
          onChange={(e) => setCategoriaSelecionada(e.target.value)}
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
        >
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="flex items-center gap-3">
        <label className="text-sm text-neutral-300">Disponível 24/7 (sem restrição de horário)</label>
        <button
          type="button"
          onClick={() => setDisponivelSempre((p) => !p)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${disponivelSempre ? "bg-[#0055FF]" : "bg-neutral-700"}`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${disponivelSempre ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>

      {!disponivelSempre && (
        <>
          <div className="flex flex-col gap-2">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Dias da semana</label>
            <div className="flex flex-wrap gap-2">
              {diasSemana.map((dia) => (
                <button
                  key={dia}
                  type="button"
                  onClick={() => toggleDia(dia)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    diasAtivos.includes(dia)
                      ? "bg-[#0055FF] text-white border-[#0047DD]"
                      : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
                  }`}
                >
                  {dia}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Hora de início</label>
              <input
                type="time"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Hora de fim</label>
              <input
                type="time"
                value={horaFim}
                onChange={(e) => setHoraFim(e.target.value)}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
              />
            </div>
          </div>
        </>
      )}

      {saved && (
        <div className="flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl">
          <CheckCircle size={16} className="text-emerald-400" />
          <p className="text-emerald-300 text-sm">Disponibilidade configurada!</p>
        </div>
      )}

      <button onClick={handleSave} className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all">
        Salvar Disponibilidade
      </button>
    </div>
  );
};

export default AtribuirDisponibilidade;
