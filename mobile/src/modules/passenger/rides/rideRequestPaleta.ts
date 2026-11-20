import { ThemeMode } from '@shared/theme/themes/types';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';

// Identidade visual da tela "Solicitar Corrida" — cópia fiel das referências
// em assets/themes/{dark,light,gold}/Tela-Solicitação-corrida-*.jpeg. Cada
// tema tem a SUA paleta (não dá para derivar só de ThemeColors: a referência
// Light usa um teal mais fechado no botão, a Gold usa gradiente dourado, a
// Dark usa ciano com brilho). Só cor/estilo — todo dado da tela vem do Painel.

export interface RideRequestPalette {
  fundo: string;
  mapStyle: any[];
  // botões redondos sobre o mapa (menu, perfil, centralizar)
  botaoMapaFundo: string;
  botaoMapaBorda: string;
  botaoMapaIcone: string;
  // balões "Minha localização" / destino
  balaoFundo: string;
  balaoBorda: string;
  balaoTitulo: string;
  balaoTexto: string;
  rota: string;
  pinOrigem: string;
  pinOrigemAnel: string;
  pinDestino: string;
  pinIconeOrigem: string;
  // logo
  logoTech: string;
  logoDriver: string;
  logoIcone: string;
  slogan: string | null;
  // painel inferior
  sheetFundo: string;
  sheetBorda: string;
  alca: string;
  titulo: string;
  texto: string;
  textoSec: string;
  cardFundo: string;
  cardBorda: string;
  cardSelFundo: string;
  cardSelBorda: string;
  brilho: string | null; // sombra colorida do card/botão selecionado
  preco: string;
  precoSel: string;
  destaque: string; // ícones e realces
  seloFundo: string;
  seloTexto: string;
  seloNoTopo: boolean; // Dark: selo em pílula embaixo; Light/Gold: rótulo no topo
  divisor: string;
  setaFundo: string;
  setaBorda: string;
  setaIcone: string;
  botaoGradiente: [string, string];
  botaoTexto: string;
  botaoSetaFundo: string;
  botaoSetaIcone: string;
  erro: string;
  aviso: string;
  statusBar: 'light' | 'dark';
}

// Mapa escuro com malha dourada discreta (referência Gold).
export const GOLD_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0B0B0B' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0B0B0B' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9C8A5E' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#2A2414' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1E1A12' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#14110B' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3A2F17' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#2A2414' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#7A6A45' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#070707' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#0F0E0A' }] },
];

// Mapa claro limpo (referência Light): base cinza-clara, sem POI.
export const LIGHT_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#F3F5F7' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6B7280' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#F3F5F7' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#DCEFD9' }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#E6EBF0' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#CFE3F5' }] },
];

const DARK: RideRequestPalette = {
  fundo: '#081120',
  mapStyle: DARK_MAP_STYLE,
  botaoMapaFundo: 'rgba(13,23,38,0.92)',
  botaoMapaBorda: '#2A3A52',
  botaoMapaIcone: '#E6EDF5',
  balaoFundo: 'rgba(14,24,40,0.94)',
  balaoBorda: '#2A3A52',
  balaoTitulo: '#FFFFFF',
  balaoTexto: '#B8C4D4',
  rota: '#22D3EE',
  pinOrigem: '#2F7BFF',
  pinOrigemAnel: '#FFFFFF',
  pinDestino: '#FF6A2B',
  pinIconeOrigem: '#2F7BFF',
  logoTech: '#22D3EE',
  logoDriver: '#E8FBFF',
  logoIcone: '#22D3EE',
  slogan: null,
  sheetFundo: '#0F1826',
  sheetBorda: '#223146',
  alca: '#3A4A60',
  titulo: '#FFFFFF',
  texto: '#FFFFFF',
  textoSec: '#9AA8BA',
  cardFundo: '#131E2E',
  cardBorda: '#223146',
  cardSelFundo: '#11202E',
  cardSelBorda: '#22D3EE',
  brilho: '#22D3EE',
  preco: '#FFFFFF',
  precoSel: '#FFFFFF',
  destaque: '#22D3EE',
  seloFundo: '#0E3B48',
  seloTexto: '#7FEAFB',
  seloNoTopo: false,
  divisor: '#25344A',
  setaFundo: '#0F1826',
  setaBorda: '#2A3A52',
  setaIcone: '#E6EDF5',
  botaoGradiente: ['#2BD9F0', '#16BCD6'],
  botaoTexto: '#062430',
  botaoSetaFundo: '#B9F4FC',
  botaoSetaIcone: '#0A3A47',
  erro: '#F87171',
  aviso: '#FBBF24',
  statusBar: 'light',
};

const LIGHT: RideRequestPalette = {
  fundo: '#F3F5F7',
  mapStyle: LIGHT_MAP_STYLE,
  botaoMapaFundo: '#FFFFFF',
  botaoMapaBorda: '#E5E7EB',
  botaoMapaIcone: '#374151',
  balaoFundo: '#FFFFFF',
  balaoBorda: '#E5E7EB',
  balaoTitulo: '#111827',
  balaoTexto: '#4B5563',
  rota: '#14A3A8',
  pinOrigem: '#2563EB',
  pinOrigemAnel: '#FFFFFF',
  pinDestino: '#F26B3A',
  pinIconeOrigem: '#14A3A8',
  logoTech: '#14A3A8',
  logoDriver: '#0F172A',
  logoIcone: '#14A3A8',
  slogan: null,
  sheetFundo: '#FFFFFF',
  sheetBorda: '#E5E7EB',
  alca: '#D1D5DB',
  titulo: '#111827',
  texto: '#111827',
  textoSec: '#6B7280',
  cardFundo: '#FFFFFF',
  cardBorda: '#E5E7EB',
  cardSelFundo: '#F0FAFA',
  cardSelBorda: '#14A3A8',
  brilho: null,
  preco: '#14A3A8',
  precoSel: '#14A3A8',
  destaque: '#14A3A8',
  seloFundo: 'transparent',
  seloTexto: '#14A3A8',
  seloNoTopo: true,
  divisor: '#E5E7EB',
  setaFundo: '#FFFFFF',
  setaBorda: '#E5E7EB',
  setaIcone: '#374151',
  botaoGradiente: ['#1AAFB4', '#0E8F96'],
  botaoTexto: '#FFFFFF',
  botaoSetaFundo: '#FFFFFF',
  botaoSetaIcone: '#14A3A8',
  erro: '#DC2626',
  aviso: '#D97706',
  statusBar: 'dark',
};

const GOLD: RideRequestPalette = {
  fundo: '#070707',
  mapStyle: GOLD_MAP_STYLE,
  botaoMapaFundo: 'rgba(10,10,10,0.92)',
  botaoMapaBorda: '#B8902F',
  botaoMapaIcone: '#E2B04A',
  balaoFundo: 'rgba(12,12,12,0.95)',
  balaoBorda: '#3A3020',
  balaoTitulo: '#FFFFFF',
  balaoTexto: '#C9C0AE',
  rota: '#F2C14E',
  pinOrigem: '#F2C14E',
  pinOrigemAnel: '#1A1408',
  pinDestino: '#F2C14E',
  pinIconeOrigem: '#F2C14E',
  logoTech: '#E8B84E',
  logoDriver: '#F4D58D',
  logoIcone: '#E8B84E',
  slogan: 'MOBILIDADE E CONFIANÇA',
  sheetFundo: '#0D0D0D',
  sheetBorda: '#5A4520',
  alca: '#E2B04A',
  titulo: '#FFFFFF',
  texto: '#F5F1E8',
  textoSec: '#A39B8A',
  cardFundo: '#141414',
  cardBorda: '#2A2416',
  cardSelFundo: '#17140D',
  cardSelBorda: '#F2C14E',
  brilho: '#F2C14E',
  preco: '#F2C14E',
  precoSel: '#F2C14E',
  destaque: '#F2C14E',
  seloFundo: 'transparent',
  seloTexto: '#F2C14E',
  seloNoTopo: true,
  divisor: '#2A2416',
  setaFundo: '#0D0D0D',
  setaBorda: '#3A3020',
  setaIcone: '#F5F1E8',
  botaoGradiente: ['#F4C95D', '#C9962F'],
  botaoTexto: '#1A1206',
  botaoSetaFundo: '#111111',
  botaoSetaIcone: '#F2C14E',
  erro: '#F87171',
  aviso: '#F2C14E',
  statusBar: 'light',
};

export function paletaSolicitacao(tema: ThemeMode): RideRequestPalette {
  if (tema === 'light') return LIGHT;
  if (tema === 'gold') return GOLD;
  return DARK;
}

/** Endereço formatado → título curto + linha de apoio, como nos balões da
 *  referência ("Shopping Iguatemi" / "Av. Pres. Juscelino, 2041"). */
export function dividirEndereco(endereco: string | null | undefined): { titulo: string; linha: string } {
  const txt = (endereco ?? '').trim();
  if (!txt) return { titulo: '', linha: '' };
  const i = txt.indexOf(',');
  if (i < 0) return { titulo: txt, linha: '' };
  const titulo = txt.slice(0, i).trim();
  const resto = txt.slice(i + 1).trim();
  // "Rua X, 123 - Bairro, Cidade" → mantém o número junto do logradouro.
  if (/^\d/.test(resto)) {
    const j = resto.indexOf(' - ');
    const numero = j >= 0 ? resto.slice(0, j) : resto.split(',')[0];
    const depois = j >= 0 ? resto.slice(j + 3) : resto.split(',').slice(1).join(',');
    return { titulo: `${titulo}, ${numero.trim()}`, linha: depois.trim() };
  }
  return { titulo, linha: resto };
}

/** Imagem da categoria cadastrada no Painel — a principal tem prioridade. */
export function imagemDaCategoria(c: { mainImageUrl?: string | null; imageUrl?: string | null; galleryImages?: string[] | null; iconUrl?: string | null }): string | null {
  return c.mainImageUrl || c.imageUrl || c.galleryImages?.[0] || c.iconUrl || null;
}
