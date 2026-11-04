import { RideOfferDto } from '../types/rideOffer.types';

// F4-11 — o card da oferta mostra a categoria pedida pelo passageiro (o
// backend já mandava `categoria.name`, mas a tela não exibia). Corrida sem
// categoria (legado/atribuição manual) chega com id vazio e o rótulo
// "Não especificada" do servidor: nesse caso não mostra nada.
export function rotuloCategoriaOferta(offer: Pick<RideOfferDto, 'categoria'>): string | null {
  const c = offer.categoria;
  if (!c || !c.id) return null;
  const nome = c.name?.trim();
  return nome ? nome : null;
}
