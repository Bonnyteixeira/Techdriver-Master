import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Platform, Alert,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainStackParamList } from '../../../core/navigation/MainNavigator';
import { COLORS } from '../../../core/theme/colors';
import { api } from '../../../core/api/axios';

type Props = NativeStackScreenProps<MainStackParamList, 'Avaliacao'>;

const ELOGIOS = ['Pontual', 'Educado', 'Dirigiu bem', 'Carro limpo', 'Boa conversa'];
const LABELS: Record<number, string> = { 1: 'Muito ruim', 2: 'Ruim', 3: 'Regular', 4: 'Bom', 5: 'Excelente' };

export function AvaliacaoScreen({ navigation, route }: Props) {
  const { motoristaNome } = route.params;
  const [nota, setNota] = useState(0);
  const [elogiosSel, setElogiosSel] = useState<string[]>([]);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);

  const toggle = (e: string) =>
    setElogiosSel(prev => prev.includes(e) ? prev.filter(x => x !== e) : [...prev, e]);

  const handleEnviar = async () => {
    if (nota === 0) return;
    setEnviando(true);
    try {
      await api.post('/ratings', {
        corridaId: route.params.corridaId,
        nota,
        elogios: elogiosSel,
        comentario: comentario.trim() || undefined,
      });
    } catch (e: any) {
      Alert.alert('Erro', e?.response?.data?.message ?? 'Não foi possível enviar a avaliação.');
    } finally {
      setEnviando(false);
      navigation.popToTop();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.handle} />

      <Text style={styles.titulo}>Como foi a corrida?</Text>
      <Text style={styles.sub}>Sua avaliação ajuda a melhorar o serviço</Text>

      {motoristaNome && (
        <View style={styles.motoristaCard}>
          <View style={styles.avatarCircle}><Text style={styles.avatarLetra}>{motoristaNome[0]}</Text></View>
          <Text style={styles.motoristaNome}>{motoristaNome}</Text>
        </View>
      )}

      {/* Estrelas */}
      <View style={styles.estrelasRow}>
        {[1,2,3,4,5].map(i => (
          <TouchableOpacity key={i} onPress={() => setNota(i)} activeOpacity={0.7}>
            <Text style={[styles.estrela, nota >= i && styles.estrelaAtiva]}>★</Text>
          </TouchableOpacity>
        ))}
      </View>
      {nota > 0 && <Text style={styles.notaLabel}>{LABELS[nota]}</Text>}

      {/* Elogios */}
      {nota >= 4 && (
        <View style={styles.elogiosRow}>
          {ELOGIOS.map(e => (
            <TouchableOpacity
              key={e}
              style={[styles.elogioChip, elogiosSel.includes(e) && styles.elogioChipAtivo]}
              onPress={() => toggle(e)} activeOpacity={0.8}
            >
              <Text style={[styles.elogioTxt, elogiosSel.includes(e) && { color: COLORS.WHITE }]}>{e}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <TextInput
        style={styles.comentario} placeholder="Deixe um comentário (opcional)..."
        placeholderTextColor={COLORS.TEXT_PLACEHOLDER} value={comentario}
        onChangeText={setComentario} multiline maxLength={200} textAlignVertical="top"
      />

      <View style={styles.btns}>
        <TouchableOpacity style={styles.btnPular} onPress={() => navigation.popToTop()}>
          <Text style={styles.btnPularTxt}>Pular</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btnEnviar, nota === 0 && styles.btnDesabilitado]}
          onPress={handleEnviar} disabled={enviando || nota === 0} activeOpacity={0.85}
        >
          {enviando ? <ActivityIndicator color={COLORS.WHITE} /> : <Text style={styles.btnEnviarTxt}>Enviar</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: COLORS.WHITE, padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 48 : 24,
  },
  handle: { width: 40, height: 4, backgroundColor: COLORS.BORDER, borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  titulo: { fontSize: 22, fontWeight: '800', color: COLORS.DARK, textAlign: 'center' },
  sub: { fontSize: 13, color: COLORS.TEXT_SECONDARY, textAlign: 'center', marginTop: 4, marginBottom: 20 },

  motoristaCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.BACKGROUND, borderRadius: 14, padding: 14, marginBottom: 20 },
  avatarCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.PRIMARY, alignItems: 'center', justifyContent: 'center' },
  avatarLetra: { fontSize: 20, fontWeight: '800', color: COLORS.WHITE },
  motoristaNome: { fontSize: 16, fontWeight: '700', color: COLORS.TEXT },

  estrelasRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 },
  estrela: { fontSize: 44, color: COLORS.BORDER },
  estrelaAtiva: { color: COLORS.WARNING },
  notaLabel: { fontSize: 16, fontWeight: '700', color: COLORS.WARNING, textAlign: 'center', marginBottom: 16 },

  elogiosRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  elogioChip: {
    paddingVertical: 7, paddingHorizontal: 14, borderRadius: 20,
    borderWidth: 1.5, borderColor: COLORS.BORDER, backgroundColor: COLORS.BACKGROUND,
  },
  elogioChipAtivo: { backgroundColor: COLORS.PRIMARY, borderColor: COLORS.PRIMARY },
  elogioTxt: { fontSize: 13, fontWeight: '600', color: COLORS.TEXT },

  comentario: {
    backgroundColor: COLORS.BACKGROUND, borderRadius: 12, borderWidth: 1, borderColor: COLORS.BORDER,
    padding: 14, fontSize: 14, color: COLORS.TEXT, height: 80, marginBottom: 20,
  },

  btns: { flexDirection: 'row', gap: 12, marginTop: 'auto' },
  btnPular: {
    flex: 1, height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.BORDER,
    alignItems: 'center', justifyContent: 'center',
  },
  btnPularTxt: { fontSize: 15, fontWeight: '700', color: COLORS.TEXT_SECONDARY },
  btnEnviar: {
    flex: 2, height: 52, borderRadius: 14, backgroundColor: COLORS.PRIMARY,
    alignItems: 'center', justifyContent: 'center',
  },
  btnEnviarTxt: { fontSize: 15, fontWeight: '700', color: COLORS.WHITE },
  btnDesabilitado: { opacity: 0.4 },
});
