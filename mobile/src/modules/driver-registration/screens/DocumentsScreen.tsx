import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { useRequiredDocuments } from '../hooks/useRequiredDocuments';
import { useTenantId } from '../hooks/useTenantId';
import { missingRequiredDocuments } from '../validations/driverRegistration.schema';
import DocumentUploadItem from '../components/DocumentUploadItem';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scrollArea: { flex: 1, marginTop: LOGO_CLIP_TOP },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 14 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
    hint: { fontSize: 12, color: c.authTextSecondary, marginBottom: 14, lineHeight: 17 },
    center: { alignItems: 'center', paddingVertical: 40 },
    emptyText: { color: c.authTextSecondary, textAlign: 'center', paddingVertical: 24 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function DocumentsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { tenantId, error: tenantError } = useTenantId();
  const documents = useDriverRegistrationStore((s) => s.documents);
  const setDocument = useDriverRegistrationStore((s) => s.setDocument);
  const removeDocument = useDriverRegistrationStore((s) => s.removeDocument);
  const setStep = useDriverRegistrationStore((s) => s.setStep);
  // "Completar cadastro": o que a franquia já anexou no painel não é pedido de novo.
  const jaEntregues = useDriverRegistrationStore((s) => s.completar?.documentosEntregues ?? []);

  const { types: todosTipos, loading: typesLoading, error: typesError } = useRequiredDocuments(tenantId);
  const types = useMemo(() => todosTipos.filter((t) => !jaEntregues.includes(t.id)), [todosTipos, jaEntregues]);
  const qtdJaEntregues = todosTipos.length - types.length;
  const loading = typesLoading && !tenantError;
  const error = tenantError ?? typesError;

  const handleNext = () => {
    const faltando = missingRequiredDocuments(todosTipos, documents, jaEntregues);
    if (faltando.length > 0) {
      Alert.alert('Documentos pendentes', `Envie: ${faltando.map((t) => t.nome).join(', ')}`);
      return;
    }
    setStep(STEP.SERVICES);
    navigation.navigate(Routes.DRIVER_REG_SERVICES);
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <StepHeader current={STEP.DOCUMENTS} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

        <Text style={styles.title}>
          Cadastro <Text style={styles.titleAccent}>Motorista</Text>
        </Text>
        <Text style={styles.section}>Documentos</Text>
        <Text style={styles.hint}>
          Os documentos exigidos são definidos pela sua operação e podem variar. Itens marcados com * são obrigatórios.
        </Text>

        {loading && (
          <View style={styles.center}><ActivityIndicator color="#5EEAD4" /></View>
        )}
        {!loading && error && <Text style={styles.hint}>{error}</Text>}
        {!loading && !error && qtdJaEntregues > 0 && (
          <Text style={styles.hint}>{qtdJaEntregues === 1 ? '1 documento já foi enviado' : ` documentos já foram enviados`} pela franquia. {types.length ? 'Envie os que faltam abaixo.' : 'Nada mais a enviar aqui.'}</Text>
        )}
        {!loading && !error && todosTipos.length === 0 && (
          <Text style={styles.emptyText}>Nenhum documento configurado para esta operação ainda.</Text>
        )}

        {types.map((type) => (
          <DocumentUploadItem
            key={type.id}
            type={type}
            doc={documents[type.id]}
            onUpload={(doc) => setDocument(type.id, doc)}
            onRemove={() => removeDocument(type.id)}
          />
        ))}

        <TouchableOpacity
          style={[styles.btnPrimary, loading && styles.btnDisabled]}
          onPress={handleNext} disabled={loading} activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Continuar  →</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
    </ScreenBackground>
  );
}
