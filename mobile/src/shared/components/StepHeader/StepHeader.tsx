import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';

interface Props {
  current: number;
  total: number;
  onBack?: () => void;
}

function createDotStyles(c: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    circle: {
      width: 32, height: 32, borderRadius: 16,
      borderWidth: 1.5, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.authSurface,
    },
    circleActive: { borderColor: c.turquoise, backgroundColor: c.turquoise },
    circleDone: { borderColor: c.turquoise, backgroundColor: 'transparent' },
    num: { fontSize: 13, fontWeight: '600', color: c.authTextSecondary },
    numActive: { color: c.text },
    line: { flex: 1, height: 1.5, backgroundColor: c.authBorder, marginHorizontal: 4 },
    lineDone: { backgroundColor: c.turquoise },
  });
}

function StepDots({ current, total }: { current: number; total: number }) {
  const { colors } = useTheme();
  const dots = createDotStyles(colors);

  return (
    <View style={dots.row}>
      {Array.from({ length: total }, (_, i) => {
        const step = i + 1;
        const done = step < current;
        const active = step === current;
        return (
          <React.Fragment key={step}>
            <View style={[dots.circle, active && dots.circleActive, done && dots.circleDone]}>
              <Text style={[dots.num, (active || done) && dots.numActive]}>
                {step}
              </Text>
            </View>
            {step < total && (
              <View style={[dots.line, done && dots.lineDone]} />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

export default function StepHeader({ current, total, onBack }: Props) {
  const { colors } = useTheme();

  return (
    <View style={styles.wrap}>
      {onBack && (
        <TouchableOpacity
          onPress={onBack}
          activeOpacity={0.8}
          style={[styles.back, { backgroundColor: colors.authSurface + 'CC', borderColor: colors.authBorder }]}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Voltar para a etapa anterior"
        >
          <Text style={[styles.backChevron, { color: colors.text }]}>‹</Text>
          <Text style={[styles.backLabel, { color: colors.text }]}>Voltar</Text>
        </TouchableOpacity>
      )}
      <StepDots current={current} total={total} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: 4 },
  // Botão de voltar visível (pílula com seta + rótulo) — antes era só um "<"
  // fino de 22px, fácil de não enxergar; o usuário precisa de um alvo claro
  // pra corrigir dados de uma etapa anterior sem sair do cadastro.
  back: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  backChevron: { fontSize: 22, fontWeight: '400', lineHeight: 24, marginTop: -2 },
  backLabel: { fontSize: 13.5, fontWeight: '700' },
});
