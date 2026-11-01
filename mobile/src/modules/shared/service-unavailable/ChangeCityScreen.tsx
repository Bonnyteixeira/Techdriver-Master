import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAppStore } from '@store/app.store';
import { Routes } from '@navigation/routes';
import { useFranchiseLocations } from '@modules/onboarding/location/useFranchiseLocations';
import { FranchiseLocation } from '@modules/onboarding/onboarding.types';
import { detectarCidadePorGps } from '@modules/onboarding/location/cityByGps';

// RN-036 / TELA-10 — CHANGE_CITY: troca a cidade/operação escolhida no
// onboarding (mesma fonte da Localização: GET /public/franchise-locations).
// A conta criada pertence à operação; trocar a cidade antes de cadastrar
// direciona o cadastro/login para outra franquia atendida.
export default function ChangeCityScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { locations, loading, error } = useFranchiseLocations();
  const tenantAtual = useAppStore((st) => st.tenantId);
  const setLocation = useAppStore((st) => st.setLocation);
  const setTenantId = useAppStore((st) => st.setTenantId);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const escolher = (l: FranchiseLocation) => {
    setLocation({ country: l.pais, state: l.estado, city: l.cidade });
    setTenantId(l.tenantId);
    navigation.reset({ index: 0, routes: [{ name: Routes.LOGIN }] });
  };

  const usarGps = async () => {
    setGpsLoading(true);
    setGpsMsg(null);
    const r = await detectarCidadePorGps(locations);
    setGpsLoading(false);
    if (r.status === 'encontrada') escolher(r.location);
    else setGpsMsg(r.mensagem);
  };

  return (
    <ScreenBackground>
      <View style={s.wrap}>
        <ScreenHeader title="Trocar cidade" subtitle="Cidades atendidas" onBack={() => navigation.goBack()} />
        <TouchableOpacity style={s.gpsBtn} onPress={usarGps} disabled={gpsLoading || loading} activeOpacity={0.85}>
          {gpsLoading ? <ActivityIndicator color={colors.black} /> : <Text style={s.gpsText}>Usar minha localização</Text>}
        </TouchableOpacity>
        {gpsMsg && <Text style={s.info}>{gpsMsg}</Text>}
        {loading && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 20 }} />}
        {error && <Text style={s.info}>{error}</Text>}
        <FlatList
          data={locations}
          keyExtractor={(l) => l.tenantId + l.cidade}
          renderItem={({ item }) => (
            <TouchableOpacity style={[s.item, item.tenantId === tenantAtual && s.itemAtual]} onPress={() => escolher(item)} activeOpacity={0.8}>
              <Text style={s.itemText}>{item.cidade} · {item.estado}</Text>
              {item.tenantId === tenantAtual && <Text style={s.itemTag}>atual</Text>}
            </TouchableOpacity>
          )}
          ListEmptyComponent={!loading && !error ? <Text style={s.info}>Ainda não há outras cidades atendidas.</Text> : null}
        />
      </View>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    wrap: { flex: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28 },
    gpsBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 12 },
    gpsText: { color: c.black, fontSize: 15, fontWeight: '800' },
    info: { color: c.authTextSecondary, textAlign: 'center', marginVertical: 10 },
    item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, backgroundColor: c.authSurface + 'D9', marginBottom: 8 },
    itemAtual: { borderColor: c.turquoise },
    itemText: { fontSize: 15, fontWeight: '700', color: c.authText },
    itemTag: { fontSize: 12, fontWeight: '700', color: c.turquoise },
  });
}
