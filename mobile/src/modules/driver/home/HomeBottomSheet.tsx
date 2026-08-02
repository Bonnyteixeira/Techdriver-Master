import React, { useRef } from 'react';
import { Animated, Dimensions, PanResponder, StyleSheet, View } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';

// Card suspenso do rodapé — arrasta o puxador (ou toca nele) pra abrir/
// recolher. A posição (translateY) é dona do HomeScreen, não deste
// componente — outros elementos da tela (o toggle Online/Offline) precisam
// acompanhar essa mesma posição, então o estado não pode viver isolado aqui.
export const SCREEN_HEIGHT = Dimensions.get('window').height;
export const SHEET_HEIGHT = Math.min(420, SCREEN_HEIGHT * 0.5);
export const PEEK_HEIGHT = 90; // altura visível recolhido — só o puxador + respiro (stats, sem o toggle)
export const MAX_TRANSLATE = SHEET_HEIGHT - PEEK_HEIGHT;

export function useDraggableSheet() {
  const translateY = useRef(new Animated.Value(MAX_TRANSLATE)).current;
  const expandedRef = useRef(false);

  const snapTo = (expanded: boolean) => {
    expandedRef.current = expanded;
    Animated.spring(translateY, {
      toValue: expanded ? 0 : MAX_TRANSLATE,
      useNativeDriver: true,
      friction: 9,
      tension: 65,
    }).start();
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        // Interrompe qualquer spring ainda em andamento — sem isso, agarrar o
        // sheet no meio da animação de abrir deixava o valor nativo e o
        // "base" calculado aqui fora de sincronia, e o gesto de recolher
        // parecia não fazer nada.
        translateY.stopAnimation();
      },
      onPanResponderMove: (_evt, gesture) => {
        const base = expandedRef.current ? 0 : MAX_TRANSLATE;
        const next = Math.max(0, Math.min(MAX_TRANSLATE, base + gesture.dy));
        translateY.setValue(next);
      },
      onPanResponderRelease: (_evt, gesture) => {
        // Gesto quase parado (toque, não arrasto) — alterna direto, não
        // depende de distância/velocidade.
        if (Math.abs(gesture.dy) < 8 && Math.abs(gesture.dx) < 8) {
          snapTo(!expandedRef.current);
          return;
        }
        const base = expandedRef.current ? 0 : MAX_TRANSLATE;
        const finalPos = Math.max(0, Math.min(MAX_TRANSLATE, base + gesture.dy));
        // Velocidade decide primeiro (gesto rápido pra cima/baixo); sem
        // velocidade suficiente, decide pela metade do curso percorrido.
        let shouldExpand: boolean;
        if (gesture.vy < -0.3) shouldExpand = true;
        else if (gesture.vy > 0.3) shouldExpand = false;
        else shouldExpand = finalPos < MAX_TRANSLATE / 2;
        snapTo(shouldExpand);
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  return { translateY, panHandlers: responder.panHandlers };
}

interface HomeBottomSheetProps {
  translateY: Animated.Value;
  panHandlers: ReturnType<typeof PanResponder.create>['panHandlers'];
  children: React.ReactNode;
}

export default function HomeBottomSheet({ translateY, panHandlers, children }: HomeBottomSheetProps) {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  return (
    <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
      <View {...panHandlers} style={styles.handleArea} hitSlop={{ top: 10, bottom: 10, left: 20, right: 20 }}>
        <View style={styles.handle} />
      </View>
      {children}
    </Animated.View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    sheet: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: SHEET_HEIGHT,
      backgroundColor: c.authBg,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      borderTopWidth: 1,
      borderColor: c.authBorder,
      zIndex: 5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 10,
    },
    handleArea: {
      paddingTop: 10,
      paddingBottom: 6,
      alignItems: 'center',
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: c.authBorder,
    },
  });
}
