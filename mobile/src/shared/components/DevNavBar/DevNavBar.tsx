import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface DevNavBarProps {
  label: string;
  onPrev?: () => void;
  onNext?: () => void;
}

export default function DevNavBar({ label, onPrev, onNext }: DevNavBarProps) {
  return (
    <View style={styles.bar}>
      <TouchableOpacity
        style={[styles.btn, !onPrev && styles.btnDisabled]}
        onPress={onPrev}
        disabled={!onPrev}
        activeOpacity={0.7}
      >
        <Text style={styles.arrow}>‹</Text>
        <Text style={styles.btnText}>Voltar</Text>
      </TouchableOpacity>

      <Text style={styles.label}>{label}</Text>

      <TouchableOpacity
        style={[styles.btn, !onNext && styles.btnDisabled]}
        onPress={onNext}
        disabled={!onNext}
        activeOpacity={0.7}
      >
        <Text style={styles.btnText}>Próxima</Text>
        <Text style={styles.arrow}>›</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(245,166,35,0.9)',
    borderRadius: 8,
  },
  btnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  btnText: {
    color: '#000',
    fontSize: 13,
    fontWeight: '600',
  },
  arrow: {
    color: '#000',
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '700',
  },
  label: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    flex: 1,
  },
});
