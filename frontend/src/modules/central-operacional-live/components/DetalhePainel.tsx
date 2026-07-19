import React from "react";
import { X, Car, Flag, UserCircle, Phone, Clock, MapPin, Navigation } from "lucide-react";
import {
  CATEGORIA_LABEL, SelecaoMapa, STATUS_CORRIDA_LABEL, STATUS_MOTORISTA_COR, STATUS_MOTORISTA_LABEL,
  STATUS_PASSAGEIRO_LABEL,
} from "./types";

const Linha: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode }> = ({ icon, label, value }) => (
  <div className="flex items-start gap-2.5">
    <span className="mt-0.5 text-neutral-500">{icon}</span>
    <div className="min-w-0 flex-1">
      <p className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">{label}</p>
      <p className="truncate text-sm text-neutral-200">{value}</p>
    </div>
  </div>
);

const DetalhePainel: React.FC<{ selecao: SelecaoMapa; onClose: () => void }> = ({ selecao, onClose }) => {
  if (!selecao) return null;

  return (
    <div className="absolute right-3 top-3 z-10 w-72 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 shadow-2xl backdrop-blur">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {selecao.tipo === "motorista" && <Car size={16} className="text-[#0055FF]" />}
          {selecao.tipo === "corrida" && <Flag size={16} className="text-[#0055FF]" />}
          {selecao.tipo === "passageiro" && <UserCircle size={16} className="text-[#0055FF]" />}
          <p className="text-sm font-semibold text-white">
            {selecao.tipo === "motorista" && "Motorista"}
            {selecao.tipo === "corrida" && "Corrida"}
            {selecao.tipo === "passageiro" && "Passageiro"}
          </p>
        </div>
        <button onClick={onClose} className="text-neutral-500 hover:text-white"><X size={16} /></button>
      </div>

      {selecao.tipo === "motorista" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {selecao.dado.fotoUrl ? (
              <img src={selecao.dado.fotoUrl} alt={selecao.dado.nome} className="h-12 w-12 rounded-full object-cover" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800 text-neutral-400"><Car size={20} /></div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{selecao.dado.nome}</p>
              <span
                className="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{ color: STATUS_MOTORISTA_COR[selecao.dado.statusOnline], borderColor: `${STATUS_MOTORISTA_COR[selecao.dado.statusOnline]}55`, backgroundColor: `${STATUS_MOTORISTA_COR[selecao.dado.statusOnline]}15` }}
              >
                {STATUS_MOTORISTA_LABEL[selecao.dado.statusOnline]}
              </span>
            </div>
          </div>
          <div className="space-y-2.5 border-t border-neutral-800 pt-3">
            <Linha icon={<Car size={14} />} label="Categoria / Veículo" value={`${selecao.dado.categoria ? CATEGORIA_LABEL[selecao.dado.categoria] : "—"} · ${selecao.dado.veiculoDescricao ?? "—"}`} />
            <Linha icon={<Phone size={14} />} label="Telefone" value={selecao.dado.telefone ?? "—"} />
            <Linha icon={<Clock size={14} />} label="Tempo Online" value={`${selecao.dado.tempoOnlineMinutos} min`} />
            <Linha icon={<MapPin size={14} />} label="Cidade" value={selecao.dado.cidade ?? "—"} />
          </div>
        </div>
      )}

      {selecao.tipo === "corrida" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-neutral-500">#{selecao.dado.id.slice(0, 8).toUpperCase()}</span>
            <span className="rounded-full border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-[10px] font-semibold text-neutral-300">{STATUS_CORRIDA_LABEL[selecao.dado.status]}</span>
          </div>
          <Linha icon={<UserCircle size={14} />} label="Passageiro" value={selecao.dado.passageiroNome} />
          <Linha icon={<Car size={14} />} label="Motorista" value={selecao.dado.motoristaNome ?? "Aguardando aceite"} />
          <Linha icon={<MapPin size={14} />} label="Origem" value={selecao.dado.origemEndereco} />
          <Linha icon={<Navigation size={14} />} label="Destino" value={selecao.dado.destinoEndereco} />
          <div className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs text-neutral-400">
            <span>{selecao.dado.distanciaKm != null ? `${selecao.dado.distanciaKm.toFixed(1)} km` : "Distância —"}</span>
            <span>{selecao.dado.duracaoMinutos != null ? `${selecao.dado.duracaoMinutos} min` : "Tempo estimado —"}</span>
          </div>
        </div>
      )}

      {selecao.tipo === "passageiro" && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800 text-neutral-400"><UserCircle size={22} /></div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{selecao.dado.nome}</p>
              <span className="inline-flex rounded-full border border-blue-800/40 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300">{STATUS_PASSAGEIRO_LABEL[selecao.dado.statusLive]}</span>
            </div>
          </div>
          <div className="space-y-2.5 border-t border-neutral-800 pt-3">
            <Linha icon={<Phone size={14} />} label="Telefone" value={selecao.dado.telefone ?? "—"} />
            <Linha icon={<MapPin size={14} />} label="Cidade" value={selecao.dado.cidade ?? "—"} />
          </div>
        </div>
      )}
    </div>
  );
};

export default DetalhePainel;
