import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { MessageSquareText } from 'lucide-react-native';
import { Input } from '@shared/components/Input';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAppStore } from '@store/app.store';
import { isTenantIndisponivel, rotaServicoIndisponivel } from '@modules/shared/service-unavailable/serviceAvailability';
import { Routes } from '@navigation/routes';
import { usePassengerRegistrationStore } from '@modules/passenger-registration/passengerRegistration.store';
import { useDriverRegistrationStore } from '@modules/driver-registration/driverRegistration.store';
import { CanalOtp, canalDoErro, mensagemOtp, nomeCanal, OtpPurpose, phoneOtpService, usePhoneVerificationStore } from './phoneOtp';

// tenantId: operação da conta ("Completar cadastro" — o usuário já é da franquia;
// a cidade da tela de Localização pode nem ter sido escolhida). voltar: depois
// de confirmar, volta para a tela que pediu o código em vez de seguir o wizard.
type OtpParams = { phone?: string; purpose?: OtpPurpose; next?: string; tenantId?: string; voltar?: boolean };

// RN-038 / TELA-03 (PASSENGER_REG_PHONE_OTP) e TELA-04 (DRIVER_REG_PHONE_OTP)
// — confirma o telefone do cadastro com o código enviado por WhatsApp (canal
// padrão, D4 revisada) ou SMS — o backend diz qual na resposta. Params:
// { phone, purpose, next } — `next` é a rota da etapa seguinte do wizard.
// A tela também abre SEM params (ex.: ▶ da GlobalDevNavBar, que navega pela
// lista de rotas sem parâmetros) — antes isso derrubava o app com
// "Cannot read property 'phone' of undefined". Sem params, o telefone vem do
// cadastro em andamento e purpose/next são deduzidos pelo nome da rota.
export default function PhoneOtpScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const params = (route.params ?? {}) as OtpParams;
  const ehMotorista = route.name === Routes.DRIVER_REG_PHONE_OTP;
  const phoneCadastroPassageiro = usePassengerRegistrationStore((st) => st.personal.phone);
  const phoneCadastroMotorista = useDriverRegistrationStore((st) => st.personal.phone);
  const phone = params.phone || (ehMotorista ? phoneCadastroMotorista : phoneCadastroPassageiro) || '';
  const purpose: OtpPurpose = params.purpose ?? (ehMotorista ? 'CADASTRO_MOTORISTA' : 'CADASTRO_PASSAGEIRO');
  const next = params.next ?? (ehMotorista ? Routes.DRIVER_REG_ADDRESS : Routes.PASSENGER_REG_ADDRESS);
  const tenantLocalizacao = useAppStore((s) => s.tenantId);
  const tenantCompletarMotorista = useDriverRegistrationStore((st) => st.completar?.tenantId ?? null);
  const tenantId = params.tenantId ?? (ehMotorista ? tenantCompletarMotorista : null) ?? tenantLocalizacao;
  const setVerified = usePhoneVerificationStore((s) => s.setVerified);
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [espera, setEspera] = useState(0);
  const [canal, setCanal] = useState<CanalOtp | null>(null);

  const enviar = useCallback(async () => {
    if (!tenantId) { setErro('Escolha sua cidade antes de continuar o cadastro.'); return; }
    if (!phone) { setErro('Informe seu telefone na etapa anterior para receber o código.'); return; }
    setEnviando(true);
    setErro(null);
    try {
      const r = await phoneOtpService.enviar(tenantId, phone, purpose);
      setVerificationId(r.verificationId);
      setEspera(r.reenviarEmSegundos ?? 60);
      setCanal(r.canal);
    } catch (err) {
      if (isTenantIndisponivel(err)) {
        const rota = rotaServicoIndisponivel(err);
        navigation.replace(rota.name, rota.params);
        return;
      }
      setCanal(canalDoErro(err));
      setErro(mensagemOtp(err));
    } finally {
      setEnviando(false);
    }
  }, [tenantId, phone, purpose, navigation]);

  useEffect(() => { void enviar(); }, [enviar]);
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const confirmar = async () => {
    if (!verificationId) return;
    if (!/^\d{6}$/.test(code)) { setErro('Digite os 6 dígitos do código.'); return; }
    setConferindo(true);
    setErro(null);
    try {
      const r = await phoneOtpService.verificar(verificationId, code);
      setVerified(phone, r.phoneVerificationToken);
      if (params.voltar) navigation.goBack();
      else navigation.replace(next);
    } catch (err) {
      setErro(mensagemOtp(err));
    } finally {
      setConferindo(false);
    }
  };

  return (
    <ScreenBackground>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Confirme seu telefone" subtitle={subtitulo(enviando, !!verificationId, canal, !!erro)} onBack={() => navigation.goBack()} />
          <View style={s.card}>
            <View style={s.iconRing}><MessageSquareText size={26} color={colors.turquoise} /></View>
            {phone ? (
              <Text style={s.body}>
                {textoEnvio(enviando, !!verificationId, canal, !!erro)}<Text style={s.bold}>{phone}</Text>.
                {verificationId && canal !== 'SMS' ? ' Abra o WhatsApp deste número para ver a mensagem.' : ''}
              </Text>
            ) : null}
            <Input dark label="Código" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad" maxLength={6} placeholder="000000" />
            <TouchableOpacity style={[s.btn, (conferindo || !verificationId) && s.btnDisabled]} onPress={confirmar} disabled={conferindo || !verificationId} activeOpacity={0.85}>
              {conferindo ? <ActivityIndicator color={colors.black} /> : <Text style={s.btnText}>Confirmar</Text>}
            </TouchableOpacity>
            {erro && <Text style={s.error}>{erro}</Text>}
            <TouchableOpacity style={s.ghost} onPress={enviar} disabled={enviando || espera > 0}>
              <Text style={[s.ghostText, { opacity: enviando || espera > 0 ? 0.5 : 1 }]}>
                {espera > 0 ? `Reenviar código em ${espera}s` : enviando ? 'Enviando…' : 'Reenviar código'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.ghost} onPress={() => navigation.goBack()}>
              <Text style={s.ghostText}>Corrigir o telefone</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

// Só afirma "enviado" quando o backend devolveu um verificationId — antes,
// numa falha (503) o canal vinha do erro e a tela dizia "Código enviado por
// WhatsApp / Enviamos um código…" logo acima de "envio indisponível".
function subtitulo(enviando: boolean, enviado: boolean, canal: CanalOtp | null, falhou: boolean): string {
  if (!enviando && enviado && canal) return `Código enviado por ${nomeCanal(canal)}`;
  if (!enviando && falhou) return 'Código não enviado';
  return 'Enviando o código…';
}

function textoEnvio(enviando: boolean, enviado: boolean, canal: CanalOtp | null, falhou: boolean): string {
  if (enviando || (!enviado && !falhou)) return 'Estamos enviando um código de 6 dígitos para ';
  if (!enviado) return 'Não conseguimos enviar o código para ';
  return canal === 'SMS' ? 'Enviamos um código de 6 dígitos por SMS para ' : 'Enviamos um código de 6 dígitos pelo WhatsApp para ';
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    iconRing: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.turquoise + '1A', borderWidth: 1, borderColor: c.turquoise + '3D', marginBottom: 16 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 14 },
    bold: { fontWeight: '800', color: c.authText },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 8 },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    error: { color: c.error, textAlign: 'center', marginTop: 12 },
    ghost: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    ghostText: { fontSize: 13, fontWeight: '700', color: c.turquoise },
  });
}
