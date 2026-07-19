import React from "react";
import { Car, CheckCircle2, Flag, Percent, UserCircle, Wifi, Zap } from "lucide-react";

const Card: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent: string }> = ({ icon, label, value, accent }) => (
  <div className="flex items-center gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 px-3.5 py-3">
    <span className={accent}>{icon}</span>
    <div className="min-w-0">
      <p className="text-[10px] uppercase leading-tight tracking-[0.1em] text-neutral-500">{label}</p>
      <p className="text-lg font-bold text-white">{value}</p>
    </div>
  </div>
);

export interface ResumoOperacionalProps {
  motoristasOnline: number;
  motoristasDisponiveis: number;
  motoristasOcupados: number;
  corridasAtivas: number;
  corridasHoje: number;
  passageirosAtivos: number;
  taxaOcupacao: number;
}

const ResumoOperacional: React.FC<ResumoOperacionalProps> = ({
  motoristasOnline, motoristasDisponiveis, motoristasOcupados, corridasAtivas, corridasHoje, passageirosAtivos, taxaOcupacao,
}) => (
  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
    <Card icon={<Wifi size={18} />} label="Motoristas Online" value={motoristasOnline} accent="text-emerald-400" />
    <Card icon={<CheckCircle2 size={18} />} label="Motoristas Disponíveis" value={motoristasDisponiveis} accent="text-[#3C82FF]" />
    <Card icon={<Car size={18} />} label="Motoristas Ocupados" value={motoristasOcupados} accent="text-amber-400" />
    <Card icon={<Zap size={18} />} label="Corridas Ativas" value={corridasAtivas} accent="text-[#0055FF]" />
    <Card icon={<Flag size={18} />} label="Corridas Hoje" value={corridasHoje} accent="text-purple-400" />
    <Card icon={<UserCircle size={18} />} label="Passageiros Ativos" value={passageirosAtivos} accent="text-sky-400" />
    <Card icon={<Percent size={18} />} label="Taxa de Ocupação" value={`${taxaOcupacao.toFixed(0)}%`} accent="text-emerald-400" />
  </div>
);

export default ResumoOperacional;
