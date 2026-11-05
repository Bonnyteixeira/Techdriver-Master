import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { fareDisputeService, ContestacaoMotivo, MOTIVO_LABEL, parseValorContestado } from './fareDispute.service';

// P1-09 / TELA-34 — PASSENGER_FARE_DISPUTE: abrir contestação de valor.
// Prazo, teto do valor e "uma por corrida" são regras do servidor — a tela
// só mostra a mensagem que ele devolver.
const MOTIVOS = Object.keys(MOTIVO_LABEL) as ContestacaoMotivo[];

export default function FareDisputeScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [verificando, setVerificando] = useState(true);
  const [motivo, setMotivo] = useState<ContestacaoMotivo | null>(null);
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Já existe contestação desta corrida → vai direto ao acompanhamento.
  useEffect(() => {
    fareDisputeService.daCorrida(corridaId)
      .then((c) => { if (c) navigation.replace(Routes.PASSENGER_FARE_DISPUTE_DETAIL, { corridaId }); })
      .catch(() => undefined)
      .finally(() => setVerificando(false));
  }, [corridaId, navigation]);

  const enviar = async () => {
    setErro(null);
    if (!motivo) { setErro('Escolha o motivo da contestação.'); return; }
    if (descricao.trim().length < 10) { setErro('Descreva o problema com pelo menos 10 caracteres.'); return; }
    const valorContestado = parseValorContestado(valor);
    if (Number.isNaN(valorContestado)) { setErro('Valor inválido.'); return; }
    setEnviando(true);
    try {
      await fareDisputeService.abrir(corridaId, { motivo, descricao: descricao.trim(), ...(valorContestado != null ? { valorContestado } : {}) });
      navigation.replace(Routes.PASSENGER_FARE_DISPUTE_DETAIL, { corridaId });
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setErro(Array.isArray(msg) ? msg[0] : (msg ?? 'Não foi possível registrar a contestação agora.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <ScreenHeader title="Contestar valor" subtitle={`Corrida #${corridaId.slice(0, 8).toUpperCase()}`} onBack={() => navigation.goBack()} />

            {verificando ? (
              <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
            ) : (
              <>
                <Text style={s.info}>Você pode contestar o valor até 7 dias depois da corrida. A franquia analisa e, se for procedente, devolve o valor na sua carteira.</Text>

                <Text style={s.label}>Motivo</Text>
                <View style={s.chips}>
                  {MOTIVOS.map((m) => (
                    <TouchableOpacity key={m} style={[s.chip, motivo === m && s.chipAtivo]} onPress={() => setMotivo(m)} activeOpacity={0.75}>
                      <Text style={[s.chipText, motivo === m && s.chipTextAtivo]}>{MOTIVO_LABEL[m]}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={s.label}>O que aconteceu?</Text>
                <TextInput
                  style={[s.input, { minHeight: 96 }]}
                  value={descricao}
                  onChangeText={setDescricao}
                  placeholder="Conte o que foi cobrado errado"
                  placeholderTextColor={colors.authPlaceholder}
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                />

                <Text style={s.label}>Valor que você contesta (opcional)</Text>
                <TextInput
                  style={s.input}
                  value={valor}
                  onChangeText={setValor}
                  placeholder="Ex.: 12,50"
                  placeholderTextColor={colors.authPlaceholder}
                  keyboardType="decimal-pad"
                />

                {erro ? <Text style={s.erro}>{erro}</Text> : null}

                <TouchableOpacity style={[s.primaryBtn, enviando && { opacity: 0.6 }]} onPress={enviar} disabled={enviando} activeOpacity={0.85}>
                  {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Enviar contestação</Text>}
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginBottom: 16 },
    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, marginTop: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    chip: { borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 12, paddingVertical: 7 },
    chipAtivo: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    chipText: { fontSize: 12.5, color: textColor },
    chipTextAtivo: { color: c.black, fontWeight: '700' },
    input: {
      backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      padding: 12, color: textColor, fontSize: 14, marginBottom: 8,
    },
    erro: { fontSize: 13, color: c.error, marginVertical: 8 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
