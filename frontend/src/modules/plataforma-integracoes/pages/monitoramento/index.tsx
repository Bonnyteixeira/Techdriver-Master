import React, { useEffect, useState } from "react";
import { Radio, Flame, Maximize2, Minimize2 } from "lucide-react";
import CentralOperacionalLive from "../../../central-operacional-live/pages";
import MapaCalor from "../../../mapa-calor/pages";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";

type MapaSelecionado = "CENTRAL_LIVE" | "MAPA_CALOR";

const MAPAS: { value: MapaSelecionado; label: string; icon: React.ReactNode; descricao: string }[] = [
  { value: "CENTRAL_LIVE", label: "Central Operacional Live", icon: <Radio size={13} />, descricao: "Camadas de Corridas, Motoristas, Passageiros, Cercas e Franquias — mesmo painel do módulo dedicado." },
  { value: "MAPA_CALOR", label: "Mapa de Calor", icon: <Flame size={13} />, descricao: "Densidade de demanda por região — mesmo painel do módulo dedicado." },
];

const Monitoramento: React.FC = () => {
  const [mapa, setMapa] = useState<MapaSelecionado>("CENTRAL_LIVE");
  const [telaCheia, setTelaCheia] = useState(false);
  const atual = MAPAS.find((m) => m.value === mapa)!;

  useEffect(() => {
    if (!telaCheia) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") setTelaCheia(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [telaCheia]);

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Monitoramento Operacional" subtitle="Mapa em tempo real da operação — motoristas, corridas, cercas e franquias." />
      <PlataformaTopNav />

      <SectionCard title={atual.label} description={atual.descricao}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-xs flex-1">
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Selecionar Mapa</label>
            <Select value={mapa} onValueChange={(v) => setMapa(v as MapaSelecionado)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent side="bottom" avoidCollisions={false}>
                {MAPAS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <button
            onClick={() => setTelaCheia(true)}
            className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
          >
            <Maximize2 size={14} /> Ver em Tela Cheia
          </button>
        </div>

        <div className="relative">
          {mapa === "CENTRAL_LIVE" ? <CentralOperacionalLive /> : <MapaCalor />}
        </div>
      </SectionCard>

      {telaCheia && (
        <div className="fixed inset-0 z-50 h-screen w-screen overflow-y-auto bg-neutral-950 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {atual.icon}
              <span className="text-sm font-semibold text-white">{atual.label}</span>
            </div>
            <button
              onClick={() => setTelaCheia(false)}
              title="Sair da tela cheia (Esc)"
              className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"
            >
              <Minimize2 size={13} /> Sair da Tela Cheia
            </button>
          </div>
          {mapa === "CENTRAL_LIVE" ? <CentralOperacionalLive /> : <MapaCalor />}
        </div>
      )}
    </div>
  );
};

export default Monitoramento;
