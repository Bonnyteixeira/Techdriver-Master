import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calculator, Save, AlertTriangle } from "lucide-react";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import AvisoFranquiaObrigatoria from "../../../components/AvisoFranquiaObrigatoria";
import { useTenantObrigatorio } from "../../../hooks/useTenantObrigatorio";
import { Input } from "../../../components/ui/input";
import { pricingRulesService, PricingRule } from "../../../services/pricing-rules.service";

const TarifaBase: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;
  const { precisaFranquia } = useTenantObrigatorio();

  const [regra, setRegra] = useState<PricingRule | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const [baseFare, setBaseFare] = useState(0);
  const [pricePerKm, setPricePerKm] = useState(0);
  const [pricePerMinute, setPricePerMinute] = useState(0);
  const [minimumFare, setMinimumFare] = useState(0);

  const [simKm, setSimKm] = useState(0);
  const [simMinutos, setSimMinutos] = useState(0);
  const [simResultado, setSimResultado] = useState<number | null>(null);
  const [simulando, setSimulando] = useState(false);

  useEffect(() => {
    if (!tenantId) { setCarregando(false); return; }
    setCarregando(true);
    pricingRulesService.findActive(tenantId)
      .then((r) => {
        setRegra(r);
        if (r) {
          setBaseFare(Number(r.baseFare));
          setPricePerKm(Number(r.pricePerKm));
          setPricePerMinute(Number(r.pricePerMinute));
          setMinimumFare(Number(r.minimumFare));
        }
      })
      .finally(() => setCarregando(false));
  }, [tenantId]);

  const salvar = async () => {
    if (!tenantId) return;
    setSalvando(true);
    try {
      const atualizada = await pricingRulesService.upsert(tenantId, { baseFare, pricePerKm, pricePerMinute, minimumFare, active: true });
      setRegra(atualizada);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 1800);
    } finally {
      setSalvando(false);
    }
  };

  const simular = async () => {
    if (!tenantId) return;
    setSimulando(true);
    try {
      const resultado = await pricingRulesService.simulate(tenantId, simKm, simMinutos);
      setSimResultado(resultado);
    } finally {
      setSimulando(false);
    }
  };

  return (
    <div className="p-6 text-white space-y-6">
      <div className="max-w-2xl space-y-1">
        <h1 className="text-2xl font-bold">Tarifa Base</h1>
        <p className="mt-1 text-sm text-neutral-400">Fórmula usada para calcular automaticamente o valor de cada corrida — bandeirada + km rodado + minutos de corrida, respeitando um valor mínimo.</p>
      </div>

      <div className="flex flex-nowrap gap-2">
        <button onClick={() => navigate("/tarifas-dinamicas")} className="shrink-0 rounded-full px-4 py-2 text-sm font-medium transition bg-neutral-900 text-neutral-300 hover:bg-neutral-800">
          Regras Dinâmicas
        </button>
        <button className="shrink-0 rounded-full px-4 py-2 text-sm font-medium transition bg-[#0055FF] text-white">
          Tarifa Base
        </button>
      </div>

      <RedeVisaoBar />

      {precisaFranquia && <AvisoFranquiaObrigatoria />}

      {!precisaFranquia && !carregando && !regra && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-800/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>Nenhuma tarifa base configurada ainda para esta franquia — enquanto isso, cada corrida usa o valor enviado pelo próprio app do passageiro, sem cálculo automático de bandeirada/km/minuto.</p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
          <p className="text-sm font-semibold text-white">Fórmula da Tarifa</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Tarifa Base / Bandeirada (R$)" type="number" value={baseFare} onChange={(e) => setBaseFare(Number(e.target.value) || 0)} />
            <Input label="Preço por Km (R$)" type="number" value={pricePerKm} onChange={(e) => setPricePerKm(Number(e.target.value) || 0)} />
            <Input label="Preço por Minuto (R$)" type="number" value={pricePerMinute} onChange={(e) => setPricePerMinute(Number(e.target.value) || 0)} />
            <Input label="Tarifa Mínima (R$)" type="number" value={minimumFare} onChange={(e) => setMinimumFare(Number(e.target.value) || 0)} />
          </div>
          <button
            onClick={() => void salvar()}
            disabled={salvando || !tenantId}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
          >
            <Save size={15} /> {salvando ? "Salvando..." : salvo ? "Salvo!" : "Salvar Tarifa"}
          </button>
        </div>

        <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
          <p className="text-sm font-semibold text-white">Simulador de Corrida</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Distância (km)" type="number" value={simKm} onChange={(e) => setSimKm(Number(e.target.value) || 0)} />
            <Input label="Duração (minutos)" type="number" value={simMinutos} onChange={(e) => setSimMinutos(Number(e.target.value) || 0)} />
          </div>
          <button
            onClick={() => void simular()}
            disabled={simulando || !tenantId}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50"
          >
            <Calculator size={15} /> {simulando ? "Calculando..." : "Simular Valor"}
          </button>
          {simResultado !== null && (
            <div className="rounded-xl border border-emerald-800/40 bg-emerald-950/20 p-4">
              <p className="text-xs uppercase tracking-[0.15em] text-emerald-400">Valor Estimado</p>
              <p className="mt-1 text-2xl font-bold text-white">{simResultado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TarifaBase;
