import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FileText } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import Checkbox from '@shared/components/Checkbox';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { aceitesDe, isTermosDefasados, legalTermsService, textoDosTermos, TermoVigente } from './legalTerms.service';

// RN-040 / TELA-08 — TERMS_RECONSENT. Quando a Matriz publica uma versão
// nova de um documento, todo passageiro/motorista precisa aceitá-la antes de
// voltar a usar o app (o AppNavigator mostra esta tela no lugar da Home).
export default function TermsReconsentScreen({ pendentes, onDone }: { pendentes: TermoVigente[]; onDone: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { logout } = useAuth();
  const [termos, setTermos] = useState(pendentes);
  const [aceito, setAceito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const aceitar = async () => {
    setEnviando(true);
    setErro(null);
    try {
      const restantes = await legalTermsService.aceitar(aceitesDe(termos));
      if (restantes.length === 0) onDone();
      else { setTermos(restantes); setAceito(false); }
    } catch (err: any) {
      if (isTermosDefasados(err)) {
        // Saiu outra versão enquanto a tela estava aberta.
        setTermos(await legalTermsService.pendentes().catch(() => termos));
        setAceito(false);
      }
      setErro(err?.response?.data?.message ?? 'Não foi possível registrar o aceite. Tente novamente.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Termos atualizados" subtitle="Leia e aceite para continuar" />
          <View style={s.card}>
            <View style={s.iconRing}><FileText size={26} color={colors.turquoise} /></View>
            <Text style={s.title}>Atualizamos nossos termos</Text>
            <Text style={s.body}>
              {termos.map((t) => `${t.titulo} (versão ${t.versao})`).join(', ')}
            </Text>
            <ScrollView style={s.termsBox} nestedScrollEnabled>
              <Text style={s.termsText}>{textoDosTermos(termos)}</Text>
            </ScrollView>
            <Checkbox dark checked={aceito} onToggle={() => setAceito((v) => !v)}>
              Li e aceito as novas versões
            </Checkbox>
            <TouchableOpacity style={[s.btn, (!aceito || enviando) && s.btnDisabled]} onPress={aceitar} disabled={!aceito || enviando} activeOpacity={0.85}>
              {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.btnText}>Aceitar e continuar</Text>}
            </TouchableOpacity>
            {erro && <Text style={s.error}>{erro}</Text>}
            <TouchableOpacity style={s.ghost} onPress={() => logout({ preserveBiometrics: true })}>
              <Text style={[s.ghostText, { color: colors.error }]}>Não aceito — sair</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    iconRing: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.turquoise + '1A', borderWidth: 1, borderColor: c.turquoise + '3D', marginBottom: 16 },
    title: { fontSize: 20, fontWeight: '800', color: c.authText, marginBottom: 8 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 14 },
    termsBox: { borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, padding: 14, maxHeight: 260, marginBottom: 16 },
    termsText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 21 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 12 },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    error: { color: c.error, textAlign: 'center', marginTop: 12 },
    ghost: { paddingVertical: 12, alignItems: 'center', marginTop: 6 },
    ghostText: { fontSize: 13, fontWeight: '700' },
  });
}
