import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { maskCPF, maskPhone, maskDate } from '@shared/utils/masks';
import { validatePersonalData } from '@modules/auth/auth.schema';
import { Routes } from '@navigation/routes';
import { useRegisterStore } from '../register.store';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24, paddingBottom: 40 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 20 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 16 },
    row: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    footer: { textAlign: 'center', color: c.authTextSecondary, fontSize: 14, marginTop: 20 },
    footerLink: { color: c.turquoise, fontWeight: '600' },
  });
}

export default function PassengerDataScreen() {
  const navigation = useNavigation<any>();
  const { passenger, setPassenger } = useRegisterStore();
  const styles = useThemedStyles(createStyles);

  const [form, setForm] = useState({
    name: passenger.name, lastName: passenger.lastName,
    cpf: passenger.cpf, birthDate: passenger.birthDate,
    phone: passenger.phone, email: passenger.email,
  });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const update = (field: string, value: string) => setForm((f) => ({ ...f, [field]: value }));

  const handleNext = () => {
    const errs = validatePersonalData(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setPassenger(form);
    navigation.navigate(Routes.PASSENGER_SECURITY);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={2} total={4} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Criar <Text style={styles.titleAccent}>sua conta</Text>
          </Text>

          <Text style={styles.section}>Dados pessoais</Text>

          <View style={styles.row}>
            <View style={styles.half}>
              <Input dark label="Nome" value={form.name}
                onChangeText={(v) => update('name', v)}
                autoCapitalize="words" placeholder="Seu nome" error={errors.name} />
            </View>
            <View style={styles.half}>
              <Input dark label="Sobrenome" value={form.lastName}
                onChangeText={(v) => update('lastName', v)}
                autoCapitalize="words" placeholder="Sobrenome" error={errors.lastName} />
            </View>
          </View>

          <Input dark label="E-mail" value={form.email}
            onChangeText={(v) => update('email', v.toLowerCase())}
            keyboardType="email-address" autoCapitalize="none"
            placeholder="seu@email.com" error={errors.email} />

          <Input dark label="Telefone" value={form.phone}
            onChangeText={(v) => update('phone', maskPhone(v))}
            keyboardType="phone-pad" maxLength={15}
            placeholder="(11) 99999-9999" error={errors.phone} />

          <Input dark label="CPF" value={form.cpf}
            onChangeText={(v) => update('cpf', maskCPF(v))}
            keyboardType="numeric" maxLength={14}
            placeholder="000.000.000-00" error={errors.cpf} />

          <Input dark label="Data de nascimento" value={form.birthDate}
            onChangeText={(v) => update('birthDate', maskDate(v))}
            keyboardType="numeric" maxLength={10}
            placeholder="dd/mm/aaaa" error={errors.birthDate} />

          <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.btnText}>Continuar  →</Text>
          </TouchableOpacity>

          <Text style={styles.footer}>
            Ja tem uma conta?{' '}
            <Text style={styles.footerLink} onPress={() => navigation.navigate(Routes.LOGIN)}>
              Entrar
            </Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
      <DevNavBar
        label="Pass. 2/4 — Dados"
        onPrev={() => navigation.navigate(Routes.PASSENGER_SELFIE)}
        onNext={() => navigation.navigate(Routes.PASSENGER_SECURITY)}
      />
    </SafeAreaView>
  );
}
