import React, { useState } from "react";
import { Search, Zap, Star, Car, CheckCircle2, MapPin } from "lucide-react";
import { listarMotoristas } from "../../../../services/motoristas.service";
import { listarVeiculos, VeiculoCategoria } from "../../../../services/veiculos.service";
import { listarCorridas } from "../../../../services/corridas.service";
import { listarMotoristasOnline } from "../../../../services/tracking.service";
import { SectionCard } from "../../components/shared";
import { EnderecoState, MotoristaDespacho } from "./types";

const ATIVAS_COM_MOTORISTA = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"] as const;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface DespachoCardProps {
  tenantId: string | undefined;
  origem: EnderecoState;
  categoriaVeiculo: VeiculoCategoria | null;
  motoristaSelecionado: MotoristaDespacho | null;
  onSelecionar: (m: MotoristaDespacho | null) => void;
}

const DespachoCard: React.FC<DespachoCardProps> = ({ tenantId, origem, categoriaVeiculo, motoristaSelecionado, onSelecionar }) => {
  const [candidatos, setCandidatos] = useState<MotoristaDespacho[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [buscou, setBuscou] = useState(false);

  const podeBuscar = origem.lat != null && origem.lng != null && !!categoriaVeiculo;

  const buscarMotoristas = async () => {
    if (!podeBuscar) return;
    setBuscando(true);
    setBuscou(true);
    try {
      const [m, v, corridas, online] = await Promise.all([
        listarMotoristas({ tenantId, status: "ATIVO", limit: 300 }),
        listarVeiculos({ tenantId, limit: 300 }),
        listarCorridas({ tenantId, limit: 300 }),
        listarMotoristasOnline(tenantId),
      ]);
      const veiculoPorMotoristaId = new Map(v.data.filter((x) => x.motoristaId).map((x) => [x.motoristaId as string, x]));
      const posicaoPorMotoristaId = new Map(online.map((p) => [p.driverId, p]));
      const motoristaComCorridaAtiva = new Set(
        corridas.data.filter((c) => (ATIVAS_COM_MOTORISTA as readonly string[]).includes(c.status) && c.motoristaId).map((c) => c.motoristaId as string)
      );
      const lista: MotoristaDespacho[] = [];
      m.data.forEach((mot) => {
        const veiculo = veiculoPorMotoristaId.get(mot.id);
        if (!veiculo || veiculo.categoria !== categoriaVeiculo) return;
        const pos = posicaoPorMotoristaId.get(mot.id);
        if (!pos || motoristaComCorridaAtiva.has(mot.id)) return;
        const distanciaKm = haversineKm(origem.lat as number, origem.lng as number, pos.lat, pos.lng);
        lista.push({
          id: mot.id,
          nome: mot.name,
          fotoUrl: mot.profilePhotoUrl,
          categoria: veiculo.categoria,
          distanciaKm,
          tempoChegadaMin: Math.max(1, Math.round((distanciaKm / 30) * 60)),
          avaliacao: mot.rating,
          veiculoId: veiculo.id,
          veiculoDescricao: `${veiculo.marca} ${veiculo.modelo} · ${veiculo.placa}`,
        });
      });
      lista.sort((a, b) => a.distanciaKm - b.distanciaKm);
      setCandidatos(lista.slice(0, 6));
    } finally {
      setBuscando(false);
    }
  };

  const enviarAutomatico = () => {
    if (candidatos.length > 0) onSelecionar(candidatos[0]);
  };

  return (
    <SectionCard
      title="Despacho Operacional"
      description={!podeBuscar ? "Defina origem e categoria para buscar motoristas disponíveis." : undefined}
      actions={
        <div className="flex gap-2">
          <button type="button" onClick={() => void buscarMotoristas()} disabled={!podeBuscar || buscando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Search size={14} /> {buscando ? "Buscando..." : "Buscar Motoristas"}
          </button>
          {candidatos.length > 0 && (
            <button type="button" onClick={enviarAutomatico} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20">
              <Zap size={14} /> Envio Automático
            </button>
          )}
        </div>
      }
    >
      {!buscou ? (
        <p className="py-6 text-center text-sm text-neutral-500">Clique em "Buscar Motoristas" para ver a disponibilidade na região.</p>
      ) : buscando ? (
        <p className="py-6 text-center text-sm text-neutral-500">Buscando motoristas disponíveis...</p>
      ) : candidatos.length === 0 ? (
        <p className="py-6 text-center text-sm text-neutral-400">Nenhum motorista disponível para esta categoria no momento.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {candidatos.map((m) => {
            const selecionado = motoristaSelecionado?.id === m.id;
            return (
              <button
                type="button"
                key={m.id}
                onClick={() => onSelecionar(selecionado ? null : m)}
                className={`rounded-lg border p-3 text-left transition ${selecionado ? "border-[#0055FF] bg-[#0055FF]/10" : "border-neutral-800 bg-neutral-950 hover:border-neutral-700"}`}
              >
                <div className="flex items-center gap-2.5">
                  {m.fotoUrl ? (
                    <img src={m.fotoUrl} alt={m.nome} className="h-10 w-10 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-800 text-neutral-400"><Car size={18} /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{m.nome}</p>
                    <p className="flex items-center gap-1 text-xs text-neutral-500"><Star size={11} className="text-amber-400" /> {m.avaliacao > 0 ? m.avaliacao.toFixed(1) : "—"}</p>
                  </div>
                  {selecionado && <CheckCircle2 size={18} className="shrink-0 text-[#0055FF]" />}
                </div>
                <p className="mt-2 truncate text-xs text-neutral-400">{m.veiculoDescricao}</p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-500">
                  <span className="flex items-center gap-1"><MapPin size={11} /> {m.distanciaKm.toFixed(1)} km</span>
                  <span>{m.tempoChegadaMin} min de chegada</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};

export default DespachoCard;
