import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { maskCPF, maskPhone, maskDate } from '@shared/utils/masks';
import { Routes } from '@navigation/routes';
import { soDigitos, telefoneJaVerificado } from '@modules/shared/phone-otp/phoneOtp';
import { useAuth } from '@core/auth/AuthContext';
import { isContaExistente } from '@modules/shared/profiles/profiles.service';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { validatePersonalData } from '../validations/driverRegistration.schema';
import { CnhCategoria, Sexo } from '../types/driverRegistration.types';

const CNH_CATEGORIAS: CnhCategoria[] = ['A', 'B', 'AB', 'C', 'D', 'E'];
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';

const SEXO_OPTIONS: { value: Sexo; label: string }[] = [
  { value: 'MASCULINO', label: 'Masculino' },
  { value: 'FEMININO', label: 'Feminino' },
  { value: 'PREFIRO_NAO_INFORMAR', label: 'Prefiro não informar' },
];

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scrollArea: { flex: 1, marginTop: LOGO_CLIP_TOP },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 14 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
    row: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    label: { fontSize: 13, fontWeight: '600', color: c.authTextSecondary, marginBottom: 6 },
    sexoRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
    chip: {
      alignItems: 'center', justifyContent: 'center',
      paddingVertical: 7, paddingHorizontal: 4, borderRadius: 999,
      borderWidth: 1.5, borderColor: c.authBorder, backgroundColor: c.authSurface,
    },
    chipActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '18' },
    chipText: { fontSize: 10.5, color: c.authTextSecondary, fontWeight: '500', textAlign: 'center' },
    chipTextActive: { color: accentText, fontWeight: '700' },
    errorText: { fontSize: 12, color: c.error, marginTop: -10, marginBottom: 10 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function PersonalDataScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const personal = useDriverRegistrationStore((s) => s.personal);
  const setPersonal = useDriverRegistrationStore((s) => s.setPersonal);
  const setStep = useDriverRegistrationStore((s) => s.setStep);
  // "Completar cadastro": e-mail é o login criado pelo painel (não muda aqui);
  // telefone já verificado na conta dispensa o OTP.
  const completar = useDriverRegistrationStore((s) => s.completar);

  const { user } = useAuth();
  // RN-075 — cadastro de motorista da conta de passageiro: e-mail é o da conta.
  const [form, setForm] = useState(isContaExistente(user) ? { ...personal, email: personal.email || user?.email || '', phone: personal.phone || user?.phone || '' } : personal);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const update = (field: keyof typeof form, value: string) => setForm((f) => ({ ...f, [field]: value }));
  // Vermelho só onde falta dado obrigatório: um campo já marcado perde o erro
  // assim que fica válido (inclusive pelo autopreenchimento do CEP) — antes a
  // borda vermelha ficava até o próximo toque em Continuar. Campo nunca
  // marcado não fica vermelho antes do Continuar.
  useEffect(() => {
    setErrors((prev) => {
      if (!Object.keys(prev).length) return prev;
      const atual = validatePersonalData(form as any) as Record<string, string | undefined>;
      const prox: Record<string, string> = {};
      for (const k of Object.keys(prev)) if (atual[k]) prox[k] = atual[k] as string;
      return prox;
    });
  }, [form]);

  const handleNext = () => {
    const errs = validatePersonalData(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setPersonal(form);
    setStep(STEP.ADDRESS);
    // RN-038 — telefone precisa ser confirmado por OTP (WhatsApp ou SMS; uma vez por número).
    // RN-075 — conta existente com o mesmo telefone já verificado não refaz o OTP.
    const mesmoTelefoneDaConta = (isContaExistente(user) && soDigitos(user?.phone ?? '') === soDigitos(form.phone))
      || (!!completar?.telefoneVerificado && soDigitos(completar.telefoneConta) === soDigitos(form.phone));
    if (mesmoTelefoneDaConta || telefoneJaVerificado(form.phone)) navigation.navigate(Routes.DRIVER_REG_ADDRESS);
    else navigation.navigate(Routes.DRIVER_REG_PHONE_OTP, { phone: form.phone, purpose: 'CADASTRO_MOTORISTA', next: Routes.DRIVER_REG_ADDRESS });
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={STEP.PERSONAL} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Dados pessoais</Text>

          <View style={styles.row}>
            <View style={styles.half}>
              <Input dark required label="Nome" value={form.name}
                onChangeText={(v) => update('name', v)}
                autoCapitalize="words" placeholder="Seu nome" error={errors.name} />
            </View>
            <View style={styles.half}>
              <Input dark required label="Sobrenome" value={form.lastName}
                onChangeText={(v) => update('lastName', v)}
                autoCapitalize="words" placeholder="Sobrenome" error={errors.lastName} />
            </View>
          </View>

          <Input dark required label="E-mail" value={form.email}
            onChangeText={(v) => update('email', v.toLowerCase())}
            editable={!completar}
            keyboardType="email-address" autoCapitalize="none"
            placeholder="seu@email.com" error={errors.email} />

          <Input dark required label="Telefone" value={form.phone}
            onChangeText={(v) => update('phone', maskPhone(v))}
            keyboardType="phone-pad" maxLength={15}
            placeholder="(11) 99999-9999" error={errors.phone} />

          <Input dark required label="CPF" value={form.cpf}
            onChangeText={(v) => update('cpf', maskCPF(v))}
            keyboardType="numeric" maxLength={14}
            placeholder="000.000.000-00" error={errors.cpf} />

          <Input dark required label="Data de nascimento" value={form.birthDate}
            onChangeText={(v) => update('birthDate', maskDate(v))}
            keyboardType="numeric" maxLength={10}
            placeholder="dd/mm/aaaa" error={errors.birthDate} />

          <Text style={styles.label}>Sexo<Text style={{ color: colors.error }}> *</Text></Text>
          <View style={styles.sexoRow}>
            {SEXO_OPTIONS.map((opt) => {
              const active = form.sexo === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.chip, { flex: opt.value === 'PREFIRO_NAO_INFORMAR' ? 1.6 : 1 }, active && styles.chipActive]}
                  onPress={() => setForm((f) => ({ ...f, sexo: opt.value }))}
                  activeOpacity={0.8}
                >
                  <Text numberOfLines={1} style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errors.sexo && <Text style={styles.errorText}>{errors.sexo}</Text>}

          {/* RN-039 — CNH obrigatória (a ativação do motorista exige). */}
          <Text style={styles.section}>Habilitação (CNH)</Text>
          <Input dark required label="Número de registro da CNH" value={form.cnhNumero}
            onChangeText={(v) => update('cnhNumero', v.replace(/\D/g, '').slice(0, 11))}
            keyboardType="numeric" maxLength={11}
            placeholder="00000000000" error={errors.cnhNumero} />
          <Text style={styles.label}>Categoria<Text style={{ color: colors.error }}> *</Text></Text>
          <View style={styles.sexoRow}>
            {CNH_CATEGORIAS.map((cat) => {
              const active = form.cnhCategoria === cat;
              return (
                <TouchableOpacity key={cat} style={[styles.chip, { flex: 1 }, active && styles.chipActive]}
                  onPress={() => setForm((f) => ({ ...f, cnhCategoria: cat }))} activeOpacity={0.8}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errors.cnhCategoria && <Text style={styles.errorText}>{errors.cnhCategoria}</Text>}
          <Input dark required label="Validade da CNH" value={form.cnhValidade}
            onChangeText={(v) => update('cnhValidade', maskDate(v))}
            keyboardType="numeric" maxLength={10}
            placeholder="dd/mm/aaaa" error={errors.cnhValidade} />

          <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.btnText}>Continuar  →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
    </ScreenBackground>
  );
}
