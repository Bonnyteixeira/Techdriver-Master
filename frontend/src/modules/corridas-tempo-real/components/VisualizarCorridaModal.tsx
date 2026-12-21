import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { buscarCorrida, Corrida, listarEventosCorrida, RideEvent } from "../../../services/corridas.service";
import { Link } from "react-router-dom";
import { buscarMotorista, Motorista } from "../../../services/motoristas.service";
import { buscarPassageiro, Passageiro } from "../../../services/passageiros.service";
import { buscarVeiculo, Veiculo } from "../../../services/veiculos.service";
import { settingsService } from "../../../services/settings.service";
import { connectSocket, getSocket } from "../../../services/socket";
import { CorridaStatusBadge } from "./shared";
import CorridaTrajetoMap from "./CorridaTrajetoMap";
import GlobalHelp from "../../../components/help/GlobalHelp";
import { useCarregamento } from "../../../hooks/useCarregamento";

// Estados 01–09 do ciclo operacional, na ordem em que devem aparecer na
// linha do tempo — mesmos 8 nomes emitidos por RideEventsService no backend.
const EVENTO_LABEL: Record<string, string> = {
  RIDE_ACCEPTED: "Corrida aceita",
  DRIVER_EN_ROUTE: "Motorista a caminho",
  DRIVER_ARRIVED: "Motorista chegou ao embarque",
  WAITING_PASSENGER: "Aguardando passageiro",
  RIDE_STARTED: "Corrida iniciada",
  RIDE_IN_PROGRESS: "Corrida em andamento",
  RIDE_FINISHING: "Chegando ao destino",
  RIDE_COMPLETED: "Corrida finalizada",
};

const RideTimeline: React.FC<{ eventos: RideEvent[] }> = ({ eventos }) => {
  if (eventos.length === 0) {
    return <p className="text-sm text-neutral-500">Nenhum evento operacional registrado ainda para esta corrida.</p>;
  }
  return (
    <ol className="space-y-3 border-l border-neutral-800 pl-4">
      {eventos.map((ev) => (
        <li key={ev.id} className="relative">
          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <p className="text-sm font-medium text-neutral-200">{EVENTO_LABEL[ev.event] ?? ev.event}</p>
          <p className="text-xs text-neutral-500">{new Date(ev.createdAt).toLocaleString("pt-BR")}</p>
        </li>
      ))}
    </ol>
  );
};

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
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [eventos, setEventos] = useState<RideEvent[]>([]);

  const { loading } = useCarregamento(() => {
    if (!corridaId) { setCorrida(null); setMotorista(null); setPassageiro(null); setVeiculo(null); setEventos([]); return; }
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
    listarEventosCorrida(corridaId).then(setEventos).catch(() => setEventos([]));
    return buscarCorrida(corridaId)
      .then((c) => {
        setCorrida(c);
        return Promise.all([
          c.motoristaId ? buscarMotorista(c.motoristaId).catch(() => null) : null,
          c.veiculoId ? buscarVeiculo(c.veiculoId).catch(() => null) : null,
          buscarPassageiro(c.passageiroId).catch(() => null),
        ]);
      })
      .then(([m, v, p]) => { setMotorista(m); setVeiculo(v); setPassageiro(p); });
  }, [corridaId]);

  // Linha do tempo ao vivo: entra na sala ride:<id> (mesma sala que o app do
  // motorista usa) e escuta os 8 eventos operacionais reais — assim que um
  // chega, acrescenta na lista e busca a corrida de novo (o status também
  // pode ter mudado). Sem isso, a linha do tempo só refletiria o instante em
  // que o modal foi aberto.
  useEffect(() => {
    if (!corridaId) return undefined;
    const socket = connectSocket();
    socket.emit("ride.join", { rideId: corridaId });

    const eventos8 = [
      "RIDE_ACCEPTED", "DRIVER_EN_ROUTE", "DRIVER_ARRIVED", "WAITING_PASSENGER",
      "RIDE_STARTED", "RIDE_IN_PROGRESS", "RIDE_FINISHING", "RIDE_COMPLETED",
    ];
    const handlers = eventos8.map((nome) => {
      const handler = (payload: any) => {
        if (payload?.corridaId !== corridaId) return;
        setEventos((prev) => [...prev, {
          id: `${nome}-${payload.timestamp ?? Date.now()}`,
          rideId: corridaId, tenantId: payload.tenantId ?? "", event: nome,
          latitude: payload.latitude ?? null, longitude: payload.longitude ?? null,
          metadata: payload, createdAt: payload.timestamp ?? new Date().toISOString(),
        }]);
        buscarCorrida(corridaId).then(setCorrida).catch(() => {});
      };
      getSocket().on(nome, handler);
      return { nome, handler };
    });

    return () => {
      socket.emit("ride.leave", { rideId: corridaId });
      handlers.forEach(({ nome, handler }) => getSocket().off(nome, handler));
    };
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
              <InfoCard
                label="Nome"
                value={passageiro
                  ? <Link to={`/passageiros/${passageiro.id}`} onClick={onClose} className="text-white hover:text-[#3C82FF] hover:underline">{passageiro.name}</Link>
                  : "—"}
              />
              <InfoCard label="Telefone" value={passageiro?.phone || "—"} />
            </Bloco>

            <Bloco title="Motorista">
              <InfoCard label="Nome" value={motorista?.name} />
              <InfoCard label="Telefone" value={motorista?.phone} />
              <InfoCard label="Veículo" value={veiculo ? `${veiculo.placa} — ${veiculo.marca} ${veiculo.modelo}` : "—"} />
            </Bloco>

            <Bloco title="Trajeto">
              <InfoCard label="Origem" value={corrida.origemEndereco} />
              <InfoCard label="Destino" value={corrida.destinoEndereco} />
              <InfoCard label="Distância" value={corrida.distanciaKm != null ? `${Number(corrida.distanciaKm).toFixed(1)} km` : "—"} helpKey="corridas.distancia" />
              <InfoCard label="Duração" value={corrida.duracaoMinutos != null ? `${corrida.duracaoMinutos} min` : "—"} helpKey="corridas.tempo" />
            </Bloco>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">Linha do Tempo Operacional</h3>
              <RideTimeline eventos={eventos} />
            </div>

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
