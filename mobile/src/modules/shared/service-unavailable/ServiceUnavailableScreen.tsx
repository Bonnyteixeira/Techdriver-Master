import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { MapPinOff } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAppStore } from '@store/app.store';
import { Routes } from '@navigation/routes';

// RN-036 / TELA-09 — SERVICE_UNAVAILABLE: a operação da cidade escolhida
// ainda não está pronta para atender (409 TENANT_NOT_PRODUCTION_READY).
// Oferece trocar de cidade (TELA-10) em vez de deixar o usuário preso.
export default function ServiceUnavailableScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const message = route.params?.message as string | undefined;
  const city = useAppStore((s) => s.city);
  const state = useAppStore((s) => s.state);
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader title="Serviço indisponível" subtitle={city ? `${city}${state ? ` · ${state}` : ''}` : undefined} onBack={() => navigation.goBack()} />
        <View style={s.card}>
          <View style={s.iconRing}><MapPinOff size={26} color={colors.warning} /></View>
          <Text style={s.title}>Ainda não estamos atendendo aqui</Text>
          <Text style={s.body}>{message ?? 'Este serviço ainda não está disponível nesta cidade.'}</Text>
          <Text style={s.body}>Você pode escolher outra cidade atendida ou tentar novamente mais tarde.</Text>
          <TouchableOpacity style={s.btn} onPress={() => navigation.navigate(Routes.CHANGE_CITY)} activeOpacity={0.85}>
            <Text style={s.btnText}>Trocar cidade</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.ghost} onPress={() => navigation.reset({ index: 0, routes: [{ name: Routes.LOGIN }] })}>
            <Text style={s.ghostText}>Voltar ao início</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    iconRing: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.warning + '1A', borderWidth: 1, borderColor: c.warning + '3D', marginBottom: 16 },
    title: { fontSize: 20, fontWeight: '800', color: c.authText, marginBottom: 8 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 10 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 10 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    ghost: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    ghostText: { fontSize: 13, fontWeight: '700', color: c.turquoise },
  });
}
