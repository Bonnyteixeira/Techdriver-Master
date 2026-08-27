import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CloudSun } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';
import { NivelOperacional, WeatherData } from '../city-center.service';

const NIVEL_INFO: Record<NivelOperacional, { emoji: string; label: string }> = {
  baixo: { emoji: '🟢', label: 'Cidade Operando Normalmente' },
  moderado: { emoji: '🟡', label: 'Fluxo Moderado' },
  alto: { emoji: '🔴', label: 'Alto Fluxo de Trânsito' },
};

interface Props {
  nivel: NivelOperacional | null;
  weather: WeatherData | null;
  colors: ThemeColors;
}

export default function StatusCard({ nivel, weather, colors }: Props) {
  const s = createStyles(colors);
  const info = nivel ? NIVEL_INFO[nivel] : null;

  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.emoji}>{info?.emoji ?? '⚪'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>{info?.label ?? 'Status indisponível no momento'}</Text>
          <Text style={s.sub}>Baseado em motoristas online e corridas pendentes agora.</Text>
        </View>
      </View>

      {weather && (
        <View style={s.weatherRow}>
          <CloudSun size={16} color={colors.turquoise} />
          <Text style={s.weatherText}>
            {weather.temperaturaC}°C · {weather.descricao}
            {weather.chuvaProvavel ? ' · chuva provável' : ''}
          </Text>
        </View>
      )}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
      shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 3,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    emoji: { fontSize: 28 },
    label: { fontSize: 15, fontWeight: '700', color: c.text },
    sub: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 3 },
    weatherRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.authBorder,
    },
    weatherText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600' },
  });
}
