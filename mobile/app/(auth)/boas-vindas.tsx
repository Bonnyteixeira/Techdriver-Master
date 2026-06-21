import { View, Text, StyleSheet, Image } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Botao } from '../../components/ui/Botao';
import { CORES } from '../../constants/cores';
import { TAMANHOS } from '../../constants/tamanhos';

export default function BoasVindas() {
  return (
    <View style={estilos.container}>
      <StatusBar style="light" />

      {/* Topo — imagem / ilustração */}
      <LinearGradient colors={CORES.GRADIENTE_SPLASH} style={estilos.topo}>
        {/* Logo centralizado */}
        <View style={estilos.logoWrapper}>
          <View style={estilos.pinOuter}>
            <View style={estilos.pinInner}>
              <View style={estilos.volante} />
              <View style={[estilos.raio, estilos.raioH]} />
              <View style={[estilos.raio, estilos.raioV]} />
            </View>
            <View style={estilos.pinPonta} />
          </View>
          <Text style={estilos.titulo}>
            <Text style={estilos.tech}>Tech</Text>
            <Text style={estilos.driver}>Driver</Text>
          </Text>
          <Text style={estilos.slogan}>MOBILIDADE E CONFIANÇA</Text>
        </View>
      </LinearGradient>

      {/* Rodapé — botões de ação */}
      <View style={estilos.rodape}>
        <Text style={estilos.bemVindo}>Bem-vindo ao TechDriver</Text>
        <Text style={estilos.descricao}>
          Transporte urbano seguro e confiável onde você estiver.
        </Text>

        <View style={estilos.botoes}>
          <Botao
            titulo="Entrar"
            onPress={() => router.push('/(auth)/selecionar-cidade')}
            variante="primario"
          />
          <Botao
            titulo="Criar conta"
            onPress={() => router.push('/(auth)/cadastro')}
            variante="secundario"
          />
        </View>

        <Text style={estilos.termos}>
          Ao continuar, você concorda com nossos{' '}
          <Text style={estilos.link}>Termos de Uso</Text> e{' '}
          <Text style={estilos.link}>Política de Privacidade</Text>.
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CORES.BRANCO,
  },
  topo: {
    flex: 0.55,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrapper: {
    alignItems: 'center',
    gap: TAMANHOS.MD,
  },
  pinOuter: { alignItems: 'center' },
  pinInner: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: CORES.PRIMARIO,
    alignItems: 'center',
    justifyContent: 'center',
  },
  volante: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 5,
    borderColor: CORES.ESCURO,
    position: 'absolute',
  },
  raio: { position: 'absolute', backgroundColor: CORES.ESCURO, borderRadius: 3 },
  raioH: { width: 32, height: 5 },
  raioV: { width: 5, height: 32 },
  pinPonta: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 16,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: CORES.PRIMARIO,
    marginTop: -2,
  },
  titulo: { fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  tech: { color: CORES.PRIMARIO },
  driver: { color: CORES.BRANCO },
  slogan: {
    color: CORES.PRIMARIO,
    fontSize: TAMANHOS.FONTE_XS,
    letterSpacing: 5,
    fontWeight: '700',
  },
  rodape: {
    flex: 0.45,
    paddingHorizontal: TAMANHOS.LG,
    paddingTop: TAMANHOS.XL,
    gap: TAMANHOS.MD,
  },
  bemVindo: {
    fontSize: TAMANHOS.FONTE_XL,
    fontWeight: '800',
    color: CORES.TEXTO,
    textAlign: 'center',
  },
  descricao: {
    fontSize: TAMANHOS.FONTE_SM,
    color: CORES.TEXTO_SUAVE,
    textAlign: 'center',
    lineHeight: 20,
  },
  botoes: { gap: TAMANHOS.SM, marginTop: TAMANHOS.XS },
  termos: {
    fontSize: TAMANHOS.FONTE_XS,
    color: CORES.TEXTO_SUAVE,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: TAMANHOS.SM,
  },
  link: { color: CORES.PRIMARIO, fontWeight: '600' },
});
