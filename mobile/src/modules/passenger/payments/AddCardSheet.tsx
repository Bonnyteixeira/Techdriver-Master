import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, Pressable, ActivityIndicator } from 'react-native';
import { initStripe, initPaymentSheet, presentPaymentSheet } from '@stripe/stripe-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { PassengerCardDto, PassengerCardTipo } from './payment.types';
import { cadastrarCartaoNoAparelho, SdkCartao } from './cadastroCartao';
import { ridePaymentService } from './ridePayment.service';

// P0-01 / TELA-17 — o app não tem mais campo de número/validade/CVV: o
// cartão é digitado na folha segura do SDK do gateway (Stripe PaymentSheet),
// com a chave pública que o servidor resolveu para a cidade (CAP-02/CAP-03).
// O backend só recebe o id do SetupIntent confirmado.
const sdkStripe: SdkCartao = {
  initStripe: (p) => initStripe(p),
  initPaymentSheet: async (p) => {
    const r = await initPaymentSheet(p);
    return { error: r.error ? { code: String(r.error.code), message: r.error.message } : undefined };
  },
  presentPaymentSheet: async () => {
    const r = await presentPaymentSheet();
    return { error: r.error ? { code: String(r.error.code), message: r.error.message } : undefined };
  },
};

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: (cartao: PassengerCardDto) => void;
}

export default function AddCardSheet({ visible, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  useHideStatusBarOnVisible(visible);

  const [tipo, setTipo] = useState<PassengerCardTipo>('CREDITO');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (!visible) { setTipo('CREDITO'); setError(null); setSaving(false); } }, [visible]);
  const handleClose = () => { if (!saving) onClose(); };

  const handleContinuar = async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    const r = await cadastrarCartaoNoAparelho(sdkStripe, ridePaymentService, { tipo });
    setSaving(false);
    if (r.ok) { onSaved(r.cartao); return; }
    if (!r.cancelado) setError(r.erro);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={s.backdrop} onPress={handleClose} />
      <View style={s.sheetWrap}>
        <View style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.headerTitle}>Adicionar cartão</Text>

          <View style={s.typeGrid}>
            <TouchableOpacity
              style={[s.typeBtn, tipo === 'CREDITO' && { backgroundColor: colors.turquoise }]}
              onPress={() => setTipo('CREDITO')}
              activeOpacity={0.8}
            >
              <Text style={[s.typeBtnText, tipo === 'CREDITO' && { color: colors.white, fontWeight: '700' }]}>Cartão de Crédito</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.typeBtn, tipo === 'DEBITO' && { backgroundColor: colors.turquoise }]}
              onPress={() => setTipo('DEBITO')}
              activeOpacity={0.8}
            >
              <Text style={[s.typeBtnText, tipo === 'DEBITO' && { color: colors.white, fontWeight: '700' }]}>Cartão de Débito</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.infoText}>
            Você vai digitar os dados do cartão na tela segura do nosso parceiro de pagamentos. O número e o CVV não passam pelo aplicativo nem pelos nossos servidores — guardamos só a bandeira e os 4 últimos dígitos.
          </Text>
          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <View style={s.actionsRow}>
            <TouchableOpacity style={s.cancelBtn} onPress={handleClose} activeOpacity={0.8} disabled={saving}>
              <Text style={s.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.7 }]} onPress={handleContinuar} activeOpacity={0.85} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.black} /> : <Text style={s.saveBtnText}>Continuar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    sheet: {
      backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
      paddingHorizontal: 22, paddingTop: 10, paddingBottom: 28,
      shadowColor: '#000', shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 12,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 16 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 20 },
    typeGrid: { flexDirection: 'row', gap: 8 },
    typeBtn: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
    typeBtnText: { fontSize: 13, color: c.authTextSecondary, fontWeight: '600' },
    errorText: { fontSize: 12, color: c.error, marginTop: 10 },
    infoText: { fontSize: 11.5, color: c.authTextSecondary, lineHeight: 17, marginTop: 18, marginBottom: 6 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.authSurface + 'A8' },
    cancelBtnText: { fontSize: 14, fontWeight: '600', color: c.authTextSecondary },
    saveBtn: { flex: 2, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.turquoise },
    saveBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
