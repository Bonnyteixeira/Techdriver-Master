import React, { useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useVoltarDoCadastro } from '@shared/hooks/useVoltarDoCadastro';
import { Routes } from '@navigation/routes';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { useImagePicker } from '../hooks/useImagePicker';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scrollArea: { flex: 1, marginTop: LOGO_CLIP_TOP },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 14 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
    hint: { fontSize: 13, color: c.authTextSecondary, lineHeight: 18, marginBottom: 18 },
    photoArea: { alignItems: 'center', marginBottom: 16 },
    preview: { width: 140, height: 140, borderRadius: 70, borderWidth: 3, borderColor: c.turquoise },
    placeholder: {
      width: 140, height: 140, borderRadius: 70,
      backgroundColor: c.authSurface,
      borderWidth: 1.5, borderColor: c.authBorder,
      borderStyle: 'dashed',
      alignItems: 'center', justifyContent: 'center',
    },
    placeholderText: { fontSize: 13, color: c.authPlaceholder },
    cameraBtn: {
      backgroundColor: c.authSurface, borderRadius: 14,
      borderWidth: 1, borderColor: c.turquoise,
      paddingVertical: 15, alignItems: 'center', marginBottom: 12,
    },
    cameraBtnText: { color: accentText, fontSize: 15, fontWeight: '600' },
    galleryBtn: {
      backgroundColor: 'transparent', borderRadius: 14,
      paddingVertical: 12, alignItems: 'center', marginBottom: 16,
    },
    galleryText: { color: c.authTextSecondary, fontSize: 14, fontWeight: '500' },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    footer: { textAlign: 'center', color: c.authTextSecondary, fontSize: 14, marginTop: 20 },
    footerLink: { color: accentText, fontWeight: '600' },
  });
}

export default function ProfilePhotoScreen() {
  const navigation = useNavigation<any>();
  const voltar = useVoltarDoCadastro();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const selfieUri = useDriverRegistrationStore((s) => s.selfieUri);
  const setSelfie = useDriverRegistrationStore((s) => s.setSelfie);
  // "Completar cadastro": foto já cadastrada pela franquia dispensa uma nova.
  const completar = useDriverRegistrationStore((s) => s.completar);
  const podeSeguir = !!selfieUri || !!completar?.temFoto;
  const { pick, picking } = useImagePicker({ variant: 'selfie' });

  const handlePick = async (source: 'camera' | 'gallery') => {
    const uri = await pick(source);
    if (uri) setSelfie(uri);
  };

  const handleNext = () => {
    useDriverRegistrationStore.getState().setStep(STEP.PERSONAL);
    navigation.navigate(Routes.DRIVER_REG_PERSONAL);
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={STEP.PHOTO} total={TOTAL_REGISTRATION_STEPS} onBack={voltar} />

          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Foto de perfil</Text>
          <Text style={styles.hint}>
            Precisamos de uma foto sua para verificar sua identidade como motorista parceiro.
          </Text>

          <View style={styles.photoArea}>
            {selfieUri ? (
              <Image source={{ uri: selfieUri }} style={styles.preview} />
            ) : (
              <View style={styles.placeholder}>
                <Text style={styles.placeholderText}>Nenhuma foto</Text>
              </View>
            )}
          </View>

          <TouchableOpacity style={styles.cameraBtn} onPress={() => handlePick('camera')} activeOpacity={0.85} disabled={picking}>
            <Text style={styles.cameraBtnText}>{selfieUri ? 'Tirar nova foto' : 'Tirar foto'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.galleryBtn} onPress={() => handlePick('gallery')} activeOpacity={0.7} disabled={picking}>
            <Text style={styles.galleryText}>Escolher da galeria</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btnPrimary, !podeSeguir && styles.btnDisabled]}
            onPress={handleNext} disabled={!podeSeguir} activeOpacity={0.85}
          >
            <Text style={styles.btnText}>Continuar  →</Text>
          </TouchableOpacity>

          {completar?.temFoto && !selfieUri && (
            <Text style={styles.footer}>A franquia já tem uma foto sua. Envie outra só se quiser trocar.</Text>
          )}

          {!completar && <Text style={styles.footer}>
            Já tem uma conta?{' '}
            <Text style={styles.footerLink} onPress={() => navigation.navigate(Routes.LOGIN)}>
              Entrar
            </Text>
          </Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
    </ScreenBackground>
  );
}
