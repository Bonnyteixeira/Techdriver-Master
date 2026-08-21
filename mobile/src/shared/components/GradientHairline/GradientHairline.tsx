import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@shared/theme';

interface Props {
  color?: string;
}

// Linha divisória em gradiente (transparente → cor → transparente) — separa
// seções sem desenhar uma caixa nem uma régua sólida de ponta a ponta.
// Extraída da Central de Aparência pro mesmo padrão valer em toda tela
// cardless (Segurança, e as próximas).
export default function GradientHairline({ color }: Props) {
  const { colors } = useTheme();
  const c = color ?? colors.authBorder;
  return (
    <LinearGradient
      colors={['transparent', c, 'transparent']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{ height: 1, marginVertical: 24 }}
    />
  );
}
