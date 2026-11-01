import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Repeat } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import Checkbox from '@shared/components/Checkbox';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '@modules/driver-registration/driverRegistration.store';
import { aceitesDe, textoDosTermos, useTermosVigentes } from '@modules/shared/legal-terms/legalTerms.service';
import { PapelApp, PerfisDaConta, profilesService } from './profiles.service';

const ROTULO: Record<PapelApp, string> = { DRIVER: 'Motorista', PASSENGER: 'Passageiro' };

// RN-075 / TELA-11 — SWITCH_PROFILE. Troca entre passageiro e motorista na
// mesma conta; motorista cria o perfil de passageiro aceitando os termos;
// passageiro começa o cadastro de motorista (mesmo wizard, sem nova conta).
export default function SwitchProfileScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { user, continueLogin } = useAuth();
  const resetWizard = useDriverRegistrationStore((st) => st.reset);
  const [perfis, setPerfis] = useState<PerfisDaConta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aceito, setAceito] = useState(false);
  const termosPassageiro = useTermosVigentes('PASSAGEIRO');

  const carregar = useCallback(async () => {
    try { setPerfis(await profilesService.listar()); } catch { setErro('Não foi possível carregar seus perfis.'); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const trocar = async (role: PapelApp) => {
    setOcupado(true);
    setErro(null);
    try {
      // AppNavigator troca a pilha sozinho quando o papel da sessão muda.
      await continueLogin(() => profilesService.trocar(role));
    } catch (err: any) {
      setErro(err?.response?.data?.message ?? 'Não foi possível trocar de perfil.');
    } finally {
      setOcupado(false);
    }
  };

  const criarPassageiro = async () => {
    if (!termosPassageiro.termos) return;
    setOcupado(true);
    setErro(null);
    try {
      setPerfis(await profilesService.criarPassageiro(aceitesDe(termosPassageiro.termos)));
    } catch (err: any) {
      setErro(err?.response?.data?.message ?? 'Não foi possível criar o perfil de passageiro.');
    } finally {
      setOcupado(false);
    }
  };

  const atual = user?.role === 'driver' ? 'DRIVER' : 'PASSENGER';

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader title="Trocar perfil" subtitle="Mesma conta, dois perfis" onBack={() => navigation.goBack()} />
        <View style={s.card}>
          <View style={s.iconRing}><Repeat size={26} color={colors.turquoise} /></View>
          {!perfis && !erro && <ActivityIndicator color={colors.turquoise} />}
          {perfis?.disponiveis.map((p) => (
            <TouchableOpacity key={p} style={[s.item, p === atual && s.itemAtual]} disabled={p === atual || ocupado} onPress={() => trocar(p)}>
              <Text style={s.itemText}>{ROTULO[p]}</Text>
              <Text style={s.itemTag}>{p === atual ? 'em uso' : 'usar este perfil'}</Text>
            </TouchableOpacity>
          ))}

          {perfis?.podeCriarPassageiro && atual === 'DRIVER' && (
            <View style={{ marginTop: 14 }}>
              <Text style={s.title}>Também quero pedir corridas</Text>
              <ScrollView style={s.termsBox} nestedScrollEnabled>
                <Text style={s.body}>{termosPassageiro.termos ? textoDosTermos(termosPassageiro.termos) : 'Carregando termos…'}</Text>
              </ScrollView>
              <Checkbox dark checked={aceito} onToggle={() => setAceito((v) => !v)}>Li e aceito os termos de passageiro</Checkbox>
              <TouchableOpacity style={[s.btn, (!aceito || ocupado) && s.btnDisabled]} disabled={!aceito || ocupado} onPress={criarPassageiro}>
                <Text style={s.btnText}>Criar perfil de passageiro</Text>
              </TouchableOpacity>
            </View>
          )}

          {perfis?.podeCriarMotorista && atual === 'PASSENGER' && (
            <TouchableOpacity style={s.btn} onPress={() => { resetWizard(); navigation.navigate(Routes.DRIVER_REG_PHOTO); }}>
              <Text style={s.btnText}>Quero dirigir — cadastrar como motorista</Text>
            </TouchableOpacity>
          )}
          {erro && <Text style={s.error}>{erro}</Text>}
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    iconRing: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.turquoise + '1A', marginBottom: 16 },
    item: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, marginBottom: 8 },
    itemAtual: { borderColor: c.turquoise },
    itemText: { fontSize: 15, fontWeight: '700', color: c.authText },
    itemTag: { fontSize: 12, fontWeight: '700', color: c.turquoise },
    title: { fontSize: 15, fontWeight: '800', color: c.authText, marginBottom: 8 },
    body: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 19 },
    termsBox: { borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, padding: 12, maxHeight: 180, marginBottom: 10 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 14.5, fontWeight: '800' },
    error: { color: c.error, textAlign: 'center', marginTop: 12 },
  });
}
