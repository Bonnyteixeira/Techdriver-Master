import React, { useEffect, useMemo, useState } from "react";
import { Maximize2, Minimize2, Radio } from "lucide-react";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../services/passageiros.service";
import { listarVeiculos, Veiculo } from "../../../services/veiculos.service";
import { listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { cercasGeograficasService, CercaGeografica } from "../../../services/cercas-geograficas.service";
import { listarPosicoesMotoristas, DriverPosition } from "../../../services/tracking.service";
import { settingsService } from "../../../services/settings.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useCorridasRealtime } from "../../../hooks/useCorridasRealtime";
import CentralLiveMap from "../components/CentralLiveMap";
import CamadasPainel from "../components/CamadasPainel";
import DetalhePainel from "../components/DetalhePainel";
import ResumoOperacional from "../components/ResumoOperacional";
import {
  CAMADAS_INICIAL, CamadasState, FILTROS_INICIAL, MapCorrida, MapMotorista, MapPassageiro,
  SelecaoMapa, StatusPassageiroLive, CategoriaCerca,
} from "../components/types";

const ATIVAS: CorridaStatus[] = ["SOLICITADA", "AGUARDANDO_PAGAMENTO", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const ATIVAS_COM_MOTORISTA: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

const CORRIDA_STATUS_PARA_CAMADA: Partial<Record<CorridaStatus, keyof CamadasState["corridas"]>> = {
  SOLICITADA: "solicitadas",
  AGUARDANDO_PAGAMENTO: "solicitadas",
  BUSCANDO_MOTORISTA: "solicitadas",
  MOTORISTA_ACEITO: "aceitas",
  MOTORISTA_A_CAMINHO: "aCaminho",
  MOTORISTA_CHEGOU: "noLocal",
  EM_ANDAMENTO: "emViagem",
  FINALIZADA: "finalizadas",
};

function classificarCerca(cerca: CercaGeografica): CategoriaCerca {
  if (cerca.tipoCobertura === "CIDADE_INTEIRA") return "TODA_CIDADE";
  if (!cerca.regras.permitirInicioCorrida || !cerca.regras.permitirFinalizacaoCorrida) return "AREA_RESTRITA";
  if (!cerca.categoriasTodas) return "AREA_PRIORITARIA";
  return "BAIRROS";
}

const CATEGORIA_CAMADA_KEY: Record<CategoriaCerca, keyof CamadasState["cercas"]> = {
  TODA_CIDADE: "todaCidade",
  BAIRROS: "bairros",
  AREA_RESTRITA: "areasRestritas",
  AREA_PRIORITARIA: "areasPrioritarias",
  AREA_PROMOCIONAL: "areasPromocionais",
};

const CentralOperacionalLive: React.FC = () => {
  const rede = useRedeVisao();

  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  // Instante em que `corridas` chegou do backend — referência de "agora" dos
  // hotspots (idade da corrida), em vez de ler o relógio dentro do useMemo.
  const [corridasEm, setCorridasEm] = useState(() => Date.now());
  const [cercas, setCercas] = useState<CercaGeografica[]>([]);
  const [posicoes, setPosicoes] = useState<DriverPosition[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const [camadas, setCamadas] = useState<CamadasState>(CAMADAS_INICIAL);
  const [filtros, setFiltros] = useState(FILTROS_INICIAL);
  const [painelColapsado, setPainelColapsado] = useState(false);
  const [selecao, setSelecao] = useState<SelecaoMapa>(null);
  const [mapaExpandido, setMapaExpandido] = useState(false);

  useEffect(() => {
    if (!mapaExpandido) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") setMapaExpandido(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mapaExpandido]);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  // Gate adversarial Central Operacional Live (F-01): motoristas/veículos/
  // passageiros exigem MASTER_ADMIN/SUPER_ADMIN/TENANT_ADMIN/MANAGER — FRANCHISEE
  // fica de fora desses 3 (mas tem acesso a corridas/geofences/tracking). Um
  // único 403 aqui derrubava o Promise.all inteiro e nenhum painel carregava,
  // sem erro visível. Promise.allSettled degrada painel a painel: quem falhar
  // fica com a última lista conhecida (vazia no 1º load) e o resto da tela
  // funciona normalmente — nunca mais uma tela inteiramente em branco por
  // causa de UM papel sem acesso a UMA das 6 fontes de dado.
  const carregar = () => {
    Promise.allSettled([
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 300 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 300 }),
      cercasGeograficasService.list(rede.tenantId),
      listarPosicoesMotoristas(rede.tenantId),
    ]).then(([m, p, v, c, cer, pos]) => {
      if (m.status === "fulfilled") setMotoristas(m.value.data);
      if (p.status === "fulfilled") setPassageiros(p.value.data);
      if (v.status === "fulfilled") setVeiculos(v.value.data);
      if (c.status === "fulfilled") { setCorridas(c.value.data); setCorridasEm(Date.now()); }
      if (cer.status === "fulfilled") setCercas(cer.value);
      if (pos.status === "fulfilled") setPosicoes(pos.value);
    });
  };

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rede.tenantId]);

  // Item 04 — sem polling: reage a eventos reais de WebSocket em vez de
  // recarregar a cada 15s.
  useCorridasRealtime(carregar);

  const veiculoPorMotoristaId = useMemo(() => {
    const map = new Map<string, Veiculo>();
    veiculos.forEach((v) => { if (v.motoristaId) map.set(v.motoristaId, v); });
    return map;
  }, [veiculos]);
  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);
  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);
  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);

  const cidades = useMemo(
    () => Array.from(new Set(motoristas.map((m) => m.city).filter((c): c is string => !!c))).sort(),
    [motoristas]
  );

  const posicaoPorMotoristaId = useMemo(() => new Map(posicoes.map((p) => [p.driverId, p])), [posicoes]);
  const motoristaComCorridaAtiva = useMemo(
    () => new Set(corridas.filter((c) => ATIVAS_COM_MOTORISTA.includes(c.status) && c.motoristaId).map((c) => c.motoristaId as string)),
    [corridas]
  );

  /* ─── Motoristas ativos (status ATIVO) com posição real (backend/src/tracking) — só
   *  entram na lista quem já tem algum ping registrado (app mobile); sem GPS conhecido,
   *  não tem como colocar no mapa sem inventar posição. ─── */
  const todosMotoristasLive: MapMotorista[] = useMemo(() => {
    return motoristas.filter((m) => m.status === "ATIVO").flatMap((m): MapMotorista[] => {
      const pos = posicaoPorMotoristaId.get(m.id);
      if (!pos) return [];
      const veic = veiculoPorMotoristaId.get(m.id);
      const emCorrida = motoristaComCorridaAtiva.has(m.id);
      const online = pos.onlineSinceMinutes !== null;
      return [{
        id: m.id,
        nome: m.name,
        fotoUrl: m.profilePhotoUrl,
        telefone: m.phone,
        cidade: m.city,
        categoria: veic?.categoria ?? null,
        veiculoDescricao: veic ? `${veic.marca} ${veic.modelo} · ${veic.placa}` : null,
        statusOnline: online ? (emCorrida ? "EM_CORRIDA" : "ONLINE") : "OFFLINE",
        tempoOnlineMinutos: pos.onlineSinceMinutes ?? 0,
        posicao: { lat: pos.lat, lng: pos.lng },
      }];
    });
  }, [motoristas, veiculoPorMotoristaId, posicaoPorMotoristaId, motoristaComCorridaAtiva]);

  const motoristasMapa: MapMotorista[] = useMemo(() => {
    const c = camadas.motoristas;
    return todosMotoristasLive.filter((m) => {
      if (filtros.statusMotorista !== "TODOS" && m.statusOnline !== filtros.statusMotorista) return false;
      if (filtros.cidade !== "TODAS" && m.cidade !== filtros.cidade) return false;
      if (filtros.categoria !== "TODAS" && m.categoria !== filtros.categoria) return false;
      if (m.statusOnline === "OFFLINE") return c.offline;
      if (m.statusOnline === "ONLINE") return c.online && c.disponivel;
      return c.online && (c.ocupado || c.emCorrida);
    });
  }, [todosMotoristasLive, camadas.motoristas, filtros]);

  /* ─── Corridas ativas com coordenadas reais de origem ─── */
  const corridasAtivasComCoord = useMemo(
    () => corridas.filter((c) => ATIVAS.includes(c.status) && c.origemLat != null && c.origemLng != null),
    [corridas]
  );

  const corridasMapa: MapCorrida[] = useMemo(() => {
    return corridas
      .filter((c) => c.origemLat != null && c.origemLng != null && c.status !== "CANCELADA")
      .filter((c) => {
        const camadaKey = CORRIDA_STATUS_PARA_CAMADA[c.status];
        if (!camadaKey) return false;
        if (!camadas.corridas[camadaKey]) return false;
        if (filtros.statusCorrida !== "TODOS" && c.status !== filtros.statusCorrida) return false;
        if (filtros.cidade !== "TODAS" && !`${c.origemEndereco} ${c.destinoEndereco}`.toLowerCase().includes(filtros.cidade.toLowerCase())) return false;
        if (filtros.categoria !== "TODAS") {
          const veic = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
          if (!veic || veic.categoria !== filtros.categoria) return false;
        }
        return true;
      })
      .map((c) => ({
        id: c.id,
        status: c.status,
        passageiroNome: passageiroPorId.get(c.passageiroId)?.name ?? "Passageiro",
        motoristaNome: c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? null : null,
        origemEndereco: c.origemEndereco,
        destinoEndereco: c.destinoEndereco,
        distanciaKm: c.distanciaKm,
        duracaoMinutos: c.duracaoMinutos,
        posicao: { lat: c.origemLat as number, lng: c.origemLng as number },
      }));
  }, [corridas, camadas.corridas, filtros, veiculoPorId, passageiroPorId, motoristaPorId]);

  /* ─── Passageiros em corrida ativa (derivado das corridas — sem GPS próprio) ─── */
  const passageirosMapa: MapPassageiro[] = useMemo(() => {
    return corridasAtivasComCoord
      .map((c) => {
        const statusLive: StatusPassageiroLive =
          c.status === "EM_ANDAMENTO" ? "EM_CORRIDA" : c.status === "MOTORISTA_CHEGOU" ? "EMBARCADO" : "AGUARDANDO";
        const p = passageiroPorId.get(c.passageiroId);
        return {
          id: c.passageiroId,
          nome: p?.name ?? "Passageiro",
          telefone: p?.phone,
          cidade: p?.city,
          statusLive,
          posicao: { lat: c.origemLat as number, lng: c.origemLng as number },
        };
      })
      .filter((p) => {
        const c = camadas.passageiros;
        if (p.statusLive === "AGUARDANDO" && !c.aguardando) return false;
        if (p.statusLive === "EMBARCADO" && !c.embarcados) return false;
        if (p.statusLive === "EM_CORRIDA" && !c.emCorrida) return false;
        if (filtros.cidade !== "TODAS" && p.cidade !== filtros.cidade) return false;
        return true;
      });
  }, [corridasAtivasComCoord, passageiroPorId, camadas.passageiros, filtros.cidade]);

  /* ─── Cercas: visibilidade por categoria classificada heuristicamente ─── */
  const cercasClassificadas = useMemo(() => {
    const map = new Map<string, boolean>();
    cercas.forEach((cerca) => {
      if (cerca.status !== "Ativa") { map.set(cerca.id, false); return; }
      const categoria = classificarCerca(cerca);
      map.set(cerca.id, camadas.cercas[CATEGORIA_CAMADA_KEY[categoria]]);
    });
    return map;
  }, [cercas, camadas.cercas]);

  /* ─── Hotspots: densidade de corridas por recência (Alta ≤30min · Média ≤6h · Baixa ≤24h) ─── */
  const heatPoints = useMemo(() => {
    const now = corridasEm;
    const pontos: { lat: number; lng: number; weight: number }[] = [];
    corridas.forEach((c) => {
      if (c.origemLat == null || c.origemLng == null) return;
      const idadeMin = (now - new Date(c.createdAt).getTime()) / 60000;
      if (idadeMin <= 30 && camadas.hotspots.alta) pontos.push({ lat: c.origemLat, lng: c.origemLng, weight: 3 });
      else if (idadeMin <= 360 && camadas.hotspots.media) pontos.push({ lat: c.origemLat, lng: c.origemLng, weight: 2 });
      else if (idadeMin <= 1440 && camadas.hotspots.baixa) pontos.push({ lat: c.origemLat, lng: c.origemLng, weight: 1 });
    });
    return pontos;
  }, [corridas, corridasEm, camadas.hotspots]);

  /* ─── Resumo operacional (KPIs globais — independentes dos filtros de exibição) ─── */
  const resumo = useMemo(() => {
    const online = todosMotoristasLive.filter((m) => m.statusOnline === "ONLINE").length;
    const ocupados = todosMotoristasLive.filter((m) => m.statusOnline === "EM_CORRIDA").length;
    const totalConectados = online + ocupados;
    const hojeInicio = new Date(); hojeInicio.setHours(0, 0, 0, 0);
    const corridasHoje = corridas.filter((c) => new Date(c.createdAt) >= hojeInicio).length;
    const corridasAtivas = corridas.filter((c) => ATIVAS.includes(c.status)).length;
    const passageirosAtivos = new Set(corridasAtivasComCoord.map((c) => c.passageiroId)).size;
    return {
      motoristasOnline: totalConectados,
      motoristasDisponiveis: online,
      motoristasOcupados: ocupados,
      corridasAtivas,
      corridasHoje,
      passageirosAtivos,
      taxaOcupacao: totalConectados > 0 ? (ocupados / totalConectados) * 100 : 0,
    };
  }, [todosMotoristasLive, corridas, corridasAtivasComCoord]);

  return (
    <div className="space-y-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Central Operacional Live</h1>
          <p className="text-sm text-neutral-400">Centro de comando operacional em tempo real da rede TechDriver.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-800/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
          <Radio size={13} className="animate-pulse" /> Ao vivo · WebSocket
        </span>
      </div>

      <RedeVisaoBar />

      <div
        className={
          mapaExpandido
            ? "fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-neutral-950"
            : "relative h-[80vh] min-h-[560px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950"
        }
      >
        <CentralLiveMap
          apiKey={apiKey}
          motoristas={motoristasMapa}
          corridas={corridasMapa}
          passageiros={passageirosMapa}
          cercas={cercas}
          cercasClassificadas={cercasClassificadas}
          heatPoints={heatPoints}
          camadas={camadas}
          selecionado={selecao}
          onSelect={setSelecao}
        />
        <DetalhePainel selecao={selecao} onClose={() => setSelecao(null)} />
        <button
          onClick={() => setMapaExpandido((v) => !v)}
          title={mapaExpandido ? "Sair da tela cheia" : "Ver mapa em tela cheia"}
          className="absolute bottom-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950/95 text-neutral-300 backdrop-blur transition hover:border-[#0055FF] hover:text-white"
        >
          {mapaExpandido ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>

      <CamadasPainel
        camadas={camadas}
        setCamadas={setCamadas}
        filtros={filtros}
        setFiltros={setFiltros}
        cidades={cidades}
        colapsado={painelColapsado}
        onToggleColapsado={() => setPainelColapsado((v) => !v)}
      />

      <ResumoOperacional {...resumo} />
    </div>
  );
};

export default CentralOperacionalLive;
