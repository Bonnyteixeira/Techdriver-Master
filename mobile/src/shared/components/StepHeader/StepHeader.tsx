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
    row: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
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
          style={styles.back}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Text style={[styles.backText, { color: colors.text }]}>{'<'}</Text>
        </TouchableOpacity>
      )}
      <StepDots current={current} total={total} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: 4 },
  back: { marginBottom: 20 },
  backText: { fontSize: 22, fontWeight: '300' },
});
