import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { tipService, GorjetaDaCorrida, validarGorjeta, reais } from './tip.service';

// RN-067 / TELA-36 — PASSENGER_TIP: gorjeta ao motorista depois da corrida.
// 100% vai para o motorista. Hoje a gorjeta sai do saldo da carteira; Pix e
// cartão entram quando o roteador de pagamentos tiver a cobrança (Etapa 2) —
// a tela só oferece os métodos que o servidor diz estarem disponíveis.
export default function TipScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [cfg, setCfg] = useState<GorjetaDaCorrida | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [valor, setValor] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviada, setEnviada] = useState<number | null>(null);

  const carregar = () => {
    setCarregando(true);
    tipService.daCorrida(corridaId)
      .then((c) => { setCfg(c); setFalhou(false); })
      .catch(() => setFalhou(true))
      .finally(() => setCarregando(false));
  };
  useEffect(carregar, [corridaId]);

  const enviar = async () => {
    if (!cfg) return;
    setErro(null);
    const v = validarGorjeta(valor, cfg);
    if ('erro' in v) { setErro(v.erro); return; }
    setEnviando(true);
    try {
      const g = await tipService.dar(corridaId, v.valor, 'CARTEIRA');
      setEnviada(Number(g.valor));
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setErro(Array.isArray(msg) ? msg[0] : (msg ?? 'Não foi possível enviar a gorjeta agora.'));
    } finally {
      setEnviando(false);
    }
  };

  const carteiraDisponivel = !!cfg?.metodosDisponiveis.includes('CARTEIRA');

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <ScreenHeader title="Gorjeta" subtitle={`Corrida #${corridaId.slice(0, 8).toUpperCase()}`} onBack={() => navigation.goBack()} />

            {carregando ? (
              <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
            ) : falhou || !cfg ? (
              <View style={s.box}>
                <Text style={s.info}>Não foi possível carregar a gorjeta desta corrida.</Text>
                <TouchableOpacity style={s.primaryBtn} onPress={carregar} activeOpacity={0.85}>
                  <Text style={s.primaryBtnText}>Tentar novamente</Text>
                </TouchableOpacity>
              </View>
            ) : enviada != null || cfg.gorjeta ? (
              <View style={s.box}>
                <Text style={s.titulo}>Obrigado!</Text>
                <Text style={s.info}>Sua gorjeta de {reais(enviada ?? Number(cfg.gorjeta!.valor))} foi enviada. O valor vai inteiro para o motorista.</Text>
                <TouchableOpacity style={s.primaryBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
                  <Text style={s.primaryBtnText}>Voltar</Text>
                </TouchableOpacity>
              </View>
            ) : !cfg.podeDar ? (
              <View style={s.box}><Text style={s.info}>{cfg.motivoIndisponivel}</Text></View>
            ) : !carteiraDisponivel ? (
              <View style={s.box}><Text style={s.info}>Gorjeta indisponível no momento.</Text></View>
            ) : (
              <>
                <Text style={s.info}>
                  100% da gorjeta vai para o motorista — a plataforma não fica com nada. O valor sai do saldo da sua carteira
                  (disponível {reais(cfg.saldoCarteira)}).
                </Text>

                <Text style={s.label}>Valor</Text>
                <View style={s.chips}>
                  {cfg.sugestoes.map((v) => {
                    const ativo = valor === String(v);
                    return (
                      <TouchableOpacity key={v} style={[s.chip, ativo && s.chipAtivo]} onPress={() => setValor(String(v))} activeOpacity={0.75}>
                        <Text style={[s.chipText, ativo && s.chipTextAtivo]}>{reais(v)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={s.input}
                  value={valor}
                  onChangeText={setValor}
                  placeholder={`Outro valor (${reais(cfg.minimo)} a ${reais(cfg.maximo)})`}
                  placeholderTextColor={colors.authPlaceholder}
                  keyboardType="decimal-pad"
                />

                {erro ? <Text style={s.erro}>{erro}</Text> : null}

                <TouchableOpacity style={[s.primaryBtn, enviando && { opacity: 0.6 }]} onPress={enviar} disabled={enviando} activeOpacity={0.85}>
                  {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Enviar gorjeta</Text>}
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
    box: { alignItems: 'center', paddingVertical: 32, gap: 12 },
    titulo: { fontSize: 20, fontWeight: '800', color: textColor },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginBottom: 16, textAlign: 'left' },
    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, marginTop: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    chip: { borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 14, paddingVertical: 8 },
    chipAtivo: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    chipText: { fontSize: 13, color: textColor },
    chipTextAtivo: { color: c.black, fontWeight: '700' },
    input: {
      backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      padding: 12, color: textColor, fontSize: 14, marginBottom: 8,
    },
    erro: { fontSize: 13, color: c.error, marginVertical: 8 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', marginTop: 12 },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
