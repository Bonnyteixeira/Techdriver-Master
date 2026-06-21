import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../../core/navigation/AuthNavigator';
import { COLORS } from '../../../core/theme/colors';
import { useAuth, PerfilAtivo } from '../../../core/auth/AuthContext';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export function RegisterScreen({ navigation, route }: Props) {
  const { cidadeId, cidadeNome, estadoNome } = route.params;
  const { cadastrar } = useAuth();

  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [ddi, setDdi] = useState('+55');
  const [telefone, setTelefone] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [perfil, setPerfil] = useState<PerfilAtivo>('passageiro');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const formatarTelefone = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    if (n.length <= 2) return n;
    if (n.length <= 7) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
    return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  };

  const formatarCpf = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    if (n.length <= 3) return n;
    if (n.length <= 6) return `${n.slice(0, 3)}.${n.slice(3)}`;
    if (n.length <= 9) return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`;
    return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}`;
  };

  const handleCriar = async () => {
    setErro('');
    const cpfNums = cpf.replace(/\D/g, '');
    if (!nome.trim() || !cpfNums || !email.trim() || !telefone || !senha) {
      setErro('Preencha todos os campos obrigatórios.');
      return;
    }
    if (cpfNums.length !== 11) {
      setErro('CPF inválido.');
      return;
    }
    if (senha !== confirmar) {
      setErro('As senhas não coincidem.');
      return;
    }
    if (senha.length < 6) {
      setErro('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    setCarregando(true);
    try {
      await cadastrar({
        nome: nome.trim(),
        cpf: cpfNums,
        email: email.trim().toLowerCase(),
        telefone: `${ddi}${telefone.replace(/\D/g, '')}`,
        senha,
        cidadeId,
        perfil,
      });
    } catch (e: any) {
      setErro(e?.response?.data?.message ?? 'Erro ao criar conta. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.BACKGROUND }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        <TouchableOpacity style={styles.voltarBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.voltarTxt}>← Voltar</Text>
        </TouchableOpacity>

        <Text style={styles.titulo}>Criar conta</Text>
        <Text style={styles.sub}>Preencha seus dados para começar</Text>

        <View style={styles.cidadeChip}>
          <Text style={styles.cidadeChipTxt}>📌 {cidadeNome} — {estadoNome}</Text>
        </View>

        {/* Seletor de perfil */}
        <View style={styles.grupo}>
          <Text style={styles.label}>Tipo de conta</Text>
          <View style={styles.perfilRow}>
            <TouchableOpacity
              style={[styles.perfilCard, perfil === 'passageiro' && styles.perfilCardAtivo]}
              onPress={() => setPerfil('passageiro')} activeOpacity={0.8}
            >
              <Text style={styles.perfilEmoji}>🧑</Text>
              <Text style={[styles.perfilTxt, perfil === 'passageiro' && styles.perfilTxtAtivo]}>Passageiro</Text>
              <Text style={styles.perfilDesc}>Solicitar corridas</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.perfilCard, perfil === 'motorista' && styles.perfilCardAtivo]}
              onPress={() => setPerfil('motorista')} activeOpacity={0.8}
            >
              <Text style={styles.perfilEmoji}>🚗</Text>
              <Text style={[styles.perfilTxt, perfil === 'motorista' && styles.perfilTxtAtivo]}>Motorista</Text>
              <Text style={styles.perfilDesc}>Realizar corridas</Text>
            </TouchableOpacity>
          </View>
        </View>

        {erro ? <View style={styles.erroBox}><Text style={styles.erroTxt}>{erro}</Text></View> : null}

        <View style={styles.grupo}>
          <Text style={styles.label}>Nome completo</Text>
          <TextInput style={styles.input} placeholder="Seu nome completo" placeholderTextColor={COLORS.TEXT_PLACEHOLDER} value={nome} onChangeText={setNome} />
        </View>

        <View style={styles.grupo}>
          <Text style={styles.label}>CPF</Text>
          <TextInput
            style={styles.input} placeholder="000.000.000-00" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
            value={cpf} onChangeText={v => setCpf(formatarCpf(v))} keyboardType="numeric"
          />
        </View>

        <View style={styles.grupo}>
          <Text style={styles.label}>E-mail</Text>
          <TextInput
            style={styles.input} placeholder="email@exemplo.com" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
            value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
          />
        </View>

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

        <View style={styles.grupo}>
          <Text style={styles.label}>Senha</Text>
          <TextInput
            style={styles.input} placeholder="Mínimo 6 caracteres" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
            value={senha} onChangeText={setSenha} secureTextEntry
          />
        </View>

        <View style={styles.grupo}>
          <Text style={styles.label}>Confirmar senha</Text>
          <TextInput
            style={styles.input} placeholder="Repita sua senha" placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
            value={confirmar} onChangeText={setConfirmar} secureTextEntry
          />
        </View>

        <TouchableOpacity style={styles.btnPrimario} onPress={handleCriar} disabled={carregando} activeOpacity={0.85}>
          {carregando ? <ActivityIndicator color={COLORS.WHITE} /> : <Text style={styles.btnPrimarioTxt}>Criar conta</Text>}
        </TouchableOpacity>

        <Text style={styles.rodape}>
          Ao criar sua conta, você concorda com os Termos de Uso e Política de Privacidade da TechDriver.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 40 },
  voltarBtn: { marginBottom: 16 },
  voltarTxt: { fontSize: 15, color: COLORS.PRIMARY, fontWeight: '600' },
  titulo: { fontSize: 24, fontWeight: '800', color: COLORS.DARK },
  sub: { fontSize: 14, color: COLORS.TEXT_SECONDARY, marginTop: 4, marginBottom: 16 },

  cidadeChip: {
    alignSelf: 'flex-start', backgroundColor: COLORS.PRIMARY_LIGHT, paddingVertical: 6,
    paddingHorizontal: 14, borderRadius: 20, marginBottom: 20,
  },
  cidadeChipTxt: { fontSize: 13, color: COLORS.PRIMARY, fontWeight: '600' },

  perfilRow: { flexDirection: 'row', gap: 12 },
  perfilCard: {
    flex: 1, backgroundColor: COLORS.WHITE, borderRadius: 14, borderWidth: 2,
    borderColor: COLORS.BORDER, padding: 16, alignItems: 'center', gap: 4,
  },
  perfilCardAtivo: { borderColor: COLORS.PRIMARY, backgroundColor: COLORS.PRIMARY_LIGHT },
  perfilEmoji: { fontSize: 28, marginBottom: 4 },
  perfilTxt: { fontSize: 15, fontWeight: '700', color: COLORS.TEXT },
  perfilTxtAtivo: { color: COLORS.PRIMARY },
  perfilDesc: { fontSize: 12, color: COLORS.TEXT_SECONDARY },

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
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 12, fontSize: 15, textAlign: 'center', color: COLORS.TEXT,
  },
  phoneInput: {
    flex: 1, backgroundColor: COLORS.WHITE, borderWidth: 1, borderColor: COLORS.BORDER,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT,
  },

  btnPrimario: {
    backgroundColor: COLORS.PRIMARY, paddingVertical: 15, borderRadius: 14, alignItems: 'center', marginTop: 8,
  },
  btnPrimarioTxt: { color: COLORS.WHITE, fontSize: 16, fontWeight: '700' },
  rodape: { fontSize: 11, color: COLORS.TEXT_LIGHT, textAlign: 'center', marginTop: 20 },
});
