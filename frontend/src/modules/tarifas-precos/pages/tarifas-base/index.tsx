import React, { useState, useEffect } from "react";
import { ArrowLeft, Save, Calculator, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { pricingService, PricingRule, PricingSimulation } from "../../../../services/pricing.service";
import { useAuth } from "../../../../contexts/AuthContext";

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const TarifasBase: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? '';

  const [rule, setRule] = useState<Partial<PricingRule>>({
    baseFare: 3.5,
    pricePerKm: 2.1,
    pricePerMinute: 0.4,
    minimumFare: 6.0,
  });
  const [sim, setSim] = useState<PricingSimulation | null>(null);
  const [simKm, setSimKm] = useState('10');
  const [simMin, setSimMin] = useState('15');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!tenantId) return;
    setLoading(true);
    pricingService.getActive(tenantId)
      .then(r => { if (r) setRule(r); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tenantId]);

  const save = async () => {
    if (!tenantId) return;
    setSaving(true);
    try {
      const saved = await pricingService.upsert(tenantId, rule);
      setRule(saved);
      setMsg('Tarifas salvas com sucesso!');
      setTimeout(() => setMsg(''), 3000);
    } catch {
      setMsg('Erro ao salvar tarifas.');
    } finally {
      setSaving(false);
    }
  };

  const simulate = async () => {
    if (!tenantId) return;
    try {
      const result = await pricingService.simulate(tenantId, parseFloat(simKm), parseFloat(simMin));
      setSim(result);
    } catch {
      // simulação local como fallback
      const base = Number(rule.baseFare ?? 0);
      const km = parseFloat(simKm) * Number(rule.pricePerKm ?? 0);
      const min = parseFloat(simMin) * Number(rule.pricePerMinute ?? 0);
      const calculated = base + km + min;
      setSim({
        fare: Math.max(calculated, Number(rule.minimumFare ?? 0)),
        baseFare: base,
        distanceCharge: km,
        timeCharge: min,
        minimumApplied: calculated < Number(rule.minimumFare ?? 0),
      });
    }
  };

  const field = (label: string, key: keyof PricingRule, prefix = 'R$') => (
    <div>
      <label className="block text-sm text-neutral-400 mb-1">{label}</label>
      <div className="flex items-center gap-2 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2">
        <span className="text-neutral-500 text-sm">{prefix}</span>
        <input
          type="number"
          step="0.01"
          min="0"
          value={rule[key] as number ?? ''}
          onChange={e => setRule(prev => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))}
          className="bg-transparent text-white flex-1 outline-none"
        />
      </div>
    </div>
  );

  return (
    <div className="p-6 space-y-6 text-white">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all flex items-center gap-2"
      >
        <ArrowLeft size={18} /> Voltar
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tarifas Base</h1>
          <p className="text-neutral-400 text-sm mt-1">Configure a tarifa padrão para todas as corridas do tenant</p>
        </div>
        <button
          onClick={save}
          disabled={saving || !tenantId}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-all text-sm font-medium"
        >
          {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Salvando...' : 'Salvar Tarifas'}
        </button>
      </div>

      {msg && (
        <div className={`p-3 rounded-lg text-sm ${msg.includes('Erro') ? 'bg-red-900/40 text-red-300 border border-red-800' : 'bg-green-900/40 text-green-300 border border-green-800'}`}>
          {msg}
        </div>
      )}

      {loading ? (
        <div className="text-neutral-400 animate-pulse">Carregando tarifas...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold">Configuração de Tarifas</h2>
            {field('Tarifa Base (bandeirada)', 'baseFare')}
            {field('Preço por Km', 'pricePerKm')}
            {field('Preço por Minuto', 'pricePerMinute')}
            {field('Tarifa Mínima', 'minimumFare')}

            <div className="pt-2 border-t border-neutral-800 text-xs text-neutral-500">
              Fórmula: tarifa = base + (km × preço/km) + (min × preço/min), mínimo de tarifa mínima
            </div>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Calculator size={18} /> Simulador de Tarifa
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm text-neutral-400 mb-1">Distância (km)</label>
                <input
                  type="number"
                  value={simKm}
                  onChange={e => setSimKm(e.target.value)}
                  className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-sm text-neutral-400 mb-1">Duração (min)</label>
                <input
                  type="number"
                  value={simMin}
                  onChange={e => setSimMin(e.target.value)}
                  className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none"
                />
              </div>
            </div>
            <button
              onClick={simulate}
              className="w-full py-2 bg-neutral-700 hover:bg-neutral-600 rounded-lg text-sm transition-all"
            >
              Calcular
            </button>

            {sim && (
              <div className="bg-neutral-800 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-400">Tarifa Base</span>
                  <span>{fmt(sim.baseFare)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-400">Distância ({simKm} km)</span>
                  <span>{fmt(sim.distanceCharge)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-400">Tempo ({simMin} min)</span>
                  <span>{fmt(sim.timeCharge)}</span>
                </div>
                {sim.minimumApplied && (
                  <div className="text-xs text-yellow-400">* Tarifa mínima aplicada</div>
                )}
                <div className="flex justify-between font-bold text-base border-t border-neutral-700 pt-2 mt-2">
                  <span>Total</span>
                  <span className="text-green-400">{fmt(sim.fare)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TarifasBase;
