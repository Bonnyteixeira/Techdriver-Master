import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { maskPlate } from '@shared/utils/masks';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const COLORS_LIST = ['Branco', 'Preto', 'Prata', 'Cinza', 'Vermelho', 'Azul', 'Verde', 'Amarelo', 'Bege', 'Marrom'];
const FUELS = ['Flex', 'Gasolina', 'Álcool', 'Diesel', 'Elétrico', 'Híbrido'];
const CATEGORIES = ['TechEco', 'TechConfort', 'TechPremium'];

type Errors = Partial<Record<'make' | 'model' | 'year' | 'plate', string>>;

function Field({ label, value, onChange, placeholder, keyboardType = 'default', autoCapitalize = 'words', error }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboardType?: any; autoCapitalize?: any; error?: string;
}) {
  const { colors } = useTheme();
  const f = useThemedStyles(createFieldStyles);

  return (
    <View style={f.wrap}>
      <Text style={f.label}>{label}</Text>
      <View style={[f.inputWrap, error ? f.inputError : null]}>
        <TextInput
          style={f.input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder ?? ''}
          placeholderTextColor={colors.authPlaceholder}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
        />
      </View>
      {error ? <Text style={f.errorText}>{error}</Text> : null}
    </View>
  );
}

function createFieldStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { marginBottom: 16 },
    label: { fontSize: 12, fontWeight: '600', color: colors.authTextSecondary, marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5 },
    inputWrap: {
      backgroundColor: colors.authSurface, borderRadius: 14,
      borderWidth: 1, borderColor: colors.authBorder, paddingHorizontal: 16,
    },
    inputError: { borderColor: colors.error },
    input: { height: 50, fontSize: 15, color: colors.text },
    errorText: { fontSize: 12, color: colors.error, marginTop: 4 },
  });
}

function ChipSelect({ label, options, selected, onSelect }: {
  label: string; options: string[]; selected: string; onSelect: (v: string) => void;
}) {
  const cs = useThemedStyles(createChipStyles);

  return (
    <View style={cs.wrap}>
      <Text style={cs.label}>{label}</Text>
      <View style={cs.chips}>
        {options.map((opt) => (
          <TouchableOpacity
            key={opt}
            style={[cs.chip, selected === opt && cs.chipActive]}
            onPress={() => onSelect(opt)}
            activeOpacity={0.8}
          >
            <Text style={[cs.chipText, selected === opt && cs.chipTextActive]}>{opt}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function createChipStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { marginBottom: 20 },
    label: { fontSize: 12, fontWeight: '600', color: colors.authTextSecondary, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
      borderWidth: 1, borderColor: colors.authBorder, backgroundColor: colors.authSurface,
    },
    chipActive: { borderColor: colors.turquoise, backgroundColor: colors.turquoise + '15' },
    chipText: { fontSize: 13, color: colors.authTextSecondary, fontWeight: '500' },
    chipTextActive: { color: colors.turquoise, fontWeight: '700' },
  });
}

export default function EditVehicleScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const [make, setMake] = useState('Honda');
  const [model, setModel] = useState('Civic');
  const [year, setYear] = useState('2021');
  const [plate, setPlate] = useState('SJC4E21');
  const [color, setColor] = useState('Prata');
  const [fuel, setFuel] = useState('Flex');
  const [category, setCategory] = useState('TechConfort');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const clearError = (field: keyof Errors) =>
    setErrors((e) => ({ ...e, [field]: undefined }));

  const handleSave = () => {
    if (saving || saved) return;
    const errs: Errors = {};
    if (!make.trim()) errs.make = 'Informe a marca';
    if (!model.trim()) errs.model = 'Informe o modelo';
    if (!year.trim() || year.replace(/\D/g, '').length < 4) errs.year = 'Ano inválido';
    if (!plate.trim() || plate.replace(/[^A-Z0-9]/g, '').length < 7) errs.plate = 'Placa inválida';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      setSaved(true);
      setTimeout(() => navigation.goBack(), 800);
    }, 900);
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Editar veículo</Text>
        <View style={{ width: 48 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.form}>

            <Field
              label="Marca" value={make}
              onChange={(v) => { setMake(v); clearError('make'); }}
              placeholder="Ex: Honda" error={errors.make}
            />
            <Field
              label="Modelo" value={model}
              onChange={(v) => { setModel(v); clearError('model'); }}
              placeholder="Ex: Civic" error={errors.model}
            />

            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Ano" value={year}
                  onChange={(v) => { setYear(v.replace(/\D/g, '').slice(0, 4)); clearError('year'); }}
                  placeholder="2021" keyboardType="numeric" autoCapitalize="none"
                  error={errors.year}
                />
              </View>
              <View style={{ width: 12 }} />
              <View style={{ flex: 1 }}>
                <Field
                  label="Placa" value={maskPlate(plate)}
                  onChange={(v) => { setPlate(maskPlate(v)); clearError('plate'); }}
                  placeholder="AAA0A00" autoCapitalize="characters"
                  error={errors.plate}
                />
              </View>
            </View>

            <ChipSelect label="Cor" options={COLORS_LIST} selected={color} onSelect={setColor} />
            <ChipSelect label="Combustível" options={FUELS} selected={fuel} onSelect={setFuel} />
            <ChipSelect label="Categoria" options={CATEGORIES} selected={category} onSelect={setCategory} />

            <View style={s.infoBox}>
              <View style={s.infoDot} />
              <Text style={s.infoText}>
                Alterações na placa ou categoria precisam ser revalidadas pela equipe TechDriver antes de entrar em vigor.
              </Text>
            </View>

            {saved && (
              <View style={s.successBox}>
                <View style={s.successDot} />
                <Text style={s.successText}>Dados atualizados com sucesso!</Text>
              </View>
            )}

            <TouchableOpacity
              style={[s.saveBtn, (saving || saved) && s.saveBtnDisabled]}
              onPress={handleSave}
              activeOpacity={0.85}
            >
              <Text style={s.saveBtnText}>
                {saving ? 'Salvando…' : saved ? 'Salvo ✓' : 'Salvar alterações'}
              </Text>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <DevNavBar
        label="Editar Veículo"
        onPrev={() => navigation.navigate(Routes.DRIVER_VEHICLE)}
        onNext={() => navigation.navigate(Routes.DRIVER_VEHICLE)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.authBg },
    scroll: { paddingBottom: 40 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: colors.authBorder,
      backgroundColor: colors.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: colors.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },

    form: { paddingHorizontal: 20, paddingTop: 24 },
    row: { flexDirection: 'row' },

    infoBox: {
      flexDirection: 'row', alignItems: 'flex-start',
      backgroundColor: colors.turquoise + '10',
      borderRadius: 12, borderWidth: 1, borderColor: colors.turquoise + '25',
      padding: 12, marginBottom: 20,
    },
    infoDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.turquoise, marginRight: 9, marginTop: 4, flexShrink: 0 },
    infoText: { flex: 1, fontSize: 12, color: colors.authTextSecondary, lineHeight: 18 },

    successBox: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: colors.success + '12',
      borderRadius: 12, borderWidth: 1, borderColor: colors.success + '30',
      padding: 12, marginBottom: 16,
    },
    successDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success, marginRight: 10 },
    successText: { fontSize: 13, color: colors.success, fontWeight: '600' },

    saveBtn: {
      backgroundColor: colors.turquoise, borderRadius: 14,
      paddingVertical: 15, alignItems: 'center',
    },
    saveBtnDisabled: { opacity: 0.4 },
    saveBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },
  });
}
