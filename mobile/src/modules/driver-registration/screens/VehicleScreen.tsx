import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { Dropdown } from '@shared/components/Dropdown';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { maskPlate } from '@shared/utils/masks';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { useVehicleCatalog } from '../hooks/useVehicleCatalog';
import { useVehicleCategories } from '../hooks/useVehicleCategories';
import { useTenantId } from '../hooks/useTenantId';
import { validateVehicle } from '../validations/driverRegistration.schema';
import { VEHICLE_COLORS } from '../services/vehicleCatalog.service';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';
import { useImagePicker } from '../hooks/useImagePicker';
import { POSICOES_FOTO_VEICULO } from '../constants/vehiclePhotos';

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
    errorHint: { fontSize: 13, color: c.error, marginBottom: 16 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function VehicleScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { tenantId, error: tenantError } = useTenantId();
  const vehicle = useDriverRegistrationStore((s) => s.vehicle);
  const setVehicle = useDriverRegistrationStore((s) => s.setVehicle);
  const setStep = useDriverRegistrationStore((s) => s.setStep);
  const vehiclePhotos = useDriverRegistrationStore((s) => s.vehiclePhotos);
  const setVehiclePhoto = useDriverRegistrationStore((s) => s.setVehiclePhoto);
  const { pick, picking } = useImagePicker({ variant: 'document' });

  const [form, setForm] = useState(vehicle);
  const [brandCode, setBrandCode] = useState<string | null>(null);
  const [modelCode, setModelCode] = useState<string | null>(null);
  const [yearCode, setYearCode] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const { brands, models, years, brandsLoading, modelsLoading, yearsLoading, loadModels, loadYears } = useVehicleCatalog();
  const { categories, loading: categoriesLoading, error: categoriesError } = useVehicleCategories(tenantId);

  const categoryOptions = categories.map((c) => ({ id: c.id, label: c.name }));
  // Categoria é um catálogo 100% dinâmico por tenant — não existe fallback
  // fixo (GO/PLUS/BLACK/...) nem categoria padrão. Se a franquia ainda não
  // cadastrou nenhuma no Master, o motorista não pode prosseguir; em vez de
  // deixar o dropdown abrir vazio sem explicação, avisamos e travamos o campo.
  const noCategoriesAvailable = !categoriesLoading && !tenantError && !categoriesError && tenantId !== null && categoryOptions.length === 0;

  const handleNext = () => {
    const errs = validateVehicle(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setVehicle(form);
    setStep(STEP.DOCUMENTS);
    navigation.navigate(Routes.DRIVER_REG_DOCUMENTS);
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={STEP.VEHICLE} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Veículo</Text>

          <Dropdown
            dark searchable label="Marca" title="Selecione a marca"
            value={brandCode} options={brands} loading={brandsLoading}
            placeholder="Selecione a marca" error={errors.marca}
            onSelect={(id) => {
              setBrandCode(id); setModelCode(null);
              const label = brands.find((b) => b.id === id)?.label ?? '';
              setForm((f) => ({ ...f, marca: label, modelo: '', ano: null }));
              void loadModels(id);
            }}
          />

          <Dropdown
            dark searchable label="Modelo" title="Selecione o modelo"
            value={modelCode} options={models} loading={modelsLoading} disabled={!brandCode}
            placeholder={brandCode ? 'Selecione o modelo' : 'Selecione a marca primeiro'} error={errors.modelo}
            onSelect={(id) => {
              setModelCode(id); setYearCode(null);
              const label = models.find((m) => m.id === id)?.label ?? '';
              setForm((f) => ({ ...f, modelo: label, ano: null }));
              if (brandCode) void loadYears(brandCode, id);
            }}
          />

          <Dropdown
            dark label="Ano" title="Selecione o ano"
            value={yearCode} options={years} loading={yearsLoading} disabled={!modelCode}
            placeholder={modelCode ? 'Selecione o ano' : 'Selecione o modelo primeiro'} error={errors.ano}
            onSelect={(id) => {
              // FIPE devolve o código no formato "2015-1" (ano-combustível) —
              // era comparado direto com String(form.ano) (ex.: "2015"), que
              // nunca batia com nenhuma option.id, então a seleção nunca
              // aparecia marcada nem persistia. Guardamos o código bruto como
              // fonte de verdade do Dropdown e só extraímos o ano numérico
              // pro formulário.
              setYearCode(id);
              const anoNumerico = parseInt(id.slice(0, 4), 10);
              setForm((f) => ({ ...f, ano: Number.isNaN(anoNumerico) ? null : anoNumerico }));
            }}
          />

          <Dropdown
            dark label="Cor" title="Selecione a cor"
            value={form.cor ? VEHICLE_COLORS.find((c) => c.label === form.cor)?.id ?? null : null}
            options={VEHICLE_COLORS} placeholder="Selecione a cor" error={errors.cor}
            onSelect={(id) => setForm((f) => ({ ...f, cor: VEHICLE_COLORS.find((c) => c.id === id)?.label ?? id }))}
          />

          <Input dark label="Placa" value={form.placa}
            onChangeText={(v) => setForm((f) => ({ ...f, placa: maskPlate(v) }))}
            autoCapitalize="characters" maxLength={7}
            placeholder="ABC1D23" error={errors.placa} />

          <Dropdown
            dark label="Categoria" title="Selecione a categoria"
            value={form.serviceCategoryId} options={categoryOptions} loading={categoriesLoading && !tenantError}
            disabled={noCategoriesAvailable}
            placeholder={noCategoriesAvailable ? 'Nenhuma categoria disponível' : 'Selecione a categoria'}
            error={errors.serviceCategoryId}
            onSelect={(id) => setForm((f) => ({ ...f, serviceCategoryId: id }))}
          />
          {(tenantError || categoriesError) && <Text style={styles.errorHint}>{tenantError ?? categoriesError}</Text>}
          {noCategoriesAvailable && (
            <Text style={styles.errorHint}>
              Nenhuma categoria disponível para sua cidade. Entre em contato com o suporte da operação.
            </Text>
          )}

          {/* F0-04 — fotos do veículo (opcional; a franquia confere na análise). */}
          <Text style={[styles.section, { marginTop: 8 }]}>Fotos do veículo (opcional)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            {POSICOES_FOTO_VEICULO.map((p) => {
              const tem = !!vehiclePhotos[p.tipo];
              return (
                <TouchableOpacity key={p.tipo} disabled={picking}
                  onPress={async () => { if (tem) { setVehiclePhoto(p.tipo, null); return; } const uri = await pick('camera'); if (uri) setVehiclePhoto(p.tipo, uri); }}
                  style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: tem ? colors.turquoise : colors.authBorder }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: tem ? colors.turquoise : colors.authTextSecondary }}>{tem ? `✓ ${p.rotulo}` : `+ ${p.rotulo}`}</Text>
                </TouchableOpacity>
              );
            })}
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
