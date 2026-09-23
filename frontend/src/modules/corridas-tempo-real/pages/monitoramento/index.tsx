import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertOctagon, Eye, RefreshCw, User, UserCog, Wifi, WifiOff } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarPosicoesMotoristas, DriverPosition } from "../../../../services/tracking.service";
import { settingsService } from "../../../../services/settings.service";
import { CorridasPageHeader, CorridasTopNav, CorridaStatusBadge } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useCorridasRealtime } from "../../../../hooks/useCorridasRealtime";
import CorridasFrotaMap from "../../components/CorridasFrotaMap";
import { FullscreenMapContainer } from "../../../../components/FullscreenMapContainer";
import VisualizarCorridaModal from "../../components/VisualizarCorridaModal";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const ATIVOS: CorridaStatus[] = ["BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const ATIVOS_COM_MOTORISTA: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

const CentralMonitoramento: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [posicoes, setPosicoes] = useState<DriverPosition[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [selecionada, setSelecionada] = useState<Corrida | null>(null);
  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  // Atualização silenciosa (sem spinner) — também é o que os eventos de WebSocket disparam.
  const atualizar = () => {
    return Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarPosicoesMotoristas(rede.tenantId),
    ]).then(([c, m, p, pos]) => {
      setCorridas(c.data.filter((x) => ATIVOS.includes(x.status)));
      setMotoristas(m.data); setPassageiros(p.data); setPosicoes(pos);
    });
  };

  const { loading } = useCarregamento(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
    return atualizar();
  }, [rede.tenantId]);

  // Item 04 — sem polling: reage a eventos reais de WebSocket em vez de
  // recarregar a cada 15s. Posições de motorista (GPS) continuam vindo desta
  // mesma chamada REST — streaming contínuo de localização pro Painel Master
  // (fora da sala `ride:<id>`) é um evento à parte, não coberto por esta
  // certificação (o prompt só listou eventos de status do ciclo de vida).
  useCorridasRealtime(() => { void atualizar(); });

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const motoristasStatus = useMemo(() => {
    const posicaoPorMotoristaId = new Map(posicoes.map((p) => [p.driverId, p]));
    const motoristaComCorridaAtiva = new Set(corridas.filter((c) => ATIVOS_COM_MOTORISTA.includes(c.status) && c.motoristaId).map((c) => c.motoristaId as string));
    let online = 0, ocupado = 0, offline = 0;
    motoristas.forEach((m) => {
      const pos = posicaoPorMotoristaId.get(m.id);
      if (!pos || pos.onlineSinceMinutes === null) { offline += 1; return; }
      if (motoristaComCorridaAtiva.has(m.id)) ocupado += 1; else online += 1;
    });
    return { online, ocupado, offline };
  }, [motoristas, posicoes, corridas]);

  const chamadosPendentes = corridas.filter((c) => c.status === "BUSCANDO_MOTORISTA").length;

  const motoristaSel = selecionada?.motoristaId ? motoristaPorId.get(selecionada.motoristaId) : null;
  const passageiroSel = selecionada ? passageiroPorId.get(selecionada.passageiroId) : null;

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Central de Monitoramento" subtitle="Mapa operacional em tempo real da frota e das corridas." back />
      <CorridasTopNav />
      <RedeVisaoBar />

      {/* CONTADORES EM TEMPO REAL */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Motoristas Online", value: motoristasStatus.online, icon: <Wifi size={14} />, cor: "#38BDF8" },
          { label: "Motoristas Ocupados", value: motoristasStatus.ocupado, icon: <UserCog size={14} />, cor: "#3C82FF" },
          { label: "Motoristas Offline", value: motoristasStatus.offline, icon: <WifiOff size={14} />, cor: "#8B96A5" },
          { label: "Corridas Ativas", value: corridas.length, icon: <RefreshCw size={14} />, cor: "#00C896" },
          { label: "Chamados Pendentes", value: chamadosPendentes, icon: <AlertOctagon size={14} />, cor: "#F59E0B" },
        ].map((item) => {
          const cor = item.cor;
          return (
            <div key={item.label} className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 px-3.5 py-2.5 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
              <span className="pointer-events-none absolute -right-4 -top-5 h-14 w-14 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-45" style={{ background: cor }} />
              <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
              <p className="relative flex items-center gap-1.5 text-[11px] uppercase tracking-wide" style={{ color: cor }}>{item.icon} {item.label}</p>
              <p className="relative mt-1 text-xl font-bold text-white">{loading ? "—" : item.value}</p>
            </div>
          );
        })}
      </div>

      {/* MAPA AMPLIADO */}
      <FullscreenMapContainer className="relative h-[70vh] min-h-[420px] overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_18px_44px_-26px_#3C82FF66]">
        <CorridasFrotaMap apiKey={apiKey} corridas={corridas} selecionadaId={selecionada?.id} onSelect={setSelecionada} />

        {/* PAINEL FLUTUANTE */}
        {selecionada && (
          <div className="absolute right-3 top-3 w-80 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-neutral-500">#{selecionada.id.slice(0, 8).toUpperCase()}</span>
              <CorridaStatusBadge status={selecionada.status} />
            </div>
            <p className="mt-2 text-sm font-semibold text-white">{motoristaSel?.name ?? "Motorista não atribuído"}</p>
            <p className="text-xs text-neutral-400">Passageiro: {passageiroSel?.name ?? "—"}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-neutral-400">
              <span>Tempo de espera: {selecionada.aceitoAt ? `${Math.round((new Date(selecionada.aceitoAt).getTime() - new Date(selecionada.createdAt).getTime()) / 60000)} min` : "—"}</span>
              <span>Tempo de viagem: {selecionada.duracaoMinutos != null ? `${selecionada.duracaoMinutos} min` : "—"}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button onClick={() => setVisualizandoId(selecionada.id)} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-200 hover:border-blue-500 hover:text-white transition"><Eye size={12} /> Abrir Corrida</button>
              {selecionada.motoristaId && <button onClick={() => navigate(`/motoristas/${selecionada.motoristaId}/editar`)} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-200 hover:border-blue-500 hover:text-white transition"><UserCog size={12} /> Abrir Motorista</button>}
              <button onClick={() => navigate(`/passageiros/${selecionada.passageiroId}/editar`)} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-200 hover:border-blue-500 hover:text-white transition"><User size={12} /> Abrir Passageiro</button>
              <button onClick={() => navigate("/corridas-tempo-real/ocorrencias")} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-200 hover:border-amber-500 hover:text-white transition"><AlertOctagon size={12} /> Ver Ocorrência</button>
            </div>
          </div>
        )}
      </FullscreenMapContainer>

      <VisualizarCorridaModal corridaId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default CentralMonitoramento;
