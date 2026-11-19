import React, { forwardRef, useState } from 'react';
import { View, Text, TextInput, TextInputProps } from 'react-native';
import { useThemedStyles, useTheme } from '@shared/theme';
import { createInputStyles } from './Input.styles';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  dark?: boolean;
  /** Campo obrigatório: asterisco vermelho no rótulo (e "obrigatório" no leitor de tela). */
  required?: boolean;
}

// forwardRef: necessário pra fluxo de foco entre campos (ex.: "next" no
// teclado do e-mail pulando pro campo de senha) — sem isso não dá pra
// chamar .focus() de fora do componente.
const Input = forwardRef<TextInput, InputProps>(function Input({ label, error, dark = false, required = false, style, ...props }, ref) {
  const [focused, setFocused] = useState(false);
  const { colors } = useTheme();
  const inputStyles = useThemedStyles(createInputStyles);
  const rotulo = (estilo: object) => label ? (
    <Text style={estilo} accessibilityLabel={required ? `${label}, obrigatório` : label}>
      {label}{required ? <Text style={{ color: colors.error }}> *</Text> : null}
    </Text>
  ) : null;
  const a11yLabel = props.accessibilityLabel ?? (label ? (required ? `${label}, obrigatório` : label) : undefined);

  // Achado real: `style` entrava só via {...props} DEPOIS do array de estilo
  // base, então qualquer chamador que passasse `style` (ex.: padding extra
  // pra caber um ícone) sobrescrevia fundo/borda/sombra inteiros em vez de
  // mesclar. Agora `style` sempre é o ÚLTIMO item do array — mescla por cima
  // do estado base (focado/erro) sem apagar nada.
  if (dark) {
    return (
      <View style={inputStyles.container}>
        {rotulo(inputStyles.labelDark)}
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
          accessibilityLabel={a11yLabel}
        />
        {error && <Text style={inputStyles.errorText}>{error}</Text>}
      </View>
    );
  }

  return (
    <View style={inputStyles.container}>
      {rotulo(inputStyles.label)}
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
        accessibilityLabel={a11yLabel}
      />
      {error && <Text style={inputStyles.errorText}>{error}</Text>}
    </View>
  );
});

export default Input;
