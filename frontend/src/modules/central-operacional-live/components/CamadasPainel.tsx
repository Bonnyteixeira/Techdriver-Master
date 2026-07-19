import React, { useState } from "react";
import { ChevronDown, Car, Flag, UserCircle, Hexagon, Flame, SlidersHorizontal, Layers } from "lucide-react";
import { Switch } from "../../../components/ui/switch";
import { Checkbox } from "../../../components/ui/checkbox";
import { VeiculoCategoria } from "../../../services/veiculos.service";
import { CamadasState, CATEGORIA_LABEL, FiltrosOperacionais, StatusOnlineMotorista, STATUS_CORRIDA_LABEL, STATUS_MOTORISTA_LABEL } from "./types";
import { CorridaStatus } from "../../../services/corridas.service";

interface Item {
  key: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}

const LayerGroup: React.FC<{
  icon: React.ReactNode;
  title: string;
  visivel: boolean;
  onToggleVisivel: (v: boolean) => void;
  items: Item[];
}> = ({ icon, title, visivel, onToggleVisivel, items }) => {
  const [expandido, setExpandido] = useState(false);
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-950">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button onClick={() => setExpandido((v) => !v)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold text-neutral-200">
          <span className="shrink-0 text-[#0055FF]">{icon}</span>
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <ChevronDown size={14} className={`shrink-0 text-neutral-500 transition-transform ${expandido ? "rotate-180" : ""}`} />
        </button>
        <Switch checked={visivel} onCheckedChange={onToggleVisivel} onClick={(e) => e.stopPropagation()} className="shrink-0" />
      </div>
      {expandido && (
        <div className="space-y-1.5 border-t border-neutral-800 px-3 py-2.5">
          {items.map((item) => (
            <label key={item.key} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-400">
              <Checkbox checked={item.checked} onCheckedChange={(v) => item.onChange(v === true)} />
              {item.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
};

export interface CamadasPainelProps {
  camadas: CamadasState;
  setCamadas: React.Dispatch<React.SetStateAction<CamadasState>>;
  filtros: FiltrosOperacionais;
  setFiltros: React.Dispatch<React.SetStateAction<FiltrosOperacionais>>;
  cidades: string[];
  colapsado: boolean;
  onToggleColapsado: () => void;
}

const CamadasPainel: React.FC<CamadasPainelProps> = ({ camadas, setCamadas, filtros, setFiltros, cidades, colapsado, onToggleColapsado }) => {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <button onClick={onToggleColapsado} className="mb-3 flex w-full items-center gap-2 text-left">
        <Layers size={15} className="text-[#0055FF]" />
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">Camadas de Visualização</p>
        <ChevronDown size={16} className={`ml-auto text-neutral-500 transition-transform ${colapsado ? "" : "rotate-180"}`} />
      </button>

      {!colapsado && (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <LayerGroup
              icon={<Car size={15} />}
              title="Motoristas"
              visivel={camadas.motoristas.visivel}
              onToggleVisivel={(v) => setCamadas((c) => ({ ...c, motoristas: { ...c.motoristas, visivel: v } }))}
              items={[
                { key: "online", label: "Online", checked: camadas.motoristas.online, onChange: (v) => setCamadas((c) => ({ ...c, motoristas: { ...c.motoristas, online: v } })) },
                { key: "offline", label: "Offline", checked: camadas.motoristas.offline, onChange: (v) => setCamadas((c) => ({ ...c, motoristas: { ...c.motoristas, offline: v } })) },
                { key: "disponivel", label: "Disponível", checked: camadas.motoristas.disponivel, onChange: (v) => setCamadas((c) => ({ ...c, motoristas: { ...c.motoristas, disponivel: v } })) },
                { key: "ocupado", label: "Ocupado", checked: camadas.motoristas.ocupado, onChange: (v) => setCamadas((c) => ({ ...c, motoristas: { ...c.motoristas, ocupado: v } })) },
                { key: "emCorrida", label: "Em Corrida", checked: camadas.motoristas.emCorrida, onChange: (v) => setCamadas((c) => ({ ...c, motoristas: { ...c.motoristas, emCorrida: v } })) },
              ]}
            />

            <LayerGroup
              icon={<Flag size={15} />}
              title="Corridas"
              visivel={camadas.corridas.visivel}
              onToggleVisivel={(v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, visivel: v } }))}
              items={[
                { key: "solicitadas", label: "Solicitadas", checked: camadas.corridas.solicitadas, onChange: (v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, solicitadas: v } })) },
                { key: "aceitas", label: "Aceitas", checked: camadas.corridas.aceitas, onChange: (v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, aceitas: v } })) },
                { key: "aCaminho", label: "Motorista a Caminho", checked: camadas.corridas.aCaminho, onChange: (v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, aCaminho: v } })) },
                { key: "noLocal", label: "Motorista no Local", checked: camadas.corridas.noLocal, onChange: (v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, noLocal: v } })) },
                { key: "emViagem", label: "Em Viagem", checked: camadas.corridas.emViagem, onChange: (v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, emViagem: v } })) },
                { key: "finalizadas", label: "Finalizadas", checked: camadas.corridas.finalizadas, onChange: (v) => setCamadas((c) => ({ ...c, corridas: { ...c.corridas, finalizadas: v } })) },
              ]}
            />

            <LayerGroup
              icon={<UserCircle size={15} />}
              title="Passageiros"
              visivel={camadas.passageiros.visivel}
              onToggleVisivel={(v) => setCamadas((c) => ({ ...c, passageiros: { ...c.passageiros, visivel: v } }))}
              items={[
                { key: "aguardando", label: "Aguardando Motorista", checked: camadas.passageiros.aguardando, onChange: (v) => setCamadas((c) => ({ ...c, passageiros: { ...c.passageiros, aguardando: v } })) },
                { key: "embarcados", label: "Embarcados", checked: camadas.passageiros.embarcados, onChange: (v) => setCamadas((c) => ({ ...c, passageiros: { ...c.passageiros, embarcados: v } })) },
                { key: "emCorrida", label: "Em Corrida", checked: camadas.passageiros.emCorrida, onChange: (v) => setCamadas((c) => ({ ...c, passageiros: { ...c.passageiros, emCorrida: v } })) },
              ]}
            />

            <LayerGroup
              icon={<Hexagon size={15} />}
              title="Cercas Operacionais"
              visivel={camadas.cercas.visivel}
              onToggleVisivel={(v) => setCamadas((c) => ({ ...c, cercas: { ...c.cercas, visivel: v } }))}
              items={[
                { key: "todaCidade", label: "Toda Cidade", checked: camadas.cercas.todaCidade, onChange: (v) => setCamadas((c) => ({ ...c, cercas: { ...c.cercas, todaCidade: v } })) },
                { key: "bairros", label: "Bairros", checked: camadas.cercas.bairros, onChange: (v) => setCamadas((c) => ({ ...c, cercas: { ...c.cercas, bairros: v } })) },
                { key: "areasRestritas", label: "Áreas Restritas", checked: camadas.cercas.areasRestritas, onChange: (v) => setCamadas((c) => ({ ...c, cercas: { ...c.cercas, areasRestritas: v } })) },
                { key: "areasPrioritarias", label: "Áreas Prioritárias", checked: camadas.cercas.areasPrioritarias, onChange: (v) => setCamadas((c) => ({ ...c, cercas: { ...c.cercas, areasPrioritarias: v } })) },
                { key: "areasPromocionais", label: "Áreas Promocionais", checked: camadas.cercas.areasPromocionais, onChange: (v) => setCamadas((c) => ({ ...c, cercas: { ...c.cercas, areasPromocionais: v } })) },
              ]}
            />

            <LayerGroup
              icon={<Flame size={15} />}
              title="Hotspots"
              visivel={camadas.hotspots.visivel}
              onToggleVisivel={(v) => setCamadas((c) => ({ ...c, hotspots: { ...c.hotspots, visivel: v } }))}
              items={[
                { key: "alta", label: "Alta Demanda", checked: camadas.hotspots.alta, onChange: (v) => setCamadas((c) => ({ ...c, hotspots: { ...c.hotspots, alta: v } })) },
                { key: "media", label: "Média Demanda", checked: camadas.hotspots.media, onChange: (v) => setCamadas((c) => ({ ...c, hotspots: { ...c.hotspots, media: v } })) },
                { key: "baixa", label: "Baixa Demanda", checked: camadas.hotspots.baixa, onChange: (v) => setCamadas((c) => ({ ...c, hotspots: { ...c.hotspots, baixa: v } })) },
              ]}
            />
          </div>

          <div className="my-3 border-t border-neutral-800" />

          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">
            <SlidersHorizontal size={12} /> Filtros Operacionais
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
              <select
                value={filtros.categoria}
                onChange={(e) => setFiltros((f) => ({ ...f, categoria: e.target.value as VeiculoCategoria | "TODAS" }))}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              >
                <option value="TODAS">Todas</option>
                {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Status do Motorista</label>
              <select
                value={filtros.statusMotorista}
                onChange={(e) => setFiltros((f) => ({ ...f, statusMotorista: e.target.value as StatusOnlineMotorista | "TODOS" }))}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              >
                <option value="TODOS">Todos</option>
                {(Object.keys(STATUS_MOTORISTA_LABEL) as StatusOnlineMotorista[]).map((s) => <option key={s} value={s}>{STATUS_MOTORISTA_LABEL[s]}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Status da Corrida</label>
              <select
                value={filtros.statusCorrida}
                onChange={(e) => setFiltros((f) => ({ ...f, statusCorrida: e.target.value as CorridaStatus | "TODOS" }))}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              >
                <option value="TODOS">Todos</option>
                {(Object.keys(STATUS_CORRIDA_LABEL) as CorridaStatus[]).map((s) => <option key={s} value={s}>{STATUS_CORRIDA_LABEL[s]}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
              <select
                value={filtros.cidade}
                onChange={(e) => setFiltros((f) => ({ ...f, cidade: e.target.value }))}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              >
                <option value="TODAS">Todas</option>
                {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CamadasPainel;
