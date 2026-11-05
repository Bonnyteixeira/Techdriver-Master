import { CorridaStatus } from "../../../services/corridas.service";
import { VeiculoCategoria } from "../../../services/veiculos.service";

export type StatusOnlineMotorista = "ONLINE" | "OFFLINE" | "EM_CORRIDA";
export type StatusPassageiroLive = "AGUARDANDO" | "EMBARCADO" | "EM_CORRIDA" | "INATIVO";
export type CategoriaCerca = "TODA_CIDADE" | "BAIRROS" | "AREA_RESTRITA" | "AREA_PRIORITARIA" | "AREA_PROMOCIONAL";
export type NivelHotspot = "ALTA" | "MEDIA" | "BAIXA";

export interface MapMotorista {
  id: string;
  nome: string;
  fotoUrl?: string | null;
  telefone?: string | null;
  cidade?: string | null;
  categoria: VeiculoCategoria | null;
  veiculoDescricao: string | null;
  statusOnline: StatusOnlineMotorista;
  tempoOnlineMinutos: number;
  posicao: { lat: number; lng: number };
}

export interface MapCorrida {
  id: string;
  status: CorridaStatus;
  passageiroNome: string;
  motoristaNome: string | null;
  origemEndereco: string;
  destinoEndereco: string;
  distanciaKm: number | null;
  duracaoMinutos: number | null;
  posicao: { lat: number; lng: number };
}

export interface MapPassageiro {
  id: string;
  nome: string;
  telefone?: string | null;
  cidade?: string | null;
  statusLive: StatusPassageiroLive;
  posicao: { lat: number; lng: number };
}

export interface CamadasState {
  motoristas: {
    visivel: boolean;
    online: boolean;
    offline: boolean;
    disponivel: boolean;
    ocupado: boolean;
    emCorrida: boolean;
  };
  corridas: {
    visivel: boolean;
    solicitadas: boolean;
    aceitas: boolean;
    aCaminho: boolean;
    noLocal: boolean;
    emViagem: boolean;
    finalizadas: boolean;
  };
  passageiros: {
    visivel: boolean;
    aguardando: boolean;
    embarcados: boolean;
    emCorrida: boolean;
  };
  cercas: {
    visivel: boolean;
    todaCidade: boolean;
    bairros: boolean;
    areasRestritas: boolean;
    areasPrioritarias: boolean;
    areasPromocionais: boolean;
  };
  hotspots: {
    visivel: boolean;
    alta: boolean;
    media: boolean;
    baixa: boolean;
  };
}

export const CAMADAS_INICIAL: CamadasState = {
  motoristas: { visivel: true, online: true, offline: true, disponivel: true, ocupado: true, emCorrida: true },
  corridas: { visivel: true, solicitadas: true, aceitas: true, aCaminho: true, noLocal: true, emViagem: true, finalizadas: false },
  passageiros: { visivel: true, aguardando: true, embarcados: true, emCorrida: true },
  cercas: { visivel: false, todaCidade: true, bairros: true, areasRestritas: true, areasPrioritarias: true, areasPromocionais: true },
  hotspots: { visivel: false, alta: true, media: true, baixa: true },
};

export interface FiltrosOperacionais {
  categoria: VeiculoCategoria | "TODAS";
  statusMotorista: StatusOnlineMotorista | "TODOS";
  statusCorrida: CorridaStatus | "TODOS";
  cidade: string;
}

export const FILTROS_INICIAL: FiltrosOperacionais = {
  categoria: "TODAS",
  statusMotorista: "TODOS",
  statusCorrida: "TODOS",
  cidade: "TODAS",
};

export type SelecaoMapa =
  | { tipo: "motorista"; dado: MapMotorista }
  | { tipo: "corrida"; dado: MapCorrida }
  | { tipo: "passageiro"; dado: MapPassageiro }
  | null;

export const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

export const STATUS_CORRIDA_LABEL: Record<CorridaStatus, string> = {
  SOLICITADA: "Solicitada",
  AGUARDANDO_PAGAMENTO: "Solicitada",
  BUSCANDO_MOTORISTA: "Solicitada",
  MOTORISTA_ACEITO: "Aceita",
  MOTORISTA_A_CAMINHO: "Motorista a Caminho",
  MOTORISTA_CHEGOU: "Motorista no Local",
  EM_ANDAMENTO: "Em Viagem",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
};

export const STATUS_CORRIDA_COR: Record<CorridaStatus, string> = {
  SOLICITADA: "#F59E0B",
  AGUARDANDO_PAGAMENTO: "#F59E0B",
  BUSCANDO_MOTORISTA: "#F59E0B",
  MOTORISTA_ACEITO: "#38BDF8",
  MOTORISTA_A_CAMINHO: "#38BDF8",
  MOTORISTA_CHEGOU: "#A855F7",
  EM_ANDAMENTO: "#0055FF",
  FINALIZADA: "#22C55E",
  CANCELADA: "#EF4444",
};

export const STATUS_MOTORISTA_LABEL: Record<StatusOnlineMotorista, string> = {
  ONLINE: "Disponível",
  OFFLINE: "Offline",
  EM_CORRIDA: "Ocupado",
};

export const STATUS_MOTORISTA_COR: Record<StatusOnlineMotorista, string> = {
  ONLINE: "#22C55E",
  OFFLINE: "#6B7280",
  EM_CORRIDA: "#F59E0B",
};

export const STATUS_PASSAGEIRO_LABEL: Record<StatusPassageiroLive, string> = {
  AGUARDANDO: "Aguardando Motorista",
  EMBARCADO: "Embarcado",
  EM_CORRIDA: "Em Corrida",
  INATIVO: "Inativo",
};

export const NIVEL_HOTSPOT_COR: Record<NivelHotspot, string> = {
  ALTA: "#EF4444",
  MEDIA: "#F59E0B",
  BAIXA: "#22C55E",
};
