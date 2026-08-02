import React, { forwardRef, useState } from 'react';
import { View, Text, TextInput, TextInputProps } from 'react-native';
import { useThemedStyles, useTheme } from '@shared/theme';
import { createInputStyles } from './Input.styles';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  dark?: boolean;
}

// forwardRef: necessário pra fluxo de foco entre campos (ex.: "next" no
// teclado do e-mail pulando pro campo de senha) — sem isso não dá pra
// chamar .focus() de fora do componente.
const Input = forwardRef<TextInput, InputProps>(function Input({ label, error, dark = false, style, ...props }, ref) {
  const [focused, setFocused] = useState(false);
  const { colors } = useTheme();
  const inputStyles = useThemedStyles(createInputStyles);

  // Achado real: `style` entrava só via {...props} DEPOIS do array de estilo
  // base, então qualquer chamador que passasse `style` (ex.: padding extra
  // pra caber um ícone) sobrescrevia fundo/borda/sombra inteiros em vez de
  // mesclar. Agora `style` sempre é o ÚLTIMO item do array — mescla por cima
  // do estado base (focado/erro) sem apagar nada.
  if (dark) {
    return (
      <View style={inputStyles.container}>
        {label && <Text style={inputStyles.labelDark}>{label}</Text>}
        <TextInput
          ref={ref}
          style={[
            inputStyles.inputDark,
            focused && inputStyles.inputDarkFocused,
            error && inputStyles.inputDarkError,
            style,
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
        ref={ref}
        style={[
          inputStyles.input,
          focused && inputStyles.inputFocused,
          error && inputStyles.inputError,
          style,
        ]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.textDisabled}
        {...props}
      />
      {error && <Text style={inputStyles.errorText}>{error}</Text>}
    </View>
  );
});

export default Input;
