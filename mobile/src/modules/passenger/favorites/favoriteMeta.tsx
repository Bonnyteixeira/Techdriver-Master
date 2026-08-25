import { Home, Building2, Users, PartyPopper, ShoppingCart, HeartPulse, MapPin, LucideIcon } from 'lucide-react-native';
import { FavoritePlaceTipo, FavoriteCategoria } from './favorites.types';

// Ícone + rótulo por tipo/categoria — única fonte usada por
// FavoritesScreen/FavoriteDetailScreen/AddFavoriteSheet, nunca duplicado.
// CASA/TRABALHO têm ícone fixo (são a própria categoria); OUTRO usa o
// ícone da categoria escolhida (LucideIcon, não emoji — mesmo padrão de
// ServiceIcon usado no resto do app).
export const CATEGORIA_LABEL: Record<FavoriteCategoria, string> = {
  FAMILIA: 'Família', LAZER: 'Lazer', COMPRAS: 'Compras', SAUDE: 'Saúde', OUTROS: 'Outros',
};

export const CATEGORIA_ICON: Record<FavoriteCategoria, LucideIcon> = {
  FAMILIA: Users, LAZER: PartyPopper, COMPRAS: ShoppingCart, SAUDE: HeartPulse, OUTROS: MapPin,
};

export function favoriteIcon(tipo: FavoritePlaceTipo, categoria: FavoriteCategoria | null): LucideIcon {
  if (tipo === 'CASA') return Home;
  if (tipo === 'TRABALHO') return Building2;
  return categoria ? CATEGORIA_ICON[categoria] : MapPin;
}

export function favoriteCategoriaLabel(tipo: FavoritePlaceTipo, categoria: FavoriteCategoria | null): string {
  if (tipo === 'CASA') return 'Casa';
  if (tipo === 'TRABALHO') return 'Trabalho';
  return categoria ? CATEGORIA_LABEL[categoria] : 'Outros';
}
