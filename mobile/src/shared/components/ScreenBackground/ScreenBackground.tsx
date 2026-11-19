import React, { useContext, useMemo } from 'react';
import { Dimensions, ImageBackground, StyleSheet } from 'react-native';
import { ThemeContext } from '@shared/theme';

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

// Onde a logo TERMINA (19% + folga). Achado no teste no aparelho (2026-11-18):
// com só `paddingTop: LOGO_SAFE_TOP` dentro do ScrollView, o conteúdo começa
// abaixo da logo mas, ao rolar, passa POR CIMA dela. Telas roláveis devem
// começar a área de rolagem aqui (`style={{ marginTop: LOGO_CLIP_TOP }}` no
// ScrollView): o conteúdo some ao chegar na logo em vez de cobri-la.
export const LOGO_CLIP_TOP = Dimensions.get('window').height * 0.2;

// Correção Gold (relatado: "menu lateral do tema gold não dá pra ler os
// textos"): a imagem de fundo do Gold (Background-Gold.png) é clara/creme,
// igual à família "auth" do tema — mas os tokens genéricos (text/surface/
// card/border...) foram calibrados pro resto do app, que é escuro por
// design (ver comentário em themes/gold.ts). Toda tela que usa
// ScreenBackground renderiza POR CIMA dessa imagem clara, então texto claro
// sobre fundo claro = ilegível. Aqui, só pro tema Gold, substituímos os
// tokens genéricos pelos equivalentes "auth" (que já foram calibrados pra
// esse mesmo fundo claro) via um Context aninhado — conserta as ~80 telas
// que usam este componente de uma vez, sem tocar em cada uma. Em Dark/Light
// isto é um no-op: authBg=background, authText=text etc. já são idênticos
// nesses dois temas (ver themes/types.ts).
export default function ScreenBackground({ children }: { children: React.ReactNode }) {
  const ctx = useContext(ThemeContext);
  const { assets, theme, colors } = ctx;

  const patchedValue = useMemo(() => {
    if (theme !== 'gold') return ctx;
    return {
      ...ctx,
      colors: {
        ...colors,
        background: colors.authBg,
        backgroundSecondary: colors.authSurface,
        surface: colors.authSurface,
        surfaceSecondary: colors.authSurface,
        card: colors.authSurface,
        cardBorder: colors.authBorder,
        text: colors.authText,
        textSecondary: colors.authTextSecondary,
        textDisabled: colors.authPlaceholder,
        border: colors.authBorder,
        // Texto que normalmente usa a cor de acento (links, badges, valores
        // em destaque — `turquoiseText`/`starGoldText`, nunca `turquoise`/
        // `starGold` diretamente, que continuam dourados pra ícone/botão/
        // borda). Ver themes/types.ts.
        turquoiseText: colors.authText,
        starGoldText: colors.authText,
      },
    };
  }, [ctx, theme, colors]);

  return (
    <ThemeContext.Provider value={patchedValue}>
      <ImageBackground source={assets.background} style={styles.fill} resizeMode="cover">
        {children}
      </ImageBackground>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
