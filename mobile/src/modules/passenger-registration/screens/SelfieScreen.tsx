import React, { useMemo, useState } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  Alert, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useVoltarDoCadastro } from '@shared/hooks/useVoltarDoCadastro';
import * as ImagePicker from 'expo-image-picker';
import { Routes } from '@navigation/routes';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { StepHeader } from '@shared/components/StepHeader';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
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
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
    hint: { fontSize: 14, color: c.authTextSecondary, lineHeight: 21, marginBottom: 28 },
    photoArea: { alignItems: 'center', marginBottom: 24 },
    preview: { width: 180, height: 180, borderRadius: 90, borderWidth: 3, borderColor: c.turquoise },
    placeholder: {
      width: 180, height: 180, borderRadius: 90,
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
    galleryLink: { alignItems: 'center', paddingVertical: 8, marginBottom: 16 },
    galleryText: { color: c.authTextSecondary, fontSize: 14 },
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

export default function SelfieScreen() {
  const navigation = useNavigation<any>();
  const voltar = useVoltarDoCadastro();
  const { selfieUri, setSelfieUri } = usePassengerRegistrationStore();
  const [photo, setPhoto] = useState(selfieUri);
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const requestAndOpen = async (mode: 'camera' | 'gallery') => {
    if (mode === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permissão necessária', 'Ative o acesso à câmera nas configurações.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true, aspect: [1, 1], quality: 0.75,
        cameraType: ImagePicker.CameraType.front,
      });
      if (!result.canceled && result.assets[0]) setPhoto(result.assets[0].uri);
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true, aspect: [1, 1], quality: 0.75,
      });
      if (!result.canceled && result.assets[0]) setPhoto(result.assets[0].uri);
    }
  };

  const handleNext = () => {
    setSelfieUri(photo);
    navigation.navigate(Routes.PASSENGER_REG_PERSONAL);
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.SELFIE} total={TOTAL_REGISTRATION_STEPS} onBack={voltar} />

            <Text style={styles.title}>
              Criar <Text style={styles.titleAccent}>sua conta</Text>
            </Text>
            <Text style={styles.section}>Verificação de identidade</Text>
            <Text style={styles.hint}>
              Precisamos de uma foto sua para verificar sua identidade e manter a plataforma segura.
            </Text>

            <View style={styles.photoArea}>
              {photo ? (
                <Image source={{ uri: photo }} style={styles.preview} />
              ) : (
                <View style={styles.placeholder}>
                  <Text style={styles.placeholderText}>Nenhuma foto</Text>
                </View>
              )}
            </View>

            <TouchableOpacity style={styles.cameraBtn} onPress={() => requestAndOpen('camera')} activeOpacity={0.85}>
              <Text style={styles.cameraBtnText}>{photo ? 'Tirar nova foto' : 'Abrir câmera'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.galleryLink} onPress={() => requestAndOpen('gallery')}>
              <Text style={styles.galleryText}>Usar foto da galeria</Text>
            </TouchableOpacity>

            <View style={{ flex: 1, minHeight: 24 }} />

            <TouchableOpacity
              style={[styles.btnPrimary, !photo && styles.btnDisabled]}
              onPress={handleNext}
              disabled={!photo}
              activeOpacity={0.85}
            >
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>

            <Text style={styles.footer}>
              Já tem uma conta?{' '}
              <Text style={styles.footerLink} onPress={() => navigation.navigate(Routes.LOGIN)}>
                Entrar
              </Text>
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}
