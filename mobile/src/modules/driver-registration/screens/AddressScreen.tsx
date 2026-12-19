import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { maskCEP } from '@shared/utils/masks';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { validateAddress } from '../validations/driverRegistration.schema';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';
import { cepService } from '../services/cep.service';

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scrollArea: { flex: 1, marginTop: LOGO_CLIP_TOP },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 14 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
    hint: { fontSize: 14, color: c.authTextSecondary, lineHeight: 21, marginBottom: 20 },
    cepRow: { flexDirection: 'row', alignItems: 'center' },
    cepInput: { flex: 1 },
    cepSpinner: { marginLeft: 10, marginTop: 18 },
    warn: { fontSize: 12, color: c.error, marginTop: -8, marginBottom: 12 },
    row: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 16,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    skipBtn: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
    skipText: { color: c.authTextSecondary, fontSize: 14, fontWeight: '600' },
  });
}

export default function AddressScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const address = useDriverRegistrationStore((s) => s.address);
  const setAddress = useDriverRegistrationStore((s) => s.setAddress);
  const setStep = useDriverRegistrationStore((s) => s.setStep);

  const [form, setForm] = useState({ ...address, country: address.country || 'Brasil' });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [cepLoading, setCepLoading] = useState(false);
  const [cepNotFound, setCepNotFound] = useState(false);

  const update = (field: keyof typeof form, value: string) => setForm((f) => ({ ...f, [field]: value }));
  // Vermelho só onde falta dado obrigatório: um campo já marcado perde o erro
  // assim que fica válido (inclusive pelo autopreenchimento do CEP) — antes a
  // borda vermelha ficava até o próximo toque em Continuar. Campo nunca
  // marcado não fica vermelho antes do Continuar.
  useEffect(() => {
    setErrors((prev) => {
      if (!Object.keys(prev).length) return prev;
      const atual = validateAddress(form as any) as Record<string, string | undefined>;
      const prox: Record<string, string> = {};
      for (const k of Object.keys(prev)) if (atual[k]) prox[k] = atual[k] as string;
      return prox;
    });
  }, [form]);

  // CEP — autopreenchimento (ViaCEP), mesmo padrão de driver/account/EditProfileScreen
  // e passenger-registration/screens/AddressScreen.tsx.
  const handleCepChange = async (value: string) => {
    const masked = maskCEP(value);
    update('zipCode', masked);
    setCepNotFound(false);
    if (masked.replace(/\D/g, '').length !== 8) return;
    setCepLoading(true);
    const result = await cepService.lookup(masked);
    setCepLoading(false);
    if (result) {
      setForm((f) => ({
        ...f,
        country: result.country,
        address: result.logradouro || f.address,
        neighborhood: result.bairro || f.neighborhood,
        city: result.cidade || f.city,
        state: result.estado || f.state,
      }));
    } else {
      setCepNotFound(true);
    }
  };

  const goNext = () => {
    // "Completar cadastro" com veículo já cadastrado pela franquia: pula a Etapa do veículo.
    if (useDriverRegistrationStore.getState().completar?.veiculo) { setStep(STEP.DOCUMENTS); navigation.navigate(Routes.DRIVER_REG_DOCUMENTS); return; }
    setStep(STEP.VEHICLE);
    navigation.navigate(Routes.DRIVER_REG_VEHICLE);
  };

  const handleNext = () => {
    const errs = validateAddress(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setAddress(form);
    goNext();
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.ADDRESS} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

            <Text style={styles.title}>
              Cadastro <Text style={styles.titleAccent}>Motorista</Text>
            </Text>
            <Text style={styles.section}>Endereço</Text>
            <Text style={styles.hint}>
              Digite seu CEP e completamos o país, estado, cidade e endereço pra você. Campos com <Text style={{ color: colors.error }}>*</Text> são obrigatórios.
            </Text>

            <View style={styles.cepRow}>
              <View style={styles.cepInput}>
                <Input dark required label="CEP" value={form.zipCode}
                  onChangeText={handleCepChange}
                  keyboardType="numeric" maxLength={9}
                  placeholder="00000-000" error={errors.zipCode} />
              </View>
              {cepLoading && <ActivityIndicator color={colors.turquoise} style={styles.cepSpinner} />}
            </View>
            {cepNotFound && <Text style={styles.warn}>CEP não encontrado — preencha o endereço manualmente.</Text>}

            <Input dark label="País" value={form.country} editable={false} />

            <Input dark required label="Endereço" value={form.address}
              onChangeText={(v) => update('address', v)}
              placeholder="Rua, avenida..." error={errors.address} />

            <View style={styles.row}>
              <View style={styles.half}>
                <Input dark required label="Número" value={form.addressNumber}
                  onChangeText={(v) => update('addressNumber', v)}
                  keyboardType="numeric" placeholder="123" error={errors.addressNumber} />
              </View>
              <View style={styles.half}>
                <Input dark label="Complemento" value={form.addressComplement}
                  onChangeText={(v) => update('addressComplement', v)}
                  placeholder="Apto, bloco..." />
              </View>
            </View>

            <Input dark required label="Bairro" value={form.neighborhood}
              onChangeText={(v) => update('neighborhood', v)}
              placeholder="Bairro" error={errors.neighborhood} />

            <View style={styles.row}>
              <View style={styles.half}>
                <Input dark required label="Cidade" value={form.city}
                  onChangeText={(v) => update('city', v)}
                  placeholder="Sua cidade" error={errors.city} />
              </View>
              <View style={styles.half}>
                <Input dark required label="Estado" value={form.state}
                  onChangeText={(v) => update('state', v.toUpperCase())}
                  maxLength={2} autoCapitalize="characters" placeholder="UF" error={errors.state} />
              </View>
            </View>

            <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}
