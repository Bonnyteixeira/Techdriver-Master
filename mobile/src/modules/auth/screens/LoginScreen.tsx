import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../../core/navigation/AuthNavigator';
import { COLORS } from '../../../core/theme/colors';
import { useAuth } from '../../../core/auth/AuthContext';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation, route }: Props) {
  const { cidadeId, cidadeNome, estadoNome } = route.params;
  const { login } = useAuth();

  const [modo, setModo] = useState<'telefone' | 'email'>('telefone');
  const [ddi, setDdi] = useState('+55');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const handleEntrar = async () => {
    setErro('');
    const loginVal = modo === 'email' ? email.trim() : `${ddi}${telefone.replace(/\D/g, '')}`;
    if (!loginVal || !senha) {
      setErro('Preencha todos os campos.');
      return;
    }
    setCarregando(true);
    try {
      await login({ login: loginVal, senha });
    } catch (e: any) {
      setErro(e?.response?.data?.message ?? 'Credenciais inválidas. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const formatarTelefone = (v: string) => {
    const nums = v.replace(/\D/g, '').slice(0, 11);
    if (nums.length <= 2) return nums;
    if (nums.length <= 7) return `(${nums.slice(0,2)}) ${nums.slice(2)}`;
    return `(${nums.slice(0,2)}) ${nums.slice(2,7)}-${nums.slice(7)}`;
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.BACKGROUND }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Logo */}
        <View style={styles.logoArea}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoEmoji}>📍</Text>
          </View>
          <Text style={styles.logoTitulo}>TechDriver</Text>
          <Text style={styles.logoSub}>Acesse sua conta para continuar</Text>

          {/* Chip da cidade */}
          <View style={styles.cidadeChip}>
            <Text style={styles.cidadeChipTxt}>📌 {cidadeNome} — {estadoNome}</Text>
          </View>
        </View>

        {/* Toggle modo */}
        <View style={styles.toggleContainer}>
          <TouchableOpacity style={[styles.toggleBtn, modo === 'telefone' && styles.toggleBtnActive]} onPress={() => setModo('telefone')}>
            <Text style={[styles.toggleTxt, modo === 'telefone' && styles.toggleTxtActive]}>Telefone</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.toggleBtn, modo === 'email' && styles.toggleBtnActive]} onPress={() => setModo('email')}>
            <Text style={[styles.toggleTxt, modo === 'email' && styles.toggleTxtActive]}>E-mail</Text>
          </TouchableOpacity>
        </View>

        {/* Erro */}
        {erro ? <View style={styles.erroBox}><Text style={styles.erroTxt}>{erro}</Text></View> : null}

        {/* Campos */}
        {modo === 'telefone' ? (
          <View style={styles.grupo}>
            <Text style={styles.label}>Telefone</Text>
            <View style={styles.phoneRow}>
              <TextInput style={styles.ddiInput} value={ddi} onChangeText={setDdi} keyboardType="phone-pad" />
              <TextInput
                style={styles.phoneInput} placeholder="(00) 00000-0000" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
                value={telefone} onChangeText={v => setTelefone(formatarTelefone(v))} keyboardType="phone-pad"
              />
            </View>
          </View>
        ) : (
          <View style={styles.grupo}>
            <Text style={styles.label}>E-mail</Text>
            <TextInput
              style={styles.input} placeholder="email@exemplo.com" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
              value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
            />
          </View>
        )}

        <View style={styles.grupo}>
          <Text style={styles.label}>Senha</Text>
          <View style={styles.senhaRow}>
            <TextInput
              style={styles.senhaInput} placeholder="Sua senha" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
              value={senha} onChangeText={setSenha} secureTextEntry={!mostrarSenha}
            />
            <TouchableOpacity style={styles.olho} onPress={() => setMostrarSenha(v => !v)}>
              <Text style={styles.olhoTxt}>{mostrarSenha ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.esqueceuRow}>
          <Text style={styles.esqueceuTxt}>Esqueci minha senha</Text>
        </TouchableOpacity>

        {/* Botão entrar */}
        <TouchableOpacity style={styles.btnPrimario} onPress={handleEntrar} disabled={carregando} activeOpacity={0.85}>
          {carregando ? <ActivityIndicator color={COLORS.WHITE} /> : <Text style={styles.btnPrimarioTxt}>Entrar</Text>}
        </TouchableOpacity>

        <View style={styles.divRow}>
          <View style={styles.divLine} /><Text style={styles.divTxt}>ou</Text><View style={styles.divLine} />
        </View>

        <TouchableOpacity
          style={styles.btnSecundario}
          onPress={() => navigation.navigate('Register', { cidadeId, cidadeNome, estadoNome })}
          activeOpacity={0.85}
        >
          <Text style={styles.btnSecundarioTxt}>Criar conta</Text>
        </TouchableOpacity>

        <Text style={styles.rodape}>
          Ao continuar, você concorda com os Termos de Uso e Política de Privacidade da TechDriver.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 40, paddingBottom: 32 },
  logoArea: { alignItems: 'center', marginBottom: 28 },
  logoCircle: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.PRIMARY,
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  logoEmoji: { fontSize: 36 },
  logoTitulo: { fontSize: 22, fontWeight: '800', color: COLORS.DARK },
  logoSub: { fontSize: 14, color: COLORS.TEXT_SECONDARY, marginTop: 4 },
  cidadeChip: {
    marginTop: 12, backgroundColor: COLORS.PRIMARY_LIGHT, paddingVertical: 6,
    paddingHorizontal: 14, borderRadius: 20,
  },
  cidadeChipTxt: { fontSize: 13, color: COLORS.PRIMARY, fontWeight: '600' },

  toggleContainer: {
    flexDirection: 'row', backgroundColor: '#E7E7EF', borderRadius: 999, padding: 4, marginBottom: 20,
  },
  toggleBtn: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  toggleBtnActive: { backgroundColor: COLORS.WHITE, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  toggleTxt: { fontSize: 14, color: COLORS.TEXT_SECONDARY },
  toggleTxtActive: { color: COLORS.PRIMARY, fontWeight: '700' },

  erroBox: { backgroundColor: '#FEE2E2', borderRadius: 10, padding: 12, marginBottom: 16 },
  erroTxt: { color: COLORS.ERROR, fontSize: 13, fontWeight: '500' },

  grupo: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.TEXT, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.WHITE, borderWidth: 1, borderColor: COLORS.BORDER,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT,
  },
  phoneRow: { flexDirection: 'row', gap: 8 },
  ddiInput: {
    width: 72, backgroundColor: COLORS.WHITE, borderWidth: 1, borderColor: COLORS.BORDER,
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT, textAlign: 'center',
  },
  phoneInput: {
    flex: 1, backgroundColor: COLORS.WHITE, borderWidth: 1, borderColor: COLORS.BORDER,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT,
  },
  senhaRow: { flexDirection: 'row', alignItems: 'center' },
  senhaInput: {
    flex: 1, backgroundColor: COLORS.WHITE, borderWidth: 1, borderColor: COLORS.BORDER,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT,
  },
  olho: { position: 'absolute', right: 12 },
  olhoTxt: { fontSize: 18 },

  esqueceuRow: { alignItems: 'flex-end', marginBottom: 24 },
  esqueceuTxt: { fontSize: 13, color: COLORS.PRIMARY, fontWeight: '600' },

  btnPrimario: {
    backgroundColor: COLORS.PRIMARY, paddingVertical: 15, borderRadius: 14,
    alignItems: 'center', marginBottom: 16,
  },
  btnPrimarioTxt: { color: COLORS.WHITE, fontSize: 16, fontWeight: '700' },

  divRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  divLine: { flex: 1, height: 1, backgroundColor: COLORS.BORDER },
  divTxt: { marginHorizontal: 12, color: COLORS.TEXT_LIGHT, fontSize: 13 },

  btnSecundario: {
    borderWidth: 1.5, borderColor: COLORS.PRIMARY, paddingVertical: 13, borderRadius: 14, alignItems: 'center',
  },
  btnSecundarioTxt: { color: COLORS.PRIMARY, fontSize: 15, fontWeight: '700' },

  rodape: { fontSize: 11, color: COLORS.TEXT_LIGHT, textAlign: 'center', marginTop: 20 },
});
