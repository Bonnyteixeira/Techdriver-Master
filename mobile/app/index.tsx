import { useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../hooks/useAuth';
import { CORES } from '../constants/cores';
import { TAMANHOS } from '../constants/tamanhos';

export default function Splash() {
  const { usuario, carregando } = useAuth();

  // Animação do logo
  const escala = new Animated.Value(0.7);
  const opacidade = new Animated.Value(0);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(escala, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
      Animated.timing(opacidade, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  useEffect(() => {
    if (carregando) return;

    const timer = setTimeout(() => {
      if (usuario) {
        router.replace('/(tabs)');
      } else {
        router.replace('/(auth)/boas-vindas');
      }
    }, 2200);

    return () => clearTimeout(timer);
  }, [usuario, carregando]);

  return (
    <LinearGradient
      colors={CORES.GRADIENTE_SPLASH}
      style={estilos.container}
    >
      <StatusBar style="light" />

      <Animated.View
        style={[
          estilos.logoWrapper,
          { transform: [{ scale: escala }], opacity: opacidade },
        ]}
      >
        {/* Ícone — Pin com volante */}
        <View style={estilos.pinOuter}>
          <View style={estilos.pinInner}>
            {/* Círculo do volante */}
            <View style={estilos.volante} />
            {/* Raios do volante */}
            <View style={[estilos.raio, estilos.raioH]} />
            <View style={[estilos.raio, estilos.raioV]} />
          </View>
          {/* Ponta do pin */}
          <View style={estilos.pinPonta} />
        </View>

        {/* Nome */}
        <Text style={estilos.titulo}>
          <Text style={estilos.tech}>Tech</Text>
          <Text style={estilos.driver}>Driver</Text>
        </Text>

        {/* Slogan */}
        <Text style={estilos.slogan}>MOBILIDADE E CONFIANÇA</Text>
      </Animated.View>
    </LinearGradient>
  );
}

const estilos = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CORES.ESCURO,
  },
  logoWrapper: {
    alignItems: 'center',
    gap: TAMANHOS.MD,
  },

  // ── Pin (localização) com volante ──────────────────────────────────────────
  pinOuter: {
    alignItems: 'center',
  },
  pinInner: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: CORES.PRIMARIO,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: CORES.PRIMARIO,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  volante: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 5,
    borderColor: CORES.ESCURO,
    position: 'absolute',
  },
  raio: {
    position: 'absolute',
    backgroundColor: CORES.ESCURO,
    borderRadius: 3,
  },
  raioH: {
    width: 38,
    height: 5,
  },
  raioV: {
    width: 5,
    height: 38,
  },
  pinPonta: {
    width: 0,
    height: 0,
    borderLeftWidth: 12,
    borderRightWidth: 12,
    borderTopWidth: 20,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: CORES.PRIMARIO,
    marginTop: -2,
  },

  // ── Texto ──────────────────────────────────────────────────────────────────
  titulo: {
    fontSize: TAMANHOS.FONTE_HERO,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginTop: TAMANHOS.SM,
  },
  tech: {
    color: CORES.PRIMARIO,
  },
  driver: {
    color: CORES.BRANCO,
  },
  slogan: {
    color: CORES.PRIMARIO,
    fontSize: TAMANHOS.FONTE_XS,
    letterSpacing: 5,
    fontWeight: '700',
    opacity: 0.9,
  },
});
