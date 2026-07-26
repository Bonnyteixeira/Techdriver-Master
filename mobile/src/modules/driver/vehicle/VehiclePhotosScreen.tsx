import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useTheme, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

type PhotoStatus = 'approved' | 'pending' | 'empty';

interface PhotoSlot {
  id: string;
  label: string;
  sublabel: string;
  status: PhotoStatus;
  angle: string;
  uri?: string;
}

const INITIAL_PHOTOS: PhotoSlot[] = [
  { id: '1', label: 'Frente',            sublabel: 'Visão frontal completa',      status: 'approved', angle: 'F' },
  { id: '2', label: 'Traseira',          sublabel: 'Visão traseira completa',     status: 'approved', angle: 'T' },
  { id: '3', label: 'Lateral esquerda',  sublabel: 'Visão do lado do motorista',  status: 'approved', angle: 'LE' },
  { id: '4', label: 'Lateral direita',   sublabel: 'Visão do lado do passageiro', status: 'pending',  angle: 'LD' },
  { id: '5', label: 'Interior',          sublabel: 'Banco traseiro e acabamento', status: 'empty',    angle: 'I' },
  { id: '6', label: 'Placa',             sublabel: 'Placa dianteira legível',     status: 'empty',    angle: 'P' },
];

const STATUS_LABEL: Record<PhotoStatus, string> = {
  approved: 'Aprovada',
  pending:  'Em análise',
  empty:    'Não enviada',
};

// ─── PhotoCard sub-styles factory ────────────────────────────────────────────
function createPcStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      overflow: 'hidden',
    },
    photoArea: {
      height: 110, backgroundColor: c.authBg,
      alignItems: 'center', justifyContent: 'center',
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    photoAreaFilled: { backgroundColor: c.authSurface },
    photo: { width: '100%', height: '100%' },
    plusV: { width: 2, height: 28, backgroundColor: c.authBorder, borderRadius: 1 },
    plusH: { width: 28, height: 2, backgroundColor: c.authBorder, borderRadius: 1, position: 'absolute' },
    mockCar: {
      width: 60, height: 40, borderRadius: 8,
      backgroundColor: c.card,
      borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    mockAngle: { fontSize: 13, fontWeight: '800', color: c.authTextSecondary },
    approvedOverlay: {
      position: 'absolute', top: 8, right: 8,
      width: 22, height: 22, borderRadius: 11,
      alignItems: 'center', justifyContent: 'center',
    },
    approvedDot: { width: 10, height: 10, borderRadius: 5 },
    info: { padding: 12 },
    label: { fontSize: 13, fontWeight: '700', color: c.text, marginBottom: 2 },
    sublabel: { fontSize: 11, color: c.authPlaceholder, marginBottom: 6 },
    statusRow: { flexDirection: 'row', alignItems: 'center' },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    statusText: { fontSize: 11, fontWeight: '700' },
    changeBtn: {
      borderTopWidth: 1, borderTopColor: c.authBorder,
      paddingVertical: 8, alignItems: 'center',
    },
    changeBtnText: { fontSize: 12, color: c.turquoise, fontWeight: '600' },
  });
}

function PhotoCard({ slot, onAdd }: { slot: PhotoSlot; onAdd: () => void }) {
  const { colors } = useTheme();
  const pc = useMemo(() => createPcStyles(colors), [colors]);
  const STATUS_COLOR: Record<PhotoStatus, string> = {
    approved: colors.success,
    pending:  colors.warning,
    empty:    colors.authBorder,
  };

  return (
    <View style={pc.card}>
      <TouchableOpacity
        style={[pc.photoArea, slot.status !== 'empty' && pc.photoAreaFilled]}
        onPress={onAdd}
        activeOpacity={0.8}
      >
        {slot.uri ? (
          <Image source={{ uri: slot.uri }} style={pc.photo} resizeMode="cover" />
        ) : slot.status === 'empty' ? (
          <>
            <View style={pc.plusV} />
            <View style={pc.plusH} />
          </>
        ) : (
          <>
            <View style={pc.mockCar}>
              <Text style={pc.mockAngle}>{slot.angle}</Text>
            </View>
            <View style={[pc.approvedOverlay, { backgroundColor: STATUS_COLOR[slot.status] + '20' }]}>
              <View style={[pc.approvedDot, { backgroundColor: STATUS_COLOR[slot.status] }]} />
            </View>
          </>
        )}
      </TouchableOpacity>

      <View style={pc.info}>
        <Text style={pc.label}>{slot.label}</Text>
        <Text style={pc.sublabel}>{slot.sublabel}</Text>
        <View style={pc.statusRow}>
          <View style={[pc.statusDot, { backgroundColor: STATUS_COLOR[slot.status] }]} />
          <Text style={[pc.statusText, { color: STATUS_COLOR[slot.status] }]}>
            {STATUS_LABEL[slot.status]}
          </Text>
        </View>
      </View>

      {slot.status !== 'empty' && (
        <TouchableOpacity style={pc.changeBtn} onPress={onAdd} activeOpacity={0.8}>
          <Text style={pc.changeBtnText}>Alterar</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Main screen styles factory ───────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { paddingBottom: 40 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    progressCard: {
      margin: 20, marginBottom: 0,
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 16,
    },
    progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    progressLabel: { fontSize: 13, fontWeight: '600', color: c.authTextSecondary },
    progressCount: { fontSize: 14, fontWeight: '800', color: c.text },
    progressTrack: { height: 6, backgroundColor: c.authBg, borderRadius: 3, overflow: 'hidden' },
    progressFill: { height: '100%', backgroundColor: c.success, borderRadius: 3 },

    infoBanner: {
      flexDirection: 'row', alignItems: 'flex-start',
      margin: 20, marginBottom: 0,
      backgroundColor: c.turquoise + '10',
      borderRadius: 12, borderWidth: 1, borderColor: c.turquoise + '25',
      padding: 12,
    },
    infoDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: c.turquoise, marginRight: 9, marginTop: 4, flexShrink: 0 },
    infoText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 18 },

    grid: {
      flexDirection: 'row', flexWrap: 'wrap',
      paddingHorizontal: 20, paddingTop: 20, gap: 12,
    },
    gridItem: { width: '47%' },
  });
}

export default function VehiclePhotosScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [photos, setPhotos] = useState(INITIAL_PHOTOS);

  const handleAdd = async (id: string) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setPhotos((prev) =>
        prev.map((p) => p.id === id ? { ...p, status: 'pending', uri: result.assets[0].uri } : p)
      );
    }
  };

  const approved = photos.filter((p) => p.status === 'approved').length;
  const total = photos.length;

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Fotos do veículo</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        <View style={s.progressCard}>
          <View style={s.progressHeader}>
            <Text style={s.progressLabel}>Fotos aprovadas</Text>
            <Text style={s.progressCount}>{approved}/{total}</Text>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${(approved / total) * 100}%` as any }]} />
          </View>
        </View>

        <View style={s.infoBanner}>
          <View style={s.infoDot} />
          <Text style={s.infoText}>
            As fotos devem mostrar o veículo limpo, em local iluminado, sem objetos obstruindo a visão. Resolução mínima: 1MP.
          </Text>
        </View>

        <View style={s.grid}>
          {photos.map((slot) => (
            <View key={slot.id} style={s.gridItem}>
              <PhotoCard slot={slot} onAdd={() => handleAdd(slot.id)} />
            </View>
          ))}
        </View>

      </ScrollView>

      <DevNavBar
        label="Fotos Veículo"
        onPrev={() => navigation.navigate(Routes.DRIVER_VEHICLE)}
        onNext={() => navigation.navigate(Routes.DRIVER_VEHICLE_DOCUMENTS)}
      />
    </SafeAreaView>
  );
}
