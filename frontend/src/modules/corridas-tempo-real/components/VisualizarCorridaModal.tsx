import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { buscarCorrida, Corrida } from "../../../services/corridas.service";
import { buscarMotorista, Motorista } from "../../../services/motoristas.service";
import { buscarVeiculo, Veiculo } from "../../../services/veiculos.service";
import { settingsService } from "../../../services/settings.service";
import { CorridaStatusBadge } from "./shared";
import CorridaTrajetoMap from "./CorridaTrajetoMap";
import GlobalHelp from "../../../components/help/GlobalHelp";

const InfoCard = ({ label, value, helpKey }: { label: string; value: React.ReactNode; helpKey?: string }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
    <p className="flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] text-neutral-500">
      {label}
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </p>
    <p className="mt-1 text-sm text-neutral-200">{value ?? "—"}</p>
  </div>
);

const Bloco: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">{title}</h3>
    <div className="grid grid-cols-2 gap-2.5">{children}</div>
  </div>
);

export interface VisualizarCorridaModalProps {
  corridaId: string | null;
  onClose: () => void;
}

const VisualizarCorridaModal: React.FC<VisualizarCorridaModalProps> = ({ corridaId, onClose }) => {
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!corridaId) { setCorrida(null); setMotorista(null); setVeiculo(null); return; }
    setLoading(true);
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
    buscarCorrida(corridaId)
      .then((c) => {
        setCorrida(c);
        return Promise.all([
          c.motoristaId ? buscarMotorista(c.motoristaId).catch(() => null) : null,
          c.veiculoId ? buscarVeiculo(c.veiculoId).catch(() => null) : null,
        ]);
      })
      .then(([m, v]) => { setMotorista(m); setVeiculo(v); })
      .finally(() => setLoading(false));
  }, [corridaId]);

  return (
    <Dialog open={!!corridaId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Visualizar Corrida</DialogTitle>
        </DialogHeader>

        {loading || !corrida ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
        ) : (
          <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-neutral-500">#{corrida.id.slice(0, 8).toUpperCase()}</p>
                <p className="text-lg font-semibold text-white">{new Date(corrida.createdAt).toLocaleString("pt-BR")}</p>
              </div>
              <CorridaStatusBadge status={corrida.status} />
            </div>

            <Bloco title="Dados Gerais">
              <InfoCard label="Código" value={corrida.id.slice(0, 8).toUpperCase()} />
              <InfoCard label="Data" value={new Date(corrida.createdAt).toLocaleDateString("pt-BR")} />
              <InfoCard label="Hora" value={new Date(corrida.createdAt).toLocaleTimeString("pt-BR")} />
              <InfoCard label="Status" value={<CorridaStatusBadge status={corrida.status} />} />
            </Bloco>

            <Bloco title="Passageiro">
              <InfoCard label="ID" value={corrida.passageiroId.slice(0, 8).toUpperCase()} />
              <InfoCard label="—" value="Ver detalhes no módulo Passageiros" />
            </Bloco>

            <Bloco title="Motorista">
              <InfoCard label="Nome" value={motorista?.name} />
              <InfoCard label="Telefone" value={motorista?.phone} />
              <InfoCard label="Veículo" value={veiculo ? `${veiculo.placa} — ${veiculo.marca} ${veiculo.modelo}` : "—"} />
            </Bloco>

            <Bloco title="Trajeto">
              <InfoCard label="Origem" value={corrida.origemEndereco} />
              <InfoCard label="Destino" value={corrida.destinoEndereco} />
              <InfoCard label="Distância" value={corrida.distanciaKm != null ? `${corrida.distanciaKm.toFixed(1)} km` : "—"} helpKey="corridas.distancia" />
              <InfoCard label="Duração" value={corrida.duracaoMinutos != null ? `${corrida.duracaoMinutos} min` : "—"} helpKey="corridas.tempo" />
            </Bloco>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">Mapa</h3>
              <div className="h-72 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
                <CorridaTrajetoMap
                  apiKey={apiKey}
                  origem={corrida.origemLat != null && corrida.origemLng != null ? { lat: corrida.origemLat, lng: corrida.origemLng } : null}
                  destino={corrida.destinoLat != null && corrida.destinoLng != null ? { lat: corrida.destinoLat, lng: corrida.destinoLng } : null}
                />
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default VisualizarCorridaModal;
