import React, { useEffect, useState } from 'react';
import { Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import Modal from '@shared/components/Modal';
import { interpretarErroCancelamento } from '@modules/passenger/rides/cancelamentoBusca';
import {
  MOTIVOS_CANCELAMENTO_MOTORISTA, MOTIVOS_CANCELAMENTO_PASSAGEIRO, TEXTO_CANCELAMENTO_MOTORISTA,
  TaxaCancelamento, textoTaxaCancelamento,
} from './cancelamentoCorrida';

// TELA-23 (PASSENGER_CANCEL_RIDE_SHEET) / TELA-24 (DRIVER_CANCEL_RIDE_SHEET) —
// confirmação com motivo depois do aceite. O passageiro vê a taxa que o
// servidor cobraria agora (RN-055); o motorista vê que a corrida volta à busca
// (RN-056). Só fecha quando o servidor confirmou: falha fica visível aqui.
interface Props {
  visible: boolean;
  papel: 'PASSAGEIRO' | 'MOTORISTA';
  onClose: () => void;
  /** Envia o cancelamento com o motivo escolhido (vai em `descricao`). */
  confirmar: (motivo: string) => Promise<void>;
  /** RN-055 — só o passageiro consulta a taxa. */
  consultarTaxa?: () => Promise<TaxaCancelamento>;
}

export default function CancelarCorridaModal({ visible, papel, onClose, confirmar, consultarTaxa }: Props) {
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const [motivo, setMotivo] = useState<string | null>(null);
  // undefined = consultando; null = falhou (sem rede)
  const [taxa, setTaxa] = useState<TaxaCancelamento | null | undefined>(undefined);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setMotivo(null);
    setErro(null);
    if (!consultarTaxa) return;
    let vivo = true;
    setTaxa(undefined);
    consultarTaxa().then((t) => vivo && setTaxa(t)).catch(() => vivo && setTaxa(null));
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const motivos = papel === 'PASSAGEIRO' ? MOTIVOS_CANCELAMENTO_PASSAGEIRO : MOTIVOS_CANCELAMENTO_MOTORISTA;
  const mensagem = papel === 'MOTORISTA'
    ? TEXTO_CANCELAMENTO_MOTORISTA
    : taxa === undefined ? 'Consultando a taxa de cancelamento…' : textoTaxaCancelamento(taxa);

  const enviar = async () => {
    if (!motivo || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      await confirmar(motivo);
    } catch (err) {
      setErro(interpretarErroCancelamento(err).mensagem);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal
      visible={visible}
      title="Cancelar a corrida?"
      message={mensagem}
      onClose={onClose}
      onConfirm={motivo && !enviando ? enviar : undefined}
      confirmLabel="Cancelar corrida"
      cancelLabel="Voltar"
    >
      {motivos.map((m) => (
        <TouchableOpacity
          key={m}
          style={[s.opcao, motivo === m && s.opcaoSel]}
          onPress={() => setMotivo(m)}
          activeOpacity={0.8}
          accessibilityRole="radio"
          accessibilityState={{ selected: motivo === m }}
        >
          <Text style={[s.texto, motivo === m && s.textoSel]}>{m}</Text>
        </TouchableOpacity>
      ))}
      {enviando && <ActivityIndicator color={colors.turquoise} />}
      {erro && <Text style={s.erro}>{erro}</Text>}
    </Modal>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    opcao: { borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14, marginBottom: 8 },
    opcaoSel: { borderColor: c.turquoise, backgroundColor: c.turquoise + '1A' },
    texto: { fontSize: 13.5, color: c.authTextSecondary },
    textoSel: { color: textColor, fontWeight: '700' },
    erro: { fontSize: 13, color: c.error, marginTop: 6 },
  });
}
