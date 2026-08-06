import React from 'react';
import { Dimensions, ImageBackground, StyleSheet } from 'react-native';
import { useTheme } from '@shared/theme';

// Fundo ilustrado (Background-Dark/Light/Gold.png) atrás das telas de
// formulário/menu do motorista (Perfil, Documentos, Bancário, Veículo,
// Ganhos etc.) — troca junto com o tema ativo via `useTheme()`. Só troca o
// fundo: o próprio conteúdo da tela continua responsável por seus cards/
// formulários — este componente não sabe nada sobre eles, só desenha a
// imagem atrás e deixa `children` por cima. Telas com mapa ao vivo (Home,
// fluxo de corrida) não usam isto — a imagem estática atrás de um mapa não
// faz sentido.
//
// A logomarca TechDriver nas 3 imagens (dark/light/gold) fica sempre na
// mesma faixa vertical — aproximadamente 8%–19% da altura da imagem (medido
// diretamente nos PNGs, mesma composição nos 3 temas). Telas cujo conteúdo
// começa colado no topo (o wizard de cadastro do motorista, por exemplo)
// devem reservar este espaço como paddingTop pra não cobrir a logo.
export const LOGO_SAFE_TOP = Dimensions.get('window').height * 0.16;

export default function ScreenBackground({ children }: { children: React.ReactNode }) {
  const { assets } = useTheme();
  return (
    <ImageBackground source={assets.background} style={styles.fill} resizeMode="cover">
      {children}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
