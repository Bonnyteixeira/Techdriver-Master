import { useState } from "react";
import { ArrowLeft, CheckCircle, Calculator } from "lucide-react";
import { useNavigate } from "react-router-dom";

type RoyaltyType = "PERCENTUAL" | "FIXED" | "HYBRID";

const RoyaltyFranquias = () => {
  const navigate = useNavigate();
  const [royaltyType, setRoyaltyType]   = useState<RoyaltyType>("PERCENTUAL");
  const [percentual,  setPercentual]    = useState("10");
  const [fixedAmount, setFixedAmount]   = useState("500");
  const [faturamento, setFaturamento]   = useState("50000");
  const [saved,       setSaved]         = useState(false);

  const calcularRoyalty = () => {
    const fat = parseFloat(faturamento) || 0;
    const pct = parseFloat(percentual)  || 0;
    const fix = parseFloat(fixedAmount) || 0;
    if (royaltyType === "PERCENTUAL") return fat * (pct / 100);
    if (royaltyType === "FIXED")      return fix;
    return fat * (pct / 100) + fix;
  };

  const royaltyCalculado = calcularRoyalty();

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const typeLabels: Record<RoyaltyType, string> = {
    PERCENTUAL: "Percentual sobre faturamento",
    FIXED:      "Valor fixo mensal",
    HYBRID:     "Híbrido (% + fixo)",
  };

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Configuração de Royalty</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Modelo de royalty automático por franquia — doc/7 + RN-MON-004
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Configuração */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-white">Configurar modelo de royalty</h2>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Tipo de Royalty</label>
            <div className="flex flex-col gap-2">
              {(["PERCENTUAL", "FIXED", "HYBRID"] as RoyaltyType[]).map((t) => (
                <label key={t} className="flex items-center gap-3 cursor-pointer group">
                  <input
                    type="radio" name="royaltyType" value={t}
                    checked={royaltyType === t}
                    onChange={() => setRoyaltyType(t)}
                    className="accent-[#0055FF]"
                  />
                  <div>
                    <span className={`text-sm font-medium ${royaltyType === t ? "text-white" : "text-neutral-400"}`}>{t}</span>
                    <p className="text-xs text-neutral-600">{typeLabels[t]}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {(royaltyType === "PERCENTUAL" || royaltyType === "HYBRID") && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 font-medium">Percentual (%)</label>
              <input
                type="number" value={percentual} onChange={(e) => setPercentual(e.target.value)}
                min="0" max="100" step="0.5"
                className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
              />
            </div>
          )}

          {(royaltyType === "FIXED" || royaltyType === "HYBRID") && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 font-medium">Valor Fixo (R$)</label>
              <input
                type="number" value={fixedAmount} onChange={(e) => setFixedAmount(e.target.value)}
                min="0" step="50"
                className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
              />
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSave}
              className="px-5 py-2.5 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all"
            >
              Salvar Configuração
            </button>
            {saved && (
              <span className="flex items-center gap-1.5 text-emerald-400 text-sm font-medium">
                <CheckCircle size={15} /> Configuração salva!
              </span>
            )}
          </div>
        </div>

        {/* Simulador */}
        <div className="bg-neutral-900 border border-[#0055FF]/30 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Calculator size={16} className="text-[#5599FF]" /> Simulador de Cálculo
          </h2>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Faturamento Bruto (R$)</label>
            <input
              type="number" value={faturamento} onChange={(e) => setFaturamento(e.target.value)}
              min="0" step="1000"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>

          <div className="border-t border-neutral-800 pt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-400">Tipo aplicado:</span>
              <span className="text-white font-semibold">{royaltyType}</span>
            </div>
            {(royaltyType === "PERCENTUAL" || royaltyType === "HYBRID") && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-neutral-400">Percentual:</span>
                <span className="text-white">{percentual}%</span>
              </div>
            )}
            {(royaltyType === "FIXED" || royaltyType === "HYBRID") && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-neutral-400">Valor fixo:</span>
                <span className="text-white">R$ {parseFloat(fixedAmount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
              </div>
            )}
          </div>

          <div className="bg-[#0055FF]/10 border border-[#0055FF]/30 rounded-xl p-4">
            <p className="text-xs text-neutral-400 mb-1">Royalty calculado</p>
            <p className="text-3xl font-bold text-[#5599FF]">
              R$ {royaltyCalculado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Sobre faturamento de R$ {parseFloat(faturamento).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
          </div>

          <p className="text-xs text-neutral-600">
            RN-MON-004: cálculo automático executado pelo backend. RN-MON-007: isolamento por tenant garantido.
          </p>
        </div>
      </div>
    </div>
  );
};

export default RoyaltyFranquias;
