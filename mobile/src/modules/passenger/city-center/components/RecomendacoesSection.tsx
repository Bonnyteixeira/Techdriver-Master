import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Lightbulb } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';
import { UrbanEvent, MobilidadeAvaliacao, WeatherData } from '../city-center.service';

interface Props {
  eventos: UrbanEvent[];
  mobilidade: MobilidadeAvaliacao[];
  weather: WeatherData | null;
  colors: ThemeColors;
}

// Nunca reaproveita o texto de Insights Urbanos do Painel Master (tom
// administrativo, ex. "considere reforço de motoristas") — as recomendações
// aqui são derivadas no app, a partir dos mesmos dados reais já carregados
// nas seções acima, com tom voltado ao passageiro.
function montarRecomendacoes(eventos: UrbanEvent[], mobilidade: MobilidadeAvaliacao[], weather: WeatherData | null): string[] {
  const dicas: string[] = [];

  const hoje = new Date().toDateString();
  eventos
    .filter((e) => new Date(e.dataInicio).toDateString() === hoje && (e.impactoEsperado === 'ALTO' || e.impactoEsperado === 'MUITO_ALTO'))
    .forEach((e) => dicas.push(`Evento "${e.nome}" hoje${e.local ? ` em ${e.local}` : ''} — espere maior movimento na região.`));

  mobilidade
    .filter((r) => r.nivelCongestionamento === 'INTENSO')
    .forEach((r) => dicas.push(`Trânsito intenso na rota "${r.nome}" — considere sair mais cedo.`));

  if (weather?.chuvaProvavel) dicas.push('Chuva prevista — corridas podem demorar um pouco mais que o normal.');

  return dicas;
}

export default function RecomendacoesSection({ eventos, mobilidade, weather, colors }: Props) {
  const s = createStyles(colors);
  const dicas = useMemo(() => montarRecomendacoes(eventos, mobilidade, weather), [eventos, mobilidade, weather]);

  if (dicas.length === 0) return null;

  return (
    <View style={s.card}>
      <View style={s.headerRow}><Lightbulb size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Recomendações da Cidade</Text></View>
      {dicas.map((dica, i) => (
        <View key={i} style={[s.row, i < dicas.length - 1 && s.rowBorder]}>
          <Text style={s.bullet}>💡</Text>
          <Text style={s.text}>{dica}</Text>
        </View>
      ))}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    headerTitle: { fontSize: 12, fontWeight: '700', color: c.text, textTransform: 'uppercase', letterSpacing: 0.6 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10 },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    bullet: { fontSize: 14 },
    text: { flex: 1, fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18 },
  });
}
