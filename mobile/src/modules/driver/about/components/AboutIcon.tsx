import React from 'react';
import Svg, { Path, Circle, Rect, Line, Polyline } from 'react-native-svg';

// Conjunto de ícones da tela Sobre. Em SVG (react-native-svg já é dependência
// direta e está no build nativo — ver `:react-native-svg:preBuild` no log do
// EAS) em vez das composições de <View> usadas no DriverMenu: aqui são ~20
// ícones, e formas com curvas/diagonais (nuvem, escudo, marcas das redes) não
// saem legíveis empilhando retângulos.
//
// As chaves batem com o campo `icone` gravado em company_profile pelo Painel
// Master — ícone desconhecido cai num marcador neutro em vez de sumir, para o
// item ainda aparecer se alguém cadastrar uma chave nova no painel.

export type AboutIconName =
  // Tecnologia
  | 'realtime' | 'location' | 'network' | 'payment' | 'shield' | 'insights'
  // Segurança
  | 'monitor' | 'operations' | 'documents' | 'sos' | 'privacy' | 'audit'
  // Contato
  | 'phone' | 'whatsapp' | 'mail' | 'globe'
  // Redes sociais
  | 'INSTAGRAM' | 'FACEBOOK' | 'LINKEDIN' | 'YOUTUBE' | 'TIKTOK'
  // Diversos
  | 'certificate' | 'doc' | 'building' | 'info';

interface Props {
  name: string;
  color: string;
  size?: number;
}

export default function AboutIcon({ name, color, size = 20 }: Props) {
  const common = {
    stroke: color,
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  const body = () => {
    switch (name) {
      /* ─── Tecnologia ────────────────────────────────────────────────── */
      case 'realtime':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...common} />
            <Polyline points="12 7 12 12 15.5 14" {...common} />
          </>
        );
      case 'location':
        return (
          <>
            <Path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z" {...common} />
            <Circle cx={12} cy={10} r={2.6} {...common} />
          </>
        );
      case 'network':
        return (
          <>
            <Circle cx={12} cy={5} r={2.4} {...common} />
            <Circle cx={5} cy={18} r={2.4} {...common} />
            <Circle cx={19} cy={18} r={2.4} {...common} />
            <Path d="M12 7.4v4.2M10.6 13.4 6.6 16M13.4 13.4l4 2.6" {...common} />
          </>
        );
      case 'payment':
        return (
          <>
            <Rect x={2.5} y={5.5} width={19} height={13} rx={2.5} {...common} />
            <Line x1={2.5} y1={10} x2={21.5} y2={10} {...common} />
            <Line x1={6} y1={14.5} x2={10} y2={14.5} {...common} />
          </>
        );
      case 'shield':
        return (
          <>
            <Path d="M12 2.8 4.8 6v6c0 4.4 3 8.2 7.2 9.2 4.2-1 7.2-4.8 7.2-9.2V6z" {...common} />
            <Polyline points="9 12 11.2 14.2 15.2 10.2" {...common} />
          </>
        );
      case 'insights':
        return (
          <>
            <Line x1={4} y1={20} x2={20} y2={20} {...common} />
            <Rect x={5.5} y={12} width={3.2} height={5.5} rx={1} {...common} />
            <Rect x={10.4} y={8} width={3.2} height={9.5} rx={1} {...common} />
            <Rect x={15.3} y={4.5} width={3.2} height={13} rx={1} {...common} />
          </>
        );

      /* ─── Segurança ─────────────────────────────────────────────────── */
      case 'monitor':
        return (
          <>
            <Rect x={2.5} y={4} width={19} height={13} rx={2} {...common} />
            <Polyline points="6 11.5 9 11.5 10.8 8.6 13.2 14 15 11.5 18 11.5" {...common} />
            <Line x1={9} y1={20.5} x2={15} y2={20.5} {...common} />
          </>
        );
      case 'operations':
        return (
          <>
            <Circle cx={12} cy={12} r={3} {...common} />
            <Path d="M12 2.8v3.4M12 17.8v3.4M4.5 12H7.9M16.1 12h3.4M6.7 6.7l2.4 2.4M14.9 14.9l2.4 2.4M17.3 6.7l-2.4 2.4M9.1 14.9l-2.4 2.4" {...common} />
          </>
        );
      case 'documents':
        return (
          <>
            <Path d="M14 2.8H7a2 2 0 0 0-2 2v14.4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.8z" {...common} />
            <Polyline points="14 2.8 14 7.8 19 7.8" {...common} />
            <Line x1={8.5} y1={13} x2={15.5} y2={13} {...common} />
            <Line x1={8.5} y1={16.5} x2={13} y2={16.5} {...common} />
          </>
        );
      case 'sos':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...common} />
            <Line x1={12} y1={7.5} x2={12} y2={13} {...common} />
            <Circle cx={12} cy={16.3} r={0.9} fill={color} stroke={color} />
          </>
        );
      case 'privacy':
        return (
          <>
            <Rect x={4.5} y={10.5} width={15} height={10} rx={2.2} {...common} />
            <Path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9" {...common} />
            <Circle cx={12} cy={15.5} r={1.4} {...common} />
          </>
        );
      case 'audit':
        return (
          <>
            <Circle cx={10.8} cy={10.8} r={6.3} {...common} />
            <Line x1={15.5} y1={15.5} x2={20.5} y2={20.5} {...common} />
            <Polyline points="8.2 10.8 10.1 12.7 13.4 9" {...common} />
          </>
        );

      /* ─── Contato ───────────────────────────────────────────────────── */
      case 'phone':
        return (
          <Path
            d="M6.2 3.5h3l1.5 4-2 1.4a12.5 12.5 0 0 0 5.9 5.9l1.4-2 4 1.5v3a1.9 1.9 0 0 1-2.1 1.9C10.6 18.7 5.3 13.4 4.3 5.6A1.9 1.9 0 0 1 6.2 3.5z"
            {...common}
          />
        );
      case 'whatsapp':
        return (
          <>
            <Path d="M3.8 20.2 5.1 16a8.2 8.2 0 1 1 3.1 3z" {...common} />
            <Path d="M9 9.2c.3 2.6 2.6 4.9 5.2 5.2.6.1 1.2-.3 1.3-.9l.1-.7-2-.9-.8.9a6.4 6.4 0 0 1-2.2-2.2l.9-.8-.9-2-.7.1c-.6.1-1 .7-.9 1.3z" fill={color} stroke="none" />
          </>
        );
      case 'mail':
        return (
          <>
            <Rect x={2.5} y={5} width={19} height={14} rx={2.2} {...common} />
            <Polyline points="3.5 7 12 13 20.5 7" {...common} />
          </>
        );
      case 'globe':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...common} />
            <Line x1={3} y1={12} x2={21} y2={12} {...common} />
            <Path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z" {...common} />
          </>
        );

      /* ─── Redes sociais ─────────────────────────────────────────────── */
      case 'INSTAGRAM':
        return (
          <>
            <Rect x={3.2} y={3.2} width={17.6} height={17.6} rx={5} {...common} />
            <Circle cx={12} cy={12} r={4} {...common} />
            <Circle cx={17} cy={7} r={1} fill={color} stroke={color} />
          </>
        );
      case 'FACEBOOK':
        return (
          <Path
            d="M13.6 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5H16.8V3.6A21 21 0 0 0 14.4 3.5c-2.4 0-4 1.45-4 4.12V9.9H7.7V13h2.7v8z"
            fill={color}
            stroke="none"
          />
        );
      case 'LINKEDIN':
        return (
          <>
            <Rect x={3.2} y={3.2} width={17.6} height={17.6} rx={3.2} {...common} />
            <Line x1={7.6} y1={10.5} x2={7.6} y2={16.6} {...common} />
            <Circle cx={7.6} cy={7.6} r={1} fill={color} stroke={color} />
            <Path d="M11.4 16.6v-6.1M11.4 12.9c0-1.4 1-2.4 2.4-2.4s2.4 1 2.4 2.4v3.7" {...common} />
          </>
        );
      case 'YOUTUBE':
        return (
          <>
            <Rect x={2.5} y={5.5} width={19} height={13} rx={4} {...common} />
            <Path d="M10.4 9.6v4.8L14.6 12z" fill={color} stroke="none" />
          </>
        );
      case 'TIKTOK':
        return (
          <Path
            d="M14.2 3.2v9.9a2.9 2.9 0 1 1-2.4-2.85V7.7a5.9 5.9 0 1 0 5.4 5.88V9.05a6.6 6.6 0 0 0 3.3.9V6.9a3.7 3.7 0 0 1-3.3-3.7z"
            {...common}
          />
        );

      /* ─── Diversos ──────────────────────────────────────────────────── */
      case 'certificate':
        return (
          <>
            <Circle cx={12} cy={9.5} r={5.4} {...common} />
            <Polyline points="9.6 9.5 11.3 11.2 14.4 8" {...common} />
            <Path d="M8.6 14.4 7.4 21l4.6-2.3 4.6 2.3-1.2-6.6" {...common} />
          </>
        );
      case 'doc':
        return (
          <>
            <Path d="M13.6 2.8H7.4a2 2 0 0 0-2 2v14.4a2 2 0 0 0 2 2h9.2a2 2 0 0 0 2-2V7.9z" {...common} />
            <Polyline points="13.6 2.8 13.6 7.9 18.6 7.9" {...common} />
          </>
        );
      case 'building':
        return (
          <>
            <Rect x={4.5} y={3.5} width={15} height={17} rx={2} {...common} />
            <Line x1={8.5} y1={7.5} x2={10} y2={7.5} {...common} />
            <Line x1={14} y1={7.5} x2={15.5} y2={7.5} {...common} />
            <Line x1={8.5} y1={11.5} x2={10} y2={11.5} {...common} />
            <Line x1={14} y1={11.5} x2={15.5} y2={11.5} {...common} />
            <Path d="M10 20.5v-4h4v4" {...common} />
          </>
        );
      default:
        // Chave desconhecida (cadastrada no painel depois deste build):
        // marcador neutro, para o item não desaparecer da lista.
        return (
          <>
            <Circle cx={12} cy={12} r={8.5} {...common} />
            <Line x1={12} y1={11} x2={12} y2={16} {...common} />
            <Circle cx={12} cy={8.2} r={0.9} fill={color} stroke={color} />
          </>
        );
    }
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body()}
    </Svg>
  );
}
