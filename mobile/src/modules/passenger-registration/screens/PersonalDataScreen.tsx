import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { maskCPF, maskPhone, maskDate, maskCEP } from '@shared/utils/masks';
import { Routes } from '@navigation/routes';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
import { validatePersonalData } from '../validations/passengerRegistration.schema';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP, paddingBottom: 32 },
    title: { fontSize: 22, fontWeight: '700', color: c.text, marginBottom: 14 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 13, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 8 },
    row: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    third: { flex: 1 },
    twoThirds: { flex: 2 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    toggleLink: { color: c.turquoise, fontSize: 13, fontWeight: '600' },
    hint: { fontSize: 12, color: c.authTextSecondary, marginBottom: 12 },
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
  const styles = useThemedStyles(createStyles);
  const personal = usePassengerRegistrationStore((s) => s.personal);
  const setPersonal = usePassengerRegistrationStore((s) => s.setPersonal);

  const [form, setForm] = useState(personal);
  const [showAddress, setShowAddress] = useState(!!personal.zipCode || !!personal.address);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const update = (field: keyof typeof form, value: string) => setForm((f) => ({ ...f, [field]: value }));

  const handleNext = () => {
    const errs = validatePersonalData(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setPersonal(form);
    navigation.navigate(Routes.PASSENGER_REG_CREDENTIALS);
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.PERSONAL} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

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

            <View style={styles.toggleRow}>
              <Text style={styles.section}>Endereço (opcional)</Text>
              <TouchableOpacity onPress={() => setShowAddress((v) => !v)}>
                <Text style={styles.toggleLink}>{showAddress ? 'Ocultar' : 'Adicionar'}</Text>
              </TouchableOpacity>
            </View>

            {showAddress && (
              <>
                <Text style={styles.hint}>Não é obrigatório — você pode usar o app normalmente sem preencher.</Text>

                <Input dark label="CEP" value={form.zipCode}
                  onChangeText={(v) => update('zipCode', maskCEP(v))}
                  keyboardType="numeric" maxLength={9}
                  placeholder="00000-000" />

                <View style={styles.row}>
                  <View style={styles.twoThirds}>
                    <Input dark label="Endereço" value={form.address}
                      onChangeText={(v) => update('address', v)}
                      placeholder="Rua, avenida..." />
                  </View>
                  <View style={styles.third}>
                    <Input dark label="Número" value={form.addressNumber}
                      onChangeText={(v) => update('addressNumber', v)}
                      keyboardType="numeric" placeholder="123" />
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Input dark label="Complemento" value={form.addressComplement}
                      onChangeText={(v) => update('addressComplement', v)}
                      placeholder="Apto, bloco..." />
                  </View>
                  <View style={styles.half}>
                    <Input dark label="Bairro" value={form.neighborhood}
                      onChangeText={(v) => update('neighborhood', v)}
                      placeholder="Bairro" />
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Input dark label="Cidade" value={form.city}
                      onChangeText={(v) => update('city', v)}
                      placeholder="Sua cidade" />
                  </View>
                  <View style={styles.half}>
                    <Input dark label="Estado" value={form.state}
                      onChangeText={(v) => update('state', v.toUpperCase())}
                      maxLength={2} autoCapitalize="characters" placeholder="UF" />
                  </View>
                </View>
              </>
            )}

            <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
