export interface RideCardService {
  id: string;
  nome: string;
  icone: string;
}

export interface RideCardData {
  id: string;
  status: string;
  passageiroNome: string;
  ratingMotorista: number | null;
  origemEndereco: string;
  destinoEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoLat: number | null;
  destinoLng: number | null;
  km: string;
  duracaoTexto: string;
  horaTexto: string;
  dataReferencia: string | null;
  categoriaNome: string | null;
  servicos: RideCardService[];
  valorTotal: number;
  comissaoPlataforma: number;
  valorMotorista: number;
  pagamentoMetodo: string | null;
  iniciadoAt: string | null;
  finalizadoAt: string | null;
  canceladoAt: string | null;
  cancelamentoDescricao: string | null;
  comentarioPassageiro: string | null;
}

// A lista (GET /corridas/minhas) já vem enriquecida com tudo que o card
// expandido precisa (ver enrichComPassageiroECategoria em corridas.service.ts)
// — zero round-trip extra pra abrir um card, diferente da versão antiga que
// navegava pra uma tela de detalhe separada.
export function mapCorridaToCard(raw: any): RideCardData {
  const dataReferencia: string | null = raw.finalizadoAt ?? raw.canceladoAt ?? raw.createdAt ?? null;
  return {
    id: raw.id,
    status: raw.status,
    passageiroNome: raw.passageiroNome ?? 'Passageiro',
    ratingMotorista: raw.ratingMotorista != null ? Number(raw.ratingMotorista) : null,
    origemEndereco: raw.origemEndereco,
    destinoEndereco: raw.destinoEndereco,
    origemLat: raw.origemLat != null ? Number(raw.origemLat) : null,
    origemLng: raw.origemLng != null ? Number(raw.origemLng) : null,
    destinoLat: raw.destinoLat != null ? Number(raw.destinoLat) : null,
    destinoLng: raw.destinoLng != null ? Number(raw.destinoLng) : null,
    km: raw.distanciaKm != null ? `${Number(raw.distanciaKm).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km` : '—',
    duracaoTexto: raw.duracaoMinutos != null ? `${raw.duracaoMinutos} min` : '—',
    horaTexto: dataReferencia ? new Date(dataReferencia).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—',
    dataReferencia,
    categoriaNome: raw.categoriaNome ?? null,
    servicos: Array.isArray(raw.servicos) ? raw.servicos : [],
    valorTotal: Number(raw.valorTotal ?? 0),
    comissaoPlataforma: Number(raw.comissaoPlataforma ?? 0),
    valorMotorista: Number(raw.valorMotorista ?? 0),
    pagamentoMetodo: raw.pagamentoMetodo ?? null,
    iniciadoAt: raw.iniciadoAt ?? null,
    finalizadoAt: raw.finalizadoAt ?? null,
    canceladoAt: raw.canceladoAt ?? null,
    cancelamentoDescricao: raw.cancelamentoDescricao ?? null,
    comentarioPassageiro: raw.comentarioPassageiro ?? null,
  };
}
