import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Maximize2, Minimize2, Radio, MapPinned, Users, Route, Hexagon, MapPin, Car, Activity } from "lucide-react";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { cercasGeograficasService, CercaGeografica } from "../../../services/cercas-geograficas.service";
import { listarPosicoesMotoristas, DriverPosition } from "../../../services/tracking.service";
import { settingsService } from "../../../services/settings.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useVisiblePolling } from "../../../hooks/useVisiblePolling";
import { CardGlow } from "../../../components/ui/card-glow";
import CentralLiveMap from "../../central-operacional-live/components/CentralLiveMap";
import { CAMADAS_INICIAL, CamadasState, CATEGORIA_LABEL, MapCorrida, MapMotorista, MapPassageiro, SelecaoMapa } from "../../central-operacional-live/components/types";

const REFRESH_MS = 15000;
const ATIVAS: CorridaStatus[] = ["SOLICITADA", "AGUARDANDO_PAGAMENTO", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const ATIVAS_COM_MOTORISTA: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

const ACCENT = "#3C82FF";

/** Toggle de camada colorido — a cor codifica a camada do mapa (motoristas =
 *  azul, corridas = âmbar, áreas = verde). Ligado: preenchimento + brilho na
 *  cor; desligado: neutro com um ponto tênue da cor. */
const LayerToggle: React.FC<{
  ativo: boolean;
  onClick: () => void;
  cor: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  contador?: number;
}> = ({ ativo, onClick, cor, icon, children, contador }) => (
  <button
    onClick={onClick}
    aria-pressed={ativo}
    className="group inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all duration-200"
    style={
      ativo
        ? { borderColor: `${cor}80`, backgroundColor: `${cor}1F`, color: "#fff", boxShadow: `0 0 14px ${cor}40` }
        : { borderColor: "#404040", backgroundColor: "#1f1f1f", color: "#a3a3a3" }
    }
  >
    <span className="grid place-items-center transition-colors" style={{ color: ativo ? cor : "#737373" }}>{icon}</span>
    {children}
    {contador != null && contador > 0 && (
      <span
        className="ml-0.5 rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums"
        style={{ backgroundColor: ativo ? `${cor}33` : "#333", color: ativo ? "#fff" : "#a3a3a3" }}
      >
        {contador}
      </span>
    )}
  </button>
);

/** Select compacto do rodapé de filtros do mapa — ícone à esquerda, borda que
 *  reage ao hover, anel de foco global. */
const MapSelect: React.FC<{
  icon: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}> = ({ icon, value, onChange, children }) => (
  <div className="relative shrink-0">
    <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-neutral-500">{icon}</span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="appearance-none rounded-lg border border-neutral-700 bg-neutral-900 py-1 pl-7 pr-6 text-[11px] text-white shadow-sm transition-colors hover:border-neutral-600 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-600"
    >
      {children}
    </select>
    <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-neutral-600">▾</span>
  </div>
);

const MapaOperacional: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();

  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [cercas, setCercas] = useState<CercaGeografica[]>([]);
  const [posicoes, setPosicoes] = useState<DriverPosition[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const [camadaMotoristas, setCamadaMotoristas] = useState(true);
  const [camadaCorridas, setCamadaCorridas] = useState(false);
  const [camadaAreas, setCamadaAreas] = useState(false);
  const [filtroCidade, setFiltroCidade] = useState("TODAS");
  const [filtroCategoria, setFiltroCategoria] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [filtroStatus, setFiltroStatus] = useState<CorridaStatus | "TODOS">("TODOS");
  const [expandido, setExpandido] = useState(false);
  const [selecao, setSelecao] = useState<SelecaoMapa>(null);

  useEffect(() => {
    if (!expandido) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") setExpandido(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expandido]);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  // §4 — só faz polling com a aba visível; ao voltar, refresh imediato.
  const carregar = React.useCallback(() => {
    Promise.all([
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 300 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 300 }),
      cercasGeograficasService.list(rede.tenantId),
      listarPosicoesMotoristas(rede.tenantId),
    ]).then(([m, v, c, cer, pos]) => {
      setMotoristas(m.data); setVeiculos(v.data); setCorridas(c.data); setCercas(cer); setPosicoes(pos);
    }).catch(() => { /* mapa mantém o último estado bom */ });
  }, [rede.tenantId]);

  useVisiblePolling(carregar, REFRESH_MS, [carregar]);

  const veiculoPorMotoristaId = useMemo(() => {
    const map = new Map<string, Veiculo>();
    veiculos.forEach((v) => { if (v.motoristaId) map.set(v.motoristaId, v); });
    return map;
  }, [veiculos]);
  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const cidades = useMemo(
    () => Array.from(new Set(motoristas.map((m) => m.city).filter((c): c is string => !!c))).sort(),
    [motoristas]
  );

  const posicaoPorMotoristaId = useMemo(() => new Map(posicoes.map((p) => [p.driverId, p])), [posicoes]);
  const motoristaComCorridaAtiva = useMemo(
    () => new Set(corridas.filter((c) => ATIVAS_COM_MOTORISTA.includes(c.status) && c.motoristaId).map((c) => c.motoristaId as string)),
    [corridas]
  );

  const motoristasLive: MapMotorista[] = useMemo(() => {
    return motoristas.filter((m) => m.status === "ATIVO").flatMap((m): MapMotorista[] => {
      const pos = posicaoPorMotoristaId.get(m.id);
      if (!pos) return [];
      const veic = veiculoPorMotoristaId.get(m.id);
      const emCorrida = motoristaComCorridaAtiva.has(m.id);
      const online = pos.onlineSinceMinutes !== null;
      return [{
        id: m.id, nome: m.name, fotoUrl: m.profilePhotoUrl, telefone: m.phone, cidade: m.city,
        categoria: veic?.categoria ?? null,
        veiculoDescricao: veic ? `${veic.marca} ${veic.modelo} · ${veic.placa}` : null,
        statusOnline: online ? (emCorrida ? "EM_CORRIDA" : "ONLINE") : "OFFLINE",
        tempoOnlineMinutos: pos.onlineSinceMinutes ?? 0,
        posicao: { lat: pos.lat, lng: pos.lng },
      }];
    }).filter((m) => {
      if (filtroCidade !== "TODAS" && m.cidade !== filtroCidade) return false;
      if (filtroCategoria !== "TODAS" && m.categoria !== filtroCategoria) return false;
      return true;
    });
  }, [motoristas, veiculoPorMotoristaId, posicaoPorMotoristaId, motoristaComCorridaAtiva, filtroCidade, filtroCategoria]);

  const corridasAtivasMapa: MapCorrida[] = useMemo(() => {
    return corridas
      .filter((c) => ATIVAS.includes(c.status) && c.origemLat != null && c.origemLng != null)
      .filter((c) => {
        if (filtroStatus !== "TODOS" && c.status !== filtroStatus) return false;
        if (filtroCidade !== "TODAS" && !`${c.origemEndereco} ${c.destinoEndereco}`.toLowerCase().includes(filtroCidade.toLowerCase())) return false;
        if (filtroCategoria !== "TODAS") {
          const veic = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
          if (!veic || veic.categoria !== filtroCategoria) return false;
        }
        return true;
      })
      .map((c) => ({
        id: c.id, status: c.status, passageiroNome: "Passageiro", motoristaNome: null,
        origemEndereco: c.origemEndereco, destinoEndereco: c.destinoEndereco,
        distanciaKm: c.distanciaKm, duracaoMinutos: c.duracaoMinutos,
        posicao: { lat: c.origemLat as number, lng: c.origemLng as number },
      }));
  }, [corridas, filtroStatus, filtroCidade, filtroCategoria, veiculoPorId]);

  const passageirosVazio: MapPassageiro[] = [];

  const camadas: CamadasState = useMemo(() => ({
    ...CAMADAS_INICIAL,
    motoristas: { ...CAMADAS_INICIAL.motoristas, visivel: camadaMotoristas },
    corridas: { ...CAMADAS_INICIAL.corridas, visivel: camadaCorridas },
    cercas: { ...CAMADAS_INICIAL.cercas, visivel: camadaAreas },
    passageiros: { ...CAMADAS_INICIAL.passageiros, visivel: false },
    hotspots: { ...CAMADAS_INICIAL.hotspots, visivel: false },
  }), [camadaMotoristas, camadaCorridas, camadaAreas]);

  const cercasClassificadas = useMemo(() => new Map(cercas.map((c) => [c.id, c.status === "Ativa"])), [cercas]);
  const areasAtivas = useMemo(() => cercas.filter((c) => c.status === "Ativa").length, [cercas]);
  const filtrosAtivos = filtroCidade !== "TODAS" || filtroCategoria !== "TODAS" || filtroStatus !== "TODOS";

  return (
    <section
      className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4"
      style={{ boxShadow: `0 16px 40px -24px ${ACCENT}55` }}
    >
      <CardGlow accent={ACCENT} secondary="#10B981" />

      <div className="relative flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="flex items-start gap-2.5">
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
          >
            <MapPinned size={18} />
          </span>
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              Mapa Operacional
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/50 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300" style={{ boxShadow: "0 0 12px rgba(16,185,129,0.25)" }}>
                <Radio size={11} className="animate-pulse" /> Ao vivo
              </span>
            </h2>
            <p className="mt-1 text-sm text-neutral-400">Motoristas online, corridas em andamento e áreas de operação em tempo real.</p>
          </div>
        </div>
        <button
          onClick={() => navigate("/central-operacional-live")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"
        >
          Central Operacional Live completa <ExternalLink size={13} />
        </button>
      </div>

      <div className="relative mt-3.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 print:hidden">
        <LayerToggle ativo={camadaMotoristas} onClick={() => setCamadaMotoristas((v) => !v)} cor={ACCENT} icon={<Users size={12} />} contador={motoristasLive.length}>
          Motoristas Online
        </LayerToggle>
        <LayerToggle ativo={camadaCorridas} onClick={() => setCamadaCorridas((v) => !v)} cor="#F59E0B" icon={<Route size={12} />} contador={corridasAtivasMapa.length}>
          Corridas em Andamento
        </LayerToggle>
        <LayerToggle ativo={camadaAreas} onClick={() => setCamadaAreas((v) => !v)} cor="#10B981" icon={<Hexagon size={12} />} contador={areasAtivas}>
          Áreas de Operação
        </LayerToggle>

        <span className="mx-1 h-5 w-px shrink-0" style={{ background: `linear-gradient(180deg, transparent, ${ACCENT}55, transparent)` }} />

        <MapSelect icon={<MapPin size={12} />} value={filtroCidade} onChange={setFiltroCidade}>
          <option value="TODAS">Cidade: Todas</option>
          {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
        </MapSelect>
        <MapSelect icon={<Car size={12} />} value={filtroCategoria} onChange={(v) => setFiltroCategoria(v as VeiculoCategoria | "TODAS")}>
          <option value="TODAS">Categoria: Todas</option>
          {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
        </MapSelect>
        <MapSelect icon={<Activity size={12} />} value={filtroStatus} onChange={(v) => setFiltroStatus(v as CorridaStatus | "TODOS")}>
          <option value="TODOS">Status: Todos</option>
          {ATIVAS.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </MapSelect>

        {filtrosAtivos && (
          <button
            onClick={() => { setFiltroCidade("TODAS"); setFiltroCategoria("TODAS"); setFiltroStatus("TODOS"); }}
            className="shrink-0 rounded-lg border border-neutral-700 bg-neutral-900/70 px-2 py-1 text-[11px] font-semibold text-neutral-300 transition-colors hover:border-neutral-600 hover:text-white"
          >
            Limpar
          </button>
        )}
      </div>

      <div
        className={`mt-3.5 ${expandido ? "fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-neutral-950" : "relative h-[440px] overflow-hidden rounded-xl border bg-neutral-950"}`}
        style={expandido ? undefined : { borderColor: `${ACCENT}33`, boxShadow: `0 0 0 1px ${ACCENT}1A, 0 18px 40px -24px ${ACCENT}55` }}
      >
        <CentralLiveMap
          apiKey={apiKey}
          motoristas={motoristasLive}
          corridas={corridasAtivasMapa}
          passageiros={passageirosVazio}
          cercas={cercas}
          cercasClassificadas={cercasClassificadas}
          heatPoints={[]}
          camadas={camadas}
          selecionado={selecao}
          onSelect={setSelecao}
        />
        <button
          onClick={() => setExpandido((v) => !v)}
          title={expandido ? "Sair da tela cheia" : "Ver mapa em tela cheia"}
          className="absolute bottom-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950/95 text-neutral-300 backdrop-blur transition hover:border-[#0055FF] hover:text-white print:hidden"
        >
          {expandido ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
    </section>
  );
};

export default MapaOperacional;
