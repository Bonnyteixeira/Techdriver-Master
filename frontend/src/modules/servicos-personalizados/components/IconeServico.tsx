import React from "react";
import {
  Accessibility, Baby, BatteryCharging, Bike, Briefcase, Crown, Gift, Languages, Luggage, MapPin, PawPrint,
  ShoppingBasket, ShoppingCart, Snowflake, Sparkles, Wifi, type LucideIcon,
} from "lucide-react";

// Mesmos nomes do ServiceIcon do app (mobile/src/shared/components) — o ícone
// escolhido no painel é o que o passageiro e o motorista veem.
const ICONES: Record<string, LucideIcon> = {
  Wifi, PawPrint, Snowflake, BatteryCharging, Luggage, Baby, ShoppingCart, ShoppingBasket, Accessibility,
  Languages, Briefcase, Crown, Bike, MapPin, Sparkles, Gift,
};

export const IconeServico: React.FC<{ nome: string; size?: number }> = ({ nome, size = 20 }) => {
  const Icone = ICONES[nome] ?? Gift;
  return <Icone size={size} />;
};

export default IconeServico;
