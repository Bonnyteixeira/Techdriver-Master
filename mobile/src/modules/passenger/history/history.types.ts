export interface RideCardService {
  id: string;
  nome: string;
  icone: string;
}

// Item da lista do Histórico do Passageiro — vem enriquecido pelo backend
// (GET /corridas/minhas, ver enrichComMotoristaECategoria em
// corridas.service.ts): motoristaNome/categoriaNome/servicos resolvidos em
// lote, e avaliadoPeloPassageiro pra Tela de Detalhe saber se deve mostrar
// "Avaliar viagem" sem uma chamada extra por item.
export interface RideCardData {
  id: string;
  status: string;
  motoristaNome: string | null;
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
  categoriaId: string | null;
  categoriaNome: string | null;
  servicos: RideCardService[];
  valorTotal: number;
  pagamentoMetodo: string | null;
  cupomCodigo: string | null;
  motoristaId: string | null;
  avaliadoPeloPassageiro: boolean;
  cancelamentoDescricao: string | null;
}

export function mapCorridaToCard(raw: any): RideCardData {
  const dataReferencia: string | null = raw.finalizadoAt ?? raw.canceladoAt ?? raw.createdAt ?? null;
  return {
    id: raw.id,
    status: raw.status,
    motoristaNome: raw.motoristaNome ?? null,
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
    categoriaId: raw.categoriaId ?? null,
    categoriaNome: raw.categoriaNome ?? null,
    servicos: Array.isArray(raw.servicos) ? raw.servicos : [],
    valorTotal: Number(raw.valorTotal ?? 0),
    pagamentoMetodo: raw.pagamentoMetodo ?? null,
    cupomCodigo: raw.cupomCodigo ?? null,
    motoristaId: raw.motoristaId ?? null,
    avaliadoPeloPassageiro: !!raw.avaliadoPeloPassageiro,
    cancelamentoDescricao: raw.cancelamentoDescricao ?? null,
  };
}
