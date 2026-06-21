import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { CORES } from '../../constants/cores';
import { TAMANHOS } from '../../constants/tamanhos';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo';
type Tamanho = 'sm' | 'md' | 'lg';

interface BotaoProps {
  titulo: string;
  onPress: () => void;
  variante?: Variante;
  tamanho?: Tamanho;
  carregando?: boolean;
  desabilitado?: boolean;
  icone?: React.ReactNode;
  estilo?: ViewStyle;
  estiloTexto?: TextStyle;
  larguraTotal?: boolean;
}

export function Botao({
  titulo,
  onPress,
  variante = 'primario',
  tamanho = 'md',
  carregando = false,
  desabilitado = false,
  icone,
  estilo,
  estiloTexto,
  larguraTotal = true,
}: BotaoProps) {
  const desabilitadoFinal = desabilitado || carregando;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={desabilitadoFinal}
      activeOpacity={0.8}
      style={[
        estilos.base,
        estilos[variante],
        estilos[`tamanho_${tamanho}`],
        larguraTotal && estilos.larguraTotal,
        desabilitadoFinal && estilos.desabilitado,
        estilo,
      ]}
    >
      {carregando ? (
        <ActivityIndicator
          color={variante === 'secundario' || variante === 'fantasma' ? CORES.PRIMARIO : CORES.BRANCO}
          size="small"
        />
      ) : (
        <>
          {icone}
          <Text
            style={[
              estilos.texto,
              estilos[`texto_${variante}`],
              estilos[`texto_tamanho_${tamanho}`],
              estiloTexto,
            ]}
          >
            {titulo}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const estilos = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: TAMANHOS.SM,
    borderRadius: TAMANHOS.RAIO_LG,
  },
  larguraTotal: {
    width: '100%',
  },

  // ── Variantes ──────────────────────────────────────────────────────────────
  primario: {
    backgroundColor: CORES.PRIMARIO,
  },
  secundario: {
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: CORES.PRIMARIO,
  },
  fantasma: {
    backgroundColor: 'transparent',
  },
  perigo: {
    backgroundColor: CORES.ERRO,
  },

  // ── Tamanhos ───────────────────────────────────────────────────────────────
  tamanho_sm: {
    height: TAMANHOS.ALTURA_BOTAO_SM,
    paddingHorizontal: TAMANHOS.MD,
  },
  tamanho_md: {
    height: TAMANHOS.ALTURA_BOTAO,
    paddingHorizontal: TAMANHOS.LG,
  },
  tamanho_lg: {
    height: 64,
    paddingHorizontal: TAMANHOS.XL,
  },

  // ── Estado desabilitado ────────────────────────────────────────────────────
  desabilitado: {
    opacity: 0.5,
  },

  // ── Texto ──────────────────────────────────────────────────────────────────
  texto: {
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  texto_primario:   { color: CORES.BRANCO },
  texto_secundario: { color: CORES.PRIMARIO },
  texto_fantasma:   { color: CORES.PRIMARIO },
  texto_perigo:     { color: CORES.BRANCO },

  texto_tamanho_sm: { fontSize: TAMANHOS.FONTE_SM },
  texto_tamanho_md: { fontSize: TAMANHOS.FONTE_BASE },
  texto_tamanho_lg: { fontSize: TAMANHOS.FONTE_MD },
});
