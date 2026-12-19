import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Input } from '@shared/components/Input';
import { useTheme, ThemeColors } from '@shared/theme';
import { maskCEP, maskCPF, maskDate, maskPhone } from '@shared/utils/masks';
import { useAuth } from '@core/auth/AuthContext';
import { Routes } from '@navigation/routes';
import { soDigitos, usePhoneVerificationStore } from '@modules/shared/phone-otp/phoneOtp';
import { isAtLeast18, isValidCpf, birthDateToIso } from '../validations/passengerRegistration.schema';
import { cepService } from '../services/cep.service';
import {
  CompletarCadastroPassageiroDto, enviarCompletarCadastroPassageiro, fetchCompletarCadastroPassageiro,
} from './completarCadastroPassageiro';

type Form = {
  name: string; lastName: string; phone: string; cpf: string; birthDate: string;
  zipCode: string; address: string; addressNumber: string; addressComplement: string;
  neighborhood: string; city: string; state: string; country: string;
  contatoNome: string; contatoParentesco: string; contatoTelefone: string;
};

const isoParaBr = (iso: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

function formDoServidor(dto: CompletarCadastroPassageiroDto): Form {
  const d = dto.dados;
  return {
    name: d.name ?? '', lastName: d.lastName ?? '', phone: d.phone ? maskPhone(d.phone) : '',
    cpf: d.cpf ? maskCPF(d.cpf) : '', birthDate: isoParaBr(d.birthDate),
    zipCode: d.zipCode ? maskCEP(d.zipCode) : '', address: d.address ?? '', addressNumber: d.addressNumber ?? '',
    addressComplement: d.addressComplement ?? '', neighborhood: d.neighborhood ?? '', city: d.city ?? '',
    state: d.state ?? '', country: d.country ?? 'Brasil',
    contatoNome: '', contatoParentesco: '', contatoTelefone: '',
  };
}

function validar(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (f.name.trim().length < 2) e.name = 'Informe o nome';
  if (!f.lastName.trim()) e.lastName = 'Informe o sobrenome';
  if (soDigitos(f.phone).length < 10) e.phone = 'Telefone inválido';
  if (!isValidCpf(f.cpf)) e.cpf = 'CPF inválido';
  if (!isAtLeast18(f.birthDate)) e.birthDate = 'Data inválida ou menor de 18 anos';
  if (soDigitos(f.zipCode).length !== 8) e.zipCode = 'CEP inválido';
  if (!f.address.trim()) e.address = 'Informe o endereço';
  if (!f.addressNumber.trim()) e.addressNumber = 'Informe o número';
  if (!f.neighborhood.trim()) e.neighborhood = 'Informe o bairro';
  if (!f.city.trim()) e.city = 'Informe a cidade';
  if (!f.state.trim()) e.state = 'Informe o estado';
  // Contato de emergência é opcional — mas, se começou, precisa dos três campos.
  const contato = [f.contatoNome, f.contatoParentesco, f.contatoTelefone].map((v) => v.trim());
  if (contato.some(Boolean)) {
    if (!contato[0]) e.contatoNome = 'Informe o nome do contato';
    if (!contato[1]) e.contatoParentesco = 'Informe o parentesco';
    if (soDigitos(contato[2]).length < 10) e.contatoTelefone = 'Telefone inválido';
  }
  return e;
}

// "Completar cadastro" do passageiro criado pelo painel. Abre logo após a troca
// da senha temporária (PassengerNavigator) e mostra o que a franquia já
// preencheu — o passageiro confere e completa o que falta.
export default function PassengerCompleteRegistrationScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { logout } = useAuth();

  const [dto, setDto] = useState<CompletarCadastroPassageiroDto | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [cepCarregando, setCepCarregando] = useState(false);
  // Envio pausado enquanto o telefone é confirmado (PhoneOtpScreen volta para cá).
  const aguardandoOtp = useRef(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const r = await fetchCompletarCadastroPassageiro();
      if (!r.incompleto) { navigation.reset({ index: 0, routes: [{ name: Routes.PASSENGER_HOME }] }); return; }
      setDto(r);
      setForm(formDoServidor(r));
    } catch {
      setErro('Não foi possível carregar o seu cadastro. Verifique sua conexão e tente novamente.');
    } finally {
      setCarregando(false);
    }
  }, [navigation]);

  useEffect(() => { void carregar(); }, [carregar]);

  const update = (campo: keyof Form, valor: string) => {
    setForm((f) => (f ? { ...f, [campo]: valor } : f));
    setErrors((e) => (e[campo] ? { ...e, [campo]: undefined } : e));
  };

  const onCep = async (valor: string) => {
    const masked = maskCEP(valor);
    update('zipCode', masked);
    if (soDigitos(masked).length !== 8) return;
    setCepCarregando(true);
    const r = await cepService.lookup(masked);
    setCepCarregando(false);
    if (r) {
      setForm((f) => (f ? {
        ...f, country: r.country, address: r.logradouro || f.address, neighborhood: r.bairro || f.neighborhood,
        city: r.cidade || f.city, state: r.estado || f.state,
      } : f));
    }
  };

  const escolherFoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Câmera', 'Permita o acesso à câmera para tirar a foto.'); return; }
    const r = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (!r.canceled && r.assets?.[0]?.uri) setSelfieUri(r.assets[0].uri);
  };

  const telefoneProntoParaEnviar = (f: Form) => {
    if (!dto) return false;
    if (dto.telefoneVerificado && soDigitos(dto.dados.phone ?? '') === soDigitos(f.phone)) return true;
    const v = usePhoneVerificationStore.getState();
    return !!v.token && (v.phoneDigits ?? '') === soDigitos(f.phone);
  };

  const enviar = useCallback(async () => {
    if (!form || !dto) return;
    const errs = validar(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    // RN-038 — telefone novo (ou nunca confirmado) passa pelo código antes do envio.
    if (!telefoneProntoParaEnviar(form)) {
      aguardandoOtp.current = true;
      navigation.navigate(Routes.PASSENGER_REG_PHONE_OTP, {
        phone: form.phone, purpose: 'CADASTRO_PASSAGEIRO', tenantId: dto.tenantId, voltar: true,
      });
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      const token = usePhoneVerificationStore.getState().token;
      const contato = form.contatoNome.trim()
        ? { nome: form.contatoNome.trim(), parentesco: form.contatoParentesco.trim(), telefone: form.contatoTelefone }
        : undefined;
      await enviarCompletarCadastroPassageiro({
        name: form.name.trim(), lastName: form.lastName.trim(), phone: form.phone,
        ...(token ? { phoneVerificationToken: token } : {}),
        cpf: form.cpf, birthDate: birthDateToIso(form.birthDate),
        zipCode: form.zipCode, country: form.country || undefined, address: form.address.trim(),
        addressNumber: form.addressNumber.trim(), addressComplement: form.addressComplement.trim() || undefined,
        neighborhood: form.neighborhood.trim(), city: form.city.trim(), state: form.state.trim(),
        selfieBase64: selfieUri ? await new File(selfieUri).base64() : undefined,
        emergencyContact: contato,
      });
      usePhoneVerificationStore.getState().clear();
      navigation.reset({ index: 0, routes: [{ name: Routes.PASSENGER_HOME }] });
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setErro(Array.isArray(msg) ? msg.join('\n') : (msg ?? 'Não foi possível salvar o seu cadastro. Tente novamente.'));
    } finally {
      setEnviando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, dto, selfieUri, navigation]);

  // Voltou do PhoneOtpScreen com o telefone confirmado → segue o envio.
  useFocusEffect(useCallback(() => {
    if (!aguardandoOtp.current || !form) return;
    aguardandoOtp.current = false;
    if (telefoneProntoParaEnviar(form)) void enviar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enviar, form]));

  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <ScreenHeader title="Complete o seu cadastro" subtitle="Passageiro" />
            {carregando && !form && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 24 }} />}
            {erro && <Text style={s.error}>{erro}</Text>}
            {!carregando && !form && (
              <TouchableOpacity style={s.btnGhost} onPress={carregar}><Text style={s.btnGhostText}>Tentar novamente</Text></TouchableOpacity>
            )}
            {form && dto && (
              <View style={s.card}>
                <Text style={s.body}>
                  A franquia já iniciou o seu cadastro. Confira os seus dados e preencha o que falta para usar o app.
                </Text>
                {dto.faltando.length > 0 && (
                  <View style={s.box}>
                    <Text style={s.boxLabel}>O que falta</Text>
                    {dto.faltando.map((p) => <Text key={p} style={s.item}>• {p}</Text>)}
                  </View>
                )}

                <Text style={s.section}>Dados pessoais</Text>
                <View style={s.row}>
                  <View style={s.half}><Input dark required label="Nome" value={form.name} onChangeText={(v) => update('name', v)} autoCapitalize="words" error={errors.name} /></View>
                  <View style={s.half}><Input dark required label="Sobrenome" value={form.lastName} onChangeText={(v) => update('lastName', v)} autoCapitalize="words" error={errors.lastName} /></View>
                </View>
                <Input dark label="E-mail (login)" value={dto.dados.email} editable={false} />
                <Input dark required label="Telefone" value={form.phone} onChangeText={(v) => update('phone', maskPhone(v))} keyboardType="phone-pad" maxLength={15} error={errors.phone} />
                <View style={s.row}>
                  <View style={s.half}><Input dark required label="CPF" value={form.cpf} onChangeText={(v) => update('cpf', maskCPF(v))} keyboardType="number-pad" maxLength={14} error={errors.cpf} /></View>
                  <View style={s.half}><Input dark required label="Nascimento" value={form.birthDate} onChangeText={(v) => update('birthDate', maskDate(v))} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/aaaa" error={errors.birthDate} /></View>
                </View>

                <Text style={s.section}>Endereço</Text>
                <Input dark required label={cepCarregando ? 'CEP (buscando…)' : 'CEP'} value={form.zipCode} onChangeText={onCep} keyboardType="number-pad" maxLength={9} error={errors.zipCode} />
                <Input dark required label="Endereço" value={form.address} onChangeText={(v) => update('address', v)} error={errors.address} />
                <View style={s.row}>
                  <View style={s.half}><Input dark required label="Número" value={form.addressNumber} onChangeText={(v) => update('addressNumber', v)} error={errors.addressNumber} /></View>
                  <View style={s.half}><Input dark label="Complemento" value={form.addressComplement} onChangeText={(v) => update('addressComplement', v)} /></View>
                </View>
                <Input dark required label="Bairro" value={form.neighborhood} onChangeText={(v) => update('neighborhood', v)} error={errors.neighborhood} />
                <View style={s.row}>
                  <View style={s.half}><Input dark required label="Cidade" value={form.city} onChangeText={(v) => update('city', v)} error={errors.city} /></View>
                  <View style={s.half}><Input dark required label="Estado" value={form.state} onChangeText={(v) => update('state', v.toUpperCase().slice(0, 2))} autoCapitalize="characters" maxLength={2} error={errors.state} /></View>
                </View>

                <Text style={s.section}>Foto de perfil (opcional)</Text>
                <View style={s.fotoRow}>
                  {selfieUri ? <Image source={{ uri: selfieUri }} style={s.foto} /> : null}
                  <TouchableOpacity style={s.btnOutline} onPress={escolherFoto} activeOpacity={0.85}>
                    <Text style={s.btnOutlineText}>{selfieUri ? 'Tirar outra' : dto.temFoto ? 'Trocar foto' : 'Tirar foto'}</Text>
                  </TouchableOpacity>
                </View>

                {!dto.temContatoEmergencia && (
                  <>
                    <Text style={s.section}>Contato de emergência (opcional)</Text>
                    <Input dark label="Nome" value={form.contatoNome} onChangeText={(v) => update('contatoNome', v)} autoCapitalize="words" error={errors.contatoNome} />
                    <View style={s.row}>
                      <View style={s.half}><Input dark label="Parentesco" value={form.contatoParentesco} onChangeText={(v) => update('contatoParentesco', v)} placeholder="Ex.: Mãe" error={errors.contatoParentesco} /></View>
                      <View style={s.half}><Input dark label="Telefone" value={form.contatoTelefone} onChangeText={(v) => update('contatoTelefone', maskPhone(v))} keyboardType="phone-pad" maxLength={15} error={errors.contatoTelefone} /></View>
                    </View>
                  </>
                )}

                <TouchableOpacity style={[s.btn, enviando && { opacity: 0.6 }]} onPress={enviar} disabled={enviando} activeOpacity={0.85}>
                  {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.btnText}>Salvar e continuar</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={s.btnGhost} onPress={() => logout({ preserveBiometrics: true })} activeOpacity={0.8}>
                  <Text style={[s.btnGhostText, { color: colors.error }]}>Sair</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 20 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 12 },
    box: { borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 14, marginBottom: 8 },
    boxLabel: { fontSize: 12, fontWeight: '800', color: c.authTextSecondary, marginBottom: 6, textTransform: 'uppercase' },
    item: { fontSize: 13.5, color: c.authText, lineHeight: 22 },
    section: { fontSize: 13, fontWeight: '800', color: c.turquoise, marginTop: 16, marginBottom: 8, textTransform: 'uppercase' },
    row: { flexDirection: 'row', gap: 10 },
    half: { flex: 1 },
    fotoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
    foto: { width: 64, height: 64, borderRadius: 32 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    btnOutline: { borderWidth: 1, borderColor: c.turquoise, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
    btnOutlineText: { color: c.turquoise, fontWeight: '700' },
    btnGhost: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    btnGhostText: { fontSize: 13.5, fontWeight: '700', color: c.turquoise },
    error: { color: c.error, textAlign: 'center', marginVertical: 12 },
  });
}
