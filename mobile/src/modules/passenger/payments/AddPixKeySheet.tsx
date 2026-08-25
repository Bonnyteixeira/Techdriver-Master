import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { maskCPF, maskPhone } from '@shared/utils/masks';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { PassengerPixKeyDto, PixKeyType } from './payment.types';

const KEY_TYPES: { key: PixKeyType; label: string; placeholder: string; keyboardType: any }[] = [
  { key: 'CPF',    label: 'CPF',             placeholder: '000.000.000-00',        keyboardType: 'numeric' },
  { key: 'PHONE',  label: 'Telefone',        placeholder: '(00) 00000-0000',       keyboardType: 'phone-pad' },
  { key: 'EMAIL',  label: 'E-mail',          placeholder: 'seu@email.com',         keyboardType: 'email-address' },
  { key: 'RANDOM', label: 'Chave aleatória', placeholder: 'Cole a chave aleatória', keyboardType: 'default' },
];

function applyMask(type: PixKeyType, raw: string): string {
  if (type === 'CPF') return maskCPF(raw);
  if (type === 'PHONE') return maskPhone(raw);
  return raw;
}

function validate(type: PixKeyType, value: string): string | null {
  if (!value.trim()) return 'Informe a chave Pix';
  if (type === 'CPF' && value.replace(/\D/g, '').length < 11) return 'CPF inválido';
  if (type === 'PHONE' && value.replace(/\D/g, '').length < 10) return 'Telefone inválido';
  if (type === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'E-mail inválido';
  return null;
}

interface Props {
  visible: boolean;
  initial?: PassengerPixKeyDto | null;
  onClose: () => void;
  onSubmit: (input: { keyType: PixKeyType; keyValue: string }) => Promise<void>;
}

// Bottom sheet de cadastro — mesmo padrão do "Formas de Recebimento" do
// motorista (driver/banking/AddPixKeySheet.tsx). Aqui a chave é só pra
// reembolso/estorno/cashback — nunca usada pra cobrar uma corrida (Pix de
// pagamento é sempre uma cobrança dinâmica), texto informativo abaixo deixa
// isso explícito pro passageiro.
export default function AddPixKeySheet({ visible, initial, onClose, onSubmit }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const isEditing = !!initial;
  useHideStatusBarOnVisible(visible);
  const [selectedType, setSelectedType] = useState<PixKeyType>('CPF');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selected = KEY_TYPES.find((k) => k.key === selectedType)!;

  const reset = () => { setSelectedType('CPF'); setValue(''); setError(null); setSaving(false); };
  const handleClose = () => { if (!saving) { reset(); onClose(); } };

  useEffect(() => {
    if (!visible) return;
    if (initial) { setSelectedType(initial.keyType); setValue(initial.keyValue); }
    else reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initial]);

  const handleChangeType = (type: PixKeyType) => {
    setSelectedType(type);
    setValue('');
    setError(null);
  };

  const handleSave = async () => {
    if (saving) return;
    const err = validate(selectedType, value);
    if (err) { setError(err); return; }
    setSaving(true);
    try {
      await onSubmit({ keyType: selectedType, keyValue: value });
      reset();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Não foi possível salvar a chave. Tente novamente.');
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={s.backdrop} onPress={handleClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
        <View style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.headerTitle}>{isEditing ? 'Editar chave Pix' : 'Adicionar chave Pix'}</Text>

          <Text style={s.sectionLabel}>Tipo de chave</Text>
          <View style={s.typeGrid}>
            {KEY_TYPES.map((kt) => (
              <TouchableOpacity
                key={kt.key}
                style={[s.typeBtn, selectedType === kt.key && { backgroundColor: colors.turquoise }]}
                onPress={() => handleChangeType(kt.key)}
                activeOpacity={0.8}
              >
                <Text style={[s.typeBtnText, selectedType === kt.key && { color: colors.white, fontWeight: '700' }]}>{kt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={s.sectionLabel}>Chave {selected.label}</Text>
          <TextInput
            style={s.input}
            value={value}
            onChangeText={(raw) => { setValue(applyMask(selectedType, raw)); if (error) setError(null); }}
            placeholder={selected.placeholder}
            placeholderTextColor={colors.authPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            underlineColorAndroid="transparent"
            keyboardType={selected.keyboardType}
          />
          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <Text style={s.infoText}>
            Essa chave é usada só para reembolsos, estornos e cashback — nunca para cobrar uma corrida.
          </Text>

          <View style={s.actionsRow}>
            <TouchableOpacity style={s.cancelBtn} onPress={handleClose} activeOpacity={0.8} disabled={saving}>
              <Text style={s.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.7 }]} onPress={handleSave} activeOpacity={0.85} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.black} /> : <Text style={s.saveBtnText}>{isEditing ? 'Salvar alterações' : 'Salvar chave'}</Text>}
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

    sectionLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
    typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
    typeBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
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
