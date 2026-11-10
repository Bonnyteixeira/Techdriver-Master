import { EsperaEmbarqueDto } from './ride-accepted.dto';

// RideActiveScreen (app passageiro) — GET /corridas/:id/motorista. Espelha
// exatamente ride-accepted.dto.ts (Card 02 do motorista), na direção
// contrária: só os campos seguros de mostrar pro passageiro (nunca CNH,
// endereço, documentos — mesmo espírito de RideAcceptedPassengerDto do lado
// motorista, que também nunca expõe CPF/endereço do passageiro).
import type { EmbarquePassageiroDto } from '../embarque-pin';

export interface RidePassengerViewMotoristaDto {
  id: string;
  name: string;
  fotoUrl: string | null;
  rating: number;
  totalRides: number;
}

export interface RidePassengerViewVeiculoDto {
  id: string;
  marca: string;
  modelo: string;
  cor: string;
  placa: string;
  fotoUrl: string | null;
}

export interface RidePassengerViewCategoryDto {
  id: string;
  name: string;
  iconUrl: string | null;
}

export interface RidePassengerViewServiceDto {
  id: string;
  nome: string;
  icone: string;
  valorAdicional: number;
}

export interface RidePassengerViewParadaDto {
  endereco: string;
  lat: number | null;
  lng: number | null;
  chegadaAt: string | null;
  concluidaAt: string | null;
}

export interface RidePassengerViewFinancialsDto {
  tarifaBase: number;
  servicosPersonalizados: number;
  taxasAdicionais: number;
  total: number;
}

export interface RidePassengerViewDto {
  // RN-058 — contador e taxa de espera visíveis ao passageiro.
  espera: EsperaEmbarqueDto;
  // RN-061 — telefone real fora do DTO; ligação só por número mascarado.
  ligacaoMascaradaDisponivel: boolean;
  corridaId: string;
  tenantId: string;
  status: string;
  aceitoAt: string | null;
  arrivedAt: string | null;
  waitingStartedAt: string | null;
  destinoReadyAt: string | null;
  motorista: RidePassengerViewMotoristaDto;
  veiculo: RidePassengerViewVeiculoDto | null;
  categoria: RidePassengerViewCategoryDto;
  servicos: RidePassengerViewServiceDto[];
  origemEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoEndereco: string;
  destinoLat: number | null;
  destinoLng: number | null;
  paradas: RidePassengerViewParadaDto[];
  financeiro: RidePassengerViewFinancialsDto;
  // P0-20 / RN-060 — PIN/código de embarque: só o passageiro vê, até embarcar.
  embarque: EmbarquePassageiroDto;
}
