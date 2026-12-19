import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ShieldAlert, Clock, FileWarning } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import { Routes } from '@navigation/routes';
import { DriverAccountStatusDto, descreverStatusConta, fetchDriverAccountStatus } from './driverAccountStatus';
import { fetchCompletarCadastro, rascunhoDoCompletar } from '@modules/driver-registration/completarCadastro';
import { useDriverRegistrationStore } from '@modules/driver-registration/driverRegistration.store';
import { STEP } from '@modules/driver-registration/constants/steps';

// P0-16 / TELA-05 — DRIVER_ACCOUNT_STATUS. Motorista com conta não ATIVA
// (em análise, documentação pendente, reprovado, suspenso, bloqueado,
// inativo) cai AQUI em vez da Home com o botão Online (RN-037). Mostra o
// motivo gravado pela franquia e as pendências reais vindas do servidor.
export default function DriverAccountStatusScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { logout } = useAuth();
  const setDriverOperational = useAppStore((st) => st.setDriverOperational);

  const [data, setData] = useState<DriverAccountStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [abrindoCompletar, setAbrindoCompletar] = useState(false);

  // Cadastro feito pelo painel: abre o wizard de cadastro pré-preenchido com o
  // que a franquia já informou — o motorista só completa o que falta.
  const abrirCompletar = useCallback(async () => {
    setAbrindoCompletar(true);
    setError(null);
    try {
      const dto = await fetchCompletarCadastro();
      if (!dto.incompleto) { await carregarRef.current?.(); return; }
      useDriverRegistrationStore.getState().iniciarCompletar({
        tenantId: dto.tenantId, telefoneVerificado: dto.telefoneVerificado, telefoneConta: dto.dados.phone ?? '',
        temFoto: dto.temFoto, veiculo: dto.veiculo, documentosEntregues: dto.documentosEntregues,
      }, rascunhoDoCompletar(dto));
      useDriverRegistrationStore.getState().setStep(STEP.PHOTO);
      navigation.navigate(Routes.DRIVER_REG_PHOTO);
    } catch {
      setError('Não foi possível abrir o seu cadastro. Verifique sua conexão e tente novamente.');
    } finally {
      setAbrindoCompletar(false);
    }
  }, [navigation]);
  const carregarRef = React.useRef<(() => Promise<void>) | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const st = await fetchDriverAccountStatus();
      setData(st);
      setDriverOperational(st.operacional);
      if (st.operacional) navigation.reset({ index: 0, routes: [{ name: Routes.DRIVER_HOME }] });
    } catch {
      setError('Não foi possível consultar a situação da sua conta. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [navigation, setDriverOperational]);

  carregarRef.current = carregar;
  useEffect(() => { void carregar(); }, [carregar]);

  const incompleto = !!data?.cadastroIncompleto;
  const info = data
    ? incompleto
      ? { titulo: 'Complete o seu cadastro', descricao: 'A franquia já iniciou o seu cadastro. Falta você conferir os seus dados e informar o que ainda não foi preenchido para ele seguir para a análise.', tom: 'alerta' as const }
      : descreverStatusConta(data.status)
    : null;
  const corTom = info?.tom === 'erro' ? colors.error : info?.tom === 'alerta' ? colors.warning : colors.turquoise;
  const Icone = info?.tom === 'erro' ? ShieldAlert : info?.tom === 'alerta' ? FileWarning : Clock;
  const temDocParaEnviar = !!data?.documentos.some((d) => d.obrigatorio && (d.status === 'REPROVADO' || d.status === 'NAO_ENVIADO'));

  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Situação da conta" subtitle="Motorista" />
          {loading && !data && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 24 }} />}
          {error && <Text style={s.error}>{error}</Text>}
          {data && info && (
            <View style={s.card}>
              <View style={[s.iconRing, { borderColor: corTom + '55', backgroundColor: corTom + '1A' }]}>
                <Icone size={26} color={corTom} />
              </View>
              <Text style={s.title}>{info.titulo}</Text>
              <Text style={s.body}>{info.descricao}</Text>

              {!!data.motivo && (
                <View style={s.box}>
                  <Text style={s.boxLabel}>Motivo informado pela franquia</Text>
                  <Text style={s.boxText}>{data.motivo}</Text>
                </View>
              )}

              {data.pendencias.length > 0 && (
                <View style={s.box}>
                  <Text style={s.boxLabel}>O que falta</Text>
                  {data.pendencias.map((p) => <Text key={p} style={s.item}>• {p}</Text>)}
                </View>
              )}

              {incompleto && (
                <TouchableOpacity style={s.btn} onPress={abrirCompletar} disabled={abrindoCompletar} activeOpacity={0.85}>
                  {abrindoCompletar ? <ActivityIndicator color={colors.black} /> : <Text style={s.btnText}>Completar cadastro</Text>}
                </TouchableOpacity>
              )}
              {temDocParaEnviar && !incompleto && (
                <TouchableOpacity style={s.btn} onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)} activeOpacity={0.85}>
                  <Text style={s.btnText}>Enviar documentos</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[s.btnGhost]} onPress={carregar} disabled={loading} activeOpacity={0.8}>
                {loading ? <ActivityIndicator color={colors.turquoise} /> : <Text style={s.btnGhostText}>Atualizar situação</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={s.btnGhost} onPress={() => navigation.navigate(Routes.DRIVER_FAQ)} activeOpacity={0.8}>
                <Text style={s.btnGhostText}>Central de ajuda</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.btnGhost} onPress={() => logout({ preserveBiometrics: true })} activeOpacity={0.8}>
                <Text style={[s.btnGhostText, { color: colors.error }]}>Sair</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    iconRing: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginBottom: 16 },
    title: { fontSize: 20, fontWeight: '800', color: c.authText, marginBottom: 8 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 14 },
    box: { borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 14, marginBottom: 12 },
    boxLabel: { fontSize: 12, fontWeight: '800', color: c.authTextSecondary, marginBottom: 6, textTransform: 'uppercase' },
    boxText: { fontSize: 13.5, color: c.authText, lineHeight: 20 },
    item: { fontSize: 13.5, color: c.authText, lineHeight: 22 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    btnGhost: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    btnGhostText: { fontSize: 13.5, fontWeight: '700', color: c.turquoise },
    error: { color: c.error, textAlign: 'center', marginTop: 16 },
  });
}
