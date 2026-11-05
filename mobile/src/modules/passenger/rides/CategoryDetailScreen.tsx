import React from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { RideServiceCategoryDto, RideDriverEtaDto } from '../types/rideRequest.types';
import { atributosDetalhados } from './categoryAttributes';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// TELA-15 / RN-077 — PASSENGER_CATEGORY_DETAIL: detalhe da categoria antes de
// escolher (foto, descrição, capacidade, bagagem, pet, agendamento) e o
// preço da cotação do servidor para o trajeto atual, quando já existe. Nada
// de preço por km/minuto: a fórmula da franquia não vai para o app (P2-08).
export default function CategoryDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { categoria, total, eta }: { categoria: RideServiceCategoryDto; total?: number | null; eta?: RideDriverEtaDto | null } = route.params;
  const imagem = categoria.mainImageUrl || categoria.imageUrl || categoria.iconUrl;

  const escolher = () => navigation.navigate({
    name: Routes.PASSENGER_RIDE_REQUEST, params: { categoriaEscolhida: categoria.id }, merge: true,
  });

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title={categoria.name} onBack={() => navigation.goBack()} />
          {imagem ? <Image source={{ uri: imagem }} style={s.imagem} resizeMode="contain" /> : null}
          {categoria.description ? <Text style={s.descricao}>{categoria.description}</Text> : null}

          {total != null && (
            <View style={s.card}>
              <Text style={s.label}>Valor para este trajeto</Text>
              <Text style={s.total}>{fmtBRL(total)}</Text>
              {eta !== undefined && (
                <Text style={s.info}>{eta ? `Motorista chega em ~${eta.minutos} min` : 'Sem motoristas por perto agora'}</Text>
              )}
            </View>
          )}

          <View style={s.card}>
            {atributosDetalhados(categoria).map((a) => (
              <View key={a.rotulo} style={s.linha}>
                <Text style={s.label}>{a.rotulo}</Text>
                <Text style={s.valor}>{a.valor}</Text>
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={s.footer}>
          <TouchableOpacity style={s.botao} onPress={escolher} activeOpacity={0.85}>
            <Text style={s.botaoTexto}>Escolher {categoria.name}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    imagem: { width: '100%', height: 140, marginBottom: 12 },
    descricao: { fontSize: 14, color: textColor, lineHeight: 20, marginBottom: 16 },
    card: { padding: 16, marginBottom: 14, backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder },
    linha: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
    label: { fontSize: 12, color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
    valor: { fontSize: 14, color: textColor, fontWeight: '600' },
    total: { fontSize: 24, fontWeight: '800', color: accentText, marginTop: 4 },
    info: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 4 },
    footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: c.authBorder, backgroundColor: c.authBg },
    botao: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
    botaoTexto: { fontSize: 16, fontWeight: '700', color: c.black },
  });
}
