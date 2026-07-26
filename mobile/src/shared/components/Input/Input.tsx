import React, { useState } from 'react';
import { View, Text, TextInput, TextInputProps } from 'react-native';
import { useThemedStyles, useTheme } from '@shared/theme';
import { createInputStyles } from './Input.styles';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  dark?: boolean;
}

export default function Input({ label, error, dark = false, ...props }: InputProps) {
  const [focused, setFocused] = useState(false);
  const { colors } = useTheme();
  const inputStyles = useThemedStyles(createInputStyles);

  if (dark) {
    return (
      <View style={inputStyles.container}>
        {label && <Text style={inputStyles.labelDark}>{label}</Text>}
        <TextInput
          style={[
            inputStyles.inputDark,
            focused && inputStyles.inputDarkFocused,
            error && inputStyles.inputDarkError,
          ]}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholderTextColor={colors.authPlaceholder}
          {...props}
        />
        {error && <Text style={inputStyles.errorText}>{error}</Text>}
      </View>
    );
  }

  return (
    <View style={inputStyles.container}>
      {label && <Text style={inputStyles.label}>{label}</Text>}
      <TextInput
        style={[
          inputStyles.input,
          focused && inputStyles.inputFocused,
          error && inputStyles.inputError,
        ]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.textDisabled}
        {...props}
      />
      {error && <Text style={inputStyles.errorText}>{error}</Text>}
    </View>
  );
}
