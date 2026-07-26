import React, { useState } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  Alert, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Routes } from '@navigation/routes';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { StepHeader } from '@shared/components/StepHeader';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useRegisterStore } from '../register.store';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 20 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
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
    cameraBtnText: { color: c.turquoise, fontSize: 15, fontWeight: '600' },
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
  });
}

export default function PassengerSelfieScreen() {
  const navigation = useNavigation<any>();
  const { passenger, setPassenger } = useRegisterStore();
  const [photo, setPhoto] = useState(passenger.selfieUri);
  const styles = useThemedStyles(createStyles);

  const requestAndOpen = async (mode: 'camera' | 'gallery') => {
    if (mode === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permissao necessaria', 'Ative o acesso a camera nas configuracoes.');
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
        Alert.alert('Permissao necessaria', 'Ative o acesso a galeria nas configuracoes.');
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
    setPassenger({ selfieUri: photo });
    navigation.navigate(Routes.PASSENGER_DATA);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={1} total={4} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Criar <Text style={styles.titleAccent}>sua conta</Text>
          </Text>
          <Text style={styles.section}>Verificacao de identidade</Text>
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
            <Text style={styles.cameraBtnText}>{photo ? 'Tirar nova foto' : 'Abrir camera'}</Text>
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
        </ScrollView>
      </KeyboardAvoidingView>
      <DevNavBar
        label="Pass. 1/4 — Selfie"
        onPrev={() => navigation.navigate(Routes.LOGIN)}
        onNext={() => navigation.navigate(Routes.PASSENGER_DATA)}
      />
    </SafeAreaView>
  );
}
