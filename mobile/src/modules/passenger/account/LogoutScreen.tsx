import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

export default function LogoutScreen() {
  const navigation = useNavigation<any>();
  const { logout } = useAuth();
  const { setDevHomeRole, setPendingRole } = useAppStore();
  const [loading, setLoading] = useState(false);
  const s = useThemedStyles(createStyles);

  const handleLogout = async () => {
    if (loading) return;
    setLoading(true);
    setDevHomeRole(null);
    setPendingRole(null);
    await logout();
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Sair</Text>
        <View style={s.backBtn} />
      </View>

      <View style={s.body}>
        <View style={s.card}>
          <View style={s.iconWrap}>
            <View style={s.iconCircle}>
              <Text style={s.iconText}>→</Text>
            </View>
          </View>
          <Text style={s.question}>Deseja sair da sua conta?</Text>
          <Text style={s.sub}>Você precisará fazer login novamente para acessar o aplicativo.</Text>
          <TouchableOpacity
            style={[s.btnLogout, loading && s.btnDisabled]}
            onPress={handleLogout}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={s.btnLogoutText}>{loading ? 'Saindo...' : 'Sair da conta'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.btnCancel} onPress={() => navigation.goBack()} activeOpacity={0.75} disabled={loading}>
            <Text style={s.btnCancelText}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>

      <DevNavBar
        label="Logout"
        onPrev={() => navigation.navigate(Routes.PASSENGER_PROFILE)}
        onNext={() => navigation.navigate(Routes.PASSENGER_PROFILE)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    card: {
      width: '100%', backgroundColor: c.authSurface,
      borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 28, alignItems: 'center',
    },
    iconWrap: { marginBottom: 20 },
    iconCircle: {
      width: 64, height: 64, borderRadius: 32,
      borderWidth: 2, borderColor: c.turquoise + '40',
      backgroundColor: c.turquoise + '12',
      alignItems: 'center', justifyContent: 'center',
    },
    iconText: { fontSize: 28, color: c.turquoise, fontWeight: '700' },
    question: { fontSize: 20, fontWeight: '700', color: c.text, textAlign: 'center', marginBottom: 10 },
    sub: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center', lineHeight: 21, marginBottom: 28 },
    btnLogout: {
      width: '100%', backgroundColor: c.turquoise,
      borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginBottom: 12,
    },
    btnDisabled: { opacity: 0.6 },
    btnLogoutText: { color: c.black, fontSize: 16, fontWeight: '700' },
    btnCancel: {
      width: '100%', borderRadius: 14, paddingVertical: 16,
      alignItems: 'center', borderWidth: 1.5, borderColor: c.authBorder,
    },
    btnCancelText: { color: c.authTextSecondary, fontSize: 16, fontWeight: '600' },
  });
}
