import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
import { validatePaymentStep, validatePendingCard } from '../validations/passengerRegistration.schema';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';
import { useTenantId } from '../hooks/useTenantId';
import { PixKeyType } from '../types/passengerRegistration.types';

const PIX_KEY_OPTIONS: { value: PixKeyType; label: string }[] = [
  { value: 'CPF', label: 'CPF' },
  { value: 'EMAIL', label: 'E-mail' },
  { value: 'PHONE', label: 'Telefone' },
  { value: 'RANDOM', label: 'Aleatória' },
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
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, marginTop: 20 },
    hint: { fontSize: 13, color: c.authTextSecondary, lineHeight: 19, marginBottom: 12 },
    card: {
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 8,
    },
    cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardTitle: { fontSize: 15, fontWeight: '700', color: textColor },
    cardSub: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    toggleLink: { color: accentText, fontSize: 13, fontWeight: '600', marginTop: 12 },
    row: { flexDirection: 'row', gap: 12 },
    third: { flex: 1 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
    chip: {
      paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999,
      borderWidth: 1.5, borderColor: c.authBorder, backgroundColor: c.authSurface,
    },
    chipActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '18' },
    chipText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '500' },
    chipTextActive: { color: accentText, fontWeight: '700' },
    errorText: { fontSize: 12, color: c.error, marginTop: 4, marginBottom: 8 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 24,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function PaymentMethodsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { enabledPaymentMethods } = useTenantId();

  const paymentPreferences = usePassengerRegistrationStore((s) => s.paymentPreferences);
  const setPaymentPreferences = usePassengerRegistrationStore((s) => s.setPaymentPreferences);
  const pendingCard = usePassengerRegistrationStore((s) => s.pendingCard);
  const setPendingCard = usePassengerRegistrationStore((s) => s.setPendingCard);

  const [prefs, setPrefs] = useState(paymentPreferences);
  const [cardForm, setCardForm] = useState(pendingCard ?? { number: '', holderName: '', expiryMonth: '', expiryYear: '', ccv: '' });
  const [showCardForm, setShowCardForm] = useState(!!pendingCard);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});

  // enabledPaymentMethods null = sem restrição (todos liberados) — mesma
  // filosofia de enabledModules ausente já usada no resto do app.
  const podeUsarDinheiro = !enabledPaymentMethods || enabledPaymentMethods.includes('DINHEIRO');
  const podeUsarCartao = !enabledPaymentMethods || enabledPaymentMethods.includes('CARTAO_CREDITO') || enabledPaymentMethods.includes('CARTAO_DEBITO');

  const updateCard = (field: keyof typeof cardForm, value: string) => setCardForm((f) => ({ ...f, [field]: value }));

  const handleNext = () => {
    let card = null as typeof cardForm | null;
    if (showCardForm) {
      const cErrs = validatePendingCard(cardForm);
      if (Object.keys(cErrs).length) { setCardErrors(cErrs); return; }
      card = cardForm;
    }

    const errs = validatePaymentStep(prefs, card);
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setPaymentPreferences(prefs);
    setPendingCard(card);
    navigation.navigate(Routes.PASSENGER_REG_TERMS);
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.PAYMENT} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

            <Text style={styles.title}>
              Métodos de <Text style={styles.titleAccent}>pagamento</Text>
            </Text>
            <Text style={styles.hint}>Configure como deseja pagar suas viagens. Você já sai do cadastro pronto para pedir uma corrida.</Text>

            {podeUsarDinheiro && (
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Aceito pagar em dinheiro</Text>
                    <Text style={styles.cardSub}>Pague o motorista diretamente ao fim da corrida.</Text>
                  </View>
                  <Switch
                    value={prefs.aceitaDinheiro}
                    onValueChange={(v) => setPrefs((p) => ({ ...p, aceitaDinheiro: v }))}
                    trackColor={{ true: colors.turquoise, false: colors.authBorder }}
                  />
                </View>
              </View>
            )}

            {podeUsarCartao && (
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Cartão de crédito/débito</Text>
                    <Text style={styles.cardSub}>Dados protegidos — tokenizados pelo gateway de pagamento, nunca armazenados no aparelho.</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => setShowCardForm((v) => !v)}>
                  <Text style={styles.toggleLink}>{showCardForm ? 'Cancelar' : 'Adicionar cartão'}</Text>
                </TouchableOpacity>

                {showCardForm && (
                  <View style={{ marginTop: 12 }}>
                    <Input dark label="Nome impresso no cartão" value={cardForm.holderName}
                      onChangeText={(v) => updateCard('holderName', v)}
                      autoCapitalize="words" placeholder="Como está no cartão" error={cardErrors.holderName} />

                    <Input dark label="Número do cartão" value={cardForm.number}
                      onChangeText={(v) => updateCard('number', v.replace(/\D/g, ''))}
                      keyboardType="numeric" maxLength={19}
                      placeholder="0000 0000 0000 0000" error={cardErrors.number} />

                    <View style={styles.row}>
                      <View style={styles.third}>
                        <Input dark label="Mês" value={cardForm.expiryMonth}
                          onChangeText={(v) => updateCard('expiryMonth', v.replace(/\D/g, ''))}
                          keyboardType="numeric" maxLength={2}
                          placeholder="MM" error={cardErrors.expiryMonth} />
                      </View>
                      <View style={styles.third}>
                        <Input dark label="Ano" value={cardForm.expiryYear}
                          onChangeText={(v) => updateCard('expiryYear', v.replace(/\D/g, ''))}
                          keyboardType="numeric" maxLength={4}
                          placeholder="AAAA" error={cardErrors.expiryYear} />
                      </View>
                      <View style={styles.third}>
                        <Input dark label="CVV" value={cardForm.ccv}
                          onChangeText={(v) => updateCard('ccv', v.replace(/\D/g, ''))}
                          keyboardType="numeric" maxLength={4} secureTextEntry
                          placeholder="000" error={cardErrors.ccv} />
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}

            {errors.geral && <Text style={styles.errorText}>{errors.geral}</Text>}

            <Text style={styles.section}>Chave Pix para reembolsos (opcional)</Text>
            <Text style={styles.hint}>Usada só para estornos, cancelamentos e cashback — nunca para pagar uma corrida.</Text>

            <View style={styles.chipRow}>
              {PIX_KEY_OPTIONS.map((opt) => {
                const active = prefs.pixKeyType === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setPrefs((p) => ({ ...p, pixKeyType: active ? '' : opt.value, pixKeyValue: active ? '' : p.pixKeyValue }))}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {!!prefs.pixKeyType && (
              <Input dark label="Chave Pix" value={prefs.pixKeyValue}
                onChangeText={(v) => setPrefs((p) => ({ ...p, pixKeyValue: v }))}
                autoCapitalize="none" placeholder="Digite sua chave" error={errors.pixKeyValue} />
            )}

            <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}
