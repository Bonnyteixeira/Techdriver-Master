import React from 'react';
import {
  PawPrint, Wifi, Snowflake, BatteryCharging, Luggage, ShoppingCart, ShoppingBasket,
  MapPin, Baby, Crown, Languages, Briefcase, Bike, Accessibility, Sparkles, Gift,
  LucideIcon,
} from 'lucide-react-native';

// Mesmo catálogo (nome ↔ ícone) do Painel Master
// (frontend/src/modules/servicos-personalizados/components/shared.tsx,
// ICONES_SERVICO/ICON_MAP) — a franquia escolhe o ícone de cada Serviço
// Personalizado por lá, e o motorista precisa ver o MESMO ícone real no app,
// nunca um placeholder de letra. `icone ?? Gift` casa com o fallback do
// Painel Master pra nome desconhecido/vazio.
const ICON_MAP: Record<string, LucideIcon> = {
  PawPrint, Wifi, Snowflake, BatteryCharging, Luggage, ShoppingCart, ShoppingBasket,
  MapPin, Baby, Crown, Languages, Briefcase, Bike, Accessibility, Sparkles, Gift,
};

export function resolveServiceIcon(name: string | null | undefined): LucideIcon {
  return (name && ICON_MAP[name]) || Gift;
}

export default function ServiceIcon({
  name, size = 18, color,
}: {
  name: string | null | undefined;
  size?: number;
  color: string;
}) {
  const Icon = resolveServiceIcon(name);
  return <Icon size={size} color={color} />;
}
