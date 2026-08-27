import {
  HeartPulse, Plane, Bus, GraduationCap, ShoppingBag, Trophy, Trees, Camera, MapPinned, LucideIcon,
} from 'lucide-react-native';

export const TIPO_PONTO_LABEL: Record<string, string> = {
  HOSPITAL: 'Hospital',
  AEROPORTO: 'Aeroporto',
  RODOVIARIA: 'Rodoviária',
  UNIVERSIDADE: 'Universidade',
  SHOPPING: 'Shopping',
  ESTADIO: 'Estádio',
  PARQUE: 'Parque',
  PONTO_TURISTICO: 'Ponto Turístico',
};

const TIPO_PONTO_ICON: Record<string, LucideIcon> = {
  HOSPITAL: HeartPulse,
  AEROPORTO: Plane,
  RODOVIARIA: Bus,
  UNIVERSIDADE: GraduationCap,
  SHOPPING: ShoppingBag,
  ESTADIO: Trophy,
  PARQUE: Trees,
  PONTO_TURISTICO: Camera,
};

export function iconeDoPonto(tipo: string): LucideIcon {
  return TIPO_PONTO_ICON[tipo] ?? MapPinned;
}
