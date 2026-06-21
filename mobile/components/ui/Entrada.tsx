import React, { useState } from 'react';
import {
  View,
  TextInput,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInputProps,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CORES } from '../../constants/cores';
import { TAMANHOS } from '../../constants/tamanhos';

interface EntradaProps extends TextInputProps {
  rotulo?: string;
  erro?: string;
  dica?: string;
  iconeEsquerda?: keyof typeof Ionicons.glyphMap;
  iconeDireita?: keyof typeof Ionicons.glyphMap;
  onPressIconeDireita?: () => void;
  containerEstilo?: ViewStyle;
  obrigatorio?: boolean;
}

export function Entrada({
  rotulo,
  erro,
  dica,
  iconeEsquerda,
  iconeDireita,
  onPressIconeDireita,
  containerEstilo,
  obrigatorio,
  secureTextEntry,
  ...props
}: EntradaProps) {
  const [focado, setFocado] = useState(false);
  const [senhaVisivel, setSenhaVisivel] = useState(false);

  const ehSenha = secureTextEntry;
  const ocultarTexto = ehSenha && !senhaVisivel;

  return (
    <View style={[estilos.container, containerEstilo]}>
      {rotulo && (
        <Text style={estilos.rotulo}>
          {rotulo}
          {obrigatorio && <Text style={estilos.obrigatorio}> *</Text>}
        </Text>
      )}

      <View
        style={[
          estilos.inputWrapper,
          focado && estilos.inputWrapperFocado,
          !!erro && estilos.inputWrapperErro,
        ]}
      >
        {iconeEsquerda && (
          <Ionicons
            name={iconeEsquerda}
            size={TAMANHOS.ICONE_SM}
            color={focado ? CORES.PRIMARIO : CORES.TEXTO_SUAVE}
            style={estilos.iconeEsquerda}
          />
        )}

        <TextInput
          style={[estilos.input, iconeEsquerda && estilos.inputComIconeEsq]}
          placeholderTextColor={CORES.TEXTO_SUAVE}
          onFocus={() => setFocado(true)}
          onBlur={() => setFocado(false)}
          secureTextEntry={ocultarTexto}
          {...props}
        />

        {ehSenha ? (
          <TouchableOpacity
            onPress={() => setSenhaVisivel(!senhaVisivel)}
            style={estilos.iconeDireita}
          >
            <Ionicons
              name={senhaVisivel ? 'eye-off-outline' : 'eye-outline'}
              size={TAMANHOS.ICONE_SM}
              color={CORES.TEXTO_SUAVE}
            />
          </TouchableOpacity>
        ) : iconeDireita ? (
          <TouchableOpacity
            onPress={onPressIconeDireita}
            style={estilos.iconeDireita}
          >
            <Ionicons
              name={iconeDireita}
              size={TAMANHOS.ICONE_SM}
              color={CORES.TEXTO_SUAVE}
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {erro && <Text style={estilos.erro}>{erro}</Text>}
      {dica && !erro && <Text style={estilos.dica}>{dica}</Text>}
    </View>
  );
}

const estilos = StyleSheet.create({
  container: {
    gap: TAMANHOS.XS,
  },
  rotulo: {
    fontSize: TAMANHOS.FONTE_SM,
    fontWeight: '600',
    color: CORES.TEXTO,
  },
  obrigatorio: {
    color: CORES.ERRO,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAMANHOS.ALTURA_INPUT,
    backgroundColor: CORES.FUNDO_INPUT,
    borderRadius: TAMANHOS.RAIO_MD,
    borderWidth: 1.5,
    borderColor: CORES.BORDA,
    overflow: 'hidden',
  },
  inputWrapperFocado: {
    borderColor: CORES.PRIMARIO,
    backgroundColor: CORES.BRANCO,
  },
  inputWrapperErro: {
    borderColor: CORES.ERRO,
  },
  iconeEsquerda: {
    marginLeft: TAMANHOS.MD,
  },
  iconeDireita: {
    padding: TAMANHOS.MD,
  },
  input: {
    flex: 1,
    height: '100%',
    paddingHorizontal: TAMANHOS.MD,
    fontSize: TAMANHOS.FONTE_BASE,
    color: CORES.TEXTO,
  },
  inputComIconeEsq: {
    paddingLeft: TAMANHOS.SM,
  },
  erro: {
    fontSize: TAMANHOS.FONTE_XS,
    color: CORES.ERRO,
    marginTop: 2,
  },
  dica: {
    fontSize: TAMANHOS.FONTE_XS,
    color: CORES.TEXTO_SUAVE,
    marginTop: 2,
  },
});
