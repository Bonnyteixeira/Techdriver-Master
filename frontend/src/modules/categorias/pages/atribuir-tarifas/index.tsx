import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";

const categorias = ["TechDriver Econômico", "TechDriver Executivo", "TechDriver Premium", "TechDriver Mototáxi", "TechDriver Entrega"];

const tarifasEspeciaisPadrao = [
  { id: "1", nome: "Tarifa Noturna (22h–05h)", multiplicador: "1.5", ativo: true },
  { id: "2", nome: "Tarifa de Pico (07h–09h / 17h–19h)", multiplicador: "1.3", ativo: true },
  { id: "3", nome: "Tarifa de Chuva", multiplicador: "1.2", ativo: false },
  { id: "4", nome: "Tarifa Feriado", multiplicador: "1.4", ativo: true },
];

const AtribuirTarifas: React.FC = () => {
  const navigate = useNavigate();
  const [categoriaSelecionada, setCategoriaSelecionada] = useState(categorias[0]);
  const [tarifas, setTarifas] = useState(tarifasEspeciaisPadrao);
  const [saved, setSaved] = useState(false);

  const toggleTarifa = (id: string) => {
    setTarifas((prev) => prev.map((t) => (t.id === id ? { ...t, ativo: !t.ativo } : t)));
  };

  const updateMultiplicador = (id: string, valor: string) => {
    setTarifas((prev) => prev.map((t) => (t.id === id ? { ...t, multiplicador: valor } : t)));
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
        <h1 className="text-2xl font-bold">Atribuir Tarifas</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Configure multiplicadores de tarifa especial por categoria. O valor final da corrida
          será multiplicado pelo fator definido.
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

      <div className="flex flex-col gap-3">
        {tarifas.map((t) => (
          <div key={t.id} className={`flex items-center justify-between p-4 bg-neutral-900 border rounded-xl transition-colors ${t.ativo ? "border-neutral-700" : "border-neutral-800 opacity-60"}`}>
            <div className="flex-1">
              <p className="text-sm text-white font-medium">{t.nome}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-xs text-neutral-400">Multiplicador:</span>
                <input
                  type="number"
                  min="1"
                  max="5"
                  step="0.1"
                  value={t.multiplicador}
                  onChange={(e) => updateMultiplicador(t.id, e.target.value)}
                  disabled={!t.ativo}
                  className="bg-neutral-800 border border-neutral-700 rounded px-2 py-0.5 text-sm text-white w-16 focus:outline-none focus:border-[#0055FF] transition-colors disabled:opacity-50"
                />
                <span className="text-xs text-neutral-400">×</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleTarifa(t.id)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ml-4 ${t.ativo ? "bg-[#0055FF]" : "bg-neutral-700"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${t.ativo ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>
        ))}
      </div>

      {saved && (
        <div className="flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl">
          <CheckCircle size={16} className="text-emerald-400" />
          <p className="text-emerald-300 text-sm">Tarifas atualizadas para {categoriaSelecionada}!</p>
        </div>
      )}

      <button onClick={handleSave} className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all">
        Salvar Tarifas
      </button>
    </div>
  );
};

export default AtribuirTarifas;
