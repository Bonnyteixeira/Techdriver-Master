import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { maskCPF } from '@shared/utils/masks';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { PassengerCardTipo } from './payment.types';

function maskCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function maskExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 6);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export interface TokenizeCardInput {
  holderName: string;
  number: string;
  expiryMonth: string;
  expiryYear: string;
  ccv: string;
  holderDocument: string;
  tipo: PassengerCardTipo;
}

function validate(fields: { holderName: string; numberMasked: string; expiryMasked: string; ccv: string; docMasked: string }): string | null {
  const digits = fields.numberMasked.replace(/\D/g, '');
  if (!fields.holderName.trim()) return 'Informe o nome impresso no cartão';
  if (digits.length < 13 || digits.length > 19) return 'Número do cartão inválido';
  const expDigits = fields.expiryMasked.replace(/\D/g, '');
  if (expDigits.length !== 6) return 'Validade inválida (MM/AAAA)';
  const month = Number(expDigits.slice(0, 2));
  if (month < 1 || month > 12) return 'Mês de validade inválido';
  if (fields.ccv.length < 3 || fields.ccv.length > 4) return 'CVV inválido';
  if (fields.docMasked.replace(/\D/g, '').length !== 11) return 'CPF do titular inválido';
  return null;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSubmit: (input: TokenizeCardInput) => Promise<void>;
}

// Bottom sheet de cadastro de cartão — número/validade/CVV nunca são
// persistidos aqui: viajam só nesta requisição (TLS) direto pro gateway via
// PassengerPaymentMethodsService.tokenizeCard, que descarta tudo e guarda só
// o token devolvido (ver TokenizeCardDto no backend). O app também nunca
// grava esses campos localmente — somem do estado assim que o sheet fecha.
export default function AddCardSheet({ visible, onClose, onSubmit }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  useHideStatusBarOnVisible(visible);

  const [tipo, setTipo] = useState<PassengerCardTipo>('CREDITO');
  const [holderName, setHolderName] = useState('');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [ccv, setCcv] = useState('');
  const [doc, setDoc] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => { setTipo('CREDITO'); setHolderName(''); setNumber(''); setExpiry(''); setCcv(''); setDoc(''); setError(null); setSaving(false); };
  const handleClose = () => { if (!saving) { reset(); onClose(); } };

  useEffect(() => { if (!visible) reset(); }, [visible]);

  const handleSave = async () => {
    if (saving) return;
    const err = validate({ holderName, numberMasked: number, expiryMasked: expiry, ccv, docMasked: doc });
    if (err) { setError(err); return; }
    setSaving(true);
    try {
      const expDigits = expiry.replace(/\D/g, '');
      await onSubmit({
        holderName: holderName.trim(),
        number: number.replace(/\D/g, ''),
        expiryMonth: expDigits.slice(0, 2),
        expiryYear: expDigits.slice(2),
        ccv,
        holderDocument: doc.replace(/\D/g, ''),
        tipo,
      });
      reset();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Não foi possível salvar o cartão. Tente novamente.');
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={s.backdrop} onPress={handleClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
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

          <Text style={s.sectionLabel}>Nome impresso no cartão</Text>
          <TextInput
            style={s.input}
            value={holderName}
            onChangeText={(v) => { setHolderName(v); if (error) setError(null); }}
            placeholder="Como está no cartão"
            placeholderTextColor={colors.authPlaceholder}
            autoCapitalize="words"
            underlineColorAndroid="transparent"
          />

          <Text style={s.sectionLabel}>Número do cartão</Text>
          <TextInput
            style={s.input}
            value={number}
            onChangeText={(v) => { setNumber(maskCardNumber(v)); if (error) setError(null); }}
            placeholder="0000 0000 0000 0000"
            placeholderTextColor={colors.authPlaceholder}
            keyboardType="numeric"
            underlineColorAndroid="transparent"
          />

          <View style={s.row}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={s.sectionLabel}>Validade</Text>
              <TextInput
                style={s.input}
                value={expiry}
                onChangeText={(v) => { setExpiry(maskExpiry(v)); if (error) setError(null); }}
                placeholder="MM/AAAA"
                placeholderTextColor={colors.authPlaceholder}
                keyboardType="numeric"
                underlineColorAndroid="transparent"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionLabel}>CVV</Text>
              <TextInput
                style={s.input}
                value={ccv}
                onChangeText={(v) => { setCcv(v.replace(/\D/g, '').slice(0, 4)); if (error) setError(null); }}
                placeholder="123"
                placeholderTextColor={colors.authPlaceholder}
                keyboardType="numeric"
                secureTextEntry
                underlineColorAndroid="transparent"
              />
            </View>
          </View>

          <Text style={s.sectionLabel}>CPF do titular</Text>
          <TextInput
            style={s.input}
            value={doc}
            onChangeText={(v) => { setDoc(maskCPF(v)); if (error) setError(null); }}
            placeholder="000.000.000-00"
            placeholderTextColor={colors.authPlaceholder}
            keyboardType="numeric"
            underlineColorAndroid="transparent"
          />
          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <Text style={s.infoText}>
            Seus dados são enviados direto para o gateway de pagamento e nunca ficam salvos no aplicativo ou nos nossos servidores — só um token seguro é guardado.
          </Text>

          <View style={s.actionsRow}>
            <TouchableOpacity style={s.cancelBtn} onPress={handleClose} activeOpacity={0.8} disabled={saving}>
              <Text style={s.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.7 }]} onPress={handleSave} activeOpacity={0.85} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.black} /> : <Text style={s.saveBtnText}>Salvar cartão</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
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

    sectionLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 14 },
    row: { flexDirection: 'row' },

    typeGrid: { flexDirection: 'row', gap: 8 },
    typeBtn: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
    typeBtnText: { fontSize: 13, color: c.authTextSecondary, fontWeight: '600' },

    input: {
      height: 50, fontSize: 15, color: c.text, paddingHorizontal: 14, borderRadius: 12,
      backgroundColor: c.authSurface + 'A8',
    },
    errorText: { fontSize: 11, color: c.error, marginTop: 6 },

    infoText: { fontSize: 11.5, color: c.authTextSecondary, lineHeight: 17, marginTop: 18, marginBottom: 6 },

    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.authSurface + 'A8' },
    cancelBtnText: { fontSize: 14, fontWeight: '600', color: c.authTextSecondary },
    saveBtn: { flex: 2, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.turquoise },
    saveBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
