import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useThemedStyles } from '@shared/theme';
import { createCheckboxStyles } from './Checkbox.styles';

interface CheckboxProps {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  dark?: boolean;
  error?: string;
}

// Extraído da checkbox inline hoje duplicada em DriverContractScreen e
// PassengerTermsScreen (mesmo visual: quadrado 22x22, check turquesa).
// `children` (em vez de `label: string`) permite compor texto com trechos em
// destaque, ex.: `Li e aceito o <Text style={accent}>Contrato</Text>`.
export default function Checkbox({ checked, onToggle, children, dark = false, error }: CheckboxProps) {
  const s = useThemedStyles(createCheckboxStyles);
  const labelStyle = dark ? s.labelDark : s.label;

  return (
    <View>
      <TouchableOpacity style={s.row} onPress={onToggle} activeOpacity={0.7}>
        <View style={[s.box, checked && s.boxChecked, error && s.boxError]}>
          {checked && <Text style={s.check}>{'✓'}</Text>}
        </View>
        <Text style={labelStyle}>{children}</Text>
      </TouchableOpacity>
      {error && <Text style={s.errorText}>{error}</Text>}
    </View>
  );
}
