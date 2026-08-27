import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAppStore } from '@store/app.store';
import StatusCard from './components/StatusCard';
import MobilidadeSection from './components/MobilidadeSection';
import EventosSection from './components/EventosSection';
import PontosSection from './components/PontosSection';
import RegioesSection from './components/RegioesSection';
import RecomendacoesSection from './components/RecomendacoesSection';
import InfoUteisSection from './components/InfoUteisSection';
import {
  cityCenterService, StatusOperacional, WeatherData, MobilidadeAvaliacao, UrbanEvent, StrategicPoint, ZonaComMovimento,
} from './city-center.service';
import { useUrbanUpdates } from './useUrbanUpdates';

// Reconstruída do zero (era uma tela de mapa cheio) — a cidade já tem Home,
// Solicitar Corrida, Acompanhamento e Home do Motorista como telas de mapa;
// "Central da Cidade" vira um painel de informação urbana, seguindo o mesmo
// padrão visual do resto do app (ScreenBackground/ScreenHeader/LOGO_SAFE_TOP
// + cards translúcidos), sem repetir mais uma tela de Google Maps. Toda
// informação exibida vem do módulo Central de Inteligência Urbana / Corridas
// do Painel Master — nada fixo no app.
export default function CityCenterScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const city = useAppStore((st) => st.city);

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<StatusOperacional | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [mobilidade, setMobilidade] = useState<MobilidadeAvaliacao[]>([]);
  const [eventos, setEventos] = useState<UrbanEvent[]>([]);
  const [pontos, setPontos] = useState<StrategicPoint[]>([]);
  const [zonas, setZonas] = useState<ZonaComMovimento[]>([]);

  const load = useCallback(async () => {
    const [statusR, weatherR, mobilidadeR, eventosR, pontosR, zonasR] = await Promise.all([
      cityCenterService.getStatusOperacional(),
      cityCenterService.getWeather(),
      cityCenterService.getMobilidade(),
      cityCenterService.getUrbanEvents(),
      cityCenterService.getStrategicPoints(),
      cityCenterService.getZonasComMovimento(),
    ]);
    setStatus(statusR);
    setWeather(weatherR);
    setMobilidade(mobilidadeR);
    setEventos(eventosR);
    setPontos(pontosR);
    setZonas(zonasR);
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  // Reflete em tempo real edições feitas no Painel Master (BR-CIU-008) — sem
  // polling, só quando algo de fato muda.
  useUrbanUpdates(useCallback(() => { void load(); }, [load]));

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <ScreenHeader title="Central da Cidade" subtitle="Informações e serviços urbanos da sua região." onBack={() => navigation.goBack()} />

          {city ? (
            <View style={s.welcomeCard}>
              <Text style={s.welcomeText}>Bem-vindo à TechDriver {city}</Text>
            </View>
          ) : null}

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : (
            <>
              <StatusCard nivel={status?.nivel ?? null} weather={weather} colors={colors} />
              <MobilidadeSection avaliacoes={mobilidade} colors={colors} />
              <EventosSection eventos={eventos} colors={colors} />
              <PontosSection pontos={pontos} colors={colors} />
              <RegioesSection zonas={zonas} colors={colors} />
              <RecomendacoesSection eventos={eventos} mobilidade={mobilidade} weather={weather} colors={colors} />
              <InfoUteisSection colors={colors} />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 48 },
    centerBox: { paddingVertical: 60, alignItems: 'center' },
    welcomeCard: {
      backgroundColor: c.turquoise + '18', borderRadius: 16, borderWidth: 1, borderColor: c.turquoise + '40',
      paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16,
    },
    welcomeText: { fontSize: 13, fontWeight: '700', color: textColor, textAlign: 'center' },
  });
}
