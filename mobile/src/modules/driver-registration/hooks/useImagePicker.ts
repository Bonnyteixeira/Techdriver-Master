import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export type ImagePickerVariant = 'selfie' | 'document';

interface UseImagePickerOptions {
  variant: ImagePickerVariant;
  quality?: number;
}

// Generaliza o padrão hoje duplicado em DriverSelfieScreen/PassengerSelfieScreen
// (câmera frontal + crop quadrado) e DriverDocumentsScreen (só galeria, sem
// crop) — documentos agora também ganham opção de câmera (Etapa 04 do wizard
// pede "Tirar foto" E "Selecionar da galeria" pros dois casos).
export function useImagePicker({ variant, quality }: UseImagePickerOptions) {
  const [picking, setPicking] = useState(false);
  const q = quality ?? (variant === 'selfie' ? 0.75 : 0.8);

  const pick = useCallback(async (source: 'camera' | 'gallery'): Promise<string | null> => {
    setPicking(true);
    try {
      const editing = variant === 'selfie';
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permissão necessária', 'Ative o acesso à câmera nas configurações.');
          return null;
        }
        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: editing,
          aspect: editing ? [1, 1] : undefined,
          quality: q,
          cameraType: editing ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
        });
        if (result.canceled || !result.assets[0]) return null;
        return result.assets[0].uri;
      }

      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
        return null;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: editing,
        aspect: editing ? [1, 1] : undefined,
        quality: q,
      });
      if (result.canceled || !result.assets[0]) return null;
      return result.assets[0].uri;
    } finally {
      setPicking(false);
    }
  }, [variant, q]);

  return { pick, picking };
}
