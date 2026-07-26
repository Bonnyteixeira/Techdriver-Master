import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors } from '@shared/theme';

interface Props {
  /** 'top' (padrão, usado nas telas de corrida) ou 'bottom' (Home do motorista) */
  labelPosition?: 'top' | 'bottom';
  /** Quebra o nome da cidade em duas linhas — usado na Home do motorista */
  twoLineLabel?: boolean;
  /** Omite o rótulo padrão — usado quando a tela precisa de um rótulo com posição/estilo próprios (passado via children) */
  hideLabel?: boolean;
  children?: React.ReactNode;
}

/**
 * Grade de "ruas" simulada compartilhada pelas telas de Home e de corrida.
 * O padrão de ruas é idêntico em todas essas telas — só o rótulo da cidade
 * (quando não padrão) e o conteúdo sobreposto (pins, carro, rota) mudam por tela.
 */
export default function MapRoadGrid({ labelPosition = 'top', twoLineLabel = false, hideLabel = false, children }: Props) {
  const map = useThemedStyles(createMapRoadStyles);

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={map.base}>
        <View style={[map.road, { top: '18%', width: '180%', left: '-40%', transform: [{ rotate: '-14deg' }] }]} />
        <View style={[map.roadWide, { top: '35%', width: '180%', left: '-40%', transform: [{ rotate: '5deg' }] }]} />
        <View style={[map.road, { top: '52%', width: '180%', left: '-40%', transform: [{ rotate: '-8deg' }] }]} />
        <View style={[map.road, { top: '68%', width: '100%' }]} />
        <View style={[map.road, { top: 0, bottom: 0, left: '28%', width: 1, height: '100%', transform: [{ rotate: '12deg' }] }]} />
        <View style={[map.roadWide, { top: 0, bottom: 0, left: '55%', width: 2.5, height: '100%', transform: [{ rotate: '-6deg' }] }]} />
        <View style={[map.road, { top: 0, bottom: 0, left: '78%', width: 1, height: '100%', transform: [{ rotate: '4deg' }] }]} />

        {!hideLabel && (
          <View style={[map.cityLabel, labelPosition === 'bottom' && map.cityLabelBottom]}>
            {twoLineLabel ? (
              <>
                <Text style={map.cityTextBold}>SÃO JOSÉ</Text>
                <Text style={map.cityTextBold}>DOS CAMPOS</Text>
              </>
            ) : (
              <Text style={map.cityText}>SÃO JOSÉ DOS CAMPOS</Text>
            )}
          </View>
        )}

        {children}
      </View>
    </View>
  );
}

function createMapRoadStyles(colors: ThemeColors) {
  return StyleSheet.create({
    base: { flex: 1, backgroundColor: colors.mapBg },
    road: { position: 'absolute', height: 1.5, backgroundColor: 'rgba(255,255,255,0.12)' },
    roadWide: { position: 'absolute', height: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
    cityLabel: { position: 'absolute', top: '8%', left: 0, right: 0, alignItems: 'center' },
    cityLabelBottom: { top: undefined, bottom: '30%' },
    cityText: { color: 'rgba(255,255,255,0.3)', fontSize: 13, fontWeight: '700', letterSpacing: 1.5 },
    cityTextBold: { color: 'rgba(255,255,255,0.55)', fontSize: 20, fontWeight: '700', letterSpacing: 1.5 },
  });
}
